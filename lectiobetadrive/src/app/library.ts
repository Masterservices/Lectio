import { detectLanguage, sampleOf } from '@/core/language';
import type { Session } from '@/core/stats';
import { buildModel, positionOf, relocate, wordAt, type TextModel } from '@/core/tokenize';
import type { BookContent, Direction, Position, TextLanguage } from '@/core/types';
import { densityProfile } from '@/core/wave';
import type { BookFormat, ImportReport, ParsedBook } from '@/import/types';
import type { ScanLanguage } from '@/scan/files';
import { askToKeep, clearAll, isLasting, read, readAll, remove, removeUnder, write } from '@/storage/database';

import { createStore, useStore } from './store';

export interface Bookmark {
  position: Position;
  page: number;
  /** First words, to recognise the place. */
  text: string;
  at: number;
}

/** Why the pages of a scan are not being read. */
export type ScanStop = 'reader' | 'password' | 'language' | 'network' | 'browser' | 'empty' | 'failed';

/** A book whose text is recognised on the pictures of its pages. See scans.ts. */
export interface BookScan {
  language: ScanLanguage;
  /** Who says so: Lectio by a guess, the reader, or the reader again after a doubt. */
  trust: 0 | 1 | 2;
  /** Every page is read as a picture: the text that the file holds is unusable. */
  all: boolean;
  /** Pages to recognise, and those that are. */
  total: number;
  done: number;
  /** Pages whose text is in the book, counted from the first one. */
  ready: number;
  stopped?: ScanStop;
}

/** What the shelves need to know. The text itself is loaded when the book is opened. */
export interface BookMeta {
  id: string;
  title: string;
  author?: string;
  format: BookFormat;
  pages: number;
  realPages: boolean;
  words: number;
  language: TextLanguage;
  direction: Direction;
  /** Cover colour and shape. */
  tone: number;
  wave: number[];
  hasCover: boolean;
  /** The original file is kept, so that its real pages can be shown. */
  hasFile: boolean;
  size: number;
  fingerprint: string;
  report: ImportReport;
  addedAt: number;
  openedAt: number | null;
  finishedAt: number | null;
  position: Position;
  page: number;
  /** From 0 to 1. */
  progress: number;
  study: boolean;
  bookmarks: Bookmark[];
  /** Headers, page numbers and footnotes are read with the text. */
  furniture: boolean;
  scan?: BookScan;
}

export const bookOf = (id: string) => library.get().books.find((book) => book.id === id);

/** Pages of a scan are still to be recognised. */
export const unfinished = ({ scan }: BookMeta) => scan !== undefined && scan.done < scan.total;

/** Pages whose text is in the book, counted from the first one, then their share. */
export const readyPages = ({ scan, pages }: BookMeta) => (scan ? Math.min(scan.ready, pages) : pages);
export const readyShare = (book: BookMeta) => readyPages(book) / book.pages;

interface Library {
  ready: boolean;
  /** False when this browser forgets everything once the page is closed. */
  lasting: boolean;
  books: BookMeta[];
  sessions: Session[];
}

export const library = createStore<Library>({ ready: false, lasting: true, books: [], sessions: [] });

export const useLibrary = <S>(select: (state: Library) => S): S => useStore(library, select);

export async function loadLibrary(): Promise<void> {
  const [books, sessions, lasting] = await Promise.all([
    readAll<BookMeta>('books').catch(() => []),
    readAll<Session>('sessions').catch(() => []),
    isLasting(),
  ]);
  library.set({
    ready: true,
    lasting,
    books: books.sort((a, b) => (b.openedAt ?? b.addedAt) - (a.openedAt ?? a.addedAt)),
    sessions: sessions.sort((a, b) => a.startedAt - b.startedAt),
  });
}

