/** The part of Tesseract that Lectio uses, as compiled for the browser by tesseract.js-core. */
export type StartCore = (options: { wasmBinary: Uint8Array; print: () => void; printErr: () => void }) => Promise<Core>;

export interface Core {
  FS: { writeFile: (path: string, content: Uint8Array) => void };
  TessBaseAPI: new () => Recognition;
  /** Gives back the memory of something the engine has returned. */
  destroy: (item: Results) => void;
}

export interface Recognition {
  /** `engine` 1 is the neural network. Returns 0 when it is ready. */
  Init: (folder: null, language: string, engine: 1) => number;
  SetVariable: (name: string, value: string) => boolean;
  /** Takes the file "/input", turned by `angle` radians, clockwise. Returns 1 when it cannot be read. */
  SetImageFile: (orientation: 1, angle: number) => number;
  Recognize: (monitor: null) => number;
  GetIterator: () => Results;
}

/** What the engine calls a line, and a word. */
export const LINE = 2;
export const WORD = 3;
type Level = typeof LINE | typeof WORD;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Goes through what was found, in reading order. */
export interface Results {
  Begin: () => void;
  /** False after the last one. */
  Next: (level: Level) => boolean;
  /** True when there is nothing here. */
  Empty: (level: Level) => boolean;
  IsAtBeginningOf: (level: Level) => boolean;
  GetUTF8Text: (level: Level) => string;
  Confidence: (level: Level) => number;
  getBoundingBox: (level: Level) => Box;
  getBaseline: (level: Level) => Box;
  /** Heights of a line. What goes under the baseline is negative. */
  getRowAttributes: () => { row_height: number; ascenders: number; descenders: number };
}
