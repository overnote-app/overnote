import { test } from "node:test";
import assert from "node:assert/strict";
import { labelIndexes, niceTicks } from "../js/chart.js";
import {
  applyWorkoutForm, estimateOneRepMax, exerciseProgress, formatRecord, isValidData, lastPerformance, performedExercises,
  previousBests, setRecord, toDateInput, withDate, workoutRecords, workoutToForm,
} from "../js/logic.js";
import { createInitialData } from "../js/seed.js";

const DAY = 86400000;
const NOW = new Date(2026, 11, 26, 18, 30).getTime();
const set = (weight, reps, rir = "") => ({ weight, reps, rir });
const workout = (id, daysAgo, exercises) => ({
  id, packageId: "p", packageName: "PUSH", packageColor: "green", startedAt: NOW - daysAgo * DAY, note: "",
  exercises: Object.entries(exercises).map(([exerciseId, sets]) => ({ exerciseId, name: exerciseId, targetReps: "8", sets })),
});

test("60×10 varken 62,5×6 ağırlık, 60×11 tekrar rekorudur; ilk kayıt rekor değildir", () => {
  const workouts = [workout("a", 3, { x: [set(60, 10), set(50, 12)] })];
  const bests = previousBests(workouts, "x", NOW);
  assert.equal(setRecord(set(62.5, 6), bests), "weight");
  assert.equal(setRecord(set(62.5, null), bests), "weight");
  assert.equal(setRecord(set(60, 11), bests), "reps");
  assert.equal(setRecord(set(60, 10), bests), null);
  assert.equal(setRecord(set(60, null), bests), null);
  assert.equal(setRecord(set(null, 50), bests), null);
  assert.equal(setRecord(set(55, 20), bests), null, "bu ağırlık daha önce yapılmadı");
  assert.equal(setRecord(set(100, 5), previousBests(workouts, "y", NOW)), null);
  assert.equal(setRecord(set(100, 5), previousBests(workouts, "x", NOW - 3 * DAY)), null, "yalnızca önceki antrenmanlar");
});

test("yarım setler: yalnız KG tekrar rekoruna temel olmaz, yalnız tekrar ağırlığa temel olmaz", () => {
  const bests = previousBests([workout("a", 3, { x: [set(60, null)], y: [set(null, 12)] })], "x", NOW);
  assert.equal(setRecord(set(60, 5), bests), null);
  assert.equal(setRecord(set(65, 5), bests), "weight");
  assert.equal(previousBests([workout("a", 3, { y: [set(null, 12)] })], "y", NOW).maxWeight, null);
});

test("özet: hareket başına bir rekor, ağırlık öncelikli", () => {
  const workouts = [workout("a", 3, { x: [set(60, 10)], y: [set(20, 10)], z: [] })];
  const today = workout("b", 0, { x: [set(60, 12), set(62.5, 5), set(65, 3)], y: [set(20, 11), set(20, 13)], z: [set(10, 10)] });
  assert.deepEqual(workoutRecords(workouts, today).map(formatRecord), ["x: 65 kg (ağırlık rekoru)", "y: 20×13 (tekrar rekoru)"]);
});

test("gelişim: tarihe göre sıralı, Yapılmadı girmez, 1RM yalnız tam setlerden", () => {
  const workouts = [
    workout("b", 1, { x: [set(65, null), set(60, 10)] }),
    workout("a", 5, { x: [set(50, 10), set(55, 3)] }),
    workout("c", 0, { x: [] }),
    workout("d", 3, { x: [set(null, 8)] }),
  ];
  const progress = exerciseProgress(workouts, "x");
  assert.equal(progress.metric, "weight");
  assert.deepEqual(progress.points.map((p) => p.y), [55, 65]);
  assert.equal(progress.sessions.length, 3);
  assert.equal(progress.best, 65);
  assert.equal(progress.oneRepMax, 80);
  assert.equal(estimateOneRepMax(set(100, 1)), 100);
  assert.equal(estimateOneRepMax(set(null, 5)), null);
});

