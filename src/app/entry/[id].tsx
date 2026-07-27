import { useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

// Day 5: full journal text, log chips, edit and delete.
export default function EntryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <EmptyState title="entry detail" hint={`entry ${id} — built on day 5.`} />
    </Screen>
  );
}
