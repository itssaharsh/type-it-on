// The big cloth. A rope snaps tight at everybody's collarbones and one cloth, dyed with the design, shoots up out of the heap, pegged to it;
// behind it something goes on; then the pegs snap off from left to right and it drops back.
// const c = new Curtain({ scene, stage, ink }); c.view({ rope, foot, phone, torso }); await c.up({ repeat: { map, size }, cloth, ink, wait }); await c.down();
// c.poke(x, force); c.step(dt); c.on("snap" | "peg" | "rustle", ({ x, force }) => {}). Units are the stage's (100 CSS px).
// Time comes only from step(dt) and chance only from one seeded generator, so a film made picture by picture is the same every time.
import * as THREE from "three";
import { peg } from "./shop.js";
import { letterMesh } from "./letters.js";

const { sqrt, hypot, min, max, abs, sin, cos, PI, round, floor, exp } = Math, ease = (k) => (k = min(1, max(0, k))) * k * (3 - 2 * k);
// Thrown up under this gravity the cloth is at rest when it reaches the rope after .35 s, and it falls out of sight in as long.
export const STEP = 1 / 120, G = 68;
const ROUNDS = 4, SHEAR = .35, BEND = .1, AIR = 5, DRAG = .5, SLACK = 1.07, SNAP = .011, HAUL = .16;

// Two points go to their distance r, each by what it weighs (w) and k of the way. No root: near r, r² / (d² + r²) - ½ is the same step, and the rounds do the rest.
function link(p, w, a, b, r, k) { const wa = w[a], wb = w[b]; if (!(wa + wb)) return; const A = a * 3, B = b * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], f = k * (1 - 2 * r * r / (x * x + y * y + z * z + r * r)) / (wa + wb); p[A] += x * f * wa; p[A + 1] += y * f * wa; p[A + 2] += z * f * wa; p[B] -= x * f * wb; p[B + 1] -= y * f * wb; p[B + 2] -= z * f * wb; }
function taut(p, A, B, rr) { const x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], f = .5 - rr / (x * x + y * y + z * z + rr); p[A] += x * f; p[A + 1] += y * f; p[A + 2] += z * f; p[B] -= x * f; p[B + 1] -= y * f; p[B + 2] -= z * f; }

/** The solver: nx x ny points dx, dy apart, position based, one fixed step at a time. A peg holds three neighbours in a pinch, so there is more cloth than rope.
 *  Every point is tied to the nearest held points left and right of it by the cloth that lies between them: however fast the rope goes, nothing stretches. */
