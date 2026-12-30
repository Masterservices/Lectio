/** A page that is looked at: how large it is, where it stands, and how a glass bends it. */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Box extends Size {
  left: number;
  top: number;
}

/** Where a page stands: pixels for one of its units, and the place of its top left corner. */
export interface View extends Point {
  scale: number;
}

/** Width that is always comfortable, in pixels, and share of it under which a whole page cannot be read. */
const COMFORT = 760;
const READABLE = 0.55;

const wholeScale = (page: Size, area: Size) => Math.min(area.width / page.width, area.height / page.height);

/** A page opens whole. When that would be too small, on a phone held sideways, it takes the width. */
export function homeScale(page: Size, area: Size): number {
  const whole = wholeScale(page, area);
  const wide = Math.min(area.width, COMFORT) / page.width;
  return whole < wide * READABLE ? wide : whole;
}

/** How far a page can be enlarged, and reduced to be seen whole, compared with the way it opens. */
export const CLOSEST = 6;
export const farthest = (page: Size, area: Size) => Math.min(wholeScale(page, area) / homeScale(page, area), 1);

const settle = (start: number, size: number, from: number, room: number) =>
  size <= room ? from + (room - size) / 2 : Math.min(Math.max(start, from + room - size), from);

/** The nearest place where the page fills the area, or stands in its middle when it is smaller. */
export const inside = ({ scale, x, y }: View, page: Size, area: Box): View => ({
  scale,
  x: settle(x, page.width * scale, area.left, area.width),
  y: settle(y, page.height * scale, area.top, area.height),
});

/** Another scale, while what is under a point stays there. */
export const zoomAt = (view: View, scale: number, { x, y }: Point): View => ({
  scale,
  x: x - ((x - view.x) * scale) / view.scale,
  y: y - ((y - view.y) * scale) / view.scale,
});

/** From one view to another: what is under the fingers keeps its place all the way. */
export function between(from: View, to: View, share: number): View {
  const scale = from.scale * (to.scale / from.scale) ** share;
  const done = Math.abs(to.scale - from.scale) < 1e-6 ? share : (scale - from.scale) / (to.scale - from.scale);
  return { scale, x: from.x + (to.x - from.x) * done, y: from.y + (to.y - from.y) * done };
}

/** The part of a page that can be seen on a screen, in units of the page. Null when it is elsewhere. */
export function seenPart(view: View, page: Size, screen: Size): Box | null {
  const left = Math.max(-view.x / view.scale, 0);
  const top = Math.max(-view.y / view.scale, 0);
  const width = Math.min((screen.width - view.x) / view.scale, page.width) - left;
  const height = Math.min((screen.height - view.y) / view.scale, page.height) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

export const contains = (outer: Box, { left, top, width, height }: Box, slack = 0.5) =>
  left >= outer.left - slack &&
  top >= outer.top - slack &&
  left + width <= outer.left + outer.width + slack &&
  top + height <= outer.top + outer.height + slack;

/** Whether the page turns when the finger leaves it: it went far enough, or fast enough (pixels per ms). */
export const turnsPage = (moved: number, speed: number, width: number) =>
  Math.abs(moved) > width * 0.3 || (Math.abs(moved) > 20 && moved * speed > 0 && Math.abs(speed) > 0.3);

/**
 * How much a glass enlarges, from its edge (0) to where it becomes even (1). At the edge the page
 * keeps its size and goes on around the glass: it bulges, and nothing is hidden.
 */
export const bend = (depth: number, power: number) => 1 + (power - 1) * Math.sin((Math.min(depth, 1) * Math.PI) / 2) ** 0.8;

/** Steps of the buttons that enlarge and reduce. */
export const zoomSteps = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, CLOSEST];
export const glassSteps = [1.5, 2, 2.5, 3, 4];

/** The next step up or down. A value between two steps goes to the nearest one on that side. */
export function nextStep(steps: number[], value: number, direction: 1 | -1): number {
  const further = steps.filter((step) => (direction === 1 ? step > value * 1.04 : step < value * 0.96));
  return (direction === 1 ? further[0] : further[further.length - 1]) ?? value;
}

/* The width of the text --------------------------------------------------------- */

/** Height looked at around the finger, and gaps that belong to a column, as shares of the page. */
const BAND = 0.17;
const GUTTER = 0.018;
/** Difference with the paper that makes a point of ink, out of 255. */
const INK = 34;

/**
 * Left and right edges of the text around a point: a column, or the whole block of the page. Takes a
 * small picture of the page in grey. Everything is a share of the page, from 0 to 1.
 */
export function columnAt(grey: Uint8Array, { width, height }: Size, at: Point): { left: number; right: number } | null {
  const top = Math.max(Math.round((at.y - BAND) * height), 0);
  const bottom = Math.min(Math.round((at.y + BAND) * height), height);
  const lights = grey.slice(top * width, bottom * width).sort();
  const paper = lights[Math.floor(lights.length * 0.8)] ?? 255;
  const inked = Array.from({ length: width }, (_, x) => {
    let count = 0;
    for (let y = top; y < bottom; y += 1) if (paper - grey[y * width + x]! > INK) count += 1;
    return count > 1;
  });

  const gap = Math.max(Math.round(width * GUTTER), 1);
  const start = Math.min(Math.max(Math.round(at.x * width), 0), width - 1);
  /** Last column of ink on one side, before a gap that is too wide. */
  const edge = (from: number, step: 1 | -1) => {
    let last = -1;
    for (let x = from, empty = 0; x >= 0 && x < width && empty <= gap * (last < 0 ? 2 : 1); x += step) {
      if (inked[x]) last = x;
      empty = inked[x] ? 0 : empty + 1;
    }
    return last;
  };
  const right = edge(start, 1);
  const left = edge(start, -1);
  if (right < 0 && left < 0) return null;
  // The finger can be in the margin, just beside the text.
  const from = left < 0 ? edge(right, -1) : left;
  const to = right < 0 ? edge(left, 1) : right;
  return { left: from / width, right: (to + 1) / width };
}

/** A page number typed by the reader, also with Arabic digits. Null when there is no such page. */
export function pageTyped(text: string, pages: number): number | null {
  const digits = text.trim().replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
  const page = /^\d{1,6}$/.test(digits) ? Number(digits) : 0;
  return page >= 1 && page <= pages ? page : null;
}
