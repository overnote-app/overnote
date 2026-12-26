// Açık antrenman ile geçmiş detayının ortak kullandığı hareket kartı.
import { confirmDanger, el, toast } from "../dom.js";
import { RIR_VALUES, createExtraExercise, emptySet, isRepsText, isWeightText } from "../logic.js";
import { withSuggestions } from "../suggestions.js";

/** KG veya tekrar kutusu. Geçersiz karakter yazılırsa önceki geçerli değere döner. */
function numberInput({ label, value, inputmode, isAllowed, onchange }) {
  let current = value;
  const input = el("input", { type: "text", inputmode, autocomplete: "off", enterkeyhint: "next", "aria-label": label });
  input.value = value;
  input.addEventListener("input", () => {
    if (!isAllowed(input.value)) {
      input.value = current;
      return;
    }
    if (input.value.includes(".")) {
      const caret = input.selectionStart;
      input.value = input.value.replace(".", ",");
      input.setSelectionRange(caret, caret);
    }
    current = input.value;
    onchange(current);
  });
  return input;
}

function setRow(set, index, { onchange, isRecord }) {
  const change = (key) => (value) => {
    set[key] = value;
    onchange();
  };
  const weight = numberInput({ label: `${index + 1}. set KG`, value: set.weight, inputmode: "decimal", isAllowed: isWeightText, onchange: change("weight") });
  const reps = numberInput({ label: `${index + 1}. set tekrar`, value: set.reps, inputmode: "numeric", isAllowed: isRepsText, onchange: change("reps") });
  const rir = el("select", { "aria-label": `${index + 1}. set RIR` },
    RIR_VALUES.map((value) => el("option", { value }, value || "-")));
  rir.value = set.rir;
  rir.addEventListener("change", () => change("rir")(rir.value));

  const badge = el("span", { class: "record", role: "status" });
  if (isRecord) {
    // Yazarken değil, kutudan çıkınca hesaplanır.
    const update = () => { badge.textContent = isRecord(set) ? "Rekor" : ""; };
    weight.addEventListener("blur", update);
    reps.addEventListener("blur", update);
    update();
  }
  return el("div", { class: "set-row" }, el("span", { class: "set-no" }, String(index + 1)), weight, reps, rir, badge);
}

/**
 * options: name, lastTime (isteğe bağlı satır), minSets, isRecord(set) (isteğe bağlı),
 *          removeText, onchange(), onremove()
 */
export function exerciseCard(exercise, options) {
  const { name, lastTime, minSets, removeText, onchange, onremove } = options;
  const rows = el("div", {}, exercise.sets.map((set, index) => setRow(set, index, options)));
  const notDone = el("span", { class: "badge" }, "Yapılmadı");
  const head = el("div", { class: "set-row set-head", "aria-hidden": "true" },
    el("span", {}, "SET"), el("span", {}, "KG"), el("span", {}, "TEKRAR"), el("span", {}, "RIR"));

  const removeSet = el("button", { class: "button", onclick: async () => {
    const last = exercise.sets.at(-1);
    if ((last.weight || last.reps || last.rir) &&
      !await confirmDanger("Son set silinsin mi?", "Bu sete yazdıkların silinecek.", "Seti sil")) return;
    exercise.sets.pop();
    rows.lastElementChild.remove();
    updateSetCount();
    onchange();
  } }, "Son Seti Sil");
  const addSet = el("button", { class: "button", onclick: () => {
    const set = emptySet();
    exercise.sets.push(set);
    rows.append(setRow(set, exercise.sets.length - 1, options));
    updateSetCount();
    onchange();
  } }, "Set Ekle");

  const card = el("section", { class: "card exercise" },
    el("div", { class: "top" },
      el("h3", {}, name),
      el("button", { class: "button", "aria-label": `${name} hareketini çıkar`, onclick: async () => {
        if (await confirmDanger("Hareket çıkarılsın mı?", `${name} ${removeText}`, "Çıkar")) onremove();
      } }, "Çıkar")),
    notDone,
    exercise.targetReps ? el("p", {}, `Hedef: ${exercise.targetReps} tekrar`) : null,
    exercise.note ? el("p", { class: "exercise-note" }, exercise.note) : null,
    lastTime ? el("p", { class: "last-time" }, lastTime) : null,
    head, rows,
    el("div", { class: "set-actions" }, addSet, removeSet));

  function updateSetCount() {
    const isEmpty = exercise.sets.length === 0;
    card.classList.toggle("not-done", isEmpty);
    notDone.hidden = !isEmpty;
    head.hidden = isEmpty;
    removeSet.disabled = exercise.sets.length <= minSets;
  }
  updateSetCount();
  return card;
}

/** Kartların listesi. Klavyedeki "sonraki" tuşu bir sonraki KG / tekrar kutusuna geçer. */
export function exerciseList(cards) {
  const list = el("div", { class: "exercise-list" }, cards);
  list.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.target.tagName !== "INPUT") return;
    event.preventDefault();
    const inputs = [...list.querySelectorAll("input")];
    const next = inputs[inputs.indexOf(event.target) + 1];
    if (next) next.focus();
    else event.target.blur();
  });
  return list;
}

/** Antrenmana ekstra hareket ekleme kutusu. exercises: bilinen hareketler */
export function extraExerciseCard(workout, exercises, onadd) {
  const input = el("input", { id: "extra-name", type: "text", autocomplete: "off", enterkeyhint: "done" });
  const add = () => {
    if (!input.value.trim()) {
      toast("Önce hareketin adını yaz.");
      return;
    }
    const exercise = createExtraExercise(input.value, workout, { exercises });
    if (!exercise) {
      toast("Bu hareket zaten antrenmanda var.");
      return;
    }
    input.value = "";
    input.blur();
    onadd(exercise);
  };
  input.addEventListener("keydown", (event) => { if (event.key === "Enter") add(); });
  return el("section", { class: "card" },
    el("label", { for: "extra-name" }, "Ekstra hareket"),
    el("div", { class: "inline-form" }, withSuggestions(input, exercises, add), el("button", { class: "button", onclick: add }, "Ekle")));
}
