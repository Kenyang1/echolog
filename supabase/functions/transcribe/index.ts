// transcribe — audio (base64) → transcript. Holds the STT vendor key so the
// app never does. Swap vendors here without touching the app (SPEC.md §7).
//
// Request:  POST { audioBase64: string, mimeType?: string, filename?: string }
// Response: { ok: true, transcript: string } | { ok: false, error: string }
//
// Secrets: OPENAI_API_KEY (required), STT_MODEL (default gpt-4o-mini-transcribe)

import { corsHeaders, handleOptions, json } from '../_shared/cors.ts';

const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
const STT_MODEL = Deno.env.get('STT_MODEL') ?? 'gpt-4o-mini-transcribe';

// ~2 min of m4a is well under this; guards against abuse (SPEC.md §9, §11).
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  if (!OPENAI_API_KEY) {
    return json({ ok: false, error: 'OPENAI_API_KEY not configured' }, 500);
  }

  let body: { audioBase64?: string; mimeType?: string; filename?: string };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'invalid JSON body' }, 400);
  }

  if (!body.audioBase64) {
    return json({ ok: false, error: 'audioBase64 is required' }, 400);
  }

  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(body.audioBase64);
  } catch {
    return json({ ok: false, error: 'audioBase64 is not valid base64' }, 400);
  }
  if (bytes.byteLength > MAX_AUDIO_BYTES) {
    return json({ ok: false, error: 'audio too large' }, 413);
  }

  const mimeType = body.mimeType ?? 'audio/m4a';
  const filename = body.filename ?? 'recording.m4a';

  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mimeType }), filename);
  form.append('model', STT_MODEL);
  form.append('response_format', 'json');

  const started = Date.now();
  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form,
  });

  if (!res.ok) {
    const detail = await res.text();
    console.error('stt error', res.status, detail.slice(0, 500));
    return json({ ok: false, error: `transcription failed (${res.status})` }, 502);
  }

  const data = (await res.json()) as { text?: string };
  const transcript = (data.text ?? '').trim();

  console.log(
    JSON.stringify({
      fn: 'transcribe',
      model: STT_MODEL,
      bytes: bytes.byteLength,
      chars: transcript.length,
      ms: Date.now() - started,
    })
  );

  return new Response(JSON.stringify({ ok: true, transcript }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
