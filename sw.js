const cacheName = 'lectio-412061758910';
const files = ["assets/LanguageChoice-DLWxD-6I.css","assets/LanguageChoice-Q00t47pP.js","assets/Logo-DwK6sN1g.js","assets/Logo-a1nHi0sC.css","assets/Options-Dpm1Qkww.css","assets/Options-PxOZNKN7.js","assets/PagesView-9U0YV6gE.css","assets/PagesView-C7G5Kn3Y.js","assets/Progress-Be1HjAX8.js","assets/Progress-DC3Zfual.css","assets/ProgressWave-CCbW0eNI.js","assets/Reader-BEufZXnW.js","assets/Reader-Bzg6Gb8T.css","assets/Ring-DmzOBx5L.js","assets/ScanSheet-Ck6v21mh.js","assets/Sheet-CvRWioCj.js","assets/SpeedTest-BMZJgMsp.css","assets/SpeedTest-DGmo2BXQ.js","assets/__vite-browser-external-DP4CcUxo.js","assets/ar-CJvfSIcA.js","assets/ar-DOfjjhGV.js","assets/archive-kfolLjje.js","assets/arrow-left-huPrbaBQ.js","assets/builder-Bi8Gebyg.js","assets/builder-DAgIaY1S.js","assets/controls-N-tEikQy.js","assets/createLucideIcon-DCxlMJ5R.js","assets/de-BZ_B6bZg.js","assets/de-CGR85P9L.js","assets/defineProperty-oY8qjxLG.js","assets/device-DBkBaeFH.js","assets/dom-BY6vXMMf.js","assets/dom-CdoZ9rCe.js","assets/en-B-Of_qWT.js","assets/en-NkhZGtiC.js","assets/encoding-C670_zfK.js","assets/engine.worker-ogPW9oAc.js","assets/epub-EPEzeTQ8.js","assets/fb2-B2lygZN6.js","assets/files-IwpCow6n.js","assets/files-YaYKQ6mE.js","assets/fr-B_O2Hmz7.js","assets/fr-DmM-oahd.js","assets/i18n-SvTxOnQi.js","assets/importer-DPap8Xxj.js","assets/index-BsO50BwJ.js","assets/index-DYizfdrm.css","assets/language-DDfLT54q.js","assets/layout-2j-IOKsi.js","assets/library-DUIjaZtI.js","assets/lines-DUaV8l6a.js","assets/lines-DZyFxCPo.js","assets/literata-cyrillic-opsz-normal-C3zNCz6D.woff2","assets/literata-latin-ext-opsz-normal-DamR5YvH.woff2","assets/literata-latin-opsz-normal-NyxJfxPI.woff2","assets/noto-naskh-arabic-arabic-wght-normal-BXZ6DNbT.woff2","assets/noto-naskh-arabic-latin-ext-wght-normal-B-2C7QJi.woff2","assets/noto-naskh-arabic-latin-wght-normal-C_er7hH3.woff2","assets/office-BezFB6s-.js","assets/pdf-j62a4uFu.js","assets/pdfLayout-Bun3RV7a.js","assets/pdfLayout-b-o0lomT.js","assets/pdfWorker-dlVzRoWV.js","assets/playpen-sans-arabic-arabic-wght-normal-DeGMNC4u.woff2","assets/playpen-sans-arabic-latin-ext-wght-normal-CmhiQ0RX.woff2","assets/playpen-sans-arabic-latin-wght-normal-LocBi3JH.woff2","assets/plus-DVbGxQ16.js","assets/preload-helper-Tajvzt7p.js","assets/recognizer-qhptxHwt.js","assets/rolldown-runtime-DRW34idl.js","assets/ru-COoeNsTa.js","assets/ru-D7gd-qad.js","assets/rubik-arabic-wght-normal-B9vamBJC.woff2","assets/rubik-cyrillic-wght-normal-BtHfaIoq.woff2","assets/rubik-latin-ext-wght-normal-CdgcdyM0.woff2","assets/rubik-latin-wght-normal-BGr5iPY7.woff2","assets/scans-x9ynpZm7.js","assets/search-8wHbwV7C.css","assets/search-CnJiUBhJ.js","assets/shantell-sans-cyrillic-full-italic-Xd8NmTdj.woff2","assets/shantell-sans-latin-ext-full-italic-DGgKAhOy.woff2","assets/shantell-sans-latin-full-italic-CdvZ_L-K.woff2","assets/stats-ofRNihlt.js","assets/sun-BGmfTIff.js","assets/tesseract-core-lstm-ClUB3nKL.js","assets/tesseract-core-simd-lstm-Bj7Z3vEL.js","assets/text-C-G7skB4.js","assets/toast-DgiJQVYX.js","assets/types-Cq6OxNAS.js","assets/types-ZfxQ3M5h.js","assets/useEngine-Cuj6PNME.js","icon.svg","manifest.webmanifest"];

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
