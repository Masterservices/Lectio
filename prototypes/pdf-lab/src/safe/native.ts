import { requireNativeModule, requireNativeView } from 'expo';
import type { NativeSyntheticEvent, StyleProp, ViewStyle } from 'react-native';

interface LabSafe {
  limitMs: number;
  save(key: string, value: string): boolean;
  load(key: string): string | null;
  prepareDocuments(): Promise<Record<string, string>>;
  /** Always a new process. In ms: getting it, then starting PDFium in it. */
  start(): Promise<number[]>;
  info(path: string): Promise<{ pages: number; ratio: number }>;
  close(): Promise<void>;
  /** For the tests: notes in the journal of Android each pause of the main thread. */
  watchMain(): void;
  /** What the isolated process can still do, tried from inside. */
  limits(path: string): Promise<string[]>;
  draw(path: string, index: number, width: number, name: string): Promise<string>;
  firstPage(path: string, width: number): Promise<number>;
  /** For each page: whole time, then the part spent by PDFium. */
  pages(path: string, pages: number[], width: number): Promise<number[][]>;
  /** Percentage of pixels that are not exactly those of direct PDFium. */
  different(path: string, index: number, width: number): Promise<number>;
  /** Coloured pixels in each band of an image. A band is given as fractions of the height. */
  ink(path: string, bands: number[][]): Promise<number[]>;
  trap(trap: string, other: string, limit: number): Promise<{ code: string; lost: number; again: number }>;
  crash(path: string): Promise<{ code: string; again: number }>;
  trapPlatform(path: string, seconds: number): Promise<{ answer: string; ms: number }>;
  thumbnailCycle(sources: string[], width: number): Promise<void>;
  /** service: process number, total MB, native KB, documents, fields and pages open. */
  state(): Promise<{ made: number; alive: number; service: number[] }>;
}

export const safe = requireNativeModule<LabSafe>('LabSafe');

export const SafePageView = requireNativeView<{
  source: string;
  page: number;
  style?: StyleProp<ViewStyle>;
  /** again: the page is asked for once more by itself. Otherwise the page shows the error. */
  onRenderError?: (event: NativeSyntheticEvent<{ code: string; page: number; again: boolean }>) => void;
  onRecovered?: (event: NativeSyntheticEvent<{ page: number }>) => void;
}>('LabSafe');
