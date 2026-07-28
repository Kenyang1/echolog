import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { colors } from '@/theme/tokens';

// Day 4: parsed log cards, editable journal text, mood chip, confirm/discard —
// built to artboard 04 (sheet over dimmed stage, Echo peeking behind the top edge).
export default function ReviewScreen() {
  return (
    <View style={styles.root}>
      <EmptyState
        title="review & confirm"
        hint="this screen lands on day 4 — parsed logs, journal, and mood, all editable before saving."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.paper,
  },
});
