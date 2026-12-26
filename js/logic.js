// Ekrandan bağımsız kurallar. Burada DOM ve localStorage kullanılmaz.

export const SCHEMA_VERSION = 1;

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function activeProgram(data) {
  return data.programs.find((program) => program.id === data.activeProgramId);
}

/** Paketin en son yapıldığı zaman (ms); hiç yapılmadıysa null. */
export function lastDoneAt(workouts, packageId) {
  const times = workouts.filter((w) => w.packageId === packageId).map((w) => w.startedAt);
  return times.length ? times.reduce((a, b) => Math.max(a, b)) : null;
}

/** "22 Ara"; başka bir yıldaysa "22 Ara 2025". */
export function formatShortDate(ms, now = Date.now()) {
  const date = new Date(ms);
  const options = { day: "numeric", month: "short" };
  if (date.getFullYear() !== new Date(now).getFullYear()) options.year = "numeric";
  return new Intl.DateTimeFormat("tr-TR", options).format(date);
}

/** "26 Aralık Cumartesi" */
export function formatLongDate(ms) {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" }).format(new Date(ms));
}

// --- Hareket adları ---

/** Karşılaştırma için ad: boşluk ve büyük/küçük harf önemsiz; I, İ, ı, i aynı sayılır. */
export function nameKey(name) {
  return name.normalize("NFC").trim().replace(/[Iİı]/g, "i").toLowerCase();
}

export function findExerciseByName(exercises, name) {
  const key = nameKey(name);
  return Object.values(exercises).find((exercise) => nameKey(exercise.name) === key);
}

/** Kayıtlı hareketler ile yalnızca açık antrenmanda bulunan yeni hareketler. */
export function knownExercises(data, draft) {
  const known = { ...data.exercises };
  for (const { exerciseId, name } of draft?.exercises ?? []) known[exerciseId] ??= { id: exerciseId, name };
  return known;
}

/** Yazılan metne uyan hareket adları; metinle başlayanlar önce gelir. */
export function suggestNames(exercises, text, limit = 5) {
  const key = nameKey(text);
  if (!key) return [];
  const matches = Object.values(exercises)
    .map(({ name }) => ({ name, at: nameKey(name).indexOf(key) }))
    .filter(({ name, at }) => at >= 0 && nameKey(name) !== key);
  return matches
    .sort((a, b) => (a.at > 0) - (b.at > 0) || a.name.localeCompare(b.name, "tr"))
    .slice(0, limit)
    .map(({ name }) => name);
}

/** Hareketin kimliğini döner; ad ilk kez görülüyorsa harekete yeni kimlik açar. data değişir. */
export function registerExercise(data, draft, name) {
  const { id, name: knownName } = findExerciseByName(knownExercises(data, draft), name) ?? { id: newId(), name: name.trim() };
  data.exercises[id] ??= { id, name: knownName };
  return id;
}

/** Hareket geçmişte, açık antrenmanda veya başka bir pakette geçiyor mu? */
function isUsedElsewhere(data, draft, exerciseId, packageId) {
  const has = (list) => list.some((entry) => entry.exerciseId === exerciseId);
  return data.workouts.some((workout) => has(workout.exercises)) || has(draft?.exercises ?? []) ||
    data.programs.some((program) => program.packages.some((pkg) => pkg.id !== packageId && has(pkg.items)));
}

/** Hareketin güncel adı; kayıt yoksa antrenmandaki yedek ad. */
export function exerciseName(data, exercise) {
  return data.exercises[exercise.exerciseId]?.name ?? exercise.name;
}

/** Paket duruyorsa güncel adı ve rengi, silinmişse antrenmanda saklananlar. */
export function packageInfo(data, workout) {
  const pkg = data.programs.flatMap((program) => program.packages).find((p) => p.id === workout.packageId);
  return pkg ? { name: pkg.name, color: pkg.color } : { name: workout.packageName, color: workout.packageColor };
}

// --- Paketler ve programlar ---

