// The felt letters: a baked heap that is there in the first frame, letters that fly from it to a chest, and letters that fall back into it.
// Everywhere here "size" is the font size (one em) in units, and x, y is the middle of the letter's width on its baseline, as in set() of type.js.
import * as THREE from "three";
import baked from "./heap.json" with { type: "json" };

export const FLY = .32, CAP = 70, SPREAD = .7;                 // seconds, letters, seconds
export const SHADE = { cells: 8, wide: 1.28 };                 // each baked letter has 8 x 8 values of contact shadow over a square of 1.28 em
const THICK = .2, ROUND = .034, MID = .35, GROW = 1.7;          // of an em; a letter off a shirt is GROW times its printed size
const { PI, min, max, hypot, random } = Math, clamp = (v) => min(1, max(0, v)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => (k = clamp(k)) * k * (3 - 2 * k);
const Z = new THREE.Vector3(0, 0, 1), spin = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

// ---- shapes ----
const fonts = {}, kept = new Map(), keep = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
export async function loadFaces(faces) {
  await Promise.all(Object.entries(faces).map(async ([name, f]) => { const r = await fetch(f.ttf); if (!r.ok) throw new Error("no font " + f.ttf); fonts[name] ??= readFont(await r.arrayBuffer()); }));
}
/** What we need of a TrueType file, by hand: three's own loader fetches a library from a CDN. Gives a function from a character to { wide, rings } in em, or null. */
function readFont(file) {
  const d = new DataView(file), u8 = (o) => d.getUint8(o), u16 = (o) => d.getUint16(o), i16 = (o) => d.getInt16(o), u32 = (o) => d.getUint32(o), at = {};
  for (let i = 0; i < u16(4); i++) { const o = 12 + i * 16; at[String.fromCharCode(u8(o), u8(o + 1), u8(o + 2), u8(o + 3))] = u32(o + 8); }
  const em = u16(at.head + 18), long = u16(at.head + 50), widths = u16(at.hhea + 34); let map;
  for (let i = 0; i < u16(at.cmap + 2); i++) { const o = at.cmap + u32(at.cmap + 8 + i * 8); if (u16(o) === 4) map = o; }
  const id = (code) => { const n = u16(map + 6); for (let o = map + 14; o < map + 14 + n; o += 2) if (code <= u16(o)) { const from = u16(o + n + 2), add = u16(o + 2 * n + 2), r = o + 3 * n + 2; if (code < from) return 0; if (!u16(r)) return code + add & 65535; const g = u16(r + u16(r) + 2 * (code - from)); return g && g + add & 65535; } return 0; };
  const rings = (g) => {
    const start = (k) => at.glyf + (long ? u32(at.loca + k * 4) : u16(at.loca + k * 2) * 2); let o = start(g); if (o === start(g + 1)) return []; const count = i16(o); o += 10;
    if (count < 0) {                                            // made of other glyphs: a letter and its accent
      const out = []; let f;
      do { f = u16(o); const part = u16(o + 2), word = f & 1, x = word ? i16(o + 4) : d.getInt8(o + 4), y = word ? i16(o + 6) : d.getInt8(o + 5); o += word ? 8 : 6; let m = [1, 0, 0, 1]; const f2 = () => i16((o += 2) - 2) / 16384; if (f & 8) { const s = f2(); m = [s, 0, 0, s]; } else if (f & 64) m = [f2(), 0, 0, f2()]; else if (f & 128) m = [f2(), f2(), f2(), f2()]; for (const r of rings(part)) out.push(r.map(([a, b, on]) => [a * m[0] + b * m[2] + x, a * m[1] + b * m[3] + y, on])); } while (f & 32);
      return out;
    }
    const ends = Array.from({ length: count }, (_, i) => u16(o + i * 2)), n = ends[count - 1] + 1, flags = []; o += count * 2; o += 2 + u16(o);
    while (flags.length < n) { const f = u8(o++); flags.push(f); if (f & 8) for (let k = u8(o++); k; k--) flags.push(f); }
    const line = (short, same) => { let v = 0; return flags.map((f) => { if (f & short) v += f & same ? u8(o++) : -u8(o++); else if (!(f & same)) { v += i16(o); o += 2; } return v; }); }, xs = line(2, 16), ys = line(4, 32);
    return ends.map((e, i) => { const out = []; for (let k = i ? ends[i - 1] + 1 : 0; k <= e; k++) out.push([xs[k], ys[k], flags[k] & 1]); return out; });
  };
  const round = (r) => r.flatMap((p, i) => {                    // off-curve points steer a curve between the middles of their neighbours
    if (p[2]) return [[p[0], p[1]]]; const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], A = a[2] ? a : [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2], B = b[2] ? b : [(b[0] + p[0]) / 2, (b[1] + p[1]) / 2], out = [];
    for (let k = a[2] ? 1 : 0; k < 6; k++) { const t = k / 6, s = 1 - t; out.push([s * s * A[0] + 2 * s * t * p[0] + t * t * B[0], s * s * A[1] + 2 * s * t * p[1] + t * t * B[1]]); } return out;
  });
  return (c) => { const g = [...c].length === 1 && id(c.codePointAt(0)); return g ? { wide: u16(at.hmtx + 4 * min(g, widths - 1)) / em, rings: rings(g).map((r) => round(r).map(([x, y]) => [x / em, y / em])) } : null; };
}
/** The outlines of a letter in em, as [outer ring, ...holes] each, or null when the face has no such letter. */
function outline(c, face) {
  return fonts[face] ? keep("o" + face + c, () => {
    const g = fonts[face](c); if (!g?.rings.length) return null; const all = g.rings.map((r) => r.map(([x, y]) => [x - g.wide / 2, y]));
    const shapes = all.filter((r) => area(r) < 0).map((r) => [r]);   // TrueType: ink runs right, holes run left
    for (const r of all) if (area(r) > 0) shapes.find(([o]) => within(o, ...r[0]))?.push(r);
    return shapes.map((rings) => rings.map((r, i) => soften(r, i > 0)));
  }) : null;
}
const within = (r, x, y) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
const area = (r) => r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0) / 2;
/** Fewer points where the line is nearly straight, small round corners where it was sharp; outer rings run left, holes right. */
function soften(ring, hole) {
  let r = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; }); if (area(r) < 0 !== hole) r.reverse();
  const thin = (a, b) => {                                      // Douglas-Peucker on the open line from a to b
    let far = 0, at = 0; const [x, y] = r[a], [u, v] = r[b % r.length], l = hypot(u - x, v - y) || 1;
    for (let i = a + 1; i < b; i++) { const d = l < 1e-3 ? hypot(r[i][0] - x, r[i][1] - y) : Math.abs((u - x) * (r[i][1] - y) - (v - y) * (r[i][0] - x)) / l; if (d > far) { far = d; at = i; } }
    return far > .0022 ? [...thin(a, at), ...thin(at, b)] : [r[a]];
  };
  const half = r.reduce((k, p, i) => hypot(p[0] - r[0][0], p[1] - r[0][1]) > hypot(r[k][0] - r[0][0], r[k][1] - r[0][1]) ? i : k, 0); r = [...thin(0, half), ...thin(half, r.length)];
  return r.flatMap((p, i) => {
    const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1], la = hypot(ax, ay), lb = hypot(bx, by);
    if (-(ax * bx + ay * by) / la / lb > .8) return [p];
    const s = min(.036, la * .42, lb * .42), A = [p[0] + ax / la * s, p[1] + ay / la * s], B = [p[0] + bx / lb * s, p[1] + by / lb * s]; return [A, [(A[0] + B[0] + 2 * p[0]) / 4, (A[1] + B[1] + 2 * p[1]) / 4], B];
  });
}
/** One letter, one em large: flat front, round front edge, straight side, small back edge. */
export function solid(c, face, thick = THICK, round = ROUND) {
  const shapes = outline(c, face); if (!shapes) return null;
  return keep(["g", face, c, thick.toFixed(2), round.toFixed(3)].join(), () => {
    const pos = [], nor = [], uv = [], idx = [], H = thick / 2, deep = min(round * 1.25, H * .9);
    // Each row of points round the outline: how far inside it, z, how much the normal looks sideways and forwards, and how far the felt has rolled over the edge.
    const rows = [...[0, 1, 2, 3].map((k) => { const t = k / 3 * PI / 2; return [round * (1 - Math.sin(t)), H - deep * (1 - Math.cos(t)), Math.sin(t), Math.cos(t), round * t * 1.1 - round]; }), [0, -H + deep * .6, 1, 0, thick * .8], [round * .6, -H, .6, -.8, thick], [round * .6, -H, 0, -1, thick]];   // the last row is only for the back face
    for (const rings of shapes) {
      const front = [];
      for (const ring of rings) {
        const n = ring.length, base = pos.length / 3; front.push(base);
        const out = ring.map((p, i) => {                        // the longer side counts more, so long straight edges stay flat
          const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], x = b[1] - a[1], y = a[0] - b[0], l = hypot(x, y) || 1, lb = hypot(b[0] - p[0], b[1] - p[1]) || 1;
          return [x / l, y / l, 1 / max(.6, ((b[1] - p[1]) * x + (p[0] - b[0]) * y) / l / lb)];
        });
        for (const [inset, z, s, co, roll] of rows) ring.forEach((p, i) => { const [x, y, m] = out[i]; pos.push(p[0] - x * inset * m, p[1] - y * inset * m, z); nor.push(x * s, y * s, co); uv.push(p[0] + x * roll, p[1] + y * roll); });
        for (let k = 0; k + 2 < rows.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = base + k * n, b = a + n; idx.push(b + i, b + j, a + i, a + i, b + j, a + j); }
      }
      for (const [row, up] of [[0, true], [rows.length - 1, false]]) {
        const name = rings.flatMap((ring, r) => ring.map((_, i) => front[r] + row * ring.length + i)), [o, ...holes] = rings.map((r) => r.map(([x, y]) => new THREE.Vector2(x, y))), all = [o, ...holes].flat();   // the true outline: the one moved inwards may cross itself
        for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(o, holes)) { const left = (all[b].x - all[a].x) * (all[d].y - all[a].y) - (all[b].y - all[a].y) * (all[d].x - all[a].x) > 0; idx.push(name[a], ...(left === up ? [name[b], name[d]] : [name[d], name[b]])); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  });
}
/** Is this point (in em) on the letter? */
export const inked = (c, face, x, y) => outline(c, face).some(([o, ...holes]) => within(o, x, y) && !holes.some((r) => within(r, x, y)));
/** The letter as at most 14 boxes [x, y, half width, half height] in em: what the physics feels. */
export function boxes(c, face) {
  return keep("b" + face + c, () => {
    const u = .06, W = 24, H = 20, left = -W / 2 * u, low = -.24, on = Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => inked(c, face, left + (i + .5) * u, low + (j + .5) * u))), out = [];
    while (out.length < 14) {
      let best = null;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let w = W, h = 1; j + h <= H; h++) { let k = 0; while (k < w && i + k < W && on[j + h - 1][i + k]) k++; w = k; if (!w) break; if (!best || w * h > best.n) best = { i, j, w, h, n: w * h }; }
      if (!best || (best.n < 2 && out.length > 5)) break;
      for (let j = 0; j < best.h; j++) on[best.j + j].fill(false, best.i, best.i + best.w); out.push([left + (best.i + best.w / 2) * u, low + (best.j + best.h / 2) * u, best.w * u / 2, best.h * u / 2]);
    }
    return out;
  });
}
export const colliders = (R, { c, face, size }, most = 14) => boxes(c, face).slice(0, most).map(([x, y, w, h]) => R.ColliderDesc.cuboid(w * size, h * size, THICK / 2 * size).setTranslation(x * size, y * size, 0).setFriction(.8).setRestitution(.05));

