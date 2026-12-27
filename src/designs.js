// The shelf: designs drawn by code. A design is a map, not a picture: on black, red is how much ink (0 to 1), green how much of the deeper shade of the same ink on top, blue stays empty for the page.
// Painters think in inches. cloth: one repeat, whose corner (0, 0) the page lays on the middle of a part at the shoulder top, so what belongs in the middle of a chest sits at x = 0 and runs over the edge.
// spot: a box 12 wide and 12 or 15 high. border: a band 6 long and 3 high, the hem at its bottom. words: what was typed, or { text, face } with a face of type.js ({ css, weight }).
// The print file comes from this code, so everything but dye is drawn as shapes and is sharp at any size. No edge lies on the edge of a repeat: the test for seams counts on that.
const { PI, sin, cos, min, max, hypot, floor, abs, atan2, round } = Math, TAU = 2 * PI;
const rng = (s) => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ink = (r, g = 0) => "rgb(" + round(min(1, r) * 255) + "," + round(min(1, g) * 255) + ",0)", DEEP = ink(1, 1), CLOTH = "#000", pale = (a) => "rgba(0,0,0," + a + ")", dark = (a) => "rgba(255,255,0," + a + ")";
const mix = (a, b, k) => a + (b - a) * k, sstep = (a, b, v) => { v = min(1, max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, tri = (u) => abs(u - floor(u) - .5) * 4 - 1;
const sheet = (w, h) => typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });

// ---- tools ----
const stage = (c, w, h, W, H, draw) => { c.save(); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.fillStyle = CLOTH; c.fillRect(0, 0, w, h); c.scale(w / W, h / H); c.lineJoin = c.lineCap = "round"; draw(c, W, H); c.restore(); };
const design = (id, name, repeat, soak, cloth, spot, border) => ({ id, name, repeat, soak,
  cloth: (c, w, h) => repeat ? stage(c, w, h, repeat[0], repeat[1], cloth) : stage(c, w, h, 12, 12 * h / w, (c, W, H) => spot(c, W, H, "")),
  spot: (c, w, h, words) => stage(c, w, h, 12, 12 * h / w, (c, W, H) => spot(c, W, H, words)),
  border: (c, w, h) => stage(c, w, h, 6, 3, border) });
/** Draws at a place, turned, scaled, mirrored. */
const at = (c, x, y, turn, draw, k = 1, flip = 1) => { c.save(); c.translate(x, y); if (turn) c.rotate(turn); if (k !== 1 || flip !== 1) c.scale(k * flip, k); draw(); c.restore(); };
/** Draws a thing at every place where it shows in the repeat, also the ones that reach in over an edge. A band only repeats sideways: H = FAR. */
const FAR = 1e6, wrap = (c, W, H, x, y, r, draw) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const X = x + i * W, Y = y + j * H; if (X > -r && X < W + r && Y > -r && Y < H + r) at(c, X, Y, 0, draw); } };
const loop = (c, p) => { const n = p.length, m = (i) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2]; c.moveTo(...m(n - 1)); for (let i = 0; i < n; i++) c.quadraticCurveTo(p[i][0], p[i][1], ...m(i)); c.closePath(); };
const line = (c, p) => { c.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(...p[p.length - 1]); };
const blob = (c, x, y, r, R, k = .25, n = 8, sx = 1) => loop(c, Array.from({ length: n }, (_, i) => { const a = i / n * TAU, d = r * (1 + k * (R() * 2 - 1)); return [x + cos(a) * d * sx, y + sin(a) * d]; }));
/** A petal or a leaf from its foot at (0, 0) up to (0, -L), half as wide as w; p from 0 (a point) to 1 (round). */
const petal = (c, L, w, p = .5) => { const a = w * (.5 + .75 * p), b = -L * (.72 + .28 * p); c.moveTo(0, 0); c.bezierCurveTo(-w * 1.25, -L * .3, -a, b, 0, -L); c.bezierCurveTo(a, b, w * 1.25, -L * .3, 0, 0); };
const dot = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); };
/** A hand block: the edge of a shape squeezes out a little more ink than its middle takes. */
const press = (c, a, path, edge = .02) => { c.beginPath(); path(); c.fillStyle = ink(a); c.fill(); c.strokeStyle = ink(a + .25); c.lineWidth = edge; c.stroke(); };
/** A line along a band, drawn by hand: it closes after 6 inches. */
const rule = (c, y, wide, fill, wob = .012) => { c.beginPath(); for (let x = -.2; x <= 6.21; x += .1) c.lineTo(x, y + wob * sin(TAU * x / 3 + y * 9)); c.strokeStyle = fill; c.lineWidth = wide; c.stroke(); };
/** A piece of a repeat cut to a shape: the repeat is painted once, as large as it will be seen, and laid as a pattern. */
const patch = (c, W, H, cloth, shape) => { const m = c.getTransform(), k = hypot(m.a, m.b), w = max(16, round(W * k)), h = max(16, round(H * k)), s = sheet(w, h); stage(s.getContext("2d"), w, h, W, H, cloth); c.beginPath(); shape(); c.save(); c.scale(W / w, H / h); c.fillStyle = c.createPattern(s, "repeat"); c.fill(); c.restore(); };
/** Places that keep their distance, across the edges of the repeat too; the radii are tried in the order given. */
const scatter = (R, W, H, radii, pad = 0, tries = 60) => { const out = []; for (const r of radii) for (let n = 0; n < tries; n++) { const x = R() * W, y = R() * H; if (out.every((o) => { const dx = abs(o[0] - x), dy = abs(o[1] - y); return hypot(min(dx, W - dx), min(dy, H - dy)) > o[2] + r + pad; })) { out.push([x, y, r]); break; } } return out; };
/** Soft random values that close after nx by ny steps. */
const noise = (seed, nx, ny) => { const g = Float32Array.from({ length: nx * ny }, rng(seed)); return (x, y) => { const fx = floor(x) | 0, fy = floor(y) | 0, u = x - fx, v = y - fy, a = (fx % nx + nx) % nx, b = (fy % ny + ny) % ny, a1 = a + 1 === nx ? 0 : a + 1, b0 = b * nx, b1 = (b + 1 === ny ? 0 : b + 1) * nx, su = u * u * (3 - 2 * u), top = g[a + b0] + (g[a1 + b0] - g[a + b0]) * su, low = g[a + b1] + (g[a1 + b1] - g[a + b1]) * su; return top + (low - top) * v * v * (3 - 2 * v); }; };
/** Dye has no sharp edge: its field is worked out at a few points an inch and laid large, with one point more on every side so that the repeat closes. */
const dyed = (c, W, H, per, field) => { const w = round(W * per) + 2, h = round(H * per) + 2, s = sheet(w, h), sc = s.getContext("2d"), im = sc.createImageData(w, h), d = im.data, v = [0, 0]; for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { field((i - .5) / per, (j - .5) / per, v); d[o] = v[0] * 255; d[o + 1] = v[1] * 255; d[o + 3] = 255; } sc.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.drawImage(s, -1 / per, -1 / per, w / per, h / per); };

// ---- words ----
const BLOCK = '900 100px "Archivo Black Cut", "Arial Black", Impact, sans-serif', ROUND = '400 100px Caprasimo, "Cooper Black", Georgia, serif';
const say = (words) => String(words?.text ?? words ?? "").trim(), face = (words, or) => words?.face?.css ? words.face.weight + ' 100px "' + words.face.css + '"' : or;
const glyphs = (s) => typeof Intl === "object" && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(s), (g) => g.segment) : Array.from(s);
/** Words in a row about x, fitted into wide. They are set at 100 px and scaled: a font of two "pixels" is measured badly. mid puts the middle of the letters on y, not their foot. */
function write(c, s, x, y, size, font, wide = 1e9, track = 0, mid = false) {
  const g = glyphs(s); c.save(); c.font = font; const ws = g.map((ch) => c.measureText(ch).width / 100 + track), all = ws.reduce((a, b) => a + b, -track), m = c.measureText(s); size = min(size, wide / all);
  c.translate(x - all * size / 2, y + (mid ? ((m.actualBoundingBoxAscent ?? 70) - (m.actualBoundingBoxDescent ?? 0)) / 200 * size : 0)); c.scale(size / 100, size / 100); c.textAlign = "left"; c.textBaseline = "alphabetic"; let o = 0; g.forEach((ch, i) => { c.fillText(ch, o * 100, 0); o += ws[i]; }); c.restore(); return size;
}
/** Words round a ring of radius r, tops outward, said again until the ring is full. */
function rim(c, s, r, size, font) {
  const g = glyphs(s + " • "); c.save(); c.font = font; c.textAlign = "center"; c.textBaseline = "alphabetic"; const ws = g.map((ch) => c.measureText(ch).width / 100), one = ws.reduce((a, b) => a + b, 0), n = max(1, round(TAU * r / (one * size))), k = min(size * 1.2, TAU * r / (one * n)); let t = -PI / n;
  for (let j = 0; j < n; j++) g.forEach((ch, i) => { const d = ws[i] / (one * n) * TAU; c.save(); c.rotate(t + d / 2); c.translate(0, -r); c.scale(k / 100, k / 100); c.fillText(ch, 0, 0); c.restore(); t += d; }); c.restore();
}
/** Jersey numerals: strokes on a grid 2 wide and 4 high, cut off at the corners as the felt ones are. */
const DIGIT = ["0,0 2,0 2,4 0,4 z", ".2,1 1.1,0 1.1,4|.1,4 2,4", "0,.9 0,0 2,0 2,2 0,2 0,4 2,4", "0,.9 0,0 2,0 2,4 0,4 0,3.1|.8,2 2,2", "0,0 0,2.5 2,2.5|2,0 2,4", "2,0 0,0 0,2 2,2 2,4 0,4 0,3.1", "2,.9 2,0 0,0 0,4 2,4 2,2 0,2", "0,.9 0,0 2,0 .8,4", "0,0 2,0 2,4 0,4 z|0,2 2,2", "2,2 0,2 0,0 2,0 2,4 0,4 0,3.1"];
function numerals(c, s, cx, top, tall, wide) {
  const T = .8, gap = .55, n = s.length, all = n * (2 + T) + (n - 1) * gap, u = min(tall / (4 + T), wide / all); c.save(); c.translate(cx - u * all / 2 + u * T / 2, top + u * T / 2); c.scale(u, u); c.lineJoin = "bevel"; c.lineCap = "square";
  for (const [wide, fill] of [[T + .36, DEEP], [T, ink(.96)]]) { c.beginPath(); [...s].forEach((d, i) => { for (const part of DIGIT[d].split("|")) part.split(" ").forEach((p, k) => { if (p === "z") return c.closePath(); const [x, y] = p.split(",").map(Number); k ? c.lineTo(x + i * (2 + T + gap), y) : c.moveTo(x + i * (2 + T + gap), y); }); }); c.strokeStyle = fill; c.lineWidth = wide; c.stroke(); }
  c.restore(); return u * (4 + T);
}

