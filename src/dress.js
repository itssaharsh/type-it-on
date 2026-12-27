// A garment as it hangs: the cloth, two pegs, the swing. On somebody, or on a rope.
import * as THREE from "three";
import { kinds, Piece } from "./clothes.js";
import { peg } from "./shop.js";
import { plan } from "./look.js";
import { clothOf, borderOf, spotOf, repeats } from "./dye.js";

const JACKET = { denim: "#2f4a73", bomber: "#2c2f36", nehru: "#4a2f2a" }, CREAM = { value: new THREE.Color("#fff3dc") }, BUTTON = "#e9dfca";
export const isJacket = (name) => name in JACKET;
const turnTo = (o, k, to, dt, stiff, damp) => { const v = k + "V"; o[v] = (o[v] ?? 0) + ((to - o[k]) * stiff - (o[v] ?? 0) * damp) * dt; o[k] += o[v] * dt; };

/** The surface of the cloth: where a point of a flat part (inches) is on the hanging piece. */
const surfaces = new Map();
function surface(name, part, [x0, y0, w, h]) {
  const key = [name, part, x0, y0, w, h].join(" "); if (surfaces.has(key)) return surfaces.get(key);
  const g = kinds[name].geometry, P = g.attributes.position, F = g.attributes.flatAt, N = g.attributes.part, which = { front: 0, back: 1, left: 2, right: 3 }[part], near = [], cols = 13, rows = 16, grid = [];
  for (let i = 0; i < P.count; i++) if (N.getX(i) === which && F.getX(i) > x0 - 2 && F.getX(i) < x0 + w + 2 && F.getY(i) > y0 - 2 && F.getY(i) < y0 + h + 2) near.push(i);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = x0 + w * c / (cols - 1), y = y0 + h * r / (rows - 1); let s = 0, px = 0, py = 0, pz = 0; for (const i of near) { const d = (F.getX(i) - x) ** 2 + (F.getY(i) - y) ** 2; if (d > 1.6) continue; const k = 1 / (d + .02) ** 2; s += k; px += P.getX(i) * k; py += P.getY(i) * k; pz += P.getZ(i) * k; } grid.push(s ? [px / s, py / s, pz / s] : [x, -y, 4]); }
  const at = (u, v) => { const a = Math.min(cols - 1.001, Math.max(0, u * (cols - 1))), b = Math.min(rows - 1.001, Math.max(0, v * (rows - 1))), i = a | 0, j = b | 0, p = a - i, q = b - j, G = (m, n) => grid[n * cols + m]; return [0, 1, 2].map((k) => (G(i, j)[k] * (1 - p) + G(i + 1, j)[k] * p) * (1 - q) + (G(i, j + 1)[k] * (1 - p) + G(i + 1, j + 1)[k] * p) * q); };
  surfaces.set(key, at); return at;
}
/** The largest box of a given shape at the top of a place on the piece: [x, y, w, h]. The places are measured: scripts/room.mjs finds where no fold, jacket or string hides a letter. */
const fit = ([, x, y, w, h], tall) => { const wide = Math.min(w, h / tall); return [x + (w - wide) / 2, y, wide, wide * tall]; };

