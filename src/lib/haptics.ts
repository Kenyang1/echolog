import * as Haptics from 'expo-haptics';

// PDS motion rules: a light tick on record start/stop, a soft success on
// confirm. Errors are shown calmly, never buzzed.

export function tick(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function success(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
