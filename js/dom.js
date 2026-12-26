// Ekran parçaları üretmek için küçük yardımcılar.
import { colorHex } from "./colors.js";

/**
 * Öğe oluşturur. Metinler her zaman düz metin olarak eklenir, HTML olarak yorumlanmaz.
 * el("button", { class: "button", onclick: fn }, "Düzenle")
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  if (tag === "button") node.type = "button";
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((child) => child !== null));
  return node;
}

/** Paketin rengini öğeye ve içindekilere verir. */
export function withColor(node, colorId) {
  node.style.setProperty("--pkg", colorHex(colorId));
  return node;
}

export function playIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M1 0.5v11L11.5 6z");
  svg.append(path);
  return svg;
}

export function emptyState(title, text, buttonLabel, onclick) {
  return el("section", { class: "card empty" },
    el("h2", {}, title),
    text ? el("p", {}, text) : null,
    buttonLabel ? el("button", { class: "button", onclick }, buttonLabel) : null);
}

const DOUBLE_TAP_MS = 300;
let ignoreTapsUntil = 0;

/** Ekran değişince çağrılır: aynı yere hızlı ikinci dokunuş, yeni çıkan butona basmasın. */
export function ignoreDoubleTap() {
  ignoreTapsUntil = performance.now() + DOUBLE_TAP_MS;
}

/** Alt sekmeler yer değiştirmediği için bu korumanın dışındadır. */
export function guardDoubleTaps() {
  document.addEventListener("click", (event) => {
    if (!event.isTrusted || performance.now() >= ignoreTapsUntil || event.target.closest(".tabs")) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

function openDialog(dialog) {
  dialog.addEventListener("close", ignoreDoubleTap);
  document.body.append(dialog);
  dialog.showModal();
  ignoreDoubleTap();
}

/** "close" olayı gecikmeli gelir; koruma o arada da açık olsun diye hemen başlatılır. */
function closeDialog(dialog) {
  dialog.close();
  ignoreDoubleTap();
}

/**
 * Soru penceresi. Seçilen butonun value değerini, dışına dokunulup kapatılırsa null döner.
 * actions: [{ label, value, kind }], kind: "danger" | undefined
 */
export function ask(title, text, actions) {
  return new Promise((resolve) => {
    let answer = null;
    const dialog = el("dialog", { "aria-label": title },
      el("h2", {}, title),
      text ? el("p", {}, text) : null,
      el("div", { class: "actions" }, actions.map(({ label, value, kind = "" }) =>
        el("button", { class: `button ${kind}`, onclick: () => { answer = value; closeDialog(dialog); } }, label))));
    dialog.addEventListener("click", (event) => { if (event.target === dialog) closeDialog(dialog); });
    dialog.addEventListener("close", () => { dialog.remove(); resolve(answer); });
    openDialog(dialog);
  });
}

export const inform = (title, text) => ask(title, text, [{ label: "Tamam", value: true }]);

export const confirmDanger = (title, text, label) =>
  ask(title, text, [{ label: "Geri dön", value: false }, { label, value: true, kind: "danger" }]);

/** Tek satırlık metin sorar. Boş bırakılamaz; vazgeçilirse null döner. */
export function askText(title, label, value, okLabel) {
  return new Promise((resolve) => {
    let answer = null;
    const input = el("input", { id: "ask-text", type: "text", autocomplete: "off", enterkeyhint: "done" });
    input.value = value;
    const error = el("p", { class: "error", role: "alert" });
    const accept = () => {
      if (!input.value.trim()) {
        error.textContent = "Bir ad yaz.";
        input.focus();
        return;
      }
      answer = input.value.trim();
      closeDialog(dialog);
    };
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") accept(); });
    const dialog = el("dialog", { "aria-label": title },
      el("h2", {}, title),
      el("label", { for: "ask-text" }, label),
      input,
      error,
      el("div", { class: "actions" },
        el("button", { class: "button", onclick: () => closeDialog(dialog) }, "Geri dön"),
        el("button", { class: "button", onclick: accept }, okLabel)));
    dialog.addEventListener("close", () => { dialog.remove(); resolve(answer); });
    openDialog(dialog);
    input.focus();
  });
}

/** Alt ekranların başlığı: geri butonu ve ad. */
export function screenHead(title, onback) {
  return el("div", { class: "screen-head" },
    el("button", { class: "button", onclick: onback }, "‹ Geri"),
    el("h2", {}, title));
}

let toastTimer;
export function toast(message) {
  const node = document.getElementById("toast");
  node.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (node.textContent = ""), 3000);
}
