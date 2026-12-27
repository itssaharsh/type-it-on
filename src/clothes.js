// Real cloth: the pieces that clothes/bake.py hung and packed, and the material that dyes, prints and lights them.
// const all = await loadClothes("clothes/"); scene.add(new Piece("kurta", { cloth: "#f3ead8", ink, soak, swing, repeat: { map, size: [4, 4] } }));
// One unit is one inch, 0 is the middle of the neck at the height of the shoulders, y goes up. Scale the mesh as you like; turn it with rotation.y.
import * as THREE from "three";

export const NAMES = ["tshirt", "oversized", "polo", "shirt", "hoodie", "kurta", "denim", "bomber", "nehru"];
/** name -> { head, geometry }; head.area holds the places for a print: [part, x, y, width, height] in inches of the flat part, y down; area.under is what an open jacket shows of the piece below it, head.over.
 *  head.pegs: where two clothes pegs bite, [x, y, z] left and right in the space of the mesh; head.outline: { part: [polygon, ...] }, the flat panels as [x, y] in inches like area (an open jacket has two fronts). */
export const kinds = {};

export async function loadClothes(url, names = NAMES) {
  // A piece that does not come is left out; without a T-shirt there is nothing to put on anybody.
  await Promise.all(names.map(async (name) => {
    if (kinds[name]) return; const res = await fetch(url + name + ".bin"); if (!res.ok) throw new Error(name + ".bin: " + res.status);
    kinds[name] ??= unpack(await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  }).map((p, i) => (names[i] === "tshirt" ? p : p.catch((e) => console.warn(e.message)))));
  return kinds;
}

function unpack(file) {
  const long = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))), { n, t, step } = head; let at = 4 + long;
  const bytes = (N, Type = Uint8Array) => new Type(file, (at += N) - N, N);
  const run = (N) => { const lo = bytes(N), hi = bytes(N), out = new Int32Array(N); for (let i = 0, v = 0; i < N; i++) { const z = lo[i] | hi[i] << 8; out[i] = v += (z >> 1) ^ -(z & 1); } return out; };
  const weave = (cols, size, k, flip) => { const a = new Float32Array(n * size); cols.forEach((c, j) => { const s = k * (flip && j === 1 ? -1 : 1); for (let i = 0; i < n; i++) a[i * size + j] = c[i] * s; }); return a; };
  const three = () => [run(n), run(n), run(n)], place = weave(three(), 3, step, true), right = weave(three(), 3, .01, true), front = weave(three(), 3, .01, true), flat = weave([run(n), run(n)], 2, .005);
  const ox = bytes(n, Int8Array), oy = bytes(n, Int8Array), part = bytes(n), out = bytes(n), into = bytes(n), normal = new Float32Array(n * 3), sky = new Uint8Array(n * 2), corner = new Uint16Array(t * 3);
  for (let i = 0; i < n; i++) { let x = ox[i] / 127, y = oy[i] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * Math.sign(x || 1), (1 - Math.abs(x)) * Math.sign(y || 1)]; const l = Math.hypot(x, y, z); normal.set([x / l, y / l, z / l], i * 3); sky[i * 2] = out[i]; sky[i * 2 + 1] = into[i]; }
  [run(t), run(t), run(t)].forEach((c, j) => { for (let i = 0; i < t; i++) corner[i * 3 + j] = c[i]; });
  // How the normals turn when the piece swings: the difference between the faces hanging and swung.
  const faces = (by) => { const a = new Float32Array(n * 3), p = (i, k) => place[i * 3 + k] + (by ? by[i * 3 + k] : 0); for (let f = 0; f < t * 3; f += 3) { const [i, j, k] = [corner[f], corner[f + 1], corner[f + 2]], u = [0, 1, 2].map((q) => p(j, q) - p(i, q)), v = [0, 1, 2].map((q) => p(k, q) - p(i, q)), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const w of [i, j, k]) for (let q = 0; q < 3; q++) a[w * 3 + q] += c[q]; } for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1; a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; } return a; };
  const still = faces(), turn = (by) => faces(by).map((v, i) => v - still[i]);
  const g = new THREE.BufferGeometry(), set = (name, a, size, unit) => g.setAttribute(name, new THREE.BufferAttribute(a, size, unit));
  set("position", place, 3); set("normal", normal, 3); set("toRight", right, 3); set("toFront", front, 3); set("turnRight", turn(right), 3); set("turnFront", turn(front), 3); set("flatAt", flat, 2); set("part", new Float32Array(part), 1); set("sky", sky, 2, true);
  g.setIndex(new THREE.BufferAttribute(corner, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -head.low / 2, 0), Math.hypot(head.low / 2 + 6, head.size / 2 + 4)); g.boundingBox = new THREE.Box3(new THREE.Vector3(head.box[0][0], -head.box[1][1], head.box[0][2]), new THREE.Vector3(head.box[1][0], -head.box[0][1], head.box[1][2]));
  return { head, geometry: g };
}

