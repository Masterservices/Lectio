import type { ReadingEngine } from '@/core/engine';
import { isWholeBlock, type TextModel } from '@/core/tokenize';
import type { LineMap } from '@/core/trace';

/** A piece of a line, in pixels from the top-left corner of the page. */
export interface LineBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const heightOf = (box: LineBox) => box.bottom - box.top;
const sameLine = (a: LineBox, b: LineBox) => Math.abs(a.top + a.bottom - b.top - b.bottom) < Math.max(heightOf(a), heightOf(b));

const relativeTo = (origin: DOMRect) => (box: DOMRect): LineBox => ({
  left: box.left - origin.left,
  right: box.right - origin.left,
  top: box.top - origin.top,
  bottom: box.bottom - origin.top,
});

/** The text of a block, wherever its letters are in the page. */
class BlockText {
  private readonly nodes: Text[] = [];
  private readonly ends: number[] = [];

  constructor(readonly element: Element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let length = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      length += (node as Text).length;
      this.nodes.push(node as Text);
      this.ends.push(length);
    }
  }

  private locate(offset: number): [Text, number] | null {
    const i = this.ends.findIndex((end) => offset <= end);
    const node = this.nodes[i < 0 ? this.nodes.length - 1 : i];
    if (!node) return null;
    const before = i < 0 ? 0 : this.ends[i]! - node.length;
    return [node, i < 0 ? node.length : offset - before];
  }

  /** The lines covered by characters [from, to). */
  boxes(from: number, to: number, origin: DOMRect): LineBox[] {
    const [start, end] = [this.locate(from), this.locate(to)];
    if (!start || !end) return [];
    const range = document.createRange();
    range.setStart(...start);
    range.setEnd(...end);
    const lines: LineBox[] = [];
    for (const box of range.getClientRects()) {
      if (box.width < 0.5) continue;
      const piece = relativeTo(origin)(box);
      const line = lines.find((known) => sameLine(known, piece));
      if (line) {
        line.left = Math.min(line.left, piece.left);
        line.right = Math.max(line.right, piece.right);
        line.top = Math.min(line.top, piece.top);
        line.bottom = Math.max(line.bottom, piece.bottom);
      } else {
        lines.push(piece);
      }
    }
    return lines;
  }
}

/** The lines covered by an element, relative to another one. */
export function boxesOf(element: Element, origin: Element): LineBox[] {
  return Array.from(element.getClientRects(), relativeTo(origin.getBoundingClientRect()));
}

const blockElement = (page: HTMLElement, block: number) => page.querySelector(`[data-block="${block}"]`);

/** The lines covered by words [from, to), relative to `page`. */
export function wordLines(page: HTMLElement, model: TextModel, from: number, to: number): LineBox[] {
  const block = model.block[from];
  const element = block === undefined ? null : blockElement(page, block);
  if (!element) return [];
  const origin = page.getBoundingClientRect();
  if (isWholeBlock(model.blocks[block!]!)) return [relativeTo(origin)(element.getBoundingClientRect())];
  return new BlockText(element).boxes(model.start[from]!, model.end[to - 1]!, origin);
}

/** The line of the page that holds a word, as the browser has laid it out, or null if it is not drawn. */
export function lineOfWord(page: HTMLElement, engine: ReadingEngine, word: number): LineMap | null {
  const { model } = engine;
  const block = model.block[word];
  const element = block === undefined ? null : blockElement(page, block);
  if (!element) return null;
  const origin = page.getBoundingClientRect();
  const side = model.direction === 'rtl' ? -1 : 1;

  if (isWholeBlock(model.blocks[block!]!)) {
    const box = relativeTo(origin)(element.getBoundingClientRect());
    const at = [0, box.right - box.left];
    const start = side === 1 ? box.left : box.right;
    return { from: word, to: word + 1, start, side, at, time: [0, 1], top: box.top, bottom: box.bottom, base: box.bottom + 4, swing: 0 };
  }

  const text = new BlockText(element);
  const boxes = (at: number) => text.boxes(model.start[at]!, model.end[at]!, origin);
  const here = boxes(word)[0];
  if (!here) return null;
  const words = [here];
  let from = word;
  while (from > model.blockStart[block!]!) {
    const pieces = boxes(from - 1);
    const box = pieces[pieces.length - 1];
    if (!box || !sameLine(box, here)) break;
    if (pieces.length > 1) {
      // A long word is cut: its end opens this line, and is passed with the next word.
      const first = words[0]!;
      words[0] = { ...first, left: Math.min(first.left, box.left), right: Math.max(first.right, box.right) };
      break;
    }
    words.unshift(box);
    from -= 1;
  }
  let to = word + 1;
  while (to < model.blockStart[block! + 1]!) {
    const box = boxes(to)[0];
    if (!box || !sameLine(box, here)) break;
    words.push(box);
    to += 1;
  }
  return toLine(words, from, side, engine.cumulative, parseFloat(getComputedStyle(element).lineHeight));
}

