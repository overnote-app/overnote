import { test } from "node:test";
import assert from "node:assert/strict";
import { firstUnusedColor, COLORS } from "../js/colors.js";
import {
  activeProgram, addProgram, clonePackages, copyPackage, createDraft, createExtraExercise, deletePackage, deleteProgram,
  duplicateIndex, finishDraft, findExerciseByName, isValidData, lastPerformanceText, packageInfo, resolveItems, suggestNames,
} from "../js/logic.js";
import { createInitialData, createPplPackages } from "../js/seed.js";

const NOW = new Date(2026, 11, 26).getTime();
function withHistory() {
  const data = createInitialData();
  const [push] = data.programs[0].packages;
  const draft = createDraft(push, data, NOW);
  draft.exercises[0].sets[0] = { weight: "60", reps: "10", rir: "" };
  return finishDraft(draft, data);
}
const formItems = (data, pkg) => pkg.items.map((item) => ({ ...item, name: data.exercises[item.exerciseId].name }));
const noAsk = () => assert.fail("soru sorulmamalıydı");

test("geçmişi olan hareket 'aynı' seçilince kimlik ve Geçen sefer korunur", async () => {
  const data = withHistory();
  const [push] = data.programs[0].packages;
  const items = formItems(data, push);
  const id = items[0].exerciseId;
  items[0].name = "Eğimli Press";
  const asked = [];
  const result = await resolveItems(items, push.id, data, null, async (...names) => (asked.push(names), "same"));
  assert.deepEqual(asked, [["Incline Dumbbell Press", "Eğimli Press"]]);
  assert.equal(result[0].exerciseId, id);
  assert.equal("name" in result[0], false);
  assert.equal(data.exercises[id].name, "Eğimli Press");
  assert.equal(lastPerformanceText(data.workouts, id, NOW), "Geçen sefer (26 Ara): 60×10");
});

test("'farklı' seçilince yeni kimlik açılır, eskisi durur; vazgeçilince null", async () => {
  const data = withHistory();
  const [push] = data.programs[0].packages;
  const items = formItems(data, push);
  const id = items[0].exerciseId;
  items[0].name = "Smith Press";
  assert.equal(await resolveItems(items, push.id, structuredClone(data), null, async () => null), null);
  const result = await resolveItems(items, push.id, data, null, async () => "different");
  assert.notEqual(result[0].exerciseId, id);
  assert.equal(data.exercises[id].name, "Incline Dumbbell Press");
  assert.equal(data.exercises[result[0].exerciseId].name, "Smith Press");
});

test("mevcut bir hareketin adı yazılırsa sormadan o kimlik kullanılır", async () => {
  const data = withHistory();
  const [push] = data.programs[0].packages;
  const items = formItems(data, push);
  items[0].name = " LAT PULLDOWN ";
  items.push({ exerciseId: null, name: "hack squat", targetSets: 3, targetReps: "", note: "" });
  const count = Object.keys(data.exercises).length;
  const result = await resolveItems(items, push.id, data, null, noAsk);
  assert.equal(data.exercises[result[0].exerciseId].name, "Lat Pulldown");
  assert.equal(data.exercises[result.at(-1).exerciseId].name, "Hack Squat");
  assert.equal(Object.keys(data.exercises).length, count);
});

test("yalnızca harf düzeltmesi ve hiç kullanılmamış hareket sormadan düzelir", async () => {
  const data = withHistory();
  const [push, pull] = data.programs[0].packages;
  const items = formItems(data, push);
  items[0].name = "INCLINE dumbbell press";
  const result = await resolveItems(items, push.id, data, null, noAsk);
  assert.equal(data.exercises[result[0].exerciseId].name, "INCLINE dumbbell press");

  const pullItems = formItems(data, pull);
  pullItems[0].name = "Barfiks";
  const pullResult = await resolveItems(pullItems, pull.id, data, null, noAsk);
  assert.equal(pullResult[0].exerciseId, pull.items[0].exerciseId);
});

test("başka programda da kullanılan hareket sorulmadan değişmez", async () => {
  const data = createInitialData();
  addProgram(data, "İkinci", clonePackages(activeProgram(data).packages));
  const [push] = activeProgram(data).packages;
  const items = formItems(data, push);
  items[0].name = "Başka";
  let asked = 0;
  await resolveItems(items, push.id, data, null, async () => (asked++, "different"));
  assert.equal(asked, 1);
});

