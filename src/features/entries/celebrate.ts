// One-shot hand-off from the Review screen's save to the Talk screen's
// bloom. Echo blooms once on save — except for low-mood entries, which
// get a quiet acknowledgment instead (PDS: never celebrate a sad entry).

type SaveCelebration = { moodScore: number | null };

let pending: SaveCelebration | null = null;

export function setSaveCelebration(moodScore: number | null): void {
  pending = { moodScore };
}

export function consumeSaveCelebration(): SaveCelebration | null {
  const value = pending;
  pending = null;
  return value;
}