/** The words of a phrase drawn alone, from the top-left corner of its letters, before any scaling. */
export function phraseLine(text: HTMLElement, engine: ReadingEngine, unit: number): LineMap | null {
  const { model, units, cumulative } = engine;
  const [from, to] = [units.start[unit]!, units.start[unit + 1]!];
  const source = model.blocks[model.block[from]!]!.text;
  const origin = text.getBoundingClientRect();
  const scale = origin.width / text.offsetWidth || 1;
  const letters = new BlockText(text);
  // The phrase is written with single spaces, whatever the book has.
  const before = (end: number) => source.slice(model.start[from], end).replace(/\s+/g, ' ').length;
  const words: LineBox[] = [];
  for (let word = from; word < to; word += 1) {
    const box = letters.boxes(before(model.start[word]!), before(model.end[word]!), origin)[0];
    if (!box) return null;
    words.push({ left: box.left / scale, right: box.right / scale, top: box.top / scale, bottom: box.bottom / scale });
  }
  return toLine(words, from, model.direction === 'rtl' ? -1 : 1, cumulative, 0);
}

/** Puts the words of a line in the order of the eye: a Latin name inside Arabic text does not send it back. */
export function toLine(words: LineBox[], from: number, side: 1 | -1, cumulative: ArrayLike<number>, lineHeight: number): LineMap {
  const order = words.map((_, i) => i).sort((a, b) => (side === 1 ? words[a]!.left - words[b]!.left : words[b]!.right - words[a]!.right));
  const start = side === 1 ? Math.min(...words.map((box) => box.left)) : Math.max(...words.map((box) => box.right));
  const end = side === 1 ? Math.max(...words.map((box) => box.right)) : Math.min(...words.map((box) => box.left));
  const total = cumulative[from + words.length]! - cumulative[from]! || 1;
  const at: number[] = [];
  const time: number[] = [];
  let passed = 0;
  for (const i of order) {
    at.push(side === 1 ? words[i]!.left - start : start - words[i]!.right);
    time.push(passed / total);
    passed += cumulative[from + i + 1]! - cumulative[from + i]!;
  }
  at.push(Math.abs(end - start));
  time.push(1);
  // Letters borrowed from another font are smaller: the tallest word gives the height of the line.
  const { top, bottom } = words.reduce((a, b) => (heightOf(b) > heightOf(a) + 0.5 ? b : a));
  const height = bottom - top;
  const gap = (lineHeight || height) - height;
  return {
    from,
    to: from + words.length,
    start,
    side,
    at,
    time,
    top,
    bottom,
    base: bottom + Math.min(Math.max(gap / 2, height * 0.04), height * 0.18),
    swing: Math.min(height * 0.165, height * 0.11 + Math.max(gap, 0) * 0.4),
  };
}

/** The word under a point of the screen, or null. */
export function wordAtPoint(page: HTMLElement, model: TextModel, x: number, y: number): number | null {
  const legacy = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  let node: Node | undefined;
  let offset = 0;
  const position = legacy.caretPositionFromPoint?.(x, y);
  if (position) {
    node = position.offsetNode;
    offset = position.offset;
  } else {
    const range = legacy.caretRangeFromPoint?.(x, y);
    node = range?.startContainer;
    offset = range?.startOffset ?? 0;
  }
  const element = (node?.nodeType === 3 ? node.parentElement : (node as Element | undefined))?.closest('[data-block]');
  if (!node || !element || !page.contains(element)) return null;
  const block = Number(element.getAttribute('data-block'));
  const first = model.blockStart[block]!;
  const last = model.blockStart[block + 1]!;
  if (first >= last) return null;
  if (node.nodeType !== 3) return first;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let before = 0;
  for (let text = walker.nextNode(); text && text !== node; text = walker.nextNode()) before += text.textContent!.length;
  let word = first;
  while (word + 1 < last && model.start[word + 1]! <= before + offset) word += 1;
  return word;
}
