import { buildModel, type TextModel } from '@/core/tokenize';
import type { Block, Direction, TextLanguage } from '@/core/types';

export function modelOf(
  blocks: (string | Partial<Block>)[],
  language: TextLanguage = 'fr',
  direction: Direction = language === 'ar' ? 'rtl' : 'ltr',
): TextModel {
  return buildModel(
    blocks.map((block) => ({
      kind: 'text' as const,
      page: 1,
      text: '',
      ...(typeof block === 'string' ? { text: block } : block),
    })),
    language,
    direction,
  );
}

/** Repeatable random numbers. */
export function seeded(seed = 1): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
