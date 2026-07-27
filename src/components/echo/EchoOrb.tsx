import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

// Day-1 placeholder Echo: layered translucent circles with a 4s breathing
// loop (SPEC.md §5 "Idle"). The Skia version with mic-amplitude ripples
// replaces the internals on Day 6 — keep this component's API stable.
export function EchoOrb({ size = 200 }: { size?: number }) {
  const breathe = useSharedValue(0);

  useEffect(() => {
    breathe.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [breathe]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + breathe.value * 0.08 }],
    opacity: 0.5 - breathe.value * 0.2,
  }));

  const coreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + breathe.value * 0.04 }],
  }));

  const circle = (d: number) => ({ width: d, height: d, borderRadius: d / 2 });

  return (
    <View style={[styles.container, circle(size)]}>
      <Animated.View style={[styles.halo, circle(size), haloStyle]} />
      <Animated.View style={[styles.mid, circle(size * 0.72), coreStyle]} />
      <Animated.View style={[styles.core, circle(size * 0.44), coreStyle]}>
        <View style={[styles.highlight, circle(size * 0.2)]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    backgroundColor: colors.accent,
    opacity: 0.5,
  },
  mid: {
    position: 'absolute',
    backgroundColor: colors.accent,
    opacity: 0.16,
  },
  core: {
    backgroundColor: colors.accent,
    opacity: 0.92,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent,
    shadowOpacity: 0.6,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  highlight: {
    backgroundColor: 'rgba(255,255,255,0.35)',
    transform: [{ translateX: -8 }, { translateY: -8 }],
  },
});
