import test from "node:test";
import assert from "node:assert/strict";
import { Cloth, STEP, G } from "../src/curtain.js";

/** The whole show on the solver alone, as wide as a laptop's window: thrown up to the rope, poked from behind, left to hang, then the pegs let go from the left and it lands. */
function show() {
  const gaps = 14, per = 8, half = 8.06, gap = 2 * half / gaps, c = new Cloth({ nx: gaps * per + 1, ny: 27, dx: 1.07 * gap / (per - 2 + .6 * 1.07), dy: .152, pegs: Array.from({ length: gaps + 1 }, (_, k) => k * per) });
  let y = -4.3, v = (G * STEP + Math.sqrt((G * STEP) ** 2 + 8 * G * 4.3)) / 2, most = 0, steps = 0, ms = 0; const pin = () => { for (let k = 0; k <= gaps; k++) c.at.set([-half + k * gap, 2 + y, 1.15], k * 3); };
  const run = (n, each = () => {}) => { for (let i = 0; i < n; i++) { each(); pin(); const t = performance.now(), moves = c.step(); ms += performance.now() - t; steps++; most = Math.max(most, c.stretch()); if (!moves) return i; } return -1; };
  pin(); c.lay(); for (let i = 0; i < c.n; i++) c.v[i * 3 + 1] = v;
  run(60, () => { if (y < 0) { v -= G * STEP; y += v * STEP; if (v <= 0) y = 0; } });
  c.back = .85; c.pokes.push({ x: -2, y: .5, h: 0, r: .9 }, { x: 3, y: -1, h: 0, r: 1 }); run(40, () => { for (const q of c.pokes) q.h = Math.min(1, q.h + .06); }); c.pokes = [];
  const rest = run(1200), hung = c.p.slice(); c.floor = -2.6; for (let k = 0; k <= gaps; k++) { c.holds[k] = false; c.hold(); run(2); } run(200);
  return { c, most, rest, hung, each: ms / steps };
}

test("the big cloth does not stretch, comes to rest, and is the same every time", (t) => {
  const a = show(), b = show(); t.diagnostic(a.c.n + " points, " + a.each.toFixed(2) + " ms a step, longest stretch " + (a.most * 100).toFixed(1) + " %, at rest after " + (a.rest * STEP).toFixed(2) + " s");
  assert.ok(a.most < .06, "a thread stretched by " + a.most); assert.ok(a.rest >= 0, "it never came to rest"); assert.deepEqual(a.c.p, b.c.p); assert.ok(a.c.p.every(Number.isFinite));
  // Hanging, it reaches from the rope nearly as far down as it is long, and its folds stand out from the rope's plane.
  let low = 1e9, near = -1e9, far = 1e9; for (let i = 0; i < a.c.n; i++) { low = Math.min(low, a.hung[i * 3 + 1]); near = Math.max(near, a.hung[i * 3 + 2]); far = Math.min(far, a.hung[i * 3 + 2]); }
  assert.ok(2 - low > 26 * .152 * .93 && 2 - low < 26 * .152 * 1.03, "it hangs " + (2 - low)); assert.ok(near - far > .2, "folds " + (near - far));
  // The heap has taken it: all of it lies about the floor.
  for (let i = 0; i < a.c.n; i++) assert.ok(a.c.p[i * 3 + 1] > -2.6 - .5 && a.c.p[i * 3 + 1] < -2.6 + .6, "it lies at " + a.c.p[i * 3 + 1]);
});
