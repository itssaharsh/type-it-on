import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { printJobs, readMe, shades, inked, png, zip } from "../src/print-file.js";

const box = (x, y, X, Y) => [[[x, y], [X, y], [X, Y], [x, Y]]], outline = { front: box(-10, 0, 10, 28), back: box(-10, 0, 10, 28), left: box(-7, 0, 7, 9), right: box(-7, 0, 7, 9) };
const heads = {
  tshirt: { area: { chest: ["front", -6, 5.6, 12, 15], back: ["back", -6, 4.6, 12, 15], sleeve: ["left", -2, 3.6, 4, 4] }, hem: { front: 28, sleeve: 9 }, outline },
  denim: { over: "tshirt", area: { under: ["front", -4, 5.2, 8, 15], back: ["back", -6, 7.6, 12, 12], sleeve: ["left", -2, 8, 4, 6] }, hem: {}, outline: { left: outline.left, right: outline.right } },
  kurta: { area: { chest: ["front", -5.5, 15.9, 11, 10], sleeve: ["left", -2, 7, 4, 5], border: { hem: 4.5 } }, hem: { front: 28, sleeve: 9 }, outline },
  nehru: { over: "kurta", area: { under: ["front", -2.6, 15.9, 5.2, 9], back: ["back", -5.5, 6, 11, 13] }, hem: {}, outline: {} },
};
const people = [{ id: "a", name: "Raj", size: "L", number: 7 }, { id: "b", name: "Jem/..", size: "M", number: 4 }, { id: "c", name: "Jem/..", number: 4 }];
const look = { text: "GOA", ink: "#d3190f", face: "iron", cloth: "white", pattern: "booti", place: "all", wear: { a: "denim" } };
const names = (l) => printJobs({ look: { ...look, ...l }, people, heads }).map((j) => j.name);

test("which files: a folder for each piece, a file for each place", () => {
  assert.deepEqual(names({}), ["front", "back", "right-sleeve", "left-sleeve"].map((n) => "t-shirt/" + n + ".png").concat(["front", "back", "right-sleeve", "left-sleeve"].map((n) => "denim-jacket/t-shirt-" + n + ".png")));
  assert.deepEqual(names({ place: "back" }), ["t-shirt/chest.png", "t-shirt/back.png", "denim-jacket/t-shirt-chest.png", "denim-jacket/jacket-back.png"]);
  assert.deepEqual(names({ pattern: "number", place: "back", text: "" }), ["t-shirt/back-jem-4.png", "t-shirt/back-jem-4-2.png", "denim-jacket/jacket-back-raj-7.png"]);
  assert.deepEqual(names({ place: "sleeve" }), ["t-shirt/right-sleeve.png", "t-shirt/left-sleeve.png", "t-shirt/chest.png", "denim-jacket/jacket-right-sleeve.png", "denim-jacket/jacket-left-sleeve.png", "denim-jacket/t-shirt-chest.png"]);
  assert.deepEqual(names({ place: "sleeve", wear: { a: "nehru", b: "nehru", c: "nehru" } }), ["right-sleeve", "left-sleeve", "chest"].map((n) => "nehru-jacket/kurta-" + n + ".png")); // no sleeves of its own
  assert.deepEqual(names({ pattern: null, text: "" }), []);
});

test("sizes in inches: half an inch more all round, words in the shape of their place", () => {
  const [front] = printJobs({ look, people, heads }), chest = printJobs({ look: { ...look, place: "hem" }, people, heads }).find((j) => j.name === "denim-jacket/t-shirt-chest.png");
  assert.ok(front.w >= 21 && front.w < 22 && front.h >= 29 && front.h < 30 && front.dpi === 150);
  assert.deepEqual(front.words, [-6, 5.6, 12, 15]);
  assert.deepEqual([chest.rect, chest.dpi], [[-4 - 8 / 12, 5.2 - 8 / 12, 8 + 16 / 12, 10 + 8 / 12], 300]);
});

