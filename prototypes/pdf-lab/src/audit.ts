import { requireNativeModule } from 'expo';

import cases from './audit-cases.json';
import type { EngineId } from './engines';
import type { Stage } from './measure';
import { probe } from './probe';

export type Snapshot = Record<
  | 'total'
  | 'java'
  | 'native'
  | 'graphics'
  | 'code'
  | 'other'
  | 'javaUsed'
  | 'nativeUsed'
  | 'pdfs'
  | 'documentsOpened'
  | 'documentsAlive'
  | 'bitmapsMade'
  | 'bitmapsRecycled'
  | 'bitmapsAlive'
  | 'cacheImages'
  | 'cacheMb'
  | 'activitiesAlive'
  | 'pid',
  number
> & { documentHeld: boolean; activity: string };

export interface Picture {
  label: string;
  path: string;
}

interface UnsavedEdit {
  visibleBeforeSaving?: boolean;
  visibleAfterReopening?: boolean;
  fileChanged?: boolean;
  images?: Picture[];
  error?: string;
}

interface LabAudit {
  save(key: string, value: string): boolean;
  load(key: string): string | null;
  captureReader(name: string): Promise<string | null>;
  classify(path: string, boxes: number[][]): Promise<string[]>;
  sheet(name: string, images: Picture[]): Promise<string>;
  unsavedEdit(path: string): Promise<UnsavedEdit | null>;
  thumbnailCycle(sources: string[], width: number): Promise<string[]>;
  measure(): Promise<Snapshot>;
  clearImageCache(): void;
  leaveAndWatch(seconds: number[]): Promise<void>;
}

export const native = requireNativeModule<LabAudit>('LabAudit');

const ways = ['miniature', 'impression', 'lecture A', 'lecture C', 'moteur récent'] as const;
type Way = (typeof ways)[number];

export interface DrawingAudit {
  results: { document: string; kind: string; column: string; seen: Partial<Record<Way, string>> }[];
  sheets: Picture[];
  edit: UnsavedEdit | null;
}

export interface MemoryAudit {
  pid: number;
  start: Snapshot;
  cycles: Snapshot[];
  after: { seconds: number; memory: Snapshot }[];
  /** The same cycles without showing the images, then without any PDF, to find what grows. */
  controls: { hidden: Snapshot[]; empty: Snapshot[] };
  /** Once the image cache, which is kept on purpose, has been emptied. */
  cacheCleared: Snapshot;
}

