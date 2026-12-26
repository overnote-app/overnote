import { lineChart } from "../chart.js";
import { el, emptyState, withColor } from "../dom.js";
import {
  exerciseName, exerciseProgress, formatNumber, formatSets, formatShortDate, packageInfo, performedExercises,
} from "../logic.js";

// Sekmeler arasında gezerken seçim korunur.
let subTab = "workouts";
let selectedExercise = null;

const SUMMARY_COUNT = 3;

function workoutCard(workout, { data, openScreen }) {
  const { name, color } = packageInfo(data, workout);
  const done = workout.exercises.filter((exercise) => exercise.sets.length);
  const rest = done.length - SUMMARY_COUNT;
  return withColor(el("section", { class: "card history-card" },
    el("div", { class: "top" },
      el("div", { class: "meta" },
        el("h3", { class: "tag" }, name),
        el("span", { class: "last" }, formatShortDate(workout.startedAt))),
      el("button", {
        class: "button stretched", "aria-label": `${name}, ${formatShortDate(workout.startedAt)} detayını aç`,
        onclick: () => openScreen("workoutDetail", { workoutId: workout.id }),
      }, "Detay")),
    el("ul", { class: "history-exercises" },
      done.slice(0, SUMMARY_COUNT).map((exercise) =>
        el("li", {}, el("strong", {}, exerciseName(data, exercise)), el("span", {}, formatSets(exercise.sets)))),
      rest > 0 ? el("li", {}, el("span", {}, `+${rest} hareket`)) : null),
    workout.note ? el("p", { class: "note-preview" }, workout.note) : null), color);
}

function renderWorkouts(app) {
  const workouts = [...app.data.workouts].sort((a, b) => b.startedAt - a.startedAt);
  return workouts.length
    ? workouts.map((workout) => workoutCard(workout, app))
    : [emptyState("Henüz kayıtlı antrenman yok", "Bitirdiğin antrenmanlar burada listelenecek.")];
}

const stat = (label, value) => el("div", { class: "card stat" }, el("span", {}, label), el("strong", {}, value));

function renderProgress({ data, refresh }) {
  const exercises = performedExercises(data);
  if (!exercises.length) return [emptyState("Henüz gösterilecek gelişim yok", "Bir hareketi yapıp kaydedince gelişimi burada görünür.")];
  if (!exercises.some((exercise) => exercise.id === selectedExercise)) selectedExercise = exercises[0].id;

  const select = el("select", { id: "progress-exercise" }, exercises.map(({ id, name }) => el("option", { value: id }, name)));
  select.value = selectedExercise;
  select.addEventListener("change", () => {
    selectedExercise = select.value;
    refresh();
    document.getElementById("progress-exercise").focus();
  });

  const { metric, sessions, best, oneRepMax, points } = exerciseProgress(data.workouts, selectedExercise);
  const isWeight = metric === "weight";
  const format = (value) => (isWeight ? `${formatNumber(value)} kg` : `${value} tekrar`);
  const stats = isWeight
    ? [stat("En yüksek ağırlık", format(best)),
      stat("Tahmini 1RM", oneRepMax === null ? "-" : `${formatNumber(Math.round(oneRepMax * 10) / 10)} kg`)]
    : [stat("En çok tekrar", String(best))];

  return [
    el("section", { class: "card" }, el("label", { for: "progress-exercise" }, "Hareket"), select),
    el("div", { class: "stats" }, stats),
    el("section", { class: "card" },
      el("h3", {}, isWeight ? "En yüksek ağırlık (kg)" : "En çok tekrar"),
      lineChart(points, { formatValue: format, formatDate: formatShortDate, minStep: isWeight ? 0.5 : 1, label: isWeight ? "Ağırlık grafiği" : "Tekrar grafiği" })),
    el("section", { class: "card" },
      el("h3", {}, "Seanslar"),
      el("ul", { class: "history-exercises" }, [...sessions].reverse().map(({ startedAt, sets }) =>
        el("li", {}, el("strong", {}, formatShortDate(startedAt)), el("span", {}, formatSets(sets)))))),
  ];
}

export function renderHistory(app) {
  const tab = (id, label) => el("button", {
    "aria-pressed": String(subTab === id),
    onclick: () => {
      subTab = id;
      app.refresh();
      window.scrollTo(0, 0);
    },
  }, label);
  return [
    el("h2", { class: "screen-title" }, "Geçmiş"),
    el("div", { class: "sub-tabs" }, tab("workouts", "Antrenmanlar"), tab("progress", "Gelişim")),
    ...(subTab === "workouts" ? renderWorkouts(app) : renderProgress(app)),
  ];
}
