import type { Size } from '@/core/view';

export type GlassShape = 'round' | 'wide';

/** Size of a glass, and its corners. */
export interface GlassForm extends Size {
  radius: number;
}

const between = (low: number, value: number, high: number) => Math.min(Math.max(value, low), high);

/** A round glass, or a wide one that shows more words of the same line. */
export function formOf(shape: GlassShape, screen: Size): GlassForm {
  if (shape === 'round') {
    const radius = Math.round(between(78, Math.min(screen.width, screen.height) * 0.28, 132));
    return { width: radius * 2, height: radius * 2, radius };
  }
  const width = Math.round(Math.min(screen.width - 28, 480));
  const height = Math.round(between(96, screen.height * 0.19, 150));
  return { width, height, radius: 36 };
}
