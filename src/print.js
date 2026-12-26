// Prints the design onto a person's own photo, through the map that their one try-on gave us.
import * as THREE from "three";
import { PRINT } from "./type.js";

const lin = (v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Three box passes, close to a Gaussian.
function blur(src, w, h, s) {
  const a = Float32Array.from(src), b = new Float32Array(w * h), r = Math.max(1, Math.round(s * .9));
  for (let p = 0; p < 3; p++) {
    for (let y = 0; y < h; y++) { let q = 0; const o = y * w; for (let x = -r; x <= r; x++) q += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = q / (2 * r + 1); q += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y <= r; y++) q += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = q / (2 * r + 1); q += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
/** The light and the folds of the shirt, per pixel: shade, shift in x, shift in y, shirt or not; and the cloth's own white. h0 is the height of the whole photo, the measure for how wide a fold is. */
export function readCloth(rgba, maskRgba, w, h, h0, pts, fold = .35) {
  const n = w * h, S = new Float32Array(n), Y = new Float32Array(n), Yl = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = rgba[i * 4] / 255, g = rgba[i * 4 + 1] / 255, b = rgba[i * 4 + 2] / 255; S[i] = maskRgba[i * 4] / 255; Y[i] = .299 * r + .587 * g + .114 * b; Yl[i] = .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b); }
  const fill = (v, s) => { const nu = blur(v.map((x, i) => x * S[i]), w, h, s), de = blur(S, w, h, s); return nu.map((x, i) => x / Math.max(de[i], 1e-3)); };
  const low = fill(Y, h0 * .022), Yf = Y.map((v, i) => low[i] + (v - low[i]) * S[i]), soft = blur(Yf, w, h, h0 * .005), hgt = soft.map((v, i) => (v - low[i]) / Math.max(low[i], .05));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = clamp(Math.min(...xs) | 0, 1, w - 2), x1 = clamp(Math.max(...xs) | 0, 1, w - 2), y0 = clamp(Math.min(...ys) | 0, 1, h - 2), y1 = clamp(Math.max(...ys) | 0, 1, h - 2);
  const v = [[], [], []], hs = [], gs = [];
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { const i = y * w + x; if (S[i] < .95) continue; for (let c = 0; c < 3; c++) v[c].push(lin(rgba[i * 4 + c] / 255)); hs.push(Math.abs(hgt[i])); gs.push(Math.abs(hgt[i + 1] - hgt[i - 1]) + Math.abs(hgt[i + w] - hgt[i - w])); }
  if (hs.length < 50) throw Error("No clear shirt in this photo");
  for (const a of [...v, hs, gs]) a.sort((p, q) => p - q); const pc = (a, p) => a[Math.floor(p * (a.length - 1))];
  const amount = clamp(pc(hs, .95) / .05, .25, 1) * fold, kh = h0 * .003 * amount / Math.max(pc(hs, .95), 1e-3), kg = h0 * .002 * amount / Math.max(pc(gs, .95), 1e-4), lim = h0 * .005 * fold, M = new Float32Array(n * 4);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; M[i * 4] = Y[i]; M[i * 4 + 1] = clamp(hgt[i] * kh + (hgt[i + 1] - hgt[i - 1]) * kg, -lim, lim); M[i * 4 + 2] = clamp(hgt[i] * kh * .6 + (hgt[i + w] - hgt[i - w]) * kg, -lim, lim); M[i * 4 + 3] = S[i]; }
  return { maps: M, white: v.map((a) => pc(a, .93) / .94) };
}

const VS = `in vec2 at; in vec2 ink; uniform vec2 size; out vec2 vInk; out vec2 vAt; void main(){ vInk = ink; vAt = at / size; gl_Position = vec4(vAt * 2. - 1., 0., 1.); }`;
const FS = `precision highp float; in vec2 vInk, vAt; uniform sampler2D photo, cut, maps, inks; uniform vec3 white; uniform vec2 size; uniform vec4 box; uniform float printing; out vec4 o;
vec3 L(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec4 ink(vec2 e){ return texture(inks, vec2(e.x, 1. - e.y)) * step(0., e.x) * step(e.x, 1.) * step(0., e.y) * step(e.y, 1.); }
void main(){ vec4 p = texture(photo, vAt); vec3 ph = L(p.rgb); float whole = p.a * texture(cut, vAt).r;
  if (printing > .5) {
    vec4 m = texture(maps, (vAt * size - box.xy) / box.zw); vec2 gx = dFdx(vInk), gy = dFdy(vInk); float px = 1. / length(dFdx(vAt * size)); vec2 e = vInk + (gx * m.g + gy * m.b) * px;
    vec4 k = ink(e); vec3 c = k.a > 0. ? L(k.rgb / max(k.a, .001)) : vec3(0.);
    // A felt letter lies on the cloth: a thin shadow below it, a lighter rim towards the sun.
    float under = ink(e + vec2(-.0035, -.004)).a, rim = 1. - ink(e + vec2(-.0022, -.0022)).a; ph *= 1. - .34 * under * (1. - k.a) * m.a;
    ph = mix(ph, min((.004 + c * (.98 + .5 * rim)) * pow(min(L(p.rgb) / white, 1.1), vec3(.62)), 1.), k.a * m.a); }
  o = vec4(ph * whole, whole); }`;

