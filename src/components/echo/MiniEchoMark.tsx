import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { colors } from '@/theme/tokens';

// The small Echo mark used in the Talk header button (mock artboard 02):
// a teal hairline ring around a soft radial teal core.
export function MiniEchoMark({ size = 26 }: { size?: number }) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Defs>
        <RadialGradient id="miniCore" cx="50%" cy="42%" r="60%">
          <Stop offset="0%" stopColor={colors.echo2} stopOpacity={1} />
          <Stop offset="55%" stopColor={colors.echo2} stopOpacity={1} />
          <Stop offset="100%" stopColor={colors.echo2} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={c} cy={c} r={c - 1} stroke="rgba(94,234,212,0.35)" strokeWidth={1.5} fill="none" />
      <Circle cx={c} cy={c} r={size * 0.26} fill="url(#miniCore)" />
    </Svg>
  );
}
