import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { maxContentWidth, motion, radii, spacing } from '@/theme/tokens';

import { AppText } from './AppText';
import { DirectionView } from './DirectionView';
import { IconButton } from './IconButton';

interface Props {
  title: string;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A panel from the bottom, within thumb reach. Reanimated honors the reduce-motion setting. */
export function Sheet({ title, visible, onClose, children }: Props) {
  const { colors } = useTheme();
  const { t, direction } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}>
      {/* A modal is a separate root, so it does not inherit the layout direction. */}
      <DirectionView direction={direction} style={styles.root}>
        <Pressable
          accessible={false}
          aria-hidden
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
        />
        <Animated.View
          entering={SlideInDown.duration(motion.normal)}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginTop: insets.top + spacing.lg,
            },
          ]}>
          <View style={styles.header}>
            <AppText variant="cardTitle" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
            <IconButton icon="close" label={t('common.close')} onPress={onClose} />
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: insets.bottom + spacing.lg },
            ]}>
            {children}
          </ScrollView>
        </Animated.View>
      </DirectionView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: maxContentWidth,
    flexShrink: 1,
    borderTopStartRadius: radii.lg,
    borderTopEndRadius: radii.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: spacing.md + spacing.xs,
    paddingEnd: spacing.sm,
    paddingTop: spacing.sm,
  },
  title: { flex: 1 },
  scroll: { flexGrow: 0 },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.md },
});
