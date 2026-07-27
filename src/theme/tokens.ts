// EchoLog design tokens — dark-first, calm, one mood-tinted accent.
// See SPEC.md §4 for the UX direction these encode.

export const colors = {
  bg: '#0E1116',
  bgRaised: '#151A21',
  surface: 'rgba(255,255,255,0.04)',
  surfaceBorder: 'rgba(255,255,255,0.08)',
  textPrimary: '#F2F5F7',
  textSecondary: '#8A94A3',
  textFaint: '#5A6472',
  accent: '#5EEAD4', // neutral teal — default Echo hue
  accentWarm: '#FBBF77', // positive-mood amber
  accentLow: '#A78BFA', // low-mood violet
  danger: '#F87171',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 40, color: colors.textPrimary },
  title: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, color: colors.textPrimary },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  bodyMuted: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.textSecondary },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
} as const;
