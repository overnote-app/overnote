// Service worker kaydı ve yeni sürüm bildirimi. Uygulama kendiliğinden yenilenmez.
let registration = null;
let isApplying = false;

export async function watchForUpdates(onready) {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (isApplying) location.reload();
  });
  try {
    registration = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  } catch (error) {
    console.error("Çevrimdışı kullanım hazırlanamadı", error);
    return;
  }

  const watch = (worker) => {
    // Etkin bir sürüm yoksa bu ilk kurulumdur, güncelleme değildir.
    const check = () => { if (worker.state === "installed" && registration.active) onready(); };
    worker.addEventListener("statechange", check);
    check();
  };
  if (registration.waiting) watch(registration.waiting);
  if (registration.installing) watch(registration.installing);
  registration.addEventListener("updatefound", () => watch(registration.installing));

  // Telefonda uygulama günlerce açık kalabilir; öne geldiğinde yeni sürüme bak.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") registration.update().catch(() => {});
  });
}

export function applyUpdate() {
  isApplying = true;
  if (registration.waiting) registration.waiting.postMessage("apply-update");
  else location.reload(); // başka bir sekmede uygulanmış
}
