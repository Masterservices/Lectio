import { requireNativeModule, requireNativeView } from 'expo';
import type { NativeSyntheticEvent, StyleProp, ViewStyle } from 'react-native';

/** In MB, for this application's process only. `files` and `pdfs` are counts of open files. */
export type Memory = Record<
  | 'total'
  | 'java'
  | 'native'
  | 'graphics'
  | 'code'
  | 'other'
  | 'system'
  | 'nativeUsed'
  | 'files'
  | 'pdfs',
  number
>;

export interface Exit {
  reason: string;
  description: string | null;
  pssMb: number;
}

export interface Comparison {
  difference: number;
  zones: { ok: boolean; color: number; ink: number }[];
  size: string;
  reference: string;
}

interface LabProbe {
  now(): number;
  log(text: string): void;
  save(key: string, value: string): boolean;
  load(key: string): string | null;
  markUsed(): void;
  process(): { pid: number; used: boolean; startedAgoMs: number };
  device(): { maker: string; model: string; android: string; api: number; build: string; abi: string; ramMb: number; extension: number };
  exitOf(pid: number): Exit | null;
  prepareDocuments(): Promise<Record<string, string>>;
  settledMemory(): Promise<Memory>;
  startSampling(): void;
  takePeaks(): Memory;
  stopSampling(): void;
  keepScreenOn(on: boolean): Promise<void>;
  visiblePages(): Promise<number[]>;
  platformInfo(path: string): Promise<{ pages: number; ratio: number }>;
  platformClose(): Promise<void>;
  thumbnail(
    path: string,
    index: number,
    width: number,
    mode: 'normal' | 'print' | 'enriched',
    name: string,
  ): Promise<{ path: string; ms: number } | null>;
  compare(path: string, reference: string, boxes: number[][]): Promise<Comparison>;
  leave(seconds: number): Promise<void>;
}

export const probe = requireNativeModule<LabProbe>('LabProbe');

export const LabPageView = requireNativeView<{
  source: string;
  page: number;
  style?: StyleProp<ViewStyle>;
  onRenderError?: (event: NativeSyntheticEvent<{ code: string; page: number }>) => void;
}>('LabProbe');
