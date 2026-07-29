import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { clearPendingEntry, getPendingEntry } from '@/features/parsing/pendingEntry';
import { colors, controls, fonts, radii, spacing, type } from '@/theme/tokens';

// Day 3 dev view: proves speak → transcribe → parse end to end by showing the
// raw pipeline output. Day 4 replaces this with the real Review & Confirm
// screen (artboard 04: editable log cards, mood row, journal, save/discard).
export default function ReviewScreen() {
  const pending = getPendingEntry();

  if (!pending) {
    return (
      <View style={styles.root}>
        <EmptyState
          title="nothing to review"
          hint="record something on the talk screen first."
        />
      </View>
    );
  }

  const close = () => {
    clearPendingEntry();
    router.back();
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={type.eyebrow}>DAY 3 · PIPELINE OUTPUT</Text>
        <Text style={[type.display2, styles.headline]}>here's what we heard</Text>

        <Text style={styles.sectionLabel}>transcript</Text>
        <View style={styles.block}>
          <Text style={type.body}>{pending.transcript}</Text>
        </View>

        <Text style={styles.sectionLabel}>
          parsed · {pending.model} · {pending.latencyMs}ms
        </Text>
        <View style={styles.block}>
          <Text style={styles.mono}>{JSON.stringify(pending.parsed, null, 2)}</Text>
        </View>

        <Text style={styles.note}>
          the real review screen — editable cards, mood, save — lands on day 4.
        </Text>

        <Pressable style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]} onPress={close}>
          <Text style={styles.ctaLabel}>close</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  content: {
    padding: spacing.gutter,
    paddingBottom: spacing.xxl,
  },
  headline: {
    marginTop: 6,
    marginBottom: spacing.lg,
  },
  sectionLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
    marginBottom: spacing.sm,
  },
  block: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.field,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  mono: {
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink,
  },
  note: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkSoft,
    marginBottom: spacing.lg,
  },
  cta: {
    height: controls.primaryHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: {
    backgroundColor: colors.violetPress,
  },
  ctaLabel: {
    fontFamily: fonts.displayBold,
    fontSize: 16,
    color: colors.stageInk,
  },
});
