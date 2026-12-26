// node scripts/bake-heap.mjs [tries]: lets letters fall into a pile behind the people and one in front of them, keeps the best of some tries, adds contact shadows, writes src/heap.json.
import fs from "fs"; import * as THREE from "three"; import { execFile } from "child_process"; import * as R from "@dimforge/rapier3d-compat"; import { loadFaces, inked, solid, colliders, SHADE } from "../src/letters.js";
await R.init(); await loadFaces({ iron: { ttf: "data:font/ttf;base64," + fs.readFileSync("public/font/caprasimo.ttf", "base64") } });
const tries = +(process.argv[2] ?? 6), { sin, abs, max, min, exp, PI } = Math, ABC = "SORRYWELATEABCDGHKMNPQSUVXYZEERAOTS&?!2345", v = new THREE.Vector3(), q = new THREE.Quaternion();
const random = (s) => () => ((s = Math.imul(s ^ s >>> 15, s | 1), s ^= s + Math.imul(s ^ s >>> 7, s | 61), (s ^ s >>> 14) >>> 0) / 4294967296);
// Two piles, behind the people and in front of them: z of the middle, half the depth, letter sizes, wished height at x. The front is lowest in the middle, where the chest is.
const dip = (x, w) => exp(-((x / w) ** 4));
const SETS = [
  { span: 14, piles: [{ z: -2.2, deep: 1, size: [1.8, 2.9], top: (x, s) => 4.25 + .28 * sin(x * 1.15 + s) }, { z: 1.2, deep: 1, size: [1.4, 2.3], top: (x, s) => 2.1 + .18 * sin(x * 1.9 + s) - .5 * dip(x, 2.7) }] },
  { span: 3.8, piles: [{ z: -2.2, deep: .95, size: [1.25, 1.95], top: (x, s) => 4.3 + .22 * sin(x * 2 + s) }, { z: 1.1, deep: .85, size: [1, 1.55], top: (x, s) => 2.15 + .1 * sin(x * 3 + s) - .6 * dip(x, 1.2) }] }];

