import arabic from '@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz?url';
import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import french from '@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz?url';
import german from '@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz?url';
import russian from '@tesseract.js-data/rus/4.0.0_best_int/rus.traineddata.gz?url';
import plain from 'tesseract.js-core/tesseract-core-lstm.wasm?gz';
import simd from 'tesseract.js-core/tesseract-core-simd-lstm.wasm?gz';

import type { TextLanguage } from '@/core/types';

/** The languages the engine can read. */
export type ScanLanguage = Exclude<TextLanguage, 'other'>;

/** What the engine calls each language, its file, and the size of the download, in megabytes. */
const letters: Record<ScanLanguage, { code: string; address: string; size: number }> = {
  fr: { code: 'fra', address: french, size: 0.7 },
  en: { code: 'eng', address: english, size: 3 },
  ar: { code: 'ara', address: arabic, size: 1.7 },
  ru: { code: 'rus', address: russian, size: 2.7 },
  de: { code: 'deu', address: german, size: 1.3 },
};
const programSize = 1.1;

/** Kept apart from the files of the application, which change with every version. */
const cacheName = 'ocr-files';

/** The files the engine needs, as downloaded. */
export interface EngineFiles {
  simd: boolean;
  program: ArrayBuffer;
  language: string;
  letters: ArrayBuffer;
}

/** Vector instructions make the engine more than twice as fast. Phones since about 2015 have them. */
const hasSimd = () =>
  WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));

const program = () => (hasSimd() ? simd : plain);

/** Only secure addresses have a place to keep files, and private windows can refuse it. */
const openCache = () => (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(cacheName).catch(() => null));

/** Megabytes still to download before reading scans in this language. */
export async function downloadSize(language: ScanLanguage): Promise<number> {
  const cache = await openCache();
  const missing = async (address: string, size: number) => ((await cache?.match(address)) ? 0 : size);
  return (await missing(program(), programSize)) + (await missing(letters[language].address, letters[language].size));
}

/** Gets the files, from the device after the first time. `progress` goes from 0 to 1. */
export async function engineFiles(language: ScanLanguage, progress: (value: number) => void, signal: AbortSignal): Promise<EngineFiles> {
  const cache = await openCache();
  const { code, address, size } = letters[language];
  const received = [0, 0];
  const report = () => progress(Math.min((received[0]! + received[1]!) / 1e6 / (programSize + size), 1));
  const get = async (from: string, index: 0 | 1) => {
    const saved = await cache?.match(from);
    if (saved) return saved.arrayBuffer();
    const file = await download(from, signal, (bytes) => {
      received[index] = bytes;
      report();
    });
    await cache?.put(from, new Response(file)).catch(() => undefined);
    return file;
  };
  const [programFile, lettersFile] = await Promise.all([get(program(), 0), get(address, 1)]);
  void forgetOlder(cache);
  return { simd: hasSimd(), program: programFile, language: code, letters: lettersFile };
}

async function download(address: string, signal: AbortSignal, progress: (bytes: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(address, { signal });
  if (!response.ok) throw new Error(`${response.status} for ${address}`);
  if (!response.body) return response.arrayBuffer();
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    progress(size);
  }
  const file = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file.buffer;
}

/** Another version of the engine has other addresses: the files of the previous one are useless. */
async function forgetOlder(cache: Cache | null) {
  const known = new Set([simd, plain, ...Object.values(letters).map(({ address }) => address)].map((address) => new URL(address, location.href).href));
  for (const request of (await cache?.keys()) ?? []) if (!known.has(request.url)) await cache?.delete(request);
}
