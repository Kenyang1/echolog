import * as Haptics from 'expo-haptics';

import { getPreferences } from '@/features/settings/preferences';

// PDS motion rules: a light tick on record start/stop, a soft success on
// confirm. Errors are shown calmly, never buzzed. Both respect the
// device-local haptics preference.

export function tick(): void {
  if (!getPreferences().haptics) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function success(): void {
  if (!getPreferences().haptics) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
