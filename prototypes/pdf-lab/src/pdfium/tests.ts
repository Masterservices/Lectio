import auditCases from '../audit-cases.json';
import { native, type Picture } from '../audit';
import { probe, type Memory } from '../probe';
import newCases from './cases.json';
import { pdfium, type Headless, type PixelComparison, type Sweep, type Usage } from './native';
import pages from './pages.json';
import { type ReaderId } from './Reader';

/** What a test can do with the reader shown on screen. */
export interface Stage {
  documents: Record<string, string>;
  open: (engine: ReaderId, name: string) => void;
  close: () => void;
  jump: (page: number) => void;
  /** Result of the document shown now: a number of pages, an error code, or null for no answer. */
  outcome: () => string | null;
  status: (text: string) => void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const until = (start: number) => (ms: number) => wait(Math.max(0, start + ms - probe.now()));
const readerIds: ReaderId[] = ['a', 'c', 'p'];
const headless: Headless[] = ['c', 'p'];
export const cycleCount = 20;
export const readingPages = 60;

// --- 1. Drawing ---

const cases = [...auditCases, ...newCases];
export const ways = ['lecture A', 'lecture C', 'lecture P', 'miniature C', 'miniature P', 'impression C', 'impression P'] as const;
type Way = (typeof ways)[number];

export interface Drawing {
  cases: { document: string; kind: string; column: string; seen: Partial<Record<Way, string>> }[];
  /** First page on the real screen, compared with the reference. */
  reading: { document: string; engine: ReaderId; result: PixelComparison }[];
  /** Every page drawn at 480 pixels, without a screen. `plain` is PDFium with Android 12's options. */
  thumbnails: { document: string; page: number; c: number[]; p: number[]; plain: number[] }[];
  sheets: Picture[];
}

const numbers = ({ pixels, cells, mean }: PixelComparison) => [pixels, cells, mean];

export async function testDrawing(stage: Stage): Promise<Drawing> {
  await probe.keepScreenOn(true);
  const drawing: Drawing = { cases: [], reading: [], thumbnails: [], sheets: [] };
  for (const { document, page } of pages) {
    stage.status(`Miniature : ${document}, page ${page}`);
    const path = stage.documents[document]!;
    const values: number[][] = [];
    for (const [engine, mode] of [['c', 'normal'], ['p', 'normal'], ['p', 'plain']] as const) {
      const name = `mini-${document}-${page}-${engine}-${mode}`;
      const file = await pdfium.draw(engine, path, page - 1, 480, mode, name);
      values.push(numbers(await pdfium.compare(file, `${document}-${page}`, name)));
    }
    drawing.thumbnails.push({ document, page, c: values[0]!, p: values[1]!, plain: values[2]! });
  }
  for (const document of new Set(pages.map((item) => item.document))) {
    const found = new Map<Way, string>();
    const sheet: Picture[] = [];
    for (const engine of readerIds) {
      stage.status(`Lecture : ${document}, ${engine.toUpperCase()}`);
      stage.open(engine, document);
      await wait(document === 'pdfium-plan' ? 6000 : 2500);
      const file = await pdfium.capture('ecran');
      stage.close();
      await wait(400);
      const result = await pdfium.compare(file, `${document}-1`, `lecture-${document}-${engine}`);
      drawing.reading.push({ document, engine, result });
      found.set(`lecture ${engine.toUpperCase()}` as Way, result.page);
      if (!sheet.length) sheet.push({ label: 'référence MuPDF', path: result.reference });
      const label = engine === 'p' ? 'PDFium' : engine.toUpperCase();
      sheet.push({ label, path: result.page }, { label: `écart ${label}`, path: result.map });
    }
    drawing.sheets.push({ label: document, path: await native.sheet(`pdfium-${document}`, sheet) });
    const own = cases.filter((item) => item.document === document);
    if (!own.length) continue;
    for (const engine of headless) {
      for (const [way, mode] of [['miniature', 'normal'], ['impression', 'print']] as const) {
        const name = `cas-${document}-${engine}-${mode}`;
        found.set(
          `${way} ${engine.toUpperCase()}` as Way,
          await pdfium.draw(engine, stage.documents[document]!, 0, 480, mode, name),
        );
      }
    }
    const seen = own.map<Partial<Record<Way, string>>>(() => ({}));
    for (const [way, path] of found) {
      const answers = await native.classify(path, own.map(({ box }) => box));
      answers.forEach((value, index) => (seen[index]![way] = value));
    }
    own.forEach(({ kind, column }, index) => drawing.cases.push({ document, kind, column, seen: seen[index]! }));
  }
  await probe.keepScreenOn(false);
  return drawing;
}

// --- 2. Time ---

export interface Timing {
  /** From the request to the right page on the real screen, in ms. -1: not seen after 4 s. */
  screen: { document: string; engine: ReaderId; first: number[]; jump: number[] }[];
  /** Drawing alone at 1080 pixels, without a screen. */
  drawing: { document: string; engine: Headless; open: number[]; pages: number[] }[];
}

/** The band on the left of these documents tells which page is on screen. */
async function seen(page: number) {
  const start = probe.now();
  while (probe.now() < start + 4000) {
    if ((await probe.visiblePages()).includes(page)) return Math.round(probe.now() - start);
    await wait(8);
  }
  return -1;
}

export async function testTime(stage: Stage): Promise<Timing> {
  await probe.keepScreenOn(true);
  const timing: Timing = { screen: [], drawing: [] };
  for (const [document, target] of [['court', 4], ['long', 500], ['scan', 50]] as const) {
    const rows = readerIds.map((engine) => ({ document, engine, first: [] as number[], jump: [] as number[] }));
    // The first round only warms up. The order changes at each round.
    for (let round = 0; round <= 5; round++) {
      for (let turn = 0; turn < rows.length; turn++) {
        const row = rows[(turn + round) % rows.length]!;
        stage.status(`Affichage : ${document}, ${row.engine.toUpperCase()}, tour ${round}`);
        await wait(300);
        stage.open(row.engine, document);
        const first = await seen(1);
        await wait(300);
        stage.jump(target);
        const jump = await seen(target);
        stage.close();
        await wait(300);
        if (!round) continue;
        row.first.push(first);
        row.jump.push(jump);
      }
    }
    timing.screen.push(...rows);
  }
  const lists: [string, number[]][] = [
    ['langues', [1, 2, 3, 4, 5]],
    ['long', [1, 250, 500, 750, 1000]],
    ['scan', [1, 25, 50, 75, 100]],
    ['transparence', [1]],
    ['formulaire', [1]],
    ['annotations', [1]],
    ['pdfium-plan', [1]],
  ];
  for (const [document, list] of lists) {
    const rows = headless.map((engine) => ({ document, engine, open: [] as number[], pages: [] as number[] }));
    for (let round = 0; round <= 5; round++) {
      for (let turn = 0; turn < 2; turn++) {
        const row = rows[(turn + round) % 2]!;
        stage.status(`Dessin seul : ${document}, ${row.engine.toUpperCase()}, tour ${round}`);
        const result = await pdfium.time(row.engine, stage.documents[document]!, list, 1080);
        if (!round) continue;
        row.open.push(result.open);
        row.pages.push(...result.pages);
      }
    }
    timing.drawing.push(...rows);
  }
  await probe.keepScreenOn(false);
  return timing;
}

// --- 3 to 5. Memory, then stability, one engine per process ---

export interface MemoryResult {
  engine: ReaderId;
  pid: number;
  cold: Memory;
  warm: Memory;
  cycles: Memory[];
  usage: Usage;
  reading: Usage & { missed: number };
  after: { seconds: number; memory: Memory }[];
  thumbnails: { cycles: Memory[]; usage: Usage; made: number; alive: number } | null;
  /** Documents, form environments and pages PDFium still holds at the end. */
  open: number[] | null;
}

/** Four documents, 1.5 s each: long, scanned, form, annotations. The jump times never change. */
async function readingCycle(stage: Stage, engine: ReaderId) {
  const at = until(probe.now());
  const visits: [string, number][] = [['long', 500], ['scan', 50], ['formulaire', 0], ['annotations', 0]];
  for (const [index, [document, page]] of visits.entries()) {
    await at(index * 1500);
    stage.open(engine, document);
    await at(index * 1500 + 700);
    if (page) stage.jump(page);
    await at(index * 1500 + 1300);
    stage.close();
  }
  await at(6000);
}

export async function testMemory(stage: Stage, engine: ReaderId): Promise<MemoryResult> {
  await probe.keepScreenOn(true);
  stage.status('Repos avant le test');
  await wait(10000);
  const cold = await probe.settledMemory();
  stage.status('Échauffement');
  await readingCycle(stage, engine);
  const warm = await probe.settledMemory();
  pdfium.startSampling();
  const cycles: Memory[] = [];
  for (let cycle = 1; cycle <= cycleCount; cycle++) {
    stage.status(`Lecture, cycle ${cycle} sur ${cycleCount}`);
    await readingCycle(stage, engine);
    cycles.push(await probe.settledMemory());
  }
  const usage = pdfium.stopSampling();

  stage.status(`Lecture de ${readingPages} pages scannées`);
  pdfium.startSampling();
  const at = until(probe.now());
  stage.open(engine, 'scan');
  let missed = 0;
  for (let page = 2; page <= readingPages + 1; page++) {
    const start = 2000 + (page - 2) * 800;
    await at(start);
    stage.jump(page);
    await at(start + 700);
    if (!(await probe.visiblePages()).includes(page)) missed++;
  }
  await at(2000 + readingPages * 800);
  const reading = { ...pdfium.stopSampling(), missed };
  stage.close();

  const closed = until(probe.now());
  const after: MemoryResult['after'] = [];
  for (const seconds of [10, 30, 60]) {
    stage.status(`Document fermé, mesure à ${seconds} secondes`);
    await closed(seconds * 1000);
    after.push({ seconds, memory: await probe.settledMemory() });
  }

  let thumbnails: MemoryResult['thumbnails'] = null;
  if (engine !== 'a') {
    const sources = ['langues', 'formulaire', 'annotations', 'scans-varies'].map((name) => stage.documents[name]!);
    const list: Memory[] = [];
    let made = 0;
    pdfium.startSampling();
    for (let cycle = 1; cycle <= cycleCount; cycle++) {
      stage.status(`Miniatures, cycle ${cycle} sur ${cycleCount}`);
      made = await pdfium.thumbnailCycle(engine, sources, 320);
      await wait(500);
      list.push(await probe.settledMemory());
    }
    thumbnails = { cycles: list, usage: pdfium.stopSampling(), made, alive: pdfium.bitmapsAlive() };
  }
  const open = engine === 'p' ? await pdfium.counters() : null;
  return { engine, pid: probe.process().pid, cold, warm, cycles, usage, reading, after, thumbnails, open };
}

export interface Stability {
  engine: ReaderId;
  /** Each document opened in the reader: number of pages, or error code. */
  shown: Record<string, string>;
  rapid: { times: number; answers: boolean };
  /** Every page of every document, drawn without a screen. Not possible with A. */
  sweeps: Record<string, Sweep> | null;
  end: Memory;
  open: number[] | null;
}

export async function testStability(stage: Stage, engine: ReaderId): Promise<Stability> {
  await probe.keepScreenOn(true);
  const names = Object.keys(stage.documents).sort();
  const shown: Stability['shown'] = {};
  for (const name of names) {
    stage.status(`Ouverture : ${name}`);
    stage.open(engine, name);
    const start = probe.now();
    while (!stage.outcome() && probe.now() < start + 5000) await wait(50);
    await wait(700); // Time for a page that fails after the document has opened.
    shown[name] = stage.outcome() ?? 'pas de réponse';
    stage.close();
    await wait(250);
  }
  const times = 60;
  for (let turn = 0; turn < times; turn++) {
    stage.status(`Fermetures immédiates, ${turn + 1} sur ${times}`);
    stage.open(engine, ['langues', 'scan', 'long', 'pdfium-plan', 'formulaire'][turn % 5]!);
    // From "closed before anything is drawn" to "closed during the drawing".
    await wait(20 + (turn % 6) * 60);
    stage.close();
    await wait(30);
  }
  await wait(1000);
  stage.open(engine, 'court');
  const answers = (await seen(1)) >= 0;
  stage.close();
  await wait(500);
  let sweeps: Stability['sweeps'] = null;
  if (engine !== 'a') {
    sweeps = {};
    for (const name of names) {
      stage.status(`Toutes les pages : ${name}`);
      sweeps[name] = await pdfium.sweep(engine, stage.documents[name]!, 480);
    }
  }
  await wait(3000);
  const end = await probe.settledMemory();
  await probe.keepScreenOn(false);
  return { engine, shown, rapid: { times, answers }, sweeps, end, open: engine === 'p' ? await pdfium.counters() : null };
}
