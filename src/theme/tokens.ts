// EchoLog design tokens — PDS v1.1 (DESIGN.md + design/tokens/*.css).
// Light-first cream/lavender chrome with a deep-violet stage where Echo glows.

export const colors = {
  // Light stack (app chrome)
  paper: '#FAF8F4',
  wash: '#EFEBFA',
  card: '#FFFFFF',
  ink: '#1C1633',
  inkSoft: '#6E6787',
  line: '#E5E0F2',

  // Brand + stage
  violet: '#6D5DF6',
  violetPress: '#5A4AE0',
  violetTint: '#E8E4FE',
  violetTintPress: '#DCD5FD',
  stage: '#17132B',
  stageRaised: '#221B3F',
  stageLine: '#332A57',
  stageInk: '#F4F1FF',
  stageInkSoft: '#A79FC7',
  stageTonalInk: '#B3A7FF',

  // Echo gradient stops
  echo1: '#8E7BFF',
  echoMid: '#7B8FFC',
  echo2: '#5EEAD4',

  // Mood ramp 1→5
  mood1: '#A78BFA',
  mood2: '#8FA6E8',
  mood3: '#5EEAD4',
  mood4: '#FFC978',
  mood5: '#FF9E7D',

  // Semantic
  success: '#5EEAD4',
  danger: '#F87171',
  focusRing: '#8E7BFF',
} as const;

export const moodRamp = [
  colors.mood1,
  colors.mood2,
  colors.mood3,
  colors.mood4,
  colors.mood5,
] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  gutter: 20, // screen side padding
  stack: 16, // between cards
  stackLoose: 28, // between sections
} as const;

export const radii = {
  sm: 12,
  field: 18,
  card: 24,
  sheet: 28,
  stage: 32,
  pill: 999,
} as const;

export const controls = {
  primaryHeight: 56,
  chipHeight: 40,
  tabBarHeight: 62,
  /** bottom padding screens need so content clears the floating tab bar */
  tabBarClearance: 104,
} as const;

export const durations = {
  fast: 180,
  ui: 240,
  uiSlow: 340,
  echoBloom: 800,
  echoBreathe: 4000,
} as const;

export const fonts = {
  display: 'PlusJakartaSans_800ExtraBold',
  displayBold: 'PlusJakartaSans_700Bold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  hand: 'Caveat_600SemiBold',
} as const;

export const type = {
  display1: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.8,
    color: colors.ink,
  },
  display2: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.64,
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.3,
    color: colors.ink,
  },
  bodyLg: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 23, color: colors.ink },
  bodyMuted: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 23, color: colors.inkSoft },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 23, color: colors.ink },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.inkSoft },
  micro: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, color: colors.inkSoft },
  // The one place letterspaced caps are allowed.
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 1.32,
    color: colors.inkSoft,
  },
  // Hand-written aside — max one per screen.
  hand: { fontFamily: fonts.hand, fontSize: 18, lineHeight: 22, color: colors.inkSoft },
} as const;

// One soft shadow layer only — depth otherwise comes from Echo's glow.
export const shadows = {
  card: {
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  pill: {
    shadowColor: colors.violet,
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
} as const;
