import { gunzipSync } from 'fflate';

import type { EngineFiles } from './files';
import { evenLight, inkIn, isBlank, slopeOf, toGrey } from './image';
import { nothing, readLines, type PageText } from './lines';
import type { Core, Recognition, StartCore } from './tesseract';

export type PageImage = ImageBitmap | ImageData;
export type Question = { start: EngineFiles } | { page: PageImage };
export type Answer = { started: true } | { text: PageText } | { failed: string };

const scripts: Record<'simd' | 'plain', () => Promise<{ default: StartCore }>> = {
  simd: () => import('tesseract.js-core/tesseract-core-simd-lstm.js'),
  plain: () => import('tesseract.js-core/tesseract-core-lstm.js'),
};

let core: Core;
let recognition: Recognition;

/** Some servers have already unpacked the files they send. */
function unpack(file: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(file);
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
}

async function start({ simd, program, language, letters }: EngineFiles): Promise<Answer> {
  const { default: startCore } = await scripts[simd ? 'simd' : 'plain']();
  const quiet = () => undefined;
  core = await startCore({ wasmBinary: unpack(program), print: quiet, printErr: quiet });
  core.FS.writeFile(`${language}.traineddata`, unpack(letters));
  recognition = new core.TessBaseAPI();
  if (recognition.Init(null, language, 1) !== 0) throw new Error('The language could not be loaded');
  // Finds the columns and the lines by itself.
  recognition.SetVariable('tessedit_pageseg_mode', '3');
  return { started: true };
}

function pixelsOf(image: PageImage): ImageData {
  if ('data' in image) return image;
  const { width, height } = image;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  image.close();
  const pixels = context.getImageData(0, 0, width, height);
  // Gives its memory back at once: a book has hundreds of pages.
  canvas.width = 0;
  return pixels;
}

function readPage(image: PageImage): Answer {
  const { data, width, height } = pixelsOf(image);
  const page = evenLight(toGrey(data, width, height));
  if (isBlank(page)) return { text: nothing };
  const slope = slopeOf(page);
  // The simplest image file there is: a line of text, then the grey levels.
  const head = new TextEncoder().encode(`P5 ${width} ${height} 255\n`);
  const file = new Uint8Array(head.length + page.data.length);
  file.set(head);
  file.set(page.data, head.length);
  core.FS.writeFile('/input', file);
  if (recognition.SetImageFile(1, (-slope * Math.PI) / 180) === 1) throw new Error('The page could not be read');
  recognition.Recognize(null);
  const results = recognition.GetIterator();
  const text = readLines(results, (box) => inkIn(page, slope, box));
  core.destroy(results);
  return { text };
}

self.onmessage = async ({ data }: MessageEvent<Question>) => {
  let answer: Answer;
  try {
    answer = 'start' in data ? await start(data.start) : readPage(data.page);
  } catch (error) {
    answer = { failed: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(answer);
};