// ---- felt ----
/** Short fibres, laid roughly one way in patches as on flocked cloth. RGB is the normal, A the height; mipmaps make it quiet from afar. */
function fibres(n = 512) {
  let s = 7; const rnd = () => ((s = Math.imul(s ^ s >>> 15, s | 1), s ^= s + Math.imul(s ^ s >>> 7, s | 61), (s ^ s >>> 14) >>> 0) / 4294967296), T = 2 * PI / n, h = new Float32Array(n * n).fill(.5), at = (x, y) => (y & n - 1) * n + (x & n - 1);
  const nap = (x, y) => Math.sin(x * T + 1.3 * Math.sin(y * T)) + .6 * Math.sin(2 * y * T + x * T + 2) + .5 * Math.sin(3 * x * T - 2 * y * T);
  for (let i = 0; i < 30000; i++) { const px = rnd() * n, py = rnd() * n, a = nap(px, py) * .8 + (rnd() - .5) * 2.2, l = 5 + rnd() * 9, v = rnd(); for (let k = 0; k < l; k += .8) { const j = at(px + Math.cos(a) * k, py + Math.sin(a) * k); h[j] += (v - h[j]) * .55 * Math.sin(PI * (k + .5) / (l + 1)); } }
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = at(x, y) * 4, dx = (h[at(x - 1, y)] - h[at(x + 1, y)]) * 1.6, dy = (h[at(x, y - 1)] - h[at(x, y + 1)]) * 1.6, l = hypot(dx, dy, 1); d[i] = 127.5 + dx / l * 127; d[i + 1] = 127.5 + dy / l * 127; d[i + 2] = 127.5 + 127 / l; d[i + 3] = 255 * clamp(h[at(x, y)] * .75 + .125 + nap(x, y) * .06); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** The ink and its waves, shared by all felt. Another material can follow the same wave: add these uniforms and inkGLSL, then call inkAt(world.xy, how many units wide the edge is). */
export const wave = { inkBase: { value: new THREE.Color("#d3190f") }, waveInk: { value: [0, 1, 2].map(() => new THREE.Color()) }, waveAt: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 0, -1e3)) } };
export const inkGLSL = "uniform vec3 inkBase; uniform vec3 waveInk[3]; uniform vec3 waveAt[3]; vec3 inkAt(vec2 at, float edge) { vec3 k = inkBase; for (int i = 0; i < 3; i++) k = mix(k, waveInk[i], smoothstep(0., edge, waveAt[i].z - distance(at, waveAt[i].xy))); return k; }\n";
const PRINTED = "0.73";                                         // how bright print.js shows an ink on the shaded cloth
const ACROSS = 32, shade = { value: null };                    // letters in one row of the shade texture
const material = () => keep("felt", () => {
  const felt = new THREE.MeshLambertMaterial({ normalMap: fibres(), normalScale: new THREE.Vector2(.55, .55), alphaToCoverage: true });
  Object.assign(felt, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // alpha only thins the edge, the canvas stays solid
  felt.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wave, { shade });
    const both = "varying vec3 vInk; varying vec4 vLook; varying vec3 vAhead;\n", put = (text, at, glsl) => { if (!text.includes(at)) throw new Error("three changed: " + at); return text.replace(at, () => glsl); };
    s.vertexShader = both + inkGLSL + "#ifdef USE_INSTANCING\nattribute vec3 look;\n#endif\n" + put(s.vertexShader, "#include <uv_vertex>", `#include <uv_vertex>
      mat4 own = modelMatrix; vec3 l = vec3(0., 1., 0.);
      #ifdef USE_INSTANCING
        own = modelMatrix * instanceMatrix; l = look;
      #endif
      vInk = inkAt((own * vec4(0., .35, 0., 1.)).xy, .5) * l.y;
      vNormalMapUv = uv * length(own[0].xyz) * .5 + l.z;
      vec2 cell = clamp((position.xy - vec2(0., .35)) / ${SHADE.wide.toFixed(2)} + .5, 0., 1.) * ${SHADE.cells - 1}. + .5, tile = vec2(mod(l.x, ${ACROSS}.), floor(l.x / ${ACROSS}.)) * ${SHADE.cells}.;
      vLook = vec4((tile + cell) / vec2(${ACROSS * SHADE.cells}., 128.), normal.z, l.x);
      vAhead = mat3(viewMatrix) * own[2].xyz;`);
    s.fragmentShader = both + "uniform sampler2D shade;\n" + put(put(s.fragmentShader, "#include <color_fragment>", `
      float fibre = texture2D(normalMap, vNormalMapUv).a, side = 1. - abs(vLook.z), near = vLook.w > .5 ? .16 + .84 * texture2D(shade, vLook.xy).r : 1.;
      diffuseColor.rgb = vInk * (.62 + .76 * fibre) * (1. - .45 * smoothstep(.45, 1., side));`), "#include <aomap_fragment>", `
      reflectedLight.indirectDiffuse *= near; reflectedLight.directDiffuse *= .3 + .7 * near;
      vec3 eye = normalize(vViewPosition), ahead = normalize(vAhead); float facing = saturate(dot(nonPerturbedNormal, eye)), rim = 1. - facing;
      bool turned = dot(nonPerturbedNormal - dot(nonPerturbedNormal, ahead) * ahead, eye) < 0.;   // the edge that hides its own side: that is the outline, and it is fuzzy
      float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb, vec3(1.)) + .01), 0., 1.);
      totalEmissiveRadiance += mix(vInk, vec3(1.), .15) * rim * rim * (1. - .8 * smoothstep(.6, 1., side)) * (.2 + 1.4 * fibre) * (.06 + .5 * lit) * near;
      float press = clamp(-vLook.w, 0., 1.);               // on its last way to the cloth the felt takes the flat colour of the print, so that the change is not seen
      reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, vInk * ${PRINTED}, press); reflectedLight.indirectDiffuse *= 1. - press; totalEmissiveRadiance *= 1. - press;
      diffuseColor.a = turned && vLook.z > 0. ? mix(smoothstep(.05, .6, facing + (fibre - .5) * .9), 1., smoothstep(.8, .97, vLook.z)) : 1.;`);
  };
  return felt;
});
/** One felt letter to place by hand, in the ink of the heap; null when the face has no such letter. */
export function letterMesh(c, face, size, depth = THICK * size) {
  const g = solid(c, face, depth / size, min(ROUND, .1 / size)); if (!g) return null;
  const m = new THREE.Mesh(g, material()); m.scale.setScalar(size); m.castShadow = m.receiveShadow = true; return m;
}

