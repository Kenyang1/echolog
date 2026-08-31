import { File } from 'expo-file-system';

import { discardRecording } from '@/features/recording/audioFiles';
import { supabase } from '@/lib/supabase';

// The keep_audio opt-in made real (SPEC §6 Storage, §9.1; audit B1/B2):
// after a successful save, an opted-in user's take uploads to the private
// `audio` bucket (0004_audio_bucket.sql) and entries.audio_path records it.

/** {user_id}/{entry_id}.m4a — the path shape the storage policy scopes.
 *  (The policy itself is SQL and not assertable from jest; this helper is
 *  the single place the client builds the shape.) */
export function audioStoragePath(userId: string, entryId: string): string {
  return `${userId}/${entryId}.m4a`;
}

/** Upload a kept take and stamp entries.audio_path — then delete the local
 *  file EITHER WAY. Runs in the background after the save commits
 *  (reliability gate): quiet and best-effort, because the entry is already
 *  durable and failing to retain degrades to the default (deleted) state —
 *  never a blocked save, never audio lingering on disk untracked.
 *
 *  `ownerUserId` is the identity the entry was saved under: if the live
 *  session is anyone else (a sign-out raced the save — privacy gate BLOCK),
 *  nothing uploads; one user's voice must never land in another's storage. */
export async function retainAudio(
  entryId: string,
  audioUri: string,
  ownerUserId: string
): Promise<void> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user.id !== ownerUserId) return;
    const path = audioStoragePath(ownerUserId, entryId);
    const bytes = await new File(audioUri).bytes();
    const { error } = await supabase.storage.from('audio').upload(path, bytes, {
      contentType: 'audio/mp4',
      upsert: true, // idempotent retry: same capture → same path
    });
    if (error) return;
    // Rows-returned, not a count header (re-verify gate): an un-selected
    // 204 PATCH may omit content-range, and a null count here would delete
    // the object we just stamped — silently breaking keep_audio for every
    // user. .select() makes the outcome unambiguous.
    const { data: stamped, error: stampError } = await supabase
      .from('entries')
      .update({ audio_path: path })
      .eq('id', entryId)
      .select('id');
    if (stampError || !stamped || stamped.length === 0) {
      // The row refused the stamp — deleted mid-upload, or an identity
      // boundary. An unreferenced object must not linger (privacy gate).
      await supabase.storage
        .from('audio')
        .remove([path])
        .then(
          () => {},
          () => {}
        );
    }
  } catch {
    // fall through — deletion below is the safe direction
  } finally {
    discardRecording(audioUri);
  }
}
