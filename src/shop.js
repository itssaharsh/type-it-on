// The things of the shop, made in code: hangers, a rail, folded cloth. Inches everywhere; the page scales the group.
import * as THREE from "three";

const { PI, sin, cos, abs, max, min } = Math, mix = (a, b, k) => a + (b - a) * k;
/** A solid with an oval section that follows a line: at(k) gives [x, y, z, half height, half depth] for k from 0 to 1. */
function drawn(at, along = 60, round = 14) {
  const p = [], uv = [], idx = [];
  for (let i = 0; i <= along; i++) { const k = i / along, [x, y, z, h, d] = at(k), a = at(max(0, k - .01)), b = at(min(1, k + .01)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let j = 0; j <= round; j++) { const t = j / round * 2 * PI; p.push(x + nx * h * cos(t), y + ny * h * cos(t), z + d * sin(t)); uv.push(x / 8, j / round); } }
  for (let i = 0; i < along; i++) for (let j = 0; j < round; j++) { const a = i * (round + 1) + j, b = a + round + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
class Path extends THREE.Curve { constructor(f) { super(); this.f = f; } getPoint(t, v = new THREE.Vector3()) { return v.set(...this.f(t)); } }

const grain = () => { const c = document.createElement("canvas"); c.width = 512; c.height = 128; const x = c.getContext("2d"); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = "#c08a55"; x.fillRect(0, 0, 512, 128); for (let i = 0; i < 260; i++) { const y = r() * 128, w = .4 + r() * 1.8, a = r() * 4, f = 1 + r() * 2; x.strokeStyle = r() < .6 ? "rgba(92,52,24," + (.08 + r() * .2) + ")" : "rgba(236,190,140," + r() * .22 + ")"; x.lineWidth = w; x.beginPath(); for (let k = 0; k <= 512; k += 16) x.lineTo(k, y + a * sin(k / 512 * 2 * PI * f)); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
let mats; const made = () => (mats ??= { wood: new THREE.MeshStandardMaterial({ map: grain(), roughness: .55 }), steel: new THREE.MeshStandardMaterial({ color: "#c9ccd1", roughness: .32, metalness: .55 }) });

let hangerParts;
export const HOOK = 3.7;
/** A wooden clothes peg, 0 where it bites, pointing up. */
export function peg() {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: "#d9ab72", roughness: .8 }), steel = new THREE.MeshStandardMaterial({ color: "#c9ccd0", roughness: .35, metalness: .6 }), side = new THREE.Shape(); side.moveTo(-.02, -1.5); side.lineTo(.16, -1.42); side.lineTo(.26, -.2); side.lineTo(.42, 1.6); side.lineTo(.2, 1.62); side.lineTo(.03, .1); side.lineTo(-.02, -1.5);
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(side, { depth: .62, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 }), wood); m.rotation.y = -Math.PI / 2; m.scale.z = 1; m.scale.x = s; m.position.x = .31; g.add(m); }
  for (const x of [-.36, .36]) { const c = new THREE.Mesh(new THREE.TorusGeometry(.17, .05, 8, 20), steel); c.rotation.y = Math.PI / 2; c.position.set(x, .12, 0); g.add(c); } const bar = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .74, 8), steel); bar.rotation.z = Math.PI / 2; bar.position.set(0, -.32, .3); g.add(bar);
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return g;
}
/** A wooden hanger; its hook turns round (0, HOOK, 0), where the rail runs. The shoulders of a piece lie on it at y = 0. */
export function hanger() {
  hangerParts ??= [drawn((k) => { const x = mix(-7.6, 7.6, k), a = abs(x); return [x, .55 - .0 * a - a * a * .036 - max(0, a - 6.4) * .25, a * a * .012, mix(.62, .5, a / 7.6) * (k < .02 || k > .98 ? .55 : 1), mix(.32, .62, a / 7.6) * (k < .02 || k > .98 ? .55 : 1)]; }),
    new THREE.TubeGeometry(new Path((t) => { if (t < .25) return [0, mix(.7, HOOK - 1.45, t / .25), 0]; const a = mix(-PI / 2, PI * 1.12, (t - .25) / .75); return [.85 * cos(a), HOOK - .6 + .85 * sin(a), 0]; }), 60, .1, 8)];
  const g = new THREE.Group(), m = made(); [m.wood, m.steel].forEach((x, i) => { const o = new THREE.Mesh(hangerParts[i], x); o.castShadow = o.receiveShadow = true; g.add(o); }); return g;
}
/** A steel pipe from x = -long / 2 to long / 2. */
export function rail(long, r = .55) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 20), made().steel); m.rotation.z = PI / 2; m.castShadow = true; return m; }
/** Cloth folded for the shelf: wide x deep, `folds` layers that turn round at the front. uv in inches: u along, v over the folds. */
export function folded(wide = 11, deep = 8, folds = 3, thick = .42, seed = 1) {
  let s = seed * 7919 + 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, line = [], R = thick / 2;
  for (let f = 0; f < folds; f++) { const y = f * thick * 1.02, out = (r() - .5) * .3; line.push([-deep, y + .03]); for (let i = 0; i <= 10; i++) { const a = -PI / 2 + i / 10 * PI; line.push([out + cos(a) * R * 1.5, y + R + sin(a) * R * .96]); } line.push([-deep, y + thick - .03]); }
  const p = [], uv = [], idx = [], N = 24; let v = 0; const vs = line.map((q, i) => (i ? (v += Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1])) : 0)), sag = (x) => -.10 * sin((x / wide + .5) * PI) * 0 + .035 * sin(x * 1.7 + seed) + .03 * sin(x * .6 + seed * 2);
  for (let i = 0; i <= N; i++) { const x = (i / N - .5) * wide; line.forEach(([z, y], j) => { p.push(x, y + sag(x) * (y / (folds * thick)), z + .06 * sin(x * .9 + j * .05 + seed)); uv.push(x, vs[j]); }); }
  const n = line.length; for (let i = 0; i < N; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // The two ends, closed layer by layer.
  for (const i of [0, N]) for (let f = 0; f < folds; f++) { const o = f * 13; for (let j = 1; j < 12; j++) { const a = i * n + o, b = i * n + o + j, c = b + 1; idx.push(...(i ? [a, b, c] : [a, c, b])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