// ---- hand block prints ----
/** A small plant, 1.5 high about its middle: the outline block prints in the deep shade, the filling block a hair off it. */
function booti(c, R, a = .82) {
  const parts = [[-.03, .5, -1.05, .5, .11, .25, .6], [.03, .36, .95, .46, .1, .25, .6], ...[-2, -1, 0, 1, 2].map((i) => [0, -.13, i * .5, .56 - abs(i) * .045, .1, .9, 1]), [-.36, -.16, -.45, .2, .055, .5, 1], [.33, -.2, .5, .2, .055, .5, 1]];
  c.save(); c.translate((R() - .5) * .03, (R() - .5) * .03); for (const [x, y, turn, L, w, p, tone] of parts) at(c, x, y, turn, () => { c.beginPath(); petal(c, L, w, p); c.fillStyle = ink(a * tone); c.fill(); }); c.restore();
  c.strokeStyle = DEEP; c.lineWidth = .017; for (const [x, y, turn, L, w, p] of parts) at(c, x, y, turn, () => { c.beginPath(); petal(c, L, w, p); if (p < .3) { c.moveTo(0, 0); c.lineTo(0, -L * .75); } c.stroke(); });
  c.lineWidth = .034; c.beginPath(); line(c, [[.02, .74], [-.04, .5], [.03, .2], [0, -.1]]); c.stroke();
  c.lineWidth = .02; c.beginPath(); line(c, [[0, .22], [-.2, .1], [-.36, -.16]]); line(c, [[.01, .08], [.18, 0], [.33, -.2]]); c.stroke();
  at(c, 0, .02, 0, () => { c.beginPath(); petal(c, .2, .075, .4); c.fillStyle = DEEP; c.fill(); });
  for (const t of [-.75, -.25, .25, .75]) dot(c, sin(t) * .64, -.13 - cos(t) * .64, .018, DEEP);
}
const rose = (c, R, a, r = .52) => { const t0 = R(); for (let i = 0; i < 6; i++) at(c, 0, 0, t0 + i * TAU / 6, () => press(c, a, () => petal(c, r, r * .29, .85))); for (let i = 0; i < 6; i++) dot(c, sin(t0 + (i + .5) * TAU / 6) * r * 1.15, -cos(t0 + (i + .5) * TAU / 6) * r * 1.15, r * .055, DEEP); dot(c, 0, 0, r * .21, DEEP); dot(c, 0, 0, r * .08, CLOTH); };
const twig = (c, a, x, y, turn, L) => at(c, x, y, turn, () => press(c, a * .68, () => petal(c, L, L * .3, .3)));
/** The vine of the jaal: two stems that swing towards each other and apart; in every eye a flower on its stem, a bud above it. */
const vine = (k, y) => 1 + 2 * k + (k ? -.8 : .8) * sin(TAU * y / 4.4);
function sprig(c, R, a) {
  c.strokeStyle = DEEP; c.lineWidth = .032; c.beginPath(); line(c, [[0, .2], [.08, .85], [-.05, 1.45], [0, 2.1]]); line(c, [[0, -.7], [.05, -1.15], [0, -1.45]]); c.stroke();
  twig(c, a, .05, 1, 1.1, .34); twig(c, a, -.03, 1.4, -1.15, .3); twig(c, a, .02, -1.05, .9, .2); twig(c, a, 0, -1.1, -.9, .2);
  at(c, 0, -1.38, 0, () => press(c, a, () => petal(c, .36, .1, .6))); at(c, 0, -.25, 0, () => rose(c, R, a));
}
function jaal(c, W, H, alone = false) {
  const R = rng(21);
  for (let k = 0; k < 2; k++) for (let j = 0; j < 12; j++) { const y = (j + .5) * H / 12, x = vine(k, y), up = atan2(-(vine(k, y + .01) - x) / .01, 1) + (j % 2 ? .95 : -.95), L = .34 + R() * .08, a = .95 + R() * .2, tip = x + sin(up) * L; if (alone) twig(c, a, x, y, up, L); else if (abs(tip - 2) > .3 && abs(tip) > .3 && abs(tip - 4) > .3) wrap(c, W, H, x, y, .6, () => twig(c, a, 0, 0, up, L)); }
  c.strokeStyle = DEEP; c.lineWidth = .045; for (let k = 0; k < 2; k++) { c.beginPath(); for (let y = -.3; y <= H + .31; y += .1) c.lineTo(vine(k, y), y); c.stroke(); }
  for (const [x, y] of alone ? [[2, 1.1]] : [[2, 1.1], [0, 3.3]]) wrap(c, W, H, x, y, .4, () => { c.beginPath(); c.ellipse(0, 0, .27, .065, 0, 0, TAU); c.fillStyle = DEEP; c.fill(); });
  if (alone) return at(c, 2, 3.3, 0, () => sprig(c, rng(31), .86)); wrap(c, W, H, 2, 3.3, 2.4, () => sprig(c, rng(31), .86)); wrap(c, W, H, 0, 1.1, 2.4, () => sprig(c, rng(32), .78));
}
/** Ajrakh-like: dyed ground, the lines kept white by the resist, the second dye in the stars. One block is 2 inches. */
function star(c, R) {
  const j = () => (R() - .5) * .022;
  c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * PI / 8, r = i % 2 ? .5 : .8; c.lineTo(cos(a) * r + j(), sin(a) * r + j()); } c.closePath(); c.fillStyle = DEEP; c.fill(); c.strokeStyle = CLOTH; c.lineWidth = .05; c.stroke();
  for (let i = 0; i < 8; i++) at(c, 0, 0, i * PI / 4 + PI / 8, () => { c.beginPath(); petal(c, .36, .07, .5); c.fillStyle = CLOTH; c.fill(); });
  dot(c, 0, 0, .1, ink(.9)); dot(c, 0, 0, .04, CLOTH);
  for (let i = 0; i < 16; i++) dot(c, cos((i + .5) * PI / 8) * .95 + j(), sin((i + .5) * PI / 8) * .95 + j(), .036 + j() * .3, CLOTH);
}
function knot(c) {
  c.strokeStyle = CLOTH; c.lineWidth = .045; c.beginPath(); c.arc(0, 0, .44, 0, TAU); c.stroke();
  for (let i = 0; i < 4; i++) at(c, 0, 0, i * PI / 2 + PI / 4, () => { c.beginPath(); petal(c, .34, .1, .7); c.fillStyle = CLOTH; c.fill(); });
  dot(c, 0, 0, .075, DEEP); for (let i = 0; i < 4; i++) dot(c, cos(i * PI / 2) * .28, sin(i * PI / 2) * .28, .03, CLOTH);
}
function ajrakh(c, W, H) {
  const R = rng(33); for (let i = 0; i < W / 2; i++) for (let j = 0; j < H / 2; j++) { c.fillStyle = ink(.87 + R() * .07); c.fillRect(2 * i - .01, 2 * j - .01, 2.02, 2.02); }
  for (let i = 0; i < W / 2; i++) for (let j = 0; j < H / 2; j++) { const turn = (R() - .5) * .03, seed = 300 + i * 7 + j; wrap(c, W, H, 1 + 2 * i, 1 + 2 * j, 1.2, () => at(c, 0, 0, turn, () => star(c, rng(seed)))); wrap(c, W, H, 2 * i, 2 * j, .6, () => knot(c)); }
}
/** The mango: a round foot and a neck that curls. Its outline, set in by d, is the walk of the two sides of a spine. */
const SPINE = (() => { const p = [], n = 48; let x = 0, y = 0; for (let i = 0; i <= n; i++) { const t = i / n, a = -PI / 2 + 3.5 * t ** 2.2; p.push([x, y, a, 1.25 * (1 - t) ** .85]); x += cos(a) * 4.4 / n; y += sin(a) * 4.4 / n; } return p; })();
const rind = (d) => { const s = SPINE.filter((p) => p[3] > d), side = (q) => s.map(([x, y, a, w]) => [x + cos(a + q) * (w - d), y + sin(a + q) * (w - d)]); return [...side(-PI / 2), ...side(PI / 2).reverse(), ...Array.from({ length: 7 }, (_, k) => [cos((k + 1) / 8 * PI) * (1.25 - d), sin((k + 1) / 8 * PI) * (1.25 - d)])]; };
const beads = (c, p, gap, r, fill) => { let run = gap; p.forEach((q, i) => { if (i) run += hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); if (run >= gap) { dot(c, q[0], q[1], r, fill); run = 0; } }); };
function mango(c, R, a) {
  beads(c, rind(-.17), .27, .075, ink(a)); press(c, a, () => loop(c, rind(0)), .03);
  c.beginPath(); loop(c, rind(.2)); c.strokeStyle = CLOTH; c.lineWidth = .055; c.stroke();
  c.beginPath(); loop(c, rind(.36)); c.fillStyle = DEEP; c.fill(); c.beginPath(); loop(c, rind(.64)); c.fillStyle = CLOTH; c.fill(); beads(c, rind(.5), .21, .04, CLOTH);
  at(c, 0, .08, 0, () => rose(c, R, a, .4));
  for (const i of [9, 15, 20]) { const [x, y, t, w] = SPINE[i], L = (w - .64) * 1.05; for (const s of [-.8, .8]) twig(c, a * 1.2, x, y, t + PI / 2 + s, L); dot(c, x, y, .035, DEEP); }
}
function posy(c, R, a = .82) { for (let i = 0; i < 4; i++) twig(c, a, sin(i * PI / 2 + PI / 4) * .7, -cos(i * PI / 2 + PI / 4) * .7, i * PI / 2 + PI / 4, .5); for (let i = 0; i < 4; i++) dot(c, sin(i * PI / 2) * .95, -cos(i * PI / 2) * .95, .06, ink(a)); rose(c, R, a, .56); }
function paisley(c, W, H) {
  wrap(c, W, H, 1.8, 3.75, 5, () => at(c, 0, 0, -.12, () => mango(c, rng(211), .87), 1.15)); wrap(c, W, H, 6.2, 8.75, 5, () => at(c, 0, 0, .12, () => mango(c, rng(212), .8), 1.15, -1));
  wrap(c, W, H, 6, 2.5, 1.4, () => posy(c, rng(213))); wrap(c, W, H, 2, 7.5, 1.4, () => posy(c, rng(214), .88));
  for (const [x, y] of [[0, 0], [4, 0], [0, 5], [4, 5]]) wrap(c, W, H, x, y, .4, () => { for (let i = 0; i < 3; i++) dot(c, sin(i * TAU / 3) * .13, -cos(i * TAU / 3) * .13, .065, ink(.8)); });
}
const square = (c, R) => press(c, .82 + R() * .15, () => { const j = () => (R() - .5) * .03; c.moveTo(-.5 + j(), -.5 + j()); c.lineTo(.5 + j(), -.5 + j()); c.lineTo(.5 + j(), .5 + j()); c.lineTo(-.5 + j(), .5 + j()); c.closePath(); }, .03);
const checker = (c, W, H) => { for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if ((i + j) % 2 === 0) wrap(c, W, H, i, j, .8, () => square(c, rng(400 + i * 9 + j))); };

