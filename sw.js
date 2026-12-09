/*
 * PseudoIDE service worker (PWA). See docs/PWA.md before changing it.
 *
 * Rules, in order:
 *  1. Never touch /api/*, Vercel analytics, Supabase or any POST: those always go to the network.
 *  2. Files from this site: NETWORK FIRST, falling back to the cache when offline. The site has no build step and
 *     no hashed file names, so serving a cached app.js next to a fresh index.html could break the page after a
 *     deploy. Network first means online users always get the newest deploy.
 *  3. Versioned CDN files (Monaco from jsDelivr, Google Fonts): CACHE FIRST, because their URLs never change content.
 *
 * Bump VERSION when the precache list changes. Old caches are deleted on activate.
 */
const VERSION = "v2";
const SITE_CACHE = `pseudoide-site-${VERSION}`;
const CDN_CACHE = `pseudoide-cdn-${VERSION}`;

const PRECACHE = [
  "/",
  "/index.html",
  "/css/style.css",
  "/js/engine.js",
  "/js/examples.js",
  "/js/themes.js",
  "/js/flowchart.js",
  "/js/buddy.js",
  "/js/plan.js",
  "/js/classroom.js",
  "/js/app.js",
  "/js/pwa.js",
  "/manifest.webmanifest",
  "/assets/brand/icon-192.png",
  "/assets/brand/icon-512.png",
];

const CDN_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SITE_CACHE)
      // One missing file must not stop the install, so add them one by one.
      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("pseudoide-") && k !== SITE_CACHE && k !== CDN_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/")) return;
    event.respondWith(networkFirst(req, url));
    return;
  }
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(req));
  }
  // Everything else (Supabase, PapaCambridge links, analytics…) is left to the browser.
});

async function networkFirst(req, url) {
  const cache = await caches.open(SITE_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    if (req.mode === "navigate") {
      const shell = (await cache.match("/")) || (await cache.match("/index.html"));
      if (shell) return shell;
    }
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  // Opaque responses (no CORS) are cached too; Monaco's loader and Google Fonts CSS need that offline.
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}
