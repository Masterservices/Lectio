import { missingZones, readingPages, type MemoryRun, type ThumbnailRun } from './measure';
import { probe, type Exit, type Memory } from './probe';

export interface Ending {
  pid: number;
  /** Last sign of life after the application was left. The lab itself ends the process after 8 s. */
  alive: (Partial<Memory> & { seconds: number; returned?: boolean }) | null;
  exit: Exit | null;
}

export interface Journal {
  plan: number;
  memory: MemoryRun[];
  thumbnails: ThumbnailRun | null;
  endings: Record<string, Ending>;
  interrupted: { id: string; exit: Exit | null }[];
}

const brief = (m: Memory) =>
  `total ${m.total}, java ${m.java}, native ${m.native} (utilisée ${m.nativeUsed}), graphique ${m.graphics}, code ${m.code}, autre ${m.other}, système ${m.system}, fichiers ${m.files}, PDF ouverts ${m.pdfs}`;

/** Steady, or growing at each block? The thresholds are those of the written protocol. */
export function verdict(values: Memory[]): string {
  const steps = values.slice(1).map((value, index) => value.total - values[index]!.total);
  const used = values.slice(1).map((value, index) => value.nativeUsed - values[index]!.nativeUsed);
  const show = (list: number[]) => list.map((n) => (n > 0 ? `+${n}` : `${n}`)).join(', ');
  const leftOpen = values.some(({ pdfs }) => pdfs > 0);
  const result = leftOpen
    ? 'PDF resté ouvert'
    : steps.every((n) => n > 5)
      ? used.every((n) => n > 0)
        ? 'augmente à chaque bloc'
        : 'réserve qui augmente, sans mémoire native utilisée en plus'
      : steps.slice(-2).every((n) => Math.abs(n) <= 5)
        ? 'stable'
        : 'irrégulière';
  return `${result} (total ${show(steps)} ; native utilisée ${show(used)})`;
}

const endingText = (ending: Ending | undefined) => {
  if (!ending) return 'pas encore connue';
  if (!ending.alive) return `faite sans le bouton du labo ; fin : ${ending.exit?.reason ?? 'raison inconnue'}`;
  if (ending.alive.returned) {
    return `même processus encore présent à la réouverture, ${ending.alive.seconds} s après, avec ${ending.alive.total} Mo`;
  }
  const kept = ending.alive.seconds
    ? `processus encore actif ${ending.alive.seconds} s après avoir quitté l'application, avec ${ending.alive.total} Mo`
    : "processus arrêté moins d'une seconde après avoir quitté l'application";
  if (ending.alive.seconds >= 7) return `${kept}, puis arrêté par le labo`;
  return `${kept} ; fin : ${ending.exit ? `${ending.exit.reason}, ${ending.exit.description ?? '-'}` : 'raison inconnue'}`;
};

/** Short text the tester can send. It contains no file name of theirs and no document content. */
export function reportText(journal: Journal): string {
  const device = probe.device();
  const lines = [
    'Labo PDF Lectio 0.2.0',
    `${device.maker} ${device.model}, Android ${device.android} (API ${device.api}), ${device.abi}, ${device.ramMb} Mo, extension Android ${device.extension}`,
    device.build,
    'Mémoire de ce processus seulement, en Mo.',
  ];
  for (const run of journal.memory) {
    lines.push(
      '',
      `== ${run.id} : moteur ${run.engine.toUpperCase()}, processus ${run.pid}`,
      `à froid | ${brief(run.cold)}`,
      `échauffé | ${brief(run.warm)}`,
      ...run.blocks.flatMap(({ peak, rest, missed }, index) => [
        `bloc ${index + 1}, pic | ${brief(peak)} | pages en retard ${missed}/36`,
        `bloc ${index + 1}, repos | ${brief(rest)}`,
      ]),
      `lecture, pic | ${brief(run.reading.peak)} | pages en retard ${run.reading.missed}/${readingPages}`,
      ...run.after.map(({ seconds, memory }) => `après ${seconds} s | ${brief(memory)}`),
      `entre les blocs : ${verdict(run.blocks.map(({ rest }) => rest))}`,
      `fermeture : ${endingText(journal.endings[run.id])}`,
    );
  }
  const thumbnails = journal.thumbnails;
  if (thumbnails) {
    lines.push('', `== miniatures Android, processus ${thumbnails.pid}`, `avant | ${brief(thumbnails.before)}`);
    thumbnails.rounds.forEach((memory, index) => lines.push(`tour ${index + 1} | ${brief(memory)}`));
    lines.push(`entre les tours : ${verdict(thumbnails.rounds)}`);
    for (const page of thumbnails.pages) {
      const missing = missingZones(page);
      lines.push(
        `${missing.length ? 'NON' : 'OK '} ${page.title} | ${page.ms} ms, écart ${page.comparison.difference} %${missing.length ? `, manque : ${missing.join(', ')}` : ''}${missing.length ? ` | mode impression, manque : ${page.printMissing.join(', ') || 'rien'}` : ''}`,
      );
    }
    const enriched = thumbnails.pages.filter((page) => page.enriched);
    const failure = thumbnails.pages.find((page) => page.enrichedError)?.enrichedError;
    if (failure) lines.push(`moteur Android enrichi : erreur, ${failure}`);
    else if (!enriched.length) lines.push('moteur Android enrichi : absent de ce téléphone');
    for (const { title, enriched: rich } of enriched) {
      lines.push(
        `${rich!.missing.length ? 'NON' : 'OK '} enrichi, ${title} | ${rich!.ms} ms, écart ${rich!.difference} %, manque : ${rich!.missing.join(', ') || 'rien'}`,
      );
    }
    lines.push(`fermeture : ${endingText(journal.endings[thumbnails.id])}`);
  }
  for (const { id, exit } of journal.interrupted) {
    lines.push('', `!! ${id} interrompu : ${exit ? `${exit.reason}, ${exit.description ?? '-'}` : 'raison inconnue'}`);
  }
  return lines.join('\n');
}
