import test from "node:test";
import assert from "node:assert/strict";
import { parseNames, countLine, fileBase } from "../src/order-view.js";

test("names: lines, commas, list marks, spaces", () => {
  assert.deepEqual(parseNames("1. Priya\r\n- Dev,  Asha   Rao ;\n\n• Sam,"), ["Priya", "Dev", "Asha Rao", "Sam"]);
  assert.deepEqual(parseNames(" , "), []);
  assert.equal(parseNames("x".repeat(99))[0].length, 60);
});

test("count: a sentence, biggest pile first, who to ask", () => {
  let i = 0; const p = (size, name = "a") => ({ id: "p" + i++, name, size });
  assert.equal(countLine([p("M"), p("L"), p("L"), p("XL"), p("M"), p("L")]), "Six T-shirts (2 M, 3 L, XL).");
  i = 0; assert.equal(countLine([p("S"), p("", "Priya"), p("", "Dev"), p("M")], { p1: "kurta", p2: "nehru", p3: "denim" }), "One T-shirt (S), one kurta, one denim jacket over a T-shirt (M) and one Nehru jacket over a T-shirt. Ask Priya and Dev for a size.");
  i = 0; assert.equal(countLine([p("S"), p("L")], { p0: "bomber", p1: "bomber" }), "Two bombers over T-shirts (S, L).");
  assert.equal(countLine(["A", "B", "C", "D", "E", "F"].map((n) => p("", n))), "Six T-shirts. Ask A, B, C and 3 more for a size.");
  assert.equal(countLine([]), "No names yet. Who is in?");
});

test("file names are safe and keep other scripts", () => {
  assert.equal(fileBase("../Trek Club: 2026?", "x"), "trek-club-2026");
  assert.equal(fileBase("", "नमस्ते\nall"), "नमस्ते-all");
  assert.equal(fileBase(" /// ", ""), "our-clothes");
});