// ---- paths ----
/** The baked heap as letters: p is the place over the floor, tile its square in the shade texture (from 1), tone its own darkness. */
export const readHeap = (list, first = 1) => list.map(([c, x, y, z, a, b, d, size, dark], i) => ({ c, face: "iron", p: new THREE.Vector3(x, y, z).divideScalar(1000), q: new THREE.Quaternion(a / 1000, b / 1000, d / 1000, Math.sqrt(max(0, 1 - (a * a + b * b + d * d) / 1e6))), size: size / 1000, tile: first + i, tone: .84 + .3 * (((first + i) * .618) % 1), dark }));
/** A letter on its way at k from 0 to 1: out of the heap, up in an arc, then pressed on. x, y are its middle; it ends exactly on "to". */
export function flight(from, to, k) {
  const go = 1 - (1 - min(1, k / .82)) ** 1.6, press = clamp((k - .72) / .28) ** 2, far = hypot(to.x - from.x, to.y - from.y);
  return { x: mix(from.x, to.x, go), y: mix(from.y, to.y, go) + (.3 + .1 * far) * Math.sin(PI * min(1, k / .82)), z: mix(mix(from.z, to.z + .8, ease(k / .6)), to.z, press), size: mix(mix(from.size, to.size * 1.5, go), to.size, press), thin: 1 - .8 * press, press, turn: ease(k / .8) };
}
const still = () => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }), tmp = new THREE.Vector3(), centre = (l, out = new THREE.Vector3()) => out.set(0, MID * l.size, 0).applyQuaternion(l.q).add(l.p), place = (l, x, y, z) => l.p.set(0, -MID * l.size, 0).applyQuaternion(l.q).add(tmp.set(x, y, z));

