import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { colors, controls, fonts, spacing, type } from '@/theme/tokens';

export default function ProgressScreen() {
  return (
    <Screen style={styles.root}>
      <View style={styles.header}>
        <Text style={type.display2}>progress</Text>
      </View>
      <Card style={styles.streakCard}>
        <Text style={styles.streakNumber}>0</Text>
        <Text style={type.hand}>days of showing up</Text>
        <Text style={styles.hint}>log anything today to start</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: controls.tabBarClearance,
  },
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
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 62,
    color: colors.ink,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkSoft,
  },
});
