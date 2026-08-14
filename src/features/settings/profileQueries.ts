import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/db';

export const profileKey = ['profile'] as const;

export function useProfile() {
  const auth = useAuth();
  return useQuery({
    queryKey: profileKey,
    enabled: auth.status === 'ready',
    staleTime: 60_000,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase.from('profiles').select('*').maybeSingle();
      if (error) throw new Error(error.message);
      return data as Profile | null;
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const auth = useAuth();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Profile, 'display_name' | 'keep_audio'>>) => {
      if (auth.status !== 'ready') throw new Error('no session');
      const { error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', auth.session.user.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey }),
  });
}

export async function deleteAccount(): Promise<void> {
  const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (error) throw new Error(error.message);
  if (!data?.ok) throw new Error(data?.error ?? 'delete failed');
  // The user row is gone; drop the local session so AuthProvider boots a
  // fresh anonymous identity instead of retrying a dead token.
  await supabase.auth.signOut().catch(() => {});
}
