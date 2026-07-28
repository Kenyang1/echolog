import { StyleSheet, Text, View } from 'react-native';

import { colors, controls, fonts, radii, spacing } from '@/theme/tokens';

type Props = { label: string; tone?: 'neutral' | 'tonal' };

export function Chip({ label, tone = 'neutral' }: Props) {
  const tonal = tone === 'tonal';
  return (
    <View style={[styles.chip, tonal && styles.chipTonal]}>
      <Text style={[styles.label, tonal && styles.labelTonal]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: controls.chipHeight,
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  chipTonal: {
    backgroundColor: colors.violetTint,
    borderColor: colors.violetTint,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.inkSoft,
  },
  labelTonal: {
    color: colors.violet,
  },
});