/**
 * Düzenleme formundaki hareketleri kimliklerine bağlar. data değişir.
 * items: [{ exerciseId (yeni satırda null), name, targetSets, targetReps, note }]
 * askRename(eskiAd, yeniAd): "same" | "different" | null (vazgeçildi)
 * Vazgeçilirse null döner; data o durumda kaydedilmemelidir.
 */
export async function resolveItems(items, packageId, data, draft, askRename) {
  const taken = new Set();
  const result = [];
  for (const { exerciseId, name, targetSets, targetReps, note } of items) {
    const own = data.exercises[exerciseId];
    const match = findExerciseByName(knownExercises(data, draft), name);
    let id;
    if (own && nameKey(own.name) === nameKey(name)) {
      own.name = name.trim(); // yalnızca yazımı düzeltildi
      id = own.id;
    } else if (own && !match && !taken.has(own.id)) {
      const answer = isUsedElsewhere(data, draft, own.id, packageId) ? await askRename(own.name, name.trim()) : "same";
      if (answer === null) return null;
      if (answer === "same") {
        own.name = name.trim();
        id = own.id;
      }
    }
    id ??= registerExercise(data, draft, name);
    taken.add(id);
    result.push({ exerciseId: id, targetSets, targetReps, note });
  }
  return result;
}

/** Aynı hareket iki kez yazıldıysa ikinci satırın sırası, yoksa -1. */
export function duplicateIndex(names) {
  const keys = names.map(nameKey);
  return keys.findIndex((key, index) => keys.indexOf(key) !== index);
}

const copyName = (name) => `${name} (kopya)`;

export function copyPackage(data, packageId) {
  const { packages } = activeProgram(data);
  const index = packages.findIndex((pkg) => pkg.id === packageId);
  const copy = structuredClone(packages[index]);
  packages.splice(index + 1, 0, { ...copy, id: newId(), name: copyName(copy.name) });
}

/** Silinen paketin son adı ve rengi geçmiş kayıtlarına yazılır; geçmiş aynı görünmeye devam eder. */
function keepPackageInfo(data, packages) {
  for (const workout of data.workouts) {
    const pkg = packages.find((p) => p.id === workout.packageId);
    if (pkg) Object.assign(workout, { packageName: pkg.name, packageColor: pkg.color });
  }
}

export function deletePackage(data, packageId) {
  const program = activeProgram(data);
  keepPackageInfo(data, program.packages.filter((pkg) => pkg.id === packageId));
  program.packages = program.packages.filter((pkg) => pkg.id !== packageId);
}

/** Yeni programı ekler ve etkin yapar. */
export function addProgram(data, name, packages) {
  const program = { id: newId(), name, packages };
  data.programs.push(program);
  data.activeProgramId = program.id;
}

/** Aynı içerikli, yeni kimlikli paketler. */
export function clonePackages(packages) {
  return structuredClone(packages).map((pkg) => ({ ...pkg, id: newId() }));
}

/** Etkin program silinmez. */
export function deleteProgram(data, programId) {
  if (programId === data.activeProgramId) return;
  keepPackageInfo(data, data.programs.find((program) => program.id === programId)?.packages ?? []);
  data.programs = data.programs.filter((program) => program.id !== programId);
}

// --- Sayılar ---

/** Kutuda yazılabilecek metinler. Yazmanın ortasındaki "57," gibi haller de geçerlidir. */
export const isWeightText = (text) => /^\d{0,4}([.,]\d{0,3})?$/.test(text);
export const isRepsText = (text) => /^\d{0,4}$/.test(text);

/** "57,5" ve "57.5" → 57.5; boş veya sayı değilse null. */
export function parseWeight(text) {
  const clean = text.trim();
  return /\d/.test(clean) && isWeightText(clean) ? Number(clean.replace(",", ".")) : null;
}

/** Tam sayı; boş, 0 veya sayı değilse null. */
export function parseReps(text) {
  const clean = text.trim();
  return isRepsText(clean) && Number(clean) > 0 ? Number(clean) : null;
}

export function formatNumber(value) {
  return value === null ? "-" : String(value).replace(".", ",");
}

/** 60×10, -×12, 60×-; RIR yazıldıysa 60×10 (RIR 2). */
export function formatSet({ weight, reps, rir }) {
  return `${formatNumber(weight)}×${formatNumber(reps)}${rir ? ` (RIR ${rir})` : ""}`;
}

