import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface Props {
  icon: IconName;
  label: string;
  /** Current choice, shown under the label so neither is cut in long languages. */
  value?: string;
  onPress: () => void;
  /** Draws a line above, for every row but the first. */
  divided?: boolean;
  trailing?: ReactNode;
}

export function ListRow({ icon, label, value, onPress, divided = false, trailing }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        divided && { borderTopWidth: 1, borderTopColor: colors.border },
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}>
      <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
        <Icon name={icon} size={18} color={colors.onPrimarySoft} />
      </View>
      <View style={styles.text}>
        <AppText>{label}</AppText>
        {value ? (
          <AppText variant="caption" color="textMuted">
            {value}
          </AppText>
        ) : null}
      </View>
      {trailing ?? <Icon name="next" color={colors.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  text: { flex: 1 },
});
