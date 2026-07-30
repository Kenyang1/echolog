import { File } from 'expo-file-system';

import { getDeviceTimezone } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import {
  parseResponseSchema,
  transcribeResponseSchema,
  type ParsedEntry,
} from '@/features/parsing/schema';

export class PipelineError extends Error {
  constructor(
    public step: 'transcribe' | 'parse',
    message: string
  ) {
    super(message);
  }
}

/** Audio file → transcript, via the transcribe Edge Function. */
export async function transcribeAudio(uri: string): Promise<string> {
  let audioBase64: string;
  try {
    audioBase64 = await new File(uri).base64();
  } catch {
    throw new PipelineError('transcribe', 'could not read the recording');
  }

  const { data, error } = await supabase.functions.invoke('transcribe', {
    body: { audioBase64, mimeType: 'audio/m4a', filename: 'recording.m4a' },
  });
  if (error) throw new PipelineError('transcribe', error.message);

  const result = transcribeResponseSchema.safeParse(data);
  if (!result.success) {
    throw new PipelineError('transcribe', 'unexpected transcribe response');
  }
  return result.data.transcript;
}

/** Transcript → structured entry, via the parse-entry Edge Function. */
export async function parseTranscript(transcript: string): Promise<{
  parsed: ParsedEntry;
  model: string;
  latencyMs: number;
}> {
  const { data, error } = await supabase.functions.invoke('parse-entry', {
    body: {
      transcript,
      epochMs: Date.now(),
      timezone: getDeviceTimezone(),
    },
  });
  if (error) throw new PipelineError('parse', error.message);

  const result = parseResponseSchema.safeParse(data);
  if (!result.success) {
    throw new PipelineError('parse', 'unexpected parse response');
  }
  return result.data;
}
