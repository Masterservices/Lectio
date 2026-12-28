import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radii, shadows, spacing } from '@/theme/tokens';

interface Props {
  /** Removes the padding, for lists whose rows reach the edges. */
  flush?: boolean;
  children: ReactNode;
}

export function Card({ flush = false, children }: Props) {
  const { colors, scheme } = useTheme();
  return (
    <View
      style={[
        styles.card,
        flush ? styles.flush : styles.padded,
        { backgroundColor: colors.surface, borderColor: colors.border },
        // Shadows are invisible on dark surfaces; the border separates them instead.
        scheme === 'light' && { boxShadow: shadows.card },
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radii.lg },
  padded: { padding: spacing.md, gap: spacing.md },
  flush: { overflow: 'hidden' },
});
