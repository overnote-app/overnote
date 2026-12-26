import { el, emptyState, playIcon, withColor } from "../dom.js";
import { activeProgram, formatLongDate, formatShortDate, lastDoneAt, packageInfo } from "../logic.js";

function packageCard(pkg, { data, startWorkout, openScreen }) {
  const doneAt = lastDoneAt(data.workouts, pkg.id);
  const card = el("section", { class: "card package" },
    el("div", { class: "top" },
      el("div", { class: "meta" },
        el("h3", { class: "tag" }, pkg.name),
        el("span", { class: "last" }, doneAt === null ? "Henüz yapılmadı" : `Son: ${formatShortDate(doneAt)}`)),
      el("button", { class: "button", "aria-label": `${pkg.name} paketini düzenle`, onclick: () => openScreen("edit", { packageId: pkg.id }) }, "Düzenle")),
    pkg.subtitle ? el("p", { class: "subtitle" }, pkg.subtitle) : null,
    el("ul", { class: "chips" }, pkg.items.map((item) =>
      el("li", {},
        `${data.exercises[item.exerciseId]?.name ?? "Adsız hareket"} `,
        el("span", {}, item.targetReps ? `${item.targetSets}×${item.targetReps}` : `${item.targetSets} set`)))),
    el("div", { class: "bottom" },
      el("span", { class: "count" }, `${pkg.items.length} hareket`),
      el("button", { class: "button start", onclick: () => startWorkout(pkg) }, playIcon(), "Antrenmana Başla")));
  return withColor(card, pkg.color);
}

function continueCard({ data, draft, showTab }) {
  const { name, color } = packageInfo(data, draft);
  return withColor(el("section", { class: "card package" },
    el("p", { class: "eyebrow" }, "Yarım kalan antrenman"),
    el("div", { class: "top" },
      el("div", { class: "meta" },
        el("h3", { class: "tag" }, name),
        el("span", { class: "last" }, formatLongDate(draft.startedAt))),
      el("button", { class: "button", onclick: () => showTab("workout") }, "Devam Et"))), color);
}

export function renderPackages(app) {
  const { data, draft, openScreen } = app;
  const program = activeProgram(data);
  return [
    ...(draft ? [continueCard(app)] : []),
    el("h2", { class: "program-title" },
      el("button", { onclick: () => openScreen("programs") },
        el("span", {}, program.name),
        el("span", { class: "link" }, "Programlarım ›"))),
    ...(program.packages.length
      ? program.packages.map((pkg) => packageCard(pkg, app))
      : [emptyState("İlk paketini oluştur", "Bu programda henüz paket yok.")]),
    el("button", { class: "new-package", onclick: () => openScreen("edit", { packageId: null }) }, "+ Yeni Paket"),
  ];
}