const PARTS = ["front", "back", "left", "right", "trim", "collar"], LOOKS = { jersey: 0, weave: 1, fleece: 2, denim: 3 };

/** Seams and stitches, drawn on the flat parts: red is height, green is thread, blue is wear. Front, back, and the rest above each other. */
function details({ ext, lines, look }, wide) {
  const gap = .4, box = (p) => ext[p] ?? [0, 0, 0, 0], size = (p, k) => box(p)[k + 2] - box(p)[k] + gap * 2, at = {}, rest = ["left", "right", "trim", "collar"]; let y = 0;
  at.front = [0, 0]; at.back = [size("front", 0), 0]; const x = at.back[0] + size("back", 0); for (const p of rest) { at[p] = [x, y]; y += size(p, 1); }
  const W = x + Math.max(...rest.map((p) => size(p, 0))), H = Math.max(y, size("front", 1), size("back", 1)), k = wide / W, c = document.createElement("canvas"); c.width = wide; c.height = Math.ceil(H * k); const g = c.getContext("2d"); g.fillStyle = "rgb(128,0,0)"; g.fillRect(0, 0, c.width, c.height); g.lineJoin = "round";
  const from = PARTS.map((p) => new THREE.Vector2(at[p][0] + gap - box(p)[0], at[p][1] + gap - box(p)[1]));
  const draw = ([p, , ...q], width, colour, dash = [], off = 0) => { const o = from[PARTS.indexOf(p)], b = box(p); g.save(); g.beginPath(); g.rect((b[0] - gap + o.x) * k, (b[1] - gap + o.y) * k, (b[2] - b[0] + gap * 2) * k, (b[3] - b[1] + gap * 2) * k); g.clip(); g.beginPath(); for (let i = 0; i < q.length; i += 2) { const a = Math.max(0, i - 2), z = Math.min(q.length - 2, i + 2), dx = q[z] - q[a], dy = q[z + 1] - q[a + 1], l = Math.hypot(dx, dy) || 1; g.lineTo((q[i] - dy / l * off + o.x) * k, (q[i + 1] + dx / l * off + o.y) * k); } g.lineWidth = width * k; g.strokeStyle = colour; g.setLineDash(dash.map((d) => d * k)); g.stroke(); g.restore(); };
  const heavy = look === "denim";
  for (const l of lines) if (l[1] === "seam") { if (heavy) for (const w of [1.1, .85, .6, .4, .22]) draw(l, w, "rgba(152,0,235,.2)"); else for (const w of [.36, .16]) draw(l, w, "rgba(148,0,0,.6)"); draw(l, .08, "rgb(40,0,0)"); }
  for (const l of lines) if (l[1] !== "seam") for (const off of l[1] === "twin" ? [-.09, .09] : [0]) { draw(l, .15, "rgba(96,0,60,.8)", [], off); draw(l, heavy ? .055 : .04, "rgb(170,255,0)", heavy ? [.13, .05] : [.1, .06], off); }
  const map = new THREE.CanvasTexture(c); map.flipY = false; map.anisotropy = 8; return { map, from, scale: new THREE.Vector2(1 / W, k / c.height) };
}

