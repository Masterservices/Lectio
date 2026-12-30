import type { Fragment, PdfPage } from '@/import/pdfLayout';

import { isArabic, type ScanLine, type ScanPage } from './lines';

/** Type of the running text: scans are given the same, so that both kinds of pages can share a book. */
export interface BodyType {
  size: number;
  font: string;
}

const plain: BodyType = { size: 10, font: 'body' };

/** Sizes closer than this to the running text are its own, measured on other letters. */
const SAME = 1.15;
/** The same for titles. In Arabic, a few letters give a poor measure. */
const sameTitle = (text: string) => (isArabic(text) ? 1.5 : SAME);

/** Bold letters hold at least this much more ink than the running text. */
const BOLD = 1.22;

/** The value that half of the letters are under. */
function typical(lines: { letters: number; value: number }[]): number {
  const sorted = [...lines].sort((a, b) => a.value - b.value);
  let left = sorted.reduce((sum, { letters }) => sum + letters, 0) / 2;
  return sorted.find(({ letters }) => (left -= letters) <= 0)?.value ?? 0;
}

const lettersOf = (line: ScanLine) => line.cells.reduce((sum, { text }) => sum + text.length, 0);
const letterWidth = (line: ScanLine) => line.cells.reduce((sum, { width }) => sum + width, 0) / Math.max(lettersOf(line), 1);

/** Letters that are taller than usual are wider too, by this much at least. */
const WIDER = 1.05;

/** A full page whose letters are this much larger or smaller than usual was scanned at another scale. */
const OTHER_SCALE = 1.35;
const FULL_PAGE = 400;

/**
 * Recognised lines as the pieces of text a PDF would hold, for the same layout as any other PDF. The
 * engine measures the size of letters within a pixel or two: here, sizes become the same again when
 * they were the same on paper.
 */
export function toPdfPages(scans: ScanPage[], body: BodyType = plain): PdfPage[] {
  const found = scans.flatMap(({ unit, lines }) => lines.map((line) => ({ line, unit, letters: lettersOf(line) })));
  const usual = typical(found.map(({ line, unit, letters }) => ({ letters, value: line.height * unit }))) || 1;
  const usualWidth = typical(found.map(({ line, unit, letters }) => ({ letters, value: letterWidth(line) * unit }))) || 1;
  /** Height of the letters of a line. On very short ones, the engine can be wrong: their width tells. */
  const heightOf = (line: ScanLine, unit: number) =>
    line.height * unit > usual * SAME && letterWidth(line) * unit < usualWidth * WIDER ? usual : line.height * unit;
  const all = found.map(({ line, unit, letters }) => ({ line, letters, height: heightOf(line, unit) }));
  const text = all.filter(({ height }) => height < usual * SAME && height > usual / SAME);
  const ink = typical(text.map(({ line, letters }) => ({ letters, value: line.ink }))) || 1;
  const sizes = steps(
    all.map(({ height }) => height / usual),
    sameTitle(all.flatMap(({ line }) => line.cells.map((cell) => cell.text)).join('')),
  );
  return scans.map(({ number, width, height, unit: measured, lines }): PdfPage => {
    const letters = lines.map((line) => ({ letters: lettersOf(line), value: (line.height * measured) / usual }));
    const change = letters.reduce((sum, line) => sum + line.letters, 0) >= FULL_PAGE ? typical(letters) : 1;
    const unit = change > OTHER_SCALE || change < 1 / OTHER_SCALE ? measured / change : measured;
    // In units where the running text has the size of `body`.
    const scale = (unit / usual) * (body.size * X_HEIGHT);
    return {
      number,
      width: width * scale,
      height: height * scale,
      fragments: lines.flatMap((line): Fragment[] => {
        const relative = heightOf(line, unit) / usual;
        const bold = line.ink > ink * BOLD;
        const shared = { y: line.y * scale, size: body.size * sizes(relative), font: bold ? `${body.font} bold` : body.font, whole: true };
        return line.cells.map((cell) => ({ text: tidy(cell.text), x: cell.x * scale, width: cell.width * scale, ...shared }));
      }),
    };
  });
}

/** Height of the small letters in most printed type, as a share of its size. */
const X_HEIGHT = 0.46;

/** Gathers sizes that differ only by the measure. The running text is 1. */
function steps(sizes: number[], same: number): (size: number) => number {
  const starts: number[] = [];
  for (const size of [...sizes].sort((a, b) => a - b)) {
    if (size < SAME) continue;
    if (starts.length === 0 || size > starts[starts.length - 1]! * same) starts.push(size);
  }
  return (size) => {
    if (size > 1 / SAME && size < SAME) return 1;
    if (size < 1) return size;
    return starts.filter((start) => start <= size).pop() ?? size;
  };
}

/** The dots that lead to the page number of a contents page, read as all kinds of signs. */
const leaders = /[\s_.…·]+$/;

/** Puts right the signs that the engine takes for others. */
function tidy(text: string): string {
  const tail = leaders.exec(text)?.[0] ?? '';
  const led = tail.includes('_') || tail.includes('….') || tail.replace(/\s/g, '').length > 3;
  return (led ? text.slice(0, -tail.length) : text)
    .replace(/<</g, '«')
    .replace(/>>/g, '»')
    // A comma after the ending « an » is taken for a letter that is never there.
    .replace(/(\u064B\u0627|\u0627\u064B)\u0621(?=\s|$)/g, '$1،')
    // Arabic text has its own comma, semicolon and question mark.
    .replace(/([\u0600-\u06FF]\s?)([,;?])(?=\s|$|[\u0600-\u06FF»")])/g, (_, before: string, sign: string) => before + { ',': '،', ';': '؛', '?': '؟' }[sign]);
}
