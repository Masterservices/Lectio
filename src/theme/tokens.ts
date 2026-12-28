export type ColorScheme = 'light' | 'dark';

export interface Palette {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  /** Outline of interactive controls; needs 3:1 contrast against its background. */
  controlBorder: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  onPrimarySoft: string;
  /** Orange, reserved for accents and later the ORP pivot. Readable as text. */
  accent: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceMuted: '#F6F3FB',
    border: '#E4DDF0',
    controlBorder: '#857A99',
    text: '#1C1628',
    textMuted: '#5E5470',
    primary: '#6D28D9',
    onPrimary: '#FFFFFF',
    primarySoft: '#EDE5FC',
    onPrimarySoft: '#4C1D95',
    accent: '#C2410C',
  },
  dark: {
    background: '#13101A',
    surface: '#1D1827',
    surfaceMuted: '#272034',
    border: '#3A3149',
    controlBorder: '#8E82A6',
    text: '#F3EFFA',
    textMuted: '#B9AECB',
    primary: '#BC9BFA',
    onPrimary: '#1E0B40',
    primarySoft: '#3A2763',
    onPrimarySoft: '#E6DAFF',
    accent: '#FB923C',
  },
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radii = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

export const typography = {
  title: { fontSize: 28, lineHeight: 36, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Minimum touch target recommended for Android; also exceeds the iOS minimum. */
export const minTouchSize = 48;

/** Keeps lines readable on tablets and in landscape. */
export const maxContentWidth = 640;
