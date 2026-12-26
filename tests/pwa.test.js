import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { buildServiceWorker } from "../araclar/surum.mjs";
import { APP_NAME } from "../js/config.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("sw.js güncel (değilse: npm run surum)", () => {
  const source = read("sw.js").replaceAll("\r", "");
  assert.equal(source, buildServiceWorker(source));
});

test("manifest adı config.js ile aynı, yollar göreli, ikonlar var", () => {
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.name, APP_NAME);
  assert.equal(manifest.short_name, APP_NAME);
  assert.equal(manifest.start_url, "./");
  for (const { src } of manifest.icons) {
    assert.ok(!src.startsWith("/") && existsSync(new URL(`../${src}`, import.meta.url)), src);
  }
});

test("uygulama dosyalarında dış adres veya kök yol yoktur", () => {
  const scripts = readdirSync(new URL("../js", import.meta.url), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`);
  for (const file of ["index.html", "styles.css", "sw.js", "manifest.webmanifest", ...scripts]) {
    const text = read(file).replaceAll("http://www.w3.org/2000/svg", "");
    assert.doesNotMatch(text, /https?:\/\/|(?:src|href)="\/|url\(\s*["']?\//, file);
    assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML|\beval\(/, file);
  }
});
