import { contrastRatio } from '@/theme/contrast';
import { coverTones, palettes, readerTones, type ColorScheme, type Palette } from '@/theme/tokens';

const textPairs: [keyof Palette, keyof Palette][] = [
  ['text', 'background'],
  ['text', 'surface'],
  ['textMuted', 'background'],
  ['textMuted', 'surface'],
  ['textMuted', 'surfaceMuted'],
  ['text', 'surfaceMuted'],
  ['primary', 'background'],
  ['primary', 'surface'],
  ['onPrimary', 'primary'],
  ['onPrimarySoft', 'primarySoft'],
];
const graphicPairs: [keyof Palette, keyof Palette][] = [
  ['controlBorder', 'surface'],
  ['primary', 'primarySoft'],
  ['accent', 'surface'],
  ['accent', 'background'],
];

test('contrast ratio matches the WCAG reference values', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
});

describe.each(Object.keys(palettes) as ColorScheme[])('%s palette', (scheme) => {
  const colors = palettes[scheme];
  test.each(textPairs)('%s on %s is readable text (4.5:1)', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
  test.each(graphicPairs)('%s on %s is a visible graphic (3:1)', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(3);
  });
});

test.each([...coverTones, ...Object.values(readerTones)])(
  'cover and reader text $text on $background is readable',
  ({ text, background }) => {
    expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(7);
  },
);
