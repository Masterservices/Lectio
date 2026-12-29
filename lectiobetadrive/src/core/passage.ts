import type { TextModel } from './tokenize';

export type PassageKind =
  | 'heading'
  | 'dialogue'
  | 'figures'
  | 'dense'
  | 'list'
  | 'quote'
  | 'verse'
  | 'whole'
  | 'prose';

/** What the reader is looking at, from simple counts. It explains why the tempo changes. */
export function passageKind(model: TextModel, block: number): PassageKind {
  const source = model.blocks[block];
  if (!source) return 'prose';
  switch (source.kind) {
    case 'heading':
      return 'heading';
    case 'item':
      return 'list';
    case 'quote':
      return 'quote';
    case 'verse':
      return 'verse';
    case 'table':
    case 'code':
    case 'formula':
    case 'figure':
      return 'whole';
    default:
      break;
  }
  const from = model.blockStart[block]!;
  const to = model.blockStart[block + 1]!;
  const count = to - from;
  if (count === 0) return 'prose';
  if (/^\s*[—–-]\s*\p{L}/u.test(source.text) || /^\s*[«“„"][^«»“”„"]+[»”“"]/u.test(source.text)) {
    return 'dialogue';
  }
  let digits = 0;
  let letters = 0;
  for (let i = from; i < to; i += 1) {
    const word = model.words[i]!;
    if (/\p{N}/u.test(word)) digits += 1;
    letters += word.match(/\p{L}/gu)?.length ?? 0;
  }
  if (count >= 6 && digits / count > 0.14) return 'figures';
  const sentences = model.sentence[to - 1]! - model.sentence[from]! + 1;
  const wordLength = letters / count;
  const sentenceLength = count / sentences;
  // Russian, German and Arabic words are longer or shorter on average than French ones.
  const usual = { fr: 4.7, en: 4.6, de: 5.8, ru: 5.9, ar: 4.6, other: 5 }[model.language];
  if (count >= 18 && (wordLength > usual * 1.22 || sentenceLength > 32)) return 'dense';
  return 'prose';
}