test("adlar yer değiştirince iki satır aynı kimliğe düşmez", async () => {
  const data = withHistory();
  const [push] = data.programs[0].packages;
  const items = formItems(data, push).slice(0, 2);
  items[0].name = "Machine Chest Press";
  items[1].name = "Yepyeni";
  const result = await resolveItems(items, push.id, data, null, async () => "same");
  assert.notEqual(result[0].exerciseId, result[1].exerciseId);
  assert.deepEqual(result.map((item) => data.exercises[item.exerciseId].name), ["Machine Chest Press", "Yepyeni"]);
});

test("açık antrenmanda yeni eklenen hareket pakete yazılınca aynı kimliği alır", async () => {
  const data = createInitialData();
  const [push] = data.programs[0].packages;
  const draft = createDraft(push, data, NOW);
  const extra = createExtraExercise("Dips", draft, data);
  draft.exercises.push(extra);
  const result = await resolveItems([{ exerciseId: null, name: "dips", targetSets: 3, targetReps: "", note: "" }], "yeni", data, draft, noAsk);
  assert.equal(result[0].exerciseId, extra.exerciseId);
  assert.equal(data.exercises[extra.exerciseId].name, "Dips");
});

test("program ekleme, kopyalama ve geri dönme iki programı da korur; hareketler ortaktır", () => {
  const data = withHistory();
  const before = structuredClone(data.programs[0]);
  const count = Object.keys(data.exercises).length;
  addProgram(data, "İkinci PPL", createPplPackages(data));
  assert.equal(Object.keys(data.exercises).length, count);
  assert.equal(activeProgram(data).name, "İkinci PPL");
  assert.equal(activeProgram(data).packages[0].items[0].exerciseId, before.packages[0].items[0].exerciseId);
  assert.notEqual(activeProgram(data).packages[0].id, before.packages[0].id);
  data.activeProgramId = before.id;
  assert.deepEqual(activeProgram(data), before);
  assert.ok(isValidData(data));
});

test("etkin program silinmez; silinen programın geçmişi son ad ve rengiyle durur", () => {
  const data = withHistory();
  const [first] = data.programs;
  deleteProgram(data, first.id);
  assert.equal(data.programs.length, 1);
  Object.assign(first.packages[0], { name: "İtiş", color: "pink" });
  addProgram(data, "Boş", []);
  deleteProgram(data, first.id);
  assert.equal(data.programs.length, 1);
  assert.deepEqual(packageInfo(data, data.workouts[0]), { name: "İtiş", color: "pink" });
});

test("paket kopyalama ve silme", () => {
  const data = withHistory();
  const [push] = activeProgram(data).packages;
  copyPackage(data, push.id);
  assert.deepEqual(activeProgram(data).packages.map((p) => p.name), ["PUSH", "PUSH (kopya)", "PULL", "LEGS"]);
  assert.notEqual(activeProgram(data).packages[1].id, push.id);
  deletePackage(data, push.id);
  assert.deepEqual(activeProgram(data).packages.map((p) => p.name), ["PUSH (kopya)", "PULL", "LEGS"]);
  assert.equal(data.workouts.length, 1);
  assert.ok(findExerciseByName(data.exercises, "Incline Dumbbell Press"));
});

test("öneriler, çift ad ve boş renk", () => {
  const { exercises, programs } = createInitialData();
  assert.deepEqual(suggestNames(exercises, "ınc"), ["Incline Dumbbell Press"]);
  assert.equal(suggestNames(exercises, "cable")[0], "Cable Lateral Raise");
  assert.equal(suggestNames(exercises, "cable").length, 5);
  assert.deepEqual(suggestNames(exercises, " "), []);
  assert.deepEqual(suggestNames(exercises, "hack squat"), []);
  assert.equal(duplicateIndex(["Incline", "Dips", "İNCLİNE "]), 2);
  assert.equal(duplicateIndex(["a", "b"]), -1);
  assert.equal(firstUnusedColor(programs[0].packages), "red");
  assert.equal(firstUnusedColor([{ color: "red" }]), "orange");
  assert.equal(firstUnusedColor(COLORS.map(({ id }) => ({ color: id }))), "red");
});