const v = new THREE.Vector3();
export class Garment {
  /** ink, cloth: uniforms { value: Color } that all garments share. */
  constructor(name, { ink, cloth, phase = 0 }) {
    this.name = name; this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.swing = new THREE.Vector2(); this.soak = { value: 1 }; this.phase = phase; this.a = this.b = 0; this.yaw = this.to = 0; this.hold = 1; this.drying = 1;
    const make = (n, o) => { const p = new Piece(n, { ink, knob: BUTTON, soak: this.soak, swing: { value: this.swing }, ...o }); this.body.add(p); return p; }, over = kinds[name].head.over;
    this.main = make(over ?? name, { cloth, under: Boolean(over) }); this.jacket = over ? make(name, { cloth: JACKET[name] ?? JACKET.denim, ink: CREAM }) : null; this.top = this.jacket ?? this.main; this.head = this.top.head;
    const at = this.head.pegs ?? [[-6.1, -.9, 1.1], [6.1, -.9, 1.1]]; this.pegs = at.map(([x, y, z]) => { const p = peg(); p.position.set(x, y - .3, z + .9); p.rotation.set(-.25, Math.sign(x) * .25, Math.sign(x) * -.2); this.body.add(p); return p; });
    const chest = (over && this.head.area.under) || this.main.head.area.chest; this.words = [chest[0], ...fit(chest, 1.25)]; this.square = fit(chest, 1); this.depth = Math.max(...[this.main, this.jacket].filter(Boolean).map((p) => -p.geometry.boundingBox.min.z));
  }
  /** look: the state; words: the living words; who: { name, number } for the back. */
  print(look, words, who, { dry = true } = {}) {
    const { pattern: id } = look, p = plan(look, { repeats: repeats(id) }), { main, jacket } = this, area = (jacket ?? main).head.area, said = { text: look.text, face: words.laid }, own = (place) => (id === "number" ? { text: [who?.name, who?.number].filter(Boolean).join(" ") || look.text, face: words.laid } : said);
    const on = (what, place, rect) => (what === "words" ? { map: words.texture, rect } : what === "spot" ? { map: spotOf(id, own(place)), rect } : null), square = (a) => a && fit(a, 1), tall = (a) => a && fit(a, 1.25), back = p.back && (p.back === "spot" ? square : tall)(area.back);
    // Sleeves belong to the piece that has them: a jacket's own, or the kurta's under a waistcoat.
    const arms = jacket && area.sleeve ? jacket : main, cloth = (piece) => ({ repeat: p.repeat && (p.only ? piece === arms : piece === main) ? clothOf(id) : null, only: p.only, sleeve: piece === arms ? on(p.sleeve, "sleeve", square(piece.head.area.sleeve)) : null });
    // What was there before and stays does not soak in again.
    const wet = Object.fromEntries(["repeat", "border", "chest", "back", "sleeve"].map((k) => [k, !this.shown || this.id !== id || this.shown[k] !== p[k] || k === "repeat" && this.shown.only !== p.only])); if (!this.shown || this.shown.chest === "words" && p.chest === "words") wet.chest = !this.shown; if (this.shown?.back === "words" && p.back === "words") wet.back = false; this.id = id;
    main.print({ keep: !dry, wet, ...cloth(main), border: p.border ? borderOf(id, main.head.area.border?.hem ?? 3) : null, chest: on(p.chest, "chest", p.chest === "spot" ? this.square : this.words.slice(1)), back: jacket ? null : on(p.back, "back", back) });
    jacket?.print({ keep: !dry, wet, ...cloth(jacket), back: on(p.back, "back", back) });
    this.shown = p; if (!dry) { this.drying = 0; this.soak.value = 0; }
  }
  /** A point of the words (inches of their 12 x 15) in the world, like Figure.where. */
  where(x, y, z = .5) {
    const [part, rx, ry, rw, rh] = this.words, at = surface(this.main.head.name, part, [rx, ry, rw, rh]), P = (a, b) => { const [px, py, pz] = at(a / 12, b / 15); return this.main.localToWorld(new THREE.Vector3(px, py, pz + z)); }; this.group.updateWorldMatrix(true, true);
    const m = P(x, y), up = P(x, Math.max(0, y - 1)), down = P(x, Math.min(15, y + 1)), l = P(Math.max(0, x - .6), y), r = P(Math.min(12, x + .6), y), inch = Math.hypot(down.x - up.x, down.y - up.y) / (Math.min(15, y + 1) - Math.max(0, y - 1)), wide = Math.hypot(r.x - l.x, r.y - l.y) / (Math.min(12, x + .6) - Math.max(0, x - .6)) / inch;
    return { x: m.x, y: m.y, z: m.z, inch, wide, rz: Math.atan2(down.x - up.x, up.y - down.y) };
  }
  /** Something hit it: side -1 to 1. */
  knock(side, force = 1) { this.aV = (this.aV ?? 0) + side * 1.6 * force; this.bV = (this.bV ?? 0) - .9 * force; }
  /** push: how hard the thing it hangs on moves to the side. True while it moves. */
  step(dt, t, push = 0) {
    const breeze = t ? Math.sin(t * 1.05 + this.phase) * .12 + Math.sin(t * 1.73 + this.phase * 2) * .06 : 0;
    this.aV = (this.aV ?? 0) + push * dt; turnTo(this, "a", breeze, dt, 46, 3.4); turnTo(this, "b", 0, dt, 60, 5); this.a = Math.max(-.62, Math.min(.62, this.a)); this.b = Math.max(-.5, Math.min(.5, this.b)); this.swing.set(this.a, this.b);
    const was = this.yaw; turnTo(this, "yaw", this.to, dt, 74, 11.5); this.aV += (this.yaw - was) * -1.1; const near = Math.abs(this.to - this.yaw) < .2; turnTo(this, "hold", near ? 1 : 0, dt, 700, 32); this.body.rotation.y = this.yaw < Math.PI / 2 ? this.yaw * .8 : Math.PI - (Math.PI - this.yaw) * .8;   // never edge on: nobody is left without it
    for (const p of this.pegs) p.scale.setScalar(1.3 * Math.max(.001, this.hold));
    if (this.drying < 1) { this.drying = Math.min(1, this.drying + dt / .75); this.soak.value = this.drying; }
    return Boolean(t) || Math.abs(this.aV) + Math.abs(this.bV) + Math.abs(this.yawV) + Math.abs(this.to - this.yaw) > .01 || this.drying < 1;
  }
  turn(round) { this.to = round ? Math.PI : 0; }
  dispose() { this.group.removeFromParent(); for (const p of [this.main, this.jacket]) p?.material.dispose(); }
}

