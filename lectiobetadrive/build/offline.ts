import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/** Fetched when needed, since they would double the first visit: PDF.js files, letters of other languages, text recognition. */
const onDemand = /^pdfjs\/|^licenses\.|\.(?:map|gz)$|-(?:vietnamese|greek|greek-ext|hebrew|emoji|math|symbols|extra|cyrillic-ext)-/;

/**
 * Writes a service worker that keeps the application on the device, so that books open without a
 * network. When there is one, the page itself comes from it: a reload is enough to get a new version.
 */
export function offline(): Plugin {
  return {
    name: 'offline',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => name !== 'index.html' && !onDemand.test(name))
        .concat('icon.svg', 'manifest.webmanifest')
        .sort();
      const page = bundle['index.html'];
      const version = createHash('sha256')
        .update(files.join('\n'))
        .update(page?.type === 'asset' ? page.source : '')
        .digest('hex')
        .slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const cacheName = 'lectio-${version}';
const files = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  const page = new Request('./', { cache: 'no-cache' });
  // Phones keep pages open for weeks: without a network, the new version must not wait until they close.
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([page, ...files])).then(() => self.skipWaiting()));
});

// The files of the version before stay: one of its pages can still be open.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => {
      const others = names.filter((name) => name.startsWith('lectio-') && name !== cacheName);
      return Promise.all(others.slice(0, -1).map((name) => caches.delete(name)));
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? openPage(request.url) : openFile(request));
});

// A network that takes too long counts as no network.
async function openPage(url) {
  const control = new AbortController();
  const late = setTimeout(() => control.abort(), 4000);
  try {
    const response = await fetch(url, { cache: 'no-cache', signal: control.signal });
    if (response.ok) return response;
  } catch {
    // The saved page opens instead.
  } finally {
    clearTimeout(late);
  }
  return (await (await caches.open(cacheName)).match('./')) ?? Response.error();
}

// Names change with the content: a saved file is always the right one, whichever version saved it.
async function openFile(request) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  // The page keeps the large files of the text recognition itself, from one version to the next.
  if (response.ok && !request.url.endsWith('.gz')) await (await caches.open(cacheName)).put(request, response.clone());
  return response;
}
`,
      });
    },
  };
}
