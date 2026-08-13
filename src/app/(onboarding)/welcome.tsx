import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { t } from '@/locales/i18n';
import { colors, controls, fonts, radii, shadows, spacing } from '@/theme/tokens';

// Artboard 01 — full-bleed stage, Echo hero, page dots, violet pill CTA.
export default function WelcomeScreen() {
  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <LinearGradient
        colors={['rgba(142,123,255,0.16)', 'rgba(142,123,255,0)']}
        style={styles.topGlow}
      />
      <View style={styles.orbArea}>
        <EchoOrb size={190} />
      </View>
      <Text style={styles.headline}>{t('onboarding.headline')}</Text>
      <Text style={styles.sub}>{t('onboarding.description')}</Text>
      <View style={styles.spacer} />
      <View style={styles.dots}>
        <View style={styles.dotActive} />
        <View style={styles.dot} />
        <View style={styles.dot} />
      </View>
      <Pressable
        style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
        onPress={() => router.replace('/')}
      >
        <Text style={styles.ctaLabel}>{t('onboarding.getStarted')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.stage,
    paddingHorizontal: spacing.gutter,
    alignItems: 'center',
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
  },
  orbArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.8,
    color: colors.stageInk,
    textAlign: 'center',
  },
  sub: {
    marginTop: 14,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    color: 'rgba(244,241,255,0.62)',
    textAlign: 'center',
    maxWidth: 300,
  },
  spacer: {
    flex: 1,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(244,241,255,0.22)',
  },
  dotActive: {
    width: 22,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.echo1,
  },
  cta: {
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
    alignSelf: 'stretch',
    height: controls.primaryHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  ctaPressed: {
    backgroundColor: colors.violetPress,
  },
  ctaLabel: {
    fontFamily: fonts.displayBold,
    fontSize: 16,
    color: colors.stageInk,
  },
});
