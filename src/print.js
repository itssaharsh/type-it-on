// What a photo tells about the cloth in it, and a person cut out of their photo.
import * as THREE from "three";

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

const VS = `in vec2 at; out vec2 vAt; void main(){ vAt = at; gl_Position = vec4(at * 2. - 1., 0., 1.); }`;
const FS = `precision highp float; in vec2 vAt; uniform sampler2D photo, cut; out vec4 o;
void main(){ vec4 p = texture(photo, vAt); float whole = p.a * texture(cut, vAt).r; o = vec4(mix(p.rgb / 12.92, pow((p.rgb + .055) / 1.055, vec3(2.4)), step(.04045, p.rgb)) * whole, whole); }`;
const picture = (b) => { const t = new THREE.Texture(b); t.flipY = t.premultiplyAlpha = t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { value: t }; };

/** One person in their own clothes, cut out of the street: cut is white where they are. */
export class PersonPrint {
  constructor(gl, { photo, cut }) {
    const w = photo.width, h = photo.height, sharp = h < 1500 ? 2 : 1, g = new THREE.BufferGeometry(), uniforms = { photo: picture(photo), cut: picture(cut) }, m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, side: THREE.DoubleSide, uniforms }), was = gl.getRenderTarget();
    Object.assign(this, { gl, w, h }); this.target = new THREE.WebGLRenderTarget(w * sharp, h * sharp, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, depthBuffer: false });
    g.setAttribute("at", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
    gl.setRenderTarget(this.target); gl.render(mesh, new THREE.Camera()); gl.setRenderTarget(was); for (const u of Object.values(uniforms)) u.value.dispose(); g.dispose(); m.dispose();
  }
  get texture() { return this.target.texture; }
  dispose() { this.target.dispose(); }
}
