const cacheName = 'lectio-a14477f98591';
const files = ["assets/LanguageChoice-B71OZbxu.js","assets/LanguageChoice-DLWxD-6I.css","assets/Logo-B17Co-UZ.js","assets/Logo-a1nHi0sC.css","assets/Options-CI0HKvYh.js","assets/Options-Dpm1Qkww.css","assets/PagesView-CkD5d7jy.css","assets/PagesView-DQ2kGZNB.js","assets/Progress-DC3Zfual.css","assets/Progress-cevgzg5x.js","assets/ProgressWave-CLIZOBWZ.js","assets/Reader-Bzg6Gb8T.css","assets/Reader-DSOs7JVX.js","assets/Ring-Cswzwyvj.js","assets/ScanSheet-xSJzjzlF.js","assets/Sheet-D4FJRuPO.js","assets/SpeedTest-BMZJgMsp.css","assets/SpeedTest-QcwgCQz3.js","assets/__vite-browser-external-DP4CcUxo.js","assets/ar-9wpG3Uu9.js","assets/ar-DOfjjhGV.js","assets/archive-kfolLjje.js","assets/arrow-left-BR9ZfBt9.js","assets/builder-Bi8Gebyg.js","assets/builder-DAgIaY1S.js","assets/controls-Dl4rr1Fw.js","assets/createLucideIcon-CzoKCrx0.js","assets/de-CGR85P9L.js","assets/de-Tn8ueKrE.js","assets/defineProperty-oY8qjxLG.js","assets/device-DaRMNYK8.js","assets/dom-BY6vXMMf.js","assets/dom-CdoZ9rCe.js","assets/en-B-Of_qWT.js","assets/en-Cr-A8K0F.js","assets/encoding-C670_zfK.js","assets/engine.worker-ogPW9oAc.js","assets/epub-EPEzeTQ8.js","assets/fb2-B2lygZN6.js","assets/files-IwpCow6n.js","assets/files-YaYKQ6mE.js","assets/fr-B_O2Hmz7.js","assets/fr-DYMMPVj6.js","assets/i18n-C34UlTpN.js","assets/importer-DvrrZ7z3.js","assets/index-Ac9lBs9t.css","assets/index-CW190cMq.js","assets/language-DDfLT54q.js","assets/layout-2j-IOKsi.js","assets/library-DI1MV2lm.js","assets/lines-DUaV8l6a.js","assets/lines-DZyFxCPo.js","assets/literata-cyrillic-opsz-normal-C3zNCz6D.woff2","assets/literata-latin-ext-opsz-normal-DamR5YvH.woff2","assets/literata-latin-opsz-normal-NyxJfxPI.woff2","assets/noto-naskh-arabic-arabic-wght-normal-BXZ6DNbT.woff2","assets/noto-naskh-arabic-latin-ext-wght-normal-B-2C7QJi.woff2","assets/noto-naskh-arabic-latin-wght-normal-C_er7hH3.woff2","assets/office-BezFB6s-.js","assets/pdf-j62a4uFu.js","assets/pdfLayout-Bun3RV7a.js","assets/pdfLayout-b-o0lomT.js","assets/pdfWorker-dlVzRoWV.js","assets/playpen-sans-arabic-arabic-wght-normal-DeGMNC4u.woff2","assets/playpen-sans-arabic-latin-ext-wght-normal-CmhiQ0RX.woff2","assets/playpen-sans-arabic-latin-wght-normal-LocBi3JH.woff2","assets/plus-DE7_u3uK.js","assets/preload-helper-Tajvzt7p.js","assets/recognizer-qhptxHwt.js","assets/rolldown-runtime-DRW34idl.js","assets/ru-COoeNsTa.js","assets/ru-Cn87Op6n.js","assets/rubik-arabic-wght-normal-B9vamBJC.woff2","assets/rubik-cyrillic-wght-normal-BtHfaIoq.woff2","assets/rubik-latin-ext-wght-normal-CdgcdyM0.woff2","assets/rubik-latin-wght-normal-BGr5iPY7.woff2","assets/scans-ropUL6-R.js","assets/search-DM1P9Sqb.js","assets/search-D_KYq3Y9.css","assets/shantell-sans-cyrillic-full-italic-Xd8NmTdj.woff2","assets/shantell-sans-latin-ext-full-italic-DGgKAhOy.woff2","assets/shantell-sans-latin-full-italic-CdvZ_L-K.woff2","assets/stats-ofRNihlt.js","assets/sun-BZSrzNnP.js","assets/tesseract-core-lstm-ClUB3nKL.js","assets/tesseract-core-simd-lstm-Bj7Z3vEL.js","assets/text-C-G7skB4.js","assets/toast-QbZPEEKO.js","assets/types-Cq6OxNAS.js","assets/types-ZfxQ3M5h.js","assets/useEngine-CvCRs-bx.js","assets/zoom-in-CdJEr4AD.js","icon.svg","manifest.webmanifest"];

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