export interface AuditJournal {
  drawing: DrawingAudit | null;
  memory: MemoryAudit | null;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function auditDrawing(stage: Stage): Promise<DrawingAudit> {
  probe.markUsed();
  await probe.keepScreenOn(true);
  const results: DrawingAudit['results'] = [];
  const sheets: Picture[] = [];
  for (const name of new Set(cases.map(({ document }) => document))) {
    const path = stage.documents[name]!;
    const pictures: { way: Way; path: string }[] = [];
    stage.status(`${name} : miniatures`);
    for (const [way, mode] of [
      ['miniature', 'normal'],
      ['impression', 'print'],
      ['moteur récent', 'enriched'],
    ] as const) {
      const made = await probe.thumbnail(path, 0, 480, mode, `${name}-${mode}`).catch(() => null);
      if (made) pictures.push({ way, path: made.path });
    }
    for (const engine of ['a', 'c'] as EngineId[]) {
      stage.status(`${name} : lecture avec ${engine.toUpperCase()}`);
      stage.open(engine, name);
      await wait(2500);
      const captured = await native.captureReader(`${name}-lecture-${engine}`);
      stage.close();
      await wait(500);
      if (!captured) throw new Error(`Page introuvable à l’écran : ${name}, moteur ${engine}`);
      pictures.push({ way: engine === 'a' ? 'lecture A' : 'lecture C', path: captured });
    }
    pictures.sort((a, b) => ways.indexOf(a.way) - ways.indexOf(b.way));
    const own = cases.filter(({ document }) => document === name);
    const seen = own.map<Partial<Record<Way, string>>>(() => ({}));
    for (const picture of pictures) {
      const found = await native.classify(
        picture.path,
        own.map(({ box }) => box),
      );
      found.forEach((value, index) => (seen[index]![picture.way] = value));
    }
    own.forEach(({ kind, column }, index) => results.push({ document: name, kind, column, seen: seen[index]! }));
    const sheet = pictures.map(({ way, path: file }) => ({ label: way, path: file }));
    sheets.push({ label: name, path: await native.sheet(`planche-${name}`, sheet) });
  }
  stage.status('Champ modifié sans enregistrer');
  const edit = await native.unsavedEdit(stage.documents['audit-formulaire']!);
  if (edit?.images) sheets.push({ label: 'Modification non enregistrée', path: await native.sheet('planche-modification', edit.images) });
  await probe.keepScreenOn(false);
  return { results, sheets, edit };
}

export const cycleCount = 20;

/** `show` displays the thumbnails as a library would, and null goes back to the previous screen. */
export async function auditMemory(stage: Stage, show: (files: string[] | null) => void): Promise<MemoryAudit> {
  await probe.keepScreenOn(true);
  stage.status('Repos avant le test');
  await wait(10000);
  const start = await native.measure();
  probe.markUsed();
  const sources = ['langues', 'formulaire', 'annotations', 'scans-varies'].map((name) => stage.documents[name]!);
  const repeat = async (label: string, pdf: boolean, visible: boolean) => {
    const found: Snapshot[] = [];
    for (let cycle = 1; cycle <= cycleCount; cycle++) {
      stage.status(`${label}, cycle ${cycle} sur ${cycleCount}`);
      const files = pdf ? await native.thumbnailCycle(sources, 320) : [];
      if (visible) show(files);
      await wait(1200);
      show(null);
      await wait(800);
      found.push(await native.measure());
    }
    return found;
  };
  const cycles = await repeat('Miniatures affichées', true, true);
  const finished = probe.now();
  const after: MemoryAudit['after'] = [];
  for (const seconds of [10, 30, 60, 120]) {
    stage.status(`Repos, mesure à ${seconds} secondes`);
    await wait(Math.max(0, finished + seconds * 1000 - probe.now()));
    after.push({ seconds, memory: await native.measure() });
  }
  const controls = {
    hidden: await repeat('Miniatures non affichées', true, false),
    empty: await repeat('Témoin sans PDF', false, false),
  };
  native.clearImageCache();
  await wait(1000);
  const cacheCleared = await native.measure();
  await probe.keepScreenOn(false);
  return { pid: probe.process().pid, start, cycles, after, controls, cacheCleared };
}

const line = (m: Snapshot) =>
  [
    `total ${m.total}, java ${m.java} (utilisée ${m.javaUsed}), native ${m.native} (utilisée ${m.nativeUsed}), graphique ${m.graphics}`,
    `PDF ouverts ${m.pdfs}, documents retenus ${m.documentsAlive}/${m.documentsOpened}, bitmaps retenus ${m.bitmapsAlive}/${m.bitmapsMade}`,
    `cache d’images ${m.cacheImages} (${m.cacheMb} Mo), activités vivantes ${m.activitiesAlive}, activité ${m.activity}`,
  ].join(' | ');

export type Away = Snapshot & { planned: number; elapsed: number };

export function auditText({ drawing, memory }: AuditJournal, away: Away[]): string {
  const device = probe.device();
  const lines = [
    'Audit du labo PDF Lectio 0.2.0',
    `${device.maker} ${device.model}, Android ${device.android} (API ${device.api}), extension Android ${device.extension}, ${device.ramMb} Mo`,
    device.build,
  ];
  if (drawing) {
    lines.push('', `== Dessin : ${ways.join(' / ')}`);
    for (const { document, kind, column, seen } of drawing.results) {
      lines.push(`${document.slice(6)} | ${kind} | ${column} : ${ways.map((way) => seen[way] ?? 'absent').join(' / ')}`);
    }
    const { edit } = drawing;
    const yes = (value?: boolean) => (value ? 'oui' : 'non');
    lines.push(
      !edit
        ? 'modification non enregistrée : impossible avec le moteur de ce téléphone'
        : edit.error
          ? `modification non enregistrée : erreur, ${edit.error}`
          : `modification non enregistrée : visible avant enregistrement ${yes(edit.visibleBeforeSaving)}, après réouverture ${yes(edit.visibleAfterReopening)}, fichier modifié ${yes(edit.fileChanged)}`,
    );
  }
  if (memory) {
    lines.push('', `== Mémoire en Mo, processus ${memory.pid}`, `départ | ${line(memory.start)}`);
    memory.cycles.forEach((cycle, index) => lines.push(`cycle ${index + 1} | ${line(cycle)}`));
    memory.after.forEach(({ seconds, memory: value }) => lines.push(`après ${seconds} s | ${line(value)}`));
    const series = (values: Snapshot[]) =>
      `total ${values.map(({ total }) => total).join(' ')} | native utilisée ${values.map(({ nativeUsed }) => nativeUsed).join(' ')}`;
    lines.push(`témoin, miniatures non affichées | ${series(memory.controls.hidden)}`);
    lines.push(`témoin, sans PDF | ${series(memory.controls.empty)}`);
    lines.push(`cache d’images vidé | ${line(memory.cacheCleared)}`);
    away.forEach((value) => lines.push(`application quittée, ${value.elapsed} s (prévu ${value.planned}) | ${line(value)}`));
    if (away.length < 4) lines.push(`application quittée : ${away.length} mesures sur 4, processus arrêté, gelé ou application rouverte`);
  }
  return lines.join('\n');
}
