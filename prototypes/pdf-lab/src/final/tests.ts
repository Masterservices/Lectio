import { native, type Picture } from '../audit';
import { pdfium, type Headless } from '../pdfium/native';
import pages from '../pdfium/pages.json';
import type { ReaderId } from '../pdfium/Reader';
import type { Stage } from '../pdfium/tests';
import { probe } from '../probe';
import cases from './cases.json';
import { final, type Explanation, type Phases, type Setting, type State } from './native';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const readerIds: ReaderId[] = ['a', 'c', 'p'];
const headless: Headless[] = ['c', 'p'];

// --- 1. Settings, differences, forms and time of each step ---

export const ways = ['lecture A', 'lecture C', 'lecture P', 'miniature C', 'miniature P', 'impression C', 'impression P'] as const;
type Way = (typeof ways)[number];

export interface Details {
  start: number[];
  settings: { document: string; rows: Setting[] }[];
  explained: { document: string; page: number; c: Explanation; p: Explanation }[];
  cases: { document: string; kind: string; column: string; seen: Partial<Record<Way, string>> }[];
  hidden: { document: string; values: string[] }[];
  phases: { document: string; engine: Headless; rounds: Phases[]; first: number[] }[];
  sheets: Picture[];
}

const settingDocuments = ['formulaire', 'annotations', 'audit-formulaire', 'langues', 'arabe', 'transparence', 'pdfium-plan', 'pdfium-polices', 'scan'];

export async function testDetails(stage: Stage): Promise<Details> {
  await probe.keepScreenOn(true);
  const start = await final.start(stage.documents.court!);
  const details: Details = { start, settings: [], explained: [], cases: [], hidden: [], phases: [], sheets: [] };
  for (const document of settingDocuments) {
    stage.status(`Réglages des miniatures : ${document}`);
    details.settings.push({ document, rows: await final.settings(stage.documents[document]!, 0, 480) });
  }
  for (const { document, page } of pages) {
    stage.status(`Nature des écarts : ${document}, page ${page}`);
    const found: Explanation[] = [];
    for (const engine of headless) {
      const file = await pdfium.draw(engine, stage.documents[document]!, page - 1, 1080, 'normal', 'ecart');
      found.push(await final.explain(file, `${document}-${page}`));
    }
    details.explained.push({ document, page, c: found[0]!, p: found[1]! });
  }
  for (const document of ['final-formulaire', 'final-annotations', 'final-polices']) {
    const own = cases.filter((item) => item.document === document);
    const seen = own.map<Partial<Record<Way, string>>>(() => ({}));
    const sheet: Picture[] = [];
    const add = async (way: Way, path: string) => {
      const answers = await native.classify(path, own.map(({ box }) => box));
      answers.forEach((value, index) => (seen[index]![way] = value));
      sheet.push({ label: way, path });
    };
    for (const engine of readerIds) {
      stage.status(`Lecture : ${document}, ${engine.toUpperCase()}`);
      stage.open(engine, document);
      await wait(2500);
      const file = await pdfium.capture('ecran');
      stage.close();
      await wait(400);
      const result = await pdfium.compare(file, `${document}-1`, `final-${document}-${engine}`);
      if (!sheet.length) sheet.push({ label: 'référence MuPDF', path: result.reference });
      await add(`lecture ${engine.toUpperCase()}` as Way, result.page);
    }
    for (const engine of headless) {
      for (const [way, mode] of [['miniature', 'normal'], ['impression', 'print']] as const) {
        const file = await pdfium.draw(engine, stage.documents[document]!, 0, 480, mode, `final-${document}-${engine}-${mode}`);
        await add(`${way} ${engine.toUpperCase()}` as Way, file);
      }
    }
    details.sheets.push({ label: document, path: await native.sheet(`final-${document}`, sheet) });
    own.forEach(({ kind, column }, index) => details.cases.push({ document, kind, column, seen: seen[index]! }));
  }
  for (const document of ['formulaire', 'audit-formulaire', 'audit-formulaire-reconstruire', 'final-formulaire']) {
    stage.status(`Valeurs cachées : ${document}`);
    details.hidden.push({ document, values: await final.hiddenValues(stage.documents[document]!, 0) });
  }
  const lists: [string, number[]][] = [
    ['court', [1, 4]], ['long', [1, 500]], ['scan', [1, 50]], ['langues', [1, 2]], ['formulaire', [1]], ['pdfium-plan', [1]],
  ];
  for (const [document, list] of lists) {
    const rows = headless.map((engine) => ({ document, engine, rounds: [] as Phases[], first: [] as number[] }));
    // The first round only warms up. The order changes at each round.
    for (let round = 0; round <= 5; round++) {
      for (let turn = 0; turn < 2; turn++) {
        const row = rows[(turn + round) % 2]!;
        stage.status(`Temps par étape : ${document}, ${row.engine.toUpperCase()}, tour ${round}`);
        const path = stage.documents[document]!;
        const phases = await final.phases(row.engine, path, list, 1080);
        const first = await final.firstPage(row.engine, path, 1080);
        if (!round) continue;
        row.rounds.push(phases);
        row.first.push(first);
      }
    }
    details.phases.push(...rows);
  }
  await probe.keepScreenOn(false);
  return details;
}

