import type { LineMap } from '@/core/trace';

/** Room between the letters and the rim, above and below. */
const AIR = 4;
/** Room between the glass and the edge of the page. */
const EDGE = 6;
const WIDEST = 460;

/** With accents and tails, letters take about 1.2 times their size: a line needs this height for the glass to hide none of its neighbours. */
export const lensLine = (textSize: number, power: number) => Math.ceil(textSize * (0.6 + 0.6 * power)) + AIR + 4;

interface Copy {
  element: HTMLElement;
  left: number;
  top: number;
}

/**
 * A wide glass that follows the reading along a line. Under it stands a larger copy of the
 * paragraph, laid out once: afterwards the glass and the copy only slide, which costs the browser
 * nothing. The word being read keeps its place on the screen.
 */
export class LineGlass {
  readonly element = document.createElement('div');
  private readonly window = document.createElement('div');
  private readonly page: HTMLElement;
  private readonly copies = new Map<number, Copy>();
  private power = 2;
  private width = 0;
  private room = 0;
  /** Height of the glass, which follows the size of the letters, and middle of these letters on the page. */
  height = 0;
  middle = 0;

  constructor(page: HTMLElement) {
    this.page = page;
    this.element.className = 'line-glass';
    this.window.className = 'line-glass-window';
    const rim = document.createElement('div');
    rim.className = 'line-glass-rim';
    this.element.append(this.window, rim);
  }

  /** The letters of the page have moved: the copies are made again. */
  measure(power: number) {
    this.power = power;
    this.room = this.page.clientWidth;
    this.width = Math.round(Math.min(this.room * 0.86, WIDEST));
    this.element.style.width = `${this.width}px`;
    this.copies.clear();
    this.window.replaceChildren();
  }

  /** The line under the glass, and the paragraph it is in. The next one is prepared as well. */
  hold(line: LineMap, block: number, whole: boolean) {
    this.element.style.opacity = whole ? '0' : '1';
    if (!whole) {
      const [top, bottom] = this.letters(line, block);
      this.middle = (top + bottom) / 2;
      const height = Math.round((bottom - top) * this.power) + AIR * 2;
      if (height !== this.height) {
        this.height = height;
        this.element.style.height = `${height}px`;
      }
    }
    for (const [index, { element }] of this.copies) {
      if (Math.abs(index - block) < 2) continue;
      element.remove();
      this.copies.delete(index);
    }
    this.copy(block);
    this.copy(block + 1);
  }

  /** Top and bottom of what is drawn: a font keeps more room than its letters need, and not evenly. */
  private letters({ top, bottom }: LineMap, block: number): [number, number] {
    const source = this.page.querySelector(`[data-block="${block}"]`);
    const context = document.createElement('canvas').getContext('2d');
    if (!source || !context) return [top, bottom];
    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(source);
    context.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    const { fontBoundingBoxAscent: box, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = context.measureText('ÉÄЙbgjpلَأجٍّعِ');
    // Not every browser knows the first of these measures.
    if (!box) return [top, bottom];
    return [Math.max(top + box - up, top), Math.min(top + box + down, bottom)];
  }

  private copy(block: number) {
    if (this.copies.has(block)) return;
    const source = this.page.querySelector<HTMLElement>(`[data-block="${block}"]`);
    if (!source) return;
    const origin = this.page.getBoundingClientRect();
    const box = source.getBoundingClientRect();
    const element = document.createElement('div');
    element.className = 'line-glass-copy';
    const text = source.cloneNode(true) as HTMLElement;
    text.removeAttribute('data-block');
    Object.assign(text.style, { width: `${box.width}px`, margin: '0', transform: `scale(${this.power})` });
    element.append(text);
    this.window.append(element);
    this.copies.set(block, { element, left: box.left - origin.left, top: box.top - origin.top });
  }

  /** `x`: where the eye is. `y`: middle of the line. */
  move(x: number, y: number) {
    const { width, height, power, room } = this;
    const dots = window.devicePixelRatio || 1;
    const round = (value: number) => Math.round(value * dots) / dots;
    const left = Math.min(Math.max(x - width / 2, EDGE), Math.max(room - width - EDGE, EDGE));
    this.element.style.transform = `translate3d(${round(left)}px, ${round(y - height / 2)}px, 0)`;
    for (const copy of this.copies.values()) {
      const [dx, dy] = [x - left + (copy.left - x) * power, height / 2 + (copy.top - y) * power];
      copy.element.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    }
  }
}
