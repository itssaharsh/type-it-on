// node scripts/designs.mjs OUT [id ...]: the contact sheets of src/designs.js, made in Chrome (on the box, inside flock /tmp/browser.lock). OUT/shelf.jpg: every design as cloth on a T-shirt or a kurta at its true size;
// OUT/spots.jpg and OUT/borders.jpg; OUT/ID.jpg: one design on three pieces, close up, at 100 percent of the print file across the corner of its repeat, and three by three as the page gets it. Prints the milliseconds of each paint at 1024.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { chromium } from "playwright-core";
const [out = "out/designs", ...only] = process.argv.slice(2), T = { ".js": "text/javascript", ".ttf": "font/ttf" }; fs.mkdirSync(out, { recursive: true });
const sv = http.createServer((q, r) => { const f = path.join(process.cwd(), decodeURIComponent(q.url.split("?")[0])); if (q.url === "/") { r.writeHead(200, { "content-type": "text/html" }); return r.end("<!doctype html><title>designs</title>"); } if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": T[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(r); }); await new Promise((k) => sv.listen(0, "127.0.0.1", k));

const inPage = async () => {
  const { DESIGNS } = await import("/src/designs.js"), { round, min } = Math;
  for (const [family, url, weight] of [["Caprasimo", "caprasimo.ttf", "400"], ["Archivo Black Cut", "archivo-900.ttf", "900"], ["Sofia Tall", "sofia-xc-900.ttf", "900"]]) try { const f = new FontFace(family, "url(/public/font/" + url + ")", { weight }); await f.load(); document.fonts.add(f); } catch (e) { console.warn("no font " + url); }
  const INKS = ["#d3190f", "#1735c4", "#0d6b45", "#8a1456", "#1b1b20"], WHITE = "#fbfaf6", CREAM = "#efe5cf", DARK = "#1d1d24", LIGHT = "#f3ead8", PAPER = "#dedad2", WORDS = { number: "Anu 10", stamp: "Class of 2027", crest: "Tigers" };
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: round(w), height: round(h) });
  /** The page's rule: cloth, then ink by red, then ink darkened by green. */
  const tint = (cv, cloth, ink) => { const x = cv.getContext("2d"), im = x.getImageData(0, 0, cv.width, cv.height), d = im.data, C = hex(cloth), I = hex(ink), D = I.map((v) => v * .55); for (let o = 0; o < d.length; o += 4) { const r = d[o] / 255, g = d[o + 1] / 255; for (let k = 0; k < 3; k++) { const v = C[k] + (I[k] - C[k]) * r; d[o + k] = v + (D[k] - v) * g; } } x.putImageData(im, 0, 0); return cv; };
  const map = (d, kind, w, h) => { const cv = canvas(w, h); d[kind](cv.getContext("2d", { willReadFrequently: true }), cv.width, cv.height, WORDS[d.id] ?? "Tigers 10"); return cv; };
  const lay = (c, t, W, H, x, y, w, h) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.scale(W / t.width, H / t.height); c.fillStyle = c.createPattern(t, "repeat"); c.fillRect(x * t.width / W, y * t.height / H, w * t.width / W, h * t.height / H); c.restore(); };
  const TEE = (c) => { c.moveTo(-3.4, 0); c.quadraticCurveTo(0, 3.2, 3.4, 0); c.lineTo(9.4, 1.6); c.lineTo(14.4, 6.6); c.lineTo(11.8, 9.6); c.lineTo(9.3, 7.4); c.lineTo(9.5, 27.2); c.quadraticCurveTo(0, 27.9, -9.5, 27.2); c.lineTo(-9.3, 7.4); c.lineTo(-11.8, 9.6); c.lineTo(-14.4, 6.6); c.lineTo(-9.4, 1.6); c.closePath(); };
  const KURTA = (c) => { c.moveTo(-3, 0); c.quadraticCurveTo(0, 1.6, 3, 0); c.lineTo(8.6, 1.5); c.lineTo(13.4, 21.6); c.lineTo(10.6, 22.4); c.lineTo(8.4, 9); c.lineTo(10.6, 40); c.lineTo(-10.6, 40); c.lineTo(-8.4, 9); c.lineTo(-10.6, 22.4); c.lineTo(-13.4, 21.6); c.lineTo(-8.6, 1.5); c.closePath(); };
  /** A piece laid flat at s pixels an inch, the middle of its neck at (x, y): the cloth from the middle of the shoulders, a spot on the chest, the band at the hem. */
  function wear(c, d, piece, x, y, s, cloth, ink, { spot = false, border = false } = {}) {
    c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); (piece === "tee" ? TEE : KURTA)(c); c.fillStyle = cloth; c.fill(); c.save(); c.clip();
    if (d.repeat && !spot) lay(c, tint(map(d, "cloth", d.repeat[0] * s, d.repeat[1] * s), cloth, ink), d.repeat[0], d.repeat[1], -20, -2, 40, 50);
    if (border) { c.translate(0, 37); lay(c, tint(map(d, "border", 6 * s, 3 * s), cloth, ink), 6, 3, -15, 0, 30, 3); c.translate(0, -37); }
    if (spot) { const tall = d.id === "number" ? 15 : 12; c.drawImage(tint(map(d, "spot", 12 * s, tall * s), cloth, ink), -6, piece === "tee" ? 3.8 : 4.6, 12, tall); }
    const g = c.createLinearGradient(-13, 0, 13, 0); g.addColorStop(0, "rgba(0,0,0,.2)"); g.addColorStop(.28, "rgba(0,0,0,0)"); g.addColorStop(.72, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.22)"); c.fillStyle = g; c.fillRect(-20, -2, 40, 50); c.restore(); c.beginPath(); (piece === "tee" ? TEE : KURTA)(c);
    c.lineWidth = 1.2 / s; c.strokeStyle = "rgba(0,0,0,.4)"; c.stroke(); c.beginPath(); if (piece === "tee") { c.moveTo(-3.4, 0); c.quadraticCurveTo(0, 4.4, 3.4, 0); } else { c.moveTo(0, .8); c.lineTo(0, 14); for (const e of [-1, 1]) { c.moveTo(e * 10.2, 31); c.lineTo(e * 10.5, 40); } } c.stroke(); c.restore();
  }
  /** Where a map changes most inside a window w by h: the middle of that window. */
  const busy = (cv, w, h) => { const n = 96, m = round(n * cv.height / cv.width), s = canvas(n, m), x = s.getContext("2d"); x.drawImage(cv, 0, 0, n, m); const d = x.getImageData(0, 0, n, m).data, e = new Float32Array(n * m), ww = round(w / cv.width * n), hh = round(h / cv.width * n); let best = -1, at = [0, 0];
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const o = (j * n + i) * 4; e[j * n + i] = Math.abs(d[o] - d[o + 4]) + Math.abs(d[o] - d[o + n * 4]); }
    for (let j = 0; j + hh <= m; j += 2) for (let i = 0; i + ww <= n; i += 2) { let sum = 0; for (let v = 0; v < hh; v++) for (let u = 0; u < ww; u++) sum += e[(j + v) * n + i + u]; if (sum > best) { best = sum; at = [(i + ww / 2) / n * cv.width, (j + hh / 2) / n * cv.width]; } } return at; };
  const label = (c, s, x, y, size = 15, fill = "#222") => { c.font = "600 " + size + "px system-ui, sans-serif"; c.fillStyle = fill; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText(s, x, y); };
  const sheet = (w, h) => { const cv = canvas(w, h), c = cv.getContext("2d"); c.fillStyle = PAPER; c.fillRect(0, 0, w, h); return [cv, c]; }, done = (cv) => cv.toDataURL("image/jpeg", .93);
  const look = (i) => i % 3 === 2 ? [DARK, LIGHT] : [i % 3 ? CREAM : WHITE, INKS[i % 5]];

  window.times = () => DESIGNS.map((d) => { const run = (kind, w, h) => { const cv = canvas(w, h), c = cv.getContext("2d"); let best = 1e9; for (let i = 0; i < 4; i++) { const t = performance.now(); d[kind](c, w, h, WORDS[d.id] ?? "Tigers 10"); c.getImageData(0, 0, 1, 1); best = min(best, performance.now() - t); } return round(best); }; return { id: d.id, cloth: d.repeat ? run("cloth", 1024, round(1024 * d.repeat[1] / d.repeat[0])) : 0, spot: run("spot", 1024, d.id === "number" ? 1280 : 1024), border: run("border", 1024, 512) }; });
  window.ids = () => DESIGNS.map((d) => d.id);
  window.shelf = () => { const [cv, c] = sheet(1450, 1500); DESIGNS.forEach((d, i) => { const x = i % 5 * 290, y = (i / 5 | 0) * 300, [cloth, ink] = look(i); i % 2 && d.repeat ? wear(c, d, "kurta", x + 145, y + 12, 6.1, cloth, ink, { border: true }) : wear(c, d, "tee", x + 145, y + 22, 8.2, cloth, ink, { spot: !d.repeat }); label(c, d.name, x + 10, y + 290); }); return done(cv); };
  window.spots = () => { const [cv, c] = sheet(1450, 1500); DESIGNS.forEach((d, i) => { const x = i % 5 * 290, y = (i / 5 | 0) * 300, [cloth, ink] = look(i + 1), tall = d.id === "number" ? 15 : 12, s = 264 / tall; c.fillStyle = cloth; c.fillRect(x + 6, y + 6, 278, 268); c.drawImage(tint(map(d, "spot", 12 * s, tall * s), cloth, ink), x + 145 - 6 * s, y + 8); label(c, d.name, x + 10, y + 292); }); return done(cv); };
  window.borders = () => { const [cv, c] = sheet(1450, 1250); DESIGNS.forEach((d, i) => { const x = i % 5 * 290, y = (i / 5 | 0) * 250, [cloth, ink] = look(i + 2), t = tint(map(d, "border", 276, 138), cloth, ink); c.fillStyle = cloth; c.fillRect(x + 7, y + 6, 276, 220); c.save(); c.translate(x + 7, y + 88); lay(c, t, 276, 138, 0, 0, 276, 138); c.restore(); const u = tint(map(d, "border", 92, 46), cloth, ink); c.save(); c.translate(x + 7, y + 30); lay(c, u, 92, 46, 0, 0, 276, 46); c.restore(); label(c, d.name, x + 10, y + 244); }); return done(cv); };
  window.one = (id) => {
    const d = DESIGNS.find((v) => v.id === id), i = DESIGNS.indexOf(d), [cv, c] = sheet(1560, 1010), ink = INKS[1 + i % 4], [W, H] = d.repeat ?? [12, d.id === "number" ? 15 : 12], kind = d.repeat ? "cloth" : "spot";
    label(c, d.name + "   (" + d.id + (d.repeat ? ", repeat " + W + " x " + H + " in" : ", placed only") + ", soak " + d.soak + ")", 12, 26, 20);
    wear(c, d, "tee", 232, 48, 15, WHITE, INKS[0], { spot: !d.repeat }); wear(c, d, "kurta", 640, 44, 11.2, CREAM, ink, { border: true }); wear(c, d, "tee", 1010, 48, 15, DARK, LIGHT, { spot: true });
    const big = tint(map(d, kind, 2048, 2048 * H / W), WHITE, INKS[1]), [bx, by] = busy(big, 316, 270), crop = (y, h, mx, my) => { c.save(); c.translate(1235, y); c.beginPath(); c.rect(0, 0, 316, h); c.clip(); c.translate(158 - mx, h / 2 - my); c.fillStyle = c.createPattern(big, "repeat"); c.fillRect(mx - 200, my - 200, 400, 400); c.restore(); };
    crop(44, 270, bx, by); crop(322, 162, 0, 0); label(c, "100 % of 2048: the busiest place, and across the corner of the repeat", 1235 - 150, 38, 12);
    const small = map(d, kind, 105, 105 * H / W); c.save(); c.translate(1235, 520); lay(c, small, small.width, small.height, 0, 0, 315, min(480, small.height * 3)); c.restore(); label(c, "3 x 3, the map", 1235, 514, 13);
    const s = 60, close = tint(map(d, kind, W * s, H * s), WHITE, INKS[0]); c.save(); c.translate(10, 530); d.repeat ? lay(c, close, close.width, close.height, 0, 0, 460, 470) : c.drawImage(close, (close.width - 460) / 2, (close.height - 470) / 2, 460, 470, 0, 0, 460, 470); c.restore();
    const tall = d.id === "number" ? 15 : 12, sp = tint(map(d, "spot", 37 * 12 * 12 / tall, 37 * 12), CREAM, INKS[3]); c.fillStyle = CREAM; c.fillRect(480, 530, 444, 444); c.drawImage(sp, 480 + (444 - sp.width) / 2, 530);
    c.fillStyle = CREAM; c.fillRect(935, 530, 290, 222); c.save(); c.translate(936, 536); lay(c, tint(map(d, "border", 144, 72), CREAM, ink), 144, 72, 0, 0, 288, 72); c.restore(); c.drawImage(tint(map(d, "border", 288, 144), CREAM, ink), 936, 608);
    const dk = tint(map(d, kind, W * 40, H * 40), DARK, LIGHT); c.save(); c.translate(935, 760); d.repeat ? lay(c, dk, dk.width, dk.height, 0, 0, 290, 214) : c.drawImage(dk, (dk.width - 290) / 2, (dk.height - 214) / 2, 290, 214, 0, 0, 290, 214); c.restore();
    return done(cv);
  };
};
const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage(); p.on("pageerror", (e) => console.log("ERR", e.stack?.slice(0, 900))); p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !m.text().includes("willReadFrequently")) console.log(m.type(), m.text().slice(0, 400)); });
await p.goto("http://127.0.0.1:" + sv.address().port + "/"); await p.evaluate(inPage);
const save = async (name, js, arg) => { try { const url = await p.evaluate(js, arg); fs.writeFileSync(path.join(out, name + ".jpg"), Buffer.from(url.split(",")[1], "base64")); } catch (e) { console.log("FAILED", name, String(e.message).slice(0, 900)); } };
const times = await p.evaluate(() => window.times()); fs.writeFileSync(path.join(out, "times.json"), JSON.stringify(times));
console.log("ms at 1024 (cloth spot border), * is over 60:\n" + times.map((t) => t.id.padEnd(10) + [t.cloth, t.spot, t.border].map((v) => String(v).padStart(5) + (v > 60 ? "*" : " ")).join("")).join("\n"));
if (!only.length) for (const k of ["shelf", "spots", "borders"]) await save(k, (k) => window[k](), k);
for (const id of only.length ? only : await p.evaluate(() => window.ids())) await save(id, (id) => window.one(id), id);
await b.close(); sv.close();
