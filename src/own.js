// The visitor's own design: a picture or a drawing as a print in one ink. Nothing of it leaves the browser.
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), sstep = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

/** How much ink each point of a picture gets, 0 to 1. d: RGBA. A plain background stays bare cloth, a photo becomes dots of different size. */
export function inkOf(d, w, h) {
  const n = w * h, v = new Float32Array(n), at = (i, k) => d[i * 4 + k] / 255, light = (i) => .3 * at(i, 0) + .59 * at(i, 1) + .11 * at(i, 2); let clear = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 40) clear++;
  const rim = []; for (let x = 0; x < w; x += 3) rim.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += 3) rim.push(y * w, y * w + w - 1);
  const mid = [0, 1, 2].map((k) => rim.map((i) => at(i, k)).sort((a, b) => a - b)[rim.length >> 1]), off = (i) => Math.hypot(at(i, 0) - mid[0], at(i, 1) - mid[1], at(i, 2) - mid[2]), plain = rim.filter((i) => off(i) < .12).length > rim.length * .85;
  if (clear > n * .02) { let sum = 0, k = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] > 200) { sum += light(i); k++; } const pale = sum / Math.max(1, k) > .7; for (let i = 0; i < n; i++) v[i] = at(i, 3) * (pale ? 1 : 1 - .8 * light(i)); }
  else if (plain) for (let i = 0; i < n; i++) v[i] = off(i); else for (let i = 0; i < n; i++) v[i] = 1 - light(i);
  const some = Float32Array.from({ length: 4000 }, (_, i) => v[Math.floor(i * n / 4000)]).sort(), lo = plain || clear > n * .02 ? .06 : some[120], hi = Math.max(lo + .05, some[3880]); let grey = 0, inked = 0; for (let i = 0; i < n; i++) { v[i] = Math.min(1, Math.max(0, (v[i] - lo) / (hi - lo))); if (v[i] > .12) { inked++; if (v[i] < .8) grey++; } }
  if (grey > inked * .35) { const cell = Math.max(w, h) / 120 * Math.PI * 2 / Math.SQRT2, k = Math.PI * 2 / cell; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const t = .5 + .25 * (Math.cos((x + y) * k) + Math.cos((x - y) * k)); v[i] = sstep(-.12, .12, v[i] * 1.08 - (1 - t) - .04); } }
  else for (let i = 0; i < n; i++) v[i] = sstep(.3, .6, v[i]);
  return v;
}
/** A design like the ones of designs.js. draw(g, w, h) paints the thing itself into a box; tall: its height for a width of 1. */
function designFrom(kind, tall, draw) {
  const put = (g, x, y, w) => { g.save(); g.translate(x - w / 2, y - w * tall / 2); draw(g, w, w * tall); g.restore(); }, bare = (g, w, h) => { g.globalCompositeOperation = "source-over"; g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "lighter"; };
  const wide = Math.min(4.6, 4.6 / tall), W = (wide + .7) * 2, H = wide * tall + .7;
  return { name: "Yours", kind, repeat: [W, H],
    cloth(g, w, h) { bare(g, w, h); const k = w / W; for (let i = -1; i < 2; i++) for (const [x, y] of [[0, .5], [W, .5], [W / 2, 0], [W / 2, 1]]) put(g, x * k, (y + i) * H * k, wide * k); },
    spot(g, w, h) { bare(g, w, h); put(g, w / 2, Math.min(h, w * Math.max(1, tall)) / 2, Math.min(w, h / tall)); },
    border(g, w, h) { bare(g, w, h); const one = 2.4 / tall, n = Math.max(1, Math.round(6 / (one + .35))); for (let i = -1; i <= n; i++) put(g, (i + .5) * w / n, h / 2, Math.min(one * h / 3, w / n * .96)); } };
}
/** From a file of the visitor. Throws when the browser cannot open it. */
export async function fromPicture(file) {
  const p = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(p.width, p.height)), c = canvas(p.width * k, p.height * k), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(p, 0, 0, c.width, c.height);
  const im = g.getImageData(0, 0, c.width, c.height), v = inkOf(im.data, c.width, c.height); for (let i = 0; i < v.length; i++) { im.data.set([v[i] * 255, 0, 0, 255], i * 4); } g.putImageData(im, 0, 0);
  return designFrom("picture", c.height / c.width, (g, w, h) => g.drawImage(c, 0, 0, w, h));
}

// ---- Drawing ----
const strokes = [];
function trace(g, size, colour, bare) {
  g.lineCap = g.lineJoin = "round"; for (const { wide, rub, p } of strokes) { g.globalCompositeOperation = rub ? "source-over" : g.globalCompositeOperation; g.strokeStyle = rub ? bare : colour; g.lineWidth = wide * size; g.beginPath(); g.moveTo(p[0] * size, p[1] * size); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i] * size, p[i + 1] * size, (p[i] + p[i + 2]) / 2 * size, (p[i + 1] + p[i + 3]) / 2 * size); g.lineTo(p[p.length - 2] * size, p[p.length - 1] * size); g.stroke(); }
}
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
/** A piece of cloth to draw on. colours(): { ink, cloth } now; on(design, first): after every bit of a line. Resolves when it is put away. */
export function openPad({ into, colours, on }) {
  const c = el("canvas", { width: 640, height: 640, ariaLabel: "Draw here" }), g = c.getContext("2d"), design = designFrom("drawing", 1, (g, w) => trace(g, w, "#f00", "#000")); let line = null, wide = .035, rub = false, due = false, first = true;
  const show = () => { const { ink, cloth } = colours(); g.globalCompositeOperation = "source-over"; g.fillStyle = cloth; g.fillRect(0, 0, 640, 640); trace(g, 640, ink, cloth); }, tell = () => { if (!due) { due = true; requestAnimationFrame(() => { due = false; show(); on(design, first); first = false; }); } };
  const pen = (name, w, r) => { const b = el("button", { type: "button", ariaPressed: String(w === wide && r === rub), textContent: name, onclick: () => { wide = w; rub = r; for (const x of b.parentNode.querySelectorAll("[aria-pressed]")) x.ariaPressed = String(x === b); } }); return b; };
  const at = (e) => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); strokes.push(line = { wide, rub, p: [...at(e), ...at(e)] }); tell(); });
  c.addEventListener("pointermove", (e) => { if (!line) return; for (const m of e.getCoalescedEvents?.() ?? [e]) line.p.push(...at(m)); tell(); }); for (const n of ["pointerup", "pointercancel"]) c.addEventListener(n, () => (line = null));
  return new Promise((ok) => {
    const done = el("button", { type: "button", className: "pad-done", textContent: "Done" }), box = el("div", { className: "pad", role: "group", ariaLabel: "Draw your own" }, c, el("div", {}, pen("Fine", .014, false), pen("Fat", .035, false), pen("Rub out", .07, true), el("button", { type: "button", textContent: "Back", onclick: () => { strokes.pop(); tell(); } }), done));
    const away = () => { removeEventListener("keydown", esc); box.remove(); ok(); }, esc = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); away(); } }; done.onclick = away; addEventListener("keydown", esc); into.append(box); show(); if (strokes.length) tell(); done.focus({ preventScroll: true });
  });
}
