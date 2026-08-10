import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { clearDemoData, seedDemoData } from '@/features/entries/seedDemoData';
import { entriesKey } from '@/features/entries/queries';
import { colors, fonts, radii, spacing, type } from '@/theme/tokens';

// Phase 2: theme + launch toggles, audio retention, export JSON, delete account.
export default function SettingsScreen() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      queryClient.invalidateQueries({ queryKey: entriesKey });
      Alert.alert('done', label);
    } catch (e) {
      Alert.alert("couldn't do that", e instanceof Error ? e.message : 'try again?');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
        <Ionicons name="chevron-back" size={22} color={colors.ink} />
        <Text style={styles.backLabel}>back</Text>
      </Pressable>
      <View style={styles.header}>
        <Text style={type.display2}>settings</Text>
      </View>
      <Card style={styles.card}>
        <Text style={type.caption}>session</Text>
        <Text style={type.bodyMuted}>
          {auth.status === 'ready' ? `anonymous · ${auth.session.user.id}` : auth.status}
        </Text>
      </Card>

      {__DEV__ ? (
        <>
          <Text style={styles.devLabel}>dev tools</Text>
          <Card style={styles.card}>
            <Pressable
              style={[styles.devButton, busy && styles.devButtonBusy]}
              disabled={busy}
              onPress={() => run('seeded 5 demo entries over 4 days', seedDemoData)}
            >
              <Text style={styles.devButtonLabel}>seed demo data</Text>
            </Pressable>
            <Pressable
              style={[styles.devButton, busy && styles.devButtonBusy]}
              disabled={busy}
              onPress={() => run('seeded entries removed', clearDemoData)}
            >
              <Text style={[styles.devButtonLabel, styles.devDanger]}>clear seeded data</Text>
            </Pressable>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backButton: {
    marginTop: spacing.sm,
    marginLeft: -6,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  backLabel: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
  },
  header: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  card: {
    gap: spacing.xs,
  },
  devLabel: {
    marginTop: spacing.stackLoose,
    marginBottom: spacing.sm,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  devButton: {
    height: 44,
    borderRadius: radii.field,
    backgroundColor: colors.violetTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devButtonBusy: {
    opacity: 0.5,
  },
  devButtonLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.violet,
  },
  devDanger: {
    color: colors.danger,
  },
});
