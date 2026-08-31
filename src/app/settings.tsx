import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAuth, useIsAnonymous } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';
import { entriesKey } from '@/features/entries/queries';
import { getOutboxItems } from '@/features/outbox/outboxStore';
import { clearDemoData, seedDemoData } from '@/features/entries/seedDemoData';
import { exportData } from '@/features/settings/exportData';
import { usePreferences } from '@/features/settings/preferences';
import { deleteAccount, useProfile, useUpdateProfile } from '@/features/settings/profileQueries';
import { t } from '@/locales/i18n';
import { colors, fonts, radii, spacing, type } from '@/theme/tokens';

// Artboard 09 + SPEC §9.6: the privacy controls that make the promises real
// — audio retention is opt-IN, export hands over everything, deletion is
// permanent and reachable in two taps (App Store 5.1.1(v) requires it).

type RowProps = {
  title: string;
  description?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
};

function ToggleRow({ title, description, value, onValueChange }: RowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: colors.violet, false: colors.line }}
        thumbColor={colors.card}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const auth = useAuth();
  const isAnonymous = useIsAnonymous();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const { prefs, update } = usePreferences();
  const [busy, setBusy] = useState(false);

  const runDev = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      queryClient.invalidateQueries({ queryKey: entriesKey });
      Alert.alert(t('common.done'), label);
    } catch (e) {
      Alert.alert(t('settings.actionFailed'), e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  const onExport = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await exportData();
    } catch (e) {
      Alert.alert(t('settings.export.failed'), e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  const confirmSignOut = () => {
    // Sign-out clears the queue (audit B4) — the warning must say so, same
    // as the login path's (re-verify gate: symmetry of "words at stake").
    const message =
      getOutboxItems().length > 0
        ? `${t('settings.signOut.message')}\n\n${t('auth.localEntriesWarning.pendingNotesSuffix')}`
        : t('settings.signOut.message');
    Alert.alert(t('settings.signOut.title'), message, [
      { text: t('settings.signOut.stay'), style: 'cancel' },
      {
        text: t('settings.signOut.confirm'),
        style: 'destructive',
        onPress: () =>
          signOut().catch((e) =>
            Alert.alert(t('settings.signOut.failed'), e instanceof Error ? e.message : '')
          ),
      },
    ]);
  };

  // Two steps on purpose: this erases everything, everywhere, forever.
  const confirmDelete = () => {
    Alert.alert(t('settings.deleteAccount.title'), t('settings.deleteAccount.message'), [
      { text: t('settings.deleteAccount.keep'), style: 'cancel' },
      {
        text: t('settings.deleteAccount.continue'),
        style: 'destructive',
        onPress: () =>
          Alert.alert(
            t('settings.deleteAccount.finalTitle'),
            t('settings.deleteAccount.finalMessage'),
            [
              { text: t('settings.deleteAccount.keep'), style: 'cancel' },
              {
                text: t('settings.deleteAccount.confirm'),
                style: 'destructive',
                onPress: async () => {
                  setBusy(true);
                  try {
                    await deleteAccount();
                    queryClient.clear();
                    router.replace('/');
                  } catch (e) {
                    Alert.alert(
                      t('settings.deleteAccount.failed'),
                      e instanceof Error ? e.message : ''
                    );
                  } finally {
                    setBusy(false);
                  }
                },
              },
            ]
          ),
      },
    ]);
  };

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
          <Text style={styles.backLabel}>{t('common.back')}</Text>
        </Pressable>

        <Text style={type.display2}>{t('settings.title')}</Text>

        <Text style={styles.sectionLabel}>{t('settings.sections.account')}</Text>
        <Card style={styles.card}>
          {auth.status !== 'ready' ? (
            <Text style={styles.rowDescription}>{auth.status}</Text>
          ) : isAnonymous ? (
            <>
              <Text style={styles.rowDescription}>{t('settings.account.anonymous')}</Text>
              <Pressable
                style={styles.primaryButton}
                onPress={() => router.push('/auth?mode=signup')}
              >
                <Text style={styles.primaryLabel}>{t('settings.account.createAccount')}</Text>
              </Pressable>
              <Pressable
                style={styles.ghostButton}
                onPress={() => router.push('/auth?mode=login')}
                hitSlop={8}
              >
                <Text style={styles.ghostLabel}>{t('settings.account.logIn')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.rowValue}>
                {auth.session.user.email ?? auth.session.user.id}
              </Text>
              <Pressable style={styles.ghostButton} onPress={confirmSignOut} hitSlop={8}>
                <Text style={[styles.ghostLabel, styles.dangerLabel]}>
                  {t('settings.account.signOut')}
                </Text>
              </Pressable>
            </>
          )}
        </Card>

        <Text style={styles.sectionLabel}>{t('settings.sections.feel')}</Text>
        <Card style={styles.card}>
          <ToggleRow
            title={t('settings.haptics.title')}
            description={t('settings.haptics.description')}
            value={prefs.haptics}
            onValueChange={(next) => update('haptics', next)}
          />
        </Card>

        <Text style={styles.sectionLabel}>{t('settings.sections.privacy')}</Text>
        <Card style={styles.card}>
          <ToggleRow
            title={t('settings.keepAudio.title')}
            description={t('settings.keepAudio.description')}
            value={profile?.keep_audio ?? false}
            onValueChange={(next) => updateProfile.mutate({ keep_audio: next })}
          />
          <View style={styles.divider} />
          <Pressable style={styles.actionRow} onPress={onExport} disabled={busy}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{t('settings.export.title')}</Text>
              <Text style={styles.rowDescription}>{t('settings.export.description')}</Text>
            </View>
            <Ionicons name="share-outline" size={18} color={colors.inkSoft} />
          </Pressable>
          <View style={styles.divider} />
          <Pressable style={styles.actionRow} onPress={confirmDelete} disabled={busy}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, styles.dangerLabel]}>
                {t('settings.deleteAccount.rowTitle')}
              </Text>
              <Text style={styles.rowDescription}>
                {t('settings.deleteAccount.rowDescription')}
              </Text>
            </View>
          </Pressable>
        </Card>

        {__DEV__ ? (
          <>
            <Text style={styles.sectionLabel}>{t('settings.sections.dev')}</Text>
            <Card style={styles.card}>
              <Pressable
                style={[styles.devButton, busy && styles.busy]}
                disabled={busy}
                onPress={() => runDev(t('settings.dev.seeded'), seedDemoData)}
              >
                <Text style={styles.devLabel}>{t('settings.dev.seed')}</Text>
              </Pressable>
              <Pressable
                style={[styles.devButton, busy && styles.busy]}
                disabled={busy}
                onPress={() => runDev(t('settings.dev.cleared'), clearDemoData)}
              >
                <Text style={[styles.devLabel, styles.dangerLabel]}>
                  {t('settings.dev.clear')}
                </Text>
              </Pressable>
            </Card>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
  },
  backButton: {
    marginTop: spacing.sm,
    marginLeft: -6,
    marginBottom: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  backLabel: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
  },
  sectionLabel: {
    marginTop: spacing.stackLoose,
    marginBottom: spacing.sm,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  card: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
  },
  rowDescription: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
  },
  rowValue: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.ink,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(28,22,51,0.08)',
    marginVertical: spacing.xs,
  },
  primaryButton: {
    marginTop: spacing.sm,
    height: 44,
    borderRadius: radii.field,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.card,
  },
  ghostButton: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  ghostLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.violet,
  },
  dangerLabel: {
    color: colors.danger,
  },
  devButton: {
    height: 44,
    borderRadius: radii.field,
    backgroundColor: colors.violetTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.violet,
  },
  busy: {
    opacity: 0.5,
  },
});
