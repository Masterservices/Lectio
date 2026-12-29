import { probe, type Exit, type Memory } from '../probe';
import { pdfium } from './native';
import { readers } from './Reader';
import { readingPages, ways, type Drawing, type MemoryResult, type Stability, type Timing } from './tests';

export interface Journal {
  drawing: Drawing | null;
  timing: Timing | null;
  memory: Record<string, MemoryResult>;
  stability: Record<string, Stability>;
  interrupted: { id: string; exit: Exit | null }[];
}

const sorted = (values: number[]) => values.filter((value) => value >= 0).sort((a, b) => a - b);
export const median = (values: number[]) => {
  const list = sorted(values);
  return list.length ? list[Math.floor(list.length / 2)]! : -1;
};
const spread = (values: number[]) => {
  const list = sorted(values);
  const lost = values.length - list.length;
  return `${median(values)} (${list[0]} à ${list[list.length - 1]})${lost ? `, ${lost} jamais vues` : ''}`;
};
const totals = (values: Memory[]) => values.map(({ total }) => total).join(' ');
const used = (values: Memory[]) => values.map(({ nativeUsed }) => nativeUsed).join(' ');

/** Short text the tester can send. It holds no document of theirs. */
export function comparisonText({ drawing, timing, memory, stability, interrupted }: Journal): string {
  const device = probe.device();
  const lines = [
    `Labo PDF Lectio 0.3.0, comparaison A, C, P (PDFium direct ${pdfium.version})`,
    `${device.maker} ${device.model}, Android ${device.android} (API ${device.api}), ${device.abi}, ${device.ramMb} Mo, extension Android ${device.extension}`,
    device.build,
  ];
  if (drawing) {
    lines.push('', '== Écart avec la référence MuPDF : % pixels / % zones / niveau moyen');
    for (const { document, engine, result } of drawing.reading) {
      lines.push(`lecture ${engine.toUpperCase()} | ${document} : ${result.pixels} / ${result.cells} / ${result.mean}`);
    }
    for (const { document, page, c, p, plain } of drawing.thumbnails) {
      lines.push(`miniature | ${document} ${page} : C ${c.join(' / ')} | P ${p.join(' / ')} | P réglé comme Android 12 ${plain.join(' / ')}`);
    }
    lines.push('', `== Champs et annotations : ${ways.join(' / ')}`);
    for (const { document, kind, column, seen } of drawing.cases) {
      lines.push(`${document} | ${kind} | ${column} : ${ways.map((way) => seen[way] ?? '-').join(' / ')}`);
    }
  }
  if (timing) {
    lines.push('', '== Temps en ms : médiane (plus court à plus long)');
    for (const { document, engine, first, jump } of timing.screen) {
      lines.push(`écran ${engine.toUpperCase()} | ${document} : première page ${spread(first)} ; saut ${spread(jump)}`);
    }
    for (const { document, engine, open, pages } of timing.drawing) {
      lines.push(`dessin ${engine.toUpperCase()} | ${document} : ouverture ${spread(open)} ; page ${spread(pages)}`);
    }
  }
  for (const run of Object.values(memory)) {
    lines.push(
      '',
      `== Mémoire en Mo, ${readers[run.engine]}, processus ${run.pid}`,
      `à froid ${run.cold.total}, échauffée ${run.warm.total}`,
      `20 cycles de lecture : moyenne ${run.usage.average}, maximum ${run.usage.peak} (native ${run.usage.nativePeak}), ${run.usage.samples} mesures`,
      `repos après chaque cycle | total ${totals(run.cycles)} | native utilisée ${used(run.cycles)} | PDF ouverts ${Math.max(...run.cycles.map(({ pdfs }) => pdfs))}`,
      `lecture de ${readingPages} pages : moyenne ${run.reading.average}, maximum ${run.reading.peak} (native ${run.reading.nativePeak}), pages en retard ${run.reading.missed}`,
      `document fermé : ${run.after.map(({ seconds, memory: value }) => `${seconds} s ${value.total}`).join(', ')}`,
    );
    if (run.thumbnails) {
      const { cycles, usage, made, alive } = run.thumbnails;
      lines.push(
        `20 cycles de miniatures : moyenne ${usage.average}, maximum ${usage.peak} | total ${totals(cycles)} | native utilisée ${used(cycles)} | bitmaps retenus ${alive}/${made}`,
      );
    }
    if (run.open) lines.push(`PDFium : documents, formulaires, pages encore ouverts ${run.open.join(', ')}`);
  }
  for (const { engine, shown, rapid, sweeps, end, open } of Object.values(stability)) {
    lines.push('', `== Stabilité, ${readers[engine]}`);
    lines.push(`lecteur | ${Object.entries(shown).map(([name, value]) => `${name} : ${value}`).join(' ; ')}`);
    lines.push(`${rapid.times} fermetures immédiates, puis page ${rapid.answers ? 'affichée' : 'NON affichée'}`);
    for (const [name, { pages, failures, ms, slowest }] of Object.entries(sweeps ?? {})) {
      const failed = failures.length ? `, échecs : ${failures.join(', ')}` : '';
      lines.push(`toutes les pages | ${name} : ${pages} pages en ${ms} ms, la plus lente ${slowest}${failed}`);
    }
    lines.push(`fin : total ${end.total}, PDF ouverts ${end.pdfs}${open ? `, PDFium ${open.join(', ')}` : ''}`);
  }
  for (const { id, exit } of interrupted) {
    lines.push('', `étape interrompue : ${id}, ${exit ? `${exit.reason}, ${exit.description ?? '-'}` : 'raison inconnue'}`);
  }
  return lines.join('\n');
}
