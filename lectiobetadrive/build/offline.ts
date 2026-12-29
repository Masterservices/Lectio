import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/** Kept once used, since they would double the first visit: PDF.js files, letters of other languages. */
const onDemand = /^pdfjs\/|\.map$|-(?:vietnamese|greek|greek-ext|hebrew|emoji|math|symbols|extra|cyrillic-ext)-/;

/**
 * Writes a service worker that keeps the application on the device, so that books open without a
 * network. A new version is installed in the background and used from the next visit.
 */
export function offline(): Plugin {
  return {
    name: 'offline',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => !onDemand.test(name))
        .concat('icon.svg', 'manifest.webmanifest')
        .sort();
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const cacheName = 'lectio-${version}';
const files = ${JSON.stringify(['./', ...files.filter((name) => name !== 'index.html')])};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((name) => name.startsWith('lectio-') && name !== cacheName).map((name) => caches.delete(name))),
    ),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(cacheName).then(async (cache) => {
      const saved = await cache.match(request.mode === 'navigate' ? './' : request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }),
  );
});
`,
      });
    },
  };
}
