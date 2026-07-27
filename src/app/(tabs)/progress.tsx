import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { colors, fonts, spacing, type } from '@/theme/tokens';

export default function ProgressScreen() {
  return (
    <Screen>
      <View style={styles.header}>
        <Text style={type.display}>progress</Text>
      </View>
      <Card style={styles.streakCard}>
        <Text style={styles.streakNumber}>0</Text>
        <Text style={type.bodyMuted}>days of showing up</Text>
        <Text style={styles.hint}>log anything today to start</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  streakCard: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
  },
  streakNumber: {
    fontFamily: fonts.bold,
    fontSize: 56,
    color: colors.textPrimary,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textFaint,
  },
});
