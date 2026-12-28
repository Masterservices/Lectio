import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { maxContentWidth, spacing } from '@/theme/tokens';

import { AppText } from './AppText';

interface Props {
  title: string;
  subtitle?: string;
  /** Placed before the title, for example a back button. */
  leading?: ReactNode;
  /** Tab screens leave the bottom inset to the tab bar. */
  edges?: readonly Edge[];
  children: ReactNode;
}

export function Screen({
  title,
  subtitle,
  leading,
  edges = ['top', 'left', 'right'],
  children,
}: Props) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.content}>
          <View style={styles.header}>
            {leading}
            <AppText variant="title" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
          </View>
          {subtitle ? <AppText color="textMuted">{subtitle}</AppText> : null}
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', padding: spacing.md },
  content: { width: '100%', maxWidth: maxContentWidth, flexGrow: 1, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
});
