import type { BookContent } from '@/core/types';

export type BookFormat = 'pdf' | 'epub' | 'fb2' | 'docx' | 'odt' | 'txt' | 'md' | 'html' | 'paste' | 'demo';

/** What the import did to the text. Shown to the reader: nothing is removed silently. */
export interface ImportReport {
  /** Running headers, page numbers and footnotes left out of the reading flow. */
  furniture: number;
  /** Pages with no text, probably scanned images. */
  emptyPages: number;
  /** Footnote calls left out of the sentences. */
  noteCalls: number;
  /** Illustrations that are only mentioned. */
  figures: number;
  /** Share of characters that the file does not identify, from 0 to 1. */
  unreadable: number;
}

/** Why the text of a PDF has to be recognised on the images of its pages: photos, or letters without names. */
export type Unread = 'scanned' | 'garbled';

export interface ParsedBook extends BookContent {
  title: string;
  author?: string;
  format: BookFormat;
  pages: number;
  /** False when pages are estimated because the format has none. */
  realPages: boolean;
  cover?: Blob;
  report: ImportReport;
  /** Set when there is not enough text to read as it is. */
  unread?: Unread;
}

export type ImportErrorCode =
  | 'empty'
  | 'unsupported'
  | 'kindle'
  | 'invalid'
  | 'protected'
  | 'password'
  | 'scanned'
  | 'too-large'
  | 'cancelled';

export class ImportError extends Error {
  readonly code: ImportErrorCode;
  constructor(code: ImportErrorCode, cause?: unknown) {
    super(code, { cause });
    this.code = code;
  }
}

export interface ImportContext {
  /** From 0 to 1. */
  progress: (value: number) => void;
  /** Asks the reader for the password of a protected file. Null when they give up. */
  password: (wrong: boolean) => Promise<string | null>;
  signal: AbortSignal;
}

export const emptyReport = (): ImportReport => ({
  furniture: 0,
  emptyPages: 0,
  noteCalls: 0,
  figures: 0,
  unreadable: 0,
});

/** Lets the interface breathe during long work. */
export const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
