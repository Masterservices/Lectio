import type { LineBox } from './textRects';

/** Room around the words. */
const SIDES = 5;
const ENDS = 2;

/** Lights up a few words. Along a line the light slides from word to word; on another line it appears. */
export class Light {
  private readonly layer: HTMLElement;
  private lit: { element: HTMLElement; box: LineBox }[] = [];
  /** Nothing was lit: the first words are simply there. */
  private dark = true;

  constructor(layer: HTMLElement) {
    this.layer = layer;
  }

  show(boxes: LineBox[]) {
    const free = this.lit;
    this.lit = boxes.map((box) => {
      const same = free.findIndex((mark) => Math.abs(mark.box.top - box.top) < 3);
      const element = same < 0 ? document.createElement('span') : free.splice(same, 1)[0]!.element;
      Object.assign(element.style, {
        transform: `translate(${(box.left - SIDES).toFixed(1)}px, ${(box.top - ENDS).toFixed(1)}px)`,
        width: `${(box.right - box.left + SIDES * 2).toFixed(1)}px`,
        height: `${(box.bottom - box.top + ENDS * 2).toFixed(1)}px`,
      });
      if (same < 0) {
        element.className = this.dark ? 'mark' : 'mark new';
        this.layer.append(element);
      }
      return { element, box };
    });
    this.dark = false;
    for (const { element } of free) {
      element.classList.add('leaving');
      window.setTimeout(() => element.remove(), 180);
    }
  }

  /** At once: the lines are not where they were. */
  putOut() {
    this.layer.replaceChildren();
    this.lit = [];
    this.dark = true;
  }
}
