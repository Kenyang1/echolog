import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AccountExistsError,
  createAccount,
  signInExisting,
} from '@/features/auth/authApi';
import { useEntries } from '@/features/entries/queries';
import { success } from '@/lib/haptics';
import { colors, controls, fonts, radii, shadows, spacing } from '@/theme/tokens';

// Artboards 12–13 — log in / sign up on the night stage. Creating an account
// CONVERTS the anonymous user in place (same id, data survives). Signing in
// to an existing account replaces the session, so we warn when this device
// holds anonymous entries (MVP: no merge).

type Mode = 'signup' | 'login';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'login' ? 'login' : 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [awaitingLink, setAwaitingLink] = useState(false);
  const { data: entries } = useEntries();

  const signup = mode === 'signup';
  const mismatch = signup && confirm.length > 0 && confirm !== password;
  const canSubmit =
    EMAIL_RE.test(email.trim()) &&
    password.length >= 8 &&
    (!signup || confirm === password) &&
    !busy;

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrorText(null);
  };

  const submitSignup = async () => {
    setBusy(true);
    setErrorText(null);
    try {
      const result = await createAccount(email.trim(), password);
      if (result === 'converted') {
        success();
        router.back();
        Alert.alert("you're in", 'your entries are tied to your account now.');
      } else {
        setAwaitingLink(true);
      }
    } catch (e) {
      if (e instanceof AccountExistsError) {
        setErrorText('this email already has an account — log in instead?');
      } else {
        setErrorText(e instanceof Error ? e.message : 'something went wrong — try again?');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitLogin = async () => {
    const localCount = entries?.length ?? 0;
    const proceed = async () => {
      setBusy(true);
      setErrorText(null);
      try {
        await signInExisting(email.trim(), password);
        success();
        router.back();
      } catch (e) {
        setErrorText(e instanceof Error ? e.message : 'something went wrong — try again?');
      } finally {
        setBusy(false);
      }
    };
    if (localCount > 0) {
      Alert.alert(
        "about this phone's notes",
        `the ${localCount} ${localCount === 1 ? 'entry' : 'entries'} logged on this phone before signing in will stay behind. your account's own entries load instead.`,
        [
          { text: 'go back', style: 'cancel' },
          { text: 'log in anyway', onPress: proceed },
        ]
      );
    } else {
      await proceed();
    }
  };

  const comingSoon = () =>
    Alert.alert('coming on day 9', 'google and apple sign-in land next. email works today.');

  if (awaitingLink) {
    return (
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <LinearGradient
          colors={['rgba(142,123,255,0.16)', 'rgba(142,123,255,0)']}
          style={styles.topGlow}
        />
        <View style={styles.confirmWrap}>
          <Ionicons name="mail-unread-outline" size={40} color={colors.stageTonalInk} />
          <Text style={styles.headline}>check your inbox</Text>
          <Text style={styles.sub}>
            tap the link we sent to {email.trim()} to finish. your entries stay safe on this
            phone either way.
          </Text>
          <Pressable
            style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
            onPress={() => router.back()}
          >
            <Text style={styles.ctaLabel}>done</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <LinearGradient
        colors={['rgba(142,123,255,0.16)', 'rgba(142,123,255,0)']}
        style={styles.topGlow}
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.closeButton}>
            <Ionicons name="close" size={20} color={colors.stageInkSoft} />
          </Pressable>

          <Text style={styles.headline}>
            {signup ? 'create your account' : 'welcome back'}
          </Text>
          <Text style={styles.sub}>
            {signup ? "fifteen seconds a day — that's it" : 'pick up where you left off'}
          </Text>

          <Text style={styles.fieldLabel}>email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="your email"
            placeholderTextColor={colors.stageInkSoft}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            keyboardAppearance="dark"
          />

          <Text style={styles.fieldLabel}>password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="at least 8 characters"
            placeholderTextColor={colors.stageInkSoft}
            secureTextEntry
            autoComplete={signup ? 'new-password' : 'current-password'}
            keyboardAppearance="dark"
          />

          {signup ? (
            <>
              <Text style={styles.fieldLabel}>confirm password</Text>
              <TextInput
                style={[styles.input, mismatch && styles.inputError]}
                value={confirm}
                onChangeText={setConfirm}
                placeholder="once more"
                placeholderTextColor={colors.stageInkSoft}
                secureTextEntry
                autoComplete="new-password"
                keyboardAppearance="dark"
              />
              {mismatch ? <Text style={styles.hintError}>these don't match yet</Text> : null}
            </>
          ) : null}

          {errorText ? <Text style={styles.hintError}>{errorText}</Text> : null}

          <Pressable
            style={({ pressed }) => [
              styles.cta,
              pressed && styles.ctaPressed,
              !canSubmit && styles.ctaDisabled,
            ]}
            disabled={!canSubmit}
            onPress={signup ? submitSignup : submitLogin}
          >
            {busy ? (
              <ActivityIndicator color={colors.stageInk} />
            ) : (
              <Text style={styles.ctaLabel}>{signup ? 'create account' : 'log in'}</Text>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerLabel}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.oauthRow}>
            <Pressable style={styles.oauthButton} onPress={comingSoon}>
              <Ionicons name="logo-google" size={18} color={colors.stageInk} />
              <Text style={styles.oauthLabel}>google</Text>
            </Pressable>
            <Pressable style={styles.oauthButton} onPress={comingSoon}>
              <Ionicons name="logo-apple" size={18} color={colors.stageInk} />
              <Text style={styles.oauthLabel}>apple</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => switchMode(signup ? 'login' : 'signup')}
            hitSlop={8}
            style={styles.switchRow}
          >
            <Text style={styles.switchText}>
              {signup ? 'already have an account? ' : "don't have an account? "}
              <Text style={styles.switchLink}>{signup ? 'log in' : 'sign up'}</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const glass = {
  backgroundColor: 'rgba(255,255,255,0.07)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.14)',
} as const;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.stage,
  },
  flex: {
    flex: 1,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
  },
  content: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.xl,
  },
  closeButton: {
    marginTop: spacing.sm,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
    ...glass,
  },
  confirmWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  headline: {
    marginTop: spacing.lg,
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
    color: colors.stageInk,
    textAlign: 'left',
  },
  sub: {
    marginTop: 6,
    marginBottom: spacing.lg,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(244,241,255,0.62)',
  },
  fieldLabel: {
    marginTop: spacing.md,
    marginBottom: 6,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.stageInkSoft,
  },
  input: {
    height: 52,
    borderRadius: radii.field,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.stageInk,
    ...glass,
  },
  inputError: {
    borderColor: 'rgba(248,113,113,0.6)',
  },
  hintError: {
    marginTop: 8,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.danger,
  },
  cta: {
    marginTop: spacing.lg,
    height: controls.primaryHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
    ...shadows.pill,
  },
  ctaPressed: {
    backgroundColor: colors.violetPress,
  },
  ctaDisabled: {
    opacity: 0.4,
  },
  ctaLabel: {
    fontFamily: fonts.displayBold,
    fontSize: 16,
    color: colors.stageInk,
  },
  dividerRow: {
    marginVertical: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.stageLine,
  },
  dividerLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.stageInkSoft,
  },
  oauthRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  oauthButton: {
    flex: 1,
    height: 52,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...glass,
  },
  oauthLabel: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.stageInk,
  },
  switchRow: {
    marginTop: spacing.xl,
    alignItems: 'center',
  },
  switchText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.stageInkSoft,
  },
  switchLink: {
    fontFamily: fonts.semibold,
    color: colors.stageTonalInk,
  },
});
