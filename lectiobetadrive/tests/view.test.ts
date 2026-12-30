import { describe, expect, test } from 'vitest';

import { bend, between, columnAt, homeScale, inside, nextStep, pageTyped, seenPart, turnsPage, zoomAt, zoomSteps } from '@/core/view';

const page = { width: 595, height: 842 };
const phone = { left: 0, top: 60, width: 360, height: 560 };

describe('a page that is looked at', () => {
  test('opens whole, or as wide as a phone held sideways', () => {
    expect(homeScale(page, phone) * page.width).toBeCloseTo(360);
    expect(homeScale(page, { width: 740, height: 260 }) * page.width).toBeCloseTo(740);
  });

  test('stays in the middle when it is small, and fills the area when it is large', () => {
    expect(inside({ scale: 0.5, x: -500, y: 900 }, page, phone).x).toBeCloseTo((360 - 297.5) / 2);
    expect(inside({ scale: 2, x: 50, y: 90 }, page, phone)).toMatchObject({ x: 0, y: 60 });
    expect(inside({ scale: 2, x: -5000, y: -5000 }, page, phone)).toMatchObject({ x: 360 - 1190, y: 620 - 1684 });
  });

  test('what is under the finger stays there while the page grows', () => {
    const from = { scale: 0.6, x: 10, y: 70 };
    const at = { x: 200, y: 300 };
    const under = (view: typeof from) => [(at.x - view.x) / view.scale, (at.y - view.y) / view.scale];
    const to = zoomAt(from, 2.4, at);
    for (const share of [0, 0.3, 0.8, 1]) {
      const [x, y] = under(between(from, to, share));
      expect(x).toBeCloseTo(under(from)[0]!);
      expect(y).toBeCloseTo(under(from)[1]!);
    }
  });

  test('knows which part is on the screen', () => {
    expect(seenPart({ scale: 2, x: -100, y: 0 }, page, { width: 360, height: 700 })).toEqual({ left: 50, top: 0, width: 180, height: 350 });
    expect(seenPart({ scale: 1, x: 900, y: 0 }, page, { width: 360, height: 700 })).toBe(null);
  });

  test('turns when the finger went far or fast, not when it came back', () => {
    expect(turnsPage(-130, 0, 360)).toBe(true);
    expect(turnsPage(-40, -0.8, 360)).toBe(true);
    expect(turnsPage(-40, 0.8, 360)).toBe(false);
    expect(turnsPage(-40, 0, 360)).toBe(false);
  });

  test('a glass keeps the size of the page at its edge', () => {
    expect(bend(0, 3)).toBe(1);
    expect(bend(1, 3)).toBe(3);
    expect(bend(0.4, 3)).toBeGreaterThan(bend(0.2, 3));
  });

  test('steps go from any value to the next one', () => {
    expect(nextStep(zoomSteps, 1.7, 1)).toBe(2);
    expect(nextStep(zoomSteps, 1.7, -1)).toBe(1.5);
    expect(nextStep(zoomSteps, 6, 1)).toBe(6);
  });

  test('finds the column under the finger', () => {
    const size = { width: 200, height: 280 };
    const grey = new Uint8Array(200 * 280).fill(250);
    for (let y = 20; y < 260; y += 1) for (let x = 20; x < 180; x += 1) if (y % 4 < 2 && (x < 94 || x >= 106)) grey[y * 200 + x] = 60;
    expect(columnAt(grey, size, { x: 0.3, y: 0.5 })).toEqual({ left: 0.1, right: 0.47 });
    expect(columnAt(grey, size, { x: 0.7, y: 0.5 })).toEqual({ left: 0.53, right: 0.9 });
    expect(columnAt(new Uint8Array(200 * 280).fill(250), size, { x: 0.5, y: 0.5 })).toBe(null);
  });

  test('reads a page number, also in Arabic digits', () => {
    expect(pageTyped(' 12 ', 25)).toBe(12);
    expect(pageTyped('١٢', 25)).toBe(12);
    expect([pageTyped('26', 25), pageTyped('0', 25), pageTyped('x', 25), pageTyped('', 25)]).toEqual([null, null, null, null]);
  });
});
