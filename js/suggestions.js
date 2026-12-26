import { el } from "./dom.js";
import { suggestNames } from "./logic.js";

/** Kutunun altında, yazdıkça mevcut hareket adlarını önerir. Seçilen ad kutuya yazılır, sonra onpick çağrılır. */
export function withSuggestions(input, exercises, onpick) {
  const list = el("ul", { class: "suggestions", "aria-label": "Öneriler" });
  const hide = () => list.replaceChildren();
  // Öneriye dokununca odak kutuda kalsın; yoksa liste seçimden önce kapanır.
  for (const type of ["pointerdown", "mousedown"]) list.addEventListener(type, (event) => event.preventDefault());
  input.addEventListener("input", () => {
    list.replaceChildren(...suggestNames(exercises, input.value).map((name) =>
      el("li", {}, el("button", { onclick: () => {
        input.value = name;
        hide();
        onpick();
      } }, name))));
  });
  input.addEventListener("blur", (event) => { if (!list.contains(event.relatedTarget)) hide(); });
  return el("div", { class: "suggest" }, input, list);
}
