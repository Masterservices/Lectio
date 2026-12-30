import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));

/** Fonts and image decoders that PDF.js loads on demand, with their licences. */
function files(): string[] {
  const all = (folder: string, keep: RegExp) =>
    readdirSync(join(root, folder)).filter((name) => keep.test(name)).map((name) => `${folder}/${name}`);
  return [
    ...all('standard_fonts', /./),
    ...all('wasm', /^(jbig2|openjpeg|qcms|LICENSE_(PDFJS_)?(JBIG2|OPENJPEG|QCMS))/),
  ];
}

export function pdfjsFiles(): Plugin {
  return {
    name: 'pdfjs-files',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use('/pdfjs', (request, response, next) => {
        const path = decodeURIComponent((request.url ?? '').split('?')[0]!.slice(1));
        if (!files().includes(path)) return next();
        if (path.endsWith('.wasm')) response.setHeader('Content-Type', 'application/wasm');
        createReadStream(join(root, path)).pipe(response);
      });
    },
    generateBundle(_, bundle) {
      for (const path of files()) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${path}`, source: readFileSync(join(root, path)) });
      }
      // Vite drops the exports of a worker. A browser without module workers imports this file on the page and needs one.
      const worker = Object.values(bundle).find(({ fileName }) => /\bpdfWorker-.*\.js$/.test(fileName));
      if (worker?.type !== 'asset') throw new Error('The PDF worker is missing');
      worker.source = `${String(worker.source)}\nexport const { WorkerMessageHandler } = globalThis.pdfjsWorker;\n`;
    },
  };
}
