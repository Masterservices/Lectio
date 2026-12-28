import type { Result } from './steps';
import { probe } from './probe';

const show = (value: unknown) => (value === null || value === undefined ? '-' : String(value));

/** Short text the tester can send. It contains no file name and no document content. */
export function reportText(results: Result[], notes: string[]): string {
  const device = probe.device();
  const lines = results.map((result) => {
    const r = result as Record<string, any>;
    const head = `${r.ok ? 'OK ' : 'NON'} ${r.id}`;
    if (r.crash) return `${head} | l'application s'est fermée${r.phase ? ` (${r.phase})` : ''}`;
    if (r.thrown) return `${head} | ${r.thrown}`;
    if (r.id.startsWith('affichage')) {
      return `${head} | ouverture ${show(r.openMs)} ms, saut ${show(r.jumpMs)}/${show(r.jumpMax)} ms, manqués ${r.missed}, blocage max ${r.scrolling.worstMs} ms, retards ${r.scrolling.late}/${r.scrolling.frames}, vide ${r.scrolling.blank}/${r.scrolling.samples}, mémoire ${r.beforeMb}>${Math.max(r.jumping.peakMb, r.scrolling.peakMb)}>${r.afterMb} Mo${r.error ? `, ${r.error}` : ''}`;
    }
    if (r.id.startsWith('miniature')) {
      return `${head} | couverture ${show(r.coverMs)} ms, page ${r.eachMs} ms, blocage max ${r.monitor.worstMs} ms, mémoire ${r.beforeMb}>${r.monitor.peakMb} Mo, fausses ${r.wrong}`;
    }
    if (r.id.startsWith('endurance')) {
      return `${head} | échecs ${r.failed}, pages manquées ${r.missed}, blocage max ${r.monitor.worstMs} ms, mémoire ${r.beforeMb}>${r.middleMb}>${r.afterMb} Mo, pic ${r.monitor.peakMb}`;
    }
    if (r.id.startsWith('fermeture')) return `${head} | ${r.closed} fermetures`;
    const seen = r.visible ?? (r.image ? (r.image.blank ? 'blanche' : 'dessinée') : false);
    return `${head} | erreur ${show(r.error)}, page visible ${show(seen)}`;
  });
  return [
    'Labo PDF Lectio 0.1.0',
    `${device.maker} ${device.model}, Android ${device.android} (API ${device.api}), ${device.abi}, ${device.ramMb} Mo`,
    device.build,
    ...lines,
    ...notes,
  ].join('\n');
}
