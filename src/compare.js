// How far apart the same words sit in two pictures of the same person.
/** The dark of the ink against the cloth around it, for a crop of the picture at photo size. */
function inkOf(print, [x0, y0, w, h]) {
  const s = print.target.width / print.w, raw = new Uint8Array(w * s * h * s * 4), out = new Float32Array(w * h); print.gl.readRenderTargetPixels(print.target, x0 * s, y0 * s, w * s, h * s, raw);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = ((y * s + j) * w * s + x * s + i) * 4; v += raw[k] + raw[k + 1] + raw[k + 2] + 3 * (255 - raw[k + 3]); } out[y * w + x] = v / (765 * s * s); }
  return out.map((v) => Math.max(0, .5 - v));
}
/** The shift that brings b's words onto a's: {x, y} in photo pixels, and how well they then agree (1 is the same). */
export function shiftOf(a, b, w, h, reach = 24) {
  // Only the place where a has words counts, so that arms and folds do not.
  let best = { x: 0, y: 0, same: -1 }, x0 = w, x1 = 0, y0 = h, y1 = 0; for (let y = reach; y < h - reach; y++) for (let x = reach; x < w - reach; x++) if (a[y * w + x] > .12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { let ab = 0, aa = 0, bb = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = a[y * w + x], q = b[(y + dy) * w + x + dx]; ab += p * q; aa += p * p; bb += q * q; } const same = ab / (Math.sqrt(aa * bb) || 1); if (same > best.same) best = { x: dx, y: dy, same }; }
  return best;
}
export function apart(ours, theirs, map) { const xs = map.pts.map((p) => p[0]), ys = map.pts.map((p) => p[1]), x0 = Math.floor(Math.min(...xs)) - 26, y0 = Math.floor(Math.min(...ys)) - 26, box = [x0, y0, Math.ceil(Math.max(...xs)) + 26 - x0, Math.ceil(Math.max(...ys)) + 26 - y0]; return shiftOf(inkOf(ours, box), inkOf(theirs, box), box[2], box[3]); }
