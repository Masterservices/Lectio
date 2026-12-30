import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';

import type { EngineHandle } from '../engines';
import { SafePageView, safe } from './native';

interface ReaderProps {
  ref?: Ref<EngineHandle>;
  source: string;
  onReady: (pages: number) => void;
  onError: (message: string) => void;
}

const fill = { flex: 1, backgroundColor: '#FFFFFF' } as const;
const gap = 8;

/** The list of PdfiumReader, copied so that direct PDFium stays the reference. Only the engine differs. */
export function SafeReader({ ref, source, onReady, onError }: ReaderProps) {
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<number>>(null);
  const [info, setInfo] = useState<{ pages: number; ratio: number } | null>(null);
  const report = useRef({ onReady, onError });
  useEffect(() => {
    report.current = { onReady, onError };
  });
  useImperativeHandle(
    ref,
    () => ({ jump: (page) => list.current?.scrollToIndex({ index: page - 1, animated: false }) }),
    [],
  );

  useEffect(() => {
    let active = true;
    safe.info(source).then(
      (value) => {
        if (!active) return;
        setInfo(value);
        report.current.onReady(value.pages);
      },
      (error) => active && report.current.onError(error.code ?? String(error)),
    );
    return () => {
      active = false;
      void safe.close();
    };
  }, [source]);

  if (!info) return <View style={fill} />;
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
      renderItem={({ item }) => (
        <SafePageView
          source={source}
          page={item}
          style={{ width, height, marginBottom: gap }}
          onRenderError={(event) => report.current.onError(event.nativeEvent.code)}
        />
      )}
    />
  );
}
