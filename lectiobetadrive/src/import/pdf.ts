import './olderBrowsers';

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { isCoded, sampleOf } from '@/core/language';
import type { Size } from '@/core/view';

import { layoutPdf, type Fragment, type OutlineEntry, type PdfPage } from './pdfLayout';
import workerUrl from './pdfWorker?worker&url';
import { ImportError, nextFrame, type ImportContext, type ParsedBook, type Unread } from './types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const assets = new URL('pdfjs/', document.baseURI).href;

type PdfDocument = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
type Page = Awaited<ReturnType<PdfDocument['getPage']>>;

/** Opens a PDF. The caller must destroy the returned task. */
function open(bytes: Uint8Array, password?: ImportContext['password']) {
  const task = pdfjs.getDocument({
    // PDF.js takes ownership of the buffer: give it a copy.
    data: bytes.slice(),
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
    verbosity: 0,
  });
  task.onPassword = (update: (value: string | Error) => void, reason: number) => {
    if (!password) return update(new Error('password'));
    void password(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then((value) =>
      update(value ?? new Error('cancelled')),
    );
  };
  return task;
}

export async function parsePdf(bytes: Uint8Array, title: string, context: ImportContext): Promise<ParsedBook> {
  const task = open(bytes, context.password);
  try {
    const document = await task.promise.catch((error: unknown) => {
      const name = error instanceof Error ? error.name : '';
      if (name === 'PasswordException') throw new ImportError('password', error);
      if (error instanceof Error && error.message === 'cancelled') throw new ImportError('cancelled');
      throw new ImportError('invalid', error);
    });
    const pages = await readPages(document, context);
    const { report, ...content } = layoutPdf(pages, await readOutline(document));
    const garbled = report.unreadable > 0.4 || isCoded(sampleOf(content));
    const unread: Unread | undefined = garbled ? 'garbled' : (await isScan(document, pages)) ? 'scanned' : undefined;
    if (!unread && content.blocks.every((block) => block.kind === 'furniture')) throw new ImportError('empty');

    const info = (await document.getMetadata().catch(() => null))?.info as Record<string, unknown> | undefined;
    const field = (name: string) => (typeof info?.[name] === 'string' ? (info[name] as string).trim() : '');
    return {
      ...content,
      title: usableTitle(field('Title')) || title,
      author: /^(anonymous|unknown|user|admin.*|microsoft.*)$/i.test(field('Author')) ? undefined : field('Author') || undefined,
      format: 'pdf',
      pages: document.numPages,
      realPages: true,
      cover: await renderPage(document, 1, 420).catch(() => undefined),
      report,
      unread,
    };
  } finally {
    void task.destroy();
  }
}

/** A page with fewer letters has no text of its own: "Scanned with…", or its number, on a photo. */
const FEW_LETTERS = 40;

export const hasText = (page: PdfPage) =>
  page.fragments.reduce((sum, { text }) => sum + (text.match(/\p{L}/gu)?.length ?? 0), 0) >= FEW_LETTERS;

/** True when most pages are pictures without text. */
async function isScan(document: PdfDocument, pages: PdfPage[]): Promise<boolean> {
  const bare = pages.filter((page) => !hasText(page));
  if (bare.length <= pages.length / 2) return false;
  for (const share of [0.5, 0.2, 0.8]) {
    const { number } = bare[Math.floor(bare.length * share)]!;
    const drawn = await document.getPage(number).then(drawingOf).catch(() => null);
    if (drawn && (drawn.pictures > 0.3 || (drawn.strokes && bare.length === pages.length))) return true;
  }
  return false;
}

/** What a page draws: the share of it covered by pictures, the finest of them, and lines or shapes. */
async function drawingOf(page: Page): Promise<{ pictures: number; pixels: number; strokes: boolean }> {
  const { OPS, Util } = pdfjs;
  const { fnArray, argsArray } = await page.getOperatorList();
  const saved: number[][] = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  let area = 0;
  let pixels = 0;
  let strokes = false;
  fnArray.forEach((operation, i) => {
    const values = (argsArray[i] ?? []) as unknown[];
    if (operation === OPS.save || operation === OPS.paintFormXObjectBegin) saved.push(matrix);
    if (operation === OPS.restore || operation === OPS.paintFormXObjectEnd) matrix = saved.pop() ?? matrix;
    if (operation === OPS.transform) matrix = Util.transform(matrix, values as number[]) as number[];
    if (operation === OPS.paintFormXObjectBegin && values[0]) matrix = Util.transform(matrix, values[0] as number[]) as number[];
    if (operation === OPS.constructPath) strokes = true;
    if (operation !== OPS.paintImageXObject && operation !== OPS.paintImageMaskXObject && operation !== OPS.paintInlineImageXObject) return;
    const size = typeof values[1] === 'number' ? values[1] : ((values[0] as { width?: number } | null)?.width ?? 0);
    const width = Math.hypot(matrix[0]!, matrix[1]!);
    area += width * Math.hypot(matrix[2]!, matrix[3]!);
    pixels = Math.max(pixels, size / (width || Infinity));
  });
  const { width, height } = page.getViewport({ scale: 1 });
  return { pictures: area / (width * height), pixels, strokes };
}

/** File names and the default titles of writing programs are not titles. */
function usableTitle(title: string): string {
  if (title.length < 3 || /\.(docx?|pdf|indd|tex|qxd|odt|rtf)$/i.test(title)) return '';
  return /^(untitled|sans titre|document\d*|microsoft word.*|\(anonymous\))$/i.test(title) ? '' : title;
}

async function readPages(document: PdfDocument, context: ImportContext): Promise<PdfPage[]> {
  const pages: PdfPage[] = Array.from({ length: document.numPages });
  let next = 1;
  let done = 0;
  const work = async () => {
    while (next <= document.numPages) {
      const number = next;
      next += 1;
      if (context.signal.aborted) throw new ImportError('cancelled');
      pages[number - 1] = await readPage(document, number);
      done += 1;
      context.progress(done / document.numPages);
      if (done % 12 === 0) await nextFrame();
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  return pages;
}

async function readPage(document: PdfDocument, number: number): Promise<PdfPage> {
  try {
    const page = await document.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const fragments: Fragment[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [a, b, c, d, e, f] = pdfjs.Util.transform(viewport.transform, item.transform) as number[];
      fragments.push({
        text: item.str,
        x: e!,
        y: f!,
        width: item.width,
        size: Math.hypot(c!, d!) || item.height,
        font: item.fontName,
        mono: content.styles[item.fontName]?.fontFamily === 'monospace',
        rotated: Math.abs(Math.atan2(b!, a!)) > 0.09,
      });
    }
    page.cleanup();
    return { number, width: viewport.width, height: viewport.height, fragments };
  } catch {
    // One damaged page must not lose the whole book; it is counted as empty.
    return { number, width: 595, height: 842, fragments: [] };
  }
}

async function readOutline(document: PdfDocument): Promise<OutlineEntry[]> {
  type Node = { title: string; dest: string | unknown[] | null; items: Node[] };
  const entries: OutlineEntry[] = [];
  const visit = async (nodes: Node[], level: number) => {
    for (const node of nodes) {
      if (entries.length >= 1500) return;
      try {
        const target = typeof node.dest === 'string' ? await document.getDestination(node.dest) : node.dest;
        const reference = target?.[0];
        const index =
          typeof reference === 'number'
            ? reference
            : reference
              ? await document.getPageIndex(reference as Parameters<PdfDocument['getPageIndex']>[0])
              : -1;
        const title = node.title.replace(/\s+/g, ' ').trim();
        if (index >= 0 && title) entries.push({ title, level: Math.min(level, 3), page: index + 1 });
      } catch {
        // A broken bookmark is skipped.
      }
      if (node.items.length > 0) await visit(node.items, level + 1);
    }
  };
  await visit(((await document.getOutline().catch(() => null)) ?? []) as Node[], 1);
  return entries.sort((a, b) => a.page - b.page);
}

async function renderPage(document: PdfDocument, number: number, width: number): Promise<Blob | undefined> {
  const canvas = globalThis.document.createElement('canvas');
  await draw(document, number, width, canvas);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? undefined), 'image/webp', 0.82));
}

