import { File } from 'expo-file-system';

import { discardRecording } from '@/features/recording/audioFiles';
import { supabase } from '@/lib/supabase';

// The keep_audio opt-in made real (SPEC §6 Storage, §9.1; audit B1/B2):
// after a successful save, an opted-in user's take uploads to the private
// `audio` bucket (0004_audio_bucket.sql) and entries.audio_path records it.

/** {user_id}/{entry_id}.m4a — the path shape the storage policy scopes. */
export function audioStoragePath(userId: string, entryId: string): string {
  return `${userId}/${entryId}.m4a`;
}

/** Upload a kept take and stamp entries.audio_path — then delete the local
 *  file EITHER WAY. Quiet and best-effort by design: the entry is already
 *  saved, and failing to retain degrades to the default (deleted) state —
 *  never a blocked save, never audio lingering on disk untracked. */
export async function retainAudio(entryId: string, audioUri: string): Promise<void> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;
    const path = audioStoragePath(session.user.id, entryId);
    const bytes = await new File(audioUri).bytes();
    const { error } = await supabase.storage.from('audio').upload(path, bytes, {
      contentType: 'audio/mp4',
      upsert: true, // idempotent retry: same capture → same path
    });
    if (error) return;
    await supabase.from('entries').update({ audio_path: path }).eq('id', entryId);
  } catch {
    // fall through — deletion below is the safe direction
  } finally {
    discardRecording(audioUri);
  }
}
