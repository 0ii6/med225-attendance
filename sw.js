/* Keeps the app opening on weak or dropped wifi. It stores the page and the
   libraries it needs. It never touches the database traffic, so check-ins
   are always judged live by the server. Bump VERSION to force an update. */
const VERSION = "att-v2";
const SHELL = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const LIBS = [
  "https://www.gstatic.com/firebasejs/10.13.0/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth-compat.js",
  "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore-compat.js",
  "https://www.gstatic.com/firebasejs/10.13.0/firebase-app-check-compat.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.allSettled([
      ...SHELL.map((u) => c.add(u)),
      ...LIBS.map(async (u) => { await c.put(u, await fetch(u, { mode: "no-cors" })); })
    ]);
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (LIBS.includes(req.url)) {
    e.respondWith(caches.match(req.url).then((hit) => hit || fetch(req)));
    return;
  }

  if (url.origin === location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try {
        const net = await Promise.race([
          fetch(req),
          new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 3500))
        ]);
        if (net && net.ok) {
          c.put(req, net.clone());
          if (req.mode === "navigate") c.put("./", net.clone());
        }
        return net;
      } catch (err) {
        const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? await c.match("./") : null);
        if (hit) return hit;
        return fetch(req);
      }
    })());
  }
});
