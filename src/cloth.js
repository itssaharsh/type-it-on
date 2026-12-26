// A T-shirt sewn from two pieces and hung by two pegs: extended position based dynamics on a triangle mesh. Inches in, metres out.
import * as THREE from "three";
import Delaunator from "delaunator";

export const INCH = 0.0254;
const quad = (a, c, b, n) => Array.from({ length: n }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
const line = (a, b, n) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; };

/** The outline, walked from the collar down the right side and back up the left; x to the right, y down, in inches. sewn: front and back are one there. */
function outline(neck) {
  const right = [
    { sewn: true, p: quad([3.6, 0], [6, .5], [8.2, 1.3], 5) }, { sewn: true, p: quad([8.2, 1.3], [10, 2], [11, 4.2], 4) }, { sewn: true, p: line([11, 4.2], [14.6, 10.2], 7) },
    { sewn: false, p: line([14.6, 10.2], [10.6, 12.4], 5) }, { sewn: true, p: line([10.6, 12.4], [9.9, 10.6], 2) }, { sewn: true, p: line([9.9, 10.6], [10.1, 28], 17) },
    { sewn: false, p: quad([10.1, 28], [5, 28.5], [0, 28.5], 10) } ];
  const pts = [], sewn = [], push = (q, s) => { pts.push(q); sewn.push(s); };
  for (const r of right) r.p.forEach((q, i) => push(q, r.sewn || (i === 0 && pts.length > 0 && sewn[sewn.length - 1])));
  push([0, 28.5], false); const half = pts.length - 1;
  for (let i = half - 1; i >= 0; i--) push([-pts[i][0], pts[i][1]], sewn[i]);
  for (const q of quad([-3.6, 0], [-2.9, neck * 1.02], [0, neck], 5).slice(1).concat(quad([0, neck], [2.9, neck * 1.02], [3.6, 0], 5))) push(q, false);
  return { pts, sewn };
}

/** Points, triangles and stitches of the whole shirt, once for all shirts. side: 0 front, 1 back, 2 sewn. */
export function pattern(h = 1.12) {
  const X = [], tri = [], side = [], grid = [];
  for (let y = .6, r = 0; y < 28.4; y += h * .87, r++) for (let x = -15 + (r % 2) * h / 2; x < 15; x += h) grid.push([x, y]);
  const seam = new Map(), key = (q) => q[0].toFixed(2) + "," + q[1].toFixed(2), pair = [];
  for (const [s, neck] of [[0, 3.3], [1, .9]]) {
    const { pts, sewn } = outline(neck), ids = [], all = [...pts];
    pts.forEach((q, i) => { const k = key(q); if (s && sewn[i] && seam.has(k)) { ids.push(seam.get(k)); return; } ids.push(X.length); if (!s && sewn[i]) seam.set(k, X.length); X.push(q); side.push(sewn[i] ? 2 : s); });
    grid.forEach((q, i) => { if (!inside(q, pts)) return; for (const b of pts) if (Math.hypot(b[0] - q[0], b[1] - q[1]) < h * .55) return; all.push(q); ids.push(X.length); (pair[i] ||= [])[s] = X.length; X.push(q); side.push(s); });
    const t = Delaunator.from(all).triangles;
    for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], m = [(all[a][0] + all[b][0] + all[c][0]) / 3, (all[a][1] + all[b][1] + all[c][1]) / 3]; if (inside(m, pts)) tri.push(s ? [ids[a], ids[c], ids[b], 1] : [ids[a], ids[b], ids[c], 0]); }
  }
  const edge = new Map(), add = (a, b, o) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a, e = edge.get(k); e ? e.push(o) : edge.set(k, [o]); };
  for (const [a, b, c] of tri) { add(a, b, c); add(b, c, a); add(c, a, b); }
  const D = (i, j) => Math.hypot(X[i][0] - X[j][0], X[i][1] - X[j][1]) * INCH, stretch = [], bend = [];
  for (const [k, o] of edge) { const a = Math.floor(k / 1e5), b = k % 1e5; stretch.push([a, b, D(a, b)]); if (o.length === 2 && side[o[0]] !== 1 - side[o[1]]) bend.push([o[0], o[1], D(o[0], o[1])]); }
  const flat = (l) => ({ at: Int32Array.from(l.flatMap(([a, b]) => [a * 3, b * 3])), rest: Float32Array.from(l, (e) => e[2]) }), look = [];
  // What is drawn: each piece has its own points on the seams, so that the light turns a real corner there.
  const draw = [0, 1].map((s) => { const own = new Map(), index = []; for (const t of tri) if (t[3] === s) for (const i of t.slice(0, 3)) { if (!own.has(i)) { own.set(i, look.length); look.push(i); } index.push(own.get(i)); } return index; });
  return { X, side, look: Int32Array.from(look), draw, stretch: flat(stretch), bend: flat(bend), pair: Int32Array.from(pair.filter((p) => p && p[0] !== undefined && p[1] !== undefined).flat()) };
}

