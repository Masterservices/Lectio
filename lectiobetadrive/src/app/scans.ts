import { detectLanguage } from '@/core/language';
import type { BookContent } from '@/core/types';
import type { PageViewer } from '@/import/pdf';
import type { PdfPage } from '@/import/pdfLayout';
import { emptyReport } from '@/import/types';
import type { ScanLanguage } from '@/scan/files';
import type { ScanLine, ScanPage } from '@/scan/lines';
import type { Recognizer } from '@/scan/recognizer';
import { readUnder, removeUnder, write } from '@/storage/database';

import { bookOf, library, originalFile, readyShare, replaceContent, unfinished, updateBook, type BookScan, type ScanStop } from './library';
import { createStore, useStore } from './store';

/*
 * Recognises the text of scanned books, page after page, while the reader does something else. Every
 * page is saved as soon as it is read: the work goes on where it was after the browser has closed.
 * One book at a time.
 */

interface Scans {
  /** Book whose pages are being read. */
  id: string | null;
  /** Share of the engine that has been downloaded. Null once it is at work. */
  download: number | null;
  /** Pages recognised so far, among those that need it. */
  done: number;
  total: number;
  /** Time needed for the others, in ms, once the pace is known. */
  left: number | null;
  /** A line of the last page: enough to see that the text makes sense. */
  glimpse: string;
}

const idle: Scans = { id: null, download: null, done: 0, total: 0, left: null, glimpse: '' };
export const scans = createStore<Scans>(idle);
export const useScans = <S>(select: (state: Scans) => S): S => useStore(scans, select);

interface Job {
  id: string;
  control: AbortController;
  /** Puts the pages read since the last time in the book. True when there were some. */
  refresh?: (wanted: boolean) => Promise<boolean>;
}
let job: Job | null = null;

/** What the reader does with the book on the screen: its text never changes under their eyes. */
type Doing = 'reading' | 'resting' | 'waiting';
let reader: { id: string; doing: Doing } | null = null;

/** Passwords of protected files, for this visit only. */
const passwords = new Map<string, string>();
export const keepPassword = (id: string, password: string) => void passwords.set(id, password);
export const knowsPassword = (id: string) => passwords.has(id);
export const passwordOf = (id: string) => passwords.get(id);

/** The work cannot go on by itself. */
class Stop extends Error {
  readonly reason: ScanStop;
  constructor(reason: ScanStop, cause?: unknown) {
    super(reason, { cause });
    this.reason = reason;
  }
}

/** The pages are in another language than the one Lectio had guessed. */
class OtherLanguage extends Error {
  readonly language: ScanLanguage;
  constructor(language: ScanLanguage) {
    super(language);
    this.language = language;
  }
}

const folder = (id: string) => `${id}/pages/`;

const updateScan = (id: string, patch: Partial<BookScan>) => {
  const scan = bookOf(id)?.scan;
  if (scan) updateBook(id, { scan: { ...scan, ...patch } });
};

/** Starts, or goes on. A book that was being read waits for its turn. */
export function startScan(id: string): void {
  updateScan(id, { stopped: undefined });
  void run(id, true);
}

/** Stops until the reader asks for more. The pages already read are in the book. */
export async function stopScan(id: string): Promise<void> {
  const mine = job?.id === id ? job : null;
  await mine?.refresh?.(true).catch(() => false);
  updateScan(id, mine && mine === job ? { stopped: 'reader', done: scans.get().done } : { stopped: 'reader' });
  mine?.control.abort();
}

/** Goes on in the language that the reader has chosen. In another one, the pages are read again. */
export async function changeLanguage(id: string, language: ScanLanguage): Promise<void> {
  if (job?.id === id) job.control.abort();
  if (language === bookOf(id)?.scan?.language) updateScan(id, { trust: 2 });
  else await startAgain(id, language);
  startScan(id);
}

async function startAgain(id: string, language: ScanLanguage) {
  await removeUnder('contents', folder(id));
  const book = bookOf(id);
  if (!book?.scan) return;
  const scan: BookScan = { ...book.scan, language, trust: 1, done: 0 };
  // Unless it covers the whole book, the text in the wrong language is of no use.
  if (book.words > 0 && readyShare(book) < 1) await replaceContent(id, { blocks: [], toc: [] }, emptyReport(), { ...scan, ready: 0 });
  else updateBook(id, { scan });
}