export class Cloth {
  constructor({ nx, ny, dx, dy, pegs }) {
    const n = nx * ny; Object.assign(this, { nx, ny, dx, dy, pegs, n, p: new Float64Array(n * 3), was: new Float64Array(n * 3), v: new Float64Array(n * 3), w: new Float64Array(n).fill(1), at: new Float64Array(pegs.length * 3), holds: pegs.map(() => true), grip: new Float64Array(pegs.length).fill(1), lie: new Float64Array(pegs.length * 6), tie: new Int16Array(nx * 2), reach: new Float64Array(n), pokes: [], floor: -1e9, back: -1e9, wind: 0, t: 0, still: 0 });
    for (let c = 0; c < nx; c++) for (let j = 0; j < ny; j++) this.reach[c * ny + j] = hypot(c * dx, j * dy); this.hold();
  }
  /** After a peg bites or lets go: which points are held, and the held columns each column is tied to. */
  hold() {
    const { nx, pegs, holds, w, tie } = this, held = new Uint8Array(nx); this.still = 0;
    pegs.forEach((c, k) => { if (holds[k]) for (let i = max(0, c - 1); i <= min(nx - 1, c + 1); i++) held[i] = 1; });
    for (let i = 0, l = -1; i < nx; i++) { if (held[i]) l = i; tie[i * 2] = l; w[i] = held[i] ? 0 : 1; }
    for (let i = nx - 1, r = -1; i >= 0; i--) { if (held[i]) r = i; tie[i * 2 + 1] = r; }
  }
  /** The held points go where their pegs are. A peg that has just bitten starts with the cloth as it lay (lie) and gathers its pinch as grip goes to 1. */
  pin() { const { p, nx, dx, at, pegs, holds, grip, lie } = this; pegs.forEach((c, k) => { if (holds[k]) for (let s = -1; s <= 1; s++) if (c + s >= 0 && c + s < nx) { const o = (c + s) * 3, g = grip[k], l = k * 6 + (s > 0 ? 3 : 0), far = s ? 1 - g : 0; p[o] = at[k * 3] + s * dx * .3 * g + lie[l] * far; p[o + 1] = at[k * 3 + 1] + lie[l + 1] * far; p[o + 2] = at[k * 3 + 2] + (s ? lie[l + 2] * far : dx * .55 * g); } }); }
  /** Peg k bites the cloth where it is now. */
  take(k) { const { p, pegs, nx, at, lie } = this, c = pegs[k] * 3; for (let s = -1; s <= 1; s++) for (let q = 0; q < 3; q++) if (s) lie[k * 6 + (s > 0 ? 3 : 0) + q] = p[min(nx - 1, max(0, pegs[k] + s)) * 3 + q] - p[c + q]; else at[k * 3 + q] = p[c + q]; this.grip[k] = 0; this.holds[k] = true; this.hold(); }
  /** Lays it out as it hangs from the pegs at "at": every row the same pleats, exactly as long as the cloth is, so that it starts without a jolt. */
  lay() {
    const { nx, ny, dx, dy, pegs, p } = this, col = new Float64Array(nx * 3); this.holds.fill(true); this.grip.fill(1); this.hold(); this.pin(); col.set(p.subarray(0, nx * 3));
    for (let k = 0; k + 1 < pegs.length; k++) {
      const a = pegs[k] + 1, b = pegs[k + 1] - 1, n = b - a, wide = col[b * 3] - col[a * 3], bend = (s) => sin(2 * PI * (s + .5) / n), run = (th) => { let x = 0; for (let s = 0; s < n; s++) x += cos(th * bend(s)); return x * dx; };
      let lo = 0, hi = 1.5; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (run(mid) > wide) lo = mid; else hi = mid; }
      for (let s = 0, x = col[a * 3], z = col[a * 3 + 2]; s < n - 1; s++) { x += dx * cos(lo * bend(s)); z -= dx * sin(lo * bend(s)); col.set([x, col[a * 3 + 1] + (col[b * 3 + 1] - col[a * 3 + 1]) * (s + 1) / n, z], (a + s + 1) * 3); }
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = (j * nx + i) * 3; p[o] = col[i * 3]; p[o + 1] = col[i * 3 + 1] - j * dy; p[o + 2] = col[i * 3 + 2]; }
    this.was.set(p); this.v.fill(0); this.still = 0;
  }
  /** One step of 1 / 120 s. False once it has come to rest. */
  step() {
    const { p, was, v, w, n, nx, ny, dx, dy, tie, reach, at } = this, h = STEP, diag = hypot(dx, dy); was.set(p); this.t += h;
    // Below the floor the heap of letters takes it: it sinks in a little and is held.
    for (let i = 0, o = 0; i < n; i++, o += 3) if (w[i]) { v[o + 1] -= G * h; if (p[o + 1] < this.floor) { v[o + 1] += (this.floor - p[o + 1]) * 500 * h; v[o] *= .8; v[o + 1] *= .8; v[o + 2] *= .8; } p[o] += v[o] * h; p[o + 1] += v[o + 1] * h; p[o + 2] += v[o + 2] * h; }
    this.pin();
    // The soft ones first, the ones that must hold last.
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; if (i + 1 < nx && j + 1 < ny) { link(p, w, a, a + nx + 1, diag, SHEAR); link(p, w, a + 1, a + nx, diag, SHEAR); } if (i + 2 < nx) link(p, w, a, a + 2, 2 * dx, BEND); if (j + 2 < ny) link(p, w, a, a + 2 * nx, 2 * dy, BEND); }
    const top = at[1], left = at[0], wide = (at[at.length - 3] - left) / (nx - 1) || 1;
    for (let round = 0; round < ROUNDS; round++) {
      if (!round) for (const q of this.pokes) { const i0 = max(0, floor((q.x - q.r - left) / wide) - 3), i1 = min(nx - 1, i0 + floor(2 * q.r / wide) + 7), j0 = max(0, floor((top - q.y - q.r) / dy) - 3), j1 = min(ny - 1, j0 + floor(2 * q.r / dy) + 7); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = (j * nx + i) * 3, s = 1 - ((p[o] - q.x) ** 2 + (p[o + 1] - q.y) ** 2) / (q.r * q.r); if (s > 0 && w[j * nx + i]) { const z = this.back + q.h * s * s; if (p[o + 2] < z) p[o + 2] += (z - p[o + 2]) * .5; } } }
      for (let i = 0, o = 2; i < n; i++, o += 3) if (w[i] && p[o] < this.back) p[o] += (this.back - p[o]) * .5;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; if (!w[a]) continue; for (let s = 0; s < 2; s++) { const c = tie[i * 2 + s]; if (c < 0 || (s && c === tie[i * 2])) continue; const o = a * 3, C = c * 3, x = p[o] - p[C], y = p[o + 1] - p[C + 1], z = p[o + 2] - p[C + 2], far = reach[abs(i - c) * ny + j], d = x * x + y * y + z * z; if (d > far * far) { const f = 2 * far * far / (d + far * far); p[o] = p[C] + x * f; p[o + 1] = p[C + 1] + y * f; p[o + 2] = p[C + 2] + z * f; } } }
      for (let i = 0; i < nx; i++) link(p, w, i, nx + i, dy, 1); for (let a = nx * 3, end = (n - nx) * 3; a < end; a += 3) taut(p, a, a + nx * 3, dy * dy);
      for (let i = 0; i + 1 < nx; i++) link(p, w, i, i + 1, dx, 1); for (let j = 1; j < ny; j++) if (round % 2) for (let a = (j * nx + nx - 2) * 3, end = j * nx * 3; a >= end; a -= 3) taut(p, a, a + 3, dx * dx); else for (let a = j * nx * 3, end = a + (nx - 1) * 3; a < end; a += 3) taut(p, a, a + 3, dx * dx);
    }
    // What is still more than 2 % too long gives way: a thread from its upper end down, a row to both sides, from the left and from the right; the top edge, which the pegs hold, more often. Three times, as each undoes a little of the other.
    const tall = (1.02 * dy) ** 2, long = (1.02 * dx) ** 2;
    for (let again = 0; again < 3; again++) {
      for (let a = 0, end = (n - nx) * 3; a < end; a += 3) { const b = a + nx * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = x * x + y * y + z * z; if (d > tall) { const f = sqrt(tall / d); p[b] = p[a] + x * f; p[b + 1] = p[a + 1] + y * f; p[b + 2] = p[a + 2] + z * f; } }
      for (let j = 0; j < ny; j++) for (let pass = j ? 2 : 4; pass--;) for (let i = 1, to = pass & 1 ? 3 : -3, a = (j * nx + (to > 0 ? 0 : nx - 1)) * 3; i < nx; i++, a += to) {
        const b = a + to, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = x * x + y * y + z * z; if (d <= long) continue;
        const wa = w[a / 3], wb = w[b / 3]; if (!(wa + wb)) continue; const f = (1 - sqrt(long / d)) / (wa + wb), fa = f * wa, fb = f * wb; p[a] += x * fa; p[a + 1] += y * fa; p[a + 2] += z * fa; p[b] -= x * fb; p[b + 1] -= y * fb; p[b + 2] -= z * fb;
      }
    }
    // Air holds the cloth back where it moves broadside on, towards us or away, and hardly at all along itself: it falls fast and does not flap.
    let fast = 0; const kz = exp(-AIR * h), kt = 1 - DRAG * h, blows = this.wind;
    for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o += 3) {
      const x = (p[o] - was[o]) / h * kt, y = (p[o + 1] - was[o + 1]) / h * kt, blow = blows ? blows * (sin(this.t * 1.3 + i * .21) + sin(this.t * 2.17 - i * .13 + j * .2)) : 0, z = blow + ((p[o + 2] - was[o + 2]) / h - blow) * kz;
      v[o] = x; v[o + 1] = y; v[o + 2] = z; if (w[j * nx + i]) fast = max(fast, x * x + y * y + z * z);
    }
    this.still = fast < 1e-3 && !this.pokes.length && !this.wind ? this.still + 1 : 0; return this.still < 30;
  }
  /** The longest stretch of a thread, 0 for none: for the test. */
  stretch() { const { p, nx, ny, dx, dy } = this, far = (a, b) => hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); let most = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; if (i + 1 < nx && this.w[a] + this.w[a + 1]) most = max(most, far(a, a + 1) / dx - 1); if (j + 1 < ny) most = max(most, far(a, a + nx) / dy - 1); } return most; }
}

