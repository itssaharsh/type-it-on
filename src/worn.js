// A design on the clothes a person really wears in a photo, through the maps lib/fit.py made of their one try-on. The same options as Piece in clothes.js, so one design goes on both.
import * as THREE from "three";
import { kinds } from "./clothes.js";
import { readCloth } from "./print.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), CODE = { front: 1, left: 2, right: 3 };

/** From the part of each pixel (1 front, 2 left, 3 right, 4 collar or hood, 5 the rest of the piece) and the photo there: how much each of the first four covers it; and the cloth alone, in alpha how much the piece covers. It goes two pixels past the outline (one over a jacket, 6), or white cloth would shine round dark dye, and its colour there comes from inside, as the pixels of the outline are mixed with what is behind. */
export function covers(code, rgba, w, h) {
  const n = w * h, own = (c) => c > 0 && c < 6, parts = new Uint8ClampedArray(n * 4), seen = new Uint8ClampedArray(n * 4), around = (i) => [i - 1, i + 1, i - w, i + w], inner = (f) => { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) f(y * w + x); };
  let wide = code; for (let k = 0; k < 2; k++) { const was = wide; wide = was.slice(); inner((i) => { if (!own(was[i]) && (was[i] === 0 || !k)) wide[i] = around(i).map((j) => was[j]).find(own) ?? was[i]; }); }
  let known = new Uint8Array(n); inner((i) => { known[i] = own(code[i]) && around(i).every((j) => own(code[j])) ? 1 : 0; if (known[i]) for (let c = 0; c < 3; c++) seen[i * 4 + c] = rgba[i * 4 + c]; });
  for (let k = 0; k < 5; k++) { const was = known; known = was.slice(); inner((i) => { if (was[i]) return; const from = around(i).filter((j) => was[j]); if (!from.length) return; known[i] = 1; for (let c = 0; c < 3; c++) seen[i * 4 + c] = from.reduce((s, j) => s + seen[j * 4 + c], 0) / from.length; }); }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, sum = [0, 0, 0, 0, 0, 0]; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const c = wide[i + b * w + a]; if (own(c)) sum[c] += (2 - Math.abs(a)) * (2 - Math.abs(b)); } for (let c = 0; c < 4; c++) parts[i * 4 + c] = sum[c + 1] * 255 / 16; seen[i * 4 + 3] = (sum[1] + sum[2] + sum[3] + sum[4] + sum[5]) * 255 / 16; }
  return { parts, seen };
}