async function draw(document: PdfDocument, number: number, width: number, canvas: HTMLCanvasElement) {
  const page = await document.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(Math.min(viewport.height, width * 4));
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
}

/** Largest picture of a page, in pixels: more would exhaust the memory of a phone. */
const LARGEST_PICTURE = 9_000_000;
/** Longer side of a page in units, and the longest it may have in pixels. */
function sidesOf(page: Page): { side: number; longest: number } {
  const { width, height } = page.getViewport({ scale: 1 });
  const side = Math.max(width, height);
  return { side, longest: side * Math.sqrt(LARGEST_PICTURE / (width * height)) };
}

/** A page as a picture, with `size` pixels on its longer side, for the recognition of its text. */
async function photograph(document: PdfDocument, number: number, size: number): Promise<PagePicture> {
  const page = await document.getPage(number);
  const { side, longest } = sidesOf(page);
  const viewport = page.getViewport({ scale: Math.min(size, longest) / side });
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  // Drawn as for a printer: the work goes on when the application is not in front.
  await page.render({ canvas, viewport, intent: 'print' }).promise;
  page.cleanup();
  // Without this kind of canvas in workers, the pixels have to be read here.
  const image =
    typeof OffscreenCanvas === 'undefined'
      ? canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      : await createImageBitmap(canvas);
  canvas.width = 0;
  return { image, unit: 1 / viewport.scale };
}

