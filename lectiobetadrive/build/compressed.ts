import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/**
 * `import address from 'some/file.wasm?gz'`: the file is put online compressed, since few servers
 * compress WebAssembly by themselves. In development its address is the one of the original file.
 */
export function compressed(): Plugin {
  let building = false;
  return {
    name: 'compressed',
    enforce: 'pre',
    configResolved({ command }) {
      building = command === 'build';
    },
    async resolveId(source, importer) {
      if (!source.endsWith('?gz')) return null;
      const file = await this.resolve(source.slice(0, -'?gz'.length), importer, { skipSelf: true });
      return file && `${file.id}?gz`;
    },
    load(id) {
      if (!id.endsWith('?gz')) return null;
      const path = id.slice(0, -'?gz'.length);
      if (!building) return `export { default } from ${JSON.stringify(`${path}?url`)};`;
      const source = gzipSync(readFileSync(path), { level: 9 });
      return `export default import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: `${basename(path)}.gz`, source })};`;
    },
  };
}
