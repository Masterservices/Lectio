import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

import { AppText } from './AppText';

/**
 * Lectio's visual signature: a short orange line marking where the eye rests.
 * The wordmark is a name, so it is the same in every language.
 */
export function Wordmark() {
  const { colors } = useTheme();
  return (
    <View style={styles.wordmark}>
      <View style={[styles.mark, { backgroundColor: colors.accent }]} />
      <AppText variant="cardTitle">Lectio</AppText>
    </View>
  );
}

const lines = ['92%', '100%', '84%', '96%', '58%'] as const;

/** A page of text with the reading mark; decorates empty screens. */
export function PageIllustration() {
  const { colors } = useTheme();
  return (
    <View
      accessible={false}
      aria-hidden
      style={[styles.page, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {lines.map((width, index) => (
        <View key={width} style={styles.lineRow}>
          <View
            style={[
              styles.lineMark,
              index === 2 && { backgroundColor: colors.accent },
            ]}
          />
          <View style={styles.lineSpace}>
            <View
              style={[
                styles.line,
                { width, backgroundColor: index === 2 ? colors.primary : colors.surfaceMuted },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  mark: { width: 3, height: 18, borderRadius: radii.pill },
  page: {
    width: 104,
    height: 132,
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingEnd: 14,
    paddingStart: 8,
  },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineMark: { width: 3, height: 14, borderRadius: radii.pill },
  lineSpace: { flex: 1 },
  line: { height: 6, borderRadius: radii.pill },
});
