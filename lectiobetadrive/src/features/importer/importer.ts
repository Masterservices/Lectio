import { addBook, fingerprintOf, library, originalFile, replaceContent, updateBook, type BookMeta, type BookScan } from '@/app/library';
import { go } from '@/app/navigation';
import { keepPassword, startScan } from '@/app/scans';
import { createStore, useStore } from '@/app/store';
import { loadContent, parseContent } from '@/content';
import { detectLanguage } from '@/core/language';
import type { ScanChoice, ScanOrder, ScanQuestion } from '@/features/scan/ScanSheet';
import { parseFile, parsePasted } from '@/import';
import { emptyReport, ImportError, type ImportErrorCode, type ParsedBook } from '@/import/types';
import { i18n } from '@/i18n';
import type { ScanLanguage } from '@/scan/files';
import { toast } from '@/ui/toast';

export type ImportState =
  | { step: 'idle' | 'paste' }
  | { step: 'working'; name: string; progress: number }
  | { step: 'password'; name: string; wrong: boolean; answer: (password: string | null) => void }
  | { step: 'scan'; question: ScanQuestion }
  | { step: 'error'; name: string; code: ImportErrorCode };

const store = createStore<{ state: ImportState }>({ state: { step: 'idle' } });
export const useImport = () => useStore(store, ({ state }) => state);
const show = (state: ImportState) => store.set({ state });

let running: AbortController | null = null;

export const isImporting = () => running !== null;
export const openPaste = () => show({ step: 'paste' });
export const closeImport = () => {
  running?.abort();
  running = null;
  show({ step: 'idle' });
};

export const FILE_INPUT = 'lectio-file';
export const chooseFile = () => document.getElementById(FILE_INPUT)?.click();

/** Opens the reader, and says when the text may have holes. */
function arrived(book: BookMeta, known: boolean) {
  const { t } = i18n();
  go('read', book.id);
  const { emptyPages, unreadable } = book.report;
  const offer = canScan(book) ? { label: t('scanStart'), run: () => void scanBook(book) } : undefined;
  if (known) toast(t('alreadyHere'));
  else if (book.scan) return;
  else if (unreadable > 0.005) toast(t('reportUnreadable', { share: i18n().percent(Math.max(unreadable, 0.01)) }), offer);
  else if (emptyPages > 0) toast(t('reportEmpty', { n: emptyPages }), offer);
}

/* Pages that are pictures --------------------------------------------------- */

/** The file has pages to look at, and nobody has asked yet. */
export const canScan = ({ format, hasFile, scan }: BookMeta) => format === 'pdf' && hasFile && !scan;

const askAboutScan = (question: Omit<ScanQuestion, 'answer'>) =>
  new Promise<ScanChoice>((answer) => show({ step: 'scan', question: { ...question, answer } }));

/** Most books are in the language of the interface, unless their title says otherwise. */
function likelyLanguage(title: string): ScanLanguage {
  const { language } = detectLanguage(title);
  return language === 'other' ? i18n().locale : language;
}

const scanOf = ({ language, chosen, all }: ScanOrder, pages: number): BookScan => ({
  language,
  trust: chosen ? 1 : 0,
  all,
  total: pages,
  done: 0,
  ready: 0,
});

/** Offers to recognise the pages of a book that have no text of their own, or all of them when it reads badly. */
export async function scanBook(book: BookMeta): Promise<void> {
  const { title, language, pages } = book;
  const empty = book.report.emptyPages;
  const guess = language === 'other' ? i18n().locale : language;
  const choice = await askAboutScan({ title, why: empty > 0 ? 'some' : 'poor', pages: empty, guess, readable: false });
  show({ step: 'idle' });
  if (!choice || choice === 'without') return;
  // The rest of the book is there to be read: these pages join it in the end.
  updateBook(book.id, { scan: { ...scanOf(choice, choice.all ? pages : empty), ready: pages } });
  startScan(book.id);
  toast(i18n().t('scanLater'));
}

/** Gives a book the text of its file again, after a recognition that is no better. */
export async function restoreText({ id, title }: BookMeta): Promise<void> {
  const bytes = await originalFile(id);
  if (!bytes || running) return;
  const control = new AbortController();
  running = control;
  await attempt(title, control.signal, async () => {
    const { parsed } = await readFile(`${title}.pdf`, title, bytes, control.signal);
    if (!control.signal.aborted) await replaceContent(id, parsed, parsed.report);
    show({ step: 'idle' });
  });
  if (running === control) running = null;
}

