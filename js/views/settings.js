import { backupFileName, createBackup, readBackup } from "../backup.js";
import { confirmDanger, el, inform, toast } from "../dom.js";

/** Telefonda paylaşma menüsünü açar: "shared" | "cancelled" | "unsupported" */
async function shareFile(file) {
  const isPhone = window.matchMedia("(pointer: coarse)").matches;
  if (!isPhone || !navigator.canShare?.({ files: [file] })) return "unsupported";
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    // Bazı tarayıcılar bu dosya türünü paylaştırmaz; o zaman indirilir.
    return error.name === "AbortError" ? "cancelled" : "unsupported";
  }
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = el("a", { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function exportData({ data, draft, problem }) {
  if (problem) {
    inform("Aktarılamadı", "Kayıtların şu an okunamadığı için yedek hazırlanamıyor.");
    return;
  }
  const file = new File([createBackup(data, draft)], backupFileName(), { type: "application/json" });
  if (await shareFile(file) !== "unsupported") return;
  downloadFile(file);
  toast(`${file.name} indiriliyor.`);
}

async function importData(file, { replaceData }) {
  let backup;
  try {
    backup = readBackup(await file.text());
  } catch {
    backup = { error: "invalid" };
  }
  if (backup.error) {
    inform("Bu dosya yüklenemedi", backup.error === "newer"
      ? "Dosya, uygulamanın daha yeni bir sürümünde hazırlanmış. Önce uygulamayı güncelle. Mevcut verilerin değişmedi."
      : "Dosya bozuk ya da bu uygulamanın yedeği değil. Mevcut verilerin değişmedi.");
    return;
  }
  const { data, draft } = backup;
  const content = `Dosyada ${data.workouts.length} antrenman ve ${data.programs.length} program var.` +
    (draft ? " Yarım kalan bir antrenman da var." : "");
  if (await confirmDanger("Yedek yüklensin mi?",
    `${content}\n\nBu cihazdaki tüm verilerin yerine geçecek. Bu işlem geri alınamaz.`, "Yedeği yükle")) replaceData(data, draft);
}

export function renderSettings(app) {
  const picker = el("input", {
    type: "file", hidden: "", "aria-label": "Yedek dosyası",
    // Telefonlar indirilen dosyanın türünü farklı bildirebilir; içerik zaten denetlenir.
    accept: ".json,application/json,text/plain,application/octet-stream",
  });
  picker.addEventListener("change", async () => {
    const [file] = picker.files;
    if (!file) return;
    await importData(file, app);
    picker.value = ""; // aynı dosya yeniden seçilebilsin
  });

  async function deleteAll() {
    if (await confirmDanger("Tüm veriler silinsin mi?",
      "Programların, paketlerin, geçmişin, notların ve varsa açık antrenmanın silinecek. Bu işlem geri alınamaz.", "Hepsini sil")) {
      app.deleteAllData();
    }
  }

  return [
    el("h2", { class: "screen-title" }, "Yedek & Ayar"),
    el("section", { class: "card" },
      el("h3", {}, "Yeni telefona taşı"),
      el("ol", { class: "steps" },
        el("li", {}, "Eski telefonda ", el("strong", {}, "Verilerimi aktar"), "'a dokun."),
        el("li", {}, "Çıkan dosyayı yeni telefonuna gönder (WhatsApp, Drive veya e-posta)."),
        el("li", {}, "Yeni telefonda ", el("strong", {}, "Yedekten yükle"), "'ye dokunup dosyayı seç.")),
      el("div", { class: "stack" },
        el("button", { class: "button", onclick: () => exportData(app) }, "Verilerimi aktar"),
        el("button", { class: "button", onclick: () => picker.click() }, "Yedekten yükle"),
        picker)),
    el("section", { class: "card" },
      el("h3", {}, "Telefona kur"),
      el("p", {}, "Ana ekrana ekleyince uygulama gibi açılır ve internetsiz çalışır."),
      el("h4", {}, "iPhone (Safari)"),
      el("ol", { class: "steps" },
        el("li", {}, "Bu sayfayı Safari'de aç, ", el("strong", {}, "Paylaş"), " düğmesine dokun. Göremezsen önce ••• menüsünü aç."),
        el("li", {}, el("strong", {}, "Ana Ekrana Ekle"), "'yi seç."),
        el("li", {}, "Bundan sonra uygulamayı ana ekrandaki simgeden aç."),
        el("li", {}, "Yedeğin varsa simgeden açtıktan sonra yükle. Safari'deki kayıtlar ana ekrandaki uygulamaya geçmez.")),
      el("h4", {}, "Android (Chrome)"),
      el("ol", { class: "steps" },
        el("li", {}, "Bu sayfayı Chrome'da aç, sağ üstteki ", el("strong", {}, "⋮"), " menüsüne dokun."),
        el("li", {}, el("strong", {}, "Ana ekrana ekle"), " veya ", el("strong", {}, "Uygulamayı yükle"), "'yi seç."),
        el("li", {}, "Uygulamayı ana ekrandaki simgeden aç."))),
    el("section", { class: "card" },
      el("h3", {}, "Gizlilik"),
      el("p", {}, "Hesap yok, takip yok. Verilerin yalnızca bu cihazda durur.")),
    el("section", { class: "card" },
      el("h3", {}, "Verileri sil"),
      el("p", {}, "Uygulama ilk kurulduğu haline döner."),
      el("div", { class: "stack" }, el("button", { class: "button danger", onclick: deleteAll }, "Tüm verileri sil"))),
  ];
}
