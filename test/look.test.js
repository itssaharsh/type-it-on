import test from "node:test";
import assert from "node:assert/strict";
import { Look, plan, hashOf, lookFrom, inkOn, homeOf } from "../src/look.js";
import { INKS } from "../src/type.js";

test("typing is one step back, a new design another", () => {
  const seen = [], l = new Look({ text: "A" }, (n) => seen.push(n.text + "/" + n.pattern));
  l.change({ text: "AB" }, "text"); l.change({ text: "ABC" }, "text"); l.change({ pattern: "booti" }); assert.equal(l.change({ pattern: "booti" }), false);
  l.undo(); assert.equal(l.now.text, "ABC"); assert.equal(l.now.pattern, null); l.undo(); assert.equal(l.now.text, "A"); assert.equal(l.undo(), false); assert.deepEqual(seen, ["AB/null", "ABC/null", "ABC/booti", "ABC/null", "A/null"]);
});
test("a piece for one person leaves the others alone", () => { const l = new Look({ wear: { a: "kurta", b: "hoodie" } }); l.change({ wear: { a: "tshirt" } }); assert.deepEqual({ ...l.now.wear }, { a: "tshirt", b: "hoodie" }); l.undo(); assert.equal(l.now.wear.a, "kurta"); });
test("words stay readable wherever the design goes", () => {
  const w = { text: "Hi", pattern: "booti" }; assert.deepEqual(plan({ ...w, place: "all" }), { repeat: true, only: null, border: true, chest: "words", back: null, sleeve: null, bare: true });
  assert.equal(plan({ ...w, place: "chest" }).back, "words"); assert.equal(plan({ ...w, place: "back" }).chest, "words"); assert.equal(plan({ ...w, text: " ", place: "all" }).bare, false); assert.equal(plan({ ...w, pattern: "crest", place: "all" }, { repeats: false }).chest, "spot"); assert.equal(plan({ text: "Hi", pattern: null, place: "all" }).chest, "words");
});
test("a link carries the design and the pieces, and no person", () => {
  const look = { text: "Bride side only", face: "tall", ink: INKS.blue, cloth: "sand", pattern: "bandhani", place: "hem", wear: { joey: "kurta", raj: "denim" } }, h = hashOf(look, ["raj", "joey", "new"], "Goa & co");
  assert.ok(!/joey|raj/i.test(h)); assert.deepEqual(lookFrom(h, ["bandhani"]), { look: { text: "Bride side only", face: "tall", ink: INKS.blue, cloth: "sand", pattern: "bandhani", place: "hem" }, wear: ["denim", "kurta", "tshirt"], group: "Goa & co" });
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, i % 2 ? "kurta" : "hoodie"])); assert.deepEqual(lookFrom(hashOf({ ...look, wear: many }, Object.keys(many)), []).wear, Object.values(many), "nobody in a large group loses their piece");
  assert.equal(lookFrom(h, []).look.pattern, null); assert.equal(lookFrom("#", []), null); assert.equal(lookFrom("#i=zz", []), null); assert.equal(lookFrom("#i=d3190f&c=toString&w=x.kurta", []).look.cloth, "white");
});
test("ink on black cloth is lighter", () => { assert.notEqual(inkOn("night", INKS.black), INKS.black); assert.equal(inkOn("white", INKS.black), INKS.black); assert.equal(homeOf("number", false), "back"); });