// ---- the letters of one floor, one instanced mesh for each character ----
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), q2 = new THREE.Quaternion();
class Crowd {
  constructor(parent) { this.group = new THREE.Group(); this.pools = new Map(); parent.add(this.group); }
  pool(l) {
    const key = l.face + l.c, old = this.pools.get(key); if (old && old.count < old.room) return old;
    const g = solid(l.c, l.face), room = old ? old.room * 2 : 8; if (!g) return null;
    const own = new THREE.BufferGeometry().setIndex(g.index); for (const [n, a] of Object.entries(g.attributes)) own.setAttribute(n, a); own.setAttribute("look", new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3));
    const m = new THREE.InstancedMesh(own, material(), room); m.room = room; m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); own.attributes.look.array.set(old.geometry.attributes.look.array); m.count = old.count; this.group.remove(old); old.dispose(); }
    this.group.add(m); this.pools.set(key, m); return m;
  }
  show(letters) {
    for (const m of this.pools.values()) m.count = 0;
    for (const l of letters) {
      const m = this.pool(l); if (!m) continue; const s = l.sway; P.copy(l.p); Q.copy(l.q); if (s) { P.x += s.x; P.y += s.y; Q.premultiply(q2.setFromAxisAngle(Z, s.r)); }
      m.setMatrixAt(m.count, M.compose(P, Q, S.set(l.size * (l.wide ?? 1), l.size, l.size * (l.thin ?? 1)))); m.geometry.attributes.look.setXYZ(m.count++, l.tile ?? -(l.press ?? 0), l.tone ?? 1, (l.tone ?? 0) * 7);
    }
    for (const m of this.pools.values()) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.geometry.attributes.look.needsUpdate = true; }
  }
}