/* Files -------------------------------------------------------------------- */

/** A book that has less text than this, in letters, is of no use without its pictures. */
const LITTLE_TEXT = 400;

/** Reads a file, and asks for its password when it has one. */
async function readFile(file: string, name: string, bytes: Uint8Array, signal: AbortSignal) {
  let password: string | null = null;
  const parsed = await parseFile(file, bytes, {
    signal,
    progress: (progress) => !signal.aborted && show({ step: 'working', name, progress }),
    password: (wrong) =>
      new Promise((resolve) => {
        const answer = (given: string | null) => {
          show(given === null ? { step: 'idle' } : { step: 'working', name, progress: 0 });
          password = given;
          resolve(given);
        };
        show({ step: 'password', name, wrong, answer });
      }),
  });
  return { parsed, password: password as string | null };
}

/** Does something with a file. When it fails, the result is null and the reason is on screen. */
async function attempt<T>(name: string, signal: AbortSignal, task: () => Promise<T | null>): Promise<T | null> {
  show({ step: 'working', name, progress: 0 });
  try {
    return await task();
  } catch (error) {
    if (signal.aborted) return null;
    const code = error instanceof ImportError ? error.code : 'invalid';
    if (!(error instanceof ImportError)) console.error(error);
    show(code === 'cancelled' ? { step: 'idle' } : { step: 'error', name, code });
    return null;
  }
}

/** Reads one file. Returns null when it failed or was cancelled. */
const importOne = (file: File, signal: AbortSignal) =>
  attempt(file.name, signal, async (): Promise<{ book: BookMeta; known: boolean } | null> => {
    const { name } = file;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fingerprint = fingerprintOf(bytes);
    const known = library.get().books.find((book) => book.fingerprint === fingerprint);
    if (known) return { book: known, known: true };
    const { parsed, password } = await readFile(name, name, bytes, signal);
    if (signal.aborted) return null;
    const keep = async (scan?: BookScan) => {
      const added = await addBook(parsed, bytes, fingerprint, scan);
      if (password) keepPassword(added.book.id, password);
      if (scan) startScan(added.book.id);
      return added;
    };
    const { unread, title, pages, blocks } = parsed;
    if (!unread) return keep();
    const letters = blocks.reduce((sum, { kind, text }) => sum + (kind === 'furniture' ? 0 : text.length), 0);
    const choice = await askAboutScan({ title, why: unread, pages, guess: likelyLanguage(title), readable: letters > LITTLE_TEXT });
    if (signal.aborted || choice === null) {
      show({ step: 'idle' });
      return null;
    }
    show({ step: 'working', name, progress: 1 });
    return keep(choice === 'without' ? undefined : scanOf(choice, pages));
  });

export async function importFiles(files: ArrayLike<File>): Promise<void> {
  const list = Array.from(files);
  if (list.length === 0 || running) return;
  const control = new AbortController();
  running = control;
  let last: { book: BookMeta; known: boolean } | null = null;
  let count = 0;
  for (const file of list) {
    const added = await importOne(file, control.signal);
    if (!added) break;
    last = added;
    count += 1;
  }
  if (running === control) running = null;
  if (!last || count < list.length) return;
  show({ step: 'idle' });
  if (list.length === 1) arrived(last.book, last.known);
  else go('library');
}

export async function importText(text: string): Promise<void> {
  try {
    const parsed = parsePasted(text, i18n().t('pastedTitle'));
    const { book, known } = await addBook(parsed, null, `text-${fingerprintOf(new TextEncoder().encode(text))}`);
    show({ step: 'idle' });
    arrived(book, known);
  } catch (error) {
    show({ step: 'error', name: i18n().t('pastedTitle'), code: error instanceof ImportError ? error.code : 'invalid' });
  }
}

/** The short text that comes with Lectio, in the language of the interface. */
export async function openDemo(): Promise<void> {
  const { locale } = i18n();
  const { demo } = await loadContent(locale);
  const content = parseContent(demo.text);
  const parsed: ParsedBook = {
    ...content,
    title: demo.title,
    author: 'Lectio',
    format: 'demo',
    pages: content.blocks[content.blocks.length - 1]!.page,
    realPages: false,
    report: emptyReport(),
  };
  const { book } = await addBook(parsed, null, `demo-${locale}`);
  go('read', book.id);
}
