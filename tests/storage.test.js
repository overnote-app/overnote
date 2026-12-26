import { test } from "node:test";
import assert from "node:assert/strict";
import { createStorage } from "../js/storage.js";
import { SCHEMA_VERSION, activeProgram, isValidData } from "../js/logic.js";

function fakeBackend(initial = {}, { full = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    full,
    getItem: (key) => map.get(key) ?? null,
    setItem(key, value) {
      if (this.full) throw new Error("QuotaExceededError");
      map.set(key, String(value));
    },
    removeItem: (key) => map.delete(key),
    key: (index) => [...map.keys()][index] ?? null,
    get length() { return map.size; },
  };
}
const open = (backend, persist) => createStorage(() => backend, persist);
const corruptCopies = (backend) => [...backend.map].filter(([key]) => key.startsWith("overnote:bozuk:")).map(([, raw]) => raw);
const draft = (note = "") => ({
  id: "d1", packageId: "p1", packageName: "Push", packageColor: "green", startedAt: 1, note,
  exercises: [{ exerciseId: "e1", name: "Curl", targetReps: "8", note: "", sets: [{ weight: "57,", reps: "", rir: "" }] }],
});

test("ilk açılışta tarifteki PPL gelir ve geçerlidir", () => {
  const { data, draft, problem } = open(fakeBackend()).load();
  assert.equal(problem, null);
  assert.equal(draft, null);
  assert.ok(isValidData(data));
  assert.equal(activeProgram(data).name, "PPL");
  const packages = activeProgram(data).packages;
  assert.deepEqual(packages.map((p) => [p.name, p.color, p.items.length]),
    [["PUSH", "green", 6], ["PULL", "blue", 6], ["LEGS", "yellow", 5]]);
  assert.deepEqual(packages.map((p) => p.items.reduce((sum, i) => sum + i.targetSets, 0)), [19, 18, 16]);
});

test("yeniden açılınca aynı veri ve kimlikler durur", () => {
  const backend = fakeBackend();
  const first = open(backend).load().data;
  assert.deepEqual(open(backend).load().data, first);
});

test("silinen hazır paketler geri gelmez", () => {
  const backend = fakeBackend();
  const storage = open(backend);
  const { data } = storage.load();
  data.programs[0].packages = [];
  assert.equal(storage.saveData(data), true);
  assert.deepEqual(open(backend).load().data.programs[0].packages, []);
});

test("taslak notuyla ve yarım yazılmış değeriyle saklanır, sonra silinebilir", () => {
  const backend = fakeBackend();
  const storage = open(backend);
  storage.load();
  assert.equal(storage.saveDraft(draft("omuz ağrıdı")), true);
  assert.deepEqual(open(backend).load().draft, draft("omuz ağrıdı"));
  storage.clearDraft();
  assert.equal(open(backend).load().draft, null);
});

test("antrenmanı kaydedilmiş artık taslak açılışta temizlenir", () => {
  const backend = fakeBackend();
  const storage = open(backend);
  const { data } = storage.load();
  storage.saveDraft(draft());
  data.workouts.push({ ...draft(), exercises: [] });
  storage.saveData(data);
  assert.equal(open(backend).load().draft, null);
  assert.equal(backend.map.has("overnote:draft"), false);
});

for (const [name, raw] of [["yarım JSON", '{"programs": ['], ["boş metin", ""], ["null", "null"], ["eksik alan", '{"meta":{"schemaVersion":1}}']]) {
  test(`bozuk veri ayrı saklanır ve bildirilir: ${name}`, () => {
    const backend = fakeBackend({ "overnote:data": raw });
    const storage = open(backend);
    const { data, problem } = storage.load();
    assert.equal(problem, null);
    assert.ok(isValidData(data));
    assert.deepEqual(corruptCopies(backend), [raw]);
    // Uyarı, kullanıcı kapatana kadar sonraki açılışlarda da durur.
    const reopened = open(backend);
    reopened.load();
    assert.equal(reopened.hasCorruptNotice(), true);
    reopened.dismissCorruptNotice();
    assert.equal(reopened.hasCorruptNotice(), false);
    assert.deepEqual(corruptCopies(backend), [raw]);
  });
}

