import { test } from "node:test";
import assert from "node:assert/strict";
import { formatShortDate, lastDoneAt } from "../js/logic.js";
import { COLORS } from "../js/colors.js";

test("paketin son yapılma tarihi kayıt sırasından bağımsızdır", () => {
  const workouts = [{ packageId: "a", startedAt: 5 }, { packageId: "a", startedAt: 9 }, { packageId: "b", startedAt: 20 }, { packageId: "a", startedAt: 1 }];
  assert.equal(lastDoneAt(workouts, "a"), 9);
  assert.equal(lastDoneAt(workouts, "yok"), null);
});

test("kısa tarih Türkçe yazılır, farklı yılda yıl eklenir", () => {
  const now = new Date(2026, 11, 26).getTime();
  assert.equal(formatShortDate(new Date(2026, 11, 22).getTime(), now), "22 Ara");
  assert.equal(formatShortDate(new Date(2025, 11, 22).getTime(), now), "22 Ara 2025");
});

test("14 farklı renk vardır", () => {
  assert.equal(new Set(COLORS.map((c) => c.id)).size, 14);
  assert.equal(new Set(COLORS.map((c) => c.hex)).size, 14);
});
