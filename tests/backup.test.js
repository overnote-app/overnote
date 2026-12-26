import { test } from "node:test";
import assert from "node:assert/strict";
import { backupFileName, createBackup, readBackup } from "../js/backup.js";
import { SCHEMA_VERSION, addProgram, createDraft, finishDraft } from "../js/logic.js";
import { createInitialData } from "../js/seed.js";

function sample() {
  let data = createInitialData();
  const [push] = data.programs[0].packages;
  const done = createDraft(push, data);
  done.note = 'Not "tırnak" <b>ğüşıİ</b>\nikinci satır';
  done.exercises[0].sets[0] = { weight: "57,5", reps: "", rir: "3+" };
  data = finishDraft(done, data);
  addProgram(data, "Upper / Lower", []);
  const draft = createDraft(push, data);
  draft.exercises[1].sets[0].weight = "60,";
  return { data, draft };
}

test("aktarılan yedek okununca her şey aynıdır", () => {
  const { data, draft } = sample();
  assert.deepEqual(readBackup(createBackup(data, draft)), { data, draft });
  assert.deepEqual(readBackup("\uFEFF" + createBackup(data, null)), { data, draft: null });
  assert.equal(JSON.parse(createBackup(data, draft)).schemaVersion, SCHEMA_VERSION);
});

test("dosya adı yerel tarihi taşır", () => {
  assert.equal(backupFileName(new Date(2026, 0, 5, 0, 10).getTime()), "antrenman-yedek-2026-01-05.json");
});

test("hatalı dosyalar reddedilir", () => {
  const { data, draft } = sample();
  const full = createBackup(data, draft);
  const broken = (change) => {
    const backup = JSON.parse(full);
    change(backup);
    return JSON.stringify(backup);
  };
  for (const text of [
    "", "null", "[]", "merhaba", full.slice(0, -20), '{"workouts":[]}',
    broken((b) => { delete b.data.workouts; }),
    broken((b) => { b.data.workouts[0].startedAt = "dün"; }),
    broken((b) => { b.data.workouts[0].exercises[0].sets[0].weight = "57,5"; }),
    broken((b) => { b.data.activeProgramId = "yok"; }),
    broken((b) => { b.data.workouts[0].startedAt = 1e20; }),
    broken((b) => { b.data.workouts.push(b.data.workouts[0]); }),
    broken((b) => { b.data.workouts[0].exercises[0].sets[0].weight = -5; }),
    broken((b) => { b.data.workouts[0].exercises[0].sets[0].reps = 1.5; }),
    broken((b) => { b.data.workouts[0].exercises[0].sets[0].rir = "çok"; }),
    broken((b) => { b.data.programs[0].packages[0].items[0].targetSets = 1e7; }),
    broken((b) => { b.data.programs[0].packages[0].items[0].exerciseId = "yok"; }),
    broken((b) => { b.draft.exercises = null; }),
  ]) assert.deepEqual(readBackup(text), { error: "invalid" }, text.slice(0, 40));
  assert.deepEqual(readBackup(broken((b) => { b.schemaVersion = SCHEMA_VERSION + 1; })), { error: "newer" });
});