// ---- What is seen -------------------------------------------------------------------------------------------------
const BIG = 1.3;                                               // the design on the big cloth against the same design on a shirt
// The cloth between the solver's points: a smooth surface through them, with its slope for the light.
const HANG = `
uniform sampler2D grid; uniform vec2 inches; uniform float middle; varying vec2 vFlat; varying float vSky; vec3 hungAt, hungTo;
vec4 knot(ivec2 c) { ivec2 n = textureSize(grid, 0) - 1, q = clamp(c, ivec2(0), n); vec4 k = texelFetch(grid, q, 0); return c == q ? k : 2. * k - texelFetch(grid, clamp(2 * q - c, ivec2(0), n), 0); }
vec4 share(float t) { float s = 1. - t; return vec4(s * s * s, 3. * t * t * t - 6. * t * t + 4., 3. * s * s * s - 6. * s * s + 4., t * t * t) / 6.; }
vec4 slope(float t) { float s = 1. - t; return vec4(-s * s, 3. * t * t - 4. * t, 4. * s - 3. * s * s, t * t) / 2.; }
void hang() {
  vec2 f = fract(position.xy); ivec2 o = ivec2(floor(position.xy)) - 1; vec4 wx = share(f.x), wy = share(f.y), sx = slope(f.x), sy = slope(f.y), at = vec4(0.), right = vec4(0.), down = vec4(0.);
  for (int j = 0; j < 4; j++) { vec4 a = vec4(0.), b = vec4(0.); for (int i = 0; i < 4; i++) { vec4 k = knot(o + ivec2(i, j)); a += k * wx[i]; b += k * sx[i]; } at += a * wy[j]; right += b * wy[j]; down += a * sy[j]; }
  hungAt = at.xyz; hungTo = normalize(cross(down.xyz, right.xyz)); vSky = at.w; vFlat = vec2(position.x - middle, position.y) * inches;
}`;
const VERTEX = [["#include <common>", "#include <common>" + HANG], ["#include <beginnormal_vertex>", "hang(); vec3 objectNormal = hungTo;"], ["#include <begin_vertex>", "vec3 transformed = hungAt;"],
  // The inside must look for its shadow on the side we see.
  ["#include <shadowmap_vertex>", "if (dot(transformedNormal, mvPosition.xyz) > 0.) transformedNormal = -transformedNormal;\n#include <shadowmap_vertex>"]];
