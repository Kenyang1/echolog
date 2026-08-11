import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAuth, useIsAnonymous } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';
import { clearDemoData, seedDemoData } from '@/features/entries/seedDemoData';
import { entriesKey } from '@/features/entries/queries';
import { t } from '@/locales/i18n';
import { colors, fonts, radii, spacing, type } from '@/theme/tokens';

// Phase 2: theme + launch toggles, audio retention, export JSON, delete account.
export default function SettingsScreen() {
  const auth = useAuth();
  const isAnonymous = useIsAnonymous();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const confirmSignOut = () => {
    Alert.alert(t('settings.signOutConfirm.title'), t('settings.signOutConfirm.message'), [
      { text: t('settings.signOutConfirm.stay'), style: 'cancel' },
      {
        text: t('settings.signOutConfirm.confirm'),
        style: 'destructive',
        onPress: () =>
          signOut().catch((e) =>
            Alert.alert(
              t('settings.signOutConfirm.errorTitle'),
              e instanceof Error ? e.message : t('common.tryAgainQuestion')
            )
          ),
      },
    ]);
  };

  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      queryClient.invalidateQueries({ queryKey: entriesKey });
      Alert.alert(t('settings.action.successTitle'), label);
    } catch (e) {
      Alert.alert(
        t('settings.action.errorTitle'),
        e instanceof Error ? e.message : t('common.tryAgainQuestion')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
        <Ionicons name="chevron-back" size={22} color={colors.ink} />
        <Text style={styles.backLabel}>{t('settings.back')}</Text>
      </Pressable>
      <View style={styles.header}>
        <Text style={type.display2}>{t('settings.title')}</Text>
      </View>
      <Card style={styles.card}>
        <Text style={type.caption}>{t('settings.account')}</Text>
        {auth.status !== 'ready' ? (
          <Text style={type.bodyMuted}>
            {t(`settings.status.${auth.status}`)}
          </Text>
        ) : isAnonymous ? (
          <>
            <Text style={type.bodyMuted}>{t('settings.anonymousMessage')}</Text>
            <Pressable
              style={styles.accountButton}
              onPress={() => router.push('/auth?mode=signup')}
            >
              <Text style={styles.accountButtonLabel}>{t('settings.createAccount')}</Text>
            </Pressable>
            <Pressable
              style={styles.accountGhost}
              onPress={() => router.push('/auth?mode=login')}
              hitSlop={8}
            >
              <Text style={styles.accountGhostLabel}>{t('settings.loginPrompt')}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={type.bodyMuted}>
              {auth.session.user.email ?? auth.session.user.id}
            </Text>
            <Pressable style={styles.accountGhost} onPress={confirmSignOut} hitSlop={8}>
              <Text style={[styles.accountGhostLabel, styles.signOutLabel]}>
                {t('settings.signOut')}
              </Text>
            </Pressable>
          </>
        )}
      </Card>

      {__DEV__ ? (
        <>
          <Text style={styles.devLabel}>{t('settings.devTools')}</Text>
          <Card style={styles.card}>
            <Pressable
              style={[styles.devButton, busy && styles.devButtonBusy]}
              disabled={busy}
              onPress={() => run(t('settings.seedSuccess'), seedDemoData)}
            >
              <Text style={styles.devButtonLabel}>{t('settings.seedDemoData')}</Text>
            </Pressable>
            <Pressable
              style={[styles.devButton, busy && styles.devButtonBusy]}
              disabled={busy}
              onPress={() => run(t('settings.clearSuccess'), clearDemoData)}
            >
              <Text style={[styles.devButtonLabel, styles.devDanger]}>
                {t('settings.clearDemoData')}
              </Text>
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
  accountButton: {
    marginTop: spacing.sm,
    height: 44,
    borderRadius: radii.field,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountButtonLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.card,
  },
  accountGhost: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  accountGhostLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.violet,
  },
  signOutLabel: {
    color: colors.danger,
  },
});
