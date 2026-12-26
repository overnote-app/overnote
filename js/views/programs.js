import { askText, confirmDanger, el, screenHead } from "../dom.js";
import { activeProgram, addProgram, clonePackages, deleteProgram } from "../logic.js";
import { createPplPackages } from "../seed.js";

function programCard(program, { data, updateData, closeScreen, refresh }) {
  const isActive = program.id === data.activeProgramId;

  async function rename() {
    const name = await askText("Program adını değiştir", "Program adı", program.name, "Kaydet");
    if (name !== null && updateData((next) => { next.programs.find((p) => p.id === program.id).name = name; })) refresh();
  }
  function activate() {
    if (updateData((next) => { next.activeProgramId = program.id; })) closeScreen(`Etkin program: ${program.name}`);
  }
  async function remove() {
    if (!await confirmDanger("Program silinsin mi?",
      `${program.name} ve içindeki paketler silinecek, geri alınamaz. Geçmiş antrenmanların durur.`, "Programı sil")) return;
    if (updateData((next) => deleteProgram(next, program.id))) refresh();
  }

  return el("section", { class: "card" },
    el("div", { class: "program-head" },
      el("h3", {}, program.name),
      isActive ? el("span", { class: "badge" }, "Etkin") : null),
    el("p", {}, program.packages.length ? program.packages.map((pkg) => pkg.name).join(" • ") : "Henüz paket yok"),
    el("div", { class: "program-actions" },
      isActive ? null : el("button", { class: "button", onclick: activate }, "Etkin Yap"),
      el("button", { class: "button", onclick: rename }, "Adını Değiştir"),
      isActive ? null : el("button", { class: "button danger", onclick: remove }, "Sil")));
}

export function renderPrograms(app) {
  const { data, draft, updateData, showTab, closeScreen } = app;
  const current = activeProgram(data);

  const create = (suggestedName, packagesFor) => async () => {
    const name = await askText("Yeni program", "Program adı", suggestedName, "Oluştur");
    if (name !== null && updateData((next) => addProgram(next, name, packagesFor(next)))) closeScreen(`Etkin program: ${name}`);
  };

  return [
    screenHead("Programlarım", () => showTab("packages")),
    ...data.programs.map((program) => programCard(program, app)),
    el("section", { class: "card" },
      el("h3", {}, "Yeni program"),
      el("p", {}, "Yeni program etkin olur. Diğer programların kayıtlı durur."),
      el("div", { class: "stack" },
        el("button", { class: "button", onclick: create("", () => []) }, "Boş başla"),
        el("button", { class: "button", onclick: create(`${current.name} (kopya)`, (next) => clonePackages(activeProgram(next).packages)) },
          `${current.name} programını kopyala`),
        el("button", { class: "button", onclick: create("PPL", (next) => createPplPackages(next, draft)) }, "Hazır PPL'den başla"))),
  ];
}
