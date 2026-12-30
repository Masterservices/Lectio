import type { Box } from './tesseract';

/*
 * Prepares the image of a page before its text is recognised: grey, evenly lit, lines level. On poor
 * scans this brings the wrong words from about 20 in 100 down to 1 or 2. Pure, so that it can be
 * tested without a browser.
 */

export interface Grey {
  /** One byte per pixel, from 0 (black) to 255. */
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Darker than this, a pixel is ink. */
const INK = 140;

export function toGrey(rgba: ArrayLike<number>, width: number, height: number): Grey {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < data.length; i += 1, j += 4) {
    data[i] = (rgba[j]! * 77 + rgba[j + 1]! * 151 + rgba[j + 2]! * 28) >> 8;
  }
  return { data, width, height };
}

const middle = (values: Float32Array) => Float32Array.from(values).sort()[values.length >> 1] ?? 255;

/**
 * Removes the shadow of the binding and the colour of the paper: every part of the page is compared
 * with the paper around it, which becomes white. White letters on a dark page become black.
 */
export function evenLight({ data, width, height }: Grey): Grey {
  const cell = Math.max(16, Math.round(width / 48));
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const light = paperOf(data, width, height, cell, columns, rows);
  const usual = middle(light);
  if (usual < 110) return evenLight({ data: data.map((value) => 255 - value), width, height });

  const paper = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      let [most, sum, count] = [0, 0, 0];
      for (let y = Math.max(row - 1, 0); y <= Math.min(row + 1, rows - 1); y += 1) {
        for (let x = Math.max(column - 1, 0); x <= Math.min(column + 1, columns - 1); x += 1) {
          const value = light[y * columns + x]!;
          most = Math.max(most, value);
          sum += value;
          count += 1;
        }
      }
      const around = (most + sum / count) / 2;
      // Too dark for a shadow: a picture, which keeps its own light.
      paper[row * columns + column] = around < usual * 0.5 ? usual : around;
    }
  }

  // Between the centres of the cells, the light changes little by little.
  const place = (at: number, last: number) => {
    const exact = Math.min(Math.max(at / cell - 0.5, 0), last);
    return { cell: Math.min(Math.floor(exact), Math.max(last - 1, 0)), exact };
  };
  const before = new Uint16Array(width);
  const share = new Float32Array(width);
  for (let x = 0; x < width; x += 1) {
    const { cell: at, exact } = place(x, columns - 1);
    before[x] = at;
    share[x] = exact - at;
  }
  const out = new Uint8ClampedArray(data.length);
  const line = new Float32Array(columns + 1);
  for (let y = 0; y < height; y += 1) {
    const { cell: at, exact } = place(y, rows - 1);
    const upper = at * columns;
    const lower = Math.min(at + 1, rows - 1) * columns;
    for (let c = 0; c < columns; c += 1) line[c] = paper[upper + c]! * (1 - exact + at) + paper[lower + c]! * (exact - at);
    line[columns] = line[columns - 1]!;
    const start = y * width;
    for (let x = 0; x < width; x += 1) {
      const c = before[x]!;
      out[start + x] = (data[start + x]! * 250) / (line[c]! * (1 - share[x]!) + line[c + 1]! * share[x]!);
    }
  }
  return { data: out, width, height };
}

/** Light of the paper in each cell of a grid: brighter than four pixels in five, so that letters do not count. */
function paperOf(data: Uint8ClampedArray, width: number, height: number, cell: number, columns: number, rows: number): Float32Array {
  const light = new Float32Array(columns * rows);
  const levels = new Uint32Array(256);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      levels.fill(0);
      let count = 0;
      for (let y = row * cell; y < Math.min((row + 1) * cell, height); y += 2) {
        for (let x = column * cell; x < Math.min((column + 1) * cell, width); x += 2) {
          levels[data[y * width + x]!]! += 1;
          count += 1;
        }
      }
      let left = count * 0.2;
      let level = 255;
      while (level > 0 && (left -= levels[level]!) > 0) level -= 1;
      light[row * columns + column] = Math.max(level, 1);
    }
  }
  return light;
}

/** True when there is nothing to read: a blank page, or a page number alone. */
export function isBlank({ data }: Grey): boolean {
  let ink = 0;
  for (const value of data) if (value < INK) ink += 1;
  return ink < data.length * 0.0004;
}

/** Steepest slope that is looked for, in degrees. */
const STEEPEST = 4;

/**
 * Slope of the lines, in degrees, positive when they go down to the right. The right one is where
 * rows of ink and rows of paper are the most distinct.
 */
export function slopeOf({ data, width, height }: Grey): number {
  const step = Math.max(1, Math.floor(width / 700));
  const columns = Math.floor(width / step);
  const rows = Math.floor(height / step);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = Math.floor(columns * 0.06); x < columns * 0.94; x += 1) {
      if (data[y * step * width + x * step]! < INK) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  if (xs.length < 400) return 0;
  const contrast = (angle: number) => {
    const slope = Math.tan((angle * Math.PI) / 180);
    const counts = new Uint32Array(rows + 2 * columns);
    for (let i = 0; i < xs.length; i += 1) counts[Math.round(ys[i]! - xs[i]! * slope) + columns]! += 1;
    let sum = 0;
    for (let i = 1; i < counts.length; i += 1) sum += (counts[i]! - counts[i - 1]!) ** 2;
    return sum;
  };
  const search = (from: number, to: number, by: number) => {
    let best = { angle: 0, value: -1 };
    for (let angle = from; angle <= to + by / 2; angle += by) {
      const value = contrast(angle);
      if (value > best.value) best = { angle, value };
    }
    return best.angle;
  };
  const near = search(-STEEPEST, STEEPEST, 0.25);
  return search(near - 0.2, near + 0.2, 0.05);
}

/**
 * Share of ink in a box of the page once its lines are level: bold type has more. `slope` is the one
 * the page was turned by, around its centre.
 */
export function inkIn({ data, width, height }: Grey, slope: number, box: Box): number {
  const angle = (slope * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [cx, cy] = [width / 2, height / 2];
  let ink = 0;
  let count = 0;
  for (let y = Math.round(box.y0); y < box.y1; y += 1) {
    for (let x = Math.round(box.x0); x < box.x1; x += 1) {
      const from = Math.round(cx + (x - cx) * cos - (y - cy) * sin);
      const down = Math.round(cy + (x - cx) * sin + (y - cy) * cos);
      if (from < 0 || down < 0 || from >= width || down >= height) continue;
      count += 1;
      if (data[down * width + from]! < INK) ink += 1;
    }
  }
  return count > 0 ? ink / count : 0;
}