export class Letters {
  constructor({ scene, ink }) {
    Object.assign(this, { scene, floors: [], quiet: [], heap: [], front: [], loose: [], flying: [], waves: [], cam: 0, w: 14.4, h: 9 }); this.crowd = new Crowd(scene); this.setInk(ink);
    if (typeof window !== "undefined") (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => this.engine().catch((e) => console.warn("letters fall without physics:", e.message)));
  }
  /** w, h: the window in units. floors: the y of each stop's floor; the first is alive, the others are quiet copies. */
  view({ w, h, phone = false, floors = [-h / 2] }) {
    Object.assign(this, { w, h, floors }); const sets = phone ? baked.phone : baked.wide;
    if (this.phone !== phone) { this.phone = phone; this.sets = sets.map((s, i) => readHeap(s, 1 + (i ? sets[0].length : 0))); this.paintShade(); this.loose = []; this.world?.free(); this.world = null; if (this.R) this.build(); }
    const back = 1 + 3.2 / this.far(), span = phone ? 3.8 : 14, room = max(0, span - w / 2 * back), seen = (l, dx) => Math.abs(l.p.x + dx) < w / 2 * back + l.size * .7;
    this.heap = this.sets[0].filter((l) => seen(l, 0)); this.front = this.heap.filter((l) => l.p.z > 0); this.crowd.group.position.y = floors[0];
    floors.slice(1).forEach((y, i) => { const c = this.quiet[i] ??= new Crowd(this.scene), dx = [room, -room, room / 2, -room / 2][i % 4]; c.group.position.set(dx, y, 0); c.show(this.sets[(i + 1) % this.sets.length].filter((l) => seen(l, dx))); });
    for (const c of this.quiet.splice(floors.length - 1)) this.scene.remove(c.group);
    this.dirty = true; this.step(0, this.cam);
  }
  far() { return this.h / 2 / Math.tan(PI / 18); }             // from the camera to z = 0
  paintShade() {
    const n = SHADE.cells, wide = ACROSS * n, d = new Uint8Array(wide * 128).fill(255);
    for (const l of this.sets.flat()) for (let k = 0; k < n * n && l.dark; k++) d[((l.tile / ACROSS | 0) * n + (k / n | 0)) * wide + l.tile % ACROSS * n + k % n] = (l.dark.charCodeAt(k) - 48) * 255 / 63;
    shade.value?.dispose(); shade.value = new THREE.DataTexture(d, wide, 128, THREE.RedFormat); shade.value.magFilter = shade.value.minFilter = THREE.LinearFilter; shade.value.needsUpdate = true;
  }
  /** The height of the front heap at x, over its floor. */
  top(x) { let y = .4; for (const l of this.front) if (Math.abs(centre(l, tmp).x - x) < .4 * l.size) y = max(y, tmp.y + .3 * l.size); return y; }

