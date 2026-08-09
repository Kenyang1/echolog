// parse-entry — transcript → structured logs + polished journal + mood.
// One Claude call returns everything so the pieces stay consistent (SPEC.md §7).
//
// Request:  POST { transcript: string, epochMs: number, timezone: string }
// Response: { ok: true, parsed: ParsedEntry, model: string, latencyMs: number }
//         | { ok: false, error: string, fallback: { polished_text: string } }
//
// Secrets: ANTHROPIC_API_KEY (required), PARSE_MODEL (default claude-haiku-4-5)

import { handleOptions, json } from '../_shared/cors.ts';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const PARSE_MODEL = Deno.env.get('PARSE_MODEL') ?? 'claude-haiku-4-5';

const CATEGORIES = ['workout', 'water', 'sleep', 'mood', 'meditation', 'journal', 'other'];

const PARSE_TOOL = {
  name: 'record_parse',
  description: 'Record the structured parse of a spoken self-log.',
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['is_loggable', 'sensitive', 'logs', 'mood_score', 'mood_labels', 'polished_text', 'reflection'],
    properties: {
      is_loggable: { type: 'boolean' },
      sensitive: { type: 'boolean' },
      logs: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['category', 'value', 'unit', 'duration_min', 'details', 'occurred_on', 'confidence'],
          properties: {
            category: { type: 'string', enum: CATEGORIES },
            value: { type: ['number', 'null'] },
            unit: { type: ['string', 'null'] },
            duration_min: { type: ['integer', 'null'] },
            details: { type: 'object' },
            occurred_on: { type: 'string', description: 'YYYY-MM-DD' },
            confidence: { type: 'number', minimum: 0, maximum: 1 },
          },
        },
      },
      mood_score: { type: ['integer', 'null'], minimum: 1, maximum: 5 },
      mood_labels: { type: 'array', items: { type: 'string' }, maxItems: 3 },
      polished_text: { type: 'string' },
      reflection: { type: 'string' },
    },
  },
};

// Prompt v1 — SPEC.md §7, rules 1–9.
const SYSTEM_PROMPT = `You turn a person's spoken self-log into structured data and a short journal
entry. You receive a raw speech-to-text transcript plus context. Record your
result with the record_parse tool.

RULES
1. Extract zero or more logs. Categories: workout, water, sleep, mood,
   meditation, journal, other. Only extract what was actually said — NEVER
   invent, estimate, or round values the user did not state. Vague quantities
   ("some water", "a bit of yoga") → value null, keep the category.
2. Resolve relative time ("yesterday", "this morning", "last night's sleep")
   into occurred_on dates using the provided local datetime. Sleep described
   on waking ("slept 7 hours") belongs to the night ending today.
3. Honor spoken corrections: "3 glasses — actually 4" means 4.
4. mood_score: infer 1–5 (1 very low, 3 neutral, 5 great) ONLY when feelings
   are expressed or clearly implied; otherwise null. Add 1–3 lowercase
   mood_labels in the user's own vocabulary.
5. polished_text: rewrite the transcript as a journal entry in the USER'S
   voice. First person, past tense, keep their word choices and personality,
   fix only grammar and filler ("um", "like"). Never add facts, feelings, or
   advice they didn't express. 1–4 sentences for short logs; preserve
   paragraphs for long reflections.
6. Each log gets confidence 0–1. Below 0.6, still include it — the user
   confirms everything on a review screen.
7. If the transcript contains self-harm, suicidal ideation, or acute crisis
   content: set sensitive=true, still journal it faithfully and gently, and
   DO NOT add advice or commentary.
8. If the transcript is not a self-log (grocery list, pocket dial, song
   lyrics): return no logs, is_loggable=false, and a lightly cleaned
   transcript as polished_text.
9. reflection: ONE short warm sentence acknowledging the entry (e.g. "solid
   day of showing up."). Lowercase, no exclamation marks, no emoji, no
   advice, no questions. Empty string if sensitive=true.

EXAMPLES

Transcript: "uh so I did like a 30 minute run this morning, drank maybe 4
glasses of water, actually 5, and honestly feeling kind of drained but proud
of myself" (local: Sunday 2026-07-26 18:04)
→ record_parse: {"is_loggable":true,"sensitive":false,"logs":[
{"category":"workout","value":null,"unit":null,"duration_min":30,"details":{"activity":"run"},"occurred_on":"2026-07-26","confidence":0.95},
{"category":"water","value":5,"unit":"glasses","duration_min":null,"details":{},"occurred_on":"2026-07-26","confidence":0.9}],
"mood_score":3,"mood_labels":["drained","proud"],
"polished_text":"Got a 30-minute run in this morning and kept up with water — five glasses. Feeling kind of drained, but honestly proud of myself.",
"reflection":"tired and still showed up — that counts."}

Transcript: "yeah okay so milk, eggs, uh the brown bread she likes"
(local: Monday 2026-07-27 09:12)
→ record_parse: {"is_loggable":false,"sensitive":false,"logs":[],
"mood_score":null,"mood_labels":[],
"polished_text":"Milk, eggs, the brown bread she likes.",
"reflection":""}`;

