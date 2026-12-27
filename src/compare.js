// How far apart the same words sit in two pictures of the same person.
/** The dark of the ink against the cloth around it, for a crop of the picture at photo size. Coloured ink counts by its weakest colour. */
function inkOf(print, [x0, y0, w, h]) {
  const s = print.target.width / print.w, raw = new Uint8Array(w * s * h * s * 4), out = new Float32Array(w * h); print.gl.readRenderTargetPixels(print.target, x0 * s, y0 * s, w * s, h * s, raw);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = ((y * s + j) * w * s + x * s + i) * 4; v += Math.min(raw[k], raw[k + 1], raw[k + 2]) + 255 - raw[k + 3]; } out[y * w + x] = Math.max(0, .5 - v / (255 * s * s)); }
  return out;
}
// Letters drawn a little larger or bolder still have to count as the same, so both are softened first.
function soften(a, w, h, r = 2) { const b = new Float32Array(w * h), c = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = r; x < w - r; x++) { let q = 0; for (let i = -r; i <= r; i++) q += a[y * w + x + i]; b[y * w + x] = q; } for (let y = r; y < h - r; y++) for (let x = 0; x < w; x++) { let q = 0; for (let i = -r; i <= r; i++) q += b[(y + i) * w + x]; c[y * w + x] = q / (2 * r + 1) ** 2; } return c; }
/** The shift that brings b's words onto a's: {x, y} in photo pixels, and how well they then agree (1 is the same). The words of a lie at least reach from every side. */
export function shiftOf(a, b, w, h, reach = 24) {
  let best = { x: 0, y: 0, same: -1 };
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { let n = 0, sa = 0, sb = 0, ab = 0, aa = 0, bb = 0; for (let y = reach; y < h - reach; y++) for (let x = reach; x < w - reach; x++) { const p = a[y * w + x], q = b[(y + dy) * w + x + dx]; n++; sa += p; sb += q; ab += p * q; aa += p * p; bb += q * q; } const same = (ab - sa * sb / n) / (Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n)) || 1); if (same > best.same) best = { x: dx, y: dy, same }; }
  return best;
}
/** Where a sheet has words, in inches: [left, top, right, bottom]. */
function wordsOn(sheet) {
  const c = document.createElement("canvas"); c.width = 120; c.height = 150; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(sheet, 0, 0, 120, 150); const d = x.getImageData(0, 0, 120, 150).data, b = [120, 150, 0, 0];
  for (let i = 0; i < 18000; i++) if (d[i * 4 + 3] > 40) { const u = i % 120, v = (i / 120) | 0; b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.max(b[2], u + 1); b[3] = Math.max(b[3], v + 1); } return b.map((v) => v / 10);
}
/** From here on two pictures show the same words. 48 wrong prints agreed .11 to .30, Clothsy's real one .72, moved and smaller copies .69 to .71. */
export const SAME = .5;
/** The shift between our picture and Clothsy's for the words of a sheet, and its length in millimetres of cloth. */
export function apart(ours, theirs, sheet, reach = 24) {
  const [l, t, r, b] = wordsOn(sheet), rim = [0, .25, .5, .75, 1].flatMap((k) => [ours.where(l + (r - l) * k, t), ours.where(l + (r - l) * k, b), ours.where(l, t + (b - t) * k), ours.where(r, t + (b - t) * k)]), xs = rim.map((p) => p[0]), ys = rim.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - reach), y0 = Math.max(0, Math.floor(Math.min(...ys)) - reach), w = Math.min(ours.w, Math.ceil(Math.max(...xs)) + reach) - x0, h = Math.min(ours.h, Math.ceil(Math.max(...ys)) + reach) - y0, box = [x0, y0, w, h], [a, c] = [ours, theirs].map((p) => soften(inkOf(p, box), w, h)), d = shiftOf(a, c, w, h, reach);
  return { ...d, mm: Math.hypot(d.x, d.y) / inch(ours) * 25.4 };
}
/** Photo pixels to one inch of cloth, across the chest. */
export const inch = (print) => { const [a, b] = [print.where(9, 7), print.where(3, 7)]; return Math.hypot(a[0] - b[0], a[1] - b[1]) / 6 / ((print.words?.[2] ?? 12) / 12); };