/** Goes on with the books that are not finished. `again`: tries once more what could not work before. */
export function resumeScans(again = false): void {
  if (job) return;
  const possible = library.get().books.filter((book) => {
    const why = book.scan?.stopped;
    return unfinished(book) && (!why || (again && (why === 'network' || why === 'failed')));
  });
  const next = possible.find(({ id }) => id === reader?.id) ?? possible[0];
  if (!next) return;
  if (next.scan!.stopped) updateScan(next.id, { stopped: undefined });
  void run(next.id, false);
}

/** Says what the reader does with the book on the screen. At every pause, it can receive its new pages. */
export function followReader(id: string, doing: Doing): () => void {
  const mine = { id, doing };
  reader = mine;
  if (doing !== 'reading' && job?.id === id) void job.refresh?.(false).catch(() => undefined);
  return () => {
    if (reader === mine) reader = null;
  };
}

async function run(id: string, asked: boolean): Promise<void> {
  job?.control.abort();
  const mine: Job = { id, control: new AbortController() };
  job = mine;
  const { signal } = mine.control;
  const scan = bookOf(id)?.scan;
  scans.set({ ...idle, id, download: 0, done: scan?.done ?? 0, total: scan?.total ?? 0 });
  // Another window of the application can be at work, or take over.
  let elsewhere = false;
  try {
    elsewhere = !(await alone(asked, async () => {
      try {
        await work(mine);
      } catch (error) {
        if (!(error instanceof OtherLanguage) || signal.aborted) throw error;
        await startAgain(id, error.language);
        scans.set({ download: 0, done: 0, left: null });
        await work(mine);
      }
    }));
  } catch (error) {
    if (!signal.aborted) {
      elsewhere = error instanceof DOMException && error.name === 'AbortError';
      if (!elsewhere) {
        const known = error instanceof Stop;
        if (!known || error.cause) console.error(known ? error.cause : error);
        updateScan(id, { stopped: known ? error.reason : 'failed', done: scans.get().done });
      }
    }
  } finally {
    mine.control.abort();
    if (job === mine) {
      job = null;
      scans.set(idle);
      if (!elsewhere) resumeScans();
    }
  }
}

/** One window at a time does the work: the last one that was asked to. False when it is another one. */
async function alone(asked: boolean, task: () => Promise<void>): Promise<boolean> {
  if (!('locks' in navigator)) return task().then(() => true);
  return navigator.locks.request('lectio-scan', asked ? { steal: true } : { ifAvailable: true }, async (lock) => {
    if (lock) await task();
    return lock !== null;
  });
}

/** Words needed before a book can be opened, or pages when they are nearly empty. */
const FIRST_WORDS = 260;
const FIRST_PAGES = 12;
/** Letters needed to judge whether the language is the right one: just under what opens the book. */
const ENOUGH_LETTERS = 1000;
/** In the right language, the engine is sure of its letters at 85 or more; with the letters of another one, at 45 or less. */
const LOST = 62;
/** A gap between two pages longer than this, in ms, comes from a device that was asleep. */
const ASLEEP = 90_000;

async function openFile(id: string): Promise<PageViewer> {
  const [bytes, { openViewer }] = await Promise.all([originalFile(id), import('@/import/pdf')]);
  if (!bytes) throw new Stop('failed');
  try {
    return await openViewer(bytes, (wrong) => Promise.resolve(wrong ? null : (passwords.get(id) ?? null)));
  } catch (error) {
    const locked = error instanceof Error && (error.message === 'cancelled' || error.name === 'PasswordException');
    throw locked ? new Stop('password') : new Stop('failed', error);
  }
}

async function openEngine(language: ScanLanguage, signal: AbortSignal): Promise<Recognizer> {
  const [{ engineFiles }, { startRecognizer }] = await Promise.all([import('@/scan/files'), import('@/scan/recognizer')]);
  const files = await engineFiles(language, (download) => !signal.aborted && scans.set({ download }), signal).catch((error: unknown) => {
    throw new Stop('network', error);
  });
  return startRecognizer(files).catch((error: unknown) => {
    throw new Stop('browser', error);
  });
}

