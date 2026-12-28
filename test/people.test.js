import test from "node:test";
import assert from "node:assert/strict";
import { record } from "../src/people.js";
import { miss, cleanEdge } from "../src/vision.js";

test("only what can be stored is kept, and the first date stays", () => {
  const p = { id: "a", name: "Asha", size: "M", worn: { kurta: { maps: {} } }, images: { clean: () => {} }, print: {} };
  assert.deepEqual(record(p, 5), { id: "a", name: "Asha", size: "M", worn: { kurta: { maps: {} } }, savedAt: 5 });
  assert.equal(record({ ...p, savedAt: 1 }, 5).savedAt, 1);
  assert.throws(() => record({ name: "nobody" }));
});

// shoulders 220 px apart in a photo of 546 x 1344, as in the first real one
const body = (change = {}) => { const b = Array.from({ length: 33 }, () => [300, 600, 1]); Object.assign(b, { 11: [435, 462, 1], 12: [215, 460, 1], 23: [383, 788, 1], 24: [258, 787, 1] }, change); return b; };
const seen = (change) => ({ count: 1, body: body(), turn: -0.1, w: 546, h: 1344, ...change });

test("a good photo has no complaint, every other one gets its own sentence", () => {
  assert.equal(miss(seen()), "");
  const bad = [
    [{ count: 0 }, /cannot find a person/],
    [seen({ count: 2 }), /more than one person/],
    [seen({ body: body({ 23: [383, 1343, 1] }) }), /below your hips/],
    [seen({ body: body({ 24: [258, 787, 0.2] }) }), /below your hips/],
    [seen({ body: body({ 11: [-4, 462, 1] }) }), /below your hips/],
    [seen({ turn: 1.2 }), /face the camera/],
    [seen({ turn: 3, body: body({ 11: [215, 460, 1], 12: [435, 462, 1] }) }), /face the camera/],
    [seen({ body: body({ 11: [340, 462, 1] }) }), /too small/],
  ];
  for (const [found, sentence] of bad) assert.match(miss(found), sentence);
});

test("edge pixels take the person's colour and lose the background's", () => {
  const w = 12, h = 5, rgba = new Uint8ClampedArray(w * h * 4), mask = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) { const a = [1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0][i % w]; mask[i] = a * 255; rgba.set([200 * a, 0, 255 * (1 - a), 255], i * 4); }
  cleanEdge(rgba, mask, w, h);
  const edge = [...rgba.slice(6 * 4, 7 * 4)];
  assert.ok(edge[0] > 190 && edge[2] < 10, String(edge));
  assert.equal(edge[3], 128);
  assert.deepEqual([...rgba.slice(2 * 4, 3 * 4)], [200, 0, 0, 255]);
});
