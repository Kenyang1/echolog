import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

// Wired into first-launch flow later in Phase 1; routes exist so navigation
// structure is final from Day 1.
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.stage },
      }}
    />
  );
}
