import { readers } from '../pdfium/Reader';
import { pdfium } from '../pdfium/native';
import { median } from '../pdfium/report';
import { probe, type Exit } from '../probe';
import type { State } from './native';
import { ways, type Details, type LifeCycle } from './tests';

export interface Journal {
  details: Details | null;
  cycles: Record<string, LifeCycle>;
  interrupted: { id: string; exit: Exit | null }[];
}

const tenth = (value: number) => Math.round(value * 100) / 100;
const middle = (rows: number[][]) => (rows[0] ?? []).map((_, index) => tenth(median(rows.map((row) => row[index]!)))).join(' + ');
const held = ({ made, alive, open }: State) =>
  open ? `, images ${alive} gardées sur ${made}, documents ${open[0]}, champs ${open[1]}, pages ${open[2]}` : '';
const line = (state: State) =>
  `native ${state.usedKb} Ko (compteur Android ${state.nativeKb}), Java ${state.javaKb} Ko, total ${state.total} Mo, PDF ouverts ${state.files}${held(state)}`;

/** Short text the tester can send. It holds no document of theirs. */
export function finalText({ details, cycles, interrupted }: Journal): string {
  const device = probe.device();
  const lines = [
    `Labo PDF Lectio 0.3.1, audit final A, C, P (PDFium direct ${pdfium.version})`,
    `${device.maker} ${device.model}, Android ${device.android} (API ${device.api}), ${device.abi}, ${device.ramMb} Mo, extension Android ${device.extension}`,
    device.build,
  ];
  if (details) {
    lines.push('', '== Réglages, 480 points : temps en ms / % différent de C / % différent du réglage complet');
    for (const { document, rows } of details.settings) {
      lines.push(`${document} : ${rows.map((row) => `${row.name} ${row.ms} / ${row.withC} / ${row.withComplete}`).join(' ; ')}`);
    }
    lines.push('', '== Nature des écarts avec MuPDF, 1080 points : % écart / % lissage / zones (% de la page)');
    for (const { document, page, c, p } of details.explained) {
      const text = (value: typeof c) => `${value.pixels} / ${value.smoothing} / ${value.zones} (${value.inZones})`;
      lines.push(`${document}, page ${page} : C ${text(c)} ; P ${text(p)}`);
    }
    lines.push('', `== Cas réels : ${ways.join(' / ')}`);
    for (const { document, kind, column, seen } of details.cases) {
      lines.push(`${document.slice(6)} | ${kind} | ${column} : ${ways.map((way) => seen[way] ?? 'absent').join(' / ')}`);
    }
    lines.push('', '== Valeurs présentes que la page ne montre pas');
    for (const { document, values } of details.hidden) {
      lines.push(`${document} : ${values.length ? values.join(' ; ') : 'aucune'}`);
    }
    lines.push('', '== Temps par étape en ms, 1080 points', 'C : ouvrir + lire la page 1 ; PDFium : démarrer + ouvrir + préparer les champs');
    lines.push('page, C : lire + dessiner + libérer ; page, PDFium : lire + dessiner + champs + libérer');
    lines.push(`premier usage de PDFium : ${tenth(details.start[0]!)}, dont démarrage ${tenth(details.start[1]!)}`);
    for (const { document, engine, rounds, first } of details.phases) {
      const each = rounds[0]!.pages.map((_, index) => middle(rounds.map(({ pages }) => pages[index]!))).join(' | ');
      lines.push(
        `${document}, ${engine.toUpperCase()} : ouverture ${middle(rounds.map(({ open }) => open))} ; pages ${each} ; fermeture ${tenth(median(rounds.map(({ close }) => close)))} ; de rien à la page 1 dessinée puis fermée ${median(first)}`,
      );
    }
  }
  for (const { engine, start, passes, loops, missed, end } of Object.values(cycles)) {
    lines.push('', `== Cycle de vie, ${readers[engine]}`, `départ : ${line(start)}`);
    passes.forEach((states, index) =>
      states.forEach(({ name, state }) => lines.push(`passage ${index + 1}, ${name} : ${line(state)}`)),
    );
    loops.forEach((state, index) => lines.push(`sans affichage, ${(index + 1) * 440} miniatures : ${line(state)}`));
    lines.push(`après 60 s : ${line(end)}`, `anomalies : ${missed.length ? missed.join(' ; ') : 'aucune'}`);
  }
  for (const { id, exit } of interrupted) lines.push('', `étape interrompue : ${id}, ${JSON.stringify(exit)}`);
  return lines.join('\n');
}
