// weekly-reflection — a week of logs + moods → one calm observation.
// SPEC §7 Prompt 2. Privacy: journal text and raw transcripts are NEVER
// sent; only category counts, durations, and mood scores by weekday.
//
// Request:  POST { weekStart: "YYYY-MM-DD" }   (Monday, user's local week)
// Response: { ok: true, reflection: { body, entry_count }, cached?: true }
//         | { ok: false, error: string, reason?: 'not-enough-entries' }
//
// Secrets: ANTHROPIC_API_KEY, PARSE_MODEL (shared with parse-entry)

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { handleOptions, json } from '../_shared/cors.ts';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const REFLECT_MODEL = Deno.env.get('REFLECT_MODEL') ?? 'claude-haiku-4-5';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

/** Below this a "pattern" is noise, not insight. */
const MIN_ENTRIES = 3;

const SYSTEM_PROMPT = `You write one short weekly reflection for EchoLog, a calm voice
journaling app. You receive ONLY aggregate data about someone's week — never
their journal text. Write 2-3 sentences that name a pattern you can actually
see in the numbers.

RULES
1. OBSERVE, never advise. "you meditated on four of five days, and mood ran
   higher on those days" — not "try meditating more".
2. Never diagnose, never use therapy language, never imply anything is wrong.
3. If mood and a habit move together, you may say so plainly — but say it as
   a noticing, not a claim of cause. Prefer "on the days you X, your mood
   entries ran a little higher".
4. No exclamation marks. No emoji. No questions. No second-guessing the
   person. Lowercase-friendly sentence case, warm and plain.
5. If a week is sparse or flat, say something true and gentle about showing
   up rather than inventing a pattern.
6. Never mention streaks breaking, never use guilt, never say "you should",
   "you failed", "only", or "just".
7. 2-3 sentences, under 45 words total.

Return ONLY the reflection text — no preamble, no quotes, no headings.`;

type LogRow = {
  category: string;
  value: number | null;
  duration_min: number | null;
  occurred_on: string;
};

type EntryRow = { local_date: string; mood_score: number | null };

function summarize(entries: EntryRow[], logs: LogRow[], weekStart: string): string {
  const byCategory = new Map<string, { days: Set<string>; total: number; minutes: number }>();
  for (const log of logs) {
    const agg = byCategory.get(log.category) ?? { days: new Set<string>(), total: 0, minutes: 0 };
    agg.days.add(log.occurred_on);
    agg.total += log.value ?? 0;
    agg.minutes += log.duration_min ?? 0;
    byCategory.set(log.category, agg);
  }

  const habitLines = [...byCategory.entries()].map(([category, agg]) => {
    const bits = [`${agg.days.size} day(s)`];
    if (agg.total > 0) bits.push(`total ${agg.total}`);
    if (agg.minutes > 0) bits.push(`${agg.minutes} min`);
    return `- ${category}: ${bits.join(', ')}`;
  });

  const moodByDate = new Map<string, number[]>();
  for (const entry of entries) {
    if (entry.mood_score === null) continue;
    const list = moodByDate.get(entry.local_date) ?? [];
    list.push(entry.mood_score);
    moodByDate.set(entry.local_date, list);
  }
  const moodLines = [...moodByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, scores]) => {
      const avg = scores.reduce((s, n) => s + n, 0) / scores.length;
      const weekday = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        timeZone: 'UTC',
      });
      return `- ${weekday}: mood ${avg.toFixed(1)} of 5`;
    });

  const daysLogged = new Set(entries.map((e) => e.local_date)).size;

  return `WEEK OF ${weekStart}
entries: ${entries.length} across ${daysLogged} day(s)

habits:
${habitLines.length > 0 ? habitLines.join('\n') : '- none logged'}

mood by day (1 low - 5 great):
${moodLines.length > 0 ? moodLines.join('\n') : '- no mood recorded'}`;
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  if (!ANTHROPIC_API_KEY) {
    return json({ ok: false, error: 'ANTHROPIC_API_KEY not configured' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ ok: false, error: 'missing authorization' }, 401);

  // The caller's own JWT — RLS scopes every read/write to them.
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) return json({ ok: false, error: 'not signed in' }, 401);

  let body: { weekStart?: string };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'invalid JSON body' }, 400);
  }
  const weekStart = body.weekStart ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return json({ ok: false, error: 'weekStart must be YYYY-MM-DD' }, 400);
  }
  const weekEnd = new Date(`${weekStart}T00:00:00Z`);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const weekEndStr = weekEnd.toISOString().slice(0, 10);

  // Already written? Reflections are immutable per week — cheap and stable.
  const { data: existing } = await supabase
    .from('reflections')
    .select('body, entry_count')
    .eq('week_start', weekStart)
    .maybeSingle();
  if (existing) {
    return json({ ok: true, reflection: existing, cached: true });
  }

  const { data: entries, error: entriesError } = await supabase
    .from('entries')
    .select('local_date, mood_score')
    .gte('local_date', weekStart)
    .lte('local_date', weekEndStr);
  if (entriesError) return json({ ok: false, error: entriesError.message }, 500);

  if (!entries || entries.length < MIN_ENTRIES) {
    return json(
      { ok: false, error: 'not enough entries yet', reason: 'not-enough-entries' },
      409
    );
  }

  const { data: logs } = await supabase
    .from('logs')
    .select('category, value, duration_min, occurred_on')
    .gte('occurred_on', weekStart)
    .lte('occurred_on', weekEndStr);

  const started = Date.now();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: REFLECT_MODEL,
      max_tokens: 300,
      system: SYSTEM_PROMPT,
      messages: [
        { role: 'user', content: summarize(entries as EntryRow[], (logs ?? []) as LogRow[], weekStart) },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    console.error('reflection failed', res.status, detail.slice(0, 300));
    return json({ ok: false, error: `reflection failed (${res.status})` }, 502);
  }

  const data = await res.json();
  const text = (data.content ?? [])
    .filter((block: { type: string }) => block.type === 'text')
    .map((block: { text: string }) => block.text)
    .join('')
    .trim();
  if (!text) return json({ ok: false, error: 'empty reflection' }, 502);

  const latencyMs = Date.now() - started;
  const { data: saved, error: saveError } = await supabase
    .from('reflections')
    .insert({
      user_id: user.id,
      week_start: weekStart,
      body: text,
      entry_count: entries.length,
      model_meta: { model: REFLECT_MODEL, latency_ms: latencyMs },
    })
    .select('body, entry_count')
    .single();
  if (saveError) return json({ ok: false, error: saveError.message }, 500);

  console.log(
    JSON.stringify({
      fn: 'weekly-reflection',
      model: REFLECT_MODEL,
      entries: entries.length,
      chars: text.length,
      ms: latencyMs,
    })
  );

  return json({ ok: true, reflection: saved });
});
