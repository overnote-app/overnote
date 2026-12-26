// sw.js içindeki dosya listesini ve sürüm numarasını dosyaların içeriğinden üretir.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);

function listFiles(folder) {
  return readdirSync(new URL(folder, root), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(`${folder}${entry.name}/`) : [`${folder}${entry.name}`]);
}

export function buildServiceWorker(source) {
  const files = ["index.html", "styles.css", "manifest.webmanifest", ...listFiles("js/"), ...listFiles("icons/")].sort();
  const template = source
    .replaceAll("\r", "")
    .replace(/const VERSION = .*;/, 'const VERSION = "";')
    .replace(/const FILES = \[[^\]]*\];/, `const FILES = ${JSON.stringify(["./", ...files], null, 2)};`);
  const hash = createHash("sha256").update(template);
  for (const file of files) {
    const content = readFileSync(new URL(file, root));
    // Satır sonları bilgisayara göre değişebilir; sürümü etkilemesin.
    hash.update(file).update(file.endsWith(".png") ? content : content.toString("utf8").replaceAll("\r", ""));
  }
  return template.replace('const VERSION = "";', `const VERSION = "${hash.digest("hex").slice(0, 12)}";`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = new URL("sw.js", root);
  writeFileSync(path, buildServiceWorker(readFileSync(path, "utf8")));
  console.log("sw.js güncellendi.");
}