const VERTEX = [["#include <common>", `#include <common>
attribute vec3 toRight, toFront, turnRight, turnFront; attribute vec2 flatAt, sky; attribute float part; uniform vec2 swing; uniform float under; uniform vec2 from[6], scale; centroid varying vec2 vFlat, vAt, vSky; centroid varying float vPart; varying float vUnit;
// Below a jacket (under 1) the T-shirt keeps clear of it, but for the strip that shows, and its short sleeves are away. Long sleeves (under 2) hang outside a waistcoat.
// Away from us front and back move together, or the front would go through the back.
vec3 swung() { return position + toRight * swing.x + (swing.y > 0. ? toFront * swing.y : vec3(0., 0., .2 * swing.y * max(0., -4. - position.y))); }
vec3 tuck(vec3 p) { if (under > 1.5) { p.z *= 1. - .05 * smoothstep(-2., -5., p.y); if (abs(part - 5.) < .5) p.xz *= 1. - .08 * smoothstep(0., -1.2, flatAt.y); if (abs(part - 2.5) < .6 || part > 7.5 && abs(flatAt.y - 23.5) < .6) p.x += (p.x < 0. ? -.4 : .4) * smoothstep(3., 10., flatAt.y); return p; } if (under > .5 && (abs(part - 2.5) < .6 || part > 7.5 && flatAt.y < 15.)) return vec3(0., -8., 0.); p.xz *= 1. - .08 * under * max(abs(part - 4.) < .5 ? 0. : smoothstep(3., 5.5, abs(p.x)), smoothstep(0., -1., p.z)); if (abs(part - 4.) < .5) { p.y -= .4 * under * smoothstep(1., -.8, p.z); p.x *= 1. - .05 * under; } return p; }`],
["#include <beginnormal_vertex>", "vec3 objectNormal = normalize(normal + turnRight * swing.x + turnFront * max(swing.y, 0.));"],
["#include <begin_vertex>", `vec3 transformed = tuck(swung());
vFlat = flatAt; vPart = part; vSky = sky; vUnit = length(modelViewMatrix[0].xyz); vAt = (flatAt + from[int(min(part, 5.) + .5)]) * scale;`],
// The inside must look for its shadow on the side we see.
["#include <shadowmap_vertex>", "if (dot(transformedNormal, mvPosition.xyz) > 0.) transformedNormal = -transformedNormal;\n#include <shadowmap_vertex>"]];