  /** How far under the first floor the floor below this point is: 0 on the living one. */
  under(y) { return max(...this.floors.filter((f) => f < y), min(...this.floors)) - this.floors[0]; }
  /** delay in milliseconds. to.wide, if given: how wide the cloth shows a letter against its height there (1 on a flat shirt). */
  fly({ c, face = "iron", to, delay = 0, onLand }) {
    const at = typeof to === "function" ? to : () => to, t = at(), x = t.x + (random() - .5) * 1.2, size = t.size * 1.5, low = this.under(t.y);
    this.flying.push({ c, face, at, onLand, t: -delay / 1000, size: 0, tone: 1, p: new THREE.Vector3(), q: new THREE.Quaternion(), from: { x, y: low + (low ? 1.7 : this.top(x)) - size * .45, z: 1.2, size, q: spin(random() - .5, random() - .5, (random() - .5) * 3) } });
  }
  /** many: a whole line goes at once; it has to be out of the way before the next one lands. */
  peel({ c, face = "iron", at, many }) {
    if (fonts[face] && !outline(c, face)) return;                              // our felt letters have no Hindi and no emoji: nothing to fall
    const y = at.y - this.floors[0];
    this.loose.push({ c, face, low: this.under(at.y), mode: "off", t: 0, off: many ? .05 + random() * .06 : .12 + random() * .1, at: { ...at, y }, size: at.size, tone: .9 + random() * .2, p: new THREE.Vector3(at.x, y, at.z), q: spin(0, 0, at.rz ?? 0), v: [(random() - .5) * 3, many ? -3 - random() * 3 : random() * 1.2, .5 + random()], w: [.5 + random() * 2.5, (random() - .5) * 4, (random() - .5) * 8] });
    const up = this.loose.filter((l) => l.mode !== "sink");     // at most CAP lie loose, the oldest sinks away
    for (const l of up.slice(0, max(0, up.length - CAP))) { if (l.body) this.world.removeRigidBody(l.body); Object.assign(l, { body: null, mode: "sink", t: 0, was: l.size }); }
  }
  /** x, y: the pointer at z = 0; vx, vy: how far it went since the last call, all in units. */
  poke(x, y, vx, vy) {
    const way = hypot(vx, vy); if (!way) return; const k = 40 * min(1, .3 / way), far = this.far();
    for (const l of [...this.front, ...this.loose]) {
      const see = (far - l.p.z) / far, c = centre(l, tmp), dx = c.x - x * see, dy = c.y + this.floors[0] - ((y - this.cam) * see + this.cam), near = 1 - hypot(dx, dy) / (l.size * .55 + .35); if (near <= 0) continue;
      if (l.mode === "body") { const m = l.body.mass() * near * k * .25; l.body.applyImpulse({ x: vx * m, y: max(0, vy) * m, z: 0 }, true); l.body.applyTorqueImpulse({ x: 0, y: 0, z: (dx * vy - dy * vx) * m * .1 }, true); }
      else if (!l.mode || l.mode === "rest") { const s = l.sway ??= still(); s.vx += vx * k * near * .2; s.vy += vy * k * near * .2; s.vr += (dx * vy - dy * vx) * k * near * .1; }
    }
  }
  setInk(hex, from) {
    if (!from) { this.waves = []; wave.inkBase.value.set(hex); }
    else { if (this.waves.length === 3) wave.inkBase.value.copy(this.waves.shift().ink); this.waves.push({ ink: new THREE.Color(hex), x: from.x, y: from.y, t: 0, far: hypot(this.w / 2 + Math.abs(from.x), this.h / 2 + Math.abs(from.y - this.cam)) * 1.13 + .5 }); }
    this.spread(0);
  }
  spread(dt) {
    for (const v of this.waves) {
      const was = v.far * v.t / SPREAD, now = v.far * (v.t += dt) / SPREAD;
      for (const l of this.front) { const c = centre(l, tmp), x = c.x - v.x, y = c.y + this.floors[0] - v.y, d = hypot(x, y) || 1; if (d > was && d <= now) { const s = l.sway ??= still(); s.vx += x / d * 1.4; s.vy += y / d * 1.4 + .8; s.vr += random() - .5; } }   // each letter gives a little as the colour reaches it
    }
    while (this.waves[0]?.t >= SPREAD) wave.inkBase.value.copy(this.waves.shift().ink);
    for (let i = 0; i < 3; i++) { const v = this.waves[i]; if (v) wave.waveInk.value[i].copy(v.ink); wave.waveAt.value[i].set(v?.x ?? 0, v?.y ?? 0, v ? v.far * v.t / SPREAD : -1e3); }
  }

