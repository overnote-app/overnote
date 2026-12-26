// Yalnızca bilgisayarda denemek için küçük dosya sunucusu. Uygulamanın parçası değildir.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const KOK = normalize(join(fileURLToPath(import.meta.url), "..", ".."));
const PORT = Number(process.env.PORT) || 8123;
const TURLER = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

createServer(async (istek, yanit) => {
  try {
    const yol = decodeURIComponent(new URL(istek.url, "http://localhost").pathname);
    const dosya = normalize(join(KOK, yol.endsWith("/") ? yol + "index.html" : yol));
    if (!dosya.startsWith(KOK + sep)) throw new Error("klasör dışı");
    const icerik = await readFile(dosya);
    yanit.writeHead(200, {
      "Content-Type": TURLER[extname(dosya)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    yanit.end(icerik);
  } catch {
    yanit.writeHead(404).end("Bulunamadı");
  }
}).listen(PORT, "127.0.0.1", () => console.log(`OverNote: http://localhost:${PORT}`));