const VS = `in vec2 at, flatAt; in float part; uniform vec2 size; out vec2 vFlat, vAt; out float vPart; void main(){ vFlat = flatAt; vPart = part; vAt = at / size; gl_Position = vec4(vAt * 2. - 1., 0., 1.); }`;
const HEAD = `precision highp float; in vec2 vFlat, vAt; in float vPart; uniform sampler2D photo, cut, folds, parts, seen; uniform vec3 white, cloth, ink; uniform vec2 size; uniform vec4 box; uniform float dyed; out vec4 o;
vec3 L(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
// The light on the white cloth, laid on another colour. Folds in white cloth light each other, in dark cloth they do not: there the shade is deeper, and the fuzz catches a little light.
vec3 lit(vec3 c, vec2 q){ vec3 s = min(L(texture(seen, q).rgb) / white, 1.12); float l = dot(c, vec3(.2126, .7152, .0722)), g = dot(s, vec3(.3333)); float k = 1. - sqrt(l); return min(c * pow(s, vec3(1. + k)) * (1. + .2 * k) + .004 * k * g * g * g, 1.); }
vec2 inBox(){ return (vAt * size - box.xy) / box.zw; }`;
const BACK = HEAD + `void main(){ vec4 p = texture(photo, vAt); vec3 c = L(p.rgb); float whole = p.a * texture(cut, vAt).r; vec2 q = inBox(); if (q == clamp(q, 0., 1.)) { vec4 s = texture(seen, q); c = mix(c, dyed > .5 ? lit(cloth, q) : L(s.rgb), s.a); } o = vec4(c * whole, whole); }`;
// The dye follows clothes.js line by line: noise, drink, placed, and which design lies over which.
const DYE = HEAD + `uniform sampler2D repeatMap, chestMap, sleeveMap, borderMap, repeatWas, borderWas; uniform vec3 on, was; uniform vec4 wets, wasSize; uniform vec2 repeatSize, borderSize, hems; uniform vec4 chestAt, sleeveAt; uniform float soak, only, borderOn, sleevePart;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float drink(vec2 c, vec2 f, float wet) { if (soak >= 1. || wet < .5) return 1.; float d = length(c) * .62 + noise(f * 2.5) * .3 + noise(f * vec2(9., 14.)) * .16; return smoothstep(0., .1, soak * 1.35 - d); }
vec3 placed(sampler2D map, vec4 at, vec2 f, float wet) { vec2 q = (f - at.xy) / at.zw, k = step(0., q) * step(q, vec2(1)); return texture(map, vec2(q.x, 1. - q.y)).rgb * k.x * k.y * vec3(vec2(drink(q * 2. - 1., f, wet)), 1.); }
bool is(float p) { return abs(vPart - p) < .5; }
void main(){ vec2 q = inBox(); vec4 m = texture(folds, q), c = texture(parts, q); float own = is(1.) ? c.r : is(2.) ? c.g : c.b, hood = is(1.) ? c.a : 0.; if (own + hood < .004) discard;
  // Where the cloth rises or falls, the print shifts with it.
  vec2 f = vFlat + (dFdx(vFlat) * m.g + dFdy(vFlat) * m.b) / length(dFdx(vAt * size)), cell = f / repeatSize, dye = vec2(0.);
  if (only < .5 || !is(1.)) dye = texture(repeatMap, vec2(cell.x, -cell.y)).rg * on.x;
  float edge = is(1.) ? hems.x : hems.y; vec2 b = vec2(f.x / borderSize.x, (edge - f.y) / borderSize.y);
  if (soak < 1.) {
    vec2 old = texture(repeatWas, vec2(f.x, -f.y) / wasSize.xy).rg * was.x * float(was.z < .5 || !is(1.)), w = vec2(f.x, edge - f.y) / wasSize.zw, strip = texture(borderWas, w).rg;
    if (was.y > .5 && w.y > 0. && w.y < 1.) old = strip;
    dye = mix(old, dye, drink(fract(cell) * 2. - 1., f, max(wets.x, wets.y)));
  }
  vec3 spot = placed(chestMap, chestAt, f, wets.z) * on.y * float(is(1.)) + placed(sleeveMap, sleeveAt, f, wets.w) * on.z * float(is(sleevePart));
  if (borderOn > .5 && b.y > 0. && b.y < 1.) dye = mix(dye, texture(borderMap, b).rg, drink(vec2(fract(b.x), b.y) * 2. - 1., f, wets.y));
  dye = max(dye * (1. - spot.b), spot.rg);
  float whole = texture(photo, vAt).a * texture(cut, vAt).r, a = clamp(dye.r * (.98 + (noise(f * 14.) + noise(f * 5.) - 1.) * .03), 0., 1.) * (own + hood);
  o = vec4(lit(ink * mix(1., .42, dye.g), q) * whole, whole) * a; }`;

