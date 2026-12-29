import { Image } from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import type { Prefs } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { splitStart } from '@/core/pivot';
import { splitWords } from '@/core/tokenize';
import type { Block } from '@/core/types';

import { wordLines, type LineBox } from './textRects';
import { calm, useEngine } from './useEngine';

import './stages.css';

const lineHeights: Record<Prefs['spacing'], number> = { compact: 1.5, normal: 1.72, airy: 2 };

/** Only the text around the current place is drawn: some books have thousands of paragraphs. */
interface Range {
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
  from: extend(blocks, block, -1, 2500),
  to: extend(blocks, block, 1, 9000),
});

interface Props {
  engine: ReadingEngine;
  /** A gliding point under the line, or the phrase lit up. */
  guide: 'point' | 'phrase';
  textSize: number;
  spacing: Prefs['spacing'];
  pivot: boolean;
  wordStarts: boolean;
  gradient: boolean;
  spotlight: boolean;
  /** Colours of the gradient, which depend on the paper. */
  colors: string;
}

export function PageStage(props: Props) {
  const { engine, guide, textSize, spacing, pivot, wordStarts, gradient, spotlight, colors } = props;
  const { model } = engine;
  const unit = useEngine(engine, (e) => e.unit);
  const playing = useEngine(engine, (e) => e.playing);
  const furniture = useMemo(() => model.blocks.some((b, i) => b.kind === 'furniture' && model.blockStart[i] !== model.blockStart[i + 1]), [model]);

  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const point = useRef<HTMLSpanElement>(null);
  const [range, setRange] = useState(() => around(model.blocks, engine.block));
  const [lines, setLines] = useState<LineBox[]>([]);
  const [size, setSize] = useState(0);
  const block = engine.block;

  // The current place left the drawn part: draw around it.
  if (block < range.from || block >= range.to) setRange(around(model.blocks, block));

  useEffect(() => {
    const element = page.current!;
    const observer = new ResizeObserver(() => setSize(element.clientWidth));
    observer.observe(element);
    const fonts = () => setSize((value) => value + 0.01);
    document.fonts?.addEventListener?.('loadingdone', fonts);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', fonts);
    };
  }, []);

  useLayoutEffect(() => {
    setLines(wordLines(page.current!, model, engine.units.start[unit]!, engine.units.start[unit + 1] ?? model.words.length));
  }, [engine, model, unit, range, size, textSize, spacing, wordStarts, furniture]);

  const settled = useRef(false);
  const top = lines[0]?.top;
  const bottom = lines[lines.length - 1]?.bottom;

  // Keeps the current line in the upper half of the screen, by whole jumps rather than by
  // constant scrolling: a page that never stops moving is hard to read.
  useEffect(() => {
    const view = scroller.current!;
    if (top === undefined || bottom === undefined) return;
    const { paddingTop, paddingBottom } = getComputedStyle(view);
    const [above, below] = [parseFloat(paddingTop), parseFloat(paddingBottom)];
    const height = view.clientHeight - above - below;
    const place = top - view.scrollTop;
    const inside = place > height * 0.04 && place + (bottom - top) < height * (playing ? 0.72 : 0.94);
    if (settled.current && inside) return;
    if (settled.current && block - range.from > 90) {
      settled.current = false;
      setRange(around(model.blocks, block));
      return;
    }
    view.scrollTo({ top: Math.max(top - height * 0.2, 0), behavior: settled.current && !calm() ? 'smooth' : 'auto' });
    settled.current = true;
  }, [top, bottom, playing, block, model, range]);

  const grow = () => {
    const view = scroller.current!;
    if (view.scrollTop + view.clientHeight > view.scrollHeight - 1600 && range.to < model.blocks.length) {
      setRange({ from: range.from, to: extend(model.blocks, range.to, 1, 7000) });
    } else if (view.scrollTop < 700 && range.from > 0 && !playing) {
      heightBefore.current = view.scrollHeight;
      setRange({ from: extend(model.blocks, range.from, -1, 6000), to: range.to });
    }
  };

  // Text added above must not push down what the reader is looking at.
  const heightBefore = useRef<number | null>(null);
  useLayoutEffect(() => {
    const view = scroller.current!;
    if (heightBefore.current === null) return;
    view.scrollTop += view.scrollHeight - heightBefore.current;
    heightBefore.current = null;
  }, [range]);

  // The point glides along the phrase at the speed of reading.
  useEffect(() => {
    const element = point.current;
    const first = lines[0];
    if (!element || !first) return;
    const rtl = model.direction === 'rtl';
    const place = (x: number, line: LineBox) => `translate(${x.toFixed(1)}px, ${(line.bottom - 2).toFixed(1)}px)`;
    const starts = (line: LineBox) => (rtl ? line.right : line.left);
    const ends = (line: LineBox) => (rtl ? line.left : line.right);
    element.style.transform = place(starts(first), first);
    if (!playing || typeof element.animate !== 'function') return;
    const total = lines.reduce((sum, line) => sum + line.right - line.left, 0) || 1;
    let done = 0;
    const steps = lines.flatMap((line) => {
      const from = { transform: place(starts(line), line), offset: done / total };
      done += line.right - line.left;
      return [from, { transform: place(ends(line), line), offset: Math.min(done / total, 1) }];
    });
    const animation = element.animate(steps, { duration: engine.unitDuration(unit), fill: 'forwards' });
    return () => animation.cancel();
  }, [engine, unit, lines, playing, model]);

  const blocks: ReactNode[] = [];
  for (let i = range.from; i < range.to; i += 1) {
    const source = model.blocks[i]!;
    if (source.kind === 'furniture' && !furniture) continue;
    blocks.push(<BlockView key={i} index={i} block={source} wordStarts={wordStarts} />);
  }

  const last = lines[lines.length - 1];
  const lineHeight = Math.round(textSize * lineHeights[spacing] * (model.direction === 'rtl' ? 1.12 : 1));
  const style = { '--text-size': `${textSize}px`, '--line-height': `${lineHeight}px`, '--gradient': colors } as CSSProperties;
  const pinAt = last && widest(lines);
  return (
    <div ref={scroller} className="page-scroller" onScroll={grow} style={style} tabIndex={-1}>
      <div
        ref={page}
        className={`flow ${gradient ? 'gradient' : ''} ${spotlight ? 'spotlight' : ''}`}
        dir={model.direction}
        lang={model.language === 'other' ? undefined : model.language}
      >
        <div className="marks" aria-hidden="true">
          {guide === 'phrase' &&
            lines.map((line, i) => (
              <span
                key={i}
                className="mark"
                style={{
                  transform: `translate(${line.left - 5}px, ${line.top - 2}px)`,
                  width: line.right - line.left + 10,
                  height: line.bottom - line.top + 4,
                }}
              />
            ))}
        </div>
        {blocks}
        <div className="marks over" aria-hidden="true">
          {spotlight && lines[0] && last && (
            <>
              <span className="veil" style={{ transform: `translateY(${lines[0].top - lineHeight * 1.35 - 4000}px)` }} />
              <span className="veil" style={{ transform: `translateY(${last.bottom + lineHeight * 1.35}px)` }} />
            </>
          )}
          {guide === 'point' && <span ref={point} className="glide" />}
          {guide === 'phrase' && pivot && pinAt && (
            <span className="pin small" style={{ transform: `translate(${(pinAt.left + pinAt.right) / 2}px, ${pinAt.bottom + 2}px)` }} />
          )}
        </div>
      </div>
    </div>
  );
}

const widest = (lines: LineBox[]) => lines.reduce((a, b) => (b.right - b.left > a.right - a.left ? b : a));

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