/** Reads the pages that are still to be read. */
async function work(mine: Job): Promise<void> {
  const { id } = mine;
  const { signal } = mine.control;
  const over = () => signal.aborted || !bookOf(id)?.scan;
  const book = bookOf(id);
  if (!book?.scan || over()) return;
  const { all, language, trust } = book.scan;
  // The text is given as it comes, unless the book already has one: then it changes once, at the end.
  const growing = readyShare(book) < 1;

  const opening = openFile(id);
  const starting = openEngine(language, signal);
  const close = () => {
    opening.then((viewer) => viewer.close(), () => undefined);
    starting.then((engine) => engine.close(), () => undefined);
  };
  signal.addEventListener('abort', close);
  try {
    const [viewer, engine, saved, { hasText }, { bodySize, layoutPdf }, { toPdfPages }, { nothing, together }] = await Promise.all([
      opening,
      starting,
      readUnder<ScanPage>('contents', folder(id)),
      import('@/import/pdf'),
      import('@/import/pdfLayout'),
      import('@/scan/layout'),
      import('@/scan/lines'),
    ]);
    const { pages: own, outline } = await viewer.text(signal);
    if (over()) return;
    /** Pages that keep the text they have, then pages read as pictures, by number. */
    const kept = new Map((all ? [] : own.filter(growing ? hasText : hasAny)).map((page) => [page.number, page]));
    const read = new Map(saved.map((page) => [page.number, page]));
    const todo = own.map(({ number }) => number).filter((number) => !kept.has(number) && !read.has(number));
    const total = own.length - kept.size;
    const body = kept.size > 0 ? bodySize([...kept.values()]) : undefined;
    scans.set({ download: null, done: read.size, total });

    /** Last page before the first gap. */
    const frontier = () => {
      let last = 0;
      while (last < own.length && (kept.has(last + 1) || read.has(last + 1))) last += 1;
      return last;
    };

    let given = '';
    const publish = async (last: number) => {
      if (given === `${last}/${read.size}` || over()) return;
      given = `${last}/${read.size}`;
      const pictures = [...read.values()].filter(({ number }) => number <= last);
      const seen = new Map(toPdfPages(pictures, body).map((page) => [page.number, page]));
      const pages = own.slice(0, last).map((page) => kept.get(page.number) ?? seen.get(page.number) ?? { ...page, fragments: [] });
      const { report, ...content } = layoutPdf(pages, outline.filter(({ page }) => page <= last));
      const text = last < own.length ? endAtSentence(content) : content;
      await replaceContent(id, text, report, { ...bookOf(id)!.scan!, total, done: read.size, ready: last });
    };

    const wordsUntil = (last: number) => {
      let count = 0;
      for (const { number, lines } of read.values()) {
        if (number <= last) for (const { cells } of lines) for (const { text } of cells) count += text.split(' ').length;
      }
      return count;
    };
    // One change of text at a time.
    let changing: Promise<unknown> = Promise.resolve();
    mine.refresh = (wanted) => {
      const change = changing.then(async () => {
        const now = bookOf(id);
        if (!growing || !now?.scan || signal.aborted) return false;
        const last = frontier();
        const doing = reader?.id === id ? reader.doing : null;
        if (last <= now.scan.ready || doing === 'reading') return false;
        const first = now.words === 0;
        const enough = first ? last >= FIRST_PAGES || wordsUntil(last) >= FIRST_WORDS : last >= now.scan.ready * 2;
        const hurry = !first && (wanted || doing === 'waiting');
        if (!enough && !hurry && last < own.length) return false;
        await publish(last);
        return true;
      });
      changing = change.catch(() => undefined);
      return change;
    };

    let checked = trust === 2 || read.size > 5;
    /** Stops early when the pages are not in the language they are read in. */
    const check = () => {
      if (checked) return;
      const pages = [...read.values()];
      const { letters, sure } = together(pages);
      if (letters < ENOUGH_LETTERS) return;
      if (sure < LOST) throw new Stop('language');
      const text = pages.flatMap(({ lines }) => lines.flatMap(({ cells }) => cells.map((cell) => cell.text))).join(' ');
      const found = detectLanguage(text).language;
      if (trust === 0 && found !== language && isLatin(found) && isLatin(language)) throw new OtherLanguage(found);
      checked = true;
    };

    const look = await eye(viewer, engine);
    let lost = 0;
    let since = performance.now();
    let pace = 0;
    const seat = async () => {
      for (let number = todo.shift(); number !== undefined && !over(); number = todo.shift()) {
        const page = await look(number);
        if (over()) return;
        lost = page ? 0 : lost + 1;
        if (lost > 3 || (lost > 0 && lost === total)) throw new Stop('failed');
        // A page that cannot be read is left empty for now, and tried again another time.
        read.set(number, page ?? { ...nothing, number, width: 1, height: 1, unit: 1 });
        if (page) await write('contents', `${folder(id)}${number}`, page);
        const now = performance.now();
        const time = Math.min(now - since, ASLEEP);
        since = now;
        pace = pace === 0 ? time : pace * 0.8 + time * 0.2;
        scans.set({ done: read.size, left: pace * (total - read.size), glimpse: (page && surest(page.lines)) || scans.get().glimpse });
        check();
        await mine.refresh!(false);
      }
    };
    await Promise.all(Array.from({ length: engine.seats }, seat));
    await changing;
    engine.close();
    // The last pages join the text at the next pause.
    while (!over() && reader?.id === id && reader.doing === 'reading') await new Promise((resolve) => setTimeout(resolve, 1000));
    if (over()) return;
    await publish(own.length);
    await removeUnder('contents', folder(id));
    if (bookOf(id)?.words === 0) throw new Stop('empty');
  } finally {
    mine.refresh = undefined;
    signal.removeEventListener('abort', close);
    close();
  }
}

