/**
 * SVG path of a sine wave from x = 0 to x = width, centered on y = middle.
 * Purely decorative: this is not SinusEngine and says nothing about its API (decision D-007).
 */
export function sinePath(width: number, middle: number, amplitude: number, period: number) {
  const step = 2;
  const points: string[] = [];
  for (let x = 0; x < width + step; x += step) {
    const clamped = Math.min(x, width);
    const y = middle - amplitude * Math.sin((2 * Math.PI * clamped) / period);
    points.push(`${clamped.toFixed(1)} ${y.toFixed(2)}`);
  }
  return `M${points.join('L')}`;
}
