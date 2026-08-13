import { localDateString } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';
import type { Category } from '@/types/db';

// Dev-only demo seeding (SPEC Day 7): four consecutive days of believable
// entries so Timeline and Progress look lived-in → streak reads "4 days of
// showing up" like the mock. Never shipped to users; guarded by __DEV__ at
// the call site.

type SeedLog = {
  category: Category;
  value?: number;
  unit?: string;
  duration_min?: number;
  details?: Record<string, unknown>;
};

type SeedEntry = {
  daysAgo: number;
  hour: number;
  minute: number;
  polished: string;
  mood: number | null;
  labels: string[];
  logs: SeedLog[];
};

const SEEDS: SeedEntry[] = [
  {
    daysAgo: 3,
    hour: 21,
    minute: 12,
    polished:
      'Long day, but I finally wrote some of it down instead of carrying it around. Lighter already.',
    mood: 4,
    labels: ['lighter'],
    logs: [{ category: 'journal' }],
  },
  {
    daysAgo: 2,
    hour: 7,
    minute: 48,
    polished:
      'Leg day before class — heavy but done. Sleep was short again, six hours, and I felt it by noon.',
    mood: 2,
    labels: ['tired'],
    logs: [
      { category: 'workout', duration_min: 45, details: { activity: 'leg day' } },
      { category: 'sleep', value: 6, unit: 'hours' },
    ],
  },
  {
    daysAgo: 1,
    hour: 8,
    minute: 14,
    polished:
      'Kept the water streak honest today — six glasses. Small thing, but it adds up.',
    mood: 3,
    labels: ['steady'],
    logs: [{ category: 'water', value: 6, unit: 'glasses' }],
  },
  {
    daysAgo: 1,
    hour: 21,
    minute: 40,
    polished:
      'Ten minutes of breathing before bed. The day unclenched a little. Lights out by eleven, hopefully.',
    mood: 4,
    labels: ['calm'],
    logs: [{ category: 'meditation', duration_min: 10 }],
  },
  {
    daysAgo: 0,
    hour: 7,
    minute: 56,
    polished:
      'Got a 30-minute run in this morning and kept up with water — five glasses. Feeling kind of drained, but honestly proud of myself.',
    mood: 3,
    labels: ['drained', 'proud'],
    logs: [
      { category: 'workout', duration_min: 30, details: { activity: 'run' } },
      { category: 'water', value: 5, unit: 'glasses' },
    ],
  },
];

function seedDate(daysAgo: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export async function seedDemoData(): Promise<number> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error(t('errors.noSessionDev'));

  for (const seed of SEEDS) {
    const at = seedDate(seed.daysAgo, seed.hour, seed.minute);
    const localDate = localDateString(at);

    const { data: entry, error } = await supabase
      .from('entries')
      .insert({
        user_id: session.user.id,
        local_date: localDate,
        raw_transcript: seed.polished,
        polished_text: seed.polished,
        mood_score: seed.mood,
        mood_labels: seed.labels,
        source: 'voice',
        sensitive: false,
        model_meta: { seeded: true },
        created_at: at.toISOString(),
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);

    if (seed.logs.length > 0) {
      const rows = seed.logs.map((log) => ({
        entry_id: entry.id,
        user_id: session.user.id,
        category: log.category,
        value: log.value ?? null,
        unit: log.unit ?? null,
        duration_min: log.duration_min ?? null,
        details: log.details ?? {},
        occurred_on: localDate,
      }));
      const { error: logsError } = await supabase.from('logs').insert(rows);
      if (logsError) throw new Error(logsError.message);
    }
  }

  return SEEDS.length;
}

/** Removes seeded rows (model_meta.seeded = true) so demos can be re-run. */
export async function clearDemoData(): Promise<void> {
  const { error } = await supabase
    .from('entries')
    .delete()
    .eq('model_meta->>seeded', 'true');
  if (error) throw new Error(error.message);
}
