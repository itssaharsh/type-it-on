import test from "node:test"; import assert from "node:assert/strict";
import { set, tidy, LIMIT, PRINT } from "../src/type.js";
const measure = (s) => [...s].length * .6;

test("words break where the letters can be largest", () => {
  assert.deepEqual(set({ text: "Sorry we're late" }, measure).lines, ["SORRY", "WE’RE", "LATE"]);
  assert.deepEqual(set({ text: "a\nb c" }, measure).lines, ["A", "B C"]);
});
test("a short word fills the width, a long one breaks before it gets too small to read", () => {
  const wide = (l) => Math.max(...l.map((x) => x.x + x.w / 2)) - Math.min(...l.map((x) => x.x - x.w / 2)), hi = set({ text: "Hey" }, measure);
  assert.ok(wide(hi.letters) > 10); assert.deepEqual(set({ text: "Congratulations" }, (s) => [...s].length * .72).lines, ["CONGRA", "TULA", "TIONS"]); assert.deepEqual(set({ text: "Christmas" }, (s) => [...s].length * .72).lines, ["CHRIST", "MAS"]);
  for (const text of ["Congratulations", "Raj and Joey get married in Jaipur", "one\nlong line that nobody could read"]) assert.ok(set({ text }, measure).size > 1.8, text);
});
test("every letter keeps its place in the text and stays in the print area", () => {
  const text = "Here for the cake", { letters } = set({ text }, measure);
  assert.equal(letters.map((l) => l.c).join(""), "HEREFORTHECAKE"); for (const l of letters) { assert.equal(text.toUpperCase()[l.i], l.c); assert.ok(l.x - l.w / 2 >= 0 && l.x + l.w / 2 <= PRINT.w && l.y <= PRINT.h); }
});
test("what is typed is kept plain and short", () => {
  assert.equal(tidy("a\t\tb\r\nc"), "a b\nc"); assert.equal(tidy("x".repeat(500)).length, LIMIT.chars); assert.equal(tidy("1\n2\n3\n4\n5\n6\n7\n8\n9").split("\n").length, LIMIT.lines);
  assert.deepEqual(set({ text: "  \n " }, measure).letters, []);
});
