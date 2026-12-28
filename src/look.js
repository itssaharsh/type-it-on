// What everybody wears: one design for all, a piece for each. State, undo and the link; no page, no three.
import { INKS, FACES, tidy, letters } from "./type.js";

export const PIECES = { tshirt: "T-shirt", oversized: "Big T-shirt", polo: "Polo", shirt: "Shirt", hoodie: "Hoodie", kurta: "Kurta", denim: "Denim jacket", bomber: "Bomber", nehru: "Nehru jacket" };
export const CLOTHS = { white: "#fbf7ef", sand: "#ecdcb8", night: "#1d1c20" };
export const PLACES = { all: "All over", chest: "Chest", back: "Back", sleeve: "Sleeve", hem: "Edge" };
/** Designs without a repeat are one big thing: they start on the chest, a number on the back. */
export const homeOf = (id, repeats) => (id === "own" ? "chest" : repeats ? "all" : id === "number" ? "back" : "chest");

// On black cloth the same ink is printed lighter, or nobody would see it.
const NIGHT = { [INKS.tomato]: "#ff5a41", [INKS.blue]: "#8aa2ff", [INKS.green]: "#53c892", [INKS.plum]: "#ea74b8", [INKS.black]: "#fff3dc" };
export const inkOn = (cloth, ink) => (cloth === "night" ? NIGHT[ink] ?? "#fff3dc" : ink);

/** What goes where: "words", "spot" (the design as one big thing) or nothing; only: the whole cloth, but just on the "sleeves"; bare: the words take the cloth design away around them. */
export function plan({ text, pattern, place }, { repeats = true } = {}) {
  const words = text.trim() ? "words" : null, p = { repeat: false, only: null, border: false, chest: words, back: null, sleeve: null, bare: false };
  if (!pattern) return p;
  if (place === "all" && repeats) return { ...p, repeat: true, border: true, bare: Boolean(words) };
  if (place === "all") return { ...p, chest: "spot", back: "spot" };
  if (place === "chest") return { ...p, chest: "spot", back: words };
  if (place === "back") return { ...p, back: "spot" };
  if (place === "sleeve") return repeats ? { ...p, repeat: true, only: "sleeves" } : { ...p, sleeve: "spot" };
  return { ...p, border: true };
}

/** The state with its past. on(look, was) is called after every change. */
export class Look {
  constructor(first, on = () => {}) { this.now = Object.freeze({ text: "", face: "iron", ink: INKS.tomato, cloth: "white", pattern: null, place: "all", wear: {}, ...first }); this.past = []; this.on = on; this.last = null; }
  /** as: changes with the same name that follow each other (typing) are one step back. */
  change(next, as = null) {
    const was = this.now, now = Object.freeze({ ...was, ...next, wear: Object.freeze({ ...was.wear, ...next.wear }) }); if (same(was, now)) return false;
    if (!as || as !== this.last) { this.past.push(was); if (this.past.length > 60) this.past.shift(); } this.last = as; this.now = now; this.on(now, was); return true;
  }
  undo() { const was = this.now, back = this.past.pop(); if (!back) return false; this.last = null; this.now = back; this.on(back, was); return true; }
}
const same = (a, b) => ["text", "face", "ink", "cloth", "pattern", "place"].every((k) => a[k] === b[k]) && Object.keys({ ...a.wear, ...b.wear }).every((k) => a.wear[k] === b.wear[k]);

// ---- The link: the design and which pieces, in their order, never who wears them -------------------------------
export function hashOf(look, order = [], group = "") {
  const q = { t: look.text, f: look.face, i: look.ink.slice(1), c: look.cloth, p: look.pattern && look.pattern !== "own" ? look.pattern : "", o: look.place, w: order.map((id) => look.wear[id] ?? "tshirt").join("."), g: group };
  return "#" + new URLSearchParams(Object.entries(q).filter(([, v]) => v));
}
/** Reads a link; what is not known is left out, a broken link gives null. known: the ids of the designs. */
export function lookFrom(hash, known) {
  const q = new URLSearchParams(String(hash).replace(/^#/, "")), text = q.get("t") ?? "", ink = "#" + (q.get("i") ?? ""), group = q.get("g") ?? "", wear = (q.get("w") ?? "").split(".").filter((p) => Object.hasOwn(PIECES, p)).slice(0, 200);
  if (!/^#[0-9a-f]{6}$/i.test(ink) || letters(text).length > 120 || letters(group).length > 60) return null;
  return { look: { text: tidy(text), ink: ink.toLowerCase(), face: Object.hasOwn(FACES, q.get("f")) ? q.get("f") : "iron", cloth: Object.hasOwn(CLOTHS, q.get("c")) ? q.get("c") : "white", pattern: known.includes(q.get("p")) ? q.get("p") : null, place: Object.hasOwn(PLACES, q.get("o")) ? q.get("o") : "all" }, wear, group };
}
