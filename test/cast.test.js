import test from "node:test"; import assert from "node:assert/strict"; import { lineUp, places } from "../src/cast.js";
const p = (id, photo) => ({ id, name: id, ...(photo ? { map: {} } : {}) });
test("one person stands in the middle, with two empty shirts", () => { const l = lineUp([p("a", 1)]); assert.equal(l.length, 3); assert.equal(l[1].id, "a"); assert.deepEqual(l.filter((x) => x.ask).length, 2); });
test("people with a photo stand inside, names without one outside, and one place stays open up to four", () => {
  const l = lineUp([p("n"), p("a", 1), p("b", 1)]); assert.equal(l.length, 4); assert.ok(l[1].photo && l[2].photo); assert.equal(lineUp([1, 2, 3, 4, 5].map((i) => p("x" + i, 1))).filter((x) => x.ask).length, 0); assert.equal(lineUp(Array.from({ length: 40 }, (_, i) => p("x" + i))).length, 7); });
test("nobody stands on top of anybody and all are in the window", () => { for (const [W, H] of [[1440, 900], [390, 844], [2560, 1300]]) for (const n of [3, 4, 5, 7]) { const l = places(n, W, H); for (let i = 1; i < n; i++) assert.ok(l[i].x - l[i - 1].x > (W < 760 ? 45 : 130)); for (const q of l) assert.ok(q.x > -5 && q.x < W + 5 && q.y > H * .2); } });
