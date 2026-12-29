import { requireNativeModule } from 'expo';

import type { Headless } from '../pdfium/native';

export interface Setting {
  name: string;
  ms: number;
  /** Percentage of pixels that differ, however little. */
  withC: number;
  withComplete: number;
}

/** PDFium: start, file, fields; then for each page: reading, drawing, fields, release.
 * C: file, page 1 read for its shape; then for each page: reading, drawing, release. */
export interface Phases {
  open: number[];
  pages: number[][];
  close: number;
}

export interface Explanation {
  pixels: number;
  smoothing: number;
  zones: number;
  inZones: number;
}

export interface State {
  total: number;
  /** Native memory in use once the free part has been given back. This is the one to trust. */
  usedKb: number;
  purged: boolean;
  /** Android's own counter, unreliable on Android 12. */
  nativeKb: number;
  javaKb: number;
  files: number;
  /** PDFium only: images made and still alive; documents, field environments and pages still open. */
  made?: number;
  alive?: number;
  open?: number[];
}

interface LabFinal {
  save(key: string, value: string): boolean;
  load(key: string): string | null;
  settings(path: string, index: number, width: number): Promise<Setting[]>;
  phases(engine: Headless, path: string, pages: number[], width: number): Promise<Phases>;
  firstPage(engine: Headless, path: string, width: number): Promise<number>;
  /** First use in this process: everything, then the start of the library alone. */
  start(path: string): Promise<number[]>;
  hiddenValues(path: string, index: number): Promise<string[]>;
  explain(path: string, reference: string): Promise<Explanation>;
  state(direct: boolean): Promise<State>;
}

export const final = requireNativeModule<LabFinal>('LabFinal');