// ---- tied and dyed ----
/** One tied dot, a quarter inch: the thread kept the dye off a small square pulled a little out of round, and a little dye found its middle. */
function tie(c, R, k = 1) {
  c.save(); c.translate((R() - .5) * .05, (R() - .5) * .05); c.rotate(R() * PI); c.scale(k * (1 + R() * .3), k);
  const g = c.createRadialGradient(0, 0, .07, 0, 0, .18); g.addColorStop(0, pale(.8)); g.addColorStop(1, pale(0)); c.fillStyle = g; c.fillRect(-.2, -.2, .4, .4);
  const s = .125, j = () => (R() - .5) * .03; c.beginPath(); loop(c, [[-s + j(), -s + j()], [s + j(), -s + j()], [s + j(), s + j()], [-s + j(), s + j()]]); c.fillStyle = CLOTH; c.fill();
  dot(c, j(), j(), .045, ink(.62)); dot(c, j() * .5, j() * .5, .02, ink(1)); c.restore();
}
const ringOf = (out, x, y, r, n, t = 0) => { for (let i = 0; i < n; i++) out.push([x + cos(t + i / n * TAU) * r, y + sin(t + i / n * TAU) * r]); return out; };
function bandhani(c, W, H) {
  c.fillStyle = ink(.94); c.fillRect(-.1, -.1, W + .2, H + .2);
  for (const [x, y, s] of [[3, 3, 43], [0, 0, 44]]) wrap(c, W, H, x, y, 1.1, () => { c.beginPath(); blob(c, 0, 0, .84, rng(s), .06, 12); c.fillStyle = DEEP; c.fill(); });
  const dots = []; for (const [x, y, t] of [[3, 3, 0], [0, 0, .3]]) { ringOf(dots, x, y, 0, 1); ringOf(dots, x, y, .52, 6, t); ringOf(dots, x, y, 1.12, 12, t + .26); ringOf(dots, x, y, 1.74, 20, t); }
  for (const [x, y] of [[3, 0], [0, 3]]) { ringOf(dots, x, y, 0, 1); ringOf(dots, x, y, .42, 4, PI / 4); }
  dots.forEach(([x, y], i) => wrap(c, W, H, x, y, .3, () => tie(c, rng(500 + i))));
}
/** Leheriya: the cloth is rolled from corner to corner and tied, so the stripes run on the slant, their edges ripple, and dye creeps a little under each tie. A stripe: [at, wide, red, green] in a run of 3. */
const WAVES = [[.1, .6, .95, 0], [.84, .1, .6, 0], [1.06, .1, .6, 0], [1.32, .42, 1, 1], [1.88, .1, .6, 0], [2.12, .3, .9, 0], [2.54, .08, .5, 0], [2.74, .16, .95, 0]];
function leheriya(c) {
  c.save(); c.transform(.5, .5, .5, -.5, 0, 0);                 // from (across the stripes, along them) to the cloth
  const edge = (t, ph) => .034 * sin(TAU * t * 1.5 + ph * 5) + .028 * sin(TAU * t * 7 / 3 + ph * 11) + .024 * sin(TAU * t * 5 / 6 + ph * 3), band = (s0, s1, p0, p1, fill, grow) => { c.beginPath(); for (let t = -6.3; t <= 6.31; t += .05) c.lineTo(s0 - grow + edge(t, p0), t); for (let t = 6.3; t >= -6.31; t -= .05) c.lineTo(s1 + grow + edge(t, p1), t); c.fillStyle = fill; c.fill(); };
  for (let m = -1; m < 5; m++) WAVES.forEach(([s, wide, r, g], i) => { c.globalAlpha = .3; band(3 * m + s, 3 * m + s + wide, i * .37, i * .37 + .21, ink(r * .8, g * .5), .085); c.globalAlpha = .45; band(3 * m + s, 3 * m + s + wide, i * .37 + .3, i * .37 + .6, ink(r * .9, g * .7), .04); c.globalAlpha = 1; band(3 * m + s, 3 * m + s + wide, i * .37 + .5, i * .37 + .71, ink(r, g), 0); });
  c.restore();
}
/** Ikat: the threads were tied and dyed before the weaving. Every thread sits a little higher or lower than the next, so a shape feathers along the thread and stays clean across it. A shape: [x, y, half width, half height, levels], a level [how far in, red, green]. */
function ikat(c, x0, x1, count, shapes, seed) {
  const tw = 1 / 24, h = (i, k) => rng(seed + i * 131 + k * 17)();
  for (let i = floor(x0 / tw); i <= x1 / tw; i++) {
    const id = (i % count + count) % count, x = (i - .5) * tw, shift = (h(id >> 2, 1) - .5) * .16 + (h(id, 2) - .5) * .09, tone = .92 + (h(id, 3) - .5) * .14;
    for (const [cx, cy, hw, hh, levels] of shapes) levels.forEach(([s, r, g], k) => {
      const reach = hh * (s - abs(i * tw - cx) / hw); if (reach <= 0) return; const y0 = cy - reach + shift, e0 = min(reach, .03 + h(id, 10 + k) * .1), e1 = min(reach, .03 + h(id, 20 + k) * .1);
      if (r) { c.fillStyle = ink(r * tone * .5, g * .5); c.fillRect(x, y0 - e0, tw + .004, 2 * reach + e0 + e1); c.fillStyle = ink(r * tone, g); c.fillRect(x, y0, tw + .004, 2 * reach); }
      else { c.fillStyle = CLOTH; c.fillRect(x, y0, tw + .004, 2 * reach); c.fillStyle = ink(.4); c.fillRect(x, y0, tw + .004, e0); c.fillRect(x, y0 + 2 * reach - e1, tw + .004, e1); }
    });
  }
}
const IKAT = [[[.95, .9, 0], [.7, 0, 0], [.5, 1, 1], [.2, 0, 0]], [[.95, .9, 0], [.72, .5, 0], [.5, 0, 0], [.28, 1, 1], [.1, 0, 0]]];
/** Tie-dye: the cloth is pinched at a point, twisted flat into a disc and dyed in wedges. Opened, each wedge is an arm round the eye that widens outwards. The pleats of the twist lie nearer to the spokes than the arms do and cross them at a slant: each pleat took the dye a little further or less far, so an arm has a sawn edge, pale lines where a fold kept the dye out, and in the white a little dye that crept along a fold. Where two eyes meet, the nearer one wins, and an eye reaches further one way than another so that they do not meet in a ruled line. An eye: [x, y, which way round]. The third value handed back is the pleat, for a rim. */
const twirl = (W, H, eyes, reach) => { const warp = noise(81, 6, 8), grain = noise(82, 14, 18), pleat = noise(86, 44, 9), thin = noise(87, 96, 9), k = new Float32Array(eyes.length); return (x, y, v) => {
  const wp = (warp(x / W * 6, y / H * 8) - .5) * .24, gr = grain(x / W * 14, y / H * 18); let r = 0, g = 0, sum = 0, top = 0;
  for (let i = 0; i < eyes.length; i++) { const dx = x - eyes[i][0], dy = y - eyes[i][1], d2 = dx * dx + dy * dy, s2 = 2 * dx * dy / (d2 + 1), c2 = (dx * dx - dy * dy) / (d2 + 1), t = max(0, 1 - Math.sqrt(d2) / (reach * (1 + .11 * s2 + .12 * s2 * c2))), t4 = t * t * t * t; k[i] = t4 * t4 * t * t; if (k[i] > top) top = k[i]; }
  for (let i = 0; i < eyes.length; i++) { k[i] -= top * .05; if (k[i] <= 0) continue;
    const dx = x - eyes[i][0], dy = y - eyes[i][1], d = Math.sqrt(dx * dx + dy * dy), th = eyes[i][2] * atan2(dy, dx) / TAU, lg = Math.log(1 + d / 2.2), near = sstep(.3, 2.4, d), far = sstep(4, 9, d), a = pleat(th * 44 + lg * 12, lg * 3.5), b = thin(th * 96 + lg * 30, lg * 3.5 + 4);
    const p = 4 * th + 2.6 * lg + wp + ((a - .5) * .42 + (b - .5) * .2 * far) * near, arm = round(p), w = abs(p - arm), band = sstep(.37, .15, w), vein = sstep(.34, .02, b) * far, eye = sstep(1, .3, d);
    r += k[i] * mix(mix(.06 + .1 * gr + .24 * sstep(.68, .95, a) * near, .7 + .2 * b + .1 * gr, band) * (1 - .42 * vein * band), 1, eye); g += k[i] * mix(arm % 2 ? 0 : sstep(.2, .03, w) * .85 * (1 - .5 * vein), .7, eye); sum += k[i]; v[2] = a; }
  v[0] = sum ? r / sum : 0; v[1] = sum ? g / sum : 0; }; };
