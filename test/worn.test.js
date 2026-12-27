import test from "node:test";
import assert from "node:assert/strict";
import { covers, through } from "../src/worn.js";

test("the cloth reaches two pixels past its outline, in its own colour, and one over a jacket", () => {
  const w = 24, h = 12, code = new Uint8Array(w * h), rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; code[i] = x < 8 ? 0 : x < 16 ? 1 : 6; rgba.set(x > 8 && x < 15 ? [200, 200, 200, 255] : [0, 0, 0, 255], i * 4); }
  const { parts, seen } = covers(code, rgba, w, h), at = (a, x, c) => a[(6 * w + x) * 4 + c];
  assert.equal(at(parts, 11, 0), 255); assert.equal(at(parts, 11, 1), 0);
  assert.ok(at(seen, 6, 3) > 100 && at(seen, 4, 3) === 0); assert.ok(at(seen, 16, 3) > 100 && at(seen, 18, 3) === 0);
  for (const x of [6, 7, 8, 15, 16]) assert.equal(at(seen, x, 0), 200);
});

test("a point between those of the map", () => {
  const map = { cols: 3, rows: 2, box: [-2, 1, 4, 2], pts: [[0, 0], [10, 0], [30, 0], [0, 20], [10, 20], [30, 20]] };
  assert.deepEqual(through(map, -2, 1), [0, 0]); assert.deepEqual(through(map, 1, 2), [20, 10]); assert.deepEqual(through(map, 9, 9), [30, 20]);
});
