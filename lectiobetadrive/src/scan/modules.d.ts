/** See build/compressed.ts. */
declare module '*?gz' {
  const address: string;
  export default address;
}

declare module 'tesseract.js-core/tesseract-core-simd-lstm.js' {
  const start: import('./tesseract').StartCore;
  export default start;
}

declare module 'tesseract.js-core/tesseract-core-lstm.js' {
  const start: import('./tesseract').StartCore;
  export default start;
}
