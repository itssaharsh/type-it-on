// node --test test/designs.test.mjs. The first tests need no browser: a pen that writes down every stroke stands in for the canvas.
// The seams need real pixels: CHROME=1 node --test test/designs.test.mjs, on the box (inside flock /tmp/browser.lock), never on the laptop.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
const file = new URL("../src/designs.js", import.meta.url), WORDS = "Tigers 10";
let log = []; const grad = { addColorStop() {} }, sum = (d) => { let s = 0; for (let i = 0; i < d.length; i++) s = (s * 31 + d[i]) | 0; return s; };
const pen = () => new Proxy({}, { set: (o, k, v) => (log.push(k + "=" + v), true), get: (o, k) => k === "measureText" ? (s) => ({ width: [...s].length * 60, actualBoundingBoxAscent: 70, actualBoundingBoxDescent: 0 }) : k === "getTransform" ? () => ({ a: 40, b: 0 }) : k === "createImageData" ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === "putImageData" ? (im) => log.push("data" + sum(im.data)) : (...a) => (log.push(k + "(" + a.map((v) => typeof v === "number" ? v.toFixed(5) : typeof v === "string" ? v : "") + ")"), grad) });
globalThis.OffscreenCanvas = class { constructor(w, h) { log.push("sheet" + w + "x" + h); } getContext() { return pen(); } };
const { DESIGNS } = await import(file), strokes = (paint) => { log = []; paint(pen()); return log.join("\n"); };

test("the shelf: about 24 designs, each with an id, a name of one or two words, a repeat in inches or none, a way to soak", () => {
  assert.ok(DESIGNS.length >= 22 && DESIGNS.length <= 26); assert.equal(new Set(DESIGNS.map((d) => d.id)).size, DESIGNS.length); assert.equal(new Set(DESIGNS.map((d) => d.name)).size, DESIGNS.length);
  for (const d of DESIGNS) { assert.match(d.id, /^[a-z]+$/); assert.match(d.name, /^[A-Z][a-z-]+( [a-z]+)?$/, d.id); assert.ok(["motif", "stripe", "spiral"].includes(d.soak), d.id); assert.ok(d.repeat === null || d.repeat.length === 2 && d.repeat.every((v) => v > 0 && v <= 36), d.id); for (const k of ["cloth", "spot", "border"]) assert.equal(typeof d[k], "function", d.id + " " + k); }
});
test("a design paints the same twice, and paints something", () => {
  for (const d of DESIGNS) for (const [k, paint] of [["cloth", (c) => d.cloth(c, 512, 512)], ["spot", (c) => d.spot(c, 480, 600, WORDS)], ["border", (c) => d.border(c, 600, 300)]]) { const a = strokes(paint); assert.ok(a.split("\n").length > 14, d.id + " " + k); assert.equal(strokes(paint), a, d.id + " " + k); }
});
test("words change what the placed designs show, and a face of the page is taken", () => {
  for (const id of ["number", "stamp", "crest"]) { const d = DESIGNS.find((v) => v.id === id); assert.notEqual(strokes((c) => d.spot(c, 480, 600, "Riya 7")), strokes((c) => d.spot(c, 480, 600, "Anu 23")), id); assert.match(strokes((c) => d.spot(c, 480, 600, { text: "Riya 7", face: { css: "Sofia Tall", weight: 900 } })), /900 100px "Sofia Tall"/, id); }
});

/** In the browser: for every pair of neighbouring columns, how many rows jump between them harder than the picture changes on either side. A cut motif makes the pair across the edge of the repeat stand out. */
const measure = (words) => {
  const shot = (paint, w, h) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d", { willReadFrequently: true }); paint(x, w, h); return x.getImageData(0, 0, w, h).data; };
  const same = (a, b) => a.every((v, i) => v === b[i]), stray = (d) => { let blue = 0, clear = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 2] > blue) blue = d[i + 2]; if (d[i + 3] < 255) clear++; } return [blue, clear]; };
  const seam = (d, w, h, down) => { const at = (u, v) => (down ? u * w + v : v * w + u) * 4, n = down ? h : w, m = down ? w : h, gap = (a, b, v) => Math.abs(d[at(a, v)] - d[at(b, v)]) + Math.abs(d[at(a, v) + 1] - d[at(b, v) + 1]), hard = (u) => { let k = 0; const a = (u + n) % n, b = (u + 1) % n, a0 = (u - 1 + n) % n, b1 = (u + 2) % n; for (let v = 0; v < m; v++) if (gap(a, b, v) > 20 + 2 * Math.max(gap(a0, a, v), gap(b, b1, v))) k++; return k / m; }; let inside = 0; for (let u = 0; u < n - 1; u++) inside = Math.max(inside, hard(u)); return [hard(n - 1), inside]; };
  return window.DESIGNS.map((d) => { const w = 384, h = d.repeat ? Math.round(w * d.repeat[1] / d.repeat[0]) : 480, cloth = shot(d.cloth, w, h), spot = shot((c, w, h) => d.spot(c, w, h, words), 384, 480), border = shot(d.border, 480, 240);
    return { id: d.id, same: same(cloth, shot(d.cloth, w, h)) && same(spot, shot((c, w, h) => d.spot(c, w, h, words), 384, 480)) && same(border, shot(d.border, 480, 240)), stray: [cloth, spot, border].map(stray), across: seam(cloth, w, h, false), down: seam(cloth, w, h, true), band: seam(border, 480, 240, false) }; });
};
test("in Chrome: the same pixels twice, blue empty, nothing see-through, and no seam where a repeat or a band meets itself", { skip: !process.env.CHROME && "CHROME=1 on the box" }, async () => {
  const { chromium } = await import("playwright-core"), b = await chromium.launch({ channel: "chrome" });
  try { const p = await b.newPage(); await p.addScriptTag({ type: "module", content: fs.readFileSync(file, "utf8") + "\nwindow.DESIGNS = DESIGNS;" }); await p.waitForFunction(() => window.DESIGNS);
    for (const r of await p.evaluate(measure, WORDS)) { assert.ok(r.same, r.id + " differs the second time"); assert.deepEqual(r.stray, [[0, 0], [0, 0], [0, 0]], r.id + " [blue, see-through] of cloth, spot, border"); for (const k of ["across", "down", "band"]) assert.ok(r[k][0] <= r[k][1] * 1.5 + .012, r.id + " has a seam " + k + ": " + r[k].map((v) => v.toFixed(3))); }
  } finally { await b.close(); }
});
