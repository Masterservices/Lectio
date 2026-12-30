import { bend, type Size } from '@/core/view';

export type GlassShape = 'round' | 'wide';

/** Size of a glass, its corners, and the width of the edge that bends the page. */
export interface GlassForm extends Size {
  radius: number;
  edge: number;
}

const between = (low: number, value: number, high: number) => Math.min(Math.max(value, low), high);

/** A round glass, or a wide one that shows more words of the same line. */
export function formOf(shape: GlassShape, screen: Size): GlassForm {
  if (shape === 'round') {
    const radius = Math.round(between(78, Math.min(screen.width, screen.height) * 0.28, 132));
    return { width: radius * 2, height: radius * 2, radius, edge: radius * 0.27 };
  }
  const width = Math.round(Math.min(screen.width - 28, 480));
  const height = Math.round(between(96, screen.height * 0.19, 150));
  return { width, height, radius: 36, edge: 20 };
}

/** The outline of the glass, `inset` pixels further in. */
function outline(context: CanvasRenderingContext2D, form: GlassForm, inset: number) {
  const width = form.width / 2 - inset;
  const height = form.height / 2 - inset;
  const radius = Math.max(form.radius - inset, 0);
  context.beginPath();
  if (radius >= width && radius >= height) {
    context.arc(0, 0, radius, 0, Math.PI * 2);
    return;
  }
  context.moveTo(radius - width, -height);
  context.arcTo(width, -height, width, height, radius);
  context.arcTo(width, height, -width, height, radius);
  context.arcTo(-width, height, -width, -height, radius);
  context.arcTo(-width, -height, width, -height, radius);
  context.closePath();
}

/** Pixels between two rings of the edge: finer than the eye can tell in what is bent. */
const RING = 1;

/**
 * Draws what is under the glass, larger. The edge is made of rings, from the outside in, each one
 * a little larger than the last: the page bulges, as under a real lens. `draw` draws the page
 * around the middle of the glass, which is the origin.
 */
export function drawUnderGlass(context: CanvasRenderingContext2D, form: GlassForm, power: number, draw: () => void) {
  const rings = Math.ceil(form.edge / RING);
  for (let ring = 0; ring <= rings; ring += 1) {
    const share = ring / rings;
    const scale = bend(share, power);
    context.save();
    outline(context, form, form.edge * share);
    context.clip();
    context.scale(scale, scale);
    draw();
    context.restore();
  }
}