const corners = (l, p, r) => { const a = solid(l.c, "iron").attributes.position, out = []; for (let i = 0; i < a.count; i += 3) out.push(v.fromBufferAttribute(a, i).multiplyScalar(l.size).applyQuaternion(r).add(p).clone()); return out; };
/** One pile: letters fall one by one where the pile is lowest against the wish, and are taken out again when they stand too high or lean so far that nobody can read them. */
function pile({ z, deep, size, top }, span, rnd, seed) {
  const w = new R.World({ x: 0, y: -30, z: 0 }), wall = (x, y, zz, a, b, c, f = .2) => w.createCollider(R.ColliderDesc.cuboid(a, b, c).setTranslation(x, y, zz).setFriction(f)), all = [], N = Math.ceil(span * 8), high = new Float32Array(N);
  wall(0, -1, z, span + 2, 1, 2, .9); wall(0, 6, z - deep - 1, span + 2, 9, 1); wall(0, 6, z + deep + 1, span + 2, 9, 1); wall(-span - 1, 6, z, 1, 9, 2); wall(span + 1, 6, z, 1, 9, 2);
  const xAt = (i) => (i + .5) / N * 2 * span - span, measure = () => { high.fill(0); for (const l of all) for (const p of corners(l, l.b.translation(), l.b.rotation())) { const i = Math.floor((p.x + span) / 2 / span * N); for (let k = max(0, i - 1); k <= min(N - 1, i + 1); k++) high[k] = max(high[k], p.y); } };
  const settle = (most) => { for (let i = 0; i < most; i++) { w.step(); if (i > 20 && all.every((l) => l.b.isSleeping())) break; } }, closed = new Float32Array(N);
  for (let n = 0; n < 150 + span * 14; n++) {
    let at = -1, need = .55; for (let i = 0; i < N; i++) { const d = top(xAt(i), seed) - high[i] - closed[i] + rnd() * .3; if (d > need) { need = d; at = i; } } if (at < 0) break;
    const near = all.filter((l) => abs(l.b.translation().x - xAt(at)) < 3).slice(-12).map((l) => l.c); let c; do c = ABC[rnd() * ABC.length | 0]; while (near.includes(c));
    const s = min(size[0] + rnd() * (size[1] - size[0]), max(size[0], (need + .25) / .7)), l = { c, face: "iron", size: s, x: xAt(at) };
    l.b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(xAt(at), high[at] + 1.2 + s * .2, z + (rnd() - .5) * 2 * max(0, deep - .45)).setRotation(q.setFromEuler(new THREE.Euler((rnd() - .5) * .3, (rnd() - .5) * .3, (rnd() - .5) * (rnd() < .22 ? 5.5 : 1.5)))).setAngularDamping(1).setCcdEnabled(true));
    for (const k of colliders(R, l)) w.createCollider(k, l.b); all.push(l); settle(260);
    const t = l.b.translation(); if (max(...corners(l, t, l.b.rotation()).map((p) => p.y - top(p.x, seed))) > .15 || v.set(0, 0, 1).applyQuaternion(l.b.rotation()).z < .84) { all.pop(); w.removeRigidBody(l.b); settle(60); for (let i = 0; i < N; i++) if (abs(i - at) < 3) closed[i] += .12; }
    measure();
  }
  settle(900); measure(); const low = min(0, ...all.flatMap((l) => corners(l, l.b.translation(), l.b.rotation()).map((p) => p.y))) + .03;   // the boxes miss the thinnest tips: lift the pile so that none is under the floor
  let miss = 0; for (let i = 0; i < N; i++) miss += abs(top(xAt(i), seed) - high[i]) ** 2 / N;
  let lean = 0; for (const l of all) lean += (1 - v.set(0, 0, 1).applyQuaternion(l.b.rotation()).z) / all.length;
  const got = all.map((l) => ({ c: l.c, size: l.size, p: { x: l.b.translation().x, y: l.b.translation().y - min(0, low), z: l.b.translation().z }, q: { ...l.b.rotation() } })); w.free(); return { got, miss, lean, score: miss + lean * 2, high: [min(...high), max(...high)] };
}
/** How dark each of the 8 x 8 cells of a letter's front is: rays into the half space over it, near things count most. */
function shade(all) {
  const w = new R.World({ x: 0, y: 0, z: 0 }), n = SHADE.cells, bodies = all.map((l) => { const b = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(l.p.x, l.p.y, l.p.z).setRotation(l.q)); for (const k of colliders(R, { ...l, face: "iron" })) w.createCollider(k, b); return b; }); w.step();
  const dirs = Array.from({ length: 96 }, (_, i) => { const r = Math.sqrt((i + .5) / 96), a = i * 2.39996; return new THREE.Vector3(r * Math.cos(a), r * sin(a), Math.sqrt(1 - r * r)); });
  all.forEach((l, k) => {
    const val = Array(n * n).fill(null);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const e = (t) => ((t / (n - 1)) - .5) * SHADE.wide, x = e(i), y = .35 + e(j), pt = [[0, 0], [.07, 0], [-.07, 0], [0, .07], [0, -.07]].find(([a, b]) => inked(l.c, "iron", x + a, y + b)); if (!pt) continue;
      const from = new THREE.Vector3(x + pt[0], y + pt[1], .1).multiplyScalar(l.size); from.z += .02; from.applyQuaternion(l.q).add(l.p); let dark = 0;
      for (const d of dirs) { const u = d.clone().applyQuaternion(l.q), hit = w.castRay(new R.Ray(from, u), 1.5, true, undefined, undefined, undefined, bodies[k]); if (hit) dark += (1 - (hit.timeOfImpact ?? hit.toi) / 1.5) ** 1.5; }
      val[j * n + i] = max(0, 1 - 1.5 * dark / dirs.length);
    }
    while (val.includes(null)) { const old = [...val]; old.forEach((x, i) => { if (x !== null) return; const near = [i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1, i - n, i + n].map((m) => old[m]).filter((m) => m != null); if (near.length) val[i] = near.reduce((a, b) => a + b) / near.length; }); }
    l.dark = val.map((x) => String.fromCharCode(48 + Math.round(x * 63))).join("").replaceAll("\\", "]");
  }); w.free();
}
function one({ span, piles }, s) {
  const k = (x) => Math.round(x * 1000), all = piles.flatMap((p, i) => { const best = Array.from({ length: tries }, (_, t) => pile(p, span, random(s * 1000 + i * 100 + t + 1), s + i)).sort((a, b) => a.score - b.score)[0]; console.error("heap", s, i ? "front" : "back", best.got.length, "letters, top", best.high.map((x) => x.toFixed(2)).join(" to "), "off by", Math.sqrt(best.miss).toFixed(2), "lean", best.lean.toFixed(3)); return best.got; }); shade(all);
  return all.map((l) => { const f = l.q.w < 0 ? -1 : 1; return [l.c, k(l.p.x), k(l.p.y), k(l.p.z), k(l.q.x * f), k(l.q.y * f), k(l.q.z * f), k(l.size), l.dark]; });
}
// Four heaps, two for wide windows and two for phones, each in its own process.
const own = process.argv[3]; if (own) { process.stdout.write(JSON.stringify(one(SETS[own >> 1], +own + 1))); process.exit(); }
const heaps = await Promise.all([0, 1, 2, 3].map((i) => new Promise((ok, no) => { const p = execFile(process.execPath, [process.argv[1], tries, i], { maxBuffer: 1e8 }, (e, out) => e ? no(e) : ok(JSON.parse(out))); p.stderr.pipe(process.stderr); })));
const text = JSON.stringify({ wide: heaps.slice(0, 2), phone: heaps.slice(2) }); fs.writeFileSync("src/heap.json", text + "\n"); console.log("letters", heaps.map((h) => h.length).join(" "), "bytes", text.length);
