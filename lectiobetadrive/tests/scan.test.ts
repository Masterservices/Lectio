import { describe, expect, test } from 'vitest';

import { endAtSentence } from '@/app/scans';
import type { Block, BookContent } from '@/core/types';
import { layoutPdf } from '@/import/pdfLayout';
import { evenLight, inkIn, isBlank, slopeOf, toGrey, type Grey } from '@/scan/image';
import { toPdfPages } from '@/scan/layout';
import { betterSize, readLines, together, type ScanLine, type ScanPage } from '@/scan/lines';
import type { Results } from '@/scan/tesseract';

/** Lines of "words" made of strokes, on a paper whose light can change, turned by `slope` degrees. */
function picture({ slope = 0, light = () => 235, lines = 20 }: { slope?: number; light?: (x: number) => number; lines?: number } = {}) {
  const [width, height] = [700, 900];
  const data = new Uint8ClampedArray(width * height);
  const ink = new Uint8Array(width * height);
  const lean = Math.tan((slope * Math.PI) / 180);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const row = y - (x - width / 2) * lean - 90;
      const at = y * width + x;
      const inLine = row >= 0 && row < lines * 34 && row % 34 < 12;
      if (inLine && x > 70 && x < 630 && x % 80 < 64 && x % 9 < 4) ink[at] = 1;
      data[at] = light(x) * (ink[at] ? 0.25 : 1);
    }
  }
  return { page: { data, width, height } satisfies Grey, ink };
}

describe('image of a page', () => {
  test('colours become grey', () => {
    expect([...toGrey([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255], 3, 1).data]).toEqual([255, 0, 76]);
  });

  test('the shadow of the binding goes away, the letters stay', () => {
    const { page, ink } = picture({ light: (x) => 95 + (x / 700) * 145 });
    const { data } = evenLight(page);
    let [paper, letters] = [255, 0];
    data.forEach((value, i) => {
      if (ink[i]) letters = Math.max(letters, value);
      else paper = Math.min(paper, value);
    });
    expect(paper).toBeGreaterThan(200);
    expect(letters).toBeLessThan(90);
  });

  test('white letters on a dark page become dark letters on a white page', () => {
    const { page, ink } = picture();
    const dark = evenLight({ ...page, data: page.data.map((value) => 255 - value) });
    expect(dark.data[ink.indexOf(1)]).toBeLessThan(110);
    expect(dark.data[0]).toBeGreaterThan(220);
  });

  test('a page number alone is not a text to read', () => {
    const { page } = picture({ lines: 0 });
    page.data.fill(0, 700 * 850 + 345, 700 * 850 + 355);
    expect(isBlank(page)).toBe(true);
    expect(isBlank(picture({ lines: 2 }).page)).toBe(false);
  });

  test('finds how much the page leans', () => {
    for (const slope of [-2.3, 0, 0.6, 3.4]) expect(Math.abs(slopeOf(picture({ slope }).page) - slope)).toBeLessThan(0.11);
    expect(slopeOf(picture({ lines: 0 }).page)).toBe(0);
  });

  test('measures the ink of a word on a page that leans', () => {
    const line = { x0: 72, x1: 628, y0: 90 + 34 * 9, y1: 102 + 34 * 9 };
    const level = inkIn(picture().page, 0, line);
    expect(level).toBeGreaterThan(0.3);
    // Lines cross the middle of the page: turned around it, the same line is at the same place.
    expect(inkIn(picture({ slope: 2 }).page, 2, line)).toBeCloseTo(level, 1);
    expect(inkIn(picture().page, 0, { ...line, y0: line.y0 + 14, y1: line.y1 + 14 })).toBe(0);
  });
});

interface Found {
  y: number;
  /** Height of the small letters. */
  height?: number;
  words: { text: string; x: number; width?: number; tall?: number; sure?: number }[];
}

