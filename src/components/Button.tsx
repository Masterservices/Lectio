import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { minTouchSize, radii, spacing } from '@/theme/tokens';

import { AppText } from './AppText';

interface Props {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export function Button({ label, onPress, variant = 'primary', disabled = false }: Props) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  const background = disabled
    ? colors.surfaceMuted
    : primary
      ? colors.primary
      : colors.primarySoft;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: pressed ? 0.8 : 1 },
      ]}>
      <AppText
        variant="label"
        center
        color={disabled ? 'textMuted' : primary ? 'onPrimary' : 'onPrimarySoft'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minTouchSize,
    justifyContent: 'center',
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
});
