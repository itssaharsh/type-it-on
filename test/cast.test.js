import test from "node:test";
import assert from "node:assert/strict";
import { lineUp, stands } from "../src/cast.js";
const sample = (id) => ({ id, sample: true, images: {} }), mine = (id) => ({ id, images: {} });

test("your own people stand in the middle, names without a photo do not stand", () => {
  assert.deepEqual(lineUp([sample("a"), sample("b"), sample("c"), sample("d"), mine("me"), { id: "name only" }]).map((p) => p.id), ["a", "b", "me", "c", "d"]);
  assert.equal(lineUp(Array.from({ length: 9 }, (_, i) => mine("m" + i))).length, 7); assert.deepEqual(lineUp([]), []);
});
test("everybody fits between the tools and the shelf, side by side", () => {
  for (const [W, top, foot] of [[1440, 240, 750], [1366, 215, 510], [1920, 260, 900], [390, 300, 640], [360, 290, 520]]) for (let n = 1; n < 8; n++) {
    const all = stands(n, W, top, foot); assert.equal(all.length, n); for (const s of all) { assert.ok(s.y - s.torso * .84 >= top - 1, [W, n, "head"].join()); assert.ok(s.y + s.torso * 1.45 <= foot + 1, [W, n, "hem"].join()); assert.ok(s.x > 0 && s.x < W); }
    for (let i = 1; i < n; i++) if (all[i].back === all[i - 1].back) assert.ok(all[i].x - all[i - 1].x >= all[i].torso * 1.02, [W, n, "apart"].join());
  }
});
