import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { minTouchSize, radii, spacing } from '@/theme/tokens';

import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A single choice shown as a menu, usually inside a Sheet. */
export function OptionGroup<T extends string>({ label, options, value, onChange }: Props<T>) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked }}
            aria-checked={checked}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.option,
              checked && { backgroundColor: colors.primarySoft },
              pressed && { backgroundColor: colors.surfaceMuted },
            ]}>
            <AppText color={checked ? 'onPrimarySoft' : 'text'} style={styles.label}>
              {option.label}
            </AppText>
            {checked ? <Icon name="check" color={colors.onPrimarySoft} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  option: {
    minHeight: minTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  label: { flex: 1 },
});