test("bozuk taslak geçmişi etkilemez", () => {
  const backend = fakeBackend();
  const before = open(backend).load().data;
  backend.map.set("overnote:draft", "{bozuk");
  const result = open(backend).load();
  assert.deepEqual(result.data, before);
  assert.equal(result.draft, null);
  assert.deepEqual(corruptCopies(backend), ["{bozuk"]);
});

test("bozuk verinin kopyası alınamazsa üzerine yazılmaz", () => {
  const backend = fakeBackend({ "overnote:data": "{bozuk" }, { full: true });
  const storage = open(backend);
  const { data, problem } = storage.load();
  assert.equal(problem, "unreadable");
  backend.full = false;
  assert.equal(storage.saveData(data), false);
  assert.equal(backend.map.get("overnote:data"), "{bozuk");
});

test("daha yeni sürümün verisine dokunulmaz", () => {
  const raw = JSON.stringify({ meta: { schemaVersion: SCHEMA_VERSION + 1 } });
  const backend = fakeBackend({ "overnote:data": raw });
  const storage = open(backend);
  const { data, problem } = storage.load();
  assert.equal(problem, "newer");
  assert.equal(storage.saveData(data), false);
  assert.equal(backend.map.get("overnote:data"), raw);
});

test("saklama engelliyse uygulama yine açılır", () => {
  const storage = createStorage(() => { throw new Error("SecurityError"); });
  const { data, problem } = storage.load();
  assert.equal(problem, "unavailable");
  assert.ok(isValidData(data));
  assert.equal(storage.saveData(data), false);
  assert.equal(storage.hasCorruptNotice(), false);
});

test("yer kalmadığında kayıt false döner, eski kayıt durur", (t) => {
  t.mock.method(console, "error", () => {});
  const backend = fakeBackend();
  const storage = open(backend);
  const { data } = storage.load();
  const before = backend.map.get("overnote:data");
  backend.full = true;
  data.programs[0].name = "Yeni";
  assert.equal(storage.saveData(data), false);
  assert.equal(backend.map.get("overnote:data"), before);
});

test("kalıcı saklama ilk kullanıcı kaydında bir kez istenir", () => {
  let calls = 0;
  const storage = open(fakeBackend(), () => calls++);
  const { data } = storage.load();
  assert.equal(calls, 0);
  storage.saveData(data);
  storage.saveData(data);
  assert.equal(calls, 1);
});

test("yedek yüklenince veri ve taslak birlikte değişir", () => {
  const backend = fakeBackend();
  const storage = open(backend);
  const { data } = storage.load();
  storage.saveDraft(draft("eski"));
  const incoming = structuredClone(data);
  incoming.programs[0].name = "Gelen";
  assert.equal(storage.replaceAll(incoming, null), true);
  assert.deepEqual(open(backend).load(), { data: incoming, draft: null, problem: null });
  assert.equal(storage.replaceAll(data, draft("gelen")), true);
  assert.equal(open(backend).load().draft.note, "gelen");
});

test("yedeğin taslağı yazılamazsa eski veri ve taslak geri gelir", (t) => {
  t.mock.method(console, "error", () => {});
  const backend = fakeBackend();
  const storage = open(backend);
  const { data } = storage.load();
  storage.saveDraft(draft("eski"));
  const before = [...backend.map];
  const setItem = backend.setItem.bind(backend);
  backend.setItem = (key, value) => {
    if (value.includes("sığmayan")) throw new Error("QuotaExceededError");
    setItem(key, value);
  };
  const incoming = structuredClone(data);
  incoming.programs[0].name = "Gelen";
  assert.equal(storage.replaceAll(incoming, draft("sığmayan")), false);
  assert.deepEqual([...backend.map], before);
});

test("tüm verileri silmek bozuk kopyaları da siler, başka uygulamaya dokunmaz", () => {
  const backend = fakeBackend({ "overnote:data": "{bozuk", baska: "1" });
  const storage = open(backend);
  storage.load();
  storage.saveDraft(draft());
  assert.equal(storage.deleteEverything(), true);
  assert.deepEqual([...backend.map.keys()], ["baska"]);
  assert.equal(storage.load().data.programs[0].name, "PPL");
});
