// The order in plain data: who has what, and the list for the shop. Browser and node.
import { PIECES, CLOTHS, plan, inkOn } from "./look.js";
import { DESIGNS } from "./designs.js";

export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const OVER = ["denim", "bomber", "nehru"]; // hang open over a T-shirt, which carries the chest
export const isOver = (piece) => OVER.includes(piece);
export const pieceOf = (wear, id) => (Object.hasOwn(PIECES, wear?.[id] ?? "") ? wear[id] : "tshirt");

/** One pile for each different piece, the biggest first: { piece, people, sizes: [["M", 2], ...] }. */
export function piles(people, wear) {
  return Object.keys(PIECES).map((piece) => {
    const who = people.filter((p) => pieceOf(wear, p.id) === piece);
    return { piece, people: who, sizes: SIZES.map((s) => [s, who.filter((p) => p.size === s).length]).filter(([, n]) => n) };
  }).filter((p) => p.people.length).sort((a, b) => b.people.length - a.people.length);
}

export const designName = (id) => (id === "own" ? "Own design" : DESIGNS.find((d) => d.id === id)?.name);
/** What a design with words in it says: a number carries the person, the others what was typed. */
export const saysOn = (look, person) => (look.pattern === "number" ? [person?.name, person?.number].filter(Boolean).join(" ") : "") || look.text;

/** In plain words what is printed where on one person, left and right as they wear it. repeats: false for a design that is one big thing. */
export function whereOn(look, piece, person, repeats = Boolean(DESIGNS.find((d) => d.id === look.pattern)?.repeat)) {
  const p = plan(look, { repeats }), [below, top] = isOver(piece) ? [" of the T-shirt", " of the jacket"] : ["", ""];
  const what = { spot: designName(look.pattern) + (look.pattern === "number" ? " (" + saysOn(look, person) + ")" : ""), words: "words" };
  return [
    p.repeat && what.spot + (p.only ? " on both sleeves" + top : " all over" + (below && " the T-shirt")),
    p.border && !p.repeat && what.spot + " along the edge" + below,
    p.chest && what[p.chest] + " on the chest" + below,
    p.back && what[p.back] + " on the back" + top,
    p.sleeve && what[p.sleeve] + " on the right sleeve" + top,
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
    return [p.name, p.size, PIECES[piece] + (isOver(piece) ? " and T-shirt" : ""), whereOn(look, piece, p, repeats), oneLine(look.text), inkOn(look.cloth, look.ink), CLOTHS[look.cloth], p.agreed?.at];
  });
  return "\u{FEFF}" + [head, ...rows].map((r) => r.map(cell).join(",") + "\r\n").join("");
}
