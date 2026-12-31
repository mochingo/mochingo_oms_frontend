/* The build fills in the two values below (see vite.config.ts) and writes this file to dist/sw.js.
   Only the app itself is kept on the phone. Orders, customers and everything else from the API are never stored. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const APP = `oms-app-${VERSION}`;
const FONTS = 'oms-fonts';
// Many hosts answer with "Vary: Origin". A script asks with another origin header than the install did, but the file is the same.
const SAME = { ignoreVary: true };
const FONT_HOSTS = ['api.fontshare.com', 'cdn.fontshare.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // The version before stays: another open tab may still need its files.
    const old = (await caches.keys()).filter((key) => key.startsWith('oms-app-') && key !== APP);
    await Promise.all(old.slice(0, -1).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

// A new version waits until the employee taps "Update", so nobody loses a half-entered order.
self.addEventListener('message', (event) => {
  if (event.data === 'update') void self.skipWaiting();
});

/** The newest page when there is a connection. The kept one when there is none, or when it takes too long. */
const page = async (request) => {
  const kept = (await caches.open(APP)).match('/', SAME);
  const fresh = fetch(request).then((res) => (res.status >= 500 ? Promise.reject(new Error('Server error')) : res));
  const slow = new Promise((resolve) => setTimeout(resolve, 4000)).then(() => kept).then((res) => res ?? fresh);
  try {
    return await Promise.race([fresh, slow]);
  } catch {
    return (await kept) ?? Response.error();
  }
};
const font = async (request) => {
  const cache = await caches.open(FONTS);
  const kept = await cache.match(request, SAME);
  if (kept) return kept;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') await cache.put(request, res.clone());
  return res;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (FONT_HOSTS.includes(url.hostname)) event.respondWith(font(request));
  else if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  else if (request.mode === 'navigate') event.respondWith(page(request));
  else if (url.pathname.startsWith('/assets/') || FILES.includes(url.pathname)) event.respondWith(caches.match(request, SAME).then((kept) => kept ?? fetch(request)));
});