/** What the engine answers for these lines. */
function engine(lines: Found[]): Results {
  const words = lines.flatMap((line) => line.words.map((word, i) => ({ ...word, line, first: i === 0 })));
  let at = 0;
  const here = () => words[at]!;
  return {
    Begin: () => void (at = 0),
    Next: () => (at += 1) < words.length,
    Empty: () => words.length === 0,
    IsAtBeginningOf: () => here().first,
    GetUTF8Text: () => `${here().text}\n`,
    Confidence: () => here().sure ?? 95,
    getBoundingBox: () => {
      const { x, text, width = text.length * 9, tall = 20, line } = here();
      return { x0: x, x1: x + width, y0: line.y - tall, y1: line.y };
    },
    getBaseline: () => ({ x0: 0, x1: 900, y0: here().line.y - 1, y1: here().line.y + 1 }),
    getRowAttributes: () => ({ row_height: (here().line.height ?? 16) + 11, ascenders: 6, descenders: -5 }),
  };
}
const read = (lines: Found[]) => readLines(engine(lines), () => 0.2);

/** Words one after the other, as on paper. */
const typed = (text: string, x = 100, sure = 95) =>
  text.split(' ').map((word) => {
    const at = x;
    x += word.length * 9 + 9;
    return { text: word, x: at, sure };
  });

describe('what the engine has read', () => {
  test('words become lines, with the place and the height of their letters', () => {
    const { lines } = read([{ y: 200, words: typed('Le carnet bleu') }, { y: 240, height: 24, words: typed('est là.') }]);
    expect(lines.map(({ cells }) => cells.map((cell) => cell.text))).toEqual([['Le carnet bleu'], ['est là.']]);
    expect(lines[0]).toMatchObject({ y: 200, height: 16, sure: 95 });
    expect(lines[0]!.ink).toBeCloseTo(0.2);
    expect(lines[0]!.cells[0]).toMatchObject({ x: 100, width: 126 });
    expect(lines[1]!.height).toBe(24);
    expect(read([]).lines).toEqual([]);
  });

  test('a wide space separates two cells, in both directions of writing', () => {
    expect(read([{ y: 200, words: [...typed('Année 2024'), ...typed('240 mots', 420)] }]).lines[0]!.cells.map((cell) => cell.text)).toEqual(['Année 2024', '240 mots']);
    const arabic = [{ text: 'الفصل', x: 700, width: 60 }, { text: 'الأول', x: 630, width: 60 }, { text: '٧', x: 120, width: 12 }];
    expect(read([{ y: 200, words: arabic }]).lines[0]!.cells.map((cell) => cell.text)).toEqual(['الفصل الأول', '٧']);
  });

  test('leaves out the edge of the paper and the specks, keeps real signs', () => {
    const words = [{ text: '|', x: 10 }, { text: '—', x: 60, sure: 90 }, ...typed('Et le carnet', 90), { text: ':', x: 230, sure: 60 }, { text: '“', x: 320, sure: 39 }];
    expect(read([{ y: 200, words }]).lines[0]!.cells[0]!.text).toBe('— Et le carnet :');
    expect(read([{ y: 200, words: [{ text: '“', x: 20, sure: 30 }] }]).lines).toEqual([]);
  });

  test('a line it doubts is left out, and still counts in what it thinks of the page', () => {
    const page = read([{ y: 200, words: typed('Le carnet bleu') }, { y: 240, words: typed('Tnxnn yrenne', 100, 20) }]);
    expect(page.lines).toHaveLength(1);
    expect(page.letters).toBe(12 + 11);
    expect(page.sure).toBeCloseTo((12 * 95 + 11 * 20) / 23);
    expect(together([page, { letters: 0, sure: 0 }]).sure).toBeCloseTo(page.sure);
    expect(together([])).toEqual({ letters: 0, sure: 0 });
  });

  test('Arabic: the width of the letters gives their size, not the height that the engine announces', () => {
    const line = (height: number, scale: number) => ({ y: 200, height, words: [{ text: 'مرحبا', x: 400, width: 60 * scale, tall: 24 * scale }, { text: 'بكم', x: 300, width: 36 * scale, tall: 24 * scale }] });
    const [body, same, title] = [line(9, 1), line(22, 1), line(9, 1.6)].map((found) => read([found]).lines[0]!.height);
    expect(same).toBe(body);
    expect(title! / body!).toBeCloseTo(1.6);
  });

  test('asks for larger pages when the letters are small, and smaller ones when they are huge', () => {
    const lines = (height: number, count = 10) => read(Array.from({ length: count }, (_, i) => ({ y: 40 * i + 40, height, words: typed('Quelques mots d’une page de livre') }))).lines;
    expect(betterSize(lines(16))).toBe(1);
    expect(betterSize(lines(8))).toBe(2);
    expect(betterSize(lines(32))).toBe(0.5);
    // Too few letters to say.
    expect(betterSize(lines(8, 2))).toBe(1);
  });
});