const SHADE = [["#include <common>", "#include <common>" + HANG], ["#include <begin_vertex>", "hang(); vec3 transformed = hungAt;"]];
// Dyed, lit and shaded as the pieces of clothes.js are: matte, the folds dim and light each other, the print pale on the back.
const FRAGMENT = [["#include <common>", `#include <common>
varying vec2 vFlat; varying float vSky; uniform sampler2D dyeMap, dyeWas; uniform vec2 dyeSize, dyeSizeWas, dyeOn; uniform vec3 ink, inkWas, cloth, clothWas; uniform float soak, tall;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
vec3 dyed(sampler2D map, vec2 size, float on, vec3 dye, vec3 base, float slub, float back) { vec2 c = vFlat / size, d = texture2D(map, vec2(c.x, -c.y)).rg * on * (1. - .7 * back); return mix(base * (1. + slub * .06), dye * mix(1., .42, d.g), clamp(d.r * (.95 + slub * .05), 0., 1.)); }`],
["#include <color_fragment>", `
float back = gl_FrontFacing ? 0. : 1., slub = noise(vFlat * vec2(.9, 9.)) + noise(vFlat * vec2(9., .9)) - 1.;
// A new design on a cloth that is up already soaks in from the middle of each motif.
float wet = soak >= 1. ? 1. : smoothstep(0., .1, soak * 1.35 - length(fract(vFlat / dyeSize) * 2. - 1.) * .62 - noise(vFlat * 2.5) * .3 - noise(vFlat * vec2(9., 14.)) * .16);
diffuseColor.rgb = mix(dyed(dyeWas, dyeSizeWas, dyeOn.y, inkWas, clothWas, slub, back), dyed(dyeMap, dyeSize, dyeOn.x, ink, cloth, slub, back), wet);
float hem = min(vFlat.y, tall - vFlat.y); diffuseColor.rgb *= 1. - .2 * (1. - smoothstep(.03, .09, abs(hem - .9))) * step(.3, fract(vFlat.x * 3.));`],
["#include <lights_lambert_pars_fragment>", THREE.ShaderChunk.lights_lambert_pars_fragment.replace("saturate( dot( geometryNormal, directLight.direction ) )", "saturate( ( dot( geometryNormal, directLight.direction ) + .1 ) / 1.1 )")],
["#include <aomap_fragment>", `float dim = vSky; reflectedLight.indirectDiffuse *= dim / (1. - diffuseColor.rgb * .85 * (1. - dim)); reflectedLight.directDiffuse *= mix(.45, 1., smoothstep(.1, .75, dim));
float away = 1. - saturate(dot(normal, normalize(vViewPosition))); reflectedLight.directDiffuse *= 1. + away * away * away * .5;`]];
const swap = (source, list) => list.reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error("three changed: " + a); return s.replace(a, () => b); }, source), tint = (c) => new THREE.Color(c?.value ?? c);
/** Nothing of it is seen below the heap's line. */
const sunk = (m, low) => { const was = m.onBeforeCompile; m.onBeforeCompile = (s, gl) => { was.call(m, s, gl); s.uniforms.low = low; s.vertexShader = swap(s.vertexShader, [["void main() {", "varying float vHigh; void main() {"], ["#include <project_vertex>", "#include <project_vertex>\nvHigh = (modelMatrix * vec4(transformed, 1.)).y;"]]); s.fragmentShader = swap(s.fragmentShader, [["void main() {", "varying float vHigh; uniform float low; void main() { if (vHigh < low) discard;"]]); }; return m; };
const twist = () => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"); x.fillStyle = "#e9dcc0"; x.fillRect(0, 0, 32, 32); x.strokeStyle = "#a08a62"; x.lineWidth = 5; for (const o of [-32, 0, 32]) { x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 32, 0); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
const RING = 9, LETTERS = "ABDEGKMNOQRSWXYZ&?";

