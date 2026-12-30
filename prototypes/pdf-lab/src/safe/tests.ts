import { native, type Picture } from '../audit';
import { final, type State } from '../final/native';
import { testLifeCycle, type LifeCycle } from '../final/tests';
import { pdfium } from '../pdfium/native';
import pages from '../pdfium/pages.json';
import type { Stage } from '../pdfium/tests';
import { probe } from '../probe';
import { safe } from './native';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const tenth = (value: number) => Math.round(value * 10) / 10;

export interface Isolation {
  starts: number[][];
  limits: string[];
  /** The same documents must give the same answer as with direct PDFium. */
  answers: { document: string; direct: string; isolated: string }[];
  different: { document: string; page: number; percent: number }[];
  fonts: { language: string; c: number; p: number; s: number }[];
  /** ms from the closed file to page 1 drawn, then closed. */
  first: { document: string; p: number[]; s: number[] }[];
  /** ms of one page: whole time and part spent by PDFium. */
  drawing: { document: string; rounds: number[][] }[];
  trap: { code: string; lost: number; again: number };
  screen: { answer: string; ms: number; longestPause: number; next: string };
  crashes: { code: string; again: number }[];
  refused: string;
  sheets: Picture[];
}

const languages = ['Français', 'Anglais', 'Allemand', 'Russe', 'Russe gras', 'Polonais', 'Arabe'];
/** Each line of the page, as fractions of its height. The label above it stays outside. */
const bands = languages.map((_, row) => [(842 - 720 + row * 74 - 26) / 842, (842 - 720 + row * 74 + 10) / 842]);

export async function testIsolation(stage: Stage): Promise<Isolation> {
  await probe.keepScreenOn(true);
  const file = (name: string) => stage.documents[name]!;
  const answerOf = (task: Promise<{ pages: number }>) => task.then(({ pages: count }) => `${count} pages`, (error) => String(error.code));

  stage.status('Démarrages du processus isolé');
  const starts: number[][] = [];
  for (let turn = 0; turn < 6; turn++) {
    starts.push(await safe.start());
    await wait(500);
  }
  const limits = [...(await safe.limits(file('langues'))), ...(await safe.diagnose(file('langues')))];

  const answers: Isolation['answers'] = [];
  for (const document of Object.keys(stage.documents).filter((name) => name !== 'piege').sort()) {
    stage.status(`Ouverture : ${document}`);
    const direct = await answerOf(pdfium.info(file(document)));
    await pdfium.close();
    const isolated = await answerOf(safe.info(file(document)));
    await safe.close();
    answers.push({ document, direct, isolated });
  }

  const different: Isolation['different'] = [];
  for (const { document, page } of [
    ...pages, { document: 'final-formulaire', page: 1 }, { document: 'final-annotations', page: 1 }, { document: 'scan', page: 50 },
    { document: 'asie-sans-police', page: 1 },
  ]) {
    stage.status(`Même dessin que PDFium direct : ${document}, page ${page}`);
    different.push({ document, page, percent: await safe.different(file(document), page - 1, 1080) });
  }

  const sheets: Picture[] = [];
  const ink: Record<string, number[]> = {};
  for (const document of ['final-polices', 'arabe-sans-police', 'asie-sans-police']) {
    stage.status(`Polices de secours : ${document}`);
    const pictures: Picture[] = [];
    for (const engine of ['c', 'p', 's'] as const) {
      const name = `isole-${document}-${engine}`;
      const path = engine === 's' ? await safe.draw(file(document), 0, 1080, name) : await pdfium.draw(engine, file(document), 0, 1080, 'normal', name);
      pictures.push({ label: engine.toUpperCase(), path });
      if (document === 'final-polices') ink[engine] = await safe.ink(path, bands);
    }
    sheets.push({ label: document, path: await native.sheet(`isole-${document}`, pictures) });
  }
  const fonts = languages.map((language, row) => ({ language, c: ink.c![row]!, p: ink.p![row]!, s: ink.s![row]! }));

  const first: Isolation['first'] = [];
  const drawing: Isolation['drawing'] = [];
  for (const document of ['court', 'long', 'scan', 'langues', 'formulaire', 'pdfium-plan']) {
    stage.status(`Temps : ${document}`);
    const row = { document, p: [] as number[], s: [] as number[] };
    const rounds: number[][] = [];
    // The first round only warms up. The order changes at each round.
    for (let round = 0; round <= 7; round++) {
      let p = 0;
      if (round % 2) p = await final.firstPage('p', file(document), 1080);
      const s = await safe.firstPage(file(document), 1080);
      if (!(round % 2)) p = await final.firstPage('p', file(document), 1080);
      const [page] = await safe.pages(file(document), [1], 1080);
      if (!round) continue;
      row.p.push(p);
      row.s.push(s);
      rounds.push(page!);
    }
    first.push(row);
    drawing.push({ document, rounds });
  }

  stage.status('PDF piège, sans affichage');
  const trap = await safe.trap(file('piege'), file('langues'), 5000);

  // The same trap in the reader: the screen must stay alive during the wait, then show another document.
  stage.status('PDF piège, à l’écran. Attente d’environ 10 secondes');
  let longestPause = 0;
  let last = probe.now();
  let watching = true;
  const watch = () => {
    longestPause = Math.max(longestPause, probe.now() - last);
    last = probe.now();
    if (watching) requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  const start = probe.now();
  stage.open('p', 'piege');
  while (stage.outcome() !== 'TIMEOUT' && probe.now() < start + 20000) {
    if (stage.outcome() && !stage.outcome()!.endsWith('pages')) break;
    await wait(50);
  }
  const answer = stage.outcome() ?? 'pas de réponse';
  const ms = Math.round(probe.now() - start);
  watching = false;
  stage.close();
  await wait(300);
  stage.open('p', 'long');
  let next = 'page 1 non affichée';
  const again = probe.now();
  while (probe.now() < again + 6000) {
    if ((await probe.visiblePages()).includes(1)) {
      next = `page 1 affichée en ${Math.round(probe.now() - again)} ms`;
      break;
    }
    await wait(20);
  }
  stage.close();
  await wait(300);

  const crashes: Isolation['crashes'] = [];
  for (let turn = 1; turn <= 10; turn++) {
    stage.status(`Arrêt brutal volontaire, ${turn} sur 10`);
    crashes.push(await safe.crash(file('langues')));
    await wait(300);
  }
  const refused = await answerOf(safe.info('/data/inexistant.pdf'));
  await probe.keepScreenOn(false);
  return {
    starts: starts.map((row) => row.map(tenth)), limits, answers, different, fonts, first, drawing, trap,
    screen: { answer, ms, longestPause: Math.round(longestPause), next }, crashes, refused, sheets,
  };
}

/** Adds what the other process holds. */
export interface SafeState extends State {
  service: number[];
}

export const testSafeCycle = (stage: Stage): Promise<LifeCycle> => {
  const { piege: _trap, 'arabe-sans-police': _arabic, 'asie-sans-police': _asian, ...documents } = stage.documents;
  return testLifeCycle({ ...stage, documents }, 'p', {
    thumbnails: (sources) => safe.thumbnailCycle(sources, 320),
    state: async () => {
      const [app, { made, alive, service }] = [await final.state(false), await safe.state()];
      return { ...app, made, alive, open: service.slice(3), service } as SafeState;
    },
  });
};
