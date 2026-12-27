// The order in plain data: who has what, and the list for the shop. Browser and node.
import { PIECES, CLOTHS, plan, inkOn } from "./look.js";
import { DESIGNS } from "./designs.js";

export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
/** A jacket hangs open over another piece, which carries the chest; as "over" in the heads of public/clothes. */
export const UNDER = { denim: "tshirt", bomber: "tshirt", nehru: "kurta" };
export const nounOf = (piece) => PIECES[piece].replace(/^(?!T-|Nehru)./, (c) => c.toLowerCase());
export const pieceOf = (wear, id) => (Object.hasOwn(PIECES, wear?.[id] ?? "") ? wear[id] : "tshirt");

/** One pile for each different piece, the biggest first, else in the order of the people: { piece, people, sizes: [["M", 2], ...] }. */
export function piles(people, wear) {
  return [...new Set(people.map((p) => pieceOf(wear, p.id)))].map((piece) => {
    const who = people.filter((p) => pieceOf(wear, p.id) === piece);
    return { piece, people: who, sizes: SIZES.map((s) => [s, who.filter((p) => p.size === s).length]).filter(([, n]) => n) };
  }).sort((a, b) => b.people.length - a.people.length);
}

export const designName = (id) => (id === "own" ? "Own design" : DESIGNS.find((d) => d.id === id)?.name);
/** What a design with words in it says: a number carries the person, the others what was typed. */
export const saysOn = (look, person) => (look.pattern === "number" ? [person?.name, person?.number].filter(Boolean).join(" ") : "") || look.text;

/** In plain words what is printed where on one person, left and right as they wear it. repeats: false for a design that is one big thing. */
export function whereOn(look, piece, person, repeats = look.pattern === "own" || Boolean(DESIGNS.find((d) => d.id === look.pattern)?.repeat)) {
  const p = plan(look, { repeats }), under = UNDER[piece] && nounOf(UNDER[piece]), [below, top] = under ? [" of the " + under, " of the jacket"] : ["", ""], arms = piece === "nehru" ? below : top; // it has no sleeves
  const what = { spot: designName(look.pattern) + (look.pattern === "number" ? " (" + saysOn(look, person) + ")" : ""), words: "words" };
  return [
    p.repeat && what.spot + (p.only ? " on both sleeves" + arms : " all over" + (under ? " the " + under : "")),
    p.border && !p.repeat && what.spot + " along the edge" + below,
    p.chest && what[p.chest] + " on the chest" + below,
    p.back && what[p.back] + " on the back" + top,
    p.sleeve && what[p.sleeve] + " on the right sleeve" + arms,
  ].filter(Boolean).join(", ");
}

const oneLine = (text) => String(text).replace(/\r\n?|\n|\u{2028}|\u{2029}/gu, " / ");

function cell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function orderCsv(people, look, repeats) {
  const head = ["Name", "Size", "Piece", "Where the design goes", "Words", "Ink colour", "Cloth colour", "Agreed on"];
  const rows = people.map((p) => {
    const piece = pieceOf(look.wear, p.id);
    return [p.name, p.size, PIECES[piece] + (UNDER[piece] ? " and " + nounOf(UNDER[piece]) : ""), whereOn(look, piece, p, repeats), oneLine(look.text), inkOn(look.cloth, look.ink), CLOTHS[look.cloth], p.agreed?.at];
  });
  return "\u{FEFF}" + [head, ...rows].map((r) => r.map(cell).join(",") + "\r\n").join("");
}
