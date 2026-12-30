import './olderBrowsers';

/** Exported for browsers without module workers, where PDF.js runs it on the page: see build/pdfjsFiles.ts. */
export { WorkerMessageHandler } from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
