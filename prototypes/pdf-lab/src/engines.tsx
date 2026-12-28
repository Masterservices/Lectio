import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';
import Pdf, { type PdfRef } from 'react-native-pdf';
import PdfRendererView, { type PdfRendererViewRefType } from 'react-native-pdf-renderer';
import PdfThumbnail from 'react-native-pdf-thumbnail';

import { LabPageView, probe } from './probe';

export type EngineId = 'a' | 'b' | 'c';

export const engines: Record<EngineId, { name: string; detail: string }> = {
  a: { name: 'A. pdf-renderer', detail: 'react-native-pdf-renderer 3.2.0, moteur Android' },
  b: { name: 'B. react-native-pdf', detail: 'react-native-pdf 7.0.5, moteur PDFium embarqué' },
  c: { name: 'C. module Lectio', detail: 'module minimal écrit pour l’essai, moteur Android' },
};

export interface EngineHandle {
  /** `page` starts at 1. */
  jump: (page: number) => void;
}

interface EngineProps {
  ref?: Ref<EngineHandle>;
  source: string;
  onReady: (pages: number) => void;
  onPage?: (page: number, pages: number) => void;
  onError: (message: string) => void;
}

const fill = { flex: 1, backgroundColor: '#FFFFFF' } as const;

function EngineA({ ref, source, onReady, onPage, onError }: EngineProps) {
  const view = useRef<PdfRendererViewRefType>(null);
  const ready = useRef(false);
  useImperativeHandle(ref, () => ({ jump: (page) => view.current?.scrollToIndex(page - 1) }), []);
  return (
    <PdfRendererView
      ref={view}
      style={fill}
      source={`file://${source}`}
      distanceBetweenPages={8}
      onPageChange={(page, pages) => {
        if (!ready.current) {
          ready.current = true;
          onReady(pages);
        }
        onPage?.(page + 1, pages);
      }}
      onError={(event) => onError(event.reason)}
    />
  );
}

function EngineB({ ref, source, onReady, onPage, onError }: EngineProps) {
  const view = useRef<PdfRef>(null);
  useImperativeHandle(ref, () => ({ jump: (page) => view.current?.setPage(page) }), []);
  return (
    <Pdf
      ref={view as never}
      style={fill}
      source={{ uri: `file://${source}` }}
      fitPolicy={0}
      spacing={8}
      onLoadComplete={(pages) => onReady(pages)}
      onPageChanged={(page, pages) => onPage?.(page, pages)}
      onError={(error) => onError(String((error as Error)?.message ?? error))}
    />
  );
}

const gap = 8;

function EngineC({ ref, source, onReady, onPage, onError }: EngineProps) {
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<number>>(null);
  const [info, setInfo] = useState<{ pages: number; ratio: number } | null>(null);
  const report = useRef({ onReady, onPage, onError });
  useEffect(() => {
    report.current = { onReady, onPage, onError };
  });
  useImperativeHandle(
    ref,
    () => ({ jump: (page) => list.current?.scrollToIndex({ index: page - 1, animated: false }) }),
    [],
  );

  useEffect(() => {
    let active = true;
    probe.platformInfo(source).then(
      (value) => {
        if (!active) return;
        setInfo(value);
        report.current.onReady(value.pages);
      },
      (error) => active && report.current.onError(error.code ?? String(error)),
    );
    return () => {
      active = false;
      void probe.platformClose();
    };
  }, [source]);

  if (!info) return <View style={fill} />;
  // Limit of the prototype: every page gets the space of page 1, and there is no pinch zoom.
  const height = Math.round(width * info.ratio);
  return (
    <FlatList
      ref={list}
      style={fill}
      data={Array.from({ length: info.pages }, (_, index) => index)}
      keyExtractor={String}
      getItemLayout={(_, index) => ({ length: height + gap, offset: (height + gap) * index, index })}
      windowSize={3}
      initialNumToRender={1}
      maxToRenderPerBatch={2}
      onScroll={(event) => {
        const offset = event.nativeEvent.contentOffset.y + height / 2;
        onPage?.(Math.min(info.pages, Math.floor(offset / (height + gap)) + 1), info.pages);
      }}
      renderItem={({ item }) => (
        <LabPageView
          source={source}
          page={item}
          style={{ width, height, marginBottom: gap }}
          onRenderError={(event) => report.current.onError(event.nativeEvent.code)}
        />
      )}
    />
  );
}

export function EngineView({ engine, ...props }: EngineProps & { engine: EngineId }) {
  if (engine === 'a') return <EngineA {...props} />;
  if (engine === 'b') return <EngineB {...props} />;
  return <EngineC {...props} />;
}

export type ThumbnailMethod = 'paquet' | 'android' | 'pdfium';

/** Each returns the path of a JPEG no wider than `width`. `page` starts at 1. */
export const thumbnailers: Record<
  ThumbnailMethod,
  (path: string, page: number, width: number) => Promise<string>
> = {
  /** react-native-pdf-thumbnail 2.0.0 */
  paquet: async (path, page, width) =>
    (await PdfThumbnail.generate(path, page - 1, { quality: 80, maxWidth: width })).uri,
  /** The engine of candidates A and C, without the package. */
  android: (path, page, width) => probe.platformThumbnail(path, page - 1, width),
  /** The engine of candidate B, called directly. */
  pdfium: (path, page, width) => probe.pdfiumThumbnail(path, page - 1, width),
};