const images = (W, H, eyes) => eyes.flatMap(([x, y, dir]) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [x + i * W, y + j * H, dir])));
const spiral = (c, W, H) => dyed(c, W, H, 11, twirl(W, H, images(W, H, [[0, 9, 1]]), 25));
/** Bound rings: the cloth is pinched to a point and bound round and round; each binding keeps a pale ring, pleated like a fan, and the dye pools dark beside it. */
function burst(c, R, r) {
  const g = c.createRadialGradient(0, 0, r * .7, 0, 0, r * 1.3); g.addColorStop(0, dark(0)); g.addColorStop(.5, dark(.5)); g.addColorStop(1, dark(0)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 1.3, 0, TAU); c.fill();
  c.strokeStyle = CLOTH; c.lineWidth = .035; c.globalAlpha = .17; c.beginPath(); const n = round(r * 26); for (let i = 0; i < n; i++) { const a = (i + R()) / n * TAU; c.moveTo(cos(a) * r * .1, sin(a) * r * .1); c.lineTo(cos(a) * r * (.9 + R() * .2), sin(a) * r * (.9 + R() * .2)); } c.stroke();
  for (const q of r > 1.6 ? [.3, .58, .86] : [.4, .82]) { const m = round(q * r * 30); c.globalAlpha = .34; c.lineWidth = r * .07 + .04; c.beginPath(); blob(c, 0, 0, q * r, R, .03, 14); c.stroke(); for (let i = 0; i < m; i++) { const a = (i + R() * .8) / m * TAU, len = .07 + R() * .13, d = q * r + (R() - .5) * .05; c.globalAlpha = .45 + R() * .55; c.lineWidth = .03 + R() * .035; c.beginPath(); c.moveTo(cos(a) * (d - len), sin(a) * (d - len)); c.lineTo(cos(a) * (d + len), sin(a) * (d + len)); c.stroke(); } }
  c.globalAlpha = 1; c.beginPath(); blob(c, 0, 0, r * .07 + .05, R, .3, 7); c.fillStyle = CLOTH; c.fill(); dot(c, 0, 0, .035, ink(.9));
}
const BURSTS = [[3, 3, 2.6], [9, 2.2, 1.7], [8.6, 7.6, 2.9], [2.6, 9, 2.1], [5.8, 10.6, 1.1], [11.7, 5.2, 1]];
function rings(c, W, H) {
  const R = rng(91); c.fillStyle = ink(.9); c.fillRect(-.1, -.1, W + .2, H + .2);
  for (let i = 0; i < 9; i++) { const x = R() * W, y = R() * H, r = 1.5 + R() * 1.5; wrap(c, W, H, x, y, r, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, dark(.3)); g.addColorStop(1, dark(0)); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); }); }
  BURSTS.forEach(([x, y, r], i) => wrap(c, W, H, x, y, r * 1.35, () => burst(c, rng(700 + i), r)));
}

// ---- woven ----
/** Threads of two sets, one over the other: where both carry ink the cloth is full, where one does it is half. Each thread took the dye a little differently. A stripe: [at, wide, red, green]. */
function weave(c, W, H, warp, weft, seed = 71) {
  const R = rng(seed), T = 1 / 48; c.save(); c.globalCompositeOperation = "lighter";
  [warp, weft].forEach((set, turn) => { for (const [from, wide, r, g = 0] of set) for (let u = from; u < from + wide - 1e-6; u += T) { const w = min(T, from + wide - u), v = 1 + (R() - .5) * .16; c.fillStyle = ink(r * v, g * v); turn ? c.fillRect(-.1, u, W + .2, w) : c.fillRect(u, -.1, w, H + .2); } }); c.restore();
}
const CHECK = (n) => Array.from({ length: n }, (_, i) => [i + .25, .5, .5]), TICK = (n) => Array.from({ length: n }, (_, i) => .3 + .6 * i).flatMap((x) => [[x - .09, .021, .5], [x, .125, .95], [x + .2, .021, .5]]);
const MADRAS = [[.15, 1.1, .34], [1.4, .12, .7], [1.7, .5, .18], [2.38, .08, .9, .9], [2.6, .7, .5], [3.42, .07, .7], [3.6, .07, .7], [3.9, .85, .22], [4.85, .09, .9, .9]], HOOPS = [[.5, 3, .93], [.82, .125, 0, .9], [3.05, .125, 0, .9]];
const gingham = (c, W, H) => weave(c, W, H, CHECK(W), CHECK(H)), madras = (c, W, H) => weave(c, W, H, MADRAS, MADRAS, 72), ticking = (c, W, H) => weave(c, W, H, TICK(5), [], 73);
/** The edge that pinking shears leave. */
const pinked = (c, x, y, w, h, t = .22) => { const nx = round(w / t), ny = round(h / t), p = []; for (let i = 0; i < nx; i++) p.push([x + i * w / nx, y], [x + (i + .5) * w / nx, y - t / 2]); for (let i = 0; i < ny; i++) p.push([x + w, y + i * h / ny], [x + w + t / 2, y + (i + .5) * h / ny]); for (let i = 0; i < nx; i++) p.push([x + w - i * w / nx, y + h], [x + w - (i + .5) * w / nx, y + h + t / 2]); for (let i = 0; i < ny; i++) p.push([x, y + h - i * h / ny], [x - t / 2, y + h - (i + .5) * h / ny]); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); };
const stitch = (c, path) => { c.beginPath(); path(); c.setLineDash([.24, .16]); c.strokeStyle = DEEP; c.lineWidth = .05; c.stroke(); c.setLineDash([]); };

