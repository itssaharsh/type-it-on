import test from "node:test";
import assert from "node:assert/strict";
import { SIZES, piles, pieceOf, whereOn, orderCsv } from "../src/order.js";

const look = { text: "MEET ME, \"WHERE\"\nनमस्ते", ink: "#d3190f", face: "iron", cloth: "white", pattern: "booti", place: "all", wear: { a: "kurta", d: "kurta", e: "denim" } };

test("piles: one for each piece, the biggest first, sizes in order", () => {
  const people = [{ id: "a", size: "XL" }, { id: "b" }, { id: "c", size: "S" }, { id: "d", size: "XL" }, { id: "f", size: "XS" }];
  assert.deepEqual(piles(people, look.wear).map((p) => [p.piece, p.people.length, p.sizes]), [["tshirt", 3, [["XS", 1], ["S", 1]]], ["kurta", 2, [["XL", 2]]]]);
  assert.equal(pieceOf({ a: "toString" }, "a"), "tshirt");
  assert.equal(SIZES.length, 6);
});

test("where the design goes, in plain words", () => {
  const raj = { name: "Raj", number: 7 };
  assert.equal(whereOn(look, "tshirt", raj), "Block print all over, words on the chest");
  assert.equal(whereOn(look, "denim", raj), "Block print all over the T-shirt, words on the chest of the T-shirt");
  assert.equal(whereOn({ ...look, place: "chest" }, "denim", raj), "Block print on the chest of the T-shirt, words on the back of the jacket");
  assert.equal(whereOn({ ...look, place: "hem", text: "" }, "kurta", raj), "Block print along the edge");
  assert.equal(whereOn({ ...look, place: "sleeve", text: " " }, "hoodie", raj), "Block print on both sleeves");
  assert.equal(whereOn({ ...look, place: "sleeve" }, "nehru", raj), "Block print on both sleeves of the kurta, words on the chest of the kurta");
  assert.equal(whereOn({ ...look, place: "sleeve", pattern: "crest" }, "bomber", raj), "words on the chest of the T-shirt, Team crest on the right sleeve of the jacket");
  assert.equal(whereOn({ ...look, pattern: "number", place: "back" }, "tshirt", raj), "words on the chest, Jersey number (Raj 7) on the back");
  assert.equal(whereOn({ ...look, pattern: "own", place: "all" }, "tshirt", raj), "Own design all over, words on the chest");
  assert.equal(whereOn({ ...look, pattern: null, text: "" }, "tshirt", raj), "");
});

test("CSV: BOM, quoting, line breaks, Hindi, formulas", () => {
  const people = [{ id: "a", name: "=HYPERLINK(\"x\")", size: "L", agreed: { at: "2026-12-24" } }, { id: "e", name: "Asha, R\nK" }, { id: "z", name: "@a" }];
  const csv = orderCsv(people, look);
  assert.ok(csv.startsWith("\u{FEFF}Name,Size,Piece,Where the design goes,Words,Ink colour,Cloth colour,Agreed on\r\n"));
  const words = '"MEET ME, ""WHERE"" / नमस्ते",#d3190f,#fbf7ef';
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")",L,Kurta,"Block print all over, words on the chest",${words},2026-12-24\r\n`));
  assert.ok(csv.includes(`"Asha, R\nK",,Denim jacket and T-shirt,"Block print all over the T-shirt, words on the chest of the T-shirt",${words},\r\n`));
  assert.ok(csv.includes("\r\n'@a,,T-shirt,"));
  assert.ok(orderCsv(people, { ...look, cloth: "night" }).includes("#ff5a41,#1d1c20"));   // the ink that is printed, not the one that was picked
});