export class Shirt {
  /** at: where the middle of the collar line hangs; peg: how far from the middle the two pegs hold it, in inches. */
  constructor(pat, material, { at = [0, 2.3, 0], peg = 6.2, seed = 1, scale = 1 } = {}) {
    const n = pat.X.length; this.pat = pat; this.n = n; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.w = new Float32Array(n).fill(1); this.at = at; this.scale = scale;
    this.pins = [-peg, peg].map((x) => { let best = 0, d = 1e9; pat.X.forEach(([a, b], i) => { if (pat.side[i] !== 2 || b > 3) return; const e = Math.abs(a - x); if (e < d) { d = e; best = i; } }); return best; });
    for (const i of this.pins) this.w[i] = 0; this.sag = .95;   // pegs a little closer together than the cloth is wide, so it hangs in folds
    pat.X.forEach(([x, y], i) => { const s = pat.side[i], bow = Math.max(0, 1 - Math.abs(x) / 11), k = i * 3; this.p[k] = at[0] + x * INCH * .985 * scale; this.p[k + 1] = at[1] - y * INCH * scale; this.p[k + 2] = at[2] + (s === 0 ? 1 : s === 1 ? -1 : 0) * .012 * bow + Math.sin(x * .7 + seed) * .004; });
    for (const i of this.pins) this.p[i * 3] = at[0] + pat.X[i][0] * INCH * this.sag * scale;
    this.q.set(this.p);
    const m = pat.look.length, uv = new Float32Array(m * 2), g = this.geometry = new THREE.BufferGeometry(); pat.look.forEach((i, k) => { uv[k * 2] = pat.X[i][0]; uv[k * 2 + 1] = pat.X[i][1]; });
    for (const name of ["position", "normal"]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(m * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(pat.draw.flat());
    g.addGroup(0, pat.draw[0].length, 0); g.addGroup(pat.draw[0].length, pat.draw[1].length, 1);
    this.mesh = new THREE.Mesh(g, material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.normals();
  }
  normals() { const { p, pat, geometry: g } = this, a = g.attributes.position; pat.look.forEach((i, k) => { a.array[k * 3] = p[i * 3]; a.array[k * 3 + 1] = p[i * 3 + 1]; a.array[k * 3 + 2] = p[i * 3 + 2]; }); a.needsUpdate = true; g.computeVertexNormals(); }
  /** A push at a place on the cloth (inches), as when a letter lands. */
  thump(x, y, force = .5, r = 3.2) { this.pat.X.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - y); if (d < r * 2 && this.w[i]) this.q[i * 3 + 2] += force * .004 * Math.exp(-d * d / (r * r)); }); }
  step(dt, wind, t, wall = -1) {
    const { p, q, w, n, pat } = this, sub = 5, h = dt / sub, g = -9.8 * h * h;
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < n; i++) { if (!w[i]) continue; const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2], f = wind(x, y, t) * h * h, d = .9965; p[k] = x + (x - q[k]) * d + f * .25; p[k + 1] = y + (y - q[k + 1]) * d + g; p[k + 2] = z + (z - q[k + 2]) * d + f; q[k] = x; q[k + 1] = y; q[k + 2] = z; }
      this.solve(pat.stretch, 2e-9 / (h * h)); this.solve(pat.bend, 6e-6 / (h * h));
      for (let k = 0; k < pat.pair.length; k += 2) { const i = pat.pair[k] * 3 + 2, j = pat.pair[k + 1] * 3 + 2, gap = .009 - (p[i] - p[j]); if (gap > 0) { p[i] += gap / 2; p[j] -= gap / 2; } }
      for (let k = 2; k < n * 3; k += 3) if (p[k] < wall) { p[k] = wall; q[k - 2] = p[k - 2]; }
    }
  }
  solve({ at, rest }, alpha) {
    const { p, w, scale } = this;
    for (let c = 0, n = rest.length; c < n; c++) {
      const i = at[c * 2], j = at[c * 2 + 1], wa = w[i / 3], wb = w[j / 3], ws = wa + wb; if (ws === 0) continue;
      const dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, m = (l - rest[c] * scale) / (l * (ws + alpha)), a = m * wa, b = m * wb;
      p[i] -= dx * a; p[i + 1] -= dy * a; p[i + 2] -= dz * a; p[j] += dx * b; p[j + 1] += dy * b; p[j + 2] += dz * b;
    }
  }
}
