/**
 * Lectio runs at its own address or inside a page of claude.ai. Embedded, a page may neither start
 * a download nor be installed: the host saves its files and offers to share it.
 */
interface Downloads {
  save(file: { filename: string; data: string }): Promise<unknown>;
}

interface Host {
  use(name: 'downloads'): Promise<Downloads | null>;
}

export const embedded = window.top !== window;

/** "elsewhere": this application cannot save files, a browser can. */
export type Saved = 'saved' | 'declined' | 'elsewhere';

/** Hands a text file to the device, which asks where to keep it. */
export async function saveFile(name: string, text: string, type: string): Promise<Saved> {
  const host = (window as { claude?: Host }).claude;
  if (host) {
    try {
      const downloads = await host.use('downloads');
      if (!downloads) return 'elsewhere';
      await downloads.save({ filename: name, data: text });
      return 'saved';
    } catch (error) {
      // "rate_limited": the question is already on the screen.
      const code = (error as { code?: string }).code ?? '';
      return ['declined', 'rate_limited'].includes(code) ? 'declined' : 'elsewhere';
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
