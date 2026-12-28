import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { minTouchSize, radii } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';

interface Props {
  icon: IconName;
  /** Read by screen readers, since the button shows no text. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Overrides the theme color, for the reader's own page colors. */
  color?: string;
}

export function IconButton({ icon, label, onPress, disabled = false, color }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Icon name={icon} size={22} color={color ?? colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: minTouchSize,
    height: minTouchSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  pressed: { opacity: 0.5 },
  disabled: { opacity: 0.3 },
});
