import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { maxContentWidth, maxGridWidth, spacing } from '@/theme/tokens';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface Props {
  title: string;
  /** Small element above the title. */
  eyebrow?: ReactNode;
  /** Shows a back button; for screens opened above the tabs. */
  onBack?: () => void;
  /** Placed at the end of the title row. */
  action?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}

const tabEdges: readonly Edge[] = ['top', 'left', 'right'];
const fullEdges: readonly Edge[] = ['top', 'left', 'right', 'bottom'];

export function Screen({ title, eyebrow, onBack, action, wide = false, children }: Props) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <SafeAreaView
      // Tab screens leave the bottom inset to the tab bar.
      edges={onBack ? fullEdges : tabEdges}
      style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.content, { maxWidth: wide ? maxGridWidth : maxContentWidth }]}>
          <View style={styles.header}>
            {onBack ? (
              <IconButton icon="back" label={t('common.back')} onPress={onBack} />
            ) : null}
            <View style={styles.titles}>
              {eyebrow}
              <AppText variant={onBack ? 'title' : 'display'} accessibilityRole="header">
                {title}
              </AppText>
            </View>
            {action}
          </View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  content: { width: '100%', flexGrow: 1, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titles: { flex: 1, gap: spacing.sm },
});