type ParsedEntry = {
  is_loggable: boolean;
  sensitive: boolean;
  logs: Array<{
    category: string;
    value: number | null;
    unit: string | null;
    duration_min: number | null;
    details: Record<string, unknown>;
    occurred_on: string;
    confidence: number;
  }>;
  mood_score: number | null;
  mood_labels: string[];
  polished_text: string;
  reflection: string;
};

function localContext(epochMs: number, timezone: string): { datetime: string; date: string } {
  const d = new Date(epochMs);
  try {
    const datetime = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
    // en-CA gives YYYY-MM-DD.
    const date = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    return { datetime, date };
  } catch {
    return { datetime: d.toISOString(), date: d.toISOString().slice(0, 10) };
  }
}

async function callClaude(
  transcript: string,
  context: { datetime: string; date: string; timezone: string },
  repairHint?: string
): Promise<ParsedEntry> {
  const userText = `CONTEXT
local datetime: ${context.datetime}
local date: ${context.date}
timezone: ${context.timezone}
${repairHint ? `\nPREVIOUS ATTEMPT WAS INVALID: ${repairHint}\n` : ''}
TRANSCRIPT
${transcript}`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: PARSE_MODEL,
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userText }],
      tools: [PARSE_TOOL],
      tool_choice: { type: 'tool', name: 'record_parse' },
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`anthropic ${res.status}: ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  const toolUse = data.content?.find((block: { type: string }) => block.type === 'tool_use');
  if (!toolUse?.input) throw new Error('no tool_use block in response');
  return toolUse.input as ParsedEntry;
}

// Tool schemas aren't strictly enforced by the model — coerce the integer
// columns (duration_min: integer, mood_score: smallint) defensively so a
// fractional value can't kill the save downstream.
function coerceIntegers(parsed: ParsedEntry): void {
  for (const log of parsed.logs) {
    if (log.duration_min !== null && typeof log.duration_min === 'number') {
      log.duration_min = Math.round(log.duration_min);
    }
  }
  if (parsed.mood_score !== null && typeof parsed.mood_score === 'number') {
    parsed.mood_score = Math.min(5, Math.max(1, Math.round(parsed.mood_score)));
  }
}

function validate(parsed: ParsedEntry): string | null {
  if (typeof parsed.is_loggable !== 'boolean') return 'is_loggable must be boolean';
  if (typeof parsed.polished_text !== 'string' || parsed.polished_text.length === 0) {
    return 'polished_text must be a non-empty string';
  }
  if (!Array.isArray(parsed.logs)) return 'logs must be an array';
  for (const log of parsed.logs) {
    if (!CATEGORIES.includes(log.category)) return `unknown category ${log.category}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(log.occurred_on)) return `bad occurred_on ${log.occurred_on}`;
  }
  if (
    parsed.mood_score !== null &&
    (typeof parsed.mood_score !== 'number' || parsed.mood_score < 1 || parsed.mood_score > 5)
  ) {
    return 'mood_score must be null or 1-5';
  }
  return null;
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  if (!ANTHROPIC_API_KEY) {
    return json({ ok: false, error: 'ANTHROPIC_API_KEY not configured' }, 500);
  }

  let body: { transcript?: string; epochMs?: number; timezone?: string };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'invalid JSON body' }, 400);
  }

  const transcript = (body.transcript ?? '').trim();
  if (!transcript) return json({ ok: false, error: 'transcript is required' }, 400);
  if (transcript.length > 8000) return json({ ok: false, error: 'transcript too long' }, 413);

  const timezone = body.timezone ?? 'UTC';
  const { datetime, date } = localContext(body.epochMs ?? Date.now(), timezone);
  const context = { datetime, date, timezone };

  const started = Date.now();
  try {
    let parsed = await callClaude(transcript, context);
    coerceIntegers(parsed);
    let problem = validate(parsed);
    if (problem) {
      // One repair retry (SPEC.md edge case 9), then fall back to journal-only.
      parsed = await callClaude(transcript, context, problem);
      coerceIntegers(parsed);
      problem = validate(parsed);
      if (problem) throw new Error(`invalid after repair: ${problem}`);
    }

    const latencyMs = Date.now() - started;
    console.log(
      JSON.stringify({
        fn: 'parse-entry',
        model: PARSE_MODEL,
        chars: transcript.length,
        logs: parsed.logs.length,
        loggable: parsed.is_loggable,
        sensitive: parsed.sensitive,
        ms: latencyMs,
      })
    );
    return json({ ok: true, parsed, model: PARSE_MODEL, latencyMs });
  } catch (e) {
    console.error('parse-entry failed', e instanceof Error ? e.message : e);
    // Never lose the user's words: the app saves a journal-only draft.
    return json(
      {
        ok: false,
        error: 'parse failed',
        fallback: { polished_text: transcript },
      },
      502
    );
  }
});
