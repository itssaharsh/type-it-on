import test from "node:test"; import assert from "node:assert/strict";
import { set, tidy, LIMIT, PRINT } from "../src/type.js";
const measure = (s) => [...s].length * .6;

test("words break where the letters can be largest", () => {
  assert.deepEqual(set({ text: "Sorry we're late" }, measure).lines, ["SORRY", "WE’RE", "LATE"]);
  assert.deepEqual(set({ text: "a\nlong line stays" }, measure).lines, ["A", "LONG LINE STAYS"]);
});
test("every letter keeps its place in the text and stays in the print area", () => {
  const text = "Here for the cake", { letters } = set({ text }, measure);
  assert.equal(letters.map((l) => l.c).join(""), "HEREFORTHECAKE"); for (const l of letters) { assert.equal(text.toUpperCase()[l.i], l.c); assert.ok(l.x - l.w / 2 >= 0 && l.x + l.w / 2 <= PRINT.w && l.y <= PRINT.h); }
});
test("what is typed is kept plain and short", () => {
  assert.equal(tidy("a\t\tb\r\nc"), "a b\nc"); assert.equal(tidy("x".repeat(500)).length, LIMIT.chars); assert.equal(tidy("1\n2\n3\n4\n5\n6\n7").split("\n").length, LIMIT.lines);
  assert.deepEqual(set({ text: "  \n " }, measure).letters, []);
});
