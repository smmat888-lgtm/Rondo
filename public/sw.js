// Rondo service worker: lets the time clock page open with no connection.
// Punches already queue on the device when the Wi-Fi drops (offlineQueue.ts);
// this makes the page itself load too, e.g. when the tablet reboots offline.
//
// - /clock and the last staff list: network first, saved copy when offline
// - /_next/static files (names change on every build): saved copy first
// - everything else, and every POST: straight to the network, never cached
// Bump VERSION to drop old copies.

const VERSION = "rondo-clock-v1";
const PAGE = "/clock";
const STAFF = "/api/staff";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      const res = await fetch(PAGE, { cache: "no-store" });
      if (!res.ok) throw new Error("clock page not reachable");
      const html = await res.clone().text();
      await cache.put(PAGE, res);
      // Save the page's own scripts and styles too, so it can start with no connection.
      const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll([...new Set(assets), "/rondo-glow-appicon.svg"]);
      try {
        const staff = await fetch(STAFF, { cache: "no-store" });
        if (staff.ok) await cache.put(STAFF, staff);
      } catch {
        // fine: saved on the next online visit
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function networkFirst(request, key) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(key, res.clone());
    return res;
  } catch (err) {
    const saved = await cache.match(key);
    if (saved) return saved;
    throw err;
  }
}

async function savedFirst(request) {
  const cache = await caches.open(VERSION);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === PAGE && req.mode === "navigate") return event.respondWith(networkFirst(req, PAGE));
  if (url.pathname === STAFF) return event.respondWith(networkFirst(req, STAFF));
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(savedFirst(req));
});
