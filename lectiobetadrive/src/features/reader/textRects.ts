import { isWholeBlock, type TextModel } from '@/core/tokenize';

/** A piece of a line, in pixels from the top-left corner of the page. */
export interface LineBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Finds the text node and offset of a character of a block. */
function locate(element: Element, offset: number): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let left = offset;
  let last: Node | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent!.length;
    if (left <= length) return { node, offset: left };
    left -= length;
    last = node;
  }
  return last && { node: last, offset: last.textContent!.length };
}

/** The lines covered by words [from, to), relative to `page`. */
export function wordLines(page: HTMLElement, model: TextModel, from: number, to: number): LineBox[] {
  const block = model.block[from];
  if (block === undefined) return [];
  const element = page.querySelector(`[data-block="${block}"]`);
  if (!element) return [];
  const origin = page.getBoundingClientRect();
  const relative = (box: DOMRect): LineBox => ({
    left: box.left - origin.left,
    right: box.right - origin.left,
    top: box.top - origin.top,
    bottom: box.bottom - origin.top,
  });
  if (isWholeBlock(model.blocks[block]!)) return [relative(element.getBoundingClientRect())];

  const start = locate(element, model.start[from]!);
  const end = locate(element, model.end[to - 1]!);
  if (!start || !end) return [];
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const lines: LineBox[] = [];
  for (const box of range.getClientRects()) {
    if (box.width < 0.5) continue;
    const piece = relative(box);
    const line = lines.find((l) => Math.abs((l.top + l.bottom - piece.top - piece.bottom) / 2) < (piece.bottom - piece.top) * 0.5);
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
