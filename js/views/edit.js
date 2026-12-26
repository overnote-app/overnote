import { COLORS, firstUnusedColor } from "../colors.js";
import { ask, confirmDanger, el, inform, screenHead } from "../dom.js";
import {
  activeProgram, copyPackage, deletePackage, duplicateIndex, knownExercises, newId, resolveItems,
} from "../logic.js";
import { withSuggestions } from "../suggestions.js";

let fieldCount = 0;

/** Etiketli kutu; yazılan değer doğrudan target[key]'e gider. */
function field(label, target, key, props = {}) {
  const id = `field-${++fieldCount}`;
  const input = el("input", { id, type: "text", autocomplete: "off", ...props });
  input.value = target[key];
  input.addEventListener("input", () => { target[key] = input.value; });
  return { input, label: el("label", { for: id }, label) };
}

function createForm(data, packageId) {
  const { packages } = activeProgram(data);
  const index = packages.findIndex((pkg) => pkg.id === packageId);
  if (index < 0) return { name: "", subtitle: "", color: firstUnusedColor(packages), position: packages.length, items: [] };
  const { name, subtitle, color, items } = packages[index];
  return {
    name, subtitle, color, position: index,
    items: items.map((item) => ({ ...item, targetSets: String(item.targetSets), name: data.exercises[item.exerciseId]?.name ?? "" })),
  };
}

function colorPicker(form) {
  const label = el("span", {});
  const showName = () => { label.textContent = COLORS.find((color) => color.id === form.color)?.name ?? ""; };
  showName();
  return el("fieldset", {},
    el("legend", {}, "Renk: ", label),
    el("div", { class: "swatches" }, COLORS.map(({ id, name, hex }) => {
      const radio = el("input", { type: "radio", name: "color", value: id, class: "swatch", "aria-label": name });
      radio.checked = form.color === id;
      radio.style.setProperty("--swatch", hex);
      radio.addEventListener("change", () => {
        form.color = id;
        showName();
      });
      return radio;
    })));
}

const askRename = (oldName, newName) => ask("Bu aynı hareket mi?",
  `"${oldName}" adını "${newName}" yaptın. Aynı hareketse geçmişi korunur ve adı her yerde düzelir. Farklı hareketse sıfırdan başlar, eskisinin geçmişi durur.`,
  [{ label: "Aynı hareket, adını düzelt", value: "same" }, { label: "Farklı hareket", value: "different" }]);