type Placed = [text: string, y: number, options?: { x?: number; height?: number; wide?: number; ink?: number }];

/** A page of recognised lines: letters 16 pixels high and 9 wide, on an image of 1000 × 1400. */
function scan(number: number, lines: Placed[]): ScanPage {
  return {
    number,
    width: 1000,
    height: 1400,
    unit: 0.42,
    letters: 0,
    sure: 95,
    lines: lines.map(([text, y, { x = 120, height = 16, wide, ink = 0.2 } = {}]): ScanLine => ({
      cells: [{ text, x, width: text.length * 9 * (wide ?? height / 16) }],
      y,
      height,
      ink,
      sure: 95,
    })),
  };
}
const long = (start: string) => start.padEnd(84, 'x');
/** Lines of a page, all different. The measures of the same type are never quite the same. */
const text = (page = 'a', from = 200, count = 12): Placed[] =>
  Array.from({ length: count }, (_, i) => [long(`${i === 0 ? 'Un paragraphe' : 'et la suite'} ${page.repeat(i + 1)}`), from + i * 34, { height: 16 + (i % 3) - 1 }]);

describe('layout of a scan', () => {
  test('the running text has one size again, and titles of the same level too', () => {
    const [first, second] = toPdfPages([
      scan(1, [['Premier titre', 100, { height: 26 }], ...text()]),
      scan(2, [['Second titre', 100, { height: 28 }], ...text()]),
    ]);
    expect(new Set(first!.fragments.slice(1).map(({ size }) => size))).toEqual(new Set([10]));
    expect(first!.fragments[0]!.size).toBeGreaterThan(14);
    expect(second!.fragments[0]!.size).toBe(first!.fragments[0]!.size);
    expect(first!.fragments[0]).toMatchObject({ text: 'Premier titre', whole: true });
  });

  test('a short line that seems tall is running text when its letters are not wider', () => {
    const [page] = toPdfPages([scan(1, [...text(), ['— Oui.', 640, { height: 22, wide: 1 }], ['Un titre', 700, { height: 22 }]])]);
    expect(page!.fragments.slice(-2).map(({ size }) => size > 10)).toEqual([false, true]);
  });

  test('in Arabic, a title needs to be much larger', () => {
    const arabic = Array.from({ length: 12 }, (_, i): Placed => ['نص الكتاب '.repeat(8).trim(), 200 + i * 34]);
    const sizes = (height: number) => toPdfPages([scan(1, [...arabic, ['قال', 640, { height }], ['الفصل الأول', 100, { height: 30 }]])])[0]!.fragments.slice(-2).map(({ size }) => size);
    const [close, title] = sizes(28);
    expect(close).toBe(title);
    expect(title).toBeGreaterThan(14);
  });

  test('bold type holds more ink', () => {
    const [page] = toPdfPages([scan(1, [...text(), ['Un mot en gras', 700, { ink: 0.3 }]])]);
    expect(page!.fragments.map(({ font }) => font)).toEqual([...Array.from({ length: 12 }, () => 'body'), 'body bold']);
  });

  test('takes the type of the pages that have a text of their own', () => {
    const [page] = toPdfPages([scan(4, text())], { size: 12, font: 'Garamond' });
    expect(page!.fragments[0]).toMatchObject({ size: 12, font: 'Garamond' });
    expect(page!.width / toPdfPages([scan(4, text())])[0]!.width).toBeCloseTo(1.2);
  });

  test('a page scanned at another scale has the same letters as the others', () => {
    const large = (lines: Placed[]) => lines.map(([line, y]): Placed => [line, y, { height: 32 }]);
    const pages = toPdfPages([scan(1, text()), scan(2, text()), scan(3, large(text()))]);
    expect(pages[2]!.fragments[0]!.size).toBe(10);
    expect(pages[2]!.width / pages[0]!.width).toBeCloseTo(0.5, 1);
  });

  test('puts right the signs taken for others', () => {
    const tidied = (line: string) => toPdfPages([scan(1, [[line, 100]])])[0]!.fragments[0]!.text;
    expect(tidied('<<Bonjour>>, dit-elle')).toBe('«Bonjour», dit-elle');
    expect(tidied('5. La marée ....__. ')).toBe('5. La marée');
    expect(tidied('Elle attendit...')).toBe('Elle attendit...');
    expect(tidied('مرحبا, كيف الحال?')).toBe('مرحبا، كيف الحال؟');
    expect(tidied('كان كبيراًء ثم')).toBe('كان كبيراً، ثم');
  });

  test('a header is recognised even when it is not always read the same way', () => {
    const headers = ['LE CARNET BLEU', 'LE CARNET BLEU', 'LE CARNET BLEU', 'LE CAMET BLEU', 'LE CARNET 8LEU'];
    const numbers = ['7', '8', '9', '1O', 'Il'];
    const pages = headers.map((header, i) => scan(i + 1, [[header, 60, { x: 420 }], ...text('abcde'[i], 140, 30), [numbers[i]!, 1340, { x: 500 }]]));
    const { blocks } = layoutPdf(toPdfPages(pages));
    expect(blocks.filter(({ kind }) => kind === 'furniture')).toHaveLength(10);
    expect(blocks.filter(({ kind }) => kind !== 'furniture').map((block) => block.text).join(' ')).not.toMatch(/BLEU|8LEU|1O|Il/);
  });

  test('the lines of a contents page are not chapter titles', () => {
    const entries = ['1. Le chemin ... 7', '2. Le phare .... 11', '3. Les oiseaux __ 19', '4. La marée 23'];
    const { toc } = layoutPdf(
      toPdfPages([
        scan(1, [['Sommaire', 120, { height: 28 }], ...entries.map((entry, i): Placed => [entry, 240 + i * 60, { height: 20 }])]),
        scan(2, [['Chapitre 1', 120, { height: 28 }], ...text('b', 240, 20)]),
      ]),
    );
    expect(toc.map(({ title }) => title)).toEqual(['Sommaire', 'Chapitre 1']);
  });
});

