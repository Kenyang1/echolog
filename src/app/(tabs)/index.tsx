import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { MiniEchoMark } from '@/components/echo/MiniEchoMark';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { todaySummaryChips, useEntries } from '@/features/entries/queries';
import { parseTranscript, PipelineError, transcribeAudio } from '@/features/parsing/api';
import { setPendingEntry } from '@/features/parsing/pendingEntry';
import { RecordingOverlay } from '@/features/recording/RecordingOverlay';
import { useRecorder, type RecordingResult } from '@/features/recording/useRecorder';
import { eyebrowDate } from '@/lib/dates';
import { colors, controls, fonts, radii, shadows, spacing, type } from '@/theme/tokens';

function typeFallbackComingSoon() {
  Alert.alert('typing lands on day 6', 'for now, echolog is voice-first.');
}

export default function TalkScreen() {
  const auth = useAuth();
  const { data: entries } = useEntries();
  const todayChips = todaySummaryChips(entries);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  const handleFinish = useCallback(async (result: RecordingResult) => {
    setOverlayOpen(false);
    if (result.tooShort) {
      Alert.alert("didn't catch that", 'try again — even one sentence is plenty.');
      return;
    }
    setProcessing(true);
    try {
      const transcript = await transcribeAudio(result.uri);
      if (!transcript) {
        Alert.alert("didn't catch that", 'the recording came back empty — try again?');
        return;
      }
      const { parsed, model, latencyMs } = await parseTranscript(transcript);
      setPendingEntry({
        transcript,
        parsed,
        model,
        latencyMs,
        durationMs: result.durationMs,
        capturedAt: Date.now(),
        source: 'voice',
      });
      router.push('/review');
    } catch (e) {
      const step = e instanceof PipelineError ? e.step : 'transcribe';
      Alert.alert(
        step === 'transcribe' ? "couldn't hear that back" : "couldn't make sense of that",
        e instanceof Error ? e.message : 'something went wrong — try again?'
      );
    } finally {
      setProcessing(false);
    }
  }, []);

  const recorder = useRecorder(handleFinish);

  const startRecording = useCallback(async () => {
    const outcome = await recorder.start();
    if (outcome === 'ok') {
      setOverlayOpen(true);
    } else if (outcome === 'permission-denied') {
      Alert.alert(
        'microphone is off',
        'enable the mic in system settings, or type your log instead (coming day 6).'
      );
    } else {
      Alert.alert(
        "couldn't start recording",
        recorder.startError ?? 'something went wrong — try again?'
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
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}
      >
        {auth.status === 'unconfigured' ? (
          <Chip label="supabase not configured — see README" />
        ) : auth.status === 'error' ? (
          <Pressable onPress={() => Alert.alert('connection error', auth.message)}>
            <Chip label="connection error — tap for details" />
          </Pressable>
        ) : todayChips.length > 0 ? (
          todayChips.map((chip) => <Chip key={chip} label={chip} />)
        ) : (
          <Chip label="nothing yet — say something" />
        )}
      </ScrollView>

      <View style={styles.stage}>
        <LinearGradient
          colors={['rgba(94,234,212,0.11)', 'rgba(94,234,212,0)']}
          style={styles.stageGlow}
        />
        <View style={styles.orbArea}>
          <EchoOrb size={128} />
        </View>
        <Text style={styles.stageHint}>
          {processing ? 'thinking…' : 'talk for fifteen seconds'}
        </Text>
        <Pressable
          style={({ pressed }) => [
            styles.talkButton,
            pressed && styles.pressed,
            processing && styles.talkButtonBusy,
          ]}
          onPress={startRecording}
          disabled={recorder.phase !== 'idle' || processing}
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
  chipScroll: {
    marginTop: 10,
    flexGrow: 0,
  },
  chipRow: {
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
  talkButtonBusy: {
    opacity: 0.5,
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
