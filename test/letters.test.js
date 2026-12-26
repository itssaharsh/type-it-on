import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { Scene } from "three";
import { Letters, readHeap, flight, FLY, CAP } from "../src/letters.js";
const file = new URL("../src/heap.json", import.meta.url), baked = JSON.parse(fs.readFileSync(file)), make = () => { const l = new Letters({ scene: new Scene(), ink: "#d3190f" }); l.view({ w: 14.4, h: 9 }); return l; }, at = { x: 1, y: .5, z: -.3, rz: .1, size: .6 };

test("the baked heap is small, stands on its floor and leaves room for the people", () => {
  assert.ok(fs.statSync(file).size < 60 * 1024);
  for (const [name, reach] of [["wide", 13], ["phone", 2.5]]) for (const list of baked[name]) {
    const all = readHeap(list), x = all.map((l) => l.p.x); assert.ok(Math.min(...x) < -reach && Math.max(...x) > reach);
    for (const l of all) { assert.ok(Math.abs(l.q.length() - 1) < .01); assert.ok(l.p.y > -.1 && l.p.y < 5); assert.ok(l.p.z < -1.1 || l.p.z > .1, name + " " + l.c + " stands among the people"); assert.equal(l.dark.length, 64); }
  }
});
test("a letter lands exactly where it should, after 320 ms and its delay", () => {
  const to = { x: 2, y: 3, z: -.3, size: .6 }, end = flight({ x: 0, y: 0, z: 1.2, size: .9 }, to, 1); for (const k in to) assert.ok(Math.abs(end[k] - to[k]) < 1e-9, k); assert.equal(end.turn, 1);
  const l = make(); let sway = 0, done = 0; l.fly({ c: "A", to: () => ({ ...at, x: 1 + sway++ * .01 }), delay: 100, onLand: () => done++ }); let t = 0; while (!done && t < 2) { l.step(1 / 60); t += 1 / 60; }
  assert.ok(Math.abs(t - .1 - FLY) < 2 / 60, "landed after " + t); assert.equal(l.flying.length, 0); assert.equal(l.step(1 / 60), false);
});
test("a poked letter gives way a little and comes back", () => {
  const l = make(), top = l.front[0].p.clone(); l.poke(top.x, top.y - 4.5 + .3, .2, .07); l.step(1 / 60); const s = l.front[0].sway; assert.ok(s && Math.hypot(s.x, s.y) > 0); let far = 0, n = 0; while (l.step(1 / 60) && n++ < 300) far = Math.max(far, Math.hypot(s.x, s.y)); assert.ok(n < 300 && far < .25); assert.ok(l.front[0].p.equals(top));
});
test("a letter thrown off at another stop is gone soon and nothing keeps moving", () => {
  const l = make(); l.view({ w: 14.4, h: 9, floors: [-4.5, -13.5, -22.5] }); l.peel({ c: "A", at: { ...at, y: -9 } }); assert.ok(Math.abs(l.loose[0].low + 9) < 1e-9); let n = 0; while (l.step(1 / 60) && n < 300) n++; assert.ok(n < 300); assert.equal(l.loose.length, 0);
});
test("at most 70 letters lie loose, and then the page may rest", () => {
  const l = make(); for (let i = 0; i < 90; i++) { l.peel({ c: "A", at }); l.step(1 / 60); } assert.ok(l.loose.filter((x) => x.mode !== "sink").length <= CAP);
  let n = 0; while (l.step(1 / 60) && n < 600) n++; assert.ok(n < 600); assert.equal(l.loose.length, CAP); assert.ok(l.loose.every((x) => x.p.y > 0 && x.p.z > .1));
});
