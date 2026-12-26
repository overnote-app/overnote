import { confirmDanger, el, inform, screenHead, withColor } from "../dom.js";
import {
  applyWorkoutForm, exerciseName, knownExercises, packageInfo, toDateInput, withDate, workoutToForm,
} from "../logic.js";
import { exerciseCard, exerciseList, extraExerciseCard } from "./exercise-card.js";

export function renderWorkoutDetail({ data, draft, params: { workoutId }, showTab, closeScreen, updateData, setUnsavedCheck }) {
  const workout = data.workouts.find((w) => w.id === workoutId);
  if (!workout) return [screenHead("Antrenman bulunamadı", () => showTab("history"))]; // başka sekmede silinmiş olabilir

  const form = workoutToForm(workout);
  const date = el("input", { id: "workout-date", type: "date", max: toDateInput(Date.now()) });
  date.value = toDateInput(workout.startedAt);
  const snapshot = () => JSON.stringify([form, date.value]);
  const initial = snapshot();
  setUnsavedCheck(() => snapshot() !== initial);

  const { name, color } = packageInfo(data, workout);
  const exercises = knownExercises(data, draft);

  const createCard = (exercise) => {
    const card = exerciseCard(exercise, {
      name: exerciseName(data, exercise),
      minSets: 0,
      removeText: "bu kayıttan çıkarılacak.",
      onchange: () => {},
      onremove: () => {
        form.exercises.splice(form.exercises.indexOf(exercise), 1);
        card.remove();
      },
    });
    return card;
  };
  const list = exerciseList(form.exercises.map(createCard));

  const note = el("textarea", { id: "workout-note", rows: "3" });
  note.value = form.note;
  note.addEventListener("input", () => { form.note = note.value; });

  async function save() {
    const startedAt = withDate(workout.startedAt, date.value);
    if (startedAt === null || date.value > toDateInput(Date.now())) {
      await inform("Tarihi kontrol et", "Bugün veya daha eski bir tarih seç.");
      date.focus();
      return;
    }
    const edited = { ...form, startedAt };
    if (!applyWorkoutForm(structuredClone(data), edited)) {
      inform("Kayıtta hiç set yok", "En az bir set yaz. Kaydı tamamen kaldırmak için Antrenmanı Sil'i kullan.");
      return;
    }
    if (updateData((next) => applyWorkoutForm(next, edited))) closeScreen("Değişiklikler kaydedildi.");
  }

  async function remove() {
    if (!await confirmDanger("Antrenman silinsin mi?", "Bu kayıt geçmişten ve grafiklerden silinecek, geri alınamaz.", "Antrenmanı sil")) return;
    if (updateData((next) => { next.workouts = next.workouts.filter((w) => w.id !== workoutId); })) closeScreen("Antrenman silindi.");
  }

  return [
    screenHead("Antrenman Detayı", () => showTab("history")),
    withColor(el("section", { class: "card" },
      el("div", { class: "meta" }, el("h3", { class: "tag" }, name)),
      el("div", { class: "field date-field" }, el("label", { for: "workout-date" }, "Tarih"), date)), color),
    list,
    extraExerciseCard(form, exercises, (exercise) => {
      form.exercises.push(exercise);
      const card = createCard(exercise);
      list.append(card);
      card.scrollIntoView({ block: "center" });
    }),
    el("section", { class: "card" }, el("label", { for: "workout-note" }, "Antrenman notu"), note),
    el("button", { class: "primary", onclick: save }, "Kaydet"),
    el("button", { class: "button danger", onclick: remove }, "Antrenmanı Sil"),
  ];
}
