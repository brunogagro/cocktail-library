/* Henter alltid nyeste versjon når du er på nett, og bruker den lagrede når du ikke er det. */
const CACHE = "cocktail-library-v1";
const FILES = ["./", "index.html", "store.js", "recipes.json", "arsenal.json", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png",
  "fonts/jost-400.woff2", "fonts/jost-500.woff2", "fonts/jost-600.woff2", "fonts/courier-prime-400.woff2", "fonts/courier-prime-700.woff2", "fonts/caveat-600.woff2", "fonts/orbitron-700.woff2", "fonts/share-tech-mono-400.woff2"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))) });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("cocktail-library-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && u.pathname.endsWith(".woff2")) return hit;
    const net = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r });
    if (!hit) return net;
    const slow = new Promise(r => setTimeout(r, 3500, hit));
    return Promise.race([net.catch(() => hit), slow]);
  })());
});