// --- 2 to 4. Life cycle, one engine per process ---

export const passes = 4;

export interface LifeCycle {
  engine: ReaderId;
  start: State;
  /** The same work repeated: a leak would grow at every pass. */
  passes: { name: string; state: State }[][];
  /** Thumbnails only, nothing on screen: 440 more images each time. */
  loops: State[];
  /** Pages the reader never showed within 4 s, and documents whose answer was not the expected one. */
  missed: string[];
  end: State;
}

/** The band on the left of these documents tells which page is on screen. */
async function shown(page: number) {
  const start = probe.now();
  while (probe.now() < start + 4000) {
    if ((await probe.visiblePages()).includes(page)) return true;
    await wait(8);
  }
  return false;
}

async function answer(stage: Stage) {
  const start = probe.now();
  while (!stage.outcome() && probe.now() < start + 5000) await wait(20);
  return stage.outcome() ?? 'pas de réponse';
}

/** What changes for another engine shown by the same stage: the isolated one of trial 0.3.2. */
export interface Tools {
  thumbnails: (sources: string[]) => Promise<unknown>;
  state: () => Promise<State>;
}

export async function testLifeCycle(stage: Stage, engine: ReaderId, tools?: Tools): Promise<LifeCycle> {
  const headlessEngine = engine === 'a' ? 'c' : engine;
  const { thumbnails, state: measure } = tools ?? {
    thumbnails: (sources: string[]) => pdfium.thumbnailCycle(headlessEngine, sources, 320),
    state: () => final.state(engine === 'p'),
  };
  await probe.keepScreenOn(true);
  const missed: string[] = [];
  const names = Object.keys(stage.documents).sort();
  const answers: Record<string, string> = {};
  let pass = 0;
  const close = async () => {
    stage.close();
    await wait(150);
  };
  const expect = async (page: number, where: string) => {
    if (!(await shown(page))) missed.push(`passage ${pass}, ${where}, page ${page}`);
  };
  const work: [string, () => Promise<unknown>][] = [
    ['20 ouvertures et fermetures', async () => {
      for (let turn = 0; turn < 20; turn++) {
        stage.open(engine, turn % 2 ? 'scan' : 'long');
        await expect(1, 'ouverture');
        await close();
      }
    }],
    ['tous les documents à la suite', async () => {
      for (const name of names) {
        stage.open(engine, name);
        const result = await answer(stage);
        if ((answers[name] ??= result) !== result) missed.push(`passage ${pass}, ${name} : ${result} au lieu de ${answers[name]}`);
        await wait(250);
        await close();
      }
    }],
    ['1 000 pages', async () => {
      stage.open(engine, 'long');
      await expect(1, '1 000 pages');
      for (let page = 26; page <= 1000; page += 25) {
        stage.jump(page);
        await expect(page, '1 000 pages');
      }
      await close();
    }],
    ['100 scans', async () => {
      stage.open(engine, 'scan');
      await expect(1, '100 scans');
      for (let page = 2; page <= 100; page++) {
        stage.jump(page);
        await expect(page, '100 scans');
      }
      await close();
    }],
    ['220 miniatures', async () => {
      if (engine === 'a') return; // This package cannot draw without its view.
      for (let turn = 0; turn < 20; turn++) await thumbnails(sources);
    }],
    ['30 fermetures immédiates', async () => {
      for (let turn = 0; turn < 30; turn++) {
        stage.open(engine, ['langues', 'scan', 'long', 'pdfium-plan', 'formulaire'][turn % 5]!);
        await wait((turn % 6) * 40);
        stage.close();
        await wait(30);
      }
    }],
    ['navigation après réouverture', async () => {
      for (const [name, list] of [['long', [500, 1000, 1]], ['scan', [50, 99, 1]], ['long', [750, 2]]] as [string, number[]][]) {
        stage.open(engine, name);
        await expect(1, 'réouverture');
        for (const page of list) {
          stage.jump(page);
          await expect(page, 'réouverture');
        }
        await close();
      }
    }],
  ];
  const sources = ['langues', 'formulaire', 'annotations', 'scans-varies'].map((name) => stage.documents[name]!);
  stage.status('Repos avant le test');
  await wait(5000);
  const start = await measure();
  const result: LifeCycle['passes'] = [];
  for (pass = 1; pass <= passes; pass++) {
    const states: { name: string; state: State }[] = [];
    for (const [name, task] of work) {
      stage.status(`Passage ${pass} sur ${passes} : ${name}`);
      await task();
      await wait(1000);
      states.push({ name, state: await measure() });
    }
    result.push(states);
  }
  const loops: State[] = [];
  for (let loop = 1; loop <= 6 && engine !== 'a'; loop++) {
    stage.status(`Miniatures sans affichage, ${loop} sur 6`);
    for (let turn = 0; turn < 40; turn++) await thumbnails(sources);
    loops.push(await measure());
  }
  stage.status('Repos de 60 secondes, tout est fermé');
  await wait(60000);
  const end = await measure();
  await probe.keepScreenOn(false);
  return { engine, start, passes: result, loops, missed, end };
}
