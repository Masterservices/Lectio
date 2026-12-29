/** Two lines of text as one picture: the first runs from A to B, the second from B to A. */
export function lineGradient(from: string, to: string, rtl: boolean): string {
  const [a, b] = rtl ? [to, from] : [from, to];
  const stops = (first: string, last: string) => `<stop stop-color='${first}'/><stop offset='1' stop-color='${last}'/>`;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2' preserveAspectRatio='none'>` +
    `<linearGradient id='a'>${stops(a, b)}</linearGradient><linearGradient id='b'>${stops(b, a)}</linearGradient>` +
    `<rect width='2' height='1' fill='url(#a)'/><rect y='1' width='2' height='1' fill='url(#b)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
