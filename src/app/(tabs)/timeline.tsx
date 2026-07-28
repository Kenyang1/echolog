import { StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { controls, spacing, type } from '@/theme/tokens';

export default function TimelineScreen() {
  return (
    <Screen style={styles.root}>
      <View style={styles.header}>
        <Text style={type.display2}>timeline</Text>
      </View>
      <EmptyState
        title="no entries yet"
        hint="your story starts the first time you talk. entries land here, newest first."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: controls.tabBarClearance,
  },
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
});
