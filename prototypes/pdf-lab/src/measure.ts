import type { EngineId } from './engines';
import { probe, type Comparison, type Memory } from './probe';
import zones from './zones.json';

/** What a measurement can do with the viewer shown on screen. */
export interface Stage {
  documents: Record<string, string>;
  open: (engine: EngineId, name: string) => void;
  close: () => void;
  jump: (page: number) => void;
  status: (text: string) => void;
}

export interface MemoryRun {
  id: string;
  engine: EngineId;
  pid: number;
  cold: Memory;
  warm: Memory;
  blocks: { peak: Memory; rest: Memory; missed: number }[];
  reading: { peak: Memory; missed: number };
  after: { seconds: number; memory: Memory }[];
}

export interface ThumbnailRun {
  id: string;
  pid: number;
  before: Memory;
  /** After each of the four identical rounds. */
  rounds: Memory[];
  pages: {
    document: string;
    page: number;
    title: string;
    ms: number;
    image: string;
    comparison: Comparison;
    /** Missing places when Android's print mode is used instead. */
    printMissing: string[];
    /** The newer Android engine, null where the phone does not have it. */
    enrichedError: string | null;
    enriched: { ms: number; image: string; missing: string[]; difference: number } | null;
  }[];
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Actions happen at fixed times, so a slow engine does not get a longer test. */
function clock() {
  const start = probe.now();
  return (ms: number) => wait(Math.max(0, start + ms - probe.now()));
}

/** Two more pages are visited in each document, always the same. */
const visits: [string, number, number][] = [
  ['court', 3, 5],
  ['long', 500, 900],
  ['scan', 50, 90],
  ['langues', 3, 5],
];
export const readingPages = 60;

/** 3 s open, 1 s closed. Returns how many of the three pages were not visible in time. */
async function visit(stage: Stage, engine: EngineId, [name, second, third]: [string, number, number]) {
  const until = clock();
  let missed = 0;
  const look = async (page: number) => {
    if (!(await probe.visiblePages()).includes(page)) missed++;
  };
  stage.open(engine, name);
  await until(900);
  await look(1);
  await until(1000);
  stage.jump(second);
  await until(1900);
  await look(second);
  await until(2000);
  stage.jump(third);
  await until(2900);
  await look(third);
  await until(3000);
  stage.close();
  await until(4000);
  return missed;
}

export async function measureMemory(stage: Stage, engine: EngineId, id: string): Promise<MemoryRun> {
  await probe.keepScreenOn(true);
  stage.status('Repos avant le test');
  await wait(10000);
  const cold = await probe.settledMemory();
  probe.markUsed();

  stage.status('Échauffement');
  await visit(stage, engine, visits[3]!);
  const warm = await probe.settledMemory();

  probe.startSampling();
  const blocks: MemoryRun['blocks'] = [];
  for (let block = 1; block <= 4; block++) {
    stage.status(`Bloc ${block} sur 4 : 12 ouvertures`);
    probe.takePeaks();
    let missed = 0;
    for (let turn = 0; turn < 12; turn++) {
      missed += await visit(stage, engine, visits[turn % visits.length]!);
    }
    const peak = probe.takePeaks();
    stage.status(`Bloc ${block} sur 4 : repos`);
    await wait(10000);
    blocks.push({ peak, rest: await probe.settledMemory(), missed });
  }

  stage.status(`Lecture de ${readingPages} pages scannées`);
  probe.takePeaks();
  const until = clock();
  stage.open(engine, 'scan');
  let missed = 0;
  for (let page = 2; page <= readingPages + 1; page++) {
    const start = 2000 + (page - 2) * 800;
    await until(start);
    stage.jump(page);
    await until(start + 700);
    if (!(await probe.visiblePages()).includes(page)) missed++;
  }
  await until(2000 + readingPages * 800);
  const reading = { peak: probe.takePeaks(), missed };
  stage.close();
  probe.stopSampling();

  const closed = clock();
  const after: MemoryRun['after'] = [];
  for (const seconds of [10, 30, 60]) {
    stage.status(`Document fermé, mesure à ${seconds} secondes`);
    await closed(seconds * 1000);
    after.push({ seconds, memory: await probe.settledMemory() });
  }
  await probe.keepScreenOn(false);
  return { id, engine, pid: probe.process().pid, cold, warm, blocks, reading, after };
}

export async function checkThumbnails(stage: Stage, id: string): Promise<ThumbnailRun> {
  await probe.keepScreenOn(true);
  stage.status('Repos avant le test');
  await wait(5000);
  const before = await probe.settledMemory();
  probe.markUsed();
  const rounds: Memory[] = [];
  const pages: ThumbnailRun['pages'] = [];
  for (let round = 1; round <= 4; round++) {
    for (const { document, page, title, zones: places } of zones) {
      stage.status(`Miniatures, tour ${round} sur 4 : ${title}`);
      const path = stage.documents[document]!;
      const name = `${document}-${page}`;
      const boxes = places.map(({ box }) => box);
      const normal = (await probe.thumbnail(path, page - 1, 480, 'normal', name))!;
      const comparison = await probe.compare(normal.path, name, boxes);
      const print = (await probe.thumbnail(path, page - 1, 480, 'print', `${name}-print`))!;
      const printed = await probe.compare(print.path, name, boxes);
      let enrichedError: string | null = null;
      const enriched = await probe
        .thumbnail(path, page - 1, 480, 'enriched', `${name}-enriched`)
        .catch((error: Error) => {
          enrichedError = error.message;
          return null;
        });
      const rich = enriched && (await probe.compare(enriched.path, name, boxes));
      const lacking = (result: Comparison) =>
        places.filter((_, index) => !result.zones[index]?.ok).map((place) => place.name);
      if (round === 1) {
        pages.push({
          document,
          page,
          title,
          ms: normal.ms,
          image: normal.path,
          comparison,
          printMissing: lacking(printed),
          enrichedError,
          enriched: enriched && rich && { ms: enriched.ms, image: enriched.path, missing: lacking(rich), difference: rich.difference },
        });
      }
    }
    await wait(3000);
    rounds.push(await probe.settledMemory());
  }
  await probe.keepScreenOn(false);
  return { id, pid: probe.process().pid, before, rounds, pages };
}

export const missingZones = (page: ThumbnailRun['pages'][number]) =>
  (zones.find((zone) => zone.document === page.document && zone.page === page.page)?.zones ?? [])
    .filter((_, index) => !page.comparison.zones[index]?.ok)
    .map(({ name }) => name);
