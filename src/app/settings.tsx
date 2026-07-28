import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { spacing, type } from '@/theme/tokens';

// Phase 2: theme + launch toggles, audio retention, export JSON, delete account.
export default function SettingsScreen() {
  const auth = useAuth();
  return (
    <Screen>
      <View style={styles.header}>
        <Text style={type.display2}>settings</Text>
      </View>
      <Card style={styles.card}>
        <Text style={type.caption}>session</Text>
        <Text style={type.bodyMuted}>
          {auth.status === 'ready' ? `anonymous · ${auth.session.user.id}` : auth.status}
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  card: {
    gap: spacing.xs,
  },
});
