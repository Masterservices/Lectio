import { requireNativeModule, requireNativeView } from 'expo';
import type { NativeSyntheticEvent, StyleProp, ViewStyle } from 'react-native';

export interface MonitorResult {
  ms: number;
  frames: number;
  late: number;
  worstMs: number;
  frozenMs: number;
  peakMb: number;
  samples: number;
  blank: number;
}

export interface Device {
  maker: string;
  model: string;
  android: string;
  api: number;
  build: string;
  abi: string;
  ramMb: number;
  heapMb: number;
}

interface LabProbe {
  now(): number;
  log(text: string): void;
  save(key: string, value: string): boolean;
  load(key: string): string | null;
  device(): Device;
  prepareDocuments(): Promise<Record<string, string>>;
  memory(): Promise<number>;
  awaitPage(page: number, timeout: number): Promise<number | null>;
  visiblePages(): Promise<number[]>;
  startMonitor(watchBlank: boolean): Promise<void>;
  stopMonitor(): Promise<MonitorResult>;
  swipe(up: boolean): Promise<void>;
  platformInfo(path: string): Promise<{ pages: number; ratio: number }>;
  platformThumbnail(path: string, index: number, width: number): Promise<string>;
  platformClose(): Promise<void>;
  pdfiumThumbnail(path: string, index: number, width: number): Promise<string>;
  inspectImage(
    path: string,
  ): Promise<{ width: number; height: number; blank: boolean; page: number | null }>;
}

export const probe = requireNativeModule<LabProbe>('LabProbe');

export const LabPageView = requireNativeView<{
  source: string;
  page: number;
  style?: StyleProp<ViewStyle>;
  onRenderError?: (event: NativeSyntheticEvent<{ code: string; page: number }>) => void;
}>('LabProbe');
