import { el, emptyState, withColor } from "../dom.js";
import {
  exerciseName, formatLongDate, knownExercises, lastPerformanceText, packageInfo, parseReps, parseWeight, previousBests, setRecord,
} from "../logic.js";
import { exerciseCard, exerciseList, extraExerciseCard } from "./exercise-card.js";

function draftCard(exercise, { data, draft, saveDraft }) {
  const bests = previousBests(data.workouts, exercise.exerciseId, draft.startedAt);
  const card = exerciseCard(exercise, {
    name: exerciseName(data, exercise),
    lastTime: lastPerformanceText(data.workouts, exercise.exerciseId),
    minSets: 1,
    isRecord: (set) => setRecord({ weight: parseWeight(set.weight), reps: parseReps(set.reps) }, bests) !== null,
    removeText: "bu antrenmandan çıkarılacak. Paketin değişmez.",
    onchange: saveDraft,
    onremove: () => {
      draft.exercises.splice(draft.exercises.indexOf(exercise), 1);
      card.remove();
      saveDraft();
    },
  });
  return card;
}

export function renderWorkout(app) {
  const { data, draft, showTab, saveDraft, discardDraft, finishWorkout } = app;
  if (!draft) {
    return [emptyState("Açık antrenman yok", "Başlamak için bir paket seç.", "Paketlere git", () => showTab("packages"))];
  }

  const { name, color } = packageInfo(data, draft);
  const list = exerciseList(draft.exercises.map((exercise) => draftCard(exercise, app)));
  const extra = extraExerciseCard(draft, knownExercises(data, draft), (exercise) => {
    draft.exercises.push(exercise);
    saveDraft();
    const card = draftCard(exercise, app);
    list.append(card);
    card.scrollIntoView({ block: "center" });
  });

  const note = el("textarea", { id: "workout-note", rows: "3" });
  note.value = draft.note;
  note.addEventListener("input", () => {
    draft.note = note.value;
    saveDraft();
  });

  return [
    withColor(el("section", { class: "workout-head" },
      el("div", { class: "meta" },
        el("h2", { class: "tag" }, name),
        el("span", { class: "last" }, formatLongDate(draft.startedAt))),
      el("button", { class: "button", onclick: discardDraft }, "Vazgeç")), color),
    list,
    extra,
    el("section", { class: "card" },
      el("label", { for: "workout-note" }, "Antrenman notu"),
      note),
    el("button", { class: "primary", onclick: finishWorkout }, "Kaydet ve Bitir"),
  ];
}
