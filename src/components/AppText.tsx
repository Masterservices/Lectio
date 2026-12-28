import { Text, type TextProps } from 'react-native';

import { useI18n } from '@/i18n/I18nProvider';
import { ARABIC_LINE_HEIGHT, isArabicText, serifFamily } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { typography, type Palette, type TypographyVariant } from '@/theme/tokens';

interface Props extends Omit<TextProps, 'children'> {
  /** A single string, so the font can follow its script. */
  children: string;
  variant?: TypographyVariant;
  color?: keyof Palette;
  center?: boolean;
}

export function AppText({
  children,
  variant = 'body',
  color = 'text',
  center = false,
  style,
  ...rest
}: Props) {
  const { colors } = useTheme();
  const { direction } = useI18n();
  const { fontSize, lineHeight, ...face } = typography[variant];
  return (
    <Text
      {...rest}
      style={[
        'serif' in face ? { fontFamily: serifFamily(children, 'semibold') } : face,
        {
          color: colors[color],
          fontSize,
          lineHeight: isArabicText(children)
            ? Math.round(lineHeight * ARABIC_LINE_HEIGHT)
            : lineHeight,
          textAlign: center ? 'center' : 'start',
          writingDirection: direction,
        },
        style,
      ]}>
      {children}
    </Text>
  );
}
