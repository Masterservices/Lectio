import type { ReaderTone } from '@/theme/tokens';

export type LineSpacing = 'compact' | 'normal' | 'airy';

export interface ReaderPreferences {
  fontSize: number;
  spacing: LineSpacing;
  tone: ReaderTone;
}

export const fontSizes = [16, 18, 20, 23, 26, 30] as const;

export const lineHeights: Record<LineSpacing, number> = { compact: 1.4, normal: 1.6, airy: 1.85 };

/** Moves one step through the sizes and stops at either end. */
export function stepFontSize(current: number, step: 1 | -1): number {
  const index = fontSizes.findIndex((size) => size === current) + step;
  return fontSizes[Math.min(Math.max(index, 0), fontSizes.length - 1)]!;
}
