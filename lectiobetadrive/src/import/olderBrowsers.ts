/**
 * What PDF.js expects of a browser and that phones without recent updates do not have: even its
 * "legacy" build needs Chrome 119. Loaded before it, on the page and in its worker. Browsers that
 * have these functions keep their own.
 */
import 'core-js/actual/array/at';
import 'core-js/actual/array/find-last';
import 'core-js/actual/array/find-last-index';
import 'core-js/actual/array/to-reversed';
import 'core-js/actual/array/to-sorted';
import 'core-js/actual/array/to-spliced';
import 'core-js/actual/array/with';
import 'core-js/actual/array-buffer/transfer-to-fixed-length';
import 'core-js/actual/object/has-own';
import 'core-js/actual/promise/with-resolvers';
import 'core-js/actual/string/at';
import 'core-js/actual/structured-clone';
import 'core-js/actual/typed-array/at';

// core-js covers the language only: the rest belongs to the web platform.
function define(target: object, name: string, value: unknown) {
  if (!(name in target)) Object.defineProperty(target, name, { value, configurable: true, writable: true });
}

async function bytes(this: Blob | Response) {
  return new Uint8Array(await this.arrayBuffer());
}
define(Response.prototype, 'bytes', bytes);
define(Blob.prototype, 'bytes', bytes);

define(AbortSignal, 'any', (signals: Iterable<AbortSignal>) => {
  const control = new AbortController();
  const all = [...signals];
  const stop = () => {
    for (const signal of all) signal.removeEventListener('abort', stop);
    control.abort();
  };
  for (const signal of all) signal.addEventListener('abort', stop);
  if (all.some((signal) => signal.aborted)) stop();
  return control.signal;
});
