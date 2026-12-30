import type { Block, Direction, Position, TextLanguage } from './types';

/**
 * A book as a flat list of words. Every word keeps its place in the original text, so what is
 * displayed can always be traced back to the source.
 */
export interface TextModel {
  language: TextLanguage;
  direction: Direction;
  blocks: Block[];
  words: string[];
  /** Block of each word, then its place in that block's text. */
  block: Uint32Array;
  start: Uint32Array;
  end: Uint32Array;
  sentence: Uint32Array;
  /** First word of each sentence, with the total word count as a last entry. */
  sentenceStart: Uint32Array;
  /** First word of each block, with the total word count as a last entry. */
  blockStart: Uint32Array;
}

const hasContent = /[\p{L}\p{N}]/u;
const opensQuote = /^[«“„‹([{¿¡"'’‘*_#-]+$/u;
const dash = /^[—–―-]+$/u;

/** Blocks shown whole. They count as one unit and are never flattened into single words. */
export function isWholeBlock(block: Block): boolean {
  return (
    block.kind === 'table' ||
    block.kind === 'code' ||
    block.kind === 'formula' ||
    block.kind === 'figure'
  );
}

interface Span {
  start: number;
  end: number;
}

/** Splits text into words, keeping punctuation attached to the word it belongs to. */
export function splitWords(text: string): Span[] {
  const spans: Span[] = [];
  let pending: number | null = null;
  // "14 832" is one number, whatever the space inside.
  const pattern = /[^\p{L}\p{N}\s]*\p{Nd}{1,3}(?:[ \u00A0\u202F]\p{Nd}{3})+(?!\p{Nd})\S*|\S+/gu;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const start = match.index;
    const end = start + match[0].length;
    if (!hasContent.test(match[0])) {
      const previous = spans[spans.length - 1];
      // An opening quote, or a dash that starts a line of dialogue, belongs to the next word.
      if (!previous || opensQuote.test(match[0]) || (dash.test(match[0]) && startsLine(text, start))) {
        pending ??= start;
      } else {
        previous.end = end;
      }
      continue;
    }
    for (const span of splitLongToken(match[0], start)) {
      spans.push({ start: pending ?? span.start, end: span.end });
      pending = null;
    }
  }
  const last = spans[spans.length - 1];
  if (pending !== null) {
    if (last) last.end = text.trimEnd().length;
    else if (text.trim()) spans.push({ start: pending, end: text.trimEnd().length });
  }
  return spans;
}

function startsLine(text: string, index: number): boolean {
  const before = text.slice(0, index).trimEnd();
  return before === '' || text.slice(before.length, index).includes('\n') || /[.!?…:»”]$/.test(before);
}

/** "mot—mot" is two words; so are the parts of a very long compound or address. */
function splitLongToken(token: string, offset: number): Span[] {
  const joint = token.length > 24 ? /[\p{L}\p{N}][—–/_-](?=[\p{L}\p{N}])/gu : /\p{L}[—–](?=\p{L})/gu;
  const spans: Span[] = [];
  let start = offset;
  for (const match of token.matchAll(joint)) {
    const end = offset + match.index + match[0].length;
    spans.push({ start, end });
    start = end;
  }
  spans.push({ start, end: offset + token.length });
  return spans;
}

const abbreviations = new Set(
  `m mm mme mmes mlle mlles dr pr me st ste p pp vol chap fig figs art cf ex éd av apr j.-c no n° env hab
   mr mrs ms prof sr jr vs e.g i.e inc ltd ca approx dept nos
   bzw z.b d.h u.a usw nr hr fr abb bd jh v.a evtl ggf str
   г гг т д им ул стр см рис т.е напр др проф акад тыс млн
   د أ م ص ج`.split(/\s+/),
);

function endsSentence(word: string, next: string | undefined): boolean {
  if (!/[.!?…؟。](?:[\s"»”’')\]]|\[\d+\])*$/u.test(word)) return false;
  if (next === undefined) return true;
  const core = word.replace(/["»”’')\]\s]+$/u, '');
  if (core.endsWith('.') && !core.endsWith('..')) {
    const bare = core.slice(0, -1).replace(/^[^\p{L}\p{N}]+/u, '');
    if (abbreviations.has(bare.toLowerCase())) return false;
    // Initials: "J. Verne".
    if (/^\p{Lu}$/u.test(bare)) return false;
  }
  const first = next.match(/[\p{L}\p{N}]/u)?.[0];
  // A lower-case letter means the sentence goes on: « Viens ! » dit-il.
  return first === undefined || first === first.toUpperCase() || first !== first.toLowerCase();
}

/** Spaces where a line must not break: before ";" or "%", inside « », between groups of digits. */
export function tieSpaces(text: string): string {
  return text
    .replace(/ (?=[;:!?%»](?:[\s.,;:!?)\]…»”"]|$))/g, '\u00A0')
    .replace(/(^|[\s(—–-])« /g, '$1«\u00A0')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00A0');
}

export function buildModel(
  original: Block[],
  language: TextLanguage,
  direction: Direction,
  options: { furniture?: boolean } = {},
): TextModel {
  const words: string[] = [];
  const block: number[] = [];
  const start: number[] = [];
  const end: number[] = [];
  const sentence: number[] = [];
  const sentenceStart: number[] = [];
  const blockStart = new Uint32Array(original.length + 1);
  // One space for another: the places in the text stay the same.
  const blocks = original.map((entry) => (isWholeBlock(entry) ? entry : { ...entry, text: tieSpaces(entry.text) }));

  blocks.forEach((source, index) => {
    blockStart[index] = words.length;
    if (source.kind === 'furniture' && !options.furniture) return;
    if (source.text.trim() === '') return;
    if (isWholeBlock(source)) {
      sentenceStart.push(words.length);
      sentence.push(sentenceStart.length - 1);
      words.push(source.text);
      block.push(index);
      start.push(0);
      end.push(source.text.length);
      return;
    }
    const spans = splitWords(source.text);
    let opensSentence = true;
    spans.forEach((span, position) => {
      if (opensSentence) sentenceStart.push(words.length);
      const word = source.text.slice(span.start, span.end);
      const following = spans[position + 1];
      sentence.push(sentenceStart.length - 1);
      words.push(word);
      block.push(index);
      start.push(span.start);
      end.push(span.end);
      opensSentence =
        source.kind !== 'heading' &&
        endsSentence(word, following && source.text.slice(following.start, following.end));
    });
  });
  blockStart[blocks.length] = words.length;
  sentenceStart.push(words.length);

  return {
    language,
    direction,
    blocks,
    words,
    block: Uint32Array.from(block),
    start: Uint32Array.from(start),
    end: Uint32Array.from(end),
    sentence: Uint32Array.from(sentence),
    sentenceStart: Uint32Array.from(sentenceStart),
    blockStart,
  };
}

/** Index of the last entry that is not after `value`, in a sorted list. */
export function indexAt(sorted: ArrayLike<number>, value: number): number {
  let low = 0;
  let high = sorted.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (sorted[middle]! <= value) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function positionOf(model: TextModel, word: number): Position {
  const index = Math.min(Math.max(word, 0), model.words.length - 1);
  return { block: model.block[index] ?? 0, offset: model.start[index] ?? 0 };
}

/** The word that contains a position, or the next readable one. */
export function wordAt(model: TextModel, position: Position): number {
  const total = model.words.length;
  if (total === 0) return 0;
  const block = Math.min(Math.max(position.block, 0), model.blocks.length - 1);
  const first = model.blockStart[block]!;
  const last = model.blockStart[block + 1]!;
  if (first >= last) return Math.min(first, total - 1);
  let word = first;
  while (word + 1 < last && model.start[word + 1]! <= position.offset) word += 1;
  return word;
}

export function pageOf(model: TextModel, word: number): number {
  const block = model.blocks[model.block[word] ?? 0];
  if (!block) return 1;
  let page = block.page;
  for (const [offset, next] of block.pageBreaks ?? []) {
    if ((model.start[word] ?? 0) >= offset) page = next;
  }
  return page;
}

/** First word printed on a page, or on the next page that has text. */
export function wordOnPage(model: TextModel, page: number): number {
  let low = 0;
  let high = model.words.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (pageOf(model, middle) < page) low = middle + 1;
    else high = middle;
  }
  return Math.max(low, 0);
}

/** Words compared on each side to recognise a place. */
const NEIGHBOURS = 6;

/**
 * The same word in another version of the same pages: a scan has gained pages, a line has become a
 * title or a running header. It is searched on its page, by the words around it.
 */
export function relocate(from: TextModel, word: number, to: TextModel): number {
  const total = to.words.length;
  if (from.words.length === 0 || total === 0) return 0;
  const page = pageOf(from, word);
  const span = (model: TextModel) => {
    const first = wordOnPage(model, page);
    const next = wordOnPage(model, page + 1);
    return { first, length: Math.max(pageOf(model, next) > page ? next - first : model.words.length - first, 1) };
  };
  const [old, now] = [span(from), span(to)];
  const share = Math.min(Math.max((word - old.first) / old.length, 0), 1);
  const expected = Math.min(now.first + Math.round(share * now.length), total - 1);
  let best = expected;
  // One small word in common, or two, is only chance.
  const chance = 2;
  let score = chance;
  // A word cut in two by the end of a page can belong to either page.
  for (let at = Math.max(now.first - NEIGHBOURS, 0); at < Math.min(now.first + now.length + NEIGHBOURS, total); at += 1) {
    let same = 0;
    for (let k = -NEIGHBOURS; k <= NEIGHBOURS; k += 1) {
      if (word + k >= 0 && at + k >= 0 && from.words[word + k] !== undefined && from.words[word + k] === to.words[at + k]) same += k === 0 ? 2 : 1;
    }
    if (same > score || (same === score && same > chance && Math.abs(at - expected) < Math.abs(best - expected))) [best, score] = [at, same];
  }
  return best;
}