const FRAGMENT = [["#include <common>", `#include <common>
centroid varying vec2 vFlat, vAt, vSky; centroid varying float vPart; varying float vUnit; uniform vec3 cloth, ink, thread, knob; uniform float soak, borderWet; uniform vec4 wets; uniform vec4 on; uniform vec2 repeatSize, borderSize, hems; uniform vec4 chestAt, backAt, sleeveAt; uniform float sleevePart, borderOn, only; uniform sampler2D repeatMap, chestMap, backMap, sleeveMap, borderMap, details, repeatWas, borderWas; uniform vec3 was; uniform vec4 wasSize;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
// The print comes in from the middle of each motif, as wet dye runs along the threads. c: -1 to 1 across the motif.
float drink(vec2 c, float wet) { if (soak >= 1. || wet < .5) return 1.; float d = length(c) * .62 + noise(vFlat * 2.5) * .3 + noise(vFlat * vec2(9., 14.)) * .16; return smoothstep(0., .1, soak * 1.35 - d); }
vec3 placed(sampler2D map, vec4 at, float wet) { vec2 q = (vFlat - at.xy) / at.zw, k = step(0., q) * step(q, vec2(1)); return texture2D(map, vec2(q.x, 1. - q.y)).rgb * k.x * k.y * vec3(vec2(drink(q * 2. - 1., wet)), 1.); }
bool is(float p) { return abs(vPart - p) < .5; }
// The threads: height -1 to 1 in x, how far they are still to be seen in y.
vec2 threads(vec2 f, vec2 px) {
  float w = max(px.x, px.y);
#if LOOK == 3
  float line = (f.x + f.y * .9) * 26.; return vec2(abs(fract(line) - .5) * 4. - 1. + (noise(f * vec2(60., 9.)) - .5) * .8, 1. - smoothstep(.12, .3, w * 26.));
#elif LOOK == 1
  vec2 q = f * 44. + noise(f * vec2(2., 30.)) * .5; return vec2(sin(q.x * 3.1416) * sin(q.y * 3.1416) + (noise(f * vec2(3., 44.)) + noise(f * vec2(44., 3.)) - 1.) * .9, 1. - smoothstep(.2, .5, w * 44.));
#else
  float u = f.x * 24., side = abs(fract(u) - .5) * 2.; return vec2(cos((f.y * 22. + side * .55) * 6.2832) * .5 + .5 - side * side * 1.3, 1. - smoothstep(.12, .28, w * 24.));
#endif
}`],
["#include <color_fragment>", `
float within = gl_FrontFacing ? 0. : smoothstep(.08, .3, abs(dot(normalize(vNormal), normalize(vViewPosition))));
// From far off a stitch is smaller than a pixel: blurred to a soft line of about a pixel, or it breaks into dots.
vec2 px = fwidth(vFlat); float far = smoothstep(.025, .07, max(px.x, px.y)); vec2 wool = threads(vFlat, px); bool body = vPart < 3.5 || is(5.); vec4 sewn = vPart < 5.5 ? texture2D(details, vAt, 1.6 * far) : vec4(.5, 0., 0., 1.); vec2 dye = vec2(0.); float tall = 0., metal = 0.; vec3 base = cloth;
vec2 cell = vFlat / repeatSize; vec2 all = texture2D(repeatMap, vec2(cell.x, -cell.y)).rg;
if (only < .5 ? body : is(2.) || is(3.)) dye = all * on.x;
float edge = is(0.) || is(1.) ? hems.x : hems.y; vec2 b = vec2(vFlat.x / borderSize.x, (edge - vFlat.y) / borderSize.y);
// While a new design soaks in, the one before is still there.
if (soak < 1.) {
  vec2 old = texture2D(repeatWas, vec2(vFlat.x, -vFlat.y) / wasSize.xy).rg * was.x * float(was.z < .5 ? body : is(2.) || is(3.)), w = vec2(vFlat.x, edge - vFlat.y) / wasSize.zw, strip = texture2D(borderWas, w).rg;
  if (was.y > .5 && vPart < 3.5 && w.y > 0. && w.y < 1.) old = strip;
  dye = mix(old, dye, drink(fract(cell) * 2. - 1., max(wets.x, borderWet)));
}
vec3 spot = placed(chestMap, chestAt, wets.y) * on.y * float(is(0.)) + placed(backMap, backAt, wets.z) * on.z * float(is(1.)) + placed(sleeveMap, sleeveAt, wets.w) * on.w * float(is(sleevePart));
vec2 band = texture2D(borderMap, b).rg;
if (borderOn > .5 && vPart < 3.5 && b.y > 0. && b.y < 1.) dye = mix(dye, band, drink(vec2(fract(b.x), b.y) * 2. - 1., borderWet));
dye = max(dye * (1. - spot.b), spot.rg);
// Uneven yarn and dye, seen from arm's length.
#if LOOK == 1 || LOOK == 3
float slub = noise(vFlat * vec2(1.2, 16.)) + noise(vFlat * vec2(16., 1.2)) - 1.;
#else
float slub = noise(vFlat * 14.) + noise(vFlat * 5.) - 1.;
#endif
#if LOOK == 3
  float streak = (noise(vFlat * vec2(30., .5)) - .5 + (noise(vFlat * vec2(60., 1.6)) - .5) * .8) * (1. - smoothstep(.01, .05, max(px.x, px.y)) * .6), worn = sewn.b * .5 + max(0., noise(vFlat * .32 + 7.) - .5) * .35;
  base = mix(base, vec3(.80, .84, .88), clamp(.04 + worn * .36 + streak * .1 + wool.x * wool.y * .06, 0., .7));
#elif LOOK == 1
  base *= 1. + slub * .07;
#else
  base *= 1. + slub * .025;
#endif
if (is(4.)) { float w = max(px.x, px.y) * 7., see = 1. - smoothstep(.35, .8, w), r = cos(vFlat.x * 7. * 6.2832); tall += r * .015 * see; base *= 1. - (.5 - r * .5) * .16 * see; }
else if (is(6.)) { base = knob; metal = .25; vec2 h = abs(vFlat) - .2; base *= mix(1., .25, 1. - smoothstep(.09, .13, length(h))); }
else if (is(7.)) { base = vec3(.62, .43, .27); metal = 1.; if (vFlat.x > 5.) base *= mix(.55, smoothstep(-.3, .3, sin(vFlat.x * 44.)) * .8 + .2, 1. - smoothstep(.03, .08, px.x)); }
if (is(8.)) within = 1.; if (!is(5.)) dye *= 1. - .88 * within;
#if LOOK == 3
  base = mix(base, vec3(.62, .68, .76), .4 * within);
#endif
vec3 wet = ink * mix(1., .42, dye.g); diffuseColor.rgb = mix(base, wet, clamp(dye.r * (.95 + wool.x * wool.y * .08 + slub * .05), 0., 1.));
diffuseColor.rgb = mix(diffuseColor.rgb, thread.r < 0. ? mix(cloth * .82, vec3(.5), .12) : thread, sewn.g * .85);
tall += (sewn.r - .5) * .09 * (1. - .6 * far); if (metal < .1) tall += wool.x * wool.y * .0035;`],
["#include <bumpmap_pars_fragment>", "vec3 bumped(vec3 n, float h, float face) { vec3 x = dFdx(vViewPosition), y = dFdy(vViewPosition), a = cross(y, n), b = cross(n, x); float d = dot(x, a) * face; return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b)); }"],
// The inside; but where the cloth turns away, single pixels of it show at the edge, and those pass for the outside.
["#include <normal_fragment_maps>", "if (!gl_FrontFacing && within < .5) normal = -normal; normal = bumped(normal, tall * vUnit, faceDirection);"],
["#include <lights_lambert_pars_fragment>", THREE.ShaderChunk.lights_lambert_pars_fragment.replace("saturate( dot( geometryNormal, directLight.direction ) )", "saturate( ( dot( geometryNormal, directLight.direction ) + .1 ) / 1.1 )")],
["#include <aomap_fragment>", `float dim = mix(is(5.) ? .4 : .18, 1., gl_FrontFacing ? vSky.x : mix(vSky.x, vSky.y, within));
dim = mix(dim, .8, smoothstep(.15, .5, max(px.x, px.y)));      // a sliver thinner than a pixel must not show as a dark dot
reflectedLight.indirectDiffuse *= dim / (1. - diffuseColor.rgb * .85 * (1. - dim));      // folds light each other with their own colour
reflectedLight.directDiffuse *= mix(.45, 1., smoothstep(.1, .75, dim));
// Soft fuzz catches light where the cloth turns away; metal and buttons take a small shine from the sun.
float away = 1. - saturate(dot(normal, normalize(vViewPosition))); reflectedLight.directDiffuse *= 1. + away * away * away * .5 * (1. - metal);
#if NUM_DIR_LIGHTS > 0
if (metal > .1) reflectedLight.directDiffuse += directionalLights[0].color * metal * (pow(saturate(dot(normal, normalize(directionalLights[0].direction + normalize(vViewPosition)))), 38.) * .5 + .05) * vec3(1., .86, .66);
#endif`]];

