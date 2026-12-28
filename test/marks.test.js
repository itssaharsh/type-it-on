import test from "node:test";
import assert from "node:assert/strict";
import { marksOf } from "../src/marks.js";

test("every mark is one piece, what is as small as noise or beside the clothes is none", () => {
  const w = 60, h = 40, clean = new Uint8ClampedArray(w * h * 4).fill(230), seen = clean.slice(), parts = clean.map((_, i) => (i % (w * 4) < 58 * 4 ? 1 : 0)), paint = (x0, y0, a, b, v) => { for (let y = y0; y < y0 + b; y++) for (let x = x0; x < x0 + a; x++) seen.set(v, (y * w + x) * 4); };
  paint(5, 6, 10, 8, [200, 20, 20, 255]); paint(30, 20, 12, 9, [20, 20, 200, 255]); paint(50, 5, 2, 2, [0, 0, 0, 255]); paint(20, 30, 8, 8, [226, 226, 226, 255]); paint(58, 20, 2, 18, [0, 0, 0, 255]);
  const { boxes, ids, alpha } = marksOf(seen, clean, parts, w, h);
  assert.deepEqual(boxes, [[3, 4, 14, 12], [28, 18, 16, 13]]);
  assert.equal(ids[10 * w + 10], 1); assert.equal(ids[24 * w + 35], 2); assert.equal(ids[5 * w + 50], 0); assert.equal(alpha[10 * w + 10], 255); assert.equal(alpha[33 * w + 23], 0);
});