test("READ-ME names every file, both inks and the sizes", () => {
  const order = { look: { ...look, pattern: "number", place: "back" }, people, heads }, jobs = printJobs(order), text = readMe(order, jobs);
  for (const j of jobs) assert.ok(text.includes(j.name));
  assert.match(text, /T-SHIRT, 2 in all: 1 x M, 1 x size not known yet/);
  assert.match(text, /Cloth #fbf7ef\. Ink #d3190f, its deeper shade #8f0d07\. On the jacket #fff3dc/);
});

test("a piece without its outline: no cloth files, and the READ-ME says so", () => {
  const order = { look, people, heads: { tshirt: { ...heads.tshirt, outline: undefined }, denim: heads.denim } }, jobs = printJobs(order);
  assert.deepEqual(jobs, []); assert.match(readMe(order, jobs), /not ready yet/);
});

test("ink on nothing: red is how much, green how deep, blue a line", () => {
  const table = shades("#d3190f").map(([r, g, b]) => r | (g << 8) | (b << 16)), d = Uint8Array.from([255, 0, 0, 255, 255, 255, 0, 255, 0, 0, 0, 255, 0, 0, 255, 128, 128, 0, 0, 255]);
  inked(d, table);
  assert.deepEqual([...d], [0xd3, 0x19, 0x0f, 255, 0x8f, 0x0d, 0x07, 255, 0xd3, 0x19, 0x0f, 0, 0, 0, 0, 132, 0xd3, 0x19, 0x0f, 132]);
});

test("PNG: strips join without a seam, dpi inside", async () => {
  const w = 3000, h = 3001, at = (x, y) => (x * 7 + y * 13) & 255, strips = [];
  const b = await png(w, h, 300, (y0, n) => { strips.push(n); const d = new Uint8Array(w * n * 4); for (let i = 0; i < w * n; i++) d[i * 4] = at(i % w, y0 + Math.floor(i / w)); return d; }), v = new DataView(b.buffer, b.byteOffset);
  assert.ok(strips.length > 1 && strips.reduce((a, n) => a + n) === h);
  const chunks = {}; for (let o = 8; o < b.length; o += v.getUint32(o) + 12) chunks[String.fromCharCode(...b.slice(o + 4, o + 8))] = [o + 8, v.getUint32(o)];
  assert.equal(v.getUint32(chunks.pHYs[0]), 11811);
  assert.deepEqual([v.getUint32(16), v.getUint32(20), b[24], b[25]], [w, h, 8, 6]);
  const raw = inflateSync(b.subarray(chunks.IDAT[0], chunks.IDAT[0] + chunks.IDAT[1])), long = w * 4 + 1, row = new Uint8Array(long);
  assert.equal(raw.length, long * h);
  for (let y = 0; y < h; y++) { for (let i = 1; i < long; i++) row[i] += raw[y * long + i]; if (row[1 + 4 * 11] !== at(11, y)) assert.fail("row " + y); }
});

test("zip: names in UTF-8, sizes, a CRC for every file", async () => {
  const b = new Uint8Array(await zip([["READ-ME.txt", new TextEncoder().encode("123456789")], ["kurta/back-राज-7.png", new Uint8Array(300)]], new Date(2026, 11, 27, 18, 4, 10)).arrayBuffer()), v = new DataView(b.buffer), end = b.length - 22, seen = [];
  assert.equal(v.getUint32(end, true), 0x06054b50);
  let at = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    assert.equal(v.getUint32(at, true), 0x02014b50); assert.equal(v.getUint16(at + 8, true), 0x0800);
    const long = v.getUint16(at + 28, true), own = v.getUint32(at + 42, true); assert.equal(v.getUint32(own, true), 0x04034b50); assert.equal(v.getUint32(own + 14, true), v.getUint32(at + 16, true));
    seen.push([new TextDecoder().decode(b.slice(at + 46, at + 46 + long)), v.getUint32(at + 24, true), v.getUint32(at + 16, true)]); at += 46 + long;
  }
  assert.equal(at, end); assert.deepEqual(seen.map((s) => s.slice(0, 2)), [["READ-ME.txt", 9], ["kurta/back-राज-7.png", 300]]);
  assert.equal(seen[0][2], 0xcbf43926);   // the check value of CRC-32
});
