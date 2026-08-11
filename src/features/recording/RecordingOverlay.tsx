import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { MAX_RECORDING_MS } from '@/features/recording/useRecorder';
import { t } from '@/locales/i18n';
import { colors, fonts, spacing } from '@/theme/tokens';

// SPEC edge case 3: soft 2-minute cap with a visible countdown near the end.
const COUNTDOWN_THRESHOLD_MS = 20_000;

// Artboard 03 — the stage takes over the whole screen while recording:
// tabular timer up top, 232px orb with ripples, "listening…", and a glass
// control row (type · stop · cancel).
type Props = {
  visible: boolean;
  durationMillis: number;
  level: number;
  onStop: () => void;
  onCancel: () => void;
  onTypeInstead: () => void;
};

function formatTimer(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RecordingOverlay({
  visible,
  durationMillis,
  level,
  onStop,
  onCancel,
  onTypeInstead,
}: Props) {
  const remainingMs = MAX_RECORDING_MS - durationMillis;
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onCancel}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <LinearGradient
          colors={['rgba(142,123,255,0.14)', 'rgba(142,123,255,0)']}
          style={styles.topGlow}
        />
        <Text style={[styles.timer, remainingMs <= COUNTDOWN_THRESHOLD_MS && styles.timerEnding]}>
          {formatTimer(durationMillis)}
        </Text>
        <View style={styles.orbArea}>
          <EchoOrb size={232} listening level={level} />
        </View>
        <Text style={styles.caption}>
          {remainingMs <= COUNTDOWN_THRESHOLD_MS
            ? t('recording.secondsLeft', {
                seconds: Math.max(0, Math.ceil(remainingMs / 1000)),
              })
            : t('recording.listening')}
        </Text>
        <View style={styles.controls}>
          <Pressable style={styles.sideButton} onPress={onTypeInstead} hitSlop={8}>
            <Ionicons name="create-outline" size={20} color={colors.stageInkSoft} />
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.stopButton, pressed && styles.pressed]}
            onPress={onStop}
          >
            <View style={styles.stopSquare} />
          </Pressable>
          <Pressable style={styles.sideButton} onPress={onCancel} hitSlop={8}>
            <Ionicons name="close" size={20} color={colors.stageInkSoft} />
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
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
    alignItems: 'center',
    paddingHorizontal: spacing.gutter,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 380,
  },
  timer: {
    marginTop: 42,
    fontFamily: fonts.displayBold,
    fontSize: 26,
    letterSpacing: 0.5,
    color: colors.stageInk,
    fontVariant: ['tabular-nums'],
  },
  timerEnding: {
    color: colors.mood4,
  },
  orbArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: 'rgba(244,241,255,0.66)',
  },
  controls: {
    marginTop: 34,
    marginBottom: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 26,
  },
  sideButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    ...glass,
  },
  stopButton: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: 'center',
    justifyContent: 'center',
    ...glass,
  },
  stopSquare: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: colors.stageInk,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
