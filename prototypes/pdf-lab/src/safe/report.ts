import type { LifeCycle } from '../final/tests';
import { pdfium } from '../pdfium/native';
import { median } from '../pdfium/report';
import { probe, type Exit } from '../probe';
import { safe } from './native';
import type { Isolation, SafeState } from './tests';

export interface Journal {
  isolation: Isolation | null;
  cycle: LifeCycle | null;
  platformTrap: { answer: string; ms: number } | null;
  interrupted: { id: string; exit: Exit | null }[];
}

const tenth = (value: number) => Math.round(value * 10) / 10;
const line = (state: SafeState) =>
  `application ${state.total} Mo (native ${state.usedKb} Ko), images ${state.alive} gardées sur ${state.made} ; processus isolé ${state.service[1]} Mo (native ${state.service[2]} Ko), documents ${state.service[3]}, champs ${state.service[4]}, pages ${state.service[5]} ; PDF ouverts ${state.files}`;

/** Short text the tester can send. It holds no document of theirs. */
export function safeText({ isolation, cycle, platformTrap, interrupted }: Journal): string {
  const device = probe.device();
  const lines = [
    `Labo PDF Lectio 0.3.3, essai PDFium isolé (PDFium ${pdfium.version}, limite ${safe.limitMs / 1000} s)`,
    `${device.maker} ${device.model}, Android ${device.android} (API ${device.api}), ${device.abi}, ${device.ramMb} Mo`,
    device.build,
  ];
  if (isolation) {
    const { starts, limits, answers, different, fonts, first, drawing, trap, screen, crashes, refused } = isolation;
    lines.push('', '== Processus isolé', `démarrage (processus + PDFium), ms : ${starts.map((row) => row.join(' + ')).join(' | ')}`, ...limits);
    const other = answers.filter(({ direct, isolated }) => direct !== isolated);
    lines.push('', '== Même réponse que PDFium direct', `${answers.length - other.length} documents sur ${answers.length}`);
    other.forEach(({ document, direct, isolated }) => lines.push(`${document} : direct ${direct}, isolé ${isolated}`));
    lines.push(`fichier absent : ${refused}`);
    lines.push('', '== Pixels différents de PDFium direct, %');
    different.forEach(({ document, page, percent }) => lines.push(`${document}, page ${page} : ${percent}`));
    lines.push('', '== Polices absentes du fichier : pixels de texte C / P / S');
    fonts.forEach(({ language, c, p, s }) => lines.push(`${language} : ${c} / ${p} / ${s}`));
    lines.push('', '== Du fichier fermé à la page 1 dessinée, ms : direct / isolé ; page seule : total, dont PDFium');
    first.forEach(({ document, p, s }, index) => {
      const rounds = drawing[index]!.rounds;
      lines.push(`${document} : ${tenth(median(p))} / ${tenth(median(s))} ; ${[0, 1].map((at) => tenth(median(rounds.map((row) => row[at]!)))).join(', dont ')}`);
    });
    lines.push('', '== Incidents provoqués');
    lines.push(`PDF piège sans affichage : ${trap.code} après ${Math.round(trap.lost)} ms, document suivant dessiné en ${Math.round(trap.again)} ms`);
    lines.push(`PDF piège à l’écran : ${screen.answer} après ${screen.ms} ms, plus longue pause de l’écran ${screen.longestPause} ms, ensuite ${screen.next}`);
    lines.push(`arrêts brutaux : ${crashes.map(({ code, again }) => `${code} ${Math.round(again)}`).join(' | ')} (ms pour redessiner)`);
  }
  if (platformTrap) lines.push('', `== PDF piège avec le moteur Android (C), dans l’application : ${platformTrap.answer}, ${Math.round(platformTrap.ms)} ms`);
  if (cycle) {
    const { start, passes, loops, missed, end } = cycle;
    lines.push('', '== Cycle de vie, PDFium isolé', `départ : ${line(start as SafeState)}`);
    passes.forEach((states, index) =>
      states.forEach(({ name, state }) => lines.push(`passage ${index + 1}, ${name} : ${line(state as SafeState)}`)),
    );
    loops.forEach((state, index) => lines.push(`sans affichage, ${(index + 1) * 440} miniatures : ${line(state as SafeState)}`));
    lines.push(`après 60 s : ${line(end as SafeState)}`, `anomalies : ${missed.length ? missed.join(' ; ') : 'aucune'}`);
  }
  for (const { id, exit } of interrupted) lines.push('', `étape interrompue : ${id}, ${JSON.stringify(exit)}`);
  return lines.join('\n');
}
