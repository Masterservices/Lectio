const cacheName = 'lectio-02b739138915';
const files = ["assets/Logo-D3eNEDZl.js","assets/Logo-a1nHi0sC.css","assets/Options-BXO5YH9k.js","assets/Options-Dpm1Qkww.css","assets/OriginalSheet-DaeUZ2v6.js","assets/PasswordForm-CO47cE2K.js","assets/Progress-DC3Zfual.css","assets/Progress-DgEYe2R-.js","assets/ProgressWave-CxRv7_Io.js","assets/Reader-Ar72Slly.js","assets/Reader-B6P-Dj20.css","assets/Ring-BUAITfFT.js","assets/Sheet-DGf_Dp5z.js","assets/SpeedTest-1M3-50qg.js","assets/SpeedTest-BMZJgMsp.css","assets/ar-CGuBOOCe.js","assets/ar-DOfjjhGV.js","assets/archive-kfolLjje.js","assets/arrow-right-CcERQ2c-.js","assets/builder-Bi8Gebyg.js","assets/builder-DAgIaY1S.js","assets/chevron-right-CzvmM58o.js","assets/createLucideIcon-m63jWTof.js","assets/de-CGR85P9L.js","assets/de-vy9uZdIc.js","assets/defineProperty-oY8qjxLG.js","assets/dom-BY6vXMMf.js","assets/dom-CdoZ9rCe.js","assets/en-B-Of_qWT.js","assets/en-CJ_xH2Ox.js","assets/encoding-C670_zfK.js","assets/epub-EPEzeTQ8.js","assets/fb2-B2lygZN6.js","assets/fr-B_O2Hmz7.js","assets/fr-DpPoE5oC.js","assets/i18n-AnrbWhrm.js","assets/importer-BZtxXpJa.js","assets/index-CZzz6zLe.js","assets/index-Dku-FLBY.css","assets/literata-cyrillic-opsz-normal-C3zNCz6D.woff2","assets/literata-latin-ext-opsz-normal-DamR5YvH.woff2","assets/literata-latin-opsz-normal-NyxJfxPI.woff2","assets/noto-naskh-arabic-arabic-wght-normal-BXZ6DNbT.woff2","assets/noto-naskh-arabic-latin-ext-wght-normal-B-2C7QJi.woff2","assets/noto-naskh-arabic-latin-wght-normal-C_er7hH3.woff2","assets/office-BezFB6s-.js","assets/pdf-DYnFSSJg.js","assets/pdfWorker-dlVzRoWV.js","assets/playpen-sans-arabic-arabic-wght-normal-DeGMNC4u.woff2","assets/playpen-sans-arabic-latin-ext-wght-normal-CmhiQ0RX.woff2","assets/playpen-sans-arabic-latin-wght-normal-LocBi3JH.woff2","assets/plus-B_gf4YIx.js","assets/preload-helper-Tajvzt7p.js","assets/rolldown-runtime-DN1TCW_I.js","assets/ru-COoeNsTa.js","assets/ru-aq0n2V2g.js","assets/rubik-arabic-wght-normal-B9vamBJC.woff2","assets/rubik-cyrillic-wght-normal-BtHfaIoq.woff2","assets/rubik-latin-ext-wght-normal-CdgcdyM0.woff2","assets/rubik-latin-wght-normal-BGr5iPY7.woff2","assets/search-D0StRMY7.css","assets/search-DTbxkDyz.js","assets/shantell-sans-cyrillic-full-italic-Xd8NmTdj.woff2","assets/shantell-sans-latin-ext-full-italic-DGgKAhOy.woff2","assets/shantell-sans-latin-full-italic-CdvZ_L-K.woff2","assets/stats-ofRNihlt.js","assets/sun-CVyCNu4u.js","assets/text-C-G7skB4.js","assets/toast-Bk_6PEFq.js","assets/types-Cq6OxNAS.js","assets/types-ZfxQ3M5h.js","icon.svg","manifest.webmanifest"];

self.addEventListener('install', (event) => {
  const page = new Request('./', { cache: 'no-cache' });
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([page, ...files])));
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
  return (await caches.match('./')) ?? Response.error();
}

// Names change with the content: a saved file is always the right one, whichever version saved it.
async function openFile(request) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(cacheName)).put(request, response.clone());
  return response;
}
