import { detectLanguage } from '@/core/language';
import type { Session } from '@/core/stats';
import { buildModel, positionOf, type TextModel } from '@/core/tokenize';
import type { BookContent, Direction, Position, TextLanguage } from '@/core/types';
import { densityProfile } from '@/core/wave';
import type { BookFormat, ImportReport, ParsedBook } from '@/import/types';
import { askToKeep, clearAll, isLasting, read, readAll, remove, write } from '@/storage/database';

import { createStore, useStore } from './store';

export interface Bookmark {
  position: Position;
  page: number;
  /** First words, to recognise the place. */
  text: string;
  at: number;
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
}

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

/** Text from several places: the first pages of a book are often in another language. */
function sampleOf({ blocks }: BookContent): string {
  const texts = blocks.filter((block) => block.kind === 'text' || block.kind === 'item' || block.kind === 'quote');
  const all = texts.length > 0 ? texts : blocks;
  return [0.15, 0.4, 0.7]
    .map((share) => {
      let text = '';
      for (let i = Math.floor(all.length * share); i < all.length && text.length < 1500; i += 1) text += ` ${all[i]!.text}`;
      return text;
    })
    .join(' ');
}

export interface OpenBook {
  meta: BookMeta;
  content: BookContent;
  model: TextModel;
}

let open: OpenBook | null = null;

const modelOf = (content: BookContent, meta: Pick<BookMeta, 'language' | 'direction' | 'furniture'>) =>
  buildModel(content.blocks, meta.language, meta.direction, { furniture: meta.furniture });

/** Puts a book on the shelf. Returns the one already there when the file is known. */
export async function addBook(
  parsed: ParsedBook,
  bytes: Uint8Array | null,
  fingerprint: string,
): Promise<{ book: BookMeta; known: boolean }> {
  const known = library.get().books.find((book) => book.fingerprint === fingerprint);
  if (known) return { book: known, known: true };

  const content = withParts({ blocks: parsed.blocks, toc: parsed.toc }, parsed.pages);
  const { language, direction } = detectLanguage(sampleOf(content));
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
    wave: densityProfile(model, 72).map((value) => Math.round(value * 100) / 100),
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
  };
  const saved = await Promise.all([
    write('contents', id, content),
    write('books', id, book),
    parsed.cover ? write('covers', id, parsed.cover) : true,
    keepFile ? write('files', id, bytes) : true,
  ]);
  if (parsed.format !== 'demo') void askToKeep();
  open = { meta: book, content, model };
  library.set(({ books, lasting }) => ({ books: [book, ...books], lasting: lasting && saved.every(Boolean) }));
  return { book, known: false };
}

export async function openBook(id: string): Promise<OpenBook | null> {
  const meta = library.get().books.find((book) => book.id === id);
  if (!meta) return null;
  if (open?.meta.id === id && open.meta.furniture === meta.furniture) return (open = { ...open, meta });
  const content = await read<BookContent>('contents', id).catch(() => undefined);
  if (!content) return null;
  open = { meta, content, model: modelOf(content, meta) };
  return open;
}

export const originalFile = (id: string) => read<Uint8Array>('files', id);

export function updateBook(id: string, patch: Partial<BookMeta>): void {
  const book = library.get().books.find((entry) => entry.id === id);
  if (!book) return;
  const next = { ...book, ...patch };
  library.set(({ books }) => ({ books: books.map((entry) => (entry.id === id ? next : entry)) }));
  void write('books', id, next);
}

export async function removeBook(id: string): Promise<void> {
  if (open?.meta.id === id) open = null;
  library.set(({ books }) => ({ books: books.filter((book) => book.id !== id) }));
  await Promise.all((['books', 'contents', 'files', 'covers'] as const).map((store) => remove(store, id)));
}

export function saveSession(session: Session): void {
  library.set(({ sessions }) => ({
    sessions: [...sessions.filter((entry) => entry.id !== session.id), session],
  }));
  void write('sessions', session.id, session);
}

export async function eraseEverything(): Promise<void> {
  open = null;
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
    if (present.has(book.fingerprint) || !content || !Array.isArray(content.blocks)) continue;
    const here = { ...book, hasFile: false, hasCover: false };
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
