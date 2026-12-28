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
  /** Orange, used sparingly as Lectio's reading mark. Never the only cue. */
  accent: string;
  /** Dims the screen behind a sheet. */
  scrim: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: '#FAF9FC',
    surface: '#FFFFFF',
    surfaceMuted: '#F1EEF6',
    border: '#E8E4EF',
    controlBorder: '#877E95',
    text: '#19151F',
    textMuted: '#625A70',
    primary: '#5F3DC4',
    onPrimary: '#FFFFFF',
    primarySoft: '#EDE8FB',
    onPrimarySoft: '#46299E',
    accent: '#D9661A',
    scrim: '#19151F80',
  },
  dark: {
    background: '#100E15',
    surface: '#1A1721',
    surfaceMuted: '#25212E',
    border: '#2F2A3A',
    controlBorder: '#81789A',
    text: '#F1EEF6',
    textMuted: '#ABA3BA',
    primary: '#B5A3F7',
    onPrimary: '#1B1038',
    primarySoft: '#2E2650',
    onPrimarySoft: '#DED5FF',
    accent: '#F29A52',
    scrim: '#000000A6',
  },
};

/** Cover colors for documents without a thumbnail; the same in both themes, like real books. */
export const coverTones = [
  { background: '#3D2C69', text: '#F4F0FF' },
  { background: '#7C3B1C', text: '#FFF3EB' },
  { background: '#22524A', text: '#EAF6F2' },
  { background: '#27446E', text: '#EDF3FC' },
  { background: '#E8DDC8', text: '#3B301D' },
] as const;

export type ReaderTone = 'paper' | 'sepia' | 'night';

export const readerTones: Record<ReaderTone, { background: string; text: string }> = {
  paper: { background: '#FFFFFF', text: '#1D1924' },
  sepia: { background: '#F6EEDF', text: '#3A2F20' },
  night: { background: '#121017', text: '#D8D3E1' },
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radii = { sm: 6, md: 12, lg: 20, pill: 999 } as const;

export const shadows = {
  card: '0px 1px 2px #19151F0A, 0px 4px 16px #19151F0A',
  cover: '0px 2px 4px #19151F1F, 0px 8px 20px #19151F1F',
} as const;

/**
 * Titles use the reading serif; everything else uses the device font. Serif line heights are
 * about 1.5, the height of the font itself, so Android does not clip accents or descenders.
 */
export const typography = {
  display: { fontSize: 30, lineHeight: 45, serif: true },
  title: { fontSize: 24, lineHeight: 36, serif: true },
  cardTitle: { fontSize: 18, lineHeight: 27, serif: true },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 19, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

export const motion = { fast: 160, normal: 260 } as const;

/** Minimum touch target recommended for Android; also exceeds the iOS minimum. */
export const minTouchSize = 48;

/** Keeps lines readable on tablets and in landscape. */
export const maxContentWidth = 640;
/** Grids can use more room than text. */
export const maxGridWidth = 960;
