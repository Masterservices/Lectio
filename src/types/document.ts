import type { Language } from '@/i18n/languages';

export interface LibraryDocument {
  id: string;
  title: string;
  author?: string;
  category?: string;
  /** From 0 to 1. */
  progress: number;
  addedAt: number;
  /** Null until the document is first opened. */
  lastOpenedAt: number | null;
  /** Image of the first page, once PDF processing provides one. */
  coverUri?: string;
}

/** What the reader displays. Its language sets font and direction, not the interface's. */
export interface ReaderContent {
  language: Language;
  /** Each page is a list of paragraphs. */
  pages: readonly (readonly string[])[];
}
