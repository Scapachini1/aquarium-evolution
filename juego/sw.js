// Guarda lo que se va descargando; sin conexión sirve lo guardado. El código se refresca en segundo plano.
const CACHE = "aquarium-juego-1797589471";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("aquarium-juego-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const g = await c.match(e.request), red = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (g) { red.catch(() => {}); return g; }
    return red;
  }));
});
