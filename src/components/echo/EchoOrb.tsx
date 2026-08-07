import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { colors, durations } from '@/theme/tokens';

// Echo per PDS v1.1, gradients copied verbatim from the locked mock
// (design/mock/echolog-design.dc.html, artboards 02 + 03):
//   halo  radial: violet 36% → teal 10% @52% → transparent @70% (42%/12% listening)
//   rings 1.5px: teal 20% / violet 30% / violet 48% at insets 0 / 11% / 22%
//   core  radial at 50%/42%: #8E7BFF to 38%, then → #5EEAD4
// States (SPEC.md §5): idle breathes 1.0→1.04 over 4s; listening adds three
// staggered level-driven ripples; thinking shrinks slightly with a 1.5s
// core shimmer; bloom fires one 800ms expanding ring — never on low mood.
type Props = {
  size?: number;
  /** Recording state: stronger halo + emanating ripples. */
  listening?: boolean;
  /** Live mic level 0..1 — nudges orb scale and ripple reach. */
  level?: number;
  /** Pipeline in flight: slight shrink + core shimmer. */
  thinking?: boolean;
  /** Increment to fire one save bloom (the caller skips this for mood ≤ 2). */
  bloom?: number;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RIPPLE_COLORS = [
  'rgba(142,123,255,0.55)',
  'rgba(142,123,255,0.45)',
  'rgba(94,234,212,0.40)',
] as const;

function Ripple({
  size,
  color,
  delay,
  levelSv,
}: {
  size: number;
  color: string;
  delay: number;
  levelSv: SharedValue<number>;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: 2800, easing: Easing.out(Easing.quad) }), -1, false)
    );
  }, [delay, progress]);

  // Mock ripple starts at inset 30% (40% of the orb box).
  const d = size * 0.4;

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        scale: interpolate(progress.value, [0, 1], [0.85, 1.6 + levelSv.value * 1.1]),
      },
    ],
    opacity: interpolate(
      progress.value,
      [0, 0.75, 1],
      [0.4 + levelSv.value * 0.35, 0.2, 0]
    ),
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ripple,
        {
          width: d,
          height: d,
          borderRadius: d / 2,
          top: (size - d) / 2,
          left: (size - d) / 2,
          borderColor: color,
        },
        style,
      ]}
    />
  );
}

export function EchoOrb({
  size = 128,
  listening = false,
  level = 0,
  thinking = false,
  bloom = 0,
}: Props) {
  const breathe = useSharedValue(0);
  const levelSv = useSharedValue(0);
  const thinkingSv = useSharedValue(0);
  const shimmer = useSharedValue(0);
  const bloomSv = useSharedValue(1);
  const lastBloom = useRef(bloom);
  const uid = useRef(`e${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    breathe.value = withRepeat(
      withTiming(1, { duration: durations.echoBreathe / 2, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [breathe]);

  useEffect(() => {
    // Spring toward the live mic level for organic overshoot-and-settle
    // motion instead of a linear fade (PDS: Echo owns the big motion).
    levelSv.value = withSpring(level, { damping: 12, stiffness: 220, mass: 0.6 });
  }, [level, levelSv]);

  useEffect(() => {
    thinkingSv.value = withTiming(thinking ? 1 : 0, { duration: durations.ui });
    if (thinking) {
      shimmer.value = withRepeat(
        withTiming(1, { duration: 750, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      );
    } else {
      cancelAnimation(shimmer);
      shimmer.value = withTiming(0, { duration: durations.ui });
    }
  }, [thinking, thinkingSv, shimmer]);

  useEffect(() => {
    if (bloom !== lastBloom.current) {
      lastBloom.current = bloom;
      bloomSv.value = 0;
      bloomSv.value = withTiming(1, {
        duration: durations.echoBloom,
        easing: Easing.out(Easing.quad),
      });
    }
  }, [bloom, bloomSv]);

  const orbStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + breathe.value * 0.04 + levelSv.value * 0.14 - thinkingSv.value * 0.05 },
    ],
  }));

  // Mock echo-shimmer keyframes: inner glow oscillates opacity 0.5 ↔ 1.
  const coreGlowProps = useAnimatedProps(() => ({
    opacity: 1 - thinkingSv.value * 0.5 + shimmer.value * thinkingSv.value * 0.5,
  }));

  // Mock echo-bloom keyframes: scale 0.9 → 2.1, opacity 0.7 → 0, one shot.
  const bloomStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(bloomSv.value, [0, 1], [0.9, 2.1]) }],
    opacity: bloomSv.value === 1 ? 0 : interpolate(bloomSv.value, [0, 1], [0.7, 0]),
  }));

  // The svg canvas covers the halo (inset -46% → 1.92× the ring diameter).
  const canvas = size * 1.92;
  const c = canvas / 2;
  const ringR = (inset: number) => (size * (1 - inset * 2)) / 2;
  const haloCenter = listening ? 0.42 : 0.36;
  const haloMid = listening ? 0.12 : 0.1;

  return (
    <Animated.View style={[{ width: size, height: size }, orbStyle]}>
      <Svg
        width={canvas}
        height={canvas}
        viewBox={`0 0 ${canvas} ${canvas}`}
        style={{ position: 'absolute', top: (size - canvas) / 2, left: (size - canvas) / 2 }}
      >
        <Defs>
          <RadialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors.violet} stopOpacity={haloCenter} />
            <Stop offset="52%" stopColor={colors.echo2} stopOpacity={haloMid} />
            <Stop offset="70%" stopColor={colors.echo2} stopOpacity={0} />
            <Stop offset="100%" stopColor={colors.echo2} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${uid}-coreGlow`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors.violet} stopOpacity={listening ? 0.55 : 0.5} />
            <Stop offset="100%" stopColor={colors.violet} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${uid}-core`} cx="50%" cy="42%" r="76%">
            <Stop offset="0%" stopColor={colors.echo1} />
            <Stop offset="38%" stopColor={colors.echo1} />
            <Stop offset="82%" stopColor={colors.echoMid} />
            <Stop offset="100%" stopColor={colors.echo2} />
          </RadialGradient>
        </Defs>

        <Circle cx={c} cy={c} r={canvas / 2} fill={`url(#${uid}-halo)`} />

        <Circle cx={c} cy={c} r={ringR(0)} stroke="rgba(94,234,212,0.20)" strokeWidth={1.5} fill="none" />
        <Circle cx={c} cy={c} r={ringR(0.11)} stroke="rgba(142,123,255,0.30)" strokeWidth={1.5} fill="none" />
        <Circle cx={c} cy={c} r={ringR(0.22)} stroke="rgba(142,123,255,0.48)" strokeWidth={1.5} fill="none" />

        <AnimatedCircle
          cx={c}
          cy={c}
          r={ringR(0.33) * 2.1}
          fill={`url(#${uid}-coreGlow)`}
          animatedProps={coreGlowProps}
        />
        <Circle cx={c} cy={c} r={ringR(0.33)} fill={`url(#${uid}-core)`} />
      </Svg>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.bloomRing,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
          bloomStyle,
        ]}
      />

      {listening
        ? RIPPLE_COLORS.map((color, i) => (
            <Ripple key={i} size={size} color={color} delay={i * 950} levelSv={levelSv} />
          ))
        : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ripple: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  bloomRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.echo1,
  },
});
