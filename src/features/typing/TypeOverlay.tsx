import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/locales/i18n';
import { colors, controls, fonts, radii, shadows, spacing } from '@/theme/tokens';

// Artboard 07 — the text fallback ("voice first, never voice only",
// SPEC.md principle 1). Same parse pipeline as voice, source 'text'.
type Props = {
  visible: boolean;
  /** Increment after a successful parse to clear the kept draft. */
  clearSignal: number;
  /** "start over" from Review hands the transcript back as a draft. */
  draft?: { text: string; signal: number } | null;
  onCancel: () => void;
  onSubmit: (text: string) => void;
};

export function TypeOverlay({ visible, clearSignal, draft, onCancel, onSubmit }: Props) {
  const [text, setText] = useState('');
  const trimmed = text.trim();

  // The draft survives submission — if the parse fails, the words are still
  // here for retry (SPEC §7: never lose the user's words). The parent clears
  // it only once the pipeline succeeds.
  useEffect(() => {
    setText('');
  }, [clearSignal]);

  useEffect(() => {
    if (draft) setText(draft.text);
  }, [draft]);

  const submit = () => {
    if (!trimmed) return;
    onSubmit(trimmed);
  };

  const cancel = () => {
    setText('');
    onCancel();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={cancel}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <LinearGradient
          colors={['rgba(142,123,255,0.14)', 'rgba(142,123,255,0)']}
          style={styles.topGlow}
        />
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <View style={styles.header}>
            <Text style={styles.headline}>{t('typing.headline')}</Text>
            <Pressable onPress={cancel} hitSlop={12} style={styles.closeButton}>
              <Ionicons name="close" size={20} color={colors.stageInkSoft} />
            </Pressable>
          </View>

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            multiline
            autoFocus
            maxLength={2000}
            placeholder={t('typing.placeholder')}
            placeholderTextColor={colors.stageInkSoft}
            keyboardAppearance="dark"
          />

          <Pressable
            style={({ pressed }) => [
              styles.cta,
              pressed && styles.ctaPressed,
              !trimmed && styles.ctaDisabled,
            ]}
            onPress={submit}
            disabled={!trimmed}
          >
            <Text style={styles.ctaLabel}>{t('typing.submit')}</Text>
          </Pressable>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.stage,
    paddingHorizontal: spacing.gutter,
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
  header: {
    marginTop: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headline: {
    fontFamily: fonts.display,
    fontSize: 28,
    letterSpacing: -0.5,
    color: colors.stageInk,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  input: {
    flex: 1,
    marginTop: spacing.lg,
    fontFamily: fonts.regular,
    fontSize: 18,
    lineHeight: 28,
    color: colors.stageInk,
    textAlignVertical: 'top',
  },
  cta: {
    height: controls.primaryHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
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
});
