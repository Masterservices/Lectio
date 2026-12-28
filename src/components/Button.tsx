import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { minTouchSize, radii, spacing, type Palette } from '@/theme/tokens';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'quiet';

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
}

const looks: Record<Variant, { background: keyof Palette | null; text: keyof Palette }> = {
  primary: { background: 'primary', text: 'onPrimary' },
  secondary: { background: 'primarySoft', text: 'onPrimarySoft' },
  quiet: { background: null, text: 'primary' },
};

export function Button({ label, onPress, variant = 'primary', icon }: Props) {
  const { colors } = useTheme();
  const { background, text } = looks[variant];
  return (
    <Pressable
      accessibilityRole="button"
      // Without this, the icon's font character would be part of the spoken name.
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'quiet' ? styles.quiet : styles.filled,
        background && { backgroundColor: colors[background] },
        pressed && styles.pressed,
      ]}>
      {icon ? <Icon name={icon} color={colors[text]} /> : null}
      <AppText variant="label" center color={text} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
  },
  filled: { paddingHorizontal: spacing.lg },
  quiet: { paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  label: { flexShrink: 1 },
});
