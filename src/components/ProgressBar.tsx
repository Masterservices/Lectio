import { StyleSheet, View, type DimensionValue } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';

interface Props {
  /** From 0 to 1. */
  value: number;
  /** Overrides the theme colors, for the reader's own page colors. */
  color?: string;
}

/** Decorative: always show the same progress as text next to it. */
export function ProgressBar({ value, color }: Props) {
  const { colors } = useTheme();
  const width: DimensionValue = `${Math.min(Math.max(value, 0), 1) * 100}%`;
  return (
    <View
      accessible={false}
      aria-hidden
      style={[styles.track, { backgroundColor: color ? `${color}33` : colors.surfaceMuted }]}>
      <View style={[styles.fill, { width, backgroundColor: color ?? colors.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 4, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 4, borderRadius: radii.pill },
});
