import { Literata_400Regular } from '@expo-google-fonts/literata/400Regular';
import { Literata_600SemiBold } from '@expo-google-fonts/literata/600SemiBold';
import { NotoNaskhArabic_400Regular } from '@expo-google-fonts/noto-naskh-arabic/400Regular';
import { NotoNaskhArabic_600SemiBold } from '@expo-google-fonts/noto-naskh-arabic/600SemiBold';

export const fontAssets = {
  Literata_400Regular,
  Literata_600SemiBold,
  NotoNaskhArabic_400Regular,
  NotoNaskhArabic_600SemiBold,
};

/** Arabic letters and marks extend further vertically than Latin and Cyrillic ones. */
export const ARABIC_LINE_HEIGHT = 1.25;

export function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

/**
 * Chooses by the script of the text, not the interface language: Literata has no Arabic
 * and Noto Naskh has no Cyrillic, and a Russian title can appear in an Arabic interface.
 */
export function serifFamily(text: string, weight: 'regular' | 'semibold'): keyof typeof fontAssets {
  if (isArabicText(text)) {
    return weight === 'regular' ? 'NotoNaskhArabic_400Regular' : 'NotoNaskhArabic_600SemiBold';
  }
  return weight === 'regular' ? 'Literata_400Regular' : 'Literata_600SemiBold';
}