export const formatSets = (sets) => sets.map(formatSet).join(" · ");

// --- Antrenman ---

const DEFAULT_SETS = 3;

/** Her zaman boş satır: eski değerler hiçbir zaman kutuya taşınmaz. */
export const emptySet = () => ({ weight: "", reps: "", rir: "" });

function draftExercise(exerciseId, name, targetReps, note, setCount) {
  return { exerciseId, name, targetReps, note, sets: Array.from({ length: setCount }, emptySet) };
}

/** Paketten yeni taslak. Hareket notu taslağa kopyalanır; paket değişse de açık antrenman etkilenmez. */
export function createDraft(pkg, data, now = Date.now()) {
  return {
    id: newId(),
    packageId: pkg.id,
    packageName: pkg.name,
    packageColor: pkg.color,
    startedAt: now,
    note: "",
    exercises: pkg.items.map((item) =>
      draftExercise(item.exerciseId, data.exercises[item.exerciseId]?.name ?? "Adsız hareket",
        item.targetReps, item.note, item.targetSets)),
  };
}

/**
 * Taslağa eklenecek ekstra hareket. Bilinen ad aynı kimliği alır.
 * Hareket zaten antrenmandaysa null döner.
 */
export function createExtraExercise(name, draft, data) {
  const key = nameKey(name);
  const known = findExerciseByName(data.exercises, name);
  const exists = draft.exercises.some((exercise) =>
    exercise.exerciseId === known?.id || nameKey(exerciseName(data, exercise)) === key);
  if (exists) return null;
  return draftExercise(known?.id ?? newId(), known?.name ?? name.trim(), "", "", DEFAULT_SETS);
}

/** Yazılan metinleri sayıya çevirir; KG ve tekrarı boş satırları atar. Seti kalmayan hareket "Yapılmadı" olur. */
function parseExercises(exercises) {
  return exercises.map(({ exerciseId, name, targetReps, sets }) => ({
    exerciseId, name, targetReps,
    sets: sets
      .map((set) => ({ weight: parseWeight(set.weight), reps: parseReps(set.reps), rir: set.rir }))
      .filter((set) => set.weight !== null || set.reps !== null),
  }));
}

const hasAnySet = (exercises) => exercises.some((exercise) => exercise.sets.length);

/** Antrenmanda ilk kez yazılan hareketler ancak kaydederken hareket listesine girer. */
function addMissingExercises(known, exercises) {
  const result = { ...known };
  for (const { exerciseId, name } of exercises) result[exerciseId] ??= { id: exerciseId, name };
  return result;
}

/**
 * Taslağı bitirir ve antrenmanın sona eklendiği yeni veriyi döner.
 * Hiçbir harekette kaydedilecek set yoksa null döner.
 */
export function finishDraft(draft, data) {
  const exercises = parseExercises(draft.exercises).map((e) => ({ ...e, name: exerciseName(data, e) }));
  if (!hasAnySet(exercises)) return null;
  const { id, packageId, packageName, packageColor, startedAt, note } = draft;
  const workout = { id, packageId, packageName, packageColor, startedAt, note: note.trim(), exercises };
  return { ...data, exercises: addMissingExercises(data.exercises, exercises), workouts: [...data.workouts, workout] };
}

// --- Geçmiş kaydını düzenleme ---

/** Kayıtlı antrenmanın, kutularda düzenlenebilen metin hali. */
export function workoutToForm(workout) {
  const text = (value) => (value === null ? "" : formatNumber(value));
  return {
    ...structuredClone(workout),
    exercises: workout.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => ({ weight: text(set.weight), reps: text(set.reps), rir: set.rir })),
    })),
  };
}

/** Düzenlenen antrenmanı data içine yazar. Hiç set kalmadıysa bir şey değiştirmez ve false döner. */
export function applyWorkoutForm(data, form) {
  const exercises = parseExercises(form.exercises);
  if (!hasAnySet(exercises)) return false;
  data.exercises = addMissingExercises(data.exercises, exercises);
  const workout = data.workouts.find((w) => w.id === form.id);
  Object.assign(workout, { startedAt: form.startedAt, note: form.note.trim(), exercises });
  return true;
}