const texture = (image, w, h, type = THREE.UnsignedByteType) => { const t = w ? new THREE.DataTexture(image, w, h, THREE.RGBAFormat, type) : new THREE.Texture(image); t.flipY = t.premultiplyAlpha = t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const plain = (v) => texture(new Uint8Array(4).fill(v), 1, 1), shared = (v, make) => (v && typeof v === "object" && "value" in v ? v : { value: make(v) });

/** One person's picture as a live texture, as PersonPrint is one: figure.js takes either. Call draw() after print() and after every change of a map. */
export class Worn {
  /** name: the measuring garment they were dressed in; photo: the clean picture; parts: the picture with the part of each pixel; maps: as lib/fit.py answers; cut: white where the person is, or nothing when the photo is cut out already; and the designs, as for print(). */
  constructor(gl, { name, photo, parts, maps, cut, sharp = photo.height < 1500 ? 2 : 1, ...design }) {
    const w = photo.width, h = photo.height, own = kinds[name].head, head = own.over ? { ...kinds[own.over].head, area: { ...kinds[own.over].head.area, chest: own.area.under } } : own;
    const read = (img, x, y, a, b) => { const c = new OffscreenCanvas(a, b).getContext("2d", { willReadFrequently: true }); c.drawImage(img, x, y, a, b, 0, 0, a, b); return c.getImageData(0, 0, a, b).data; };
    const all = read(parts, 0, 0, w, h); let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let i = 0; i < w * h; i++) if (all[i * 4] > 0 && all[i * 4] < 6) { const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const pad = Math.ceil(h * .012); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); const bw = Math.min(w, x1 + pad) - x0, bh = Math.min(h, y1 + pad) - y0;
    const code = new Uint8Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) code[y * bw + x] = all[((y + y0) * w + x + x0) * 4];
    const rgba = read(photo, x0, y0, bw, bh), cover = covers(code, rgba, bw, bh), folds = readCloth(cover.seen, cover.seen.map((_, i, a) => a[i | 3]), bw, bh, h, [[0, 0], [bw, bh]]);
    Object.assign(this, { gl, w, h, maps, head }); this.target = new THREE.WebGLRenderTarget(w * sharp, h * sharp, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, depthBuffer: false });
    const v = (value) => ({ value }), none = plain(0), u = this.u = { photo: v(texture(photo)), cut: v(cut ? texture(cut) : plain(255)), folds: v(texture(Uint16Array.from(folds.maps, THREE.DataUtils.toHalfFloat), bw, bh, THREE.HalfFloatType)), parts: v(texture(new Uint8Array(cover.parts.buffer), bw, bh)), seen: v(texture(new Uint8Array(cover.seen.buffer), bw, bh)), white: v(folds.white), size: v([w, h]), box: v([x0, y0, bw, bh]),
      cloth: v(new THREE.Color("#ffffff")), dyed: v(0), ink: v(new THREE.Color("#d3190f")), soak: v(1), on: v(new THREE.Vector3()), was: v([0, 0, 0]), wasSize: v([1, 1, 1, 1]), wets: v([1, 1, 1, 1]), repeatWas: v(none), borderWas: v(none), only: v(0), borderOn: v(0), repeatMap: v(none), repeatSize: v([1, 1]), borderMap: v(none), borderSize: v([1, 1]), chestMap: v(none), chestAt: v([0, 0, 1, 1]), sleeveMap: v(none), sleeveAt: v([0, 0, 1, 1]), sleevePart: v(2), hems: v([head.hem.front ?? 99, head.hem.sleeve ?? 99]) };
    const at = [0, 0, w, 0, 0, h, w, h], back = this.mesh(at, new Array(8).fill(0), new Array(4).fill(0), [0, 1, 2, 2, 1, 3], BACK), pts = [], flat = [], part = [], idx = [];
    for (const p in maps) { const { cols, rows, box: [bx, by, wide, high], pts: q } = maps[p], from = part.length; q.forEach((a, i) => { pts.push(...a); flat.push(bx + (i % cols) / (cols - 1) * wide, by + Math.floor(i / cols) / (rows - 1) * high); part.push(CODE[p]); }); for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = from + j * cols + i; idx.push(a, a + 1, a + cols, a + cols, a + 1, a + cols + 1); } }
    const front = this.mesh(pts, flat, part, idx, DYE, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); front.renderOrder = 1; this.scene = new THREE.Scene(); this.scene.add(back, front); this.camera = new THREE.Camera(); this.print(design); this.draw();
    this.target.scissor.set(x0 * sharp, y0 * sharp, bw * sharp, bh * sharp); this.target.scissorTest = true;   // from now on only the clothes change
  }
  mesh(at, flat, part, idx, fragmentShader, more = { blending: THREE.NoBlending }) { const g = new THREE.BufferGeometry(); g.setAttribute("at", new THREE.Float32BufferAttribute(at, 2)); g.setAttribute("flatAt", new THREE.Float32BufferAttribute(flat, 2)); g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, ...more })); m.frustumCulled = false; return m; }
  /** { repeat, only, chest, sleeve, border, wet, keep } as Piece.print(), and { cloth, ink, soak }: a value, or a uniform { value } shared with pieces; cloth: null leaves the cloth as it is in the photo. The back is not in the picture. */
  print(o) {
    const { u } = this, tex = (d) => { d.map.colorSpace = THREE.NoColorSpace; return d.map; }, colour = (c) => new THREE.Color(c);
    if (o.keep) { u.repeatWas.value = u.repeatMap.value; u.borderWas.value = u.borderMap.value; u.was.value = [u.on.value.x, u.borderOn.value, u.only.value]; u.wasSize.value = [...u.repeatSize.value, ...u.borderSize.value]; }
    u.wets.value = ["repeat", "border", "chest", "sleeve"].map((k) => Number(o.wet?.[k] !== false));
    if ("cloth" in o) { u.dyed.value = o.cloth ? 1 : 0; if (o.cloth) u.cloth = o.cloth.isColor ? { value: o.cloth } : shared(o.cloth, colour); }
    if (o.ink) u.ink = o.ink.isColor ? { value: o.ink } : shared(o.ink, colour); if (o.soak !== undefined) u.soak = shared(o.soak, (v) => v);
    if ("repeat" in o) { u.on.value.x = o.repeat ? 1 : 0; if (o.repeat) { const t = u.repeatMap.value = tex(o.repeat); t.wrapS = t.wrapT = THREE.RepeatWrapping; u.repeatSize.value = o.repeat.size; } }
    if ("only" in o) u.only.value = o.only === "sleeves" ? 1 : 0;
    for (const [a, k] of [["chest", "y"], ["sleeve", "z"]]) if (a in o) { const at = o[a]?.rect ?? this.head.area[a]?.slice(1); u.on.value[k] = o[a] && at ? 1 : 0; if (o[a] && at) { u[a + "Map"].value = tex(o[a]); u[a + "At"].value = at; if (a === "sleeve") u.sleevePart.value = CODE[o[a].part ?? "left"]; } }
    if ("border" in o) { u.borderOn.value = o.border ? 1 : 0; if (o.border) { const t = u.borderMap.value = tex(o.border); t.wrapS = THREE.RepeatWrapping; u.borderSize.value = o.border.size; } }
    return this;
  }
  get texture() { return this.target.texture; }
  draw() { const { gl } = this, was = gl.getRenderTarget(); gl.setRenderTarget(this.target); gl.render(this.scene, this.camera); gl.setRenderTarget(was); }
  /** Where a point of the words (of their 12 x 15) lies in the photo, in pixels; words is their place on the front, in inches. */
  where(x, y) { const [l, t, w, h] = this.words ?? [...this.head.area.chest.slice(1, 3), 12, 15]; return through(this.maps.front, l + x / 12 * w, t + y / 15 * h); }
  dispose() { this.target.dispose(); for (const k of ["photo", "cut", "folds", "parts", "seen"]) this.u[k].value.dispose(); this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}

/** A point of the flat cloth (inches) through the map of its part. */
export function through({ cols, rows, box, pts }, x, y) { const i = clamp((x - box[0]) / box[2], 0, 1) * (cols - 1), j = clamp((y - box[1]) / box[3], 0, 1) * (rows - 1), a = Math.min(cols - 2, i | 0), b = Math.min(rows - 2, j | 0), u = i - a, v = j - b, P = (m, n) => pts[n * cols + m]; return [0, 1].map((k) => (P(a, b)[k] * (1 - u) + P(a + 1, b)[k] * u) * (1 - v) + (P(a, b + 1)[k] * (1 - u) + P(a + 1, b + 1)[k] * u) * v); }