/** Two quick sums and the size: enough to recognise a file that is already on the shelf. */
export function fingerprintOf(bytes: Uint8Array): string {
  let a = 0x811c9dc5;
  let b = 0x1000193;
  const step = Math.max(1, Math.floor(bytes.length / 2_000_000));
  for (let i = 0; i < bytes.length; i += step) {
    a = Math.imul(a ^ bytes[i]!, 0x01000193);
    b = (Math.imul(b, 31) + bytes[i]!) | 0;
  }
  return `${bytes.length.toString(36)}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** Pages 1–10, 11–20… for long books without any title. Their names are written by the interface. */
const PAGES_PER_PART = 10;

function withParts(content: BookContent, pages: number): BookContent {
  if (content.toc.length > 1 || pages < PAGES_PER_PART * 1.5) return content;
  const toc: BookContent['toc'] = [];
  for (let page = 1; page <= pages; page += PAGES_PER_PART) {
    const block = content.blocks.findIndex((b) => b.page >= page && b.kind !== 'furniture');
    if (block >= 0 && toc[toc.length - 1]?.block !== block) toc.push({ title: '', level: 1, block });
  }
  return { ...content, toc };
}

export interface OpenBook {
  meta: BookMeta;
  content: BookContent;
  model: TextModel;
}

/** The last book that was opened. Its text changes when pages are recognised. */
export const opened = createStore<{ book: OpenBook | null }>({ book: null });

const modelOf = (content: BookContent, meta: Pick<BookMeta, 'language' | 'direction' | 'furniture'>) =>
  buildModel(content.blocks, meta.language, meta.direction, { furniture: meta.furniture });

const waveOf = (model: TextModel) => densityProfile(model, 72).map((value) => Math.round(value * 100) / 100);

/** Puts a book on the shelf. Returns the one already there when the file is known. */
export async function addBook(
  parsed: ParsedBook,
  bytes: Uint8Array | null,
  fingerprint: string,
  scan?: BookScan,
): Promise<{ book: BookMeta; known: boolean }> {
  const known = library.get().books.find((book) => book.fingerprint === fingerprint);
  if (known) return { book: known, known: true };

  // The text of a scan comes later.
  const content = scan ? { blocks: [], toc: [] } : withParts({ blocks: parsed.blocks, toc: parsed.toc }, parsed.pages);
  const { language, direction } = scan ? spoken(scan.language) : detectLanguage(sampleOf(content));
  const model = modelOf(content, { language, direction, furniture: false });
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const keepFile = bytes !== null && parsed.format === 'pdf';
  const book: BookMeta = {
    id,
    title: parsed.title,
    author: parsed.author,
    format: parsed.format,
    pages: parsed.pages,
    realPages: parsed.realPages,
    words: model.words.length,
    language,
    direction,
    tone: [...parsed.title].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % 6,
    wave: waveOf(model),
    hasCover: parsed.cover !== undefined,
    hasFile: keepFile,
    size: bytes?.length ?? 0,
    fingerprint,
    report: parsed.report,
    addedAt: Date.now(),
    openedAt: null,
    finishedAt: null,
    position: positionOf(model, 0),
    page: 1,
    progress: 0,
    study: false,
    bookmarks: [],
    furniture: false,
    scan,
  };
  const saved = await Promise.all([
    write('contents', id, content),
    write('books', id, book),
    parsed.cover ? write('covers', id, parsed.cover) : true,
    keepFile ? write('files', id, bytes) : true,
  ]);
  if (parsed.format !== 'demo') void askToKeep();
  opened.set({ book: { meta: book, content, model } });
  library.set(({ books, lasting }) => ({ books: [book, ...books], lasting: lasting && saved.every(Boolean) }));
  return { book, known: false };
}

export async function openBook(id: string): Promise<OpenBook | null> {
  const meta = bookOf(id);
  if (!meta) return null;
  const { book: last } = opened.get();
  let book: OpenBook;
  if (last?.meta.id === id && last.meta.furniture === meta.furniture) {
    book = { ...last, meta };
  } else {
    const content = await read<BookContent>('contents', id).catch(() => undefined);
    if (!content) return null;
    book = { meta, content, model: modelOf(content, meta) };
  }
  opened.set({ book });
  return book;
}

/** A language that can be recognised, with its direction. */
const spoken = (language: ScanLanguage) => ({ language, direction: language === 'ar' ? ('rtl' as const) : ('ltr' as const) });

/** Letters of the scan's language can write another one: a Spanish book is read as a French one. */
function languageOf(content: BookContent, scan: BookScan): { language: TextLanguage; direction: Direction } {
  const known = spoken(scan.language);
  const sample = sampleOf(content);
  if (sample.length < 1500) return known;
  const found = detectLanguage(sample);
  return found.direction === known.direction ? found : known;
}

/** Gives a book the text of the pages recognised so far, or that of its file. Its places move to the same words. */
export async function replaceContent(id: string, text: BookContent, report: ImportReport, scan?: BookScan): Promise<void> {
  const { book: last } = opened.get();
  const isOpen = last?.meta.id === id;
  const kept = isOpen ? last.content : await read<BookContent>('contents', id).catch(() => undefined);
  const meta = bookOf(id);
  if (!meta) return;
  const before = isOpen ? last.model : kept ? modelOf(kept, meta) : null;
  const content = withParts(text, scan?.ready ?? meta.pages);
  // A few pages added to a book that had a text of its own do not change its language.
  const { language, direction } = !scan ? detectLanguage(sampleOf(content)) : scan.total > meta.pages / 2 ? languageOf(content, scan) : meta;
  const model = modelOf(content, { language, direction, furniture: meta.furniture });
  const moved = (position: Position) => positionOf(model, before ? relocate(before, wordAt(before, position), model) : 0);
  const next: BookMeta = {
    ...meta,
    language,
    direction,
    report,
    scan,
    words: model.words.length,
    wave: waveOf(model),
    position: moved(meta.position),
    bookmarks: meta.bookmarks.map((mark) => ({ ...mark, position: moved(mark.position) })),
  };
  library.set(({ books }) => ({ books: books.map((entry) => (entry.id === id ? next : entry)) }));
  if (isOpen) opened.set({ book: { meta: next, content, model } });
  await Promise.all([write('contents', id, content), write('books', id, next)]);
}

export const originalFile = (id: string) => read<Uint8Array>('files', id);

export function updateBook(id: string, patch: Partial<BookMeta>): void {
  const book = bookOf(id);
  if (!book) return;
  const next = { ...book, ...patch };
  library.set(({ books }) => ({ books: books.map((entry) => (entry.id === id ? next : entry)) }));
  void write('books', id, next);
}

export async function removeBook(id: string): Promise<void> {
  if (opened.get().book?.meta.id === id) opened.set({ book: null });
  library.set(({ books }) => ({ books: books.filter((book) => book.id !== id) }));
  await Promise.all((['books', 'contents', 'files', 'covers'] as const).map((store) => remove(store, id)));
  await removeUnder('contents', `${id}/`);
}

export function saveSession(session: Session): void {
  library.set(({ sessions }) => ({
    sessions: [...sessions.filter((entry) => entry.id !== session.id), session],
  }));
  void write('sessions', session.id, session);
}

export async function eraseEverything(): Promise<void> {
  opened.set({ book: null });
  await clearAll();
  library.set({ books: [], sessions: [] });
}

/** Books, places and statistics in one file. Original PDF files are not included. */
export async function makeBackup(): Promise<string> {
  const { books, sessions } = library.get();
  const contents = await Promise.all(
    books.map(async (book) => [book.id, await read<BookContent>('contents', book.id)] as const),
  );
  return JSON.stringify({ application: 'lectiobetadrive', version: 1, books, sessions, contents: Object.fromEntries(contents) });
}

/** Adds the books and sessions of a backup that are not here yet. Returns the number of books. */
export async function restoreBackup(text: string): Promise<number> {
  const data = JSON.parse(text) as Partial<{
    application: string;
    books: BookMeta[];
    sessions: Session[];
    contents: Record<string, BookContent>;
  }>;
  if (data.application !== 'lectiobetadrive' || !Array.isArray(data.books) || !data.contents) throw new Error('Not a backup');
  const present = new Set(library.get().books.map((book) => book.fingerprint));
  let count = 0;
  for (const book of data.books) {
    const content = data.contents[book.id];
    if (present.has(book.fingerprint) || !content || !Array.isArray(content.blocks) || content.blocks.length === 0) continue;
    // Without its file, a scan stops at the pages already recognised.
    const cut = unfinished(book) ? { pages: book.scan!.ready, scan: undefined } : {};
    const here: BookMeta = { ...book, ...cut, hasFile: false, hasCover: false };
    await write('contents', book.id, content);
    await write('books', book.id, here);
    count += 1;
  }
  for (const session of data.sessions ?? []) {
    if (typeof session?.id === 'string') await write('sessions', session.id, session);
  }
  await loadLibrary();
  return count;
}
