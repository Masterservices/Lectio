import { thumbnailers, type EngineId, type ThumbnailMethod } from './engines';
import { probe } from './probe';

export interface Result {
  id: string;
  ok: boolean;
  [key: string]: unknown;
}

/** What a step can do with the viewer shown on screen. */
export interface Stage {
  documents: Record<string, string>;
  /** Shows a document. `outcome` settles when the engine says it is ready or reports an error. */
  open: (
    engine: EngineId,
    file: string,
  ) => { since: number; outcome: Promise<{ pages?: number; error?: string }> };
  close: () => Promise<void>;
  jump: (page: number) => void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null;
const within = <T>(promise: Promise<T>, ms: number, otherwise: T) =>
  Promise.race([promise, wait(ms).then(() => otherwise)]);
const codeOf = (error: unknown) => (error as { code?: string }).code ?? String(error);

const engineIds: EngineId[] = ['a', 'b', 'c'];
const methods: ThumbnailMethod[] = ['paquet', 'android', 'pdfium'];
const readable = { court: 5, long: 1000, scan: 100 };

/** Opens a document and returns the time until page 1 is visible on screen. */
async function openAndSee(stage: Stage, engine: EngineId, file: string) {
  const { since, outcome } = stage.open(engine, file);
  const seen = await probe.awaitPage(1, 15000);
  const { pages, error } = await within(outcome, 3000, {});
  return { ms: seen === null ? null : seen - since, pages, error };
}

async function display(stage: Stage, engine: EngineId, name: keyof typeof readable) {
  const file = `${name}.pdf`;
  const total = readable[name];
  // One discarded opening, so that loading the engine's code is not counted against the document.
  await openAndSee(stage, engine, 'langues.pdf');
  await stage.close();
  const before = await probe.memory();

  const opened = [];
  for (let turn = 0; turn < 3; turn++) {
    if (turn) await stage.close();
    opened.push(await openAndSee(stage, engine, file));
  }
  const times = opened.flatMap(({ ms }) => (ms === null ? [] : [ms]));
  const last = opened[2];

  await probe.startMonitor(false);
  const targets =
    total === 5 ? [3, 5, 2, 4, 1] : [0.5, 0.9, 0.1, 0.75, 0.25, 1, 0.33, 0.6].map((p) => Math.round(p * total));
  const jumps: number[] = [];
  let missed = 0;
  for (const page of targets) {
    const start = probe.now();
    stage.jump(page);
    const seen = await probe.awaitPage(page, 6000);
    if (seen === null) missed++;
    else jumps.push(seen - start);
    await wait(150);
  }
  const jumping = await probe.stopMonitor();

  stage.jump(1);
  await wait(800);
  await probe.startMonitor(true);
  for (let turn = 0; turn < 10; turn++) {
    await probe.swipe(true);
    await wait(turn % 3 === 2 ? 700 : 180);
  }
  await wait(600);
  const scrolling = await probe.stopMonitor();
  const reached = await probe.visiblePages();
  await stage.close();
  const after = await probe.memory();

  return {
    ok: times.length === 3 && !missed && last?.pages === total && !last.error,
    openMs: median(times),
    openAll: opened.map(({ ms }) => ms),
    pages: last?.pages ?? null,
    error: last?.error ?? null,
    jumpMs: median(jumps),
    jumpMax: jumps.length ? Math.max(...jumps) : null,
    missed,
    jumping,
    scrolling,
    reached,
    beforeMb: before,
    afterMb: after,
  };
}

const failures: Record<string, 'refused' | 'any' | 'readable'> = {
  absent: 'refused',
  vide: 'refused',
  faux: 'refused',
  protege: 'refused',
  // Engines may repair a truncated file or show the pages of a damaged one as blank.
  tronque: 'any',
  'pages-abimees': 'any',
  'verrou-proprietaire': 'readable',
  mixte: 'readable',
  geante: 'readable',
};

async function difficult(stage: Stage, engine: EngineId, name: string) {
  const { outcome } = stage.open(engine, `${name}.pdf`);
  const result = await within(outcome, 5000, {});
  // An error can still arrive after "ready", and the page needs time to be drawn.
  const seen = result.error ? null : await probe.awaitPage(1, 4000);
  await stage.close();
  const rule = failures[name];
  return {
    ok:
      rule === 'refused'
        ? !!result.error && seen === null
        : rule === 'readable'
          ? seen !== null
          : !!result.error || !!result.pages,
    pages: result.pages ?? null,
    error: result.error ?? null,
    visible: seen !== null,
  };
}

const files = ['court.pdf', 'long.pdf', 'scan.pdf', 'langues.pdf'];

/** Normal use, repeated: each document stays open for a moment, then 60 pages are read in a row. */
async function stress(stage: Stage, engine: EngineId) {
  await openAndSee(stage, engine, 'langues.pdf');
  await stage.close();
  const before = await probe.memory();
  await probe.startMonitor(false);
  let failed = 0;
  for (let turn = 0; turn < 16; turn++) {
    const { ms } = await openAndSee(stage, engine, files[turn % files.length]!);
    if (ms === null) failed++;
    await wait(1000);
    await stage.close();
  }
  const middle = await probe.memory();
  await openAndSee(stage, engine, 'scan.pdf');
  let missed = 0;
  for (let page = 2; page <= 60; page++) {
    stage.jump(page);
    if ((await probe.awaitPage(page, 4000)) === null) missed++;
  }
  await wait(1000);
  const monitor = await probe.stopMonitor();
  await stage.close();
  const after = await probe.memory();
  return { ok: !failed && !missed, failed, missed, monitor, beforeMb: before, middleMb: middle, afterMb: after };
}

/** The reader closes the document at once, as soon as it appears or even before. */
async function closing(stage: Stage, engine: EngineId) {
  for (let turn = 0; turn < 16; turn++) {
    probe.save('phase', `fermeture dès l'affichage, essai ${turn + 1}`);
    await openAndSee(stage, engine, files[turn % files.length]!);
    await stage.close();
  }
  for (let turn = 0; turn < 16; turn++) {
    probe.save('phase', `fermeture avant l'affichage, essai ${turn + 1}`);
    stage.open(engine, files[turn % files.length]!);
    await wait(turn * 15);
    await stage.close();
  }
  await wait(1500);
  return { ok: true, closed: 32 };
}

async function thumbnails(stage: Stage, method: ThumbnailMethod, name: keyof typeof readable) {
  const make = thumbnailers[method];
  const path = stage.documents[`${name}.pdf`]!;
  const total = readable[name];
  await make(stage.documents['langues.pdf']!, 1, 480);
  const before = await probe.memory();
  await probe.startMonitor(false);
  const covers: number[] = [];
  let cover = '';
  for (let turn = 0; turn < 3; turn++) {
    const start = probe.now();
    cover = await make(path, 1, 480);
    covers.push(probe.now() - start);
  }
  const start = probe.now();
  const count = Math.min(20, total);
  const files: string[] = [];
  for (let index = 0; index < count; index++) {
    files.push(await make(path, 1 + Math.floor((index * total) / count), 200));
  }
  const each = (probe.now() - start) / count;
  const monitor = await probe.stopMonitor();
  const image = await probe.inspectImage(cover);
  let wrong = 0;
  for (const [index, file] of files.entries()) {
    const { page } = await probe.inspectImage(file);
    if (page !== 1 + Math.floor((index * total) / count)) wrong++;
  }
  return {
    ok: image.page === 1 && image.width === 480 && !image.blank && !wrong,
    coverMs: median(covers),
    eachMs: Math.round(each),
    image,
    wrong,
    monitor,
    beforeMb: before,
  };
}

async function difficultThumbnail(stage: Stage, method: ThumbnailMethod, name: string) {
  const start = probe.now();
  let error: string | null = null;
  let image = null;
  try {
    image = await probe.inspectImage(await thumbnailers[method](stage.documents[`${name}.pdf`]!, 1, 480));
  } catch (caught) {
    error = codeOf(caught);
  }
  const rule = failures[name];
  return {
    ok: rule === 'refused' ? error !== null : rule === 'readable' ? image?.page === 1 : true,
    error,
    image,
    ms: Math.round(probe.now() - start),
  };
}

export interface Step {
  id: string;
  title: string;
  run: (stage: Stage) => Promise<{ ok: boolean; [key: string]: unknown }>;
}

export const steps: Step[] = [
  ...(Object.keys(readable) as (keyof typeof readable)[]).flatMap((name) =>
    engineIds.map((engine) => ({
      id: `affichage:${engine}:${name}`,
      title: `Affichage ${engine.toUpperCase()}, document ${name}`,
      run: (stage: Stage) => display(stage, engine, name),
    })),
  ),
  ...methods.flatMap((method) =>
    (Object.keys(readable) as (keyof typeof readable)[]).map((name) => ({
      id: `miniature:${method}:${name}`,
      title: `Miniatures ${method}, document ${name}`,
      run: (stage: Stage) => thumbnails(stage, method, name),
    })),
  ),
  ...engineIds.map((engine) => ({
    id: `endurance:${engine}`,
    title: `Endurance ${engine.toUpperCase()}`,
    run: (stage: Stage) => stress(stage, engine),
  })),
  ...engineIds.flatMap((engine) =>
    Object.keys(failures).map((name) => ({
      id: `difficile:${engine}:${name}`,
      title: `Document difficile ${engine.toUpperCase()}, ${name}`,
      run: (stage: Stage) => difficult(stage, engine, name),
    })),
  ),
  ...methods.flatMap((method) =>
    Object.keys(failures).map((name) => ({
      id: `difficile-miniature:${method}:${name}`,
      title: `Miniature difficile ${method}, ${name}`,
      run: (stage: Stage) => difficultThumbnail(stage, method, name),
    })),
  ),
  // Last, because an engine that fails here closes the whole application.
  ...(['a', 'c', 'b'] as const).map((engine) => ({
    id: `fermeture:${engine}`,
    title: `Fermeture immédiate ${engine.toUpperCase()}`,
    run: (stage: Stage) => closing(stage, engine),
  })),
];
