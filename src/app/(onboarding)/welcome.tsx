import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { Screen } from '@/components/ui/Screen';
import { colors, fonts, spacing, type } from '@/theme/tokens';

export default function WelcomeScreen() {
  return (
    <Screen>
      <View style={styles.orbArea}>
        <EchoOrb size={160} />
      </View>
      <View style={styles.copy}>
        <Text style={type.display}>say it. it's saved.</Text>
        <Text style={type.bodyMuted}>
          talk for 15 seconds — echolog turns it into your journal, habits, and mood.
        </Text>
      </View>
      <Pressable style={styles.cta} onPress={() => router.replace('/')}>
        <Text style={styles.ctaLabel}>get started</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  orbArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginBottom: spacing.xl,
  },
  ctaLabel: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.bg,
  },
});