/** A garment pegged to the clothes somebody wears; it goes with them as they rock and sway. */
export class Pegged extends Garment {
  constructor(name, shared, figure, from) {
    super(name, shared); this.figure = figure; const inch = figure.torso / 20.5, { print, middle, shoulder } = figure; this.home = new THREE.Vector3(middle - print.w / 2, print.h / 2 - shoulder + 1.55 * inch, inch * (this.depth * .72 + .6)); this.inch = inch;
    figure.group.add(this.group); this.off = new THREE.Vector3(); this.big = 1; this.go = { x: 0, y: 0, z: 0, s: 1 };
    if (from) { figure.group.updateWorldMatrix(true, false); const at = figure.group.worldToLocal(v.set(from.x, from.y, from.z)); this.go = { x: at.x - this.home.x, y: at.y - this.home.y, z: at.z - this.home.z, s: from.inch / figure.group.scale.x / inch }; this.landing = true; } this.pose();
  }
  pose() { const { go, home, inch } = this; this.group.position.set(home.x + go.x, home.y + go.y, home.z + go.z); this.group.scale.set(inch * go.s, inch * go.s, inch * go.s * .72); }
  step(dt, t) {
    const f = this.figure, { go } = this; let busy = false;
    if (this.landing) { for (const k of ["x", "y", "z"]) turnTo(go, k, 0, dt, 105, 17); turnTo(go, "s", 1, dt, 105, 17); this.aV = (this.aV ?? 0) - go.xV / this.inch * dt * .5; busy = true; if (Math.hypot(go.x, go.y) < this.inch * .4 && Math.hypot(go.xV, go.yV) < this.inch * 6) { this.landing = false; Object.assign(go, { x: 0, y: 0, z: 0, s: 1, xV: 0, yV: 0, zV: 0, sV: 0 }); f.thump(0, 1.5); } this.pose(); }
    return super.step(dt, t, -(f.rzV ?? 0) * 7 - (f.xV ?? 0) * .4) || busy;
  }
  /** Where its two pegs are in the world when it hangs still. */
  ends() { const { home, inch } = this, g = this.figure.group; g.updateWorldMatrix(true, false); return [0, 1].map((i) => { const [x, y, z] = this.head.pegs[i]; return g.localToWorld(new THREE.Vector3(home.x + x * inch, home.y + (y + .1) * inch, home.z + (z + .75) * inch * .72)); }).sort((a, b) => a.x - b.x); }
  /** The pegs let go and it falls into the heap. Call fall(dt) until it says false. */
  release(scene) { scene.attach(this.group); for (const p of this.pegs) p.visible = false; this.vy = 1.2; this.vx = (this.phase % 2 - .5) * 1.4; }
  fall(dt, floor) { this.vy -= 34 * dt; this.group.position.y += this.vy * dt; this.group.position.x += this.vx * dt; this.group.rotation.z -= this.vx * dt * .9; super.step(dt, 0, this.vx * 4); return this.group.position.y > floor; }
}

/** A piece that Clothsy has put on them: their picture itself wears the design (worn.js). It answers to the same calls as one that hangs. */
export class OnThem {
  constructor(name, worn, figure) {
    const { head } = kinds[name], main = head.over ? kinds[head.over].head : head, chest = (head.over && head.area.under) || main.area.chest; Object.assign(this, { name, worn, figure, on: true, soak: worn.u.soak, drying: 1, yaw: 0, to: 0 });
    this.words = [chest[0], ...fit(chest, 1.25)]; this.square = fit(chest, 1); worn.words = this.words.slice(1); this.main = { head: main, print: (o) => worn.print(o) }; this.jacket = head.over ? { head, print() {} } : null;
  }
  print(...how) { Garment.prototype.print.apply(this, how); this.stale = true; }
  where(x, y) { return this.figure.where(x, y); }
  knock() {} turn() {}
  step(dt) { if (this.drying < 1) { this.soak.value = this.drying = Math.min(1, this.drying + dt / .75); this.stale = true; } return this.drying < 1; }
  /** The picture is made again only when the words, a colour or the design on it move. */
  draw(moved) { if (moved || this.stale) this.worn.draw(); this.stale = false; }
  /** The line runs behind them. */
  ends() { const { x, y, torso, s, z } = this.figure, at = new THREE.Vector3(x, y + torso * s * .02, z - .25); return [at, at]; }
  dispose() { this.worn.dispose(); this.figure.dispose(); }
}

