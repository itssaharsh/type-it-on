// The words as they live on the shirts: letters fly in, move over when others come, and are thrown off.
import * as THREE from "three";
import { set, paint, fontOf, letters as split, tidy, PRINT } from "./type.js";

export const inkCanvas = (px) => { const c = document.createElement("canvas"); c.width = px; c.height = px * PRINT.h / PRINT.w; return c; };
export const inkTexture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8; return t; };
const ruler = document.createElement("canvas").getContext("2d");
export const measure = (s, f) => { ruler.font = fontOf(f, 200); return ruler.measureText(s).width / 200; };
/** Bare cloth round the words (blue), so that they stay readable on a printed cloth. */
function halo(g, face, placed) { const u = g.canvas.width / PRINT.w; g.save(); g.globalCompositeOperation = "destination-over"; g.strokeStyle = g.fillStyle = "#00f"; g.lineJoin = "round"; for (const l of placed) { if (l.a <= 0) continue; g.font = fontOf(l.face ?? face, l.size * u); g.lineWidth = Math.min(.9, .2 + l.size * .16) * u; g.strokeText(l.c, l.x * u, l.y * u); g.fillText(l.c, l.x * u, l.y * u); } g.restore(); }
/** A canvas with only the finished words: for the print file, and for pictures that do not move. */
export function sheet(design, px) { const c = inkCanvas(px), laid = set(design, measure); if (laid.letters.length) paint(c.getContext("2d"), laid.face, design.ink, laid.letters.map((l) => ({ ...l, a: 1 }))); return c; }

let ids = 0;
export class Words {
  /** fly(letter, delay, land) sends a letter to every chest and calls land when it is there; peel(letter) throws one off; landed(letter) makes the people give. */
  constructor(design, { fly, peel, landed, calm }) { this.design = { ...design, text: "" }; Object.assign(this, { fly, peel, landed, calm }); this.canvas = inkCanvas(800); this.context = this.canvas.getContext("2d"); this.texture = inkTexture(this.canvas); this.live = []; this.chain = []; this.dirty = true; }
  /** Every change of the words goes through here; letters that stay keep their life. */
  change(next) {
    const now = split(tidy(next.text ?? this.design.text).toUpperCase()), was = this.chain, design = { ...this.design, ...next }, laid = set(design, measure); let a = 0, b = 0;
    while (a < now.length && a < was.length && now[a] === was[a].c) a++; while (b < now.length - a && b < was.length - a && now[now.length - 1 - b] === was[was.length - 1 - b].c) b++;
    const chain = now.map((c, i) => i < a ? was[i] : i >= now.length - b ? was[was.length - now.length + i] : { c, id: ++ids }), kept = new Set(chain); this.chain = chain;
    let gone = 0, come = 0; for (const l of this.live) if (!kept.has(l.link)) { l.dead = true; if (l.a > 0) { if (!this.calm()) this.peel(l, gone++ * .012); l.a = 0; } } this.live = this.live.filter((l) => !l.dead);
    const have = new Map(this.live.map((l) => [l.link, l])), fresh = laid.letters.filter((l) => !have.has(chain[l.i])).length, gap = Math.min(.045, .8 / Math.max(1, fresh));
    for (const l of laid.letters) { const old = have.get(chain[l.i]); if (old) { old.to = l; continue; }
      const n = { link: chain[l.i], c: l.c, x: l.x, y: l.y, w: l.w, size: l.size, a: 0, pop: 0, face: laid.face, ink: design.ink, to: l, i: l.i }; this.live.push(n);
      if (this.calm()) n.a = 1; else this.fly(n, come++ * gap, () => { if (n.dead) return this.peel(n, 0); n.a = 1; this.dirty = true; this.landed(n); }); }
    // A new face or colour goes through the word like a wave.
    this.live.sort((p, q) => p.i - q.i).forEach((l, i) => { if (l.face !== laid.face || l.ink !== design.ink) l.turn = this.calm() ? 0 : .02 + i * .022 + (next.wait ?? 0); });
    delete design.wait; this.design = design; this.dirty = true;
  }
  get text() { return this.design.text; }
  get laid() { return set(this.design, () => 1).face; }
  step(dt) {
    let moving = false; const f = set(this.design, () => 1).face;
    for (const l of this.live) {
      for (const k of ["x", "y", "size"]) { const v = k + "V"; l[v] = (l[v] ?? 0) + ((l.to[k] - l[k]) * 300 - (l[v] ?? 0) * 28) * dt; l[k] += l[v] * dt; if (this.calm() || Math.abs(l[v]) + Math.abs(l.to[k] - l[k]) < .004) { l[k] = l.to[k]; l[v] = 0; } else moving = true; }
      if (l.pop) { l.pop = Math.max(0, l.pop - dt * 6); moving = true; }
      if (l.turn !== undefined) { l.turn -= dt; moving = true; if (l.turn <= 0) { l.face = f; l.ink = this.design.ink; l.pop = Math.max(l.pop, .7); l.turn = undefined; } }
    }
    if (!moving && !this.dirty) return false; this.dirty = moving;
    const now = this.live.map((l) => { const k = 1 + .22 * l.pop * l.pop; return { ...l, size: l.size * k, y: l.y + l.size * (k - 1) * .35 }; }); paint(this.context, f, this.design.ink, now); if (this.bare) halo(this.context, f, now); this.texture.needsUpdate = true; return true;
  }
}
