import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { CATEGORY_META } from '@/features/entries/categoryMeta';
import { localDateString } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';
import type { Category, Entry, Log } from '@/types/db';

export type EntryWithLogs = Entry & { logs: Log[] };

export const entriesKey = ['entries'] as const;

async function fetchEntries(): Promise<EntryWithLogs[]> {
  const { data, error } = await supabase
    .from('entries')
    .select('*, logs(*)')
    .order('local_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as EntryWithLogs[];
}

/** All entries with their logs, newest first. One cache for timeline, today
 *  strip, and entry detail — invalidated after save/delete/edit. */
export function useEntries() {
  const auth = useAuth();
  return useQuery({
    queryKey: entriesKey,
    queryFn: fetchEntries,
    enabled: auth.status === 'ready',
    staleTime: 30_000,
  });
}

export function useEntry(id: string | undefined): EntryWithLogs | undefined {
  const { data } = useEntries();
  return data?.find((e) => e.id === id);
}

export function useDeleteEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, audioPath }: { id: string; audioPath: string | null }) => {
      // A kept recording lives outside the row cascade (audit B1/B2): remove
      // it first so deleting the entry deletes the voice too. Best-effort —
      // storage returns {error} rather than throwing, a failed remove still
      // lets the row delete proceed, and the account-deletion sweep is the
      // backstop for any orphaned object.
      if (audioPath) {
        await supabase.storage.from('audio').remove([audioPath]);
      }
      // logs cascade via FK (0001_init.sql).
      const { error } = await supabase.from('entries').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: entriesKey }),
  });
}

export function useUpdateJournal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, polishedText }: { id: string; polishedText: string }) => {
      const { error } = await supabase
        .from('entries')
        .update({ polished_text: polishedText })
        .eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: entriesKey }),
  });
}

/** Entries dated today — journal-only entries count here even with no logs. */
export function todayEntryCount(entries: EntryWithLogs[] | undefined): number {
  const today = localDateString();
  return (entries ?? []).filter((e) => e.local_date === today).length;
}

const CHIP_ORDER: Category[] = ['workout', 'water', 'sleep', 'meditation', 'mood', 'journal', 'other'];

/** "workout · 30 min", "water · 5 glasses" — the Talk screen today strip. */
export function todaySummaryChips(entries: EntryWithLogs[] | undefined): string[] {
  if (!entries) return [];
  const today = localDateString();
  const byCategory = new Map<Category, Log[]>();
  for (const entry of entries) {
    for (const log of entry.logs) {
      if (log.occurred_on !== today) continue;
      const list = byCategory.get(log.category) ?? [];
      list.push(log);
      byCategory.set(log.category, list);
    }
  }

  const chips: string[] = [];
  for (const category of CHIP_ORDER) {
    const logs = byCategory.get(category);
    if (!logs || logs.length === 0) continue;
    const name = CATEGORY_META[category].label;
    const totalValue = logs.reduce((sum, l) => sum + (l.value ?? 0), 0);
    const totalMin = logs.reduce((sum, l) => sum + (l.duration_min ?? 0), 0);
    const unit = logs.find((l) => l.unit)?.unit;
    if (totalValue > 0 && unit) {
      chips.push(t('formats.namedValueWithUnit', { name, value: totalValue, unit }));
    } else if (totalValue > 0) {
      chips.push(t('formats.namedValue', { name, value: totalValue }));
    } else if (totalMin > 0) {
      chips.push(t('formats.namedMinutes', { name, minutes: totalMin }));
    } else {
      chips.push(t('formats.namedComplete', { name }));
    }
  }
  return chips;
}