const ropeMap = () => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"); x.fillStyle = "#e9dcc0"; x.fillRect(0, 0, 32, 32); x.strokeStyle = "#a08a62"; x.lineWidth = 5; for (const o of [-32, 0, 32]) { x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 32, 0); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** The line everybody stands behind: from peg to peg, slack in between. Behind a garment it is not drawn: nothing runs over a neck. */
export class Line {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.spans = []; }
  /** ends: [[from, to], ...] in the world, r its thickness. */
  step(ends, r, t) {
    const N = 22, M = 7; while (this.spans.length > ends.length) { const m = this.spans.pop(); m.geometry.dispose(); m.material.dispose(); m.removeFromParent(); }
    ends.forEach(([a, b], k) => {
      let m = this.spans[k]; if (!m) { const g = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(1, 0, 0)), N, .01, M); m = this.spans[k] = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: (this.map ??= ropeMap()).clone(), roughness: .9 })); m.castShadow = true; m.frustumCulled = false; this.group.add(m); }
      const { position: P, normal: turned } = m.geometry.attributes, long = Math.hypot(b.x - a.x, b.y - a.y), sag = Math.min(.34, long * .1) * (1 + .06 * Math.sin(t * 1.3 + k * 1.9)), blow = Math.sin(t * .9 + k * 2.3) * .05; m.material.map.repeat.set(Math.max(1, Math.round(long / (r * 6))), 2);
      for (let i = 0, n = 0; i <= N; i++) { const u = i / N, q = 4 * u * (1 - u), x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u - sag * q, z = a.z + (b.z - a.z) * u + blow * q; for (let j = 0; j <= M; j++, n++) { const w = j / M * 2 * Math.PI; P.setXYZ(n, x, y + Math.cos(w) * r, z - Math.sin(w) * r); turned.setXYZ(n, 0, Math.cos(w), -Math.sin(w)); } } P.needsUpdate = turned.needsUpdate = true;
    });
  }
}
/** A rope across the window with garments on it. */
export class Rope {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.items = []; this.in = 0; this.to = 0; this.group.visible = false; }
  /** rows: [{ left, right, y, sag }] of the ropes in the world at depth z. */
  span(rows, z, r) { for (const m of this.ropes ?? []) { m.geometry.dispose(); m.removeFromParent(); } this.map ??= ropeMap(); this.rows = rows; this.ropes = rows.map(({ left, right, y, sag }) => { const c = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const k = i / 23 * 2 - 1; return new THREE.Vector3(left + (right - left) * i / 23, y - sag * (1 - k * k), z); })), map = this.map.clone(); map.repeat.set((right - left) / (r * 6), 2); map.needsUpdate = true; const m = new THREE.Mesh(new THREE.TubeGeometry(c, 160, r, 8), new THREE.MeshStandardMaterial({ map, roughness: .9 })); m.castShadow = true; this.group.add(m); return m; }); }
  /** garment at x of a row, one inch so big. */
  hang(garment, x, row, inch, i) { const { left, right, y, sag } = this.rows[row], k = (x - left) / (right - left) * 2 - 1; garment.home = { x, y: y - sag * (1 - k * k) - .1 * inch, z: this.ropes[row].geometry.boundingSphere ? 0 : 0 }; garment.i = i; garment.group.scale.set(inch, inch, inch * .8); garment.size = inch; if (garment.group.parent !== this.group) this.group.add(garment.group); if (!this.items.includes(garment)) this.items.push(garment); }
  show(on) { this.to = on ? 1 : 0; if (on) this.group.visible = true; }
  clear() { for (const g of this.items) g.dispose(); this.items = []; }
  step(dt, t, { width, z }) {
    if (!this.group.visible) return false; const was = this.in; turnTo(this, "in", this.to, dt, 88, 14.5); if (!this.to && this.in < .004) { this.in = 0; this.inV = 0; this.group.visible = false; }
    const off = (1 - this.in) * width * 1.15, v = -(this.in - was) / Math.max(dt, 1e-3) * width; for (const m of this.ropes) m.position.x = off; for (const g of this.items) { const p = g.home; g.group.position.set(p.x + off, p.y + (g.up ?? 0), z); g.step(dt, t, (v - (g.vWas ?? 0)) * -.55 / Math.max(dt, 1e-3) * dt); g.vWas = v; } return true;
  }
}
