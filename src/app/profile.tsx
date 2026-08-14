import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAuth, useIsAnonymous } from '@/features/auth/AuthProvider';
import { useEntries } from '@/features/entries/queries';
import { streakDays } from '@/features/progress/compute';
import { usePreferences, type EchoTint } from '@/features/settings/preferences';
import { useProfile, useUpdateProfile } from '@/features/settings/profileQueries';
import { languageTag, t } from '@/locales/i18n';
import { colors, fonts, moodRamp, radii, spacing, type } from '@/theme/tokens';

// Artboard 08 — profile: who you are here, how long you've been at it, and
// Echo's tint. Faceless orbs only (PDS): the tint swatches are Echo's hues,
// never little characters.

const TINTS: { key: EchoTint; color: string }[] = [
  { key: 'default', color: colors.echo1 },
  { key: 'violet', color: moodRamp[0] },
  { key: 'teal', color: moodRamp[2] },
  { key: 'amber', color: moodRamp[3] },
  { key: 'coral', color: moodRamp[4] },
];

export default function ProfileScreen() {
  const auth = useAuth();
  const isAnonymous = useIsAnonymous();
  const { data: profile } = useProfile();
  const { data: entries } = useEntries();
  const updateProfile = useUpdateProfile();
  const { prefs, update } = usePreferences();
  const [name, setName] = useState<string | null>(null);

  const displayName = name ?? profile?.display_name ?? '';
  const nameDirty = name !== null && name !== (profile?.display_name ?? '');

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(languageTag, {
        month: 'long',
        year: 'numeric',
      })
    : null;

  const entryCount = entries?.length ?? 0;
  const streak = streakDays(entries);

  const saveName = () => {
    updateProfile.mutate(
      { display_name: displayName.trim() || null },
      {
        onSuccess: () => setName(null),
        onError: (e) =>
          Alert.alert(t('profile.saveError'), e instanceof Error ? e.message : ''),
      }
    );
  };

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
          <Text style={styles.backLabel}>{t('common.back')}</Text>
        </Pressable>

        <Text style={type.display2}>{t('profile.title')}</Text>

        <Card style={styles.summaryCard}>
          <Text style={styles.name}>
            {displayName || t('profile.noName')}
          </Text>
          {memberSince ? (
            <Text style={styles.since}>{t('profile.since', { date: memberSince })}</Text>
          ) : null}
          <Text style={styles.stats}>
            {t(entryCount === 1 ? 'profile.statsOne' : 'profile.statsMany', {
              entries: entryCount,
              days: streak,
            })}
          </Text>
        </Card>

        <Text style={styles.sectionLabel}>{t('profile.echoTint')}</Text>
        <Card style={styles.tintCard}>
          {TINTS.map((tint) => (
            <Pressable
              key={tint.key}
              onPress={() => update('echoTint', tint.key)}
              style={[styles.tintDot, prefs.echoTint === tint.key && styles.tintDotActive]}
            >
              <View style={[styles.tintFill, { backgroundColor: tint.color }]} />
            </Pressable>
          ))}
        </Card>

        <Text style={styles.sectionLabel}>{t('profile.details')}</Text>
        <Card style={styles.detailsCard}>
          <Text style={styles.fieldLabel}>{t('profile.name')}</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setName}
            placeholder={t('profile.namePlaceholder')}
            placeholderTextColor={colors.inkSoft}
          />
          {nameDirty ? (
            <Pressable style={styles.saveButton} onPress={saveName} disabled={updateProfile.isPending}>
              <Text style={styles.saveLabel}>
                {updateProfile.isPending ? t('profile.saving') : t('profile.saveName')}
              </Text>
            </Pressable>
          ) : null}

          <Text style={[styles.fieldLabel, styles.fieldSpacer]}>{t('profile.email')}</Text>
          <Text style={styles.fieldValue}>
            {auth.status === 'ready' && !isAnonymous
              ? (auth.session.user.email ?? t('profile.noEmail'))
              : t('profile.anonymous')}
          </Text>
        </Card>

        <Pressable style={styles.settingsRow} onPress={() => router.push('/settings')}>
          <Text style={styles.settingsLabel}>{t('profile.settings')}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
        </Pressable>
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
  summaryCard: {
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  name: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    color: colors.ink,
  },
  since: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.inkSoft,
  },
  stats: {
    marginTop: spacing.xs,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.violet,
  },
  sectionLabel: {
    marginTop: spacing.stackLoose,
    marginBottom: spacing.sm,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  tintCard: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  tintDot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tintDotActive: {
    borderColor: colors.violet,
  },
  tintFill: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  detailsCard: {
    gap: spacing.xs,
  },
  fieldLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  fieldSpacer: {
    marginTop: spacing.md,
  },
  fieldValue: {
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  input: {
    height: 44,
    borderRadius: radii.field,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.wash,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  saveButton: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.violetTint,
    justifyContent: 'center',
  },
  saveLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.violet,
  },
  settingsRow: {
    marginTop: spacing.stackLoose,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  settingsLabel: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
  },
});
