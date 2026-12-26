// Uygulamanın tüm dosyalarını telefonda saklar; internetsiz açılmasını sağlar.
// Aşağıdaki iki değeri elle değiştirme: bir dosya değişince "npm run surum" çalıştır.
const VERSION = "76cb2b1ec884";
const FILES = [
  "./",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-192.png",
  "icons/icon-maskable-512.png",
  "icons/icon-maskable.svg",
  "icons/icon.svg",
  "index.html",
  "js/app.js",
  "js/backup.js",
  "js/chart.js",
  "js/colors.js",
  "js/config.js",
  "js/dom.js",
  "js/logic.js",
  "js/seed.js",
  "js/storage.js",
  "js/suggestions.js",
  "js/update.js",
  "js/views/edit.js",
  "js/views/exercise-card.js",
  "js/views/history.js",
  "js/views/packages.js",
  "js/views/programs.js",
  "js/views/settings.js",
  "js/views/workout-detail.js",
  "js/views/workout.js",
  "manifest.webmanifest",
  "styles.css"
];

const CACHE_PREFIX = "overnote-";
const CACHE = CACHE_PREFIX + VERSION;

self.addEventListener("install", (event) => {
  // Biri bile inemezse kurulum başarısız olur ve eski sürüm eksiksiz çalışmaya devam eder.
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Yeni sürüm yalnızca kullanıcı "Yenile"ye basınca (ya da uygulama tamamen kapanınca) devreye girer.
self.addEventListener("message", (event) => {
  if (event.data === "apply-update") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
  })());
});
