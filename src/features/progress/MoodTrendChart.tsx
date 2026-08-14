import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import type { MoodPoint } from '@/features/progress/moodTrend';
import { t } from '@/locales/i18n';
import { colors, fonts, moodRamp, spacing } from '@/theme/tokens';

// Mood over the last 14 days. Gaps stay gaps — a day without a mood is not
// a zero. Dots take their color from the mood ramp; the line is the echo
// gradient, the one sanctioned two-hue gradient in the PDS.

const HEIGHT = 120;
const PAD_TOP = 12;
const PAD_BOTTOM = 22;

type Props = { points: MoodPoint[]; width: number };

export function MoodTrendChart({ points, width }: Props) {
  const { path, dots } = useMemo(() => {
    const usable = HEIGHT - PAD_TOP - PAD_BOTTOM;
    const step = points.length > 1 ? width / (points.length - 1) : 0;
    const y = (score: number) => PAD_TOP + usable - ((score - 1) / 4) * usable;

    const scored = points.flatMap((point, index) =>
      point.score === null
        ? []
        : [
            {
              x: index * step,
              y: y(point.score),
              color: moodRamp[Math.min(4, Math.max(0, Math.round(point.score) - 1))],
              isToday: point.isToday,
            },
          ]
    );

    // Single path across scored days; unscored days are skipped, so the line
    // connects what exists instead of dipping through zero.
    const path = scored
      .map((dot, index) => `${index === 0 ? 'M' : 'L'} ${dot.x.toFixed(1)} ${dot.y.toFixed(1)}`)
      .join(' ');

    return { path, dots: scored };
  }, [points, width]);

  return (
    <View>
      <Svg width={width} height={HEIGHT}>
        <Defs>
          <LinearGradient id="moodLine" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={colors.echo1} />
            <Stop offset="100%" stopColor={colors.echo2} />
          </LinearGradient>
        </Defs>
        {dots.length > 1 ? (
          <Path
            d={path}
            stroke="url(#moodLine)"
            strokeWidth={2.5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {dots.map((dot) => (
          <Circle
            key={`${dot.x}-${dot.y}`}
            cx={dot.x}
            cy={dot.y}
            r={dot.isToday ? 6 : 4.5}
            fill={dot.color}
            stroke={colors.card}
            strokeWidth={dot.isToday ? 2.5 : 0}
          />
        ))}
      </Svg>
      <View style={styles.axis}>
        <Text style={styles.axisLabel}>{t('progress.moodTrend.twoWeeksAgo')}</Text>
        <Text style={styles.axisLabel}>{t('progress.moodTrend.today')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  axis: {
    marginTop: -spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  axisLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.inkSoft,
  },
});