const swap = (source, list) => list.reduce((s, [a, b]) => s.replace(a, () => b), source), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
const colour = (c) => (c?.value ? c : { value: new THREE.Color(c) }), shared = (v, make) => (v && typeof v === "object" && "value" in v ? v : { value: make(v) });

export class Piece extends THREE.Mesh {
  /** cloth, ink, thread (or else close to the cloth), knob (the buttons): a colour, or a uniform { value } shared by many pieces; soak 0 to 1; swing: Vector2 (right, towards us; 1 is 14 degrees);
   *  repeat { map, size: [w, h] }, chest, back, sleeve { map, rect: [x, y, w, h], part }, border { map, size: [w, h] }: textures with ink in red and deep ink in green, no colour space, sizes in inches; blue in a chest, back or sleeve map is bare cloth: it takes repeat and border away;
   *  wet: { chest: false, ... } names what is dry already while soak goes from 0 to 1;
   *  keep: true leaves the design of before under the new one until that has soaked in;
   *  only: "sleeves" prints the repeat on the sleeves alone; under: true for the piece below an open jacket (its head.over); fine: width of the drawing of seams in pixels. */
  constructor(name, o = {}) {
    const kind = kinds[name], { head } = kind, u = { cloth: colour(o.cloth ?? "#f4f1ea"), ink: colour(o.ink ?? "#d3190f"), thread: colour(o.thread ?? (head.look === "denim" ? "#c98a3e" : new THREE.Color(-1, 0, 0))), knob: colour(o.knob ?? "#e9dfca"), soak: shared(o.soak, (v) => v ?? 1), swing: shared(o.swing, (v) => v ?? new THREE.Vector2()), under: { value: o.under ? (head.hem.sleeve > 15 ? 2 : 1) : 0 },
      on: { value: new THREE.Vector4() }, wets: { value: new THREE.Vector4(1, 1, 1, 1) }, borderWet: { value: 1 }, repeatWas: { value: blank }, borderWas: { value: blank }, was: { value: new THREE.Vector3() }, wasSize: { value: new THREE.Vector4(1, 1, 1, 1) }, only: { value: 0 }, borderOn: { value: 0 }, repeatMap: { value: blank }, repeatSize: { value: new THREE.Vector2(1, 1) }, borderMap: { value: blank }, borderSize: { value: new THREE.Vector2(1, 1) }, hems: { value: new THREE.Vector2(head.hem.front ?? 99, head.hem.sleeve ?? 99) }, sleevePart: { value: 2 } };
    for (const a of ["chest", "back", "sleeve"]) { u[a + "Map"] = { value: blank }; u[a + "At"] = { value: new THREE.Vector4(0, 0, 1, 1) }; }
    const d = kind.details ??= details(head, o.fine ?? 2048); Object.assign(u, { details: { value: d.map }, from: { value: d.from }, scale: { value: d.scale } });
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.defines = { LOOK: LOOKS[head.look] }; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = swap(s.vertexShader, VERTEX); s.fragmentShader = swap(s.fragmentShader, FRAGMENT); }; m.customProgramCacheKey = () => "cloth" + head.look;
    super(kind.geometry, m); this.head = head; this.u = u; this.castShadow = this.receiveShadow = true;
    const shade = this.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); shade.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = swap(s.vertexShader, VERTEX); }; shade.customProgramCacheKey = () => "cloth";
    this.print(o);
  }
  /** Puts designs on: { repeat, only, chest, back, sleeve, border }; null takes one off, what is not named stays. */
  print(o) {
    const { u } = this, tex = (d) => { d.map.colorSpace = THREE.NoColorSpace; return d.map; };
    if (o.keep) { u.repeatWas.value = u.repeatMap.value; u.borderWas.value = u.borderMap.value; u.was.value.set(u.on.value.x, u.borderOn.value, u.only.value); u.wasSize.value.set(...u.repeatSize.value, ...u.borderSize.value); }
    if ("repeat" in o) { u.on.value.x = o.repeat ? 1 : 0; if (o.repeat) { const t = u.repeatMap.value = tex(o.repeat); t.wrapS = t.wrapT = THREE.RepeatWrapping; u.repeatSize.value.set(...o.repeat.size); } }
    const { wet = {} } = o; u.wets.value.set(...["repeat", "chest", "back", "sleeve"].map((k) => Number(wet[k] !== false))); u.borderWet.value = Number(wet.border !== false);
    if ("only" in o) u.only.value = o.only === "sleeves" ? 1 : 0;
    ["chest", "back", "sleeve"].forEach((a, i) => { if (!(a in o)) return; const at = o[a]?.rect ?? this.head.area[a]?.slice(1); u.on.value.setComponent(i + 1, o[a] && at ? 1 : 0); if (o[a] && at) { u[a + "Map"].value = tex(o[a]); u[a + "At"].value.set(...at); if (a === "sleeve") u.sleevePart.value = o[a].part === "right" ? 3 : 2; } });
    if ("border" in o) { u.borderOn.value = o.border ? 1 : 0; if (o.border) { const t = u.borderMap.value = tex(o.border); t.wrapS = THREE.RepeatWrapping; u.borderSize.value.set(...o.border.size); } }
    return this;
  }
}
