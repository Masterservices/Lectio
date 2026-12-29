import { addBook, fingerprintOf, library, type BookMeta } from '@/app/library';
import { go } from '@/app/navigation';
import { createStore, useStore } from '@/app/store';
import { loadContent, parseContent } from '@/content';
import { parseFile, parsePasted } from '@/import';
import { emptyReport, ImportError, type ImportErrorCode, type ParsedBook } from '@/import/types';
import { i18n } from '@/i18n';
import { toast } from '@/ui/toast';

export type ImportState =
  | { step: 'idle' | 'paste' }
  | { step: 'working'; name: string; progress: number }
  | { step: 'password'; name: string; wrong: boolean; answer: (password: string | null) => void }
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
  if (known) toast(t('alreadyHere'));
  else if (unreadable > 0.005) toast(t('reportUnreadable', { share: i18n().percent(Math.max(unreadable, 0.01)) }));
  else if (emptyPages > 0) toast(t('reportEmpty', { n: emptyPages }));
}

/** Reads one file. Returns null when it failed or was cancelled; the reason is on screen. */
async function importOne(file: File, signal: AbortSignal): Promise<{ book: BookMeta; known: boolean } | null> {
  const { name } = file;
  show({ step: 'working', name, progress: 0 });
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fingerprint = fingerprintOf(bytes);
    const known = library.get().books.find((book) => book.fingerprint === fingerprint);
    if (known) return { book: known, known: true };
    const parsed = await parseFile(name, bytes, {
      signal,
      progress: (progress) => !signal.aborted && show({ step: 'working', name, progress }),
      password: (wrong) =>
        new Promise((resolve) => {
          const answer = (password: string | null) => {
            show(password === null ? { step: 'idle' } : { step: 'working', name, progress: 0 });
            resolve(password);
          };
          show({ step: 'password', name, wrong, answer });
        }),
    });
    if (signal.aborted) return null;
    return await addBook(parsed, bytes, fingerprint);
  } catch (error) {
    if (signal.aborted) return null;
    const code = error instanceof ImportError ? error.code : 'invalid';
    if (!(error instanceof ImportError)) console.error(error);
    show(code === 'cancelled' ? { step: 'idle' } : { step: 'error', name, code });
    return null;
  }
}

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
