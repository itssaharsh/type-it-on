// "Does Clothsy agree?": our print and Clothsy's own try-on of the same finished clothes in one picture, with a line to slide (scripts/check.mjs makes them).
import { PIECES } from "./look.js";
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function checkView(el, people) {
  const seen = people.filter((p) => p.check); el.hidden = !seen.length; if (!seen.length) return;
  el.append(make("h2", { id: "h-check", textContent: "Does Clothsy agree?" }), make("p", { textContent: "Left of the line is our print. Right of it is Clothsy’s own try-on of the same finished clothes. Slide the line. Both are AI-generated try-ons." }), make("ul", {}, ...seen.map(({ id, name, check: { piece, mm } }) => {
    const src = (f) => "/people/" + id + "/" + piece + "/" + f + ".jpg", line = make("input", { type: "range", min: 0, max: 100, value: 50, ariaLabel: "Our print or Clothsy’s picture of " + name }), both = make("div", { className: "ck-both" }, make("img", { src: src("ours"), alt: name + ", our print", loading: "lazy" }), make("img", { src: src("theirs"), alt: name + ", Clothsy’s own try-on", loading: "lazy" }), line);
    line.addEventListener("input", () => { both.style.transition = "none"; both.style.setProperty("--at", line.value + "%"); });
    return make("li", {}, both, make("p", { className: "label" }, make("b", { textContent: name }), make("span", { textContent: PIECES[piece] }), make("strong", { textContent: "within " + mm + " mm" })));
  })));
  new IntersectionObserver(([e], me) => { if (e.isIntersecting) { el.classList.add("seen"); me.disconnect(); } }, { threshold: .4 }).observe(el);
}
