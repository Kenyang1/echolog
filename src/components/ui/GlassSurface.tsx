import { BlurView } from 'expo-blur';
import type { PropsWithChildren } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii } from '@/theme/tokens';

// Light-mode glassmorphism (DESIGN.md v1.2, approved PDS change):
// rgba(255,255,255,0.55) + 22px blur + 75% white hairline.
//
// Android: real-time backdrop blur is expensive and inconsistent there, so
// it gets a higher-opacity fill and no blur — same read, no jank.
const BLUR_INTENSITY = 22;
const IOS_FILL = 'rgba(255,255,255,0.55)';
const ANDROID_FILL = 'rgba(255,255,255,0.85)';
const HAIRLINE = 'rgba(255,255,255,0.75)';

export const canBlur = Platform.OS === 'ios';

type Props = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  radius?: number;
}>;

export function GlassSurface({ children, style, radius = radii.card }: Props) {
  if (!canBlur) {
    return (
      <View style={[styles.base, { borderRadius: radius, backgroundColor: ANDROID_FILL }, style]}>
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.base, { borderRadius: radius }, style]}>
      <BlurView
        intensity={BLUR_INTENSITY}
        tint="light"
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        pointerEvents="none"
      />
      <View
        style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: IOS_FILL }]}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderColor: HAIRLINE,
    overflow: 'hidden',
    // One soft ink-tinted shadow — depth still comes from Echo's glow.
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
});