  /** The physics engine comes when the page is idle; until then letters fall on a plain arc. */
  async engine() { const R = await import("@dimforge/rapier3d-compat"); await R.init(); this.R = R; if (this.sets && !this.world) this.build(); }
  build() {
    const R = this.R, w = this.world = new R.World({ x: 0, y: -32, z: 0 }); w.numSolverIterations = 2; const wall = (y, z, b, c) => w.createCollider(R.ColliderDesc.cuboid(40, b, c).setTranslation(0, y, z).setFriction(.3));
    wall(-.46, 0, .5, 6); wall(5, -.8, 12, 1); wall(5, 3.3, 12, 1);   // the floor, and two panes that keep the heap in front of the people
    for (const l of [...this.sets[0].filter((l) => l.p.z > 0), ...this.loose.filter((l) => l.mode === "rest")]) this.stand(l);
    w.step();                                                   // the first step sorts the whole heap: now, while the page is idle
  }
  stand(l) { const b = this.world.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(l.p.x, l.p.y, l.p.z).setRotation(l.q)); for (const c of colliders(this.R, l)) this.world.createCollider(c, b); if (l.mode) l.body = b; }
  tumble(l) {
    l.t = 0; const [vx, vy, vz] = l.v, [x, y, z] = l.w;
    if (this.world && !l.low) {
      l.mode = "body"; l.age = 0; l.body = this.world.createRigidBody(this.R.RigidBodyDesc.dynamic().setTranslation(l.p.x, l.p.y, l.p.z).setRotation(l.q).setLinvel(vx, vy, vz).setAngvel({ x, y, z }).setLinearDamping(.3).setAngularDamping(1.5));
      for (const c of colliders(this.R, l, 7)) this.world.createCollider(c, l.body);   // the seven largest boxes are enough for a small letter
    } else { const c = l.c0 = centre(l), land = min(c.y, l.low ? l.low + 1.5 : this.top(c.x) + .1 * l.size); l.mode = "fall"; l.T = (vy + Math.sqrt(vy * vy + 64 * (c.y - land))) / 32; l.end = spin(-.35 + random() * .3, (random() - .5) * .5, z * .2); }
  }
  /** dt in seconds, cameraY to leave out floors that are not in view. True while anything moves. */
  step(dt, cameraY = this.cam) {
    this.cam = cameraY; const real = dt; dt = min(dt, 1 / 30); let move = this.dirty || this.waves.length > 0; this.dirty = false;
    if (this.waves.length) this.spread(real);
    for (const [i, c] of [this.crowd, ...this.quiet].entries()) c.group.visible = Math.abs(this.floors[i] + 2.4 - cameraY) < this.h / 2 * 1.15 + 3;

    if (this.flying.length || this.loose.some((l) => l.low)) this.crowd.group.visible = true;
    for (const l of this.flying) {
      l.t += real; move = true; if (l.t < 0) continue;
      const to = l.at(), rz = to.rz ?? 0, up = MID * to.size, a = flight(l.from, { x: to.x - Math.sin(rz) * up, y: to.y - this.floors[0] + Math.cos(rz) * up, z: to.z, size: to.size }, min(1, l.t / FLY));
      l.size = a.size; l.thin = a.thin; l.press = a.press; l.wide = mix(1, to.wide ?? 1, a.press); l.q.copy(l.from.q).slerp(q2.setFromAxisAngle(Z, rz), a.turn); place(l, a.x, a.y, a.z);
    }
    const landed = this.flying.filter((l) => l.t >= FLY); if (landed.length) this.flying = this.flying.filter((l) => l.t < FLY);

    if (this.loose.some((l) => l.mode === "body" && !l.body.isSleeping())) { 
      for (const l of this.loose) if (l.mode === "body" && (l.age += dt) < 1.2) { const v = l.body.angvel(), n = tmp.copy(Z).applyQuaternion(l.q), k = 45 * dt; l.body.setAngvel({ x: v.x + n.y * k, y: v.y - n.x * k, z: v.z }, false); }   // while it falls a letter turns its face to us, so that the heap can be read
      this.world.timestep = max(dt, 1e-3); this.world.step(); move = true;
    }
    for (const l of this.loose) {
      if (l.mode === "rest") continue; if (l.mode === "body") {
        if (!l.body.isSleeping()) { l.p.copy(l.body.translation()); l.q.copy(l.body.rotation()); }
        if (l.p.y > 1.6 && (l.age > 2 || l.body.isSleeping())) { this.world.removeRigidBody(l.body); Object.assign(l, { body: null, mode: "sink", t: 0, was: l.size }); } else continue;   // one that came to rest on top of a tall letter would hide a chest
      }
      move = true; l.t += dt;
      if (l.mode === "off") {                                   // the top edge comes first
        const k = min(1, l.t / l.off), a = l.at, up = MID * a.size, rz = a.rz ?? 0; l.size = a.size * mix(1, GROW, ease(k)); l.thin = .2 + .8 * k; l.press = 1 - k; l.wide = mix(a.wide ?? 1, 1, k); l.q.setFromAxisAngle(Z, rz).multiply(q2.setFromAxisAngle(tmp.set(1, 0, 0), .7 * k * k)); place(l, a.x - Math.sin(rz) * up, a.y + Math.cos(rz) * up + .25 * k, mix(a.z, 1.1, k * k)); if (k === 1) this.tumble(l);
      } else if (l.mode === "fall") {
        const t = min(l.t, l.T), [vx, vy] = l.v; l.q.copy(l.end).multiply(q2.setFromAxisAngle(tmp.set(...l.w).normalize(), 5 * (1 - t / l.T))); place(l, l.c0.x + vx * t * .4, l.c0.y + vy * t - 16 * t * t, l.c0.z); if (t === l.T) { if (l.low) Object.assign(l, { mode: "sink", t: 0, was: l.size }); else { l.mode = "rest"; if (this.world) this.stand(l); } }   // the copies on the other floors swallow it
      } else { const k = min(1, l.t / .5); l.p.y -= dt * k; l.size = l.was * (1 - k * k); }
    }
    this.loose = this.loose.filter((l) => l.mode !== "sink" || l.t < .5);
    for (const l of [...this.front, ...this.loose]) {
      const s = l.sway; if (!s) continue; move = true;
      for (const [a, v, far] of [["x", "vx", .16], ["y", "vy", .12], ["r", "vr", .12]]) { s[v] += (-s[a] * 190 - s[v] * 15) * dt; s[a] = max(-far, min(far, s[a] + s[v] * dt)); }
      if (hypot(s.x, s.y, s.r) < 2e-3 && hypot(s.vx, s.vy, s.vr) < .02) l.sway = null;
    }
    if (move) this.crowd.show([...this.heap, ...this.loose, ...this.flying.filter((l) => l.t >= 0)]);
    for (const l of landed) l.onLand?.();
    return move;
  }
}