/** In a book that can be read already, no page loses what it has. */
const hasAny = ({ fragments }: PdfPage) => fragments.some(({ text }) => text.trim());

const isLatin = (language: string): language is 'fr' | 'en' | 'de' => language === 'fr' || language === 'en' || language === 'de';

/** The longest of the lines that the engine is sure of. */
function surest(lines: ScanLine[]): string {
  let best = '';
  for (const { cells, sure } of lines) {
    const text = cells.map((cell) => cell.text).join(' ');
    if (sure > 80 && text.length > best.length) best = text;
  }
  return best;
}

/** Longer side of the first page, in pixels. The next ones follow the size of its letters. */
const FIRST_SIDE = 2000;

/** Draws pages at the size where their letters are the easiest to recognise, and has them read. */
async function eye(viewer: PageViewer, engine: Recognizer): Promise<(number: number) => Promise<ScanPage | null>> {
  const { betterSize } = await import('@/scan/lines');
  let size: Promise<number> | null = null;
  let changes = 0;
  const finest = (number: number) => viewer.finest(number).catch(() => Infinity);
  const look = async (number: number): Promise<ScanPage | null> => {
    size ??= finest(number).then((most) => Math.min(FIRST_SIDE, most));
    const { image, unit } = await viewer.photograph(number, await size);
    const { width, height } = image;
    const text = await engine.read(image);
    return text && { ...text, number, width, height, unit };
  };
  return async (number) => {
    try {
      const page = await look(number);
      const change = page && changes < 3 ? betterSize(page.lines) : 1;
      if (!page || change === 1) return page;
      changes += 1;
      const now = Math.max(page.width, page.height);
      const next = Math.min(now * change, await finest(number));
      if (Math.abs(next / now - 1) < 0.12) return page;
      size = Promise.resolve(next);
      // Very small letters are worth a second look.
      return next / now > 1.3 ? ((await look(number)) ?? page) : page;
    } catch {
      return null;
    }
  };
}

/** The pages recognised so far often stop in the middle of a sentence: it waits for its end. */
export function endAtSentence({ blocks, toc }: BookContent): BookContent {
  let last = blocks.length - 1;
  while (last > 0 && blocks[last]!.kind === 'furniture') last -= 1;
  const block = blocks[last];
  if (!block || last === 0 || (block.kind !== 'text' && block.kind !== 'heading')) return { blocks, toc };
  const whole = block.kind === 'text' ? (/^[\s\S]*[.!?…؟][»"”’')\]\s]*(?=\s|$)/.exec(block.text)?.[0].trimEnd() ?? '') : '';
  const end = whole ? [{ ...block, text: whole, pageBreaks: block.pageBreaks?.filter(([offset]) => offset < whole.length) }] : [];
  return { blocks: [...blocks.slice(0, last), ...end], toc: toc.filter((entry) => entry.block < last + end.length) };
}
