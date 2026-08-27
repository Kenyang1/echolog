import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';

import { useAuth } from '@/features/auth/AuthProvider';
import { setKeepAudioCache } from '@/features/settings/keepAudio';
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
      const profile = data as Profile | null;
      // Keep the capture pipeline's mirror current (audit B2).
      setKeepAudioCache(profile?.keep_audio ?? false);
      return profile;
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
      if (patch.keep_audio !== undefined) setKeepAudioCache(patch.keep_audio);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey }),
  });
}

export async function deleteAccount(): Promise<void> {
  const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (error) throw new Error(error.message);
  if (!data?.ok) throw new Error(data?.error ?? 'delete failed');
  // The server is clean — remove the local copies too (audit B5): any
  // export JSON in the document dir is a complete plaintext journal that
  // must not outlive the account it came from. (The outbox is cleared by
  // AuthProvider's SIGNED_OUT hook when the sign-out below lands.)
  try {
    for (const child of new Directory(Paths.document).list()) {
      if (child instanceof File && /\/echolog-export-[^/]+\.json$/.test(child.uri)) {
        try {
          child.delete();
        } catch {
          // already gone — fine
        }
      }
    }
  } catch {
    // listing failed — nothing to do; the file pattern is date-stamped and
    // the next export's overwrite/delete cycle is the fallback
  }
  // The user row is gone; drop the local session so AuthProvider boots a
  // fresh anonymous identity instead of retrying a dead token.
  await supabase.auth.signOut().catch(() => {});
}
