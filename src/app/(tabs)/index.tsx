import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { MiniEchoMark } from '@/components/echo/MiniEchoMark';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { RecordingOverlay } from '@/features/recording/RecordingOverlay';
import { useRecorder, type RecordingResult } from '@/features/recording/useRecorder';
import { eyebrowDate } from '@/lib/dates';
import { colors, controls, fonts, radii, shadows, spacing, type } from '@/theme/tokens';

function typeFallbackComingSoon() {
  Alert.alert('typing lands on day 6', 'for now, echolog is voice-first.');
}

export default function TalkScreen() {
  const auth = useAuth();
  const [overlayOpen, setOverlayOpen] = useState(false);

  const handleFinish = useCallback((result: RecordingResult) => {
    setOverlayOpen(false);
    if (result.tooShort) {
      Alert.alert("didn't catch that", 'try again — even one sentence is plenty.');
      return;
    }
    const secs = Math.round(result.durationMs / 1000);
    // Day 3 sends result.uri through transcribe → parse-entry → review.
    console.log('recording finished', result.uri);
    Alert.alert('got it', `${secs}s recorded. transcription lands on day 3.`);
  }, []);

  const recorder = useRecorder(handleFinish);

  const startRecording = useCallback(async () => {
    const started = await recorder.start();
    if (started) {
      setOverlayOpen(true);
    } else if (recorder.permissionDenied) {
      Alert.alert(
        'microphone is off',
        'enable the mic in system settings, or type your log instead (coming day 6).'
      );
    }
  }, [recorder]);

  const cancelRecording = useCallback(() => {
    setOverlayOpen(false);
    recorder.cancel();
  }, [recorder]);

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={type.eyebrow}>{eyebrowDate()}</Text>
          <Text style={[type.display1, styles.headline]}>today</Text>
        </View>
        <Pressable style={styles.echoButton} onPress={() => router.push('/settings')}>
          <MiniEchoMark size={26} />
        </Pressable>
      </View>

      <Text style={styles.loggedLabel}>logged today</Text>
      <View style={styles.chipRow}>
        {auth.status === 'unconfigured' ? (
          <Chip label="supabase not configured — see README" />
        ) : auth.status === 'error' ? (
          <Chip label="connection error" />
        ) : (
          <Chip label="nothing yet — say something" />
        )}
      </View>

      <View style={styles.stage}>
        <LinearGradient
          colors={['rgba(94,234,212,0.11)', 'rgba(94,234,212,0)']}
          style={styles.stageGlow}
        />
        <View style={styles.orbArea}>
          <EchoOrb size={128} />
        </View>
        <Text style={styles.stageHint}>talk for fifteen seconds</Text>
        <Pressable
          style={({ pressed }) => [styles.talkButton, pressed && styles.pressed]}
          onPress={startRecording}
          disabled={recorder.phase !== 'idle'}
        >
          <Ionicons name="mic" size={30} color={colors.stageInk} />
        </Pressable>
        <Pressable style={styles.typeInstead} onPress={typeFallbackComingSoon} hitSlop={8}>
          <Ionicons name="create-outline" size={16} color={colors.stageTonalInk} />
          <Text style={styles.typeInsteadLabel}>type instead</Text>
        </Pressable>
      </View>

      <RecordingOverlay
        visible={overlayOpen}
        durationMillis={recorder.durationMillis}
        level={recorder.level}
        onStop={recorder.finish}
        onCancel={cancelRecording}
        onTypeInstead={() => {
          cancelRecording();
          typeFallbackComingSoon();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headline: {
    marginTop: 6,
  },
  echoButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  loggedLabel: {
    marginTop: spacing.lg,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  chipRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stage: {
    marginTop: 22,
    marginBottom: controls.tabBarClearance,
    flex: 1,
    borderRadius: radii.stage,
    backgroundColor: colors.stage,
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  stageGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
  },
  orbArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageHint: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: 'rgba(244,241,255,0.66)',
  },
  talkButton: {
    marginTop: 22,
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  typeInstead: {
    marginTop: spacing.sm,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  typeInsteadLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.stageTonalInk,
  },
});
