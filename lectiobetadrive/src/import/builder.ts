import type { Block, BlockKind, BookContent, TocEntry } from '@/core/types';
import { PAGE_LENGTH } from '@/content';

/** Collects blocks and headings for formats that have no real pages. */
export class BookBuilder {
  readonly blocks: Block[] = [];
  readonly toc: TocEntry[] = [];
  private characters = 0;

  get page(): number {
    return 1 + Math.floor(this.characters / PAGE_LENGTH);
  }

  add(kind: BlockKind, text: string, level?: number): number {
    const clean =
      kind === 'code' || kind === 'table' || kind === 'verse'
        ? text.replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '')
        : normalizeText(text);
    if (!clean) return -1;
    const page = this.page;
    const block: Block = { kind, text: clean, page };
    // Long paragraphs cross estimated pages too.
    const breaks: [number, number][] = [];
    const end = this.characters + clean.length;
    for (let next = page * PAGE_LENGTH, p = page + 1; next < end; next += PAGE_LENGTH, p += 1) {
      breaks.push([next - this.characters, p]);
    }
    if (breaks.length > 0) block.pageBreaks = breaks;
    if (kind === 'heading') {
      block.level = Math.min(Math.max(level ?? 1, 1), 3);
      this.toc.push({ title: clean, level: block.level, block: this.blocks.length });
    }
    this.blocks.push(block);
    this.characters = end;
    return this.blocks.length - 1;
  }

  content(): BookContent & { pages: number } {
    return { blocks: this.blocks, toc: this.toc, pages: this.page };
  }
}

/** One space between words, no soft hyphens. Accents are composed; French spaces are kept. */
export function normalizeText(text: string): string {
  return text
    .replace(/[\u00AD\u200B\uFEFF]/g, '')
    .replace(/[ \t\r\n\f\v]+/g, ' ')
    .trim()
    .normalize('NFC');
}

const chapterWord =
  /^(chapitre|chapter|kapitel|глава|часть|partie|part|teil|livre|book|buch|книга|acte|act|akt|действие|sc[èe]ne|scene|szene|явление|الفصل|الباب|الجزء|القسم|prologue|prolog|пролог|[ée]pilogue|epilog|эпилог|pr[ée]face|vorwort|предисловие|مقدمة|introduction|einleitung|введение|conclusion|schluss|заключение|خاتمة|avant-propos|foreword|table des mati[èe]res)(?![\p{L}])/iu;

/** Level of a line that looks like a chapter title in plain text, or 0. */
export function plainHeadingLevel(line: string): number {
  const text = line.trim();
  if (text.length === 0 || text.length > 90 || /[,;]$/.test(text)) return 0;
  if (chapterWord.test(text)) return /[.]$/.test(text) && text.split(/\s+/).length > 8 ? 0 : 1;
  if (/^(?:[IVXLC]+|\d{1,3})[.)]?$/.test(text)) return 1;
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 4 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) {
    return /[.!?]$/.test(text) && text.length > 60 ? 0 : 1;
  }
  if (/^\d+(?:\.\d+)+\.?\s+\p{Lu}/u.test(text) && !/[.!?:]$/.test(text)) return 2;
  return 0;
}
