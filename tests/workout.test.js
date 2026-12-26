import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDraft, createExtraExercise, findExerciseByName, finishDraft, formatSet, isValidData, isValidDraft, isWeightText,
  lastPerformance, lastPerformanceText, packageInfo, parseReps, parseWeight,
} from "../js/logic.js";
import { createInitialData } from "../js/seed.js";

const NOW = new Date(2026, 11, 26).getTime();
const DAY = 86400000;
const setup = () => {
  const data = createInitialData();
  return { data, push: data.programs[0].packages[0] };
};
const write = (draft, index, rows) => {
  draft.exercises[index].sets = rows.map(([weight = "", reps = "", rir = ""]) => ({ weight, reps, rir }));
};

test("paketten başlayan antrenman boştur, eski değer taşınmaz", () => {
  let { data, push } = setup();
  const first = createDraft(push, data, NOW - DAY);
  write(first, 0, [["60", "10"]]);
  data = finishDraft(first, data);
  const draft = createDraft(push, data, NOW);
  assert.ok(isValidDraft(draft));
  assert.deepEqual(draft.exercises.map((e) => e.sets.length), [3, 3, 4, 3, 3, 3]);
  assert.ok(draft.exercises.every((e) => e.sets.every((s) => s.weight === "" && s.reps === "" && s.rir === "")));
});

test("yalnızca yazılan setler kaydedilir, diğer hareketler Yapılmadı olur", () => {
  const { data, push } = setup();
  const draft = createDraft(push, data, NOW);
  write(draft, 2, [["10", "15"], ["10", "12", "2"], ["", "", "3+"], []]);
  const result = finishDraft(draft, data);
  assert.ok(isValidData(result));
  const [workout] = result.workouts;
  assert.equal(workout.startedAt, NOW);
  assert.deepEqual(workout.exercises.map((e) => e.sets.length), [0, 0, 2, 0, 0, 0]);
  assert.deepEqual(workout.exercises[2].sets[1], { weight: 10, reps: 12, rir: "2" });
  assert.equal(data.workouts.length, 0);
});

test("yarım satırda eksik değer null saklanır", () => {
  const { data, push } = setup();
  const draft = createDraft(push, data, NOW);
  write(draft, 0, [["", "12"], ["60", ""], ["60", "0"]]);
  const { sets } = finishDraft(draft, data).workouts[0].exercises[0];
  assert.deepEqual(sets.map(formatSet), ["-×12", "60×-", "60×-"]);
  assert.equal(sets[0].weight, null);
  assert.equal(sets[2].reps, null);
});

test("kaydedilecek set yoksa antrenman kaydedilmez", () => {
  const { data, push } = setup();
  const draft = createDraft(push, data, NOW);
  assert.equal(finishDraft(draft, data), null);
  write(draft, 0, [["", "0"], ["", "", "2"]]);
  assert.equal(finishDraft(draft, data), null);
});

test("sayılar: virgül ve nokta aynı, geçersiz metin null", () => {
  assert.equal(parseWeight("57,5"), 57.5);
  assert.equal(parseWeight("57.5"), 57.5);
  assert.equal(parseWeight("57,"), 57);
  assert.equal(parseWeight("0"), 0);
  for (const bad of ["", ",", "abc", "1,2,3", "-5"]) assert.equal(parseWeight(bad), null, bad);
  assert.equal(parseReps("12"), 12);
  for (const bad of ["", "0", "1,5"]) assert.equal(parseReps(bad), null, bad);
  assert.ok(isWeightText("57,"));
  assert.ok(!isWeightText("57,5,"));
  assert.equal(formatSet({ weight: 57.5, reps: 8, rir: "3+" }), "57,5×8 (RIR 3+)");
});

test("Geçen sefer, Yapılmadı kayıtlarını atlar ve tarihe göre bakar", () => {
  let { data, push } = setup();
  const id = push.items[0].exerciseId;
  assert.equal(lastPerformanceText(data.workouts, id, NOW), "İlk kayıt");
  const add = (daysAgo, index, rows) => {
    const draft = createDraft(push, data, NOW - daysAgo * DAY);
    write(draft, index, rows);
    data = finishDraft(draft, data);
  };
  add(4, 0, [["60", "10"], ["57,5", "8", "2"]]);
  add(9, 0, [["50", "10"]]);
  add(1, 1, [["40", "10"]]);
  assert.equal(lastPerformanceText(data.workouts, id, NOW), "Geçen sefer (22 Ara): 60×10 · 57,5×8 (RIR 2)");
  assert.equal(lastPerformance(data.workouts, "yok"), null);
});

test("ad eşleştirme I, İ, ı, i ve boşluğu önemsemez", () => {
  const { data } = setup();
  const incline = findExerciseByName(data.exercises, "Incline Dumbbell Press");
  for (const name of ["incline dumbbell press", "  İNCLİNE DUMBBELL PRESS ", "ıncline dumbbell press"]) {
    assert.equal(findExerciseByName(data.exercises, name), incline);
  }
  assert.equal(findExerciseByName(data.exercises, "Incline"), undefined);
});

test("ekstra hareket: bilinen ad aynı kimliği alır, yenisi bitince listeye girer, pakete yazılmaz", () => {
  const { data, push } = setup();
  const draft = createDraft(push, data, NOW);
  assert.equal(createExtraExercise("pec deck FLY", draft, data), null);
  const known = createExtraExercise("lat pulldown", draft, data);
  assert.equal(known.exerciseId, findExerciseByName(data.exercises, "Lat Pulldown").id);
  assert.equal(known.name, "Lat Pulldown");
  assert.equal(known.sets.length, 3);

  const extra = createExtraExercise(' <b>Curl 45"</b> ', draft, data);
  extra.sets[0].reps = "12";
  draft.exercises.push(extra);
  assert.equal(createExtraExercise('<B>curl 45"</B>', draft, data), null);
  const result = finishDraft(draft, data);
  assert.equal(result.exercises[extra.exerciseId].name, '<b>Curl 45"</b>');
  assert.equal(data.exercises[extra.exerciseId], undefined);
  assert.equal(result.programs[0].packages[0].items.length, 6);
});

test("silinen paketin antrenmanı saklanan ad ve renkle, duran paketinki günceliyle görünür", () => {
  const { data, push } = setup();
  const draft = createDraft(push, data, NOW);
  push.name = "Yeni ad";
  push.color = "pink";
  assert.deepEqual(packageInfo(data, draft), { name: "Yeni ad", color: "pink" });
  data.programs[0].packages = [];
  assert.deepEqual(packageInfo(data, draft), { name: "PUSH", color: "green" });
});
