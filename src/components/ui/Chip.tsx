import { StyleSheet, Text, View } from 'react-native';

import { GlassSurface } from '@/components/ui/GlassSurface';
import { colors, controls, fonts, radii, spacing } from '@/theme/tokens';

type Props = { label: string; tone?: 'neutral' | 'tonal' };

export function Chip({ label, tone = 'neutral' }: Props) {
  if (tone === 'tonal') {
    return (
      <View style={[styles.chip, styles.chipTonal]}>
        <Text style={[styles.label, styles.labelTonal]}>{label}</Text>
      </View>
    );
  }
  return (
    <GlassSurface radius={radii.pill} style={styles.chip}>
      <Text style={styles.label}>{label}</Text>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: controls.chipHeight,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  chipTonal: {
    backgroundColor: colors.violetTint,
    borderWidth: 1,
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
