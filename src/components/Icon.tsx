import Feather from '@expo/vector-icons/Feather';

import { useI18n } from '@/i18n/I18nProvider';

/** The only icons the interface uses, so the set stays small and consistent. */
const glyphs = {
  home: 'home',
  library: 'book',
  settings: 'settings',
  progress: 'activity',
  import: 'plus',
  search: 'search',
  filter: 'sliders',
  close: 'x',
  check: 'check',
  minus: 'minus',
  plus: 'plus',
  textSettings: 'type',
  appearance: 'moon',
  language: 'globe',
  sample: 'layers',
} as const;

/** Icons that point along the reading direction and must be mirrored in Arabic. */
const directional = {
  back: ['arrow-left', 'arrow-right'],
  next: ['chevron-right', 'chevron-left'],
  previous: ['chevron-left', 'chevron-right'],
} as const;

export type IconName = keyof typeof glyphs | keyof typeof directional;

interface Props {
  name: IconName;
  color: string;
  size?: number;
}

export function Icon({ name, color, size = 20 }: Props) {
  const { isRTL } = useI18n();
  const glyph =
    name in directional
      ? directional[name as keyof typeof directional][isRTL ? 1 : 0]
      : glyphs[name as keyof typeof glyphs];
  // Decorative: the control around the icon carries the spoken name.
  return <Feather name={glyph} size={size} color={color} aria-hidden />;
}