test("hiç ağırlık yazılmadıysa grafik tekrar gösterir, 1RM gizlenir", () => {
  const progress = exerciseProgress([workout("a", 2, { x: [set(null, 8), set(null, 12)] })], "x");
  assert.deepEqual([progress.metric, progress.best, progress.oneRepMax, progress.points.map((p) => p.y)], ["reps", 12, null, [12]]);
  assert.equal(exerciseProgress([workout("a", 2, { x: [set(0, null)] })], "x").points.length, 1);
});

test("geçmiş kaydı düzenlenir: set, not, tarih, yeni hareket", () => {
  const data = { ...createInitialData(), workouts: [workout("a", 1, { x: [set(57.5, null, "2")], y: [] }), workout("b", 5, { x: [set(70, 5)] })] };
  const form = workoutToForm(data.workouts[0]);
  assert.deepEqual(form.exercises[0].sets, [{ weight: "57,5", reps: "", rir: "2" }]);
  const untouched = structuredClone(data.workouts[0]);
  form.exercises[0].sets[0].reps = "9";
  form.exercises.push({ exerciseId: "new", name: "Dips", targetReps: "", note: "", sets: [{ weight: "", reps: "10", rir: "" }] });
  form.note = " iyi ";
  form.startedAt = withDate(form.startedAt, "2026-12-10");
  assert.deepEqual(data.workouts[0], untouched, "form kaydı doğrudan değiştirmez");
  assert.equal(applyWorkoutForm(data, form), true);
  assert.ok(isValidData(data));
  assert.equal(data.workouts[0].note, "iyi");
  assert.deepEqual(data.workouts[0].exercises[0].sets, [set(57.5, 9, "2")]);
  assert.equal("note" in data.workouts[0].exercises[2], false);
  assert.equal(data.exercises.new.name, "Dips");
  assert.deepEqual(lastPerformance(data.workouts, "x").sets, [set(70, 5)], "tarih değişince Geçen sefer de değişir");
  assert.deepEqual(exerciseProgress(data.workouts, "x").points.map((p) => p.y), [57.5, 70]);
  assert.deepEqual(performedExercises(data).map((e) => e.id).sort(), ["new", "x"]);
});

test("bütün setler silinirse kayıt değişmez", () => {
  const data = { ...createInitialData(), workouts: [workout("a", 1, { x: [set(60, 5)] })] };
  const form = workoutToForm(data.workouts[0]);
  form.exercises[0].sets = [];
  assert.equal(applyWorkoutForm(data, form), false);
  assert.equal(data.workouts[0].exercises[0].sets.length, 1);
});

test("tarih değişince saat korunur", () => {
  assert.equal(toDateInput(NOW), "2026-12-26");
  assert.equal(withDate(NOW, "2026-12-26"), NOW);
  assert.equal(withDate(NOW, "2026-02-03"), new Date(2026, 1, 3, 18, 30).getTime());
  assert.equal(withDate(NOW, ""), null);
});

test("grafik eksenleri: yuvarlak değerler, çakışmayan tarihler", () => {
  for (const [min, max] of [[60, 60], [57.5, 62.5], [0, 0], [1, 2], [8, 200], [5, 5]]) {
    const ticks = niceTicks(min, max);
    assert.ok(ticks[0] <= min && ticks.at(-1) >= max && ticks.length >= 2 && ticks.length <= 6, `${min}-${max}: ${ticks}`);
    assert.ok(ticks[0] >= 0);
  }
  assert.deepEqual(niceTicks(5, 5, 1), [4, 5, 6]);
  const xs = Array.from({ length: 80 }, (_, i) => 42 + i * 3);
  const chosen = labelIndexes(xs);
  assert.deepEqual([chosen[0], chosen.at(-1)], [0, 79]);
  for (let i = 1; i < chosen.length; i++) assert.ok(xs[chosen[i]] - xs[chosen[i - 1]] >= 84);
  assert.deepEqual(labelIndexes([100]), [0]);
});
