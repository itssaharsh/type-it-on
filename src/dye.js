// The designs as textures: red is ink, green its deeper shade, blue bare cloth. Each is painted once, when it is first needed.
import * as THREE from "three";
import { DESIGNS } from "./designs.js";

const byId = new Map(DESIGNS.map((d) => [d.id, d])), kept = new Map(), once = (key, make) => kept.get(key) ?? kept.set(key, make()).get(key);
export const IDS = DESIGNS.map((d) => d.id), designOf = (id) => byId.get(id), repeats = (id) => Boolean(byId.get(id)?.repeat);
/** The visitor's own picture or drawing takes the place of the one before. */
export function setOwn(design) { byId.set("own", { ...design, id: "own" }); for (const [k, d] of kept) if (k.startsWith("own ")) { d.map.dispose(); kept.delete(k); } }

const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t; };
const paint = (w, h, k, draw) => { const c = canvas(w * k, h * k), t = texture(c); (t.userData.again = () => { draw(c.getContext("2d"), c.width, c.height); t.needsUpdate = true; })(); return t; };
/** A drawing goes on: the same textures, painted again. */
export function redrawOwn() { for (const [k, d] of kept) if (k.startsWith("own ")) d.map.userData.again(); }

/** The whole cloth. A design that is one big thing repeats as such. */
export const clothOf = (id) => once(id + " cloth", () => { const d = byId.get(id), size = d.repeat ?? [12, 12]; return { size, map: paint(...size, Math.min(200, 1024 / Math.max(...size)), (g, w, h) => d.cloth(g, w, h)) }; });
export const borderOf = (id, tall = 4) => { const map = once(id + " border", () => ({ map: paint(6, 3, 170, (g, w, h) => byId.get(id).border(g, w, h)) })).map; return { map, size: [tall * 2, tall] }; };
/** One big one, 12 x 12 in. words: { text, face } for the designs that carry words. */
export function spotOf(id, words) {
  const said = ["number", "stamp", "crest"].includes(id) ? [words?.text, words?.face?.css] : [], key = [id, "spot", ...said].join(" "), { map } = once(key, () => ({ map: paint(12, 12, 75, (g, w, h) => byId.get(id).spot(g, w, h, words)) }));
  // Every key that is typed makes a new one: only the last ones are kept.
  if (said.length) { recent.delete(key); recent.add(key); for (const k of recent) { if (recent.size <= 16) break; recent.delete(k); kept.get(k)?.map.dispose(); kept.delete(k); } } return map;
}
const recent = new Set();

/** A small square of the printed cloth, for a button: paints it into the canvas, quick enough for all of them at every change of ink. */
const raw = new Map();
export function swatch(c, id, ink, cloth) {
  const px = c.width; if (id === "own" || !raw.has(id)) { const d = byId.get(id), s = canvas(px, px), g = s.getContext("2d", { willReadFrequently: true }); if (d.repeat) { const k = px / 7.4, t = canvas(d.repeat[0] * k, d.repeat[1] * k); d.cloth(t.getContext("2d"), t.width, t.height); g.fillStyle = g.createPattern(t, "repeat"); g.fillRect(0, 0, px, px); } else d.spot(g, px, px, { text: "TIO 7" }); raw.set(id, g.getImageData(0, 0, px, px).data); }
  const from = raw.get(id), im = new ImageData(px, px), rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), full = rgb(ink), base = rgb(cloth);
  for (let i = 0; i < from.length; i += 4) { const r = from[i] / 255, e = 1 - .5 * from[i + 1] / 255; for (let j = 0; j < 3; j++) im.data[i + j] = base[j] * (1 - r) + full[j] * e * r; im.data[i + 3] = 255; } c.getContext("2d").putImageData(im, 0, 0);
}