const pad = (number) => String(number).padStart(2, "0");

/** Yerel tarih: "2026-12-26" */
export function toDateInput(ms) {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Saati koruyarak günü değiştirir; tarih eksikse null döner. */
export function withDate(ms, dateText) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  if (!match) return null;
  const date = new Date(ms);
  date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getTime();
}

// --- Rekorlar: hiçbir yerde saklanmaz, her seferinde kayıtlardan hesaplanır ---

/** Hareketin, verilen andan önceki en iyileri. */
export function previousBests(workouts, exerciseId, before) {
  let maxWeight = null;
  const repsByWeight = new Map();
  for (const workout of workouts) {
    if (workout.startedAt >= before) continue;
    for (const { weight, reps } of workout.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets)) {
      if (weight === null) continue;
      maxWeight = Math.max(maxWeight ?? 0, weight);
      if (reps !== null) repsByWeight.set(weight, Math.max(repsByWeight.get(weight) ?? 0, reps));
    }
  }
  return { maxWeight, repsByWeight };
}

/** "weight" | "reps" | null. Karşılaştıracak eski kayıt yoksa rekor sayılmaz. */
export function setRecord({ weight, reps }, { maxWeight, repsByWeight }) {
  if (weight === null || maxWeight === null) return null;
  if (weight > maxWeight) return "weight";
  return reps !== null && repsByWeight.has(weight) && reps > repsByWeight.get(weight) ? "reps" : null;
}

/** Antrenmanın rekorları; hareket başına en fazla bir tane, ağırlık rekoru öncelikli. */
export function workoutRecords(workouts, workout) {
  const records = [];
  for (const exerciseId of new Set(workout.exercises.map((e) => e.exerciseId))) {
    const entries = workout.exercises.filter((e) => e.exerciseId === exerciseId);
    const bests = previousBests(workouts, exerciseId, workout.startedAt);
    const [best] = entries.flatMap((e) => e.sets)
      .map((set) => ({ set, type: setRecord(set, bests) }))
      .filter(({ type }) => type)
      .sort((a, b) => (b.type === "weight") - (a.type === "weight") || b.set.weight - a.set.weight || b.set.reps - a.set.reps);
    if (best) records.push({ name: entries[0].name, ...best });
  }
  return records;
}

export function formatRecord({ name, type, set }) {
  return type === "weight"
    ? `${name}: ${formatNumber(set.weight)} kg (ağırlık rekoru)`
    : `${name}: ${formatNumber(set.weight)}×${set.reps} (tekrar rekoru)`;
}

// --- Gelişim ---

/** Epley formülü; tek tekrarda ağırlığın kendisi. KG veya tekrar eksikse null. */
export function estimateOneRepMax({ weight, reps }) {
  if (weight === null || reps === null) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

const maxOrNull = (values) => {
  const numbers = values.filter((value) => value !== null);
  return numbers.length ? Math.max(...numbers) : null;
};

/**
 * Hareketin eskiden yeniye seansları ve en iyileri.
 * Hiç ağırlık yazılmamışsa metric "reps" olur ve oneRepMax null kalır.
 */
export function exerciseProgress(workouts, exerciseId) {
  const sessions = workouts
    .map((workout) => ({
      startedAt: workout.startedAt,
      sets: workout.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets),
    }))
    .filter((session) => session.sets.length)
    .sort((a, b) => a.startedAt - b.startedAt);
  const allSets = sessions.flatMap((session) => session.sets);
  const metric = allSets.some((set) => set.weight > 0) || allSets.every((set) => set.reps === null) ? "weight" : "reps";
  return {
    metric,
    sessions,
    best: maxOrNull(allSets.map((set) => set[metric])),
    oneRepMax: metric === "weight" ? maxOrNull(allSets.map(estimateOneRepMax)) : null,
    points: sessions
      .map(({ startedAt, sets }) => ({ x: startedAt, y: maxOrNull(sets.map((set) => set[metric])) }))
      .filter((point) => point.y !== null),
  };
}

