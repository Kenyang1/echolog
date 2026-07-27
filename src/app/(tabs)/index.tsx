import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { friendlyDate } from '@/lib/dates';
import { colors, fonts, spacing, type } from '@/theme/tokens';

function sessionLabel(status: string): { label: string; tone: 'neutral' | 'accent' } {
  switch (status) {
    case 'ready':
      return { label: 'connected', tone: 'accent' };
    case 'unconfigured':
      return { label: 'supabase not configured — see README', tone: 'neutral' };
    case 'error':
      return { label: 'connection error', tone: 'neutral' };
    default:
      return { label: 'connecting…', tone: 'neutral' };
  }
}

function notYet() {
  Alert.alert('coming on day 2', 'recording is next: speak → review → save.');
}

export default function TalkScreen() {
  const auth = useAuth();
  const status = sessionLabel(auth.status);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={type.caption}>{friendlyDate()}</Text>
        <Text style={type.display}>today</Text>
      </View>

      <Card style={styles.todayStrip}>
        <Text style={type.caption}>logged today</Text>
        <Text style={styles.todayEmpty}>nothing yet — say something</Text>
      </Card>

      <View style={styles.orbArea}>
        <EchoOrb />
      </View>

      <View style={styles.controls}>
        <Pressable style={styles.keyboardButton} onPress={notYet} hitSlop={12}>
          <Ionicons name="create-outline" size={22} color={colors.textSecondary} />
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.talkButton, pressed && styles.talkButtonPressed]}
          onPress={notYet}
        >
          <Ionicons name="mic" size={30} color={colors.bg} />
        </Pressable>
        <View style={styles.statusSlot}>
          <Chip label={status.label} tone={status.tone} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  todayStrip: {
    marginTop: spacing.lg,
    gap: spacing.xs,
  },
  todayEmpty: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.textFaint,
  },
  orbArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  keyboardButton: {
    position: 'absolute',
    left: spacing.md,
    padding: spacing.sm,
  },
  talkButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  talkButtonPressed: {
    transform: [{ scale: 0.96 }],
  },
  statusSlot: {
    position: 'absolute',
    right: 0,
    maxWidth: 150,
  },
});
