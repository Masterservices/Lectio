import { Text, type TextProps } from 'react-native';

import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { typography, type Palette, type TypographyVariant } from '@/theme/tokens';

interface Props extends TextProps {
  variant?: TypographyVariant;
  color?: keyof Palette;
  center?: boolean;
}

/** Arabic letters and marks extend further vertically than Latin ones. */
const ARABIC_LINE_HEIGHT = 1.2;

export function AppText({
  variant = 'body',
  color = 'text',
  center = false,
  style,
  ...rest
}: Props) {
  const { colors } = useTheme();
  const { language, direction } = useI18n();
  const font = typography[variant];
  return (
    <Text
      {...rest}
      style={[
        font,
        {
          color: colors[color],
          lineHeight:
            language === 'ar' ? Math.round(font.lineHeight * ARABIC_LINE_HEIGHT) : font.lineHeight,
          textAlign: center ? 'center' : 'start',
          writingDirection: direction,
        },
        style,
      ]}
    />
  );
}
