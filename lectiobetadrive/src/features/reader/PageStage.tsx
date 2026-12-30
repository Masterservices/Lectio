import { Image } from 'lucide-react';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import type { Prefs } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { splitStart } from '@/core/pivot';
import { splitWords } from '@/core/tokenize';
import type { Block } from '@/core/types';

import { lensLine } from './LineGlass';
import { PageGuide, type GuideLook } from './PageGuide';
import { Passage } from './Passage';
import { useEngine, useModel } from './useEngine';
import { useShape } from './useShape';

import './stages.css';

const lineHeights: Record<Prefs['spacing'], number> = { compact: 1.5, normal: 1.72, airy: 2 };

/** Only the text around the current place is drawn: some books have thousands of paragraphs. */
interface Range {
  blocks: Block[];
  from: number;
  to: number;
}

function extend(blocks: Block[], from: number, step: 1 | -1, characters: number): number {
  let at = from;
  let left = characters;
  while (at + step >= 0 && at + step <= blocks.length && left > 0) {
    at += step;
    left -= 80 + (blocks[at]?.text.length ?? 0);
  }
  return Math.min(Math.max(at, 0), blocks.length);
}

const around = (blocks: Block[], block: number): Range => ({
  blocks,
  from: extend(blocks, block, -1, 2500),
  to: extend(blocks, block, 1, 9000),
});

/** What follows the reading: a point, the phrase lit up, or a highlighter under the finger. */
export const guides: Record<'classic' | 'groups' | 'finger' | 'lens', GuideLook['guide']> = {
  classic: 'point',
  groups: 'phrase',
  finger: 'marker',
  lens: 'lens',
};

interface Props {
  engine: ReadingEngine;
  guide: GuideLook['guide'];
  textSize: number;
  spacing: Prefs['spacing'];
  pivot: boolean;
  trail: boolean;
  /** Lines read before the text moves up. */
  rise: 1 | 3;
  marker: Prefs['marker'];
  lensPower: number;
  wordStarts: boolean;
  gradient: boolean;
  spotlight: boolean;
  /** Colours of the gradient, which depend on the paper. */
  colors: string;
}

export function PageStage(props: Props) {
  const { engine, guide, textSize, spacing, pivot, trail, rise, marker, lensPower, wordStarts, gradient, spotlight, colors } = props;
  const model = useModel(engine);
  const block = useEngine(engine, (e) => e.block);
  const moving = useEngine(engine, (e) => e.playing || e.led);
  const furniture = useMemo(() => model.blocks.some((b, i) => b.kind === 'furniture' && model.blockStart[i] !== model.blockStart[i + 1]), [model]);

  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const drawing = useRef<PageGuide | null>(null);
  const shape = useShape(scroller);
  const [range, setRange] = useState(() => around(model.blocks, block));
  const comfortable = Math.round(textSize * lineHeights[spacing] * (model.direction === 'rtl' ? 1.12 : 1));
  const lens = guide === 'lens' ? lensPower : 1;
  // Arabic letters are drawn a little larger.
  const lineHeight = lens > 1 ? Math.max(comfortable, lensLine(textSize * (model.direction === 'rtl' ? 1.2 : 1), lens)) : comfortable;

  // The text has changed, or the current place left the drawn part, or has gone far down in it.
  if (range.blocks !== model.blocks || block < range.from || block >= range.to || (moving && block - range.from > 90)) {
    setRange(around(model.blocks, block));
  }

  useLayoutEffect(() => {
    const parts = { view: scroller.current!, page: page.current!, under: under.current!, over: over.current! };
    drawing.current = new PageGuide(engine, parts);
    return () => drawing.current?.destroy();
  }, [engine]);

  useLayoutEffect(() => {
    const point = guide !== 'phrase' || pivot;
    const letters = [shape, textSize, wordStarts, furniture, gradient, colors].join();
    drawing.current!.layout({ guide, point, trail: trail && point, rise, spotlight, lens, pitch: lineHeight, letters });
  }, [engine, guide, pivot, trail, rise, spotlight, lens, lineHeight, range, shape, textSize, wordStarts, furniture, gradient, colors]);

  const grow = () => {
    const view = scroller.current!;
    if (view.scrollTop + view.clientHeight > view.scrollHeight - 1600 && range.to < model.blocks.length) {
      setRange({ ...range, to: extend(model.blocks, range.to, 1, 7000) });
    } else if (view.scrollTop < 700 && range.from > 0 && !moving) {
      setRange({ ...range, from: extend(model.blocks, range.from, -1, 6000) });
    }
  };

  const blocks: ReactNode[] = [];
  for (let i = range.from; i < range.to; i += 1) {
    const source = range.blocks[i]!;
    if (source.kind === 'furniture' && !furniture) continue;
    blocks.push(<BlockView key={i} index={i} block={source} wordStarts={wordStarts} />);
  }

  const style = { '--text-size': `${textSize}px`, '--line-height': `${lineHeight}px`, '--gradient': colors } as CSSProperties;
  return (
    <div ref={scroller} className="page-scroller" onScroll={grow} style={style} tabIndex={-1}>
      <div
        ref={page}
        className={`flow ${gradient ? 'gradient' : ''}`}
        data-marker={marker}
        dir={model.direction}
        lang={model.language === 'other' ? undefined : model.language}
      >
        {/* The guide draws in these two layers. */}
        <div ref={under} className="marks" aria-hidden="true" />
        {guide !== 'marker' && <Passage engine={engine} layout={[range.from, range.to, shape, textSize, lineHeight, wordStarts, furniture].join()} />}
        {blocks}
        <div ref={over} className="marks over" aria-hidden="true" />
      </div>
    </div>
  );
}

/** The text of a block. For running text, the content must stay equal to `block.text`. */
const BlockView = memo(function BlockView({ index, block, wordStarts }: { index: number; block: Block; wordStarts: boolean }) {
  const text = useCallback(() => (wordStarts ? emphasize(block.text) : block.text), [block, wordStarts]);
  const shared = { 'data-block': index };
  switch (block.kind) {
    case 'heading': {
      const Tag = block.level === 1 ? 'h2' : 'h3';
      return (
        <Tag {...shared} className={`level-${block.level ?? 1}`}>
          {block.text}
        </Tag>
      );
    }
    case 'table':
      return (
        <div {...shared} className="block-table">
          <table>
            <tbody>
              {block.text.split('\n').map((row, i) => (
                <tr key={i}>
                  {row.split(' | ').map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'code':
      return (
        <pre {...shared} dir="ltr">
          {block.text}
        </pre>
      );
    case 'figure':
      return (
        <figure {...shared}>
          <Image size={20} aria-hidden="true" />
          <figcaption>{block.text}</figcaption>
        </figure>
      );
    default:
      return (
        <p {...shared} className={`block-${block.kind}`}>
          {text()}
        </p>
      );
  }
});

function emphasize(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const span of splitWords(text)) {
    const [lead, start] = splitStart(text.slice(span.start, span.end), 0.5);
    const from = span.start + lead.length;
    if (from > at) out.push(text.slice(at, from));
    if (start) out.push(<b key={from}>{start}</b>);
    at = from + start.length;
  }
  out.push(text.slice(at));
  return out;
}

