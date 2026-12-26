// Uygulamanın girişi: kayıtları okur, sekmeleri yönetir.
import { APP_NAME } from "./config.js";
import { ask, confirmDanger, el, guardDoubleTaps, ignoreDoubleTap, inform, toast } from "./dom.js";
import { createDraft, finishDraft, formatRecord, workoutRecords } from "./logic.js";
import { storage } from "./storage.js";
import { applyUpdate, watchForUpdates } from "./update.js";
import { renderEdit } from "./views/edit.js";
import { renderHistory } from "./views/history.js";
import { renderWorkoutDetail } from "./views/workout-detail.js";
import { renderPackages } from "./views/packages.js";
import { renderPrograms } from "./views/programs.js";
import { renderSettings } from "./views/settings.js";
import { renderWorkout } from "./views/workout.js";

const VIEWS = {
  packages: renderPackages,
  workout: renderWorkout,
  history: renderHistory,
  settings: renderSettings,
};

// Bir sekmenin içinden açılan ekranlar. Telefonun geri tuşu o sekmeye döndürür.
const SUB_SCREENS = {
  edit: { render: renderEdit, tab: "packages" },
  programs: { render: renderPrograms, tab: "packages" },
  workoutDetail: { render: renderWorkoutDetail, tab: "history" },
};
const tabOf = (name) => SUB_SCREENS[name]?.tab ?? name;

const PROBLEMS = {
  unavailable: "Bu tarayıcı veri saklamaya izin vermiyor. Yazdıkların kaydedilmez. Gizli sekmedeysen normal sekmede aç; değilse telefonda boş yer olduğunu kontrol et.",
  newer: "Kayıtların uygulamanın daha yeni bir sürümüne ait. Verilerine dokunulmadı. Uygulamayı kapatıp yeniden açarak güncelle.",
  unreadable: "Kayıtların okunamadı. Verilerine dokunulmadı, ancak şu an yeni kayıt yapılamaz.",
};

const view = document.getElementById("view");
const tabButtons = document.querySelectorAll("[data-tab]");
let state = storage.load();
let current = { name: "packages", params: {} };
let hasUnsavedChanges = () => false;
let draftSaveFailed = false;
let updateReady = false;
let returnScroll = 0; // alt ekran kapanınca listenin kaldığı yer

