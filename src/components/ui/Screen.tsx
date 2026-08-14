import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmbientBlobs } from '@/components/ui/AmbientBlobs';
import { colors, spacing } from '@/theme/tokens';

type Props = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  /** Set false on screens that provide their own backdrop. */
  ambient?: boolean;
}>;

export function Screen({ children, style, ambient = true }: Props) {
  return (
    <View style={styles.root}>
      {ambient ? <AmbientBlobs /> : null}
      <SafeAreaView edges={['top']} style={[styles.safe, style]}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  safe: {
    flex: 1,
    paddingHorizontal: spacing.gutter,
  },
});
