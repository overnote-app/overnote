// Yedek dosyasını hazırlar ve denetler. Ekrandan ve localStorage'dan bağımsızdır.
import { APP_NAME } from "./config.js";
import { SCHEMA_VERSION, isValidData, isValidDraft, toDateInput } from "./logic.js";

/** "antrenman-yedek-2026-12-26.json" (yerel tarih) */
export function backupFileName(now = Date.now()) {
  return `antrenman-yedek-${toDateInput(now)}.json`;
}

export function createBackup(data, draft) {
  return JSON.stringify({ app: APP_NAME, schemaVersion: SCHEMA_VERSION, data, draft }, null, 2);
}

/**
 * Dosya metnini denetler: { data, draft } veya { error: "invalid" | "newer" }.
 * "newer": dosya, uygulamanın daha yeni bir sürümünde hazırlanmış.
 */
export function readBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { error: "invalid" };
  }
  if (backup?.schemaVersion > SCHEMA_VERSION) return { error: "newer" };
  const { data, draft = null } = backup ?? {};
  if (!isValidData(data) || (draft !== null && !isValidDraft(draft))) return { error: "invalid" };
  return { data, draft };
}