function render() {
  const { name, params } = current;
  const renderScreen = VIEWS[name] ?? SUB_SCREENS[name].render;
  view.replaceChildren(...renderScreen({
    ...state, params, showTab, openScreen, closeScreen, refresh: render, updateData, setUnsavedCheck, startWorkout, saveDraft, discardDraft, finishWorkout, replaceData, deleteAllData,
  }));
  for (const button of tabButtons) {
    if (button.dataset.tab === tabOf(name)) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
}

function show(name, params = {}) {
  const isReturning = current.name in SUB_SCREENS && tabOf(current.name) === name;
  current = { name, params };
  hasUnsavedChanges = () => false;
  ignoreDoubleTap();
  render();
  window.scrollTo(0, isReturning ? returnScroll : 0);
}

const setUnsavedCheck = (check) => { hasUnsavedChanges = check; };

// Alt ekran kapanırken tarayıcı geçmişindeki kaydı da geri alınır. Bu işlem hemen bitmez;
// bitmeden ikinci kez geri gidilirse uygulamadan çıkılır, o yüzden beklenir.
let finishClosing = null;
let closing = Promise.resolve();
function removeHistoryEntry() {
  if (finishClosing || !history.state?.subScreen) return;
  closing = new Promise((resolve) => { finishClosing = resolve; });
  history.back();
}

async function openScreen(name, params = {}) {
  await closing;
  if (current.name in SUB_SCREENS) return; // hızlı çift dokunma
  returnScroll = window.scrollY;
  history.pushState({ subScreen: true }, "");
  show(name, params);
}

let asking = false;
async function canLeave() {
  if (!hasUnsavedChanges()) return true;
  if (asking) return false;
  asking = true;
  const leave = await confirmDanger("Kaydedilmemiş değişiklikler var", "Çıkarsan yaptığın değişiklikler kaybolur.", "Kaydetmeden çık");
  asking = false;
  return leave === true;
}

/** Sekmeye geçer; alt ekrandaysa tarayıcı geçmişindeki kaydını da kaldırır. */
async function showTab(tab) {
  if (!await canLeave()) return;
  removeHistoryEntry();
  show(tab);
}

/** Alt ekranı, işi bittiği için sormadan kapatır. */
function closeScreen(message) {
  hasUnsavedChanges = () => false;
  showTab(tabOf(current.name));
  if (message) toast(message);
}

window.addEventListener("popstate", () => {
  if (finishClosing) {
    finishClosing();
    finishClosing = null;
    return;
  }
  const dialog = document.querySelector("dialog[open]");
  if (dialog) {
    // Geri tuşu önce açık pencereyi kapatır, ekran değişmez.
    if (current.name in SUB_SCREENS) history.pushState({ subScreen: true }, "");
    dialog.close();
  } else if (current.name in SUB_SCREENS) {
    // Kaydedilmemiş değişiklik varsa ekranda kal ve sor.
    if (hasUnsavedChanges()) history.pushState({ subScreen: true }, "");
    showTab(tabOf(current.name));
  } else {
    removeHistoryEntry(); // "ileri" tuşuyla kapanmış ekrana dönülmez
  }
});

window.addEventListener("beforeunload", (event) => {
  if (hasUnsavedChanges()) event.preventDefault();
});

/** Verinin kopyasını değiştirip saklar. Saklanamazsa eski veri geçerli kalır ve false döner. */
function updateData(change) {
  const data = structuredClone(state.data);
  change(data);
  if (!storage.saveData(data)) {
    inform("Kaydedilemedi", "Değişiklik kaydedilemedi, eski verilerin duruyor. Telefonda boş yer olduğunu kontrol edip yeniden dene.");
    return false;
  }
  state.data = data;
  return true;
}

/** Yedekten gelen veriyi mevcut verinin yerine koyar. */
function replaceData(data, draft) {
  if (!storage.replaceAll(data, draft)) {
    inform("Yedek yüklenemedi", "Yedek bu cihaza yazılamadı, mevcut verilerin duruyor. Telefonda boş yer olduğunu kontrol edip yeniden dene.");
    return;
  }
  state = { data, draft, problem: null };
  draftSaveFailed = false;
  renderNotices();
  showTab("packages");
  toast("Yedek yüklendi.");
}

function deleteAllData() {
  const deleted = storage.deleteEverything();
  state = storage.load();
  draftSaveFailed = false;
  renderNotices();
  showTab("packages");
  if (deleted) toast("Tüm veriler silindi.");
  else inform("Silinemedi", "Verilerin silinemedi. Biraz sonra yeniden dene.");
}

/** Taslağın son halini saklar. Her değişiklikte çağrılır; ekranı yeniden çizmez. */
function saveDraft() {
  const failed = !storage.saveDraft(state.draft);
  if (failed !== draftSaveFailed) {
    draftSaveFailed = failed;
    renderNotices();
  }
}

async function startWorkout(pkg) {
  if (state.draft) {
    const answer = await ask("Açık bir antrenman var", "Yeni antrenman başlatırsan açık olanda yazdıkların silinir.", [
      { label: "Devam et", value: "continue" },
      { label: "Sil ve yeni başlat", value: "restart", kind: "danger" },
    ]);
    if (answer === "continue") showTab("workout");
    if (answer !== "restart") return;
  }
  const draft = createDraft(pkg, state.data);
  if (!storage.saveDraft(draft)) {
    inform("Antrenman başlatılamadı", "Şu an bu cihaza kayıt yapılamıyor. Telefonda boş yer olduğunu kontrol et.");
    return;
  }
  state.draft = draft;
  showTab("workout");
}

async function discardDraft() {
  if (!await confirmDanger("Antrenmandan vazgeç?", "Bu antrenmanda yazdıkların silinecek.", "Vazgeç ve sil")) return;
  if (!storage.clearDraft()) {
    inform("Silinemedi", "Antrenman silinemedi. Biraz sonra yeniden dene.");
    return;
  }
  clearDraftState();
  showTab("packages");
}

function finishWorkout() {
  const data = finishDraft(state.draft, state.data);
  if (!data) {
    inform("Kaydedilecek set yok", "Hiçbir harekete KG veya tekrar yazılmamış. En az bir set yazıp yeniden dene.");
    return;
  }
  if (!storage.saveData(data)) {
    inform("Antrenman kaydedilemedi", "Yazdıkların silinmedi, antrenman açık duruyor. Telefonda boş yer olduğunu kontrol edip yeniden dene.");
    return;
  }
  const workout = data.workouts.at(-1);
  const records = workoutRecords(state.data.workouts, workout);
  state.data = data;
  storage.clearDraft(); // silinemezse bir sonraki açılışta temizlenir
  clearDraftState();
  showTab("packages");
  if (records.length) inform("Antrenman kaydedildi, yeni rekor!", records.map(formatRecord).join("\n"));
  else toast("Antrenman kaydedildi.");
}

function clearDraftState() {
  state.draft = null;
  draftSaveFailed = false;
  renderNotices();
}

function renderNotices() {
  const notices = [];
  if (draftSaveFailed && !state.problem) {
    notices.push(el("div", { class: "notice", role: "alert" },
      "Son yazdıkların kaydedilemedi. Uygulamayı kapatma; telefonda yer açıp bir kutuyu yeniden düzenle."));
  }
  if (state.problem) notices.push(el("div", { class: "notice", role: "alert" }, PROBLEMS[state.problem]));
  if (storage.hasCorruptNotice()) {
    notices.push(el("div", { class: "notice", role: "alert" },
      "Kayıtların bir kısmı bozulmuş ve açılamadı. Bozuk kayıt silinmedi, bu cihazda ayrıca saklandı.",
      el("div", {}, el("button", {
        class: "button",
        onclick: () => {
          storage.dismissCorruptNotice();
          renderNotices();
        },
      }, "Anladım"))));
  }
  if (updateReady) {
    notices.push(el("div", { class: "notice info", role: "status" },
      el("span", {}, "Güncelleme hazır"),
      el("button", { class: "button", onclick: async () => { if (await canLeave()) { hasUnsavedChanges = () => false; applyUpdate(); } } }, "Yenile")));
  }
  const container = document.getElementById("notices");
  container.classList.toggle("sticky", draftSaveFailed);
  container.replaceChildren(...notices);
}

// Açılışta her zaman en üst görünsün (Devam Et kartı orada).
history.scrollRestoration = "manual";
history.replaceState(null, "");
document.title = APP_NAME;
document.getElementById("app-name").textContent = APP_NAME;
document.querySelector('meta[name="apple-mobile-web-app-title"]').content = APP_NAME; // iPhone ana ekrandaki ad
for (const button of tabButtons) button.addEventListener("click", () => showTab(button.dataset.tab));

// Uygulama ikinci bir sekmede de açıksa eski veriyle üzerine yazmamak için yeniden oku.
window.addEventListener("storage", (event) => {
  if (!storage.isOwnKey(event.key)) return;
  state = storage.load();
  draftSaveFailed = false;
  renderNotices();
  if (!hasUnsavedChanges()) render(); // yazılmakta olan form silinmesin
});

guardDoubleTaps();
renderNotices();
render();
watchForUpdates(() => {
  updateReady = true;
  renderNotices();
});
