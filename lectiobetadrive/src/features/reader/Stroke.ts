import { lengthOf, tracePath, type LineMap } from '@/core/trace';

const SVG = 'http://www.w3.org/2000/svg';
/** Room for the round end of the pen. */
const EDGE = 3;

/** A wave under the words, or a highlighter over them. */
export type Pen = 'wave' | 'fluo';

/** What the guide leaves on one line of text. */
export class Stroke {
  readonly line: LineMap;
  private readonly from: number;
  private readonly pen: Pen;
  private readonly element: SVGSVGElement | HTMLElement;
  private reached = -1;

  constructor(layer: HTMLElement, line: LineMap, from: number, pen: Pen) {
    this.line = line;
    this.from = from;
    this.pen = pen;
    this.element = pen === 'wave' ? this.wave() : this.fluo(layer);
    this.reach(from);
    layer.append(this.element);
  }

  private wave(): SVGSVGElement {
    const { line, from } = this;
    const width = lengthOf(line) - from + EDGE * 2;
    const height = line.swing * 2 + EDGE * 2;
    const left = (line.side === 1 ? line.start + from : line.start - lengthOf(line)) - EDGE;
    const top = line.base - height / 2;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'trace');
    svg.setAttribute('viewBox', [left, top, width, height].map((value) => value.toFixed(2)).join(' '));
    Object.assign(svg.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', tracePath(line, from));
    svg.append(path);
    return svg;
  }

  private fluo(layer: HTMLElement): HTMLElement {
    const { line, from } = this;
    const mark = document.createElement('span');
    mark.className = 'fluo';
    const start = line.start + line.side * from;
    const side = line.side === 1 ? { left: `${start - EDGE}px` } : { right: `${layer.clientWidth - start - EDGE}px` };
    Object.assign(mark.style, side, { top: `${line.top - 1}px`, height: `${line.bottom - line.top + 2}px` });
    return mark;
  }

  /** Covers the line up to a distance from its start. */
  reach(distance: number) {
    if (distance === this.reached) return;
    this.reached = distance;
    const covered = Math.max(distance - this.from, 0);
    const width = covered && covered + EDGE * (this.pen === 'fluo' ? 2 : 1);
    if (this.pen === 'fluo') {
      this.element.style.width = `${width.toFixed(1)}px`;
      return;
    }
    const hidden = Math.max(lengthOf(this.line) - this.from + EDGE * 2 - width, 0).toFixed(1);
    this.element.style.clipPath = this.line.side === 1 ? `inset(0 ${hidden}px 0 0)` : `inset(0 0 0 ${hidden}px)`;
  }

  fade(opacity: number) {
    this.element.style.opacity = String(opacity);
  }

  remove() {
    this.element.remove();
  }
}