describe('text of the first pages of a scan', () => {
  const block = (kind: Block['kind'], words: string, more: Partial<Block> = {}): Block => ({ kind, text: words, page: 1, ...more });
  const content = (...blocks: Block[]): BookContent => ({ blocks, toc: blocks.flatMap((b, i) => (b.kind === 'heading' ? [{ title: b.text, level: 1, block: i }] : [])) });

  test('stops at the end of a sentence', () => {
    const start = block('text', 'Il pleut. « Venez ! » La mer est', { pageBreaks: [[10, 2], [25, 3]] });
    const { blocks } = endAtSentence(content(block('heading', 'Un'), start, block('furniture', '3')));
    expect(blocks.map((b) => b.text)).toEqual(['Un', 'Il pleut. « Venez ! »']);
    expect(blocks[1]!.pageBreaks).toEqual([[10, 2]]);
  });

  test('keeps for later a title without its text, and a sentence without an end', () => {
    const first = [block('heading', 'Un'), block('text', 'Il pleut.')];
    const cut = endAtSentence(content(...first, block('heading', 'Deux')));
    expect(cut.blocks).toEqual(first);
    expect(cut.toc.map(({ title }) => title)).toEqual(['Un']);
    expect(endAtSentence(content(...first, block('text', 'La mer est'))).blocks).toEqual(first);
  });

  test('never takes away all there is, nor half of a table', () => {
    const alone = content(block('text', 'La mer est'));
    expect(endAtSentence(alone)).toEqual(alone);
    const table = content(block('text', 'Voici.'), block('table', 'a | b'));
    expect(endAtSentence(table)).toEqual(table);
  });
});
