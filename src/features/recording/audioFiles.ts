import { File, Paths } from 'expo-file-system';

import { newClientId } from '@/lib/ids';

/** Best-effort deletion of a recording the pipeline no longer needs
 *  (SPEC.md §9.1 "audio is ephemeral by default"; audit B1). Every branch
 *  that is done with the m4a calls this, so voice never lingers on disk. */
export function discardRecording(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // Already gone or never materialized — the goal state is "no file",
    // so either way we are done.
  }
}

/** Move a kept take out of the volatile OS cache into document custody,
 *  named inside the outbox sweep's ob-* namespace: if every in-memory owner
 *  dies (app killed on Review), the next launch's sweepOrphanAudio reclaims
 *  it — a kept take is never both untracked and unreclaimed (privacy + qa
 *  gates). Falls back to the original uri if the move fails; the cache is
 *  OS-purged eventually, which is the acceptable degraded state. */
export function stashKeptTake(uri: string): string {
  try {
    const destination = new File(Paths.document, `ob-keep-${newClientId()}.m4a`);
    new File(uri).move(destination);
    return destination.uri;
  } catch {
    return uri;
  }
}
