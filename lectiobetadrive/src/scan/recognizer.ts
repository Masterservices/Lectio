import type { Answer, PageImage, Question } from './engine.worker';
import type { EngineFiles } from './files';
import { nothing, type PageText } from './lines';

/** A page that takes longer than this, in ms, is given up: the engine is lost in a drawing. */
const TOO_LONG = 150_000;

/** Recognises the text of pages, several at a time when the device is up to it. */
export interface Recognizer {
  /** Pages that can be read at the same time. */
  readonly seats: number;
  /** The text of a page, or null when it could not be read. The image cannot be used any more. */
  read: (image: PageImage) => Promise<PageText | null>;
  close: () => void;
}

/** Two engines share the work on devices that keep enough power for everything else. */
function seatsFor(): number {
  const { hardwareConcurrency = 2, deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  return hardwareConcurrency >= 6 && deviceMemory >= 4 ? 2 : 1;
}

export async function startRecognizer(files: EngineFiles): Promise<Recognizer> {
  const seats = seatsFor();
  const first = await startEngine(files);
  const free: (Engine | null)[] = [first, ...Array.from({ length: seats - 1 }, () => null)];
  const queue: ((engine: Engine | null) => void)[] = [];
  let closed = false;
  const all = new Set<Engine>([first]);

  const take = () => (free.length > 0 ? Promise.resolve(free.pop()!) : new Promise<Engine | null>((resolve) => queue.push(resolve)));
  const giveBack = (engine: Engine | null) => {
    const next = queue.shift();
    if (next) next(engine);
    else free.push(engine);
  };

  return {
    seats,
    async read(image) {
      let engine = await take();
      try {
        if (closed) return null;
        if (!engine) all.add((engine = await startEngine(files)));
        return await engine.ask(image);
      } catch {
        // After an error, an engine is in an unknown state: the next page gets another one.
        if (engine) all.delete(engine);
        engine?.close();
        engine = null;
        return null;
      } finally {
        giveBack(engine);
      }
    },
    close() {
      closed = true;
      for (const engine of all) engine.close();
      all.clear();
    },
  };
}

interface Engine {
  ask: (image: PageImage) => Promise<PageText>;
  close: () => void;
}

async function startEngine(files: EngineFiles): Promise<Engine> {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  let answer: { resolve: (value: Answer) => void; reject: (error: unknown) => void } | null = null;
  worker.onmessage = ({ data }: MessageEvent<Answer>) => answer?.resolve(data);
  worker.onerror = (event) => answer?.reject(new Error(event.message || 'The engine could not start'));

  const send = async (question: Question, transfer: Transferable[] = []) => {
    let late: number | undefined;
    try {
      const reply = await new Promise<Answer>((resolve, reject) => {
        answer = { resolve, reject };
        late = window.setTimeout(() => reject(new Error('Too long')), TOO_LONG);
        worker.postMessage(question, transfer);
      });
      if ('failed' in reply) throw new Error(reply.failed);
      return reply;
    } finally {
      window.clearTimeout(late);
      answer = null;
    }
  };

  const close = () => {
    answer?.reject(new Error('Closed'));
    worker.terminate();
  };
  try {
    await send({ start: files });
  } catch (error) {
    close();
    throw error;
  }
  return {
    async ask(image) {
      const reply = await send({ page: image }, 'data' in image ? [image.data.buffer] : [image]);
      return 'text' in reply ? reply.text : nothing;
    },
    close,
  };
}
