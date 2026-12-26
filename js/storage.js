// Cihazdaki kayıtlara (localStorage) erişen tek modül.
import { SCHEMA_VERSION, isValidData, isValidDraft } from "./logic.js";
import { createInitialData } from "./seed.js";

const KEY_PREFIX = "overnote:";
const DATA_KEY = "overnote:data";
// Taslak ayrı durur: her tuşta tüm geçmişi yeniden yazmamak için.
const DRAFT_KEY = "overnote:draft";
const CORRUPT_PREFIX = "overnote:bozuk:";
const NOTICE_KEY = "overnote:bozuk-uyarisi";

/**
 * @param getBackend localStorage'ı veren işlev (erişim engelliyse hata fırlatabilir)
 * @param requestPersist tarayıcıdan verileri kalıcı tutmasını isteyen işlev
 */
export function createStorage(getBackend, requestPersist = () => {}) {
  let backend = null;
  let writable = false;
  let persistRequested = false;

  function write(key, value) {
    if (!writable) return false;
    try {
      backend.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error("Kayıt yazılamadı", error);
      return false;
    }
    if (!persistRequested) {
      persistRequested = true;
      requestPersist();
    }
    return true;
  }

  /** Bozuk kaydın ham halini ayrı anahtara kopyalar. Kopyalanamazsa hata fırlatır. */
  function keepCorrupt(key, raw) {
    backend.setItem(`${CORRUPT_PREFIX}${Date.now()}:${key}`, raw);
    backend.setItem(NOTICE_KEY, "1");
  }

  function parse(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  return {
    /**
     * Her şeyi okur. problem:
     *   null          sorun yok
     *   "unavailable" tarayıcı saklamaya izin vermiyor
     *   "newer"       kayıt daha yeni bir uygulama sürümünden
     *   "unreadable"  kayıt bozuk ve kopyası da alınamadı
     * Sorun varsa yazma kapalıdır; mevcut kayda dokunulmaz.
     */
    load() {
      writable = false;
      const failed = (problem) => ({ data: createInitialData(), draft: null, problem });

      let rawData, rawDraft;
      try {
        backend = getBackend();
        rawData = backend.getItem(DATA_KEY);
        rawDraft = backend.getItem(DRAFT_KEY);
      } catch {
        return failed("unavailable");
      }

      let data = rawData === null ? null : parse(rawData);
      let draft = rawDraft === null ? null : parse(rawDraft);
      if (data?.meta?.schemaVersion > SCHEMA_VERSION) return failed("newer");

      try {
        if (rawData !== null && !isValidData(data)) {
          keepCorrupt(DATA_KEY, rawData);
          data = null;
        }
        if (rawDraft !== null && !isValidDraft(draft)) {
          keepCorrupt(DRAFT_KEY, rawDraft);
          backend.removeItem(DRAFT_KEY);
          draft = null;
        }
      } catch {
        return failed("unreadable");
      }

      if (data === null) {
        data = createInitialData();
        try {
          backend.setItem(DATA_KEY, JSON.stringify(data));
        } catch {
          return { data, draft, problem: "unavailable" };
        }
      }
      writable = true;
      // Antrenman kaydedildi ama taslak silinemeden uygulama kapandıysa taslak artıktır.
      if (draft && data.workouts.some((workout) => workout.id === draft.id)) {
        backend.removeItem(DRAFT_KEY);
        draft = null;
      }
      return { data, draft, problem: null };
    },

    /** Kaydedildiyse true döner. */
    saveData: (data) => write(DATA_KEY, data),
    saveDraft: (draft) => write(DRAFT_KEY, draft),
    clearDraft() {
      if (!writable) return false;
      try {
        backend.removeItem(DRAFT_KEY);
        return true;
      } catch {
        return false;
      }
    },

    /** Veri ve taslağın ikisini birden değiştirir. Biri yazılamazsa eskilerini geri koyar ve false döner. */
    replaceAll(data, draft) {
      if (!writable) return false;
      const previous = [DATA_KEY, DRAFT_KEY].map((key) => [key, backend.getItem(key)]);
      if (write(DATA_KEY, data) && (draft ? write(DRAFT_KEY, draft) : this.clearDraft())) return true;
      for (const [key] of previous) backend.removeItem(key); // önce yer aç
      for (const [key, raw] of previous) if (raw !== null) backend.setItem(key, raw);
      return false;
    },

    /** Uygulamanın bütün kayıtlarını siler (ayrılmış bozuk kayıtlar dahil). Ardından load() çağrılmalıdır. */
    deleteEverything() {
      try {
        const keys = Array.from({ length: backend.length }, (_, index) => backend.key(index));
        for (const key of keys) if (key.startsWith(KEY_PREFIX)) backend.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },

    /** Bozuk kayıt ayrıldıysa kullanıcı görene kadar true kalır. */
    hasCorruptNotice() {
      try {
        return backend.getItem(NOTICE_KEY) !== null;
      } catch {
        return false;
      }
    },
    dismissCorruptNotice() {
      try {
        backend.removeItem(NOTICE_KEY);
      } catch { /* uyarı bir sonraki açılışta yine görünür */ }
    },

    isOwnKey: (key) => key === null || key === DATA_KEY || key === DRAFT_KEY,
  };
}

export const storage = createStorage(
  () => globalThis.localStorage,
  () => navigator.storage?.persist?.().catch(() => {}),
);