// ---- pictures ----
/** Camouflage: a patch has round arms with sharp bays between them and lies on its side; the darker patches sit over the edges of the lighter. */
const splat = (c, R, r) => { const p1 = R() * TAU, p2 = R() * TAU, p3 = R() * TAU, sx = 1.5 + R() * .7, tilt = (R() - .5) * .8, pts = []; for (let i = 0; i < 48; i++) { const t = i / 48 * TAU, d = r * (.4 + .46 * abs(cos(1.5 * t + p1)) + .3 * abs(cos(2.5 * t + p2)) + .1 * cos(4 * t + p3)), x = cos(t) * d * sx, y = sin(t) * d; pts.push([x * cos(tilt) - y * sin(tilt), x * sin(tilt) + y * cos(tilt)]); } loop(c, pts); };
function camo(c, W, H, nx = 3, ny = 3, k = 1) {
  const R = rng(131); [[.42, 0, 1.55], [.86, 0, 1.2], [1, 1, .74]].forEach(([r, g, size], L) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = (i + .5 + L * .37 + (R() - .5) * .6) * W / nx % W, y = (j + .5 + L * .29 + (R() - .5) * .6) * H / ny % H, seed = 200 + L * 40 + i * 6 + j; c.fillStyle = ink(r, g); wrap(c, W, H, x, y, 4.5 * k, () => { c.beginPath(); splat(c, rng(seed), size * k); c.fill(); }); } });
}
/** A big flower with five wide petals that lie over each other, darker towards its throat, and the long column that stands out of it. */
function leaf(c, L) {
  c.beginPath(); petal(c, L, L * .27, .3); c.fillStyle = ink(.42); c.fill(); c.save(); c.clip(); c.fillStyle = ink(.62); c.fillRect(0, -L, L, L); c.restore();
  c.strokeStyle = CLOTH; c.lineWidth = L * .018; c.beginPath(); c.moveTo(0, -L * .04); c.quadraticCurveTo(L * .03, -L * .5, 0, -L * .94); for (let i = 1; i < 5; i++) for (const s of [-1, 1]) { c.moveTo(0, -L * i / 5.6); c.lineTo(s * L * .16 * (1 - i / 8), -L * (i / 5.6 + .16)); } c.stroke();
}
function bloom(c, R, r) {
  const t0 = R() * TAU, w = r * .56;
  for (let i = 0; i < 5; i++) at(c, 0, 0, t0 + i * TAU / 5 + (R() - .5) * .16, () => {
    const j = () => (R() - .5) * r * .05, L = r * (.94 + R() * .1);
    c.beginPath(); loop(c, [[0, r * .04], [-.3 * w, -.2 * L], [-w, -.58 * L], [-.86 * w, -.9 * L], [-.4 * w, -L], [0, -.93 * L], [.4 * w, -1.02 * L], [.86 * w, -.9 * L], [w, -.58 * L], [.3 * w, -.2 * L]].map(([x, y]) => [x + j(), y + j()]));
    c.fillStyle = ink(.84); c.fill(); c.strokeStyle = CLOTH; c.lineWidth = r * .017; c.stroke(); c.save(); c.clip();
    const g = c.createRadialGradient(0, 0, r * .1, 0, 0, r * .62); g.addColorStop(0, dark(.95)); g.addColorStop(1, dark(0)); c.fillStyle = g; c.fillRect(-r, -r * 1.1, 2 * r, r * 1.2);
    c.strokeStyle = ink(1, .35); c.lineWidth = r * .008; c.beginPath(); for (let k = -2; k <= 2; k++) { c.moveTo(0, -r * .12); c.quadraticCurveTo(k * w * .22, -L * .5, k * w * .36, -L * (.86 - abs(k) * .04)); } c.stroke(); c.restore();
  });
  const a = t0 + .5; c.strokeStyle = CLOTH; c.lineWidth = r * .034; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(sin(a) * r * .3 + r * .08, -cos(a) * r * .3, sin(a) * r * .56, -cos(a) * r * .56); c.stroke();
  for (let i = 0; i < 9; i++) { const q = r * (.36 + R() * .24), t = a + (R() - .5) * .5; dot(c, sin(t) * q, -cos(t) * q, r * .022, CLOTH); } dot(c, 0, 0, r * .07, DEEP);
}
const leaves = (c, R, r, n) => { for (let k = 0; k < n; k++) at(c, 0, 0, (k + R() * .7) * TAU / n, () => at(c, 0, -r * .5, (R() - .5) * .5, () => leaf(c, r * (1 + R() * .25)))); };
const BLOOMS = [[3.5, 4, 3.1], [10.3, 9.6, 2.9], [10.2, 2.5, 2.1], [3.6, 10.9, 2.3]];
function blooms(c, W, H) { BLOOMS.forEach(([x, y, r], i) => wrap(c, W, H, x, y, r * 2.2, () => leaves(c, rng(150 + i), r, 4))); BLOOMS.forEach(([x, y, r], i) => wrap(c, W, H, x, y, r * 1.2, () => bloom(c, rng(160 + i), r))); }
/** Small flowers of the wayside, each one inch from foot to head, its foot at (0, .45). */
function weed(c, kind, a) {
  const stem = (p) => { c.strokeStyle = ink(a * .6); c.lineWidth = .024; c.beginPath(); line(c, p); c.stroke(); }, lf = (x, y, t, L) => at(c, x, y, t, () => { c.beginPath(); petal(c, L, L * .2, .3); c.fillStyle = ink(a * .6); c.fill(); }), pt = (x, y, t, L, w, p) => at(c, x, y, t, () => { c.beginPath(); petal(c, L, w, p); c.fillStyle = ink(a); c.fill(); });
  if (kind === 0) { stem([[0, .45], [.05, .2], [0, -.1]]); lf(.03, .25, 1, .2); for (let i = 0; i < 7; i++) pt(0, -.2, i * TAU / 7, .2, .05, .95); dot(c, 0, -.2, .055, DEEP); }
  else if (kind === 1) { stem([[0, .45], [-.04, .15], [0, -.08]]); lf(0, .42, -.5, .34); lf(0, .42, .45, .3); for (const t of [-.4, .4, 0]) { pt(0, -.06, t, .27, .075, .35); at(c, 0, -.06, t, () => { c.strokeStyle = CLOTH; c.lineWidth = .012; c.stroke(); }); } at(c, 0, 0, 0, () => { c.beginPath(); petal(c, .1, .05, .5); c.fillStyle = DEEP; c.fill(); }); }
  else if (kind === 2) { stem([[0, .5], [.06, .1], [0, -.42]]); for (let i = 0; i < 7; i++) dot(c, (i % 2 ? .07 : -.07) * (1 - i / 12) + .03 * (1 - i / 7), .2 - i * .095, .05 - i * .003, ink(a)); dot(c, 0, -.45, .035, ink(a)); }
  else for (const [x, y, k] of [[-.1, .05, 1], [.16, -.08, .7]]) { for (let i = 0; i < 5; i++) dot(c, x + sin(i * TAU / 5) * .085 * k, y - cos(i * TAU / 5) * .085 * k, .06 * k, ink(a * .8)); dot(c, x, y, .03 * k, DEEP); }
}
function meadow(c, W, H) { const R = rng(171); scatter(R, W, H, Array(40).fill(.6)).forEach(([x, y], i) => { const turn = R() * TAU, a = .78 + R() * .18; wrap(c, W, H, x, y, 1, () => at(c, 0, 0, turn, () => weed(c, i % 4, a), 1.4)); }); }
/** Sea: rows of waves, each with a lip that falls forward, the row behind showing over its back. A wave is 3 wide, its feet on y = 0. */
const ridge = (c, x, n) => { c.moveTo(x, 0); for (let i = 0; i < n; i++, x += 3) { c.bezierCurveTo(x + .9, -.05, x + 1.35, -1.5, x + 2.15, -1.55); c.bezierCurveTo(x + 2.6, -1.58, x + 2.95, -1.3, x + 2.98, -.95); c.bezierCurveTo(x + 2.99, -.8, x + 2.9, -.72, x + 2.8, -.78); c.bezierCurveTo(x + 2.82, -1, x + 2.6, -1.18, x + 2.38, -1.1); c.bezierCurveTo(x + 2.05, -.98, x + 2, -.5, x + 2.35, -.22); c.bezierCurveTo(x + 2.55, -.06, x + 2.8, 0, x + 3, 0); } };
function swell(c, x, n, a) {
  c.beginPath(); ridge(c, x, n); c.lineTo(x + 3 * n, 1.8); c.lineTo(x, 1.8); c.closePath(); c.fillStyle = ink(a); c.fill(); c.beginPath(); ridge(c, x, n); c.strokeStyle = CLOTH; c.lineWidth = .07; c.stroke();
  for (let i = 0; i < n; i++) at(c, x + 3 * i, 0, 0, () => {
    c.strokeStyle = CLOTH; c.lineWidth = .05; c.beginPath(); for (let k = 1; k < 4; k++) { c.moveTo(.35 * k, .3); c.bezierCurveTo(.8 + .4 * k, .05, 1.25 + .26 * k, -1.42 + .36 * k, 1.8, -1.45 + .4 * k); } c.stroke();
    c.beginPath(); c.moveTo(2.38, -1.1); c.bezierCurveTo(2.05, -.98, 2, -.5, 2.35, -.22); c.bezierCurveTo(1.88, -.5, 1.9, -.95, 2.38, -1.1); c.fillStyle = DEEP; c.fill();
    for (const [fx, fy, fr] of [[3.1, -1.05, .06], [3.28, -.82, .045], [3.05, -.62, .05], [3.3, -1.25, .035], [2.72, -.5, .04]]) dot(c, fx, fy, fr, CLOTH);
  });
}
const sea = (c) => { for (let j = -1; j < 5; j++) at(c, 0, (j + 1) * 1.25, 0, () => swell(c, j & 1 ? -4.5 : -3, 4, j & 1 ? .56 : .9)); };
/** A leopard-like spot: a tawny middle and round it a dark ring broken in two, three or four, each piece thick in its middle and blunt at its ends, no two alike. */
function rosette(c, R, r) {
  const n = 2 + (R() < .75) + (R() < .3), t0 = R() * TAU; c.scale(1, .8 + R() * .2); c.beginPath(); blob(c, 0, 0, r * .92, R, .2, 8); c.fillStyle = ink(.34); c.fill(); c.beginPath();
  for (let i = 0; i < n; i++) { const a = t0 + (i + (R() - .5) * .3) * TAU / n, span = TAU / n * (.6 + R() * .28), thick = r * (.42 + R() * .22), p = []; for (let j = 0; j < 9; j++) { const f = j / 8, t = a + span * f, w = thick * (.45 + .55 * sin(PI * f) ** .5) * (.82 + R() * .36), q = r * (1 + (R() - .5) * .16); p.push([cos(t) * (q + w * .45), sin(t) * (q + w * .45)]); p.unshift([cos(t) * (q - w * .55), sin(t) * (q - w * .55)]); } loop(c, p); }
  c.fillStyle = ink(1, .55); c.fill();
}
function pelt(c, W, H, keep = () => 1, tall = H) {
  const R = rng(181), big = scatter(R, W, H, Array.from({ length: 90 }, () => (.34 + R() * .26) * 1.4).sort((a, b) => b - a), .02, 400), small = [];
  for (let i = 0; i < 90; i++) { const x = R() * W, y = R() * H, r = .07 + R() * .07; if ([...big, ...small].every((o) => { const dx = abs(o[0] - x), dy = abs(o[1] - y); return hypot(min(dx, W - dx), min(dy, H - dy)) > o[2] + r + .1; })) small.push([x, y, r]); }
  big.forEach(([x, y, r], i) => { const k = keep(x, y); const turn = R() * TAU; if (k > 0) wrap(c, W, tall, x, y, 1.2, () => at(c, 0, 0, turn, () => rosette(c, rng(900 + i), r / 1.4 * k))); });
  small.forEach(([x, y, r], i) => { if (keep(x, y) > 0) wrap(c, W, tall, x, y, .3, () => { c.beginPath(); blob(c, 0, 0, r, rng(990 + i), .3, 6); c.fillStyle = ink(1, .55); c.fill(); }); });
}
/** Terrazzo: broken chips of three shades, large to small, and grit between them. */
function chip(c, R, r, fill) { const n = 5 + floor(R() * 3), sq = .6 + R() * .4; c.beginPath(); for (let i = 0; i < n; i++) { const a = (i + R() * .7) / n * TAU, d = r * (.72 + R() * .36); c.lineTo(cos(a) * d, sin(a) * d * sq); } c.closePath(); c.fillStyle = c.strokeStyle = fill; c.lineWidth = r * .14; c.fill(); c.stroke(); }
function terrazzo(c, W, H, keep = () => 1, k = 1, tall = H) {
  const R = rng(191), n = W * H / 64, sizes = (m, a, b) => Array.from({ length: round(m * n) }, () => (a + R() * (b - a)) * k);
  scatter(R, W, H, [...sizes(12, .45, .7), ...sizes(36, .22, .38), ...sizes(120, .07, .16)], .06 * k).forEach(([x, y, r], i) => { const turn = R() * TAU, t = R(), fill = t < .4 ? ink(.42) : t < .76 ? ink(.9) : DEEP; if (keep(x, y) > R()) wrap(c, W, tall, x, y, r * 1.3, () => at(c, 0, 0, turn, () => chip(c, rng(1200 + i), r, fill))); });
  for (let i = 0; i < 160 * n; i++) { const x = .05 + R() * (W - .1), y = .05 + R() * (H - .1), r = .012 + R() * .02; if (keep(x, y) > R()) dot(c, x, y, r, ink(.55)); }
}
/** A cloud: round heads on a flat foot, lit from the upper left, so the shade lies under each head. */
const HEADS = [[[-.25, -.2, .17], [-.02, -.32, .25], [.23, -.23, .19], [.37, -.12, .1]], [[-.31, -.16, .14], [-.1, -.27, .2], [.14, -.35, .24], [.36, -.15, .13]], [[-.37, -.11, .09], [-.2, -.24, .2], [.1, -.26, .21], [.33, -.13, .11]]];
const puff = (c, w, kind) => { c.rect(-.4 * w, -.17 * w, .8 * w, .17 * w); for (const [x, y, r] of [[-.4, -.085, .085], [.4, -.085, .085], ...HEADS[kind]]) { c.moveTo((x + r) * w, y * w); c.arc(x * w, y * w, r * w, 0, TAU); } };
function cloud(c, w, kind = 0) {
  c.save(); c.beginPath(); puff(c, w, kind); c.clip(); c.fillStyle = ink(.36); c.fillRect(-w, -w, 2 * w, 1.2 * w); c.translate(-.035 * w, -.085 * w); c.beginPath(); puff(c, w, kind); c.fillStyle = CLOTH; c.fill(); c.restore();
  c.strokeStyle = pale(.55); c.lineWidth = .06 * w ** .5; c.beginPath(); c.moveTo(-.78 * w, -.03 * w); c.lineTo(-.54 * w, -.03 * w); c.moveTo(.54 * w, -.2 * w); c.lineTo(.74 * w, -.2 * w); c.stroke();
}
const CLOUDS = [[2.6, 2.6, 4.4], [8.7, 1.7, 3], [6.7, 5.5, 4.8], [11.3, 4.3, 2.4], [1.6, 7.3, 3.2], [9.2, 8.3, 3.6]];
const sky = (c, W, H) => { c.fillStyle = ink(.92); c.fillRect(-.1, -.1, W + .2, H + .2); CLOUDS.forEach(([x, y, w], i) => wrap(c, W, H, x, y, w, () => at(c, 0, 0, 0, () => cloud(c, w, i % 3), 1, i % 2 ? -1 : 1))); };
/** Lightning: our own bolt, three strokes long, with its shadow in the deep shade. */
const BOLT = [[.3, 0], [.74, 0], [.5, .3], [.76, .27], [.44, .63], [.64, .6], [.16, 1], [.34, .69], [.17, .71], [.36, .41], [.12, .44]];
function bolt(c, R, L, a, shade = 1) {
  const p = BOLT.map(([x, y]) => [(x - .45 + (R() - .5) * .03) * L, (y - .5 + (R() - .5) * .03) * L]), path = () => { p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); };
  c.lineJoin = "miter"; if (shade) at(c, .05 * L * shade, .05 * L * abs(shade), 0, () => { c.beginPath(); path(); c.fillStyle = DEEP; c.fill(); }); press(c, a, path, .012 * L); c.lineJoin = "round";
}
function storm(c, W, H) {
  [[2, 2.3, 3.4, 1], [6, 6.8, 3.4, 1], [6.1, 2.2, 2.3, -1], [2.1, 6.7, 2.3, -1]].forEach(([x, y, L, flip], i) => wrap(c, W, H, x, y, L, () => at(c, 0, 0, .2, () => bolt(c, rng(220 + i), L, .95, flip), 1, flip)));
  [[4, 0], [0, 4.5], [4, 4.5], [0, 0]].forEach(([x, y], i) => wrap(c, W, H, x, y, 1.2, () => at(c, 0, 0, .2, () => bolt(c, rng(230 + i), 1.2, .45, 0), 1, i % 2 ? -1 : 1)));
}

