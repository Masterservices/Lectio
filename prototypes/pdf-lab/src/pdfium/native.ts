import { requireNativeModule, requireNativeView } from 'expo';
import type { NativeSyntheticEvent, StyleProp, ViewStyle } from 'react-native';

/** C and P can draw without a screen. A cannot: its package only offers a view. */
export type Headless = 'c' | 'p';
export type Mode = 'normal' | 'print' | 'plain';

export interface PixelComparison {
  pixels: number;
  cells: number;
  mean: number;
  top: number;
  width: number;
  page: string;
  map: string;
  reference: string;
}

export interface Usage {
  samples: number;
  average: number;
  peak: number;
  nativePeak: number;
}

export interface Sweep {
  pages: number;
  failures: string[];
  ms: number;
  slowest: number;
}

interface LabPdfium {
  version: string;
  save(key: string, value: string): boolean;
  load(key: string): string | null;
  prepareDocuments(): Promise<Record<string, string>>;
  info(path: string): Promise<{ pages: number; ratio: number }>;
  close(): Promise<void>;
  /** Documents, form environments and pages still open. */
  counters(): Promise<number[]>;
  draw(engine: Headless, path: string, index: number, width: number, mode: Mode, name: string): Promise<string>;
  time(engine: Headless, path: string, pages: number[], width: number): Promise<{ open: number; pages: number[] }>;
  sweep(engine: Headless, path: string, width: number): Promise<Sweep>;
  thumbnailCycle(engine: Headless, sources: string[], width: number): Promise<number>;
  bitmapsAlive(): number;
  startSampling(): void;
  stopSampling(): Usage;
  capture(name: string): Promise<string>;
  compare(path: string, reference: string, name: string): Promise<PixelComparison>;
}

export const pdfium = requireNativeModule<LabPdfium>('LabPdfium');

export const PdfiumPageView = requireNativeView<{
  source: string;
  page: number;
  style?: StyleProp<ViewStyle>;
  onRenderError?: (event: NativeSyntheticEvent<{ code: string; page: number }>) => void;
}>('LabPdfium');
