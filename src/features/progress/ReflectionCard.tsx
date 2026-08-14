import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import {
  NotEnoughEntries,
  useGenerateReflection,
  useReflection,
} from '@/features/progress/reflectionQueries';
import { lastCompleteWeekStart } from '@/features/progress/moodTrend';
import { languageTag, t } from '@/locales/i18n';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

// The weekly reflection: Echo's one calm observation about last week.
// Generation is an explicit tap — it costs money and should never surprise
// the user or the bill. Flagged as a Plus feature in DESIGN v1.2; free
// during beta (the gate lands with the Day-15 monetization rails).

function weekLabel(weekStart: string): string {
  const start = new Date(`${weekStart}T12:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString(languageTag, { month: 'short', day: 'numeric' }).toLowerCase();
  return `${fmt(start)} – ${fmt(end)}`;
}

export function ReflectionCard() {
  const weekStart = lastCompleteWeekStart();
  const { data: reflection, isPending } = useReflection(weekStart);
  const generate = useGenerateReflection(weekStart);

  const onGenerate = () => {
    generate.mutate(undefined, {
      onError: (error) => {
        if (error instanceof NotEnoughEntries) {
          Alert.alert(
            t('progress.reflection.notEnough.title'),
            t('progress.reflection.notEnough.message')
          );
          return;
        }
        Alert.alert(
          t('progress.reflection.error.title'),
          error instanceof Error ? error.message : t('common.somethingWentWrongTryAgain')
        );
      },
    });
  };

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t('progress.reflection.title')}</Text>
        <Text style={styles.week}>{weekLabel(weekStart)}</Text>
      </View>

      {isPending ? (
        <ActivityIndicator color={colors.violet} style={styles.spinner} />
      ) : reflection ? (
        <Text style={styles.body}>{reflection.body}</Text>
      ) : (
        <>
          <Text style={styles.empty}>{t('progress.reflection.empty')}</Text>
          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
              generate.isPending && styles.buttonBusy,
            ]}
            onPress={onGenerate}
            disabled={generate.isPending}
          >
            {generate.isPending ? (
              <ActivityIndicator color={colors.violet} />
            ) : (
              <Text style={styles.buttonLabel}>{t('progress.reflection.cta')}</Text>
            )}
          </Pressable>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 17,
    color: colors.ink,
  },
  week: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.inkSoft,
  },
  spinner: {
    marginVertical: spacing.md,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 25,
    color: colors.ink,
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkSoft,
  },
  button: {
    marginTop: spacing.xs,
    height: 44,
    borderRadius: radii.field,
    backgroundColor: colors.violetTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    backgroundColor: colors.violetTintPress,
  },
  buttonBusy: {
    opacity: 0.6,
  },
  buttonLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.violet,
  },
});