// ---- placed with words ----
function jersey(c, W, H, words) {
  const s = say(words), num = (s.match(/\d{1,2}/) || ["10"])[0], name = s.replace(num, "").replace(/\s+/g, " ").trim().toUpperCase(), tall = min(9.2, H - (name ? 4.4 : 2)), top = (H - tall - (name ? 2.6 : 0)) / 2 + (name ? 2.6 : 0);
  if (name) { c.fillStyle = ink(.96); write(c, name, 6, top - .75, 2.1, face(words, BLOCK), 10.6, .06); } numerals(c, num, 6, top, tall, 11);
}
/** A rubber stamp, pressed a little askew: the words round the rim, their first letters in the middle, and the ink thin on one side. */
function stamp(c, W, H, words) {
  const s = say(words).toUpperCase(), R = rng(241), first = s.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 3).map((w) => glyphs(w)[0]).join(""); c.translate(6, H / 2); c.rotate(-.14);
  c.strokeStyle = c.fillStyle = ink(.93); for (const [r, w] of [[5.25, .2], [4.9, .05], [3.3, .09]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
  if (s) rim(c, s, 3.62, .98, face(words, BLOCK)); else for (let i = 0; i < 40; i++) dot(c, cos(i / 40 * TAU) * 4.1, sin(i / 40 * TAU) * 4.1, .1, ink(.93));
  if (first) { write(c, first, 0, 0, 3.3, face(words, ROUND), 4.6, 0, true); c.lineWidth = .07; c.beginPath(); for (const y of [-2.2, 2.2]) { c.moveTo(-2.3, y); c.lineTo(2.3, y); } c.stroke(); } else at(c, 0, .1, 0, () => booti(c, R, .93), 3.4);
  for (let i = 0; i < 320; i++) { const a = R() * TAU, d = 5.4 * R() ** .5, r = .02 + R() * R() * .1; if (R() < .2 + .8 * (.5 + .5 * cos(a - .9))) { c.beginPath(); blob(c, cos(a) * d, sin(a) * d, r, R, .4, 5); c.fillStyle = CLOTH; c.fill(); } }
  const g = c.createRadialGradient(3.6, 2.6, .5, 3.6, 2.6, 4.6); g.addColorStop(0, pale(.55)); g.addColorStop(1, pale(0)); c.fillStyle = g; c.fillRect(-6, -6, 12, 12);
}
/** A crest: a shield with one big letter, a sprig of laurel up each side. */
function crest(c, W, H, words) {
  const s = glyphs(say(words).toUpperCase())[0], shield = () => { c.moveTo(-3.1, -3.45); c.quadraticCurveTo(-1.5, -3.3, 0, -3.85); c.quadraticCurveTo(1.5, -3.3, 3.1, -3.45); c.lineTo(3.1, .5); c.bezierCurveTo(3.1, 2.5, 1.5, 3.5, 0, 4.1); c.bezierCurveTo(-1.5, 3.5, -3.1, 2.5, -3.1, .5); c.closePath(); };
  c.translate(6, H / 2 - .1);
  for (const side of [-1, 1]) at(c, 0, 0, 0, () => { c.strokeStyle = DEEP; c.lineWidth = .06; c.beginPath(); c.arc(0, -.2, 4.95, 1.82, -.3, true); c.stroke(); for (let k = 0; k < 9; k++) { const f = 1.72 - k * .245, x = cos(f) * 4.95, y = -.2 + sin(f) * 4.95; at(c, x, y, f + .6, () => press(c, .86, () => petal(c, .95, .23, .35))); at(c, x, y, f - .55, () => press(c, .55, () => petal(c, .8, .2, .35))); } dot(c, cos(-.38) * 4.95, -.2 + sin(-.38) * 4.95, .13, ink(.86)); }, 1, side);
  press(c, .9, shield, .05); at(c, 0, .1, 0, () => { c.beginPath(); shield(); c.strokeStyle = CLOTH; c.lineWidth = .08; c.stroke(); }, .88);
  if (s) { c.fillStyle = DEEP; write(c, s, .13, .18, 5, face(words, ROUND), 4.2, 0, true); c.fillStyle = CLOTH; write(c, s, 0, .05, 5, face(words, ROUND), 4.2, 0, true); }
  else { for (let i = 0; i < 6; i++) at(c, 0, .1, i * TAU / 6, () => { c.beginPath(); petal(c, 1.7, .5, .85); c.fillStyle = CLOTH; c.fill(); }); dot(c, 0, .1, .4, DEEP); }
}
const round12 = (c, H, r) => c.arc(6, H / 2, r, 0, TAU);

export const DESIGNS = [
  design("booti", "Block print", [4.2, 5], "motif",
    (c, W, H) => { const R = rng(11); [[1.05, 1.25], [1.05, 3.75], [3.15, 0], [3.15, 2.5]].forEach(([x, y], i) => { const turn = (R() - .5) * .1, a = .72 + R() * .2, dx = (R() - .5) * .07, dy = (R() - .5) * .07; wrap(c, W, H, x + dx, y + dy, 1, () => at(c, 0, 0, turn, () => booti(c, rng(100 + i), a))); }); },
    (c, W, H) => at(c, 6, H / 2 - .2, 0, () => booti(c, rng(5), .86), 6.4),
    (c) => { rule(c, 2.74, .15, ink(.9)); rule(c, 2.5, .03, DEEP); rule(c, .36, .03, DEEP); for (let i = 0; i < 3; i++) { at(c, 1 + 2 * i, 1.45, 0, () => booti(c, rng(110 + i), .78 + i * .06), 1.05); wrap(c, 6, FAR, 2 * i, 1.5, .4, () => { for (let k = 0; k < 4; k++) at(c, 0, 0, k * PI / 2 + PI / 4, () => press(c, .8, () => petal(c, .2, .06, .8))); dot(c, 0, 0, .04, DEEP); }); } }),
  design("jaal", "Flower vine", [4, 4.4], "motif", jaal,
    (c, W, H) => { c.translate(1, H / 2 - 8.25); c.scale(2.5, 2.5); c.beginPath(); c.rect(-.4, 1.035, 4.8, 4.53); c.clip(); jaal(c, 4, 4.4, true); at(c, 0, 4.4, 0, () => jaal(c, 4, 4.4, true)); },
    (c) => { const f = (x) => 1.5 + .5 * sin(TAU * x / 3); rule(c, 2.78, .1, ink(.9)); rule(c, .3, .03, DEEP);
      for (let j = 0; j < 16; j++) { const x = (j + .5) * .375, y = f(x); twig(c, 1.2, x, y, atan2(1, -(f(x + .01) - y) / .01) + (y > 1.5 ? .95 : -.95), .34); }
      c.strokeStyle = DEEP; c.lineWidth = .04; c.beginPath(); for (let x = -.2; x <= 6.21; x += .1) c.lineTo(x, f(x)); for (let i = 0; i < 4; i++) { c.moveTo(.75 + 1.5 * i, f(.75 + 1.5 * i)); c.lineTo(.75 + 1.5 * i, i % 2 ? 1.8 : 1.2); } c.stroke();
      for (let i = 0; i < 4; i++) at(c, .75 + 1.5 * i, i % 2 ? 1.84 : 1.16, 0, () => rose(c, rng(40 + i), .84, .4)); }),
  design("ajrakh", "Star tiles", [4, 4], "motif", ajrakh,
    (c, W, H) => { c.translate(6, H / 2); dot(c, 0, 0, 5.4, ink(.9)); c.strokeStyle = CLOTH; for (const [r, w] of [[5.15, .06], [4.3, .1]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } for (let i = 0; i < 28; i++) at(c, 0, 0, i * TAU / 28, () => { c.beginPath(); c.moveTo(-.2, -4.5); c.lineTo(0, -5); c.lineTo(.2, -4.5); c.closePath(); c.fillStyle = CLOTH; c.fill(); }); at(c, 0, 0, 0, () => star(c, rng(34)), 4.2); },
    (c) => { c.fillStyle = ink(.9); c.fillRect(-.1, .3, 6.2, 2.55); c.fillStyle = CLOTH; c.fillRect(-.1, .46, 6.2, .05); c.fillRect(-.1, 2.64, 6.2, .05); for (let i = 0; i < 3; i++) { at(c, 1 + 2 * i, 1.575, 0, () => star(c, rng(35 + i)), .82); wrap(c, 6, FAR, 2 * i, 1.575, .5, () => at(c, 0, 0, 0, () => knot(c), .6)); } }),
  design("bandhani", "Bandhani dots", [6, 6], "motif", bandhani,
    (c, W, H) => { const R = rng(45), dots = ringOf([], 0, 0, 0, 1); c.translate(6, H / 2); c.globalAlpha = .4; c.beginPath(); blob(c, 0, 0, 5.5, R, .03, 20); c.fillStyle = ink(.9); c.fill(); c.globalAlpha = 1; c.beginPath(); blob(c, 0, 0, 5.3, R, .03, 20); c.fillStyle = ink(.94); c.fill(); c.beginPath(); blob(c, 0, 0, 1.75, R, .05, 12); c.fillStyle = DEEP; c.fill();
      [[.62, 6], [1.3, 12], [2.05, 18], [2.8, 26], [3.6, 32], [4.4, 40]].forEach(([r, n], i) => ringOf(dots, 0, 0, r, n, i * .4)); dots.forEach(([x, y], i) => at(c, x, y, 0, () => tie(c, rng(560 + i), 1.25))); },
    (c) => { const dots = []; c.fillStyle = ink(.94); c.fillRect(-.1, .35, 6.2, 2.75); c.globalAlpha = .4; c.fillRect(-.1, .27, 6.2, .1); c.globalAlpha = 1;
      for (let i = 0; i < 16; i++) dots.push([(i + .5) * .375, .68], [(i + .5) * .375, 2.62]); for (let i = 0; i < 18; i++) dots.push([(i + .5) / 3, 1.64 + .5 * sin(TAU * (i + .5) / 9)]); for (let i = 0; i < 4; i++) dots.push([.75 + 1.5 * i, i % 2 ? 1.82 : 1.46]);
      dots.forEach(([x, y], i) => wrap(c, 6, FAR, x, y, .3, () => tie(c, rng(620 + i)))); }),
  design("leheriya", "Leheriya waves", [6, 6], "stripe", leheriya,
    (c, W, H) => patch(c, 6, 6, leheriya, () => round12(c, H, 5.1)),
    (c) => { const zig = (x, ph) => .3 * tri(x / 1.5) + .022 * sin(TAU * x * 1.5 + ph * 5) + .018 * sin(TAU * x * 7 / 3 + ph * 11), band = (y, wide, fill, grow, ph) => { c.beginPath(); for (let x = -.2; x <= 6.21; x += .025) c.lineTo(x, y - grow + zig(x, ph)); for (let x = 6.2; x >= -.21; x -= .025) c.lineTo(x, y + wide + grow + zig(x, ph + .3)); c.fillStyle = fill; c.fill(); };
      [[.55, .14, .55, 0], [.9, .5, .95, 0], [1.6, .14, .55, 0], [1.95, .34, 1, 1], [2.5, .32, .9, 0]].forEach(([y, wide, r, g], i) => { c.globalAlpha = .4; band(y, wide, ink(r * .8, g * .5), .05, i * .37); c.globalAlpha = 1; band(y, wide, ink(r, g), 0, i * .37 + .5); }); }),
  design("ikat", "Ikat diamonds", [4, 6], "stripe",
    (c, W, H) => ikat(c, 0, W, 96, [...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => [x, y, 2, 3, IKAT[0]]), [2, 3, 2, 3, IKAT[1]]], 61),
    (c, W, H) => ikat(c, 1.6, 10.4, 1e9, [[6, H / 2, 4.2, 5.6, [[1, .9, 0], [.8, 0, 0], [.62, 1, 1], [.42, .5, 0], [.26, 0, 0], [.12, .9, 0]]]], 62),
    (c) => { ikat(c, 0, 6, 144, [...[0, 1, 2, 3].map((i) => [.75 + 1.5 * i, 1.5, .68, 1, [[1, .9, 0], [.62, 0, 0], [.32, 1, 1]]]), ...[0, 1, 2, 3, 4].map((i) => [1.5 * i, 1.5, .26, .4, [[1, 1, 1]]])], 63); c.fillStyle = ink(.9); c.fillRect(-.1, 2.66, 6.2, .22); c.fillRect(-.1, .2, 6.2, .06); }),
  design("gingham", "Gingham checks", [4, 4], "stripe", gingham,
    (c, W, H) => { patch(c, 4, 4, gingham, () => pinked(c, 2, H / 2 - 4, 8, 8)); stitch(c, () => c.rect(2.45, H / 2 - 3.55, 7.1, 7.1)); },
    (c) => { c.save(); c.beginPath(); c.rect(-.1, 1.25, 6.2, 1.5); c.clip(); weave(c, 6, 3, CHECK(6), [[1.25, .5, .5], [2.25, .5, .5]]); c.restore(); rule(c, 1.05, .04, ink(.9), 0); rule(c, 2.9, .06, ink(.9), 0); }),
  design("madras", "Madras checks", [5, 5], "stripe", madras,
    (c, W, H) => { const pocket = (d) => { c.moveTo(2.2 + d, H / 2 - 4.2 + d); c.lineTo(9.8 - d, H / 2 - 4.2 + d); c.lineTo(9.8 - d, H / 2 + 2 - d * .4); c.lineTo(6, H / 2 + 4.4 - d * 1.2); c.lineTo(2.2 + d, H / 2 + 2 - d * .4); c.closePath(); }; patch(c, 5, 5, madras, () => pocket(0)); stitch(c, () => pocket(.35)); c.strokeStyle = DEEP; c.lineWidth = .07; c.beginPath(); c.moveTo(2.2, H / 2 - 3.2); c.lineTo(9.8, H / 2 - 3.2); c.stroke(); },
    (c) => { c.save(); c.beginPath(); c.rect(-.1, .9, 6.2, 1.95); c.clip(); weave(c, 6, 3, MADRAS.map(([a, w, ...v]) => [a * 1.2, w * 1.2, ...v]), [[1.05, .3, .34], [1.5, .1, .9, .9], [1.75, .6, .5], [2.5, .07, .7], [2.65, .2, .22]], 72); c.restore(); }),
  design("pinstripe", "Thin stripes", [3, 3], "stripe", ticking,
    (c, W, H) => patch(c, 3, 3, ticking, () => round12(c, H, 4.7)),
    (c) => weave(c, 6, 3, [], [[.9, .021, .5], [.99, .125, .95], [1.19, .021, .5], [1.6, .021, .5], [1.69, .125, .95], [1.89, .021, .5], [2.4, .4, .95]], 73)),
  design("rugby", "Rugby stripes", [6, 6], "stripe", (c, W, H) => weave(c, W, H, [], HOOPS, 74),
    (c, W, H) => { c.save(); c.beginPath(); c.rect(.6, 0, 10.8, H); c.clip(); weave(c, 12, H, [], [[H / 2 - 3.2, 3, .93], [H / 2 - 2.9, .125, 0, .9], [H / 2 - .45, .125, 0, .9], [H / 2 + .6, .8, .93], [H / 2 + 2.1, .35, .93]], 74); c.restore(); },
    (c) => weave(c, 6, 3, [], [[.8, .3, .93], [1.5, 1.3, .93], [1.72, .125, 0, .9], [2.45, .125, 0, .9]], 74)),
  design("spiral", "Tie-dye spiral", [24, 30], "spiral", spiral,
    (c, W, H) => { const f = twirl(12, H, [[6, H / 2, 1]], 40), grain = noise(83, 9, 9); dyed(c, 12, H, 12, (x, y, v) => { f(x, y, v); const k = sstep(5.9, 4.6, hypot(x - 6, y - H / 2) + (v[2] - .5) * 1.7 + (grain(x / 12 * 9, y / H * 9) - .5) * .5); v[0] *= k; v[1] *= k; }); },
    (c) => { const tide = noise(84, 4, 1), fine = noise(85, 12, 6); dyed(c, 6, 3, 16, (x, y, v) => { const t = y + (tide(x / 6 * 4, 0) - .5) * .8 + (fine(x * 2, y * 2) - .5) * .3; v[0] = sstep(.5, 1.5, t) * (.86 + .14 * fine(x * 2 + 5, y * 2)); v[1] = max(sstep(2, 2.9, t) * .8, sstep(.62, .8, t) * sstep(1.05, .85, t) * .45); }); }),
  design("rings", "Tie-dye rings", [12, 12], "spiral", rings,
    (c, W, H) => { const R = rng(92); c.translate(6, H / 2); c.beginPath(); blob(c, 0, 0, 5.35, R, .04, 18); c.fillStyle = ink(.9); c.fill(); c.clip(); burst(c, R, 4.5); },
    (c) => { c.beginPath(); c.rect(-.1, .4, 6.2, 2.7); c.fillStyle = ink(.9); c.fill(); c.clip(); for (let i = 0; i < 3; i++) at(c, 1 + 2 * i, 1.7, 0, () => burst(c, rng(710 + i), .76)); }),
  design("camo", "Camouflage", [12, 12], "motif", (c, W, H) => camo(c, W, H),
    (c, W, H) => patch(c, 12, 12, (c, W, H) => camo(c, W, H), () => blob(c, 6, H / 2, 4.9, rng(135), .12, 10)),
    (c) => { c.beginPath(); c.rect(-.1, .8, 6.2, 2.3); c.clip(); camo(c, 6, 3, 4, 2, .5); }),
  design("blooms", "Big flowers", [14, 14], "motif", blooms,
    (c, W, H) => at(c, 6, H / 2, 0, () => { leaves(c, rng(151), 3.3, 3); bloom(c, rng(161), 3.7); }),
    (c) => { rule(c, 2.8, .1, ink(.9)); c.strokeStyle = ink(.55); c.lineWidth = .05; c.beginPath(); for (let x = -.2; x <= 6.21; x += .1) c.lineTo(x, 1.55 + .25 * sin(TAU * x / 3)); c.stroke();
      for (let i = 0; i < 2; i++) wrap(c, 6, FAR, 3 * i, 1.55, 1.2, () => { at(c, 0, 0, PI / 2 + .25, () => leaf(c, .95)); at(c, 0, 0, -PI / 2 + .25, () => leaf(c, .95)); }); for (let i = 0; i < 2; i++) at(c, 1.5 + 3 * i, 1.5, 0, () => bloom(c, rng(165 + i), .98)); }),
  design("meadow", "Wild flowers", [7, 7], "motif", meadow,
    (c, W, H) => { const R = rng(172); [-.8, -.52, -.26, 0, .27, .5, .78].forEach((t, i) => { const k = 7 + R() * 2.5; at(c, 6, H / 2 + 4.7, t + (R() - .5) * .1, () => at(c, 0, -.45 * k, 0, () => weed(c, i % 3, .9), k)); }); c.beginPath(); c.ellipse(6, H / 2 + 4.3, .55, .17, 0, 0, TAU); c.fillStyle = DEEP; c.fill(); },
    (c) => { const R = rng(173); rule(c, 2.82, .09, ink(.85)); for (let i = 0; i < 13; i++) { const x = (i + .5) * 6 / 13 + (R() - .5) * .15, k = 1.3 + R() * 1.1, t = (R() - .5) * .3, a = .78 + R() * .18; wrap(c, 6, FAR, x, 2.8, k, () => at(c, 0, 0, t, () => at(c, 0, -.45 * k, 0, () => weed(c, i % 3, a), k))); } }),
  design("waves", "Sea waves", [6, 5], "motif", sea,
    (c, W, H) => { c.save(); c.beginPath(); round12(c, H, 5.2); c.clip(); at(c, 1.4, H / 2 + 2.4, 0, () => { swell(c, -3, 4, .9); at(c, 0, 1.25, 0, () => swell(c, -4.5, 4, .56)); }, 3.05); c.restore(); c.beginPath(); round12(c, H, 5.2); c.strokeStyle = ink(.9); c.lineWidth = .18; c.stroke(); },
    (c) => { at(c, 0, 2.05, 0, () => swell(c, -3, 6, .9), 2 / 3); rule(c, 2.5, .04, CLOTH, .03); rule(c, 2.76, .04, CLOTH, .03); }),
  design("leopard", "Leopard spots", [8, 8], "motif", (c, W, H) => pelt(c, W, H),
    (c, W, H) => at(c, 0, 0, 0, () => pelt(c, 8, 8, (x, y) => { const d = hypot(x - 4, y - H / 3) / 3.3; return d < 1 ? 1 - .3 * d * d : 0; }), 1.5),
    (c) => pelt(c, 6, 3, (x, y) => y > .5 ? .5 + .5 * y / 3 : 0, FAR)),
  design("terrazzo", "Terrazzo", [8, 8], "motif", (c, W, H) => terrazzo(c, W, H),
    (c, W, H) => at(c, 0, 0, 0, () => terrazzo(c, 8, 8, (x, y) => hypot(x - 4, y - H / 3) < 3.2 ? 1 : 0), 1.5),
    (c) => terrazzo(c, 6, 3, (x, y) => y / 3 * 1.4 - .2, .8, FAR)),
  design("clouds", "Clouds", [12, 9], "motif", sky,
    (c, W, H) => { c.beginPath(); round12(c, H, 5.2); c.clip(); c.fillStyle = ink(.92); c.fillRect(0, 0, 12, H); at(c, 5.6, H / 2 + 2.4, 0, () => cloud(c, 8.2)); at(c, 8.2, H / 2 - 2.1, 0, () => cloud(c, 3.2, 1)); },
    (c) => { c.fillStyle = ink(.92); c.fillRect(-.1, .8, 6.2, 2.3); wrap(c, 6, FAR, 1.6, 2.45, 2.4, () => cloud(c, 2.5)); wrap(c, 6, FAR, 4.7, 1.85, 2, () => cloud(c, 1.8, 2)); }),
  design("bolts", "Lightning", [8, 9], "motif", storm,
    (c, W, H) => { at(c, 6, H / 2, .12, () => bolt(c, rng(175), 10.4, .95, .7)); c.strokeStyle = ink(.5); c.lineWidth = .14; c.beginPath(); for (const [x, y, u, v] of [[8.6, -3.6, 9.4, -4.1], [9, -2.7, 9.9, -2.8], [8.9, -1.8, 9.6, -1.4], [3.3, 3.6, 2.5, 4.1], [3, 2.7, 2.1, 2.8], [3.1, 1.8, 2.4, 1.4]]) { c.moveTo(x, H / 2 + y); c.lineTo(u, H / 2 + v); } c.stroke(); },
    (c) => { rule(c, 2.8, .12, ink(.9), 0); c.lineJoin = "miter"; c.lineWidth = .26; for (const [d, fill] of [[.065, DEEP], [0, ink(.93)]]) { c.beginPath(); for (let i = -1; i < 5; i++) { c.lineTo(1.5 * i + d, .95 + d); c.lineTo(1.5 * i + .95 + d, 2.2 + d); } c.strokeStyle = fill; c.stroke(); } }),
  design("paisley", "Mango paisley", [8, 10], "motif", paisley,
    (c, W, H) => at(c, 5.57, H / 2 + 2.4, -.1, () => mango(c, rng(215), .87), 2.15),
    (c) => { rule(c, 2.78, .12, ink(.9)); rule(c, 2.56, .03, DEEP); rule(c, .32, .03, DEEP); for (let i = 0; i < 3; i++) { at(c, .9 + 2 * i, 1.95, 0, () => mango(c, rng(216 + i), .8 + i * .05), .36); wrap(c, 6, FAR, 2 * i, 1.3, .3, () => { for (let k = 0; k < 3; k++) dot(c, sin(k * TAU / 3) * .11, -cos(k * TAU / 3) * .11, .055, ink(.8)); }); } }),
  design("checker", "Checkerboard", [6, 6], "motif", checker,
    (c, W, H) => at(c, 6, H / 2, 0, () => { for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) if ((i + j) % 2 === 0) at(c, i, j, 0, () => square(c, rng(450 + i * 9 + j))); }, 1.7),
    (c) => { for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) wrap(c, 6, FAR, .5 * i, 2 + .5 * j, .4, () => at(c, 0, 0, 0, () => square(c, rng(470 + i * 2 + j)), .5)); rule(c, 1.48, .05, ink(.9), 0); rule(c, 2.92, .06, ink(.9), 0); }),
  design("number", "Jersey number", null, "motif", null, jersey,
    (c) => { c.fillStyle = ink(.95); c.fillRect(-.1, 2.1, 6.2, .75); c.fillRect(-.1, 1.3, 6.2, .12); c.fillStyle = DEEP; c.fillRect(-.1, 1.66, 6.2, .2); }),
  design("stamp", "Round stamp", null, "motif", null, stamp,
    (c) => { const R = rng(242); c.strokeStyle = ink(.92); c.lineWidth = .11; c.beginPath(); for (let i = 0; i < 5; i++) for (let x = -.2; x <= 6.21; x += .05) x < -.19 ? c.moveTo(x, .75 + .4 * i + .11 * sin(TAU * x / 1.5)) : c.lineTo(x, .75 + .4 * i + .11 * sin(TAU * x / 1.5)); c.stroke(); for (let i = 0; i < 130; i++) { c.beginPath(); blob(c, .15 + R() * 5.7, .5 + R() * 2.2, .015 + R() * R() * .07, R, .4, 5); c.fillStyle = CLOTH; c.fill(); } }),
  design("crest", "Team crest", null, "motif", null, crest,
    (c) => { rule(c, 2.82, .1, ink(.9)); rule(c, .45, .03, DEEP); rule(c, 1.55, .035, DEEP, .03); for (let i = 0; i < 12; i++) { const x = .25 + .5 * i, y = 1.55 + .03 * sin(TAU * x / 3 + 1.55 * 9); wrap(c, 6, FAR, x, y, .6, () => { at(c, 0, 0, PI / 2 - .6, () => press(c, .86, () => petal(c, .5, .13, .35))); at(c, 0, 0, PI / 2 + .6, () => press(c, .55, () => petal(c, .46, .12, .35))); }); } }),
];