/** En az bir kez yapılmış hareketler, ada göre sıralı. */
export function performedExercises(data) {
  const found = new Map();
  for (const workout of data.workouts) {
    for (const exercise of workout.exercises) {
      if (exercise.sets.length) found.set(exercise.exerciseId, exerciseName(data, exercise));
    }
  }
  return [...found].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/** Hareketin gerçekten yapıldığı en son antrenman: { startedAt, sets } veya null. */
export function lastPerformance(workouts, exerciseId) {
  let latest = null;
  for (const workout of workouts) {
    if (latest && workout.startedAt < latest.startedAt) continue;
    const sets = workout.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
    if (sets.length) latest = { startedAt: workout.startedAt, sets };
  }
  return latest;
}

export function lastPerformanceText(workouts, exerciseId, now = Date.now()) {
  const last = lastPerformance(workouts, exerciseId);
  return last ? `Geçen sefer (${formatShortDate(last.startedAt, now)}): ${formatSets(last.sets)}` : "İlk kayıt";
}

// --- Veri biçimi denetimi: bozuk kayıtları ve hatalı yedek dosyalarını yakalamak için ---
// Sınırlar, uygulamanın kutularına yazılabilen değerlerle aynıdır.

export const RIR_VALUES = ["", "0", "1", "2", "3+"];
const MAX_DATE = new Date(9999, 11, 31).getTime();

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v) => typeof v === "string";
const isId = (v) => isText(v) && v !== "";
const isIntegerIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isListOf = (v, check) => Array.isArray(v) && v.every(check);
const hasUniqueIds = (list) => new Set(list.map((v) => v.id)).size === list.length;

const isWeight = (v) => v === null || (typeof v === "number" && v >= 0 && v < 10000);
const isReps = (v) => v === null || isIntegerIn(v, 1, 9999);

const isItem = (v) =>
  isObject(v) && isId(v.exerciseId) && isIntegerIn(v.targetSets, 1, 99) && isText(v.targetReps) && isText(v.note);

const isPackage = (v) =>
  isObject(v) && isId(v.id) && isText(v.name) && isText(v.subtitle) && isText(v.color) && isListOf(v.items, isItem);

const isProgram = (v) => isObject(v) && isId(v.id) && isText(v.name) && isListOf(v.packages, isPackage);

const isWorkoutWith = (isWeightValue, isRepsValue) => (v) =>
  isObject(v) && isId(v.id) && isText(v.packageId) && isText(v.packageName) && isText(v.packageColor) &&
  isIntegerIn(v.startedAt, 0, MAX_DATE) && isText(v.note) &&
  isListOf(v.exercises, (e) =>
    isObject(e) && isId(e.exerciseId) && isText(e.name) && isText(e.targetReps) &&
    isListOf(e.sets, (s) => isObject(s) && isWeightValue(s.weight) && isRepsValue(s.reps) && RIR_VALUES.includes(s.rir)));

const isWorkout = isWorkoutWith(isWeight, isReps);
const isDraftShape = isWorkoutWith(isText, isText);

/** Taslakta KG ve tekrar yazıldığı haliyle metin durur; hareketlerde ayrıca paketteki not bulunur. */
export const isValidDraft = (v) => isDraftShape(v) && v.exercises.every((e) => isText(e.note));

export function isValidData(v) {
  if (!(isObject(v) && isObject(v.meta) && Number.isInteger(v.meta.schemaVersion) &&
    isObject(v.exercises) &&
    Object.entries(v.exercises).every(([id, e]) => isObject(e) && e.id === id && isText(e.name)) &&
    isListOf(v.programs, isProgram) && isListOf(v.workouts, isWorkout))) return false;
  const packages = v.programs.flatMap((program) => program.packages);
  const used = [...packages.flatMap((pkg) => pkg.items), ...v.workouts.flatMap((workout) => workout.exercises)];
  return v.programs.some((program) => program.id === v.activeProgramId) &&
    [v.programs, packages, v.workouts].every(hasUniqueIds) &&
    used.every((entry) => Object.hasOwn(v.exercises, entry.exerciseId));
}
