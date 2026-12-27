import test from "node:test";
import assert from "node:assert/strict";
import { parseNames, countLine, fileBase, inkSpan } from "../src/order-view.js";

test("names: lines, commas, list marks, spaces", () => {
  assert.deepEqual(parseNames("1. Priya\r\n- Dev,  Asha   Rao ;\n\n• Sam,"), ["Priya", "Dev", "Asha Rao", "Sam"]);
  assert.deepEqual(parseNames(" , "), []);
  assert.equal(parseNames("x".repeat(99))[0].length, 60);
});

test("count: a sentence, biggest pile first, who to ask", () => {
  const p = (size, name = "a") => ({ name, size });
  assert.equal(countLine([p("M"), p("L"), p("L"), p("XL"), p("M"), p("L")]), "3 L, 2 M, 1 XL. Six shirts.");
  assert.equal(countLine([p("S"), p("", "Priya"), p("", "Dev")]), "1 S. Three shirts. Ask Priya and Dev for a size.");
  assert.equal(countLine([p("", "Dev")]), "One shirt. Ask Dev for a size.");
  assert.equal(countLine(["A", "B", "C", "D", "E", "F"].map((n) => p("", n))), "Six shirts. Ask A, B, C and 3 more for a size.");
  assert.equal(countLine([]), "No names yet. Who is in?");
});

test("file names are safe and keep other scripts", () => {
  assert.equal(fileBase("../Trek Club: 2026?", "x"), "trek-club-2026");
  assert.equal(fileBase("", "नमस्ते\nall"), "नमस्ते-all");
  assert.equal(fileBase(" /// ", ""), "our-shirts");
});

test("ink span: width of the painted pixels", () => {
  const rgba = new Uint8Array(5 * 2 * 4);
  rgba[1 * 4 + 3] = rgba[(5 + 3) * 4 + 3] = 255;
  assert.equal(inkSpan(rgba, 5), 3);
  assert.equal(inkSpan(new Uint8Array(40), 5), 0);
});
