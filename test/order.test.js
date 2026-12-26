import test from "node:test";
import assert from "node:assert/strict";
import { SIZES, tally, orderCsv, shareHash, readHash } from "../src/order.js";

const design = { text: "MEET ME, \"WHERE\"\nनमस्ते", ink: "#c0392b", face: "archivo", scale: 1.2, dx: -0.5, dy: 2, widthIn: 9.25 };

test("tally: sizes in order, people without a size apart", () => {
  const t = tally([{ name: "a", size: "XL" }, { name: "b" }, { name: "c", size: "S" }, { name: "d", size: "XL" }]);
  assert.deepEqual(Object.entries(t.counts), [["S", 1], ["XL", 2]]);
  assert.deepEqual(t.missing.map((p) => p.name), ["b"]);
  assert.equal(SIZES.length, 6);
});

test("CSV: BOM, quoting, line breaks, Hindi, formulas", () => {
  const people = [{ name: "=HYPERLINK(\"x\")", size: "L", agreed: { at: "2026-12-24" } }, { name: "Asha, R\nK" }, { name: "@a" }];
  const csv = orderCsv(people, design);
  assert.ok(csv.startsWith("\u{FEFF}Name,Size,Words on the shirt,Ink colour,Print width (in),Agreed on\r\n"));
  const shirt = '"MEET ME, ""WHERE"" / नमस्ते",#c0392b,9.3';
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")",L,${shirt},2026-12-24\r\n`));
  assert.ok(csv.includes(`"Asha, R\nK",,${shirt},\r\n`));
  assert.ok(csv.includes("\r\n'@a,,"));
});

test("hash: round trip without any person", () => {
  const hash = shareHash({ ...design, people: [{ name: "Saharsh" }] }, "Trek club & co");
  assert.ok(hash.startsWith("#") && !hash.includes("Saharsh"));
  const { widthIn, ...sent } = design;
  assert.deepEqual(readHash(hash), { design: sent, group: "Trek club & co" });
});

test("hash: anything broken is null", () => {
  const good = shareHash(design, "g").slice(1);
  const broken = [["t", "x".repeat(121)], ["t", "1\n2\n3\n4\n5\n6\n7"], ["i", "red"], ["f", "<b>"], ["s", "0.4"], ["s", "1.7"], ["s", ""], ["x", "4.1"], ["y", "-5"], ["y", "NaN"], ["g", "g".repeat(61)]];
  for (const [k, v] of broken) {
    const q = new URLSearchParams(good);
    q.set(k, v);
    assert.equal(readHash("#" + q), null, k + "=" + v);
  }
  for (const h of ["", "#", "#%%%", "#t=hi", null]) assert.equal(readHash(h), null);
});
