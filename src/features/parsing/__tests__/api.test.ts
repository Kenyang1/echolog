// The vendor boundary (qa gate: SPEC §9.4 was prose, now assertion): exactly
// { transcript, epochMs, timezone } may cross to parse-entry — an added
// user id, email, or name field fails the exact-keys check here. Plus the
// EC9 degrade path and the isNetworkFailure classification W24 depends on.
// (jest.mock calls are hoisted above these imports by babel-jest.)

import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import {
  isNetworkFailure,
  parseTranscript,
  PipelineError,
  transcribeAudio,
} from '@/features/parsing/api';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: jest.fn() } },
}));

jest.mock('expo-file-system', () => ({
  File: class {
    async base64() {
      return 'QUJDREVG';
    }
  },
}));

const invoke = supabase.functions.invoke as jest.Mock;

const PARSED = {
  is_loggable: true,
  sensitive: false,
  logs: [],
  mood_score: null,
  mood_labels: [],
  polished_text: 'parsed words',
  reflection: '',
};

beforeEach(() => {
  invoke.mockReset();
});

describe('parseTranscript vendor payload (SPEC §9.4)', () => {
  it('EC-: sends EXACTLY transcript + epochMs + timezone — nothing else, ever', async () => {
    invoke.mockResolvedValue({
      data: { ok: true, parsed: PARSED, model: 'claude-haiku-4-5', latencyMs: 900 },
      error: null,
    });
    await parseTranscript('did a run', 1_755_900_000_000, 'Asia/Tokyo');
    const [fn, { body }] = invoke.mock.calls[0];
    expect(fn).toBe('parse-entry');
    // Exact-keys, not subset: a future `userId` addition must fail here.
    expect(Object.keys(body).sort()).toEqual(['epochMs', 'timezone', 'transcript']);
    expect(body).toEqual({
      transcript: 'did a run',
      epochMs: 1_755_900_000_000,
      timezone: 'Asia/Tokyo',
    });
    expect(JSON.stringify(body)).not.toMatch(/@|user_?id|email|name/i);
  });

  it('EC-: falls back to the device zone when none is stored', async () => {
    invoke.mockResolvedValue({
      data: { ok: true, parsed: PARSED, model: 'm', latencyMs: 1 },
      error: null,
    });
    await parseTranscript('hi', 123);
    const { body } = invoke.mock.calls[0][1];
    expect(typeof body.timezone).toBe('string');
    expect(body.timezone.length).toBeGreaterThan(0);
  });

  it('EC9: the 502 degrade body comes back as a journal-only draft — words preserved', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError({
        json: async () => ({ ok: false, error: 'model unavailable', fallback: { polished_text: 'the raw words' } }),
      } as unknown as Response),
    });
    const result = await parseTranscript('the raw words', 1);
    expect(result.degraded).toBe(true);
    expect(result.model).toBe('fallback');
    expect(result.parsed.polished_text).toBe('the raw words');
    expect(result.parsed.logs).toEqual([]);
  });

  it('EC-: rejects an out-of-contract 200 with a PipelineError', async () => {
    invoke.mockResolvedValue({ data: { ok: true, wrong: 'shape' }, error: null });
    await expect(parseTranscript('hi', 1)).rejects.toThrow(PipelineError);
  });
});

describe('transcribeAudio vendor payload', () => {
  it('EC-: sends exactly audioBase64 + filename + mimeType, with a constant filename', async () => {
    invoke.mockResolvedValue({ data: { ok: true, transcript: 'heard words' }, error: null });
    await expect(transcribeAudio('file:///cache/a.m4a')).resolves.toBe('heard words');
    const [fn, { body }] = invoke.mock.calls[0];
    expect(fn).toBe('transcribe');
    expect(Object.keys(body).sort()).toEqual(['audioBase64', 'filename', 'mimeType']);
    expect(body.filename).toBe('recording.m4a'); // W9: never a client-varied string
  });

  it('EC-: passes an empty transcript through for the caller to judge (B9)', async () => {
    invoke.mockResolvedValue({ data: { ok: true, transcript: '' }, error: null });
    await expect(transcribeAudio('file:///cache/a.m4a')).resolves.toBe('');
  });

  it('EC-: surfaces the server error body as a non-network PipelineError', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError({
        json: async () => ({ error: 'OPENAI_API_KEY not configured' }),
      } as unknown as Response),
    });
    const err = await transcribeAudio('file:///cache/a.m4a').catch((e) => e);
    expect(err).toBeInstanceOf(PipelineError);
    expect(err.message).toBe('OPENAI_API_KEY not configured');
    expect(isNetworkFailure(err)).toBe(false);
  });
});

describe('isNetworkFailure (the outbox routing decision, W24)', () => {
  it('EC10: classifies wire failures as network', () => {
    expect(isNetworkFailure(new FunctionsFetchError({} as Response))).toBe(true);
    expect(isNetworkFailure(new Error('Network request failed'))).toBe(true);
    expect(isNetworkFailure(new Error('Failed to fetch'))).toBe(true);
    expect(isNetworkFailure(new PipelineError('parse', 'x', true))).toBe(true);
  });

  it('EC10: classifies server and local failures as NOT network', () => {
    expect(isNetworkFailure(new Error('anthropic 500: boom'))).toBe(false);
    expect(isNetworkFailure(new PipelineError('parse', 'bad shape'))).toBe(false);
    expect(isNetworkFailure(undefined)).toBe(false);
  });
});