const bitmapTexture = (b) => { const t = new THREE.Texture(b); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
const WHITE = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();

/** One person's picture as a live texture, cut out of the street: draw() after every change of the ink canvas. Larger than a small photo, so that small letters stay sharp. */
export class PersonPrint {
  /** photo: the person in the empty shirt; shirt: white where the shirt is; cut: white where the person is, or nothing when the photo is cut out already; inkTexture: the words, or nothing for a picture that stays as it is. */
  constructor(gl, { photo, shirt, cut, map, inkTexture }) {
    const w = photo.width, h = photo.height, xs = map.pts.map((p) => p[0]), ys = map.pts.map((p) => p[1]), pad = h * .06, x0 = Math.max(0, Math.floor(Math.min(...xs) - pad)), y0 = Math.max(0, Math.floor(Math.min(...ys) - pad)), bw = Math.min(w, Math.ceil(Math.max(...xs) + pad)) - x0, bh = Math.min(h, Math.ceil(Math.max(...ys) + pad)) - y0;
    const read = (img) => { const x = new OffscreenCanvas(bw, bh).getContext("2d", { willReadFrequently: true }); x.drawImage(img, x0, y0, bw, bh, 0, 0, bw, bh); return x.getImageData(0, 0, bw, bh).data; };
    const cloth = inkTexture ? readCloth(read(photo), read(shirt), bw, bh, h, map.pts.map(([x, y]) => [x - x0, y - y0])) : { maps: new Float32Array(bw * bh * 4), white: [1, 1, 1] }, maps = new THREE.DataTexture(Uint16Array.from(cloth.maps, THREE.DataUtils.toHalfFloat), bw, bh, THREE.RGBAFormat, THREE.HalfFloatType); maps.minFilter = maps.magFilter = THREE.LinearFilter; maps.needsUpdate = true;
    const sharp = h < 1500 ? 2 : 1; Object.assign(this, { gl, w, h, map }); this.target = new THREE.WebGLRenderTarget(w * sharp, h * sharp, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, depthBuffer: false });
    const shared = { photo: { value: bitmapTexture(photo) }, cut: { value: cut ? bitmapTexture(cut) : WHITE }, maps: { value: maps }, inks: { value: inkTexture ?? WHITE }, white: { value: cloth.white }, size: { value: [w, h] }, box: { value: [x0, y0, bw, bh] } };
    const mat = (printing) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, side: THREE.DoubleSide, uniforms: { ...shared, printing: { value: printing } } });
    const mesh = (at, ink, idx, m) => { const g = new THREE.BufferGeometry(); g.setAttribute("at", new THREE.Float32BufferAttribute(at, 2)); g.setAttribute("ink", new THREE.Float32BufferAttribute(ink, 2)); g.setIndex(idx); const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };
    const { cols, rows, pts } = map, idx = []; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i; idx.push(a, a + 1, a + cols, a + cols, a + 1, a + cols + 1); }
    this.scene = new THREE.Scene(); const back = mesh([0, 0, w, 0, 0, h, w, h], new Array(8).fill(0), [0, 1, 2, 2, 1, 3], mat(0)), front = mesh(pts.flat(), pts.flatMap((_, i) => [(i % cols) / (cols - 1), Math.floor(i / cols) / (rows - 1)]), idx, mat(1)); front.renderOrder = 1; this.scene.add(back); if (inkTexture) this.scene.add(front); this.camera = new THREE.Camera(); this.draw();
    this.target.scissor.set(x0 * sharp, y0 * sharp, bw * sharp, bh * sharp); this.target.scissorTest = true;   // from now on only the print changes
  }
  get texture() { return this.target.texture; }
  draw() { const { gl } = this, was = gl.getRenderTarget(); gl.setRenderTarget(this.target); gl.render(this.scene, this.camera); gl.setRenderTarget(was); }
  /** Where a point of the print area (inches) lies in the photo, in pixels. */
  where(x, y) { const { cols, rows, pts } = this.map, i = clamp(x / PRINT.w, 0, 1) * (cols - 1), j = clamp(y / PRINT.h, 0, 1) * (rows - 1), a = Math.min(cols - 2, i | 0), b = Math.min(rows - 2, j | 0), u = i - a, v = j - b, P = (m, n) => pts[n * cols + m]; return [0, 1].map((k) => (P(a, b)[k] * (1 - u) + P(a + 1, b)[k] * u) * (1 - v) + (P(a, b + 1)[k] * (1 - u) + P(a + 1, b + 1)[k] * u) * v); }
  dispose() { this.target.dispose(); this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
