import { LINE, WORD, type Box, type Results } from './tesseract';

/** A line of text found on the image of a page, in pixels of that image. */
export interface ScanLine {
  /** Pieces kept apart by a wide space, as in a table, in reading order. */
  cells: { text: string; x: number; width: number }[];
  /** Baseline, from the top of the page. */
  y: number;
  /** Height of the small letters. In Arabic, a measure of the same order. */
  height: number;
  /** Share of ink in its letters: bold type has more. */
  ink: number;
  /** What the engine thinks of its own work, from 0 to 100. */
  sure: number;
}

/** What the engine found on a page. */
export interface PageText {
  lines: ScanLine[];
  /** Letters it has seen, noise included, and what it thinks of them, from 0 to 100. */
  letters: number;
  sure: number;
}

export interface ScanPage extends PageText {
  number: number;
  /** Size of the image. */
  width: number;
  height: number;
  /** Size of a pixel, in units of the PDF page. */
  unit: number;
}

export const nothing: PageText = { lines: [], letters: 0, sure: 0 };

interface Word {
  text: string;
  sure: number;
  box: Box;
}

const lettersIn = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

export const isArabic = (text: string) => (text.match(/[\u0600-\u06FF]/g)?.length ?? 0) > text.length / 3;

/** Confidence in several parts together, where every letter counts the same. */
export function together(parts: { letters: number; sure: number }[]): { letters: number; sure: number } {
  const letters = parts.reduce((sum, part) => sum + part.letters, 0);
  return { letters, sure: parts.reduce((sum, part) => sum + part.sure * part.letters, 0) / Math.max(letters, 1) };
}

/** Below this, the engine has seen letters where there are none: the grain of a photo, a drawing. */
const NOISE = 50;

/** The edge of the paper, a frame or the rule of a table, taken for a word. */
const stroke = /^[|¦\\~]+$/;

/**
 * Arabic letters have no common height, and what the engine says of it changes from line to line. The
 * width of the letters and the height of the words, together, tell a title from the running text.
 */
function arabicSize(words: Word[]): number {
  const letters = words.reduce((sum, { text }) => sum + lettersIn(text), 0);
  const width = words.reduce((sum, { box }) => sum + box.x1 - box.x0, 0);
  const heights = words.map(({ box }) => box.y1 - box.y0).sort((a, b) => a - b);
  return Math.sqrt((width / Math.max(letters, 1)) * heights[heights.length >> 1]!);
}

/** What the engine found, line by line. `inkIn` gives the share of ink in a part of the page. */
export function readLines(results: Results, inkIn: (box: Box) => number): PageText {
  const lines: ScanLine[] = [];
  const seen: { letters: number; sure: number }[] = [];
  results.Begin();
  if (results.Empty(WORD)) return nothing;
  let words: Word[] = [];
  let y = 0;
  let height = 0;
  const close = () => {
    const line = together(words.map(({ text, sure }) => ({ letters: lettersIn(text), sure })));
    seen.push(line);
    if (line.sure < NOISE) return;
    if (isArabic(words.map(({ text }) => text).join(''))) height = arabicSize(words);
    if (height < 3) return;
    const widths = words.map(({ box }) => box.x1 - box.x0);
    const ink = words.reduce((sum, { box }, i) => sum + widths[i]! * inkIn({ x0: box.x0, x1: box.x1, y0: y - height, y1: y }), 0);
    lines.push({ cells: toCells(words, height), y, height, ink: ink / Math.max(widths.reduce((sum, width) => sum + width, 0), 1), sure: line.sure });
  };
  do {
    if (results.IsAtBeginningOf(LINE)) {
      close();
      words = [];
      const base = results.getBaseline(LINE);
      const { row_height, ascenders, descenders } = results.getRowAttributes();
      y = (base.y0 + base.y1) / 2;
      height = row_height - ascenders + descenders;
    }
    const text = results.GetUTF8Text(WORD).trim();
    const sure = results.Confidence(WORD);
    // A sign alone is a dash or « : » when the engine is sure of it, a speck of dust when it is not.
    if (text && !stroke.test(text) && (sure >= NOISE || lettersIn(text) > 0)) words.push({ text, sure, box: results.getBoundingBox(WORD) });
  } while (results.Next(WORD));
  close();
  return { lines, ...together(seen) };
}

/** A space much wider than the ones between words, in heights of small letters. */
const WIDE = 4.2;

function toCells(words: Word[], height: number): ScanLine['cells'] {
  // Words come in reading order, from right to left in Arabic: the spaces are found from their places.
  const starts: number[] = [];
  let edge = Infinity;
  for (const { box } of [...words].sort((a, b) => a.box.x0 - b.box.x0)) {
    if (box.x0 - edge > height * WIDE) starts.push(box.x0);
    edge = edge === Infinity ? box.x1 : Math.max(edge, box.x1);
  }
  const cells = new Map<number, { text: string; x0: number; x1: number }>();
  for (const { text, box } of words) {
    const place = starts.filter((start) => box.x0 >= start).length;
    const cell = cells.get(place);
    if (cell) {
      cell.text += ` ${text}`;
      cell.x0 = Math.min(cell.x0, box.x0);
      cell.x1 = Math.max(cell.x1, box.x1);
    } else {
      cells.set(place, { text, x0: box.x0, x1: box.x1 });
    }
  }
  return [...cells.values()].map(({ text, x0, x1 }) => ({ text, x: x0, width: x1 - x0 }));
}

/** Height that the small letters of a page should have, in pixels: enough to tell them apart, and no more. */
const IDEAL = 16;

/** How much larger or smaller the next pages should be drawn: 1 when their letters have a good size. */
export function betterSize(lines: ScanLine[]): number {
  const heights = lines.flatMap(({ cells, height }) => cells.flatMap(({ text }) => Array.from({ length: lettersIn(text) }, () => height)));
  if (heights.length < 200) return 1;
  const usual = heights.sort((a, b) => a - b)[heights.length >> 1]!;
  return usual < 12 || usual > 22 ? IDEAL / usual : 1;
}
