// The marks of the measuring clothes, where Clothsy put them on somebody. They are cut out of the try-on, lie exactly over the picture without them, and lift off.
import * as THREE from "three";

/** What differs between the try-on and the same picture without its marks, one piece each: { boxes: [[x, y, w, h], ...], ids: number of the box in each pixel (0: none), alpha }. a, b: RGBA pixels; parts: the part of each pixel in its red, 1 to 5 on the piece. */
export function marksOf(a, b, parts, w, h) {
  const n = w * h, alpha = new Uint8Array(n), ids = new Uint8Array(n), boxes = [], seen = new Uint8Array(n), far = [], todo = new Int32Array(n);
  // The outline of the piece is never the same twice: what differs on its last two pixels is no mark.
  const on = (i) => parts[i * 4] > 0 && parts[i * 4] < 6, inside = (i) => on(i) && on(i - 2) && on(i + 2) && on(i - 2 * w) && on(i + 2 * w);
  for (let i = 0; i < n; i++) { const j = i * 4, d = Math.max(Math.abs(a[j] - b[j]), Math.abs(a[j + 1] - b[j + 1]), Math.abs(a[j + 2] - b[j + 2])); alpha[i] = inside(i) ? Math.min(255, Math.max(0, d - 8) * 12) : 0; }
  for (let s = 0; s < n; s++) {
    if (seen[s] || alpha[s] < 90) continue; let x0 = w, y0 = h, x1 = 0, y1 = 0, from = 0, to = 1; todo[0] = s; seen[s] = 1;
    while (from < to) { const i = todo[from++], x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) { const j = v * w + u; if (!seen[j] && alpha[j] >= 90) { seen[j] = 1; todo[to++] = j; } } }
    if (to < 24) continue; const id = boxes.length % 255 + 1; boxes.push([Math.max(0, x0 - 2), Math.max(0, y0 - 2), 0, 0]); Object.assign(boxes.at(-1), { 2: Math.min(w, x1 + 3) - boxes.at(-1)[0], 3: Math.min(h, y1 + 3) - boxes.at(-1)[1] }); for (let k = 0; k < to; k++) { ids[todo[k]] = id; far.push(todo[k]); }
  }
  // Two pixels more all round: there the edge of a mark fades.
  for (let k = 0, ring = far; k < 2; k++) { const next = []; for (const i of ring) for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < n && !ids[j]) { ids[j] = ids[i]; next.push(j); } ring = next; }
  return { boxes, ids, alpha };
}

const VERT = `attribute vec2 mid; attribute float id; attribute vec4 how; uniform float t, tall, shade; varying vec2 vAt, vWorld; varying float vId, vOn;
void main(){ float q = max(0., t - how.x), k = min(1., q / .26), up = k * k * (3. - 2. * k), f = max(0., q - .2), a = how.y * f * 3.4 + how.y * up * .12, c = cos(a), s = sin(a);
  vec2 p = mat2(c, s, -s, c) * (position.xy * (1. + .34 * up) * vec2(cos(f * how.w * 7.), 1.)) + mid + vec2(how.z * f * .2, up * .012 + f * f * 1.7) * tall;
  p += shade * vec2(.012, -.02) * tall * up * (1. + 3. * f); vOn = 1. - smoothstep(0., .3, f) * shade; vAt = uv; vId = id;
  vec4 w = modelMatrix * vec4(p, 1. - shade * .5, 1.); vWorld = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `uniform sampler2D photo, ids; uniform vec2 pull; uniform float shade; varying vec2 vAt, vWorld; varying float vId, vOn;
void main(){ vec2 m = texture2D(ids, vAt).rg; if (abs(m.r * 255. - vId) > .5) discard; float a = m.g * vOn; if (pull.y != 0.) a *= step(0., (vWorld.y - pull.x) * pull.y); gl_FragColor = shade > .5 ? vec4(0., 0., 0., a * .26) : vec4(texture2D(photo, vAt).rgb * a, a); }`;

/** On a Figure whose picture is the clean one. pull: the edge that figure.js shows the picture up to. */
export class Marks {
  constructor(figure, { measured, photo: clean, parts }) {
    const w = clean.width, h = clean.height, read = (im) => { const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true }); c.drawImage(im, 0, 0, w, h); return c.getImageData(0, 0, w, h).data; }, { boxes, ids, alpha } = marksOf(read(measured), read(clean), read(parts), w, h), both = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { both[i * 4] = ids[i]; both[i * 4 + 1] = alpha[i]; }
    const pos = [], mid = [], uv = [], id = [], how = [], idx = [], top = Math.min(...boxes.map((b) => b[1])), low = Math.max(...boxes.map((b) => b[1])) - top + 1;
    boxes.forEach(([x, y, bw, bh], i) => { const own = [(y - top) / low * .5 + Math.random() * .16, (Math.random() - .5) * 2.4, (x + bw / 2) / w * 2 - 1 + (Math.random() - .5) * .6, Math.random()]; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { pos.push((u - .5) * bw, (.5 - v) * bh, 0); mid.push(x + bw / 2 - w / 2, h / 2 - y - bh / 2); uv.push((x + u * bw) / w, (y + v * bh) / h); id.push(i % 255 + 1); how.push(...own); } const n = i * 4; idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); });
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [["position", pos, 3], ["mid", mid, 2], ["uv", uv, 2], ["id", id, 1], ["how", how, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(idx);
    const photo = new THREE.Texture(measured), marks = new THREE.DataTexture(both, w, h); photo.colorSpace = THREE.NoColorSpace; marks.minFilter = marks.magFilter = THREE.NearestFilter; photo.flipY = photo.generateMipmaps = false; photo.minFilter = THREE.LinearFilter; photo.needsUpdate = marks.needsUpdate = true;
    this.t = { value: 0 }; this.count = boxes.length; this.going = false; this.group = new THREE.Group(); this.kept = [g, photo, marks];
    for (const shade of [1, 0]) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: this.t, tall: { value: h }, shade: { value: shade }, photo: { value: photo }, ids: { value: marks }, pull: figure.pull } })); m.frustumCulled = false; m.renderOrder = 4 - shade; this.group.add(m); this.kept.push(m.material); } this.group.position.z = 3; figure.group.add(this.group);
  }
  /** False when the last one is out of sight. */
  step(dt) { if (this.going) this.t.value += dt; return this.t.value < 1.9; }
  dispose() { this.group.removeFromParent(); for (const k of this.kept) k.dispose(); }
}
