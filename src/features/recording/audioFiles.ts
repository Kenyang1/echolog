import { File } from 'expo-file-system';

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
