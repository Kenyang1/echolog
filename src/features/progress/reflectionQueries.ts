import { FunctionsHttpError } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { lastCompleteWeekStart } from '@/features/progress/moodTrend';
import { supabase } from '@/lib/supabase';

export type Reflection = { body: string; entry_count: number };

export const reflectionKey = (weekStart: string) => ['reflection', weekStart] as const;

/** Reads a stored reflection. Never generates — generating spends money,
 *  so it stays an explicit tap (useGenerateReflection). */
export function useReflection(weekStart: string = lastCompleteWeekStart()) {
  const auth = useAuth();
  return useQuery({
    queryKey: reflectionKey(weekStart),
    enabled: auth.status === 'ready',
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Reflection | null> => {
      const { data, error } = await supabase
        .from('reflections')
        .select('body, entry_count')
        .eq('week_start', weekStart)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ?? null;
    },
  });
}

export class NotEnoughEntries extends Error {}

export function useGenerateReflection(weekStart: string = lastCompleteWeekStart()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<Reflection> => {
      const { data, error } = await supabase.functions.invoke('weekly-reflection', {
        body: { weekStart },
      });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          try {
            const detail = await error.context.json();
            if (detail?.reason === 'not-enough-entries') {
              throw new NotEnoughEntries();
            }
            if (typeof detail?.error === 'string' && detail.error) {
              throw new Error(detail.error);
            }
          } catch (e) {
            if (e instanceof NotEnoughEntries || e instanceof Error) throw e;
          }
        }
        throw new Error(error.message);
      }
      if (!data?.ok || !data.reflection) throw new Error('unexpected reflection response');
      return data.reflection as Reflection;
    },
    onSuccess: (reflection) => {
      queryClient.setQueryData(reflectionKey(weekStart), reflection);
    },
  });
}
