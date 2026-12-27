// The designs as textures: red is ink, green its deeper shade, blue bare cloth. Each is painted once, when it is first needed.
import * as THREE from "three";
import { DESIGNS } from "./designs.js";

const byId = new Map(DESIGNS.map((d) => [d.id, d])), kept = new Map(), once = (key, make) => kept.get(key) ?? kept.set(key, make()).get(key);
export const IDS = DESIGNS.map((d) => d.id), designOf = (id) => byId.get(id), repeats = (id) => Boolean(byId.get(id)?.repeat);
/** The visitor's own picture or drawing takes the place of the one before. */
export function setOwn(design) { byId.set("own", { ...design, id: "own" }); for (const [k, d] of kept) if (k.startsWith("own ")) { d.map.dispose(); kept.delete(k); } }

const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t; };
const paint = (w, h, k, draw) => { const c = canvas(w * k, h * k); draw(c.getContext("2d"), c.width, c.height); return texture(c); };

/** The whole cloth. A design that is one big thing repeats as such. */
export const clothOf = (id) => once(id + " cloth", () => { const d = byId.get(id), size = d.repeat ?? [12, 12]; return { size, map: paint(...size, Math.min(200, 1024 / Math.max(...size)), (g, w, h) => d.cloth(g, w, h)) }; });
export const borderOf = (id, tall = 4) => { const map = once(id + " border", () => ({ map: paint(6, 3, 170, (g, w, h) => byId.get(id).border(g, w, h)) })).map; return { map, size: [tall * 2, tall] }; };
/** One big one, 12 x 12 in. words: { text, face } for the designs that carry words. */
export const spotOf = (id, words) => once([id, "spot", words?.text, words?.face?.css].join(" "), () => ({ map: paint(12, 12, 75, (g, w, h) => byId.get(id).spot(g, w, h, words)) })).map;

/** A small square of the printed cloth, for a button. inch: how much cloth it shows. */
export function swatch(id, px, ink, cloth, inch = 7.4) {
  const c = canvas(px, px), g = c.getContext("2d"), d = byId.get(id), whole = !d.repeat, [w, h] = d.repeat ?? [12, 12], k = px / (whole ? 12 : inch), t = canvas(w * k, h * k), q = t.getContext("2d", { willReadFrequently: true }), full = new THREE.Color(ink).convertLinearToSRGB(), base = new THREE.Color(cloth).convertLinearToSRGB();
  if (whole) d.spot(q, t.width, t.height, { text: "TIO 7" }); else d.cloth(q, t.width, t.height);
  const im = q.getImageData(0, 0, t.width, t.height); for (let i = 0; i < im.data.length; i += 4) { const r = im.data[i] / 255, e = 1 - .5 * im.data[i + 1] / 255; for (const [j, v] of ["r", "g", "b"].entries()) im.data[i + j] = 255 * (base[v] * (1 - r) + full[v] * e * r); im.data[i + 3] = 255; } q.putImageData(im, 0, 0);
  g.fillStyle = cloth; g.fillRect(0, 0, px, px); g.fillStyle = g.createPattern(t, "repeat"); g.fillRect(0, 0, px, px); return c;
}
