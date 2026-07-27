import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, spacing } from '@/theme/tokens';

type Props = { label: string; tone?: 'neutral' | 'accent' };

export function Chip({ label, tone = 'neutral' }: Props) {
  const accent = tone === 'accent';
  return (
    <View style={[styles.chip, accent && styles.chipAccent]}>
      <Text style={[styles.label, accent && styles.labelAccent]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    backgroundColor: colors.surface,
    borderColor: colors.surfaceBorder,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    alignSelf: 'flex-start',
  },
  chipAccent: {
    borderColor: colors.accent,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
  },
  labelAccent: {
    color: colors.accent,
  },
});
