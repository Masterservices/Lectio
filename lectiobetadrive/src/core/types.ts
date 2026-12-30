export type Direction = 'ltr' | 'rtl';

/** Languages whose grammar Lectio knows. Any other text is read with punctuation rules only. */
export type TextLanguage = 'fr' | 'en' | 'ar' | 'ru' | 'de' | 'other';

export type BlockKind =
  | 'heading'
  | 'text'
  | 'item'
  | 'quote'
  | 'verse'
  /** Shown whole, never word by word. */
  | 'table'
  | 'code'
  | 'formula'
  | 'figure'
  /** Running headers, page numbers. Kept in the book, left out of the reading flow. */
  | 'furniture';

export interface Block {
  kind: BlockKind;
  text: string;
  /** 1-based page where the block starts. */
  page: number;
  /** Heading depth, 1 to 3. */
  level?: number;
  /** Pages that start inside the block, as [offset in text, page]. */
  pageBreaks?: [number, number][];
}

export interface TocEntry {
  title: string;
  level: number;
  /** Index of the block the entry points to. */
  block: number;
}

export interface BookContent {
  blocks: Block[];
  toc: TocEntry[];
}

/**
 * A place in the original text, never a word index (decision D-004): it stays valid when the
 * rules that split words change.
 */
export interface Position {
  block: number;
  offset: number;
}

export type ReadingMode = 'classic' | 'rsvp' | 'groups' | 'wave' | 'finger' | 'lens';