export class Curtain {
  /** z: how far in front of the wall's zero it hangs; calm: () => true where nothing may move; seed: the same seed gives the same show. */
  constructor({ scene, stage, ink = "#d3190f", z = 1.15, calm, seed = 27 }) {
    Object.assign(this, { scene, stage, ink, z, state: "off", t: 0, spare: 0, drop: 0, dropV: 0, next: 0, count: 0, heard: {}, things: [], todo: [], hauls: [], covered: [], gone: [], low: { value: -1e9 } });
    this.calm = calm ?? (() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    this.rnd = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  on(name, fn) { (this.heard[name] ??= []).push(fn); return this; }
  say(name, x, force = 1) { for (const fn of this.heard[name] ?? []) fn({ x: x / this.k * 100 + this.stage.W / 2, force }); }
  setInk(ink) { this.ink = ink; }
  /** rope, foot: the y of the rope and of the line where the heap takes the cloth, torso: shoulder to hip, all in pixels of the window; faces: the x of everybody, if they do not stand evenly. Again after a resize. */
  view({ rope, foot, phone = false, torso, faces }) { const key = [rope, foot, phone, torso, faces, this.stage.W, this.stage.H].join(); if (key !== this.key) { this.key = key; this.px = { rope, foot, phone, torso, faces }; this.stale = true; } }
  /** Everything heavy, at the first use or after the window changed; call it when the page is idle to keep the first press light. */
  warm() {
    if (this.cloth && !this.stale) return; if (!this.px) throw new Error("Curtain: view() first"); this.clear(); this.stale = false;
    const { stage, z, px, low } = this, k = this.k = (stage.D - z) / stage.D, top = stage.at(0, px.rope, 0, z).y, foot = stage.at(0, px.foot, 0, z).y, half = stage.W / 200 * (px.phone ? 1.25 : 1.12), gaps = px.phone ? 9 : 14, per = px.phone ? 6 : 8, nx = gaps * per + 1, gap = 2 * half / gaps, dx = SLACK * gap / (per - 2 + .6 * SLACK), r = px.phone ? .022 : .035;
    const long = (top - foot) * .965, ny = max(8, round(long / (px.phone ? .15 : .158))) + 1, dy = long / (ny - 1), inch = px.torso / 20.5 * k / 100 * BIG, N = gaps * 4, cloth = this.cloth = new Cloth({ nx, ny, dx, dy, pegs: Array.from({ length: gaps + 1 }, (_, i) => i * per) }); cloth.back = z - .3;
    Object.assign(this, { top, foot, half, r, N, sag: px.phone ? .1 : .16, rise: top - foot + (px.phone ? .25 : .34), size: px.torso / 100 * k, xs: Float64Array.from({ length: N + 1 }, (_, i) => -half + 2 * half * i / N), ry: new Float64Array(N + 1), rvy: new Float64Array(N + 1), rz: new Float64Array(N + 1), rvz: new Float64Array(N + 1), Y: new Float64Array(N + 1), Z: new Float64Array(N + 1), Yw: new Float64Array(N + 1), Zw: new Float64Array(N + 1) }); low.value = foot; this.bottom = stage.at(0, stage.H, 0, z + 2).y;
    const group = this.group = new THREE.Group(), grid = this.grid = new THREE.DataTexture(new Float32Array(nx * ny * 4), nx, ny, THREE.RGBAFormat, THREE.FloatType), fx = 3, fy = 2, cols = (nx - 1) * fx + 1, rows = (ny - 1) * fy + 1, at = new Float32Array(cols * rows * 3), idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { at.set([i / fx, j / fy, 0], (j * cols + i) * 3); if (i + 1 < cols && j + 1 < rows) { const a = j * cols + i; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setIndex(idx);
    const u = this.u = { grid: { value: grid }, inches: { value: new THREE.Vector2(dx / inch, dy / inch) }, middle: { value: (nx - 1) / 2 }, tall: { value: long / inch }, soak: { value: 1 }, dyeOn: { value: new THREE.Vector2() } }; for (const n of ["dyeMap", "dyeWas"]) u[n] = { value: blank }; for (const n of ["dyeSize", "dyeSizeWas"]) u[n] = { value: new THREE.Vector2(1, 1) }; for (const n of ["ink", "inkWas", "cloth", "clothWas"]) u[n] = { value: new THREE.Color() };
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = swap(s.vertexShader, VERTEX); s.fragmentShader = swap(s.fragmentShader, FRAGMENT); }; m.customProgramCacheKey = () => "curtain";
    const sheet = this.sheet = new THREE.Mesh(g, sunk(m, low)), shade = sheet.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); shade.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = swap(s.vertexShader, SHADE); }; shade.customProgramCacheKey = () => "curtain shade"; sunk(shade, low);
    sheet.castShadow = sheet.receiveShadow = true; sheet.frustumCulled = false;
    // The rope: a tube whose rings follow the line.
    const n = (N + 1) * RING, rg = new THREE.BufferGeometry(), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ri = [], map = twist();
    for (let i = 0; i <= N; i++) for (let j = 0; j < RING; j++) { const a = j / (RING - 1) * 2 * PI, q = i * RING + j; nor.set([0, cos(a), sin(a)], q * 3); uv.set([i / N * 2 * half / (r * 6), j / (RING - 1) * 2], q * 2); if (i < N && j + 1 < RING) ri.push(q, q + 1, q + RING, q + 1, q + RING + 1, q + RING); }
    rg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); rg.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); rg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); rg.setIndex(ri);
    const line = this.line = new THREE.Mesh(rg, sunk(new THREE.MeshStandardMaterial({ map, roughness: .9 }), low)); line.castShadow = true; line.frustumCulled = false;
    const model = this.model = peg(), seen = new Set(); model.scale.setScalar(px.phone ? .08 : inch / BIG * 1.4); model.traverse((o) => { if (o.isMesh && !seen.has(o.material)) { seen.add(o.material); sunk(o.material, low); } });
    this.pegs = cloth.pegs.map(() => null); group.add(sheet, line); group.visible = false; this.scene.add(group);
  }
  clear() { if (!this.group) return; this.group.removeFromParent(); for (const o of [this.sheet, this.line]) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } this.model.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.sheet.customDepthMaterial.dispose(); this.grid.dispose(); this.cloth = this.group = null; this.things = []; this.hauls = []; this.todo = []; this.state = "off"; for (const r of [...this.covered.splice(0), ...this.gone.splice(0)]) r(); }
  /** Resolves when nobody can be seen below the rope. A cloth that is up or on its way down stays and takes the new design; pegs that let go bite again. */
  up({ repeat, cloth = "#fbf7ef", ink = this.ink, wait = false } = {}) {
    if (this.calm()) return Promise.resolve(); this.warm(); const { u } = this, fresh = this.state === "off";
    if (!fresh) { u.dyeWas.value = u.dyeMap.value; u.dyeSizeWas.value.copy(u.dyeSize.value); u.inkWas.value.copy(u.ink.value); u.clothWas.value.copy(u.cloth.value); u.dyeOn.value.y = u.dyeOn.value.x; }
    if (repeat) { const t = repeat.map; if (t.wrapS !== THREE.RepeatWrapping || t.wrapT !== THREE.RepeatWrapping) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; } t.colorSpace = THREE.NoColorSpace; u.dyeMap.value = t; u.dyeSize.value.set(...repeat.size); }
    u.dyeOn.value.x = repeat ? 1 : 0; u.ink.value.copy(tint(ink)); u.cloth.value.copy(tint(cloth)); u.soak.value = fresh ? 1 : 0; this.wait = wait; this.leave = false; this.todo = []; this.pull = null;
    if (fresh) {
      // Thrown: the rope and every thread start with the speed that gravity uses up exactly at the line, so they fly as one and arrive at rest.
      const c = this.cloth, v = this.dropV = (G * STEP + sqrt((G * STEP) ** 2 + 8 * G * this.rise)) / 2; this.drop = -this.rise; for (const a of [this.ry, this.rvy, this.rz, this.rvz]) a.fill(0); this.count = 0;
      this.hauls = []; this.place(); c.lay(); for (let i = 0; i < c.n; i++) c.v[i * 3 + 1] = v; c.pokes = []; c.floor = -1e9; this.pegs.forEach((_, k) => this.bite(k, 1));
      this.group.visible = this.sheet.visible = this.line.visible = true; this.draw(1);
    } else {
      const c = this.cloth; c.floor = -1e9; c.holds.forEach((on, k) => { if (!on) this.grab(k); });
      if (this.drop < 0) this.dropV = (G * STEP + sqrt((G * STEP) ** 2 - 8 * G * this.drop)) / 2;
      if (this.state === "there" && !this.hauls.length) return Promise.resolve();
    }
    this.state = "up"; return new Promise((r) => this.covered.push(r));
  }
  /** The pegs snap off from left to right, it falls; resolves when it is out of sight. */
  down() { if (this.state === "off") return Promise.resolve(); if (this.state === "up") this.leave = true; else if (this.state === "there") this.release(); return new Promise((r) => this.gone.push(r)); }
  release() { let n = 0; this.state = "down"; this.leave = false; this.pull = null; this.cloth.wind = 0; this.cloth.holds.forEach((on, k) => { if (on) this.todo.push([this.t + n++ * SNAP, () => this.snap(k)]); }); this.cut = this.t + n * SNAP + .03; }
  snap(k) {
    const { cloth, rnd, pegs } = this, i = k * 4, m = pegs[k]; cloth.holds[k] = false; cloth.hold(); pegs[k] = null; this.kick(this.xs[i], 3.5, .6, .5); this.say("peg", this.xs[i], 1);
    if (m) this.things.push({ m, v: [(rnd() - .4) * 3, 5 + rnd() * 4, .4 + rnd() * 1.1], spin: [(rnd() - .5) * 30, (rnd() - .5) * 12, (rnd() - .5) * 30], size: .3 });
  }
  /** A peg on the rope; it grows out of nothing when it bites a cloth that is up already. */
  bite(k, s) { const { rnd } = this, m = this.pegs[k] ??= this.model.clone(); m.userData.turn = [-.1, (rnd() - .5) * .5, (rnd() - .5) * .16]; m.userData.s = s; this.group.add(m); }
  /** Something pulls at the rope at x: it swings up or down and towards us, and the waves run along it. */
  kick(x, vy, vz, wide) { const { xs, rvy, rvz, N } = this; for (let i = 1; i < N; i++) { const k = exp(-(((xs[i] - x) / wide) ** 2)); rvy[i] += vy * k; rvz[i] += vz * k; } }
  /** A bulge from behind at window x: an elbow high up or a knee low down, unless "high" says where between rope (0) and foot (1). */
  poke(x, force = 1, high, run = 0) {
    if (this.state !== "there" || this.cloth.pokes.length > 3) return; const { rnd, size, cloth, top, foot } = this, X = (x - this.stage.W / 2) / 100 * this.k; high ??= rnd() < .6 ? .2 + rnd() * .25 : .6 + rnd() * .2;
    // Wider than a fold and deeper, or it reads as one more fold.
    cloth.pokes.push({ x: X, y: top - (top - foot) * high, r: size * (.55 + rnd() * .2), deep: .3 + size * .55 * force, age: 0, life: run ? 1.1 : .42 + rnd() * .3, h: 0, vx: run || (rnd() - .5) * size * .8, vy: (rnd() - .3) * size * (run ? .2 : .8) }); cloth.still = 0; this.say("rustle", X, force);
  }
  /** A peg lets go, the cloth hangs from its neighbours, and a new peg bites it back up. */
  slip(k) { this.snap(k); this.todo.push([this.t + .3 + this.rnd() * .25, () => { if (this.state === "there") this.grab(k); }]); }
  grab(k) { const c = this.cloth, o = c.pegs[k] * 3; this.hauls.push({ k, from: [c.p[o], c.p[o + 1], c.p[o + 2]], t: this.t }); c.take(k); this.bite(k, .01); }
  /** A letter of the heap, or a peg, flies over the top from behind and drops in front. */
  fling(x) {
    const { rnd, size, top, group } = this; let m = null, big = size * (.34 + rnd() * .16); try { if (rnd() < .7) m = letterMesh(LETTERS[floor(rnd() * LETTERS.length)], "iron", big); } catch { /* the page has not loaded that face: a peg flies */ }
    if (!m) { m = this.model.clone(); m.scale.multiplyScalar(1.25); big = size * .15; } m.position.set((x - this.stage.W / 2) / 100 * this.k, top - size * .5, this.z - .6); group.add(m);
    this.things.push({ m, v: [(rnd() - .5) * 2.4, sqrt(2 * G * size * (.95 + rnd() * .35)), 2.6 + rnd() * .5], spin: [(rnd() - .5) * 9, (rnd() - .5) * 7, (rnd() - .5) * 12], size: big }); this.say("rustle", m.position.x, .6);
  }
  /** What goes on behind it, never twice the same: elbows, knees, a pull at the rope, something thrown. */
  happen() {
    const { rnd, px, stage } = this, who = px.faces ?? [.125, .375, .625, .875].map((k) => k * stage.W), i = floor(rnd() * who.length), x = who[i], X = (x - stage.W / 2) / 100 * this.k, kind = [0, .7][this.count++] ?? rnd();   // first somebody's elbow, then something over the top
    if (kind < .3 || (kind >= .76 && !this.wait)) this.poke(x + (rnd() - .5) * px.torso * .9, .7 + rnd() * .5);
    else if (kind < .46) { const side = px.torso * (.4 + rnd() * .14), high = .22 + rnd() * .12; this.poke(x - side, .8, high); this.todo.push([this.t + .06 + rnd() * .09, () => this.poke(x + side, .8, high + .03)]); }
    else if (kind < .6) { this.pull = { x: X, f: this.size * (130 + rnd() * 70), until: this.t + .1 + rnd() * .08 }; this.say("snap", X, .5); }
    else if (kind < .76) this.fling((x + who[i ? i - 1 : min(1, who.length - 1)]) / 2 + (rnd() - .5) * px.torso * .3);
    else if (kind < .89) this.poke(x, 1, .45 + rnd() * .2, (rnd() < .5 ? -1 : 1) * this.half * (.45 + rnd() * .3));
    else { let k = 0; this.cloth.pegs.forEach((_, q) => { if (abs(this.xs[q * 4] - X) < abs(this.xs[k * 4] - X)) k = q; }); if (this.cloth.holds[k]) this.slip(k); }
    this.next = this.t + (this.wait ? .4 + rnd() * 1.1 : .11 + rnd() * .1);
  }
  /** Where the rope is now, and with it the pegs that hold. */
  place() {
    const { xs, ry, rz, Y, Z, N, half, cloth, r } = this;
    for (let i = 0; i <= N; i++) { const b = (xs[i] / half) ** 2; Y[i] = this.top + this.sag * b + this.drop + ry[i]; Z[i] = this.z + rz[i]; }
    cloth.pegs.forEach((_, k) => { const i = k * 4; cloth.at.set([xs[i], Y[i] - r * .6, Z[i] + r * .3], k * 3); });
    cloth.grip.fill(1); for (const h of this.hauls) { const a = cloth.grip[h.k] = ease((this.t - h.t) / HAUL), o = h.k * 3; for (let q = 0; q < 3; q++) cloth.at[o + q] = h.from[q] + (cloth.at[o + q] - h.from[q]) * a; }
  }
  /** dt in seconds, from the page's clock. True while something moves. */
  step(dt) {
    if (this.state === "off" && !this.things.length) return false;
    this.spare += min(dt, .05); while (this.spare >= STEP - 1e-9) { this.spare -= STEP; this.sub(); } this.draw(max(0, this.spare) / STEP); return this.state !== "off" || this.things.length > 0;
  }
  sub() {
    const { cloth, N, ry, rvy, rz, rvz, things, u } = this, h = STEP, on = this.state !== "off"; this.t += h; this.Yw.set(this.Y); this.Zw.set(this.Z);
    for (let i = this.todo.length - 1; i >= 0; i--) if (this.todo[i][0] <= this.t) this.todo.splice(i, 1)[0][1]();
    if (on) {
      if (this.state === "up" && this.drop < 0) { this.dropV -= G * h; this.drop += this.dropV * h; if (this.dropV <= 0 || this.drop >= 0) { this.drop = this.dropV = 0; this.kick(0, -5, 0, this.half * .8); } }
      if (this.state === "down" && this.t >= this.cut) { this.dropV -= G * h; this.drop += this.dropV * h; }
      // The rope is a string under tension that wants back to its line: a pull runs along it as a wave and dies.
      const c = (1.36 * N) ** 2; let was = 0, wasZ = 0;                 // a wave crosses the window in about half a second
      for (let i = 1; i < N; i++) { const a = c * (was - 2 * ry[i] + ry[i + 1]) - 900 * ry[i] - 9 * rvy[i], b = c * (wasZ - 2 * rz[i] + rz[i + 1]) - 500 * rz[i] - 8 * rvz[i]; was = ry[i]; wasZ = rz[i]; rvy[i] += a * h; rvz[i] += b * h; ry[i] += rvy[i] * h; rz[i] += rvz[i] * h; }
      if (this.pull) { this.kick(this.pull.x, -this.pull.f * h, -this.pull.f * .12 * h, this.size * .8); if (this.t > this.pull.until) this.pull = null; }
      this.hauls = this.hauls.filter((q) => this.t - q.t < HAUL); this.place();
      if (this.state === "up" && !this.drop && !this.hauls.length) { this.state = "there"; this.next = this.t + .05; cloth.wind = this.wait ? .5 : 0; this.say("snap", 0, 1); for (const r of this.covered.splice(0)) r(); if (this.leave) this.release(); }
      if (this.state === "there" && this.t >= this.next) this.happen();
      for (const q of cloth.pokes) { q.age += h; const k = q.age / q.life, out = k < .3 ? sin(k / .3 * PI / 2) : .5 + .5 * cos((k - .3) / .7 * PI); q.h = q.deep * out; q.x += q.vx * h; q.y += q.vy * h; } cloth.pokes = cloth.pokes.filter((q) => q.age < q.life);
      if (u.soak.value < 1) u.soak.value = min(1, u.soak.value + h / .3); for (const m of this.pegs) if (m && m.userData.s < 1) m.userData.s = min(1, m.userData.s + h / .05);
      if (this.sheet.visible) cloth.step();
      if (this.state === "down" && !cloth.holds.includes(true)) {
        let high = -1e9; for (let i = 1; i < cloth.n * 3; i += 3) high = max(high, cloth.p[i]);
        if (this.sheet.visible && high < this.foot - .05) { this.sheet.visible = false; for (const r of this.gone.splice(0)) r(); }
        if (!this.sheet.visible && this.drop < -this.rise) { this.state = "off"; this.line.visible = false; }
      }
    }
    for (let i = things.length - 1; i >= 0; i--) { const q = things[i], { position: at, rotation: turn } = q.m; q.v[1] -= G * h; at.set(at.x + q.v[0] * h, at.y + q.v[1] * h, at.z + q.v[2] * h); turn.set(turn.x + q.spin[0] * h, turn.y + q.spin[1] * h, turn.z + q.spin[2] * h); if (at.y < this.bottom - q.size && q.v[1] < 0) { q.m.removeFromParent(); things.splice(i, 1); } }
    if (!on && !things.length) this.group.visible = false;
  }
  /** k from 0 to 1: how far we are between the last step and this one, so that any screen shows it evenly. */
  draw(k) {
    const { cloth, grid, Y, Z, Yw, Zw, N, r, xs } = this, { p, was, n, nx, ny } = cloth, d = grid.image.data, back = 1 - k;
    if (this.sheet.visible) {
      for (let i = 0, o = 0, q = 0; i < n; i++, o += 3, q += 4) { d[q] = p[o] - (p[o] - was[o]) * back; d[q + 1] = p[o + 1] - (p[o + 1] - was[o + 1]) * back; d[q + 2] = p[o + 2] - (p[o + 2] - was[o + 2]) * back; }
      // How much sky each point sees over its neighbours in the row: the hollow of a fold is dim.
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = (j * nx + i) * 4, x = d[q], z = d[q + 2]; let l = 0, e = 0; for (let s = 1; s <= 4; s++) { if (i >= s) { const X = x - d[q - s * 4], H = d[q - s * 4 + 2] - z; if (H > 0) l = max(l, H / sqrt(X * X + H * H)); } if (i + s < nx) { const X = d[q + s * 4] - x, H = d[q + s * 4 + 2] - z; if (H > 0) e = max(e, H / sqrt(X * X + H * H)); } } d[q + 3] = 1 - .45 * (l + e); }
      grid.needsUpdate = true;
    }
    const at = this.line.geometry.attributes.position, a = at.array; for (let i = 0; i <= N; i++) { const y = Y[i] - (Y[i] - Yw[i]) * back, z = Z[i] - (Z[i] - Zw[i]) * back; for (let j = 0; j < RING; j++) { const o = (i * RING + j) * 3, w = j / (RING - 1) * 2 * PI; a[o] = xs[i]; a[o + 1] = y + r * cos(w); a[o + 2] = z + r * sin(w); } } at.needsUpdate = true;
    this.pegs.forEach((m, k) => { if (!m) return; const i = k * 4, o = k * 3, c = cloth.at, [tx, ty, tz] = m.userData.turn; m.position.set(c[o], c[o + 1] + r * .6 - (Y[i] - Yw[i]) * back, c[o + 2] + r * .9); m.rotation.set(tx, ty, tz + (Y[min(N, i + 1)] - Y[max(0, i - 1)]) * 2); m.scale.setScalar(this.model.scale.x * m.userData.s); });
  }
}
