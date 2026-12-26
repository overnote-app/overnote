// Tek çizgili gelişim grafiği (satır içi SVG).
import { el } from "./dom.js";

const WIDTH = 300;
const HEIGHT = 190;
const PLOT = { left: 34, right: 288, top: 12, bottom: 162 };
const LABEL_GAP = 84; // iki tarih arasındaki en az mesafe; "31 Ara 2025" gibi yıllı yazılar da sığar

/** Aralığı kapsayan yuvarlak değerler. minStep: en küçük aralık (tekrar için 1). */
export function niceTicks(min, max, minStep = 0.5) {
  const span = max - min || Math.max(1, Math.abs(max) * 0.1);
  const rough = span / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max([1, 2, 2.5, 5, 10].find((n) => n * power >= rough) * power, minStep);
  const ticks = [];
  let first = Math.floor(min / step);
  let last = Math.ceil(max / step);
  if (first === last) {
    first = Math.max(0, first - 1);
    last += 1;
  }
  for (let i = first; i <= last; i++) ticks.push(Number((i * step).toFixed(3)));
  return ticks;
}

/** Tarihi yazılacak noktalar: ilk, son ve aralarında yazıları üst üste binmeyenler. */
export function labelIndexes(xs, gap = LABEL_GAP) {
  if (!xs.length) return [];
  const last = xs.length - 1;
  const chosen = [];
  xs.forEach((x, index) => {
    const farFromPrevious = !chosen.length || x - xs[chosen.at(-1)] >= gap;
    if (farFromPrevious && (index === last || xs[last] - x >= gap)) chosen.push(index);
  });
  if (chosen.at(-1) !== last) chosen.push(last);
  return chosen;
}

function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** points: zamana göre sıralı [{ x: ms, y: sayı }]. Noktaya dokununca değeri üstte yazar. */
export function lineChart(points, { formatValue, formatDate, label, minStep }) {
  const minX = points[0].x;
  const spanX = points.at(-1).x - minX;
  const values = points.map((point) => point.y);
  const ticks = niceTicks(Math.min(...values), Math.max(...values), minStep);
  const [low, high] = [ticks[0], ticks.at(-1)];
  const xs = points.map(({ x }) => (spanX ? PLOT.left + 8 + ((x - minX) / spanX) * (PLOT.right - PLOT.left - 16) : (PLOT.left + PLOT.right) / 2));
  const yOf = (value) => PLOT.bottom - ((value - low) / (high - low)) * (PLOT.bottom - PLOT.top);

  const root = svg("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: "chart", role: "img", "aria-label": `${label}. Değerler Seanslar listesinde.` });
  for (const tick of ticks) {
    const y = yOf(tick);
    root.append(
      svg("line", { x1: PLOT.left, x2: PLOT.right, y1: y, y2: y, class: "grid" }),
      svg("text", { x: PLOT.left - 6, y: y + 4, "text-anchor": "end" }, String(tick).replace(".", ",")));
  }
  for (const index of labelIndexes(xs)) {
    const anchor = !spanX ? "middle" : index === 0 ? "start" : index === points.length - 1 ? "end" : "middle";
    const x = anchor === "start" ? PLOT.left : anchor === "end" ? PLOT.right : xs[index];
    root.append(svg("text", { x, y: HEIGHT - 8, "text-anchor": anchor }, formatDate(points[index].x)));
  }
  const cursor = svg("line", { y1: PLOT.top, y2: PLOT.bottom, class: "cursor" });
  root.append(cursor, svg("polyline", { points: points.map((point, i) => `${xs[i]},${yOf(point.y)}`).join(" "), class: "line" }));
  // Sık kayıtlarda noktalar birbirini kapatmasın; seçili olan her zaman görünür.
  if (points.length <= 30) points.forEach((point, i) => root.append(svg("circle", { cx: xs[i], cy: yOf(point.y), r: 4, class: "dot" })));
  const selectedDot = svg("circle", { r: 6, class: "dot" });
  root.append(selectedDot);

  const readout = el("p", { class: "chart-readout" });
  function select(index) {
    cursor.setAttribute("x1", xs[index]);
    cursor.setAttribute("x2", xs[index]);
    selectedDot.setAttribute("cx", xs[index]);
    selectedDot.setAttribute("cy", yOf(points[index].y));
    readout.replaceChildren(el("strong", {}, formatValue(points[index].y)), ` ${formatDate(points[index].x)}`);
  }
  const selectNearest = (event) => {
    const box = root.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    select(xs.reduce((best, value, i) => (Math.abs(value - x) < Math.abs(xs[best] - x) ? i : best), 0));
  };
  root.addEventListener("pointerdown", selectNearest);
  root.addEventListener("pointermove", selectNearest);
  select(points.length - 1);
  return el("div", {}, readout, root);
}