export function renderEdit({ data, draft, params: { packageId }, showTab, closeScreen, updateData, setUnsavedCheck }) {
  const isNew = packageId === null;
  const form = createForm(data, packageId);
  const initial = JSON.stringify(form);
  setUnsavedCheck(() => JSON.stringify(form) !== initial);

  const name = field("Paket adı", form, "name");
  const subtitle = field("Alt başlık (isteğe bağlı)", form, "subtitle");

  // --- Hareketler ---
  const exercises = knownExercises(data, draft);
  const list = el("div", { class: "exercise-list" });

  function itemCard(item, index) {
    const itemName = field("Hareket adı", item, "name");
    const sets = field("Set", item, "targetSets", { inputmode: "numeric", maxlength: "2" });
    const reps = field("Hedef tekrar", item, "targetReps", { placeholder: "8-12", maxlength: "20" });
    const note = field("Not (isteğe bağlı)", item, "note");
    const move = (step) => {
      form.items.splice(index, 1);
      form.items.splice(index + step, 0, item);
      renderItems();
      list.children[index + step].scrollIntoView({ block: "nearest" });
    };
    const up = el("button", { class: "button", "aria-label": "Hareketi yukarı taşı", onclick: () => move(-1) }, "↑");
    const down = el("button", { class: "button", "aria-label": "Hareketi aşağı taşı", onclick: () => move(1) }, "↓");
    up.disabled = index === 0;
    down.disabled = index === form.items.length - 1;
    return el("section", { class: "card form" },
      el("div", { class: "field" }, itemName.label,
        withSuggestions(itemName.input, exercises, () => { item.name = itemName.input.value; })),
      el("div", { class: "field-pair" },
        el("div", { class: "field" }, sets.label, sets.input),
        el("div", { class: "field" }, reps.label, reps.input)),
      el("div", { class: "field" }, note.label, note.input),
      el("div", { class: "item-actions" }, up, down,
        el("button", { class: "button", onclick: () => {
          form.items.splice(index, 1);
          renderItems();
        } }, "Hareketi Sil")));
  }

  function renderItems() {
    list.replaceChildren(...form.items.map(itemCard));
  }
  renderItems();

  function addItem() {
    form.items.push({ exerciseId: null, name: "", targetSets: "3", targetReps: "", note: "" });
    renderItems();
    list.lastElementChild.querySelector("input").focus();
  }

  // --- Paketin listedeki sırası ---
  const otherCount = activeProgram(data).packages.filter((pkg) => pkg.id !== packageId).length;
  const order = el("span", {});
  const earlier = el("button", { class: "button", "aria-label": "Paketi yukarı taşı", onclick: () => movePackage(-1) }, "↑");
  const later = el("button", { class: "button", "aria-label": "Paketi aşağı taşı", onclick: () => movePackage(1) }, "↓");
  function movePackage(step) {
    form.position += step;
    order.textContent = `Listedeki sırası: ${form.position + 1} / ${otherCount + 1}`;
    earlier.disabled = form.position === 0;
    later.disabled = form.position === otherCount;
  }
  movePackage(0);

  // --- Kaydetme ---
  async function complain(input, title, text) {
    await inform(title, text);
    input.focus();
  }
  const itemInput = (index, position) => list.children[index].querySelectorAll("input")[position];

  let saving = false;
  async function save() {
    if (saving) return;
    saving = true;
    try {
      await trySave();
    } finally {
      saving = false;
    }
  }

  async function trySave() {
    if (!form.name.trim()) return complain(name.input, "Paket adı boş", "Kaydetmek için pakete bir ad yaz.");
    for (const [index, item] of form.items.entries()) {
      if (!item.name.trim()) {
        return complain(itemInput(index, 0), "Hareket adı boş", `${index + 1}. harekete bir ad yaz veya hareketi sil.`);
      }
      if (!/^\d{1,2}$/.test(item.targetSets.trim()) || Number(item.targetSets) < 1) {
        return complain(itemInput(index, 1), "Set sayısını kontrol et", `${item.name.trim()} için 1 ile 99 arasında bir set sayısı yaz.`);
      }
    }
    const duplicate = duplicateIndex(form.items.map((item) => item.name));
    if (duplicate >= 0) {
      return complain(itemInput(duplicate, 0), "Hareket iki kez yazılmış", `${form.items[duplicate].name.trim()} bu pakette zaten var.`);
    }

    // Kimlikler önce bir kopyada çözülür; sorudan vazgeçilirse hiçbir şey değişmez.
    const work = structuredClone(data);
    const items = await resolveItems(
      form.items.map((item) => ({
        ...item, targetSets: Number(item.targetSets), targetReps: item.targetReps.trim(), note: item.note.trim(),
      })), packageId, work, draft, askRename);
    if (!items) return;

    const saved = updateData((next) => {
      next.exercises = work.exercises;
      const program = activeProgram(next);
      program.packages = program.packages.filter((pkg) => pkg.id !== packageId);
      program.packages.splice(form.position, 0,
        { id: packageId ?? newId(), name: form.name.trim(), subtitle: form.subtitle.trim(), color: form.color, items });
    });
    if (saved) closeScreen("Paket kaydedildi.");
  }

  async function copy() {
    if (JSON.stringify(form) !== initial) {
      await inform("Önce değişiklikleri kaydet", "Paketi kopyalamadan önce yaptığın değişiklikleri kaydet.");
      return;
    }
    if (updateData((next) => copyPackage(next, packageId))) closeScreen("Paket kopyalandı.");
  }

  async function remove() {
    const savedName = activeProgram(data).packages.find((pkg) => pkg.id === packageId).name;
    if (!await confirmDanger("Paket silinsin mi?", `${savedName} silinecek ve geri alınamaz. Geçmiş antrenmanların durur.`, "Paketi sil")) return;
    if (updateData((next) => deletePackage(next, packageId))) closeScreen("Paket silindi.");
  }

  return [
    screenHead(isNew ? "Yeni Paket" : "Paketi Düzenle", () => showTab("packages")),
    el("section", { class: "card form" },
      el("div", { class: "field" }, name.label, name.input),
      el("div", { class: "field" }, subtitle.label, subtitle.input),
      colorPicker(form),
      el("div", { class: "order" }, order, earlier, later)),
    el("h3", { class: "screen-title" }, "Hareketler"),
    list,
    el("button", { class: "button", onclick: addItem }, "+ Hareket Ekle"),
    el("button", { class: "primary", onclick: save }, "Kaydet"),
    ...(isNew ? [] : [el("div", { class: "set-actions" },
      el("button", { class: "button", onclick: copy }, "Paketi Kopyala"),
      el("button", { class: "button danger", onclick: remove }, "Paketi Sil"))]),
  ];
}
