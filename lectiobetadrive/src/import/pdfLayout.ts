import type { Block, BlockKind, BookContent, TocEntry } from '@/core/types';

import { normalizeText, plainHeadingLevel } from './builder';
import { percentile } from './text';
import { emptyReport, type ImportReport } from './types';

/*
 * A PDF has no paragraphs, only pieces of text placed on a page. This file puts them back
 * together: rows, columns, then paragraphs, across line and page breaks. It is pure, so that it
 * can be tested without a PDF engine.
 */

/** A piece of text as drawn, in page units from the top-left corner. */
export interface Fragment {
  text: string;
  x: number;
  /** Baseline. */
  y: number;
  width: number;
  size: number;
  font: string;
  /** Fixed-width type, used for source code. */
  mono?: boolean;
  rotated?: boolean;
  /** A complete line, as recognised on a scan: nothing beside it belongs to it. */
  whole?: boolean;
}

export interface PdfPage {
  number: number;
  width: number;
  height: number;
  fragments: Fragment[];
}

export interface OutlineEntry {
  title: string;
  level: number;
  page: number;
}

interface Segment {
  fragments: Fragment[];
  x0: number;
  x1: number;
  y: number;
  size: number;
}

interface Line {
  text: string;
  cells: string[];
  page: number;
  x0: number;
  x1: number;
  y: number;
  size: number;
  font: string;
  mono: boolean;
  rtl: boolean;
  /** Distance to the start and end edges of its column. */
  indent: number;
  endGap: number;
  width: number;
  /** Changes with every column and page. */
  region: number;
  /** Position on the page, from 0 (top) to 1. */
  height: number;
  furniture: boolean;
  /** Read on a scan: a letter can be wrong. */
  scanned: boolean;
  /** Entry of a table of contents: it repeats a title, and is not one. */
  entry: boolean;
}