export interface PagePicture {
  image: ImageBitmap | ImageData;
  /** Size of a pixel, in units of the page. */
  unit: number;
}

/** Part of a page to draw: pixels for one of its units, and where the canvas starts, in units. */
export interface Part {
  scale: number;
  left: number;
  top: number;
}

/** Draws on the canvas as much of a page as it can hold. It stops when nobody needs it any more. */
async function paint(document: PdfDocument, number: number, canvas: HTMLCanvasElement, { scale, left, top }: Part, signal: AbortSignal) {
  const page = await document.getPage(number);
  if (signal.aborted) throw new Error('No longer needed');
  const viewport = page.getViewport({ scale, offsetX: -left * scale, offsetY: -top * scale });
  const task = page.render({ canvas, viewport });
  const stop = () => task.cancel();
  signal.addEventListener('abort', stop);
  await task.promise.finally(() => signal.removeEventListener('abort', stop));
}

/** The original pages, turned by hand by the reader, or read as pictures. */
export interface PageViewer {
  pages: number;
  /** Width and height of a page, in its own units. */
  sizeOf: (page: number) => Promise<Size>;
  paint: (page: number, canvas: HTMLCanvasElement, part: Part, signal: AbortSignal) => Promise<void>;
  /** Frees what is kept to draw a page again. */
  forget: (page: number) => void;
  photograph: (page: number, size: number) => Promise<PagePicture>;
  /** The largest size at which a page still shows something new, in pixels on its longer side. */
  finest: (page: number) => Promise<number>;
  /** The text and the outline that the file holds. */
  text: (signal: AbortSignal) => Promise<{ pages: PdfPage[]; outline: OutlineEntry[] }>;
  close: () => void;
}

export async function openViewer(bytes: Uint8Array, password?: ImportContext['password']): Promise<PageViewer> {
  const task = open(bytes, password);
  const document = await task.promise;
  return {
    pages: document.numPages,
    async sizeOf(number) {
      const { width, height } = (await document.getPage(number)).getViewport({ scale: 1 });
      return { width, height };
    },
    paint: (page, canvas, part, signal) => paint(document, page, canvas, part, signal),
    forget: (number) => void document.getPage(number).then((page) => page.cleanup(), () => undefined),
    photograph: (page, size) => photograph(document, page, size),
    async finest(number) {
      const page = await document.getPage(number);
      const { side, longest } = sidesOf(page);
      const { pixels } = await drawingOf(page);
      page.cleanup();
      return Math.min(pixels * side || Infinity, longest);
    },
    text: async (signal) => ({
      pages: await readPages(document, { signal, progress: () => undefined, password: () => Promise.resolve(null) }),
      outline: await readOutline(document),
    }),
    close: () => void task.destroy(),
  };
}
