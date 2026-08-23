import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { File } from 'expo-file-system';

import { getDeviceTimezone } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';
import {
  journalOnlyEntry,
  parseFallbackSchema,
  parseResponseSchema,
  transcribeResponseSchema,
  type ParsedEntry,
} from '@/features/parsing/schema';

export class PipelineError extends Error {
  constructor(
    public step: 'transcribe' | 'parse',
    message: string,
    /** True when the request never reached the server — outbox territory. */
    public network = false
  ) {
    super(message);
  }
}

/** The request died on the wire (offline, DNS, timeout) rather than at the
 *  server — these captures go to the outbox instead of an error alert. */
export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof PipelineError) return error.network;
  if (error instanceof FunctionsFetchError) return true;
  return error instanceof Error && /network request failed|failed to fetch/i.test(error.message);
}

/** Audio file → transcript, via the transcribe Edge Function. */
export async function transcribeAudio(uri: string): Promise<string> {
  let audioBase64: string;
  try {
    audioBase64 = await new File(uri).base64();
  } catch {
    throw new PipelineError('transcribe', t('errors.recordingRead'));
  }

  const { data, error } = await supabase.functions.invoke('transcribe', {
    body: { audioBase64, mimeType: 'audio/m4a', filename: 'recording.m4a' },
  });
  if (error) {
    // Surface the server's own error text ("OPENAI_API_KEY not configured",
    // "transcription failed (401)") instead of the generic non-2xx message.
    if (error instanceof FunctionsHttpError) {
      try {
        const body = await error.context.json();
        if (typeof body?.error === 'string' && body.error) {
          throw new PipelineError('transcribe', body.error);
        }
      } catch (e) {
        if (e instanceof PipelineError) throw e;
        // unreadable body — fall through to the generic message
      }
    }
    throw new PipelineError('transcribe', error.message, error instanceof FunctionsFetchError);
  }

  const result = transcribeResponseSchema.safeParse(data);
  if (!result.success) {
    throw new PipelineError('transcribe', t('errors.unexpectedTranscribeResponse'));
  }
  return result.data.transcript;
}

/** Transcript → structured entry, via the parse-entry Edge Function.
 *  On a server-side parse failure the words still come back as a
 *  journal-only draft (`degraded: true`) — SPEC §3.3: never block a save. */
export async function parseTranscript(
  transcript: string,
  /** When the words were captured — outbox items parsed after a delay must
   *  resolve "this morning" against capture time, not drain time. */
  epochMs: number = Date.now(),
  /** Where the words were captured (audit W22) — outbox items drained after
   *  travel must resolve dates against the zone they were spoken in. */
  timezone?: string
): Promise<{
  parsed: ParsedEntry;
  model: string;
  latencyMs: number;
  degraded?: boolean;
}> {
  const { data, error } = await supabase.functions.invoke('parse-entry', {
    body: {
      transcript,
      epochMs,
      timezone: timezone ?? getDeviceTimezone(),
    },
  });

  if (error) {
    // The 502 fallback body ({ok:false, fallback:{polished_text}}) is only
    // reachable through the FunctionsHttpError response context.
    if (error instanceof FunctionsHttpError) {
      try {
        const body = await error.context.json();
        const fallback = parseFallbackSchema.safeParse(body);
        if (fallback.success) {
          return {
            parsed: journalOnlyEntry(fallback.data.fallback.polished_text || transcript),
            model: 'fallback',
            latencyMs: 0,
            degraded: true,
          };
        }
      } catch {
        // fall through to the thrown error below
      }
    }
    throw new PipelineError('parse', error.message, error instanceof FunctionsFetchError);
  }

  const result = parseResponseSchema.safeParse(data);
  if (!result.success) {
    throw new PipelineError('parse', t('errors.unexpectedParseResponse'));
  }
  return result.data;
}