const rtlLetter = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const terminal = /[.!?…:؟۔](?:[\s"»”’')\]]|\d{1,2})*$/;
const bullet = /^(?:[•·▪▫◦●○■□‣⁃*]|[–—-](?=\s)|\(?\d{1,2}[.)](?=\s)|[a-z]\)(?=\s))\s*/;

export function layoutPdf(
  pages: PdfPage[],
  outline: OutlineEntry[] = [],
): BookContent & { report: ImportReport } {
  const report = emptyReport();
  const body = bodySize(pages);
  let region = 0;
  let unknown = 0;
  let letters = 0;

  const lines: Line[] = [];
  for (const page of pages) {
    const clean: Fragment[] = [];
    for (const fragment of page.fragments) {
      const text = cleanText(fragment.text);
      unknown += (fragment.text.match(unknownGlyph) ?? []).length;
      letters += (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
      // A piece without any known letter still takes its place: it is not a gap between words.
      if (fragment.text.trim() && !fragment.rotated) clean.push({ ...fragment, text });
    }
    if (clean.every((fragment) => !fragment.text.trim())) report.emptyPages += 1;
    const { caps, rest } = dropCaps(clean, body.size);
    const rows = toRows(rest);
    for (const column of orderColumns(rows, isRtl(rest))) {
      region += 1;
      lines.push(...toLines(column, page, region));
    }
    for (const cap of caps) attachCap(lines, cap, page.number);
  }
  report.unreadable = letters + unknown > 0 ? unknown / (letters + unknown) : 0;

  markFurniture(lines, pages, body.size);
  markContents(lines);
  const { blocks, headingSizes } = toBlocks(lines, body);
  report.furniture = blocks.filter((block) => block.kind === 'furniture').length;
  rankHeadings(blocks, headingSizes);
  return { blocks, toc: buildToc(blocks, outline, pages.length), report };
}

const unknownGlyph = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFD\uE000-\uF8FF]/g;

/** Joined letters and presentation forms back to plain letters; unknown glyphs removed. */
function cleanText(text: string): string {
  return text
    .replace(/[\uFB00-\uFB06\uFB1D-\uFDFF\uFE70-\uFEFC]+/g, (forms) => forms.normalize('NFKC'))
    // The bullets of Word and LaTeX symbol fonts.
    .replace(/[\u000F\uF0B7\uF0A7\uF076\uF0D8\uF0A8\uF0FC]/g, '•')
    .replace(unknownGlyph, '')
    .replace(/[\uFEFF\u200B-\u200F\u202A-\u202E]/g, '');
}

/** Size and font of the running text. */
export function bodySize(pages: PdfPage[]): { size: number; font: string } {
  const sizes = new Map<number, number>();
  const fonts = new Map<string, number>();
  for (const page of pages) {
    for (const { text, size, font } of page.fragments) {
      const key = Math.round(size * 2) / 2;
      sizes.set(key, (sizes.get(key) ?? 0) + text.length);
      fonts.set(font, (fonts.get(font) ?? 0) + text.length);
    }
  }
  const top = <T>(map: Map<T, number>) => [...map].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { size: top(sizes) ?? 10, font: top(fonts) ?? '' };
}

function isRtl(fragments: Fragment[]): boolean {
  const text = fragments.map((fragment) => fragment.text).join('');
  if (!rtlLetter.test(text)) return false;
  const count = (letters: RegExp) => text.match(letters)?.length ?? 0;
  return count(new RegExp(rtlLetter, 'g')) > count(/\p{L}/gu) / 2;
}

/** A large first letter that opens a chapter sits lower than its line. */
function dropCaps(fragments: Fragment[], body: number) {
  const caps: Fragment[] = [];
  const rest: Fragment[] = [];
  for (const fragment of fragments) {
    const isCap =
      fragment.size > body * 1.9 &&
      /^[«"“]?\s?\p{Lu}['’]?$/u.test(fragment.text.trim()) &&
      fragments.some(
        (other) =>
          other !== fragment &&
          other.size < body * 1.3 &&
          other.y < fragment.y - body * 0.5 &&
          other.y > fragment.y - fragment.size &&
          other.x >= fragment.x + fragment.width - 1 &&
          other.x < fragment.x + fragment.width + body * 2,
      );
    (isCap ? caps : rest).push(fragment);
  }
  return { caps, rest };
}

function attachCap(lines: Line[], cap: Fragment, page: number) {
  const beside = lines
    .filter((l) => l.page === page && l.x0 >= cap.x + cap.width - 1 && l.x0 < cap.x + cap.width * 3 && l.y < cap.y + cap.size * 0.12 && l.y > cap.y - cap.size)
    .sort((a, b) => a.y - b.y);
  beside.forEach((line, i) => {
    if (i === 0) line.text = cap.text.trim() + line.text;
    if (i === 0) line.cells = [line.text];
    line.x0 = cap.x;
    line.indent = 0;
  });
}

function toRows(fragments: Fragment[]): Segment[][] {
  const sorted = [...fragments].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: { y: number; size: number; fragments: Fragment[] }[] = [];
  for (const fragment of sorted) {
    const row = rows[rows.length - 1];
    // Notes and exponents sit a little higher or lower than their line.
    if (row && Math.abs(fragment.y - row.y) <= 0.45 * Math.max(fragment.size, row.size)) {
      if (fragment.size > row.size || (fragment.size === row.size && fragment.text.length > 3)) row.y = fragment.y;
      row.size = Math.max(row.size, fragment.size);
      row.fragments.push(fragment);
    } else {
      rows.push({ y: fragment.y, size: fragment.size, fragments: [fragment] });
    }
  }
  return rows.map(({ y, fragments: parts }) => {
    parts.sort((a, b) => a.x - b.x);
    const segments: Segment[] = [];
    for (const part of parts) {
      const last = segments[segments.length - 1];
      if (last && !part.whole && part.x - last.x1 < 1.2 * Math.max(part.size, last.size)) {
        last.fragments.push(part);
        last.x1 = Math.max(last.x1, part.x + part.width);
        last.size = Math.max(last.size, part.size);
      } else {
        segments.push({ fragments: [part], x0: part.x, x1: part.x + part.width, y, size: part.size });
      }
    }
    return segments;
  });
}

/**
 * Finds columns and returns rows in reading order. Titles that cross the gap between columns
 * split them into bands, read one after the other.
 */
function orderColumns(rows: Segment[][], rtl: boolean, depth = 0): Segment[][][] {
  const gutter = depth < 3 ? findGutter(rows) : null;
  if (gutter === null) return rows.length > 0 ? [rows] : [];
  const out: Segment[][][] = [];
  let left: Segment[][] = [];
  let right: Segment[][] = [];
  const flush = () => {
    const sides = rtl ? [right, left] : [left, right];
    for (const side of sides) out.push(...orderColumns(side, rtl, depth + 1));
    left = [];
    right = [];
  };
  for (const row of rows) {
    if (row.some((s) => s.x0 < gutter - 2 && s.x1 > gutter + 2)) {
      flush();
      const last = out[out.length - 1];
      if (last && last.every((r) => r.some((s) => s.x0 < gutter && s.x1 > gutter))) last.push(row);
      else out.push([row]);
      continue;
    }
    const before = row.filter((s) => s.x1 <= gutter + 2);
    const after = row.filter((s) => s.x1 > gutter + 2);
    if (before.length > 0) left.push(before);
    if (after.length > 0) right.push(after);
  }
  flush();
  return out;
}

function findGutter(rows: Segment[][]): number | null {
  const segments = rows.flat();
  if (rows.length < 8 || segments.length < 12) return null;
  const x0 = Math.min(...segments.map((s) => s.x0));
  const x1 = Math.max(...segments.map((s) => s.x1));
  let best: { x: number; crossing: number } | null = null;
  for (let share = 0.24; share <= 0.76; share += 0.01) {
    const x = x0 + (x1 - x0) * share;
    const crossing = segments.filter((s) => s.x0 < x - 2 && s.x1 > x + 2).length;
    if (!best || crossing < best.crossing || (crossing === best.crossing && Math.abs(share - 0.5) < Math.abs((best.x - x0) / (x1 - x0) - 0.5))) {
      best = { x, crossing };
    }
  }
  if (!best || best.crossing > rows.length * 0.3) return null;
  const { x } = best;
  const before = segments.filter((s) => s.x1 <= x + 2);
  const after = segments.filter((s) => s.x0 >= x - 2);
  const facing = rows.filter((row) => row.some((s) => s.x1 <= x + 2) && row.some((s) => s.x0 >= x - 2));
  if (before.length < 5 || after.length < 5 || facing.length < 4) return null;
  // The cells of a table are short; the lines of a column are not.
  const wide = (list: Segment[]) => percentile(list.map((s) => (s.x1 - s.x0) / s.size), 0.5) >= 8;
  return wide(before) && wide(after) ? x : null;
}

function toLines(rows: Segment[][], page: PdfPage, region: number): Line[] {
  const rtl = isRtl(rows.flat().flatMap((segment) => segment.fragments));
  const starts = rows.map((row) => row[0]!.x0);
  const ends = rows.map((row) => row[row.length - 1]!.x1);
  const left = percentile(starts, 0.12);
  const right = percentile(ends, 0.92);
  return rows.map((row): Line => {
    const x0 = row[0]!.x0;
    const x1 = row[row.length - 1]!.x1;
    const cells = (rtl ? [...row].reverse() : row).map((segment) => segmentText(segment, rtl));
    const fragments = row.flatMap((segment) => segment.fragments);
    const main = fragments.reduce((a, b) => (b.text.length > a.text.length ? b : a));
    return {
      text: unspace(normalizeText(cells.join(' '))),
      cells,
      page: page.number,
      x0,
      x1,
      y: row[0]!.y,
      size: main.size,
      font: main.font,
      mono: fragments.every((fragment) => fragment.mono || !fragment.text.trim()),
      rtl,
      indent: Math.max(rtl ? right - x1 : x0 - left, 0),
      endGap: Math.max(rtl ? x0 - left : right - x1, 0),
      width: Math.max(right - left, 1),
      region,
      height: row[0]!.y / page.height,
      furniture: false,
      scanned: main.whole ?? false,
      entry: false,
    };
  });
}

/** Joins the pieces of a row. In Arabic, numbers and Latin words keep their own direction. */
function segmentText(segment: Segment, rtl: boolean): string {
  const parts = segment.fragments;
  let order = parts;
  if (rtl) {
    order = [];
    let run: Fragment[] = [];
    for (const part of parts) {
      if (rtlLetter.test(part.text) || !/[\p{L}\p{N}]/u.test(part.text)) {
        order.unshift(...run);
        run = [];
        order.unshift(part);
      } else {
        run.push(part);
      }
    }
    order.unshift(...run);
  }
  let text = '';
  order.forEach((part, i) => {
    const previous = order[i - 1];
    // In Arabic text, the full stop after a Latin word is drawn on its left.
    const letters = rtl && !rtlLetter.test(part.text) ? part.text.replace(/^([.,،؛:!؟»)]+)(.*[\p{L}\p{N}])$/u, '$2$1') : part.text;
    if (previous) {
      const gap = Math.max(part.x - (previous.x + previous.width), previous.x - (part.x + part.width));
      if (gap > 0.1 * Math.min(part.size, previous.size)) text += ' ';
    }
    text += letters;
  });
  return normalizeText(text);
}

/** "C H A P I T R E" becomes "CHAPITRE". */
function unspace(text: string): string {
  return /^(?:\p{L} ){4,}\p{L}$/u.test(text) ? text.replace(/ /g, '') : text;
}

/** Repeated headers and footers, page numbers and footnotes: kept, but not read. */
function markFurniture(lines: Line[], pages: PdfPage[], body: number) {
  const byPage = new Map<number, Line[]>();
  for (const line of lines) {
    const list = byPage.get(line.page);
    if (list) list.push(line);
    else byPage.set(line.page, [line]);
  }
  const edges: { line: Line; edge: 'top' | 'bottom' }[] = [];
  for (const list of byPage.values()) {
    const sorted = [...list].sort((a, b) => a.y - b.y);
    for (const line of sorted.slice(0, 2)) if (line.height < 0.2) edges.push({ line, edge: 'top' });
    for (const line of sorted.slice(-2)) if (line.height > 0.8) edges.push({ line, edge: 'bottom' });
  }
  const often = Math.max(3, Math.min(pages.length * 0.08, 12));
  const repeated = new Map<string, Line[]>();
  const collect = (key: string, line: Line) => {
    const list = repeated.get(key);
    if (list) list.push(line);
    else repeated.set(key, [line]);
  };
  const plainText = (line: Line) => line.text.toLowerCase().replace(/\s+/g, ' ');
  // "12 | The title" changes on every page, but its number follows the pages. "Chapter 12" does not.
  const numbered = (line: Line) => plainText(line).replace(/[\d\u0660-\u0669]+/g, '#');
  for (const { line, edge } of edges) {
    collect(`${edge} ${plainText(line)}`, line);
    if (/\d/.test(line.text)) collect(`${edge}# ${numbered(line)}`, line);
  }
  const followsPages = (list: Line[]) => {
    const shifts = new Map<number, number>();
    for (const line of list) {
      for (const number of line.text.match(/\d+/g) ?? []) {
        const shift = Number(number) - line.page;
        shifts.set(shift, (shifts.get(shift) ?? 0) + 1);
      }
    }
    return Math.max(...shifts.values()) >= list.length * 0.6;
  };
  for (const [key, list] of repeated) {
    if (list.length < often || (/^\w+#/.test(key) && !followsPages(list))) continue;
    for (const line of list) line.furniture = true;
  }
  // On a scan, the same header is not always read the same way.
  const headers = edges.filter(({ line }) => line.scanned && line.furniture).map(({ line }) => line);
  for (const { line } of edges) {
    if (!line.scanned || line.furniture) continue;
    line.furniture = headers.some((header) => Math.abs(header.height - line.height) < 0.015 && alike(numbered(header), numbered(line)));
  }
  // "8 | Chapter 4" changes with every chapter, but starts or ends with the number of its page.
  const outer = (line: Line) => [/^(\d+)(?=\s)/, /\s(\d+)$/, /^(\d+)$/].flatMap((p) => p.exec(line.text)?.[1] ?? []).map(Number);
  const shifts = new Map<number, number>();
  for (const { line } of edges) {
    for (const number of new Set(outer(line))) shifts.set(number - line.page, (shifts.get(number - line.page) ?? 0) + 1);
  }
  const [shift, votes] = [...shifts].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  if (votes >= Math.max(3, pages.length * 0.2)) {
    for (const { line } of edges) if (outer(line).includes(line.page + shift)) line.furniture = true;
  }
  const pageNumber = /^[-–—.\s|]*(?:page|p\.|seite|s\.|стр\.?|страница|صفحة)?\s*(?:[\d\u0660-\u0669]{1,4}|[ivxlc]{1,7})(?:\s*(?:\/|sur|of|von|из|من)\s*[\d\u0660-\u0669]{1,4})?[-–—.\s|]*$/i;
  if (pages.length > 1) for (const { line } of edges) if (pageNumber.test(line.text)) line.furniture = true;
  // A page number that was not read as one: a sign or two, far from the text.
  for (const { line } of edges) {
    if (!line.scanned || line.furniture || line.text.length > 3) continue;
    line.furniture = byPage.get(line.page)!.every((other) => other === line || other.furniture || Math.abs(other.y - line.y) > line.size * 2.4);
  }
  // Footnotes: small lines that close a column, and their numbers left alone on a line.
  const byRegion = new Map<number, Line[]>();
  for (const line of lines) {
    if (line.furniture) continue;
    if (line.size < body * 0.85 && /^(?:\d{1,3}|[*†‡]+)$/.test(line.text)) line.furniture = true;
    else if (byRegion.has(line.region)) byRegion.get(line.region)!.push(line);
    else byRegion.set(line.region, [line]);
  }
  for (const list of byRegion.values()) {
    let at = list.length;
    while (at > 0 && list[at - 1]!.size <= body * 0.92 && list[at - 1]!.height > 0.45) at -= 1;
    while (at < list.length && !/^[[(]?(?:\d{1,3}|[*†‡])/.test(list[at]!.text)) at += 1;
    if (at > 0) for (const line of list.slice(at)) line.furniture = true;
  }
}

/** True when two texts differ by one letter in five at most. */
function alike(a: string, b: string): boolean {
  const most = Math.floor(Math.max(a.length, b.length) / 5);
  if (Math.abs(a.length - b.length) > most) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length]! <= most;
}

const contentsTitle = /^(?:sommaire|table des mati[èe]res|(?:table of )?contents|inhalt(?:sverzeichnis)?|содержание|оглавление|(?:قائمة |جدول )?(?:ال)?محتويات|(?:ال)?فهرس)$/i;

/** Finds the pages of the table of contents: their lines look like titles. */
function markContents(lines: Line[]) {
  const byPage = new Map<number, Line[]>();
  for (const line of lines) if (!line.furniture) byPage.set(line.page, [...(byPage.get(line.page) ?? []), line]);
  let previous = 0;
  for (const [page, list] of byPage) {
    const title = list.slice(0, 3).findIndex((line) => contentsTitle.test(line.text.replace(/[^\p{L}\s]/gu, '').trim()));
    const entries = list.slice(title + 1);
    const numbered = entries.filter((line) => /[\s.…·_]\d{1,4}$/.test(line.text)).length;
    const short = entries.filter((line) => line.endGap > line.width * 0.15 || /\d$/.test(line.text)).length;
    const found = title >= 0 ? short >= entries.length * 0.6 : page === previous + 1 && previous > 0 && numbered >= entries.length * 0.6;
    if (entries.length < 3 || !found) continue;
    for (const line of entries) line.entry = true;
    previous = page;
  }
}

/** In the middle of its line, as a title: it does not go on in the next column or page. */
const centred = (line: Line) => line.indent > line.width * 0.12 && Math.abs(line.indent - line.endGap) < line.size * 2;

interface Draft {
  kind: BlockKind;
  size: number;
  lines: Line[];
}

function toBlocks(lines: Line[], body: { size: number; font: string }) {
  const plain = lines.filter((line) => !line.furniture && Math.abs(line.size - body.size) < 0.6);
  const pitches: number[] = [];
  for (let i = 1; i < plain.length; i += 1) {
    if (plain[i]!.region === plain[i - 1]!.region) pitches.push(plain[i]!.y - plain[i - 1]!.y);
  }
  const pitch = percentile(pitches.filter((p) => p > 0), 0.4) || body.size * 1.25;
  const justified = plain.filter((line) => line.endGap < line.size * 0.6).length > plain.length * 0.5;
  const indented = plain.filter((line) => line.indent > line.size * 0.8).length > plain.length * 0.04;

  const drafts: Draft[] = [];
  let waiting: Draft[] = [];
  let current: Draft | null = null;
  const close = () => {
    if (current) drafts.push(current);
    drafts.push(...waiting);
    waiting = [];
    current = null;
  };

  lines.forEach((line, i) => {
    if (line.furniture) {
      const last = waiting[waiting.length - 1];
      const previous = last?.lines[last.lines.length - 1];
      if (last && previous && previous.region === line.region && line.y - previous.y < line.size * 1.6 && line.height > 0.45) last.lines.push(line);
      else waiting.push({ kind: 'furniture', size: line.size, lines: [line] });
      return;
    }
    const kind = kindOf(line, lines[i - 1], lines[i + 1], body, pitch);
    const previous = current?.lines[current.lines.length - 1];
    if (current && previous && joins(current, previous, line, kind)) {
      current.lines.push(line);
      return;
    }
    close();
    current = { kind, size: line.size, lines: [line] };
  });
  close();

  function joins(draft: Draft, previous: Line, line: Line, kind: BlockKind): boolean {
    const sameRegion = previous.region === line.region;
    const gap = line.y - previous.y;
    if (kind === 'heading' || draft.kind === 'heading') {
      return (
        kind === draft.kind && sameRegion && Math.abs(line.size - draft.size) < 0.6 &&
        gap < line.size * 1.7 && draft.lines.length < 4 && !/^(\d+(\.\d+)*|[IVXLC]+)[.)\s]/.test(line.text)
      );
    }
    if (kind !== draft.kind && !(kind === 'text' && draft.kind === 'item')) return false;
    if (kind === 'table' || kind === 'formula' || kind === 'code') return sameRegion && gap < pitch * 2.2;
    if (bullet.test(line.text)) return false;
    if (sameRegion && gap > 0 && gap < pitch * 1.45 && isVerse(previous) && isVerse(line)) {
      if (!terminal.test(previous.text) || (draft.lines.length > 2 && draft.lines.every(isVerse))) return true;
    }
    const short = previous.endGap > Math.max(previous.size * 2.5, previous.width * 0.12);
    const ended = terminal.test(previous.text);
    const opens = line.indent > line.size * 0.8 && line.indent < line.width * 0.4;
    if (!sameRegion) {
      if (centred(previous) || centred(line)) return false;
      // A sentence that goes on in the next column or page.
      if (!ended) return Math.abs(line.size - previous.size) < 1.2;
      if (/^\p{Ll}/u.test(line.text)) return true;
      return indented && !short && !opens;
    }
    if (gap > pitch * 1.45 || gap < 0) return false;
    if (Math.abs(line.size - previous.size) > 1.2) return false;
    if (draft.kind === 'item') return line.indent >= draft.lines[0]!.indent - 1 && !(short && ended);
    // An indented line opens a paragraph, unless the sentence was still running: a hanging indent.
    if (opens && line.indent > previous.indent + line.size * 0.8 && (ended || short)) return false;
    if (short && (ended || justified)) return false;
    return true;
  }

  const words = vocabulary(lines);
  const headingSizes = new Set<number>();
  const blocks: Block[] = [];
  for (const draft of drafts) {
    const page = draft.lines[0]!.page;
    if (draft.kind === 'table' || draft.kind === 'formula') {
      const text = draft.lines
        .map((line) => line.cells.join(' | ').replace(/(?:[.·…_]\s?){4,}/g, ' … ').replace(/\s+/g, ' ').trim())
        .join('\n');
      const last = blocks[blocks.length - 1];
      if (draft.kind === 'table' && last?.kind === 'table' && last.page === page) last.text += `\n${text}`;
      else blocks.push({ kind: draft.kind, text, page });
      continue;
    }
    if (draft.kind === 'code') {
      const left = Math.min(...draft.lines.map((line) => line.x0));
      const indent = (line: Line) => ' '.repeat(Math.round((line.x0 - left) / (line.size * 0.6)));
      blocks.push({ kind: 'code', text: draft.lines.map((line) => indent(line) + line.text).join('\n'), page });
      continue;
    }
    if (draft.kind === 'text' && draft.lines.length > 2 && draft.lines.every(isVerse)) {
      blocks.push({ kind: 'verse', text: draft.lines.map((line) => line.text).join('\n'), page });
      continue;
    }
    const { text, breaks } = joinLines(draft.lines, words);
    if (!text) continue;
    let { kind } = draft;
    if (kind === 'heading' && text.length > 180) kind = 'text';
    const block: Block = { kind, text: kind === 'item' ? text.replace(/^[•·▪▫◦●○■□‣⁃*]\s*/, '') : text, page };
    if (kind === 'heading') {
      headingSizes.add(Math.round(draft.size * 2) / 2);
      block.level = Math.round(draft.size * 2) / 2;
    }
    if (breaks.length > 0) block.pageBreaks = breaks;
    blocks.push(block);
  }
  return { blocks, headingSizes };
}

/** A line of poetry: it starts with a capital and stops before the edge. */
function isVerse(line: Line): boolean {
  return /^[«"“(]?\s?\p{Lu}/u.test(line.text) && line.endGap > line.width * 0.1 && line.text.length < 80;
}

function kindOf(line: Line, before: Line | undefined, after: Line | undefined, body: { size: number; font: string }, pitch: number): BlockKind {
  const { text } = line;
  if (line.entry) return 'table';
  if (line.mono && text.length > 1) return 'code';
  if (/(?:[.·…_]\s?){5,}\s*[\divxlc]+$/i.test(text)) return 'table';
  const isRow = (other: Line | undefined) => other !== undefined && !other.furniture && other.region === line.region && other.cells.length >= 2;
  if (line.cells.length >= 3 && (isRow(before) || isRow(after))) return 'table';
  if (line.cells.length === 2 && isRow(before) && isRow(after) && /\d/.test(text)) return 'table';

  const letters = text.match(/\p{L}{2,}/gu)?.join('').length ?? 0;
  const signs = text.match(/[=+×÷∑∫√≤≥≈≠∈∀∃→⇒±∞∂∇^{}|<>]/g)?.length ?? 0;
  if (signs > 0 && text.length < 90 && letters < text.replace(/\s/g, '').length * 0.4) return 'formula';

  const gapBefore = !before || before.region !== line.region || before.furniture ? Infinity : line.y - before.y;
  const gapAfter = !after || after.region !== line.region || after.furniture ? Infinity : after.y - line.y;
  const words = text.split(/\s+/).length;
  if (line.size >= body.size * 1.17 && letters > 0 && text.length <= 140) return 'heading';
  const alone = gapBefore > pitch * 1.4 && (gapAfter > pitch * 1.15 || plainHeadingLevel(text) > 0);
  if (alone && gapBefore !== Infinity || (alone && before === undefined)) {
    if (plainHeadingLevel(text) > 0 && words <= 14 && !/^[\d\sIVXLC.]+$/.test(text)) return 'heading';
    const different = line.font !== body.font && line.size >= body.size * 0.98;
    if (different && words <= 12 && letters > 2 && !/[.!?;:,»”"]$/.test(text) && line.endGap > line.width * 0.2) return 'heading';
  }
  return bullet.test(text) && !/^[–—-]\s/.test(text) ? 'item' : 'text';
}

/** Words seen whole somewhere: they tell a broken word from a real compound. */
function vocabulary(lines: Line[]): Set<string> {
  const seen = new Set<string>();
  for (const { text } of lines) {
    const tokens = text.toLowerCase().match(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu) ?? [];
    tokens.forEach((token, i) => {
      if (i < tokens.length - 1 || !/-$/.test(text)) seen.add(token);
    });
  }
  return seen;
}

function joinLines(lines: Line[], words: Set<string>): { text: string; breaks: [number, number][] } {
  let text = '';
  let page = lines[0]!.page;
  const breaks: [number, number][] = [];
  for (const line of lines) {
    const next = line.text;
    if (!next) continue;
    let join = text ? ' ' : '';
    // Only the end of the text matters: a paragraph can be long.
    const broken = /[-\u2010\u00AD\u00AC]/.test(text.slice(-1)) ? /([\p{L}\p{M}]+).$/u.exec(text.slice(-80)) : null;
    const start = /^[\p{Ll}\p{M}]+/u.exec(next)?.[0];
    if (broken && start) {
      const whole = `${broken[1]}${start}`.toLowerCase();
      const compound = `${broken[1]}-${start}`.toLowerCase();
      const keep = !words.has(whole) && (words.has(compound) || /^(?:peut|vis|quelqu|là|celui|celle|ceux|moi|toi|soi|lui|dit|est|a|t)$/i.test(broken[1]!) || /^(?:t|ce|il|elle|on|je|tu|nous|vous|ils|elles|là|ci|même|mêmes|être|dire|to)$/.test(start));
      if (!keep) text = text.slice(0, -1);
      join = '';
    }
    if (line.page !== page) {
      page = line.page;
      breaks.push([text.length + join.length, page]);
    }
    text += join + next;
  }
  return { text, breaks };
}

/** Largest titles become chapters, the next size sections, all others sub-sections. */
function rankHeadings(blocks: Block[], sizes: Set<number>) {
  const ranked = [...sizes].sort((a, b) => b - a);
  for (const block of blocks) {
    if (block.kind === 'heading') block.level = Math.min(ranked.indexOf(block.level ?? 0) + 1, 3);
  }
}

const simplified = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function buildToc(blocks: Block[], outline: OutlineEntry[], pages: number): TocEntry[] {
  if (outline.length > 1) {
    const toc: TocEntry[] = [];
    let from = 0;
    for (const { title, level, page } of outline) {
      const name = simplified(title);
      let match = -1;
      let score = 0;
      let firstOnPage = -1;
      for (let i = from; i < blocks.length && blocks[i]!.page <= page; i += 1) {
        const block = blocks[i]!;
        const covers = block.page === page || block.pageBreaks?.some(([, p]) => p === page);
        if (!covers || block.kind === 'furniture') continue;
        if (firstOnPage < 0 && block.page === page) firstOnPage = i;
        if (block.text.length > 220 || name.length < 2) continue;
        const text = simplified(block.text);
        const near = text === name ? 3 : text.endsWith(name) || (text.length > 4 && name.includes(text)) ? 2 : text.includes(name) ? 1 : 0;
        const value = near && near + (block.kind === 'heading' ? 3 : 0);
        if (value > score) [match, score] = [i, value];
      }
      const block = match >= 0 ? match : firstOnPage;
      if (block < 0) continue;
      if (score >= 2 && blocks[block]!.kind === 'text' && blocks[block]!.text.length < 120) {
        blocks[block]!.kind = 'heading';
        blocks[block]!.level = level;
      }
      toc.push({ title, level, block });
      from = block;
    }
    if (toc.length > 1) return toc;
  }
  const headings = blocks.flatMap((block, i): TocEntry[] =>
    block.kind === 'heading' ? [{ title: block.text, level: block.level ?? 1, block: i }] : [],
  );
  // Too many "titles" means that large type is only the style of the document.
  return headings.length > 1 && headings.length <= Math.max(pages * 4, 40) ? headings : [];
}
