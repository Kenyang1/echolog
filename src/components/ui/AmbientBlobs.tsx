import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

// The violet→teal ambient field the glass surfaces float over (DESIGN.md
// v1.2). Blobs use echo-gradient hues only, ≤26% opacity, and never sit
// above content — purely atmosphere behind the paper background.
//
// Note: React Native has no CSS blur filter for views, so softness comes
// from large radii + low opacity rather than a blur pass. Reads the same
// at these sizes and costs nothing.

export function AmbientBlobs() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.blob, styles.violetBlob]} />
      <View style={[styles.blob, styles.tealBlob]} />
    </View>
  );
}

const styles = StyleSheet.create({
  blob: {
    position: 'absolute',
    borderRadius: 999,
  },
  violetBlob: {
    top: -120,
    right: -80,
    width: 320,
    height: 320,
    backgroundColor: colors.echo1,
    opacity: 0.16,
  },
  tealBlob: {
    bottom: 40,
    left: -110,
    width: 300,
    height: 300,
    backgroundColor: colors.echo2,
    opacity: 0.13,
  },
});
