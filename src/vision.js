// Finds the person and the shirt in a photo, in the browser. The photo does not leave the page.
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
let models;

/** Loads the two models once (about 40 MB with the engine). A failed load can be tried again. */
export function loadVision() {
  return (models ??= (async () => {
    const { FilesetResolver, ImageSegmenter, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/vision");
    const base = (name) => ({ baseOptions: { modelAssetPath: "/vision/" + name, delegate: "CPU" }, runningMode: "IMAGE" });
    const [pose, parts] = await Promise.all([
      PoseLandmarker.createFromOptions(files, { ...base("pose_landmarker_full.task"), numPoses: 2 }),
      ImageSegmenter.createFromOptions(files, { ...base("selfie_multiclass_256x256.tflite"), outputConfidenceMasks: true, outputCategoryMask: false }),
    ]);
    return { pose, parts };
  })().catch((e) => { models = undefined; throw e; }));
}

// Two box passes with a running sum: soft enough here, and the time does not grow with r.
function blur(src, w, h, r) {
  const a = Float32Array.from(src), b = new Float32Array(w * h), n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let q = a[o] * (r + 1);
      for (let x = 1; x <= r; x++) q += a[o + Math.min(x, w - 1)];
      for (let x = 0; x < w; x++) { b[o + x] = q / n; q += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    const q = new Float32Array(w);
    for (let y = -r; y <= r; y++) { const o = clamp(y, 0, h - 1) * w; for (let x = 0; x < w; x++) q[x] += b[o + x]; }
    for (let y = 0; y < h; y++) {
      const o = y * w, add = Math.min(h - 1, y + r + 1) * w, sub = Math.max(0, y - r) * w;
      for (let x = 0; x < w; x++) { a[o + x] = q[x] / n; q[x] += b[add + x] - b[sub + x]; }
    }
  }
  return a;
}

const canvas = (w, h) => new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
const rest = () => new Promise((k) => setTimeout(k)); // lets the page draw between two slow steps

/** Who is in the picture: count, and of the largest one 33 body points in pixels [x, y, visibility] and the turn away from us in radians. */
function people(pose, source, w, h) {
  const found = pose.detect(source), size = (p) => Math.hypot((p[11].x - p[12].x) * w, (p[11].y - p[12].y) * h) + Math.hypot((p[11].x - p[23].x) * w, (p[11].y - p[23].y) * h);
  const order = found.landmarks.map((p, i) => ({ p, i, s: size(p) })).sort((a, b) => b.s - a.s);
  if (!order.length) return { count: 0 };
  const [{ p, i, s }] = order, z = found.worldLandmarks[i];
  return {
    count: order.filter((o) => o.s > s * 0.3).length, // passers-by far behind do not count
    body: p.map((q) => [q.x * w, q.y * h, q.visibility ?? 1]),
    turn: Math.atan2(z[11].z - z[12].z, z[11].x - z[12].x),
  };
}

// The model sees 256 x 256 pixels. Several squares along the body give it more detail than one look at the whole picture.
function squares(body, w, h) {
  const mid = (a, b) => [(body[a][0] + body[b][0]) / 2, (body[a][1] + body[b][1]) / 2], S = mid(11, 12), H = mid(23, 24), K = mid(25, 26), A = mid(27, 28);
  const sw = Math.abs(body[11][0] - body[12][0]), tl = Math.hypot(H[0] - S[0], H[1] - S[1]), neck = S[1] - body[0][1];
  const at = (x, y, s) => ({ x: x - s / 2, y: y - s / 2, s });
  const xs = body.map((p) => p[0]), ys = body.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - neck * 1.2, y1 = Math.max(...ys);
  return [
    at((x0 + x1) / 2, (y0 + Math.min(y1, h)) / 2, Math.max(x1 - x0, Math.min(y1, h) - y0) * 1.15),
    // two looks at the middle: in one alone a striped shirt got a hole
    at((S[0] + H[0]) / 2, S[1] + tl * 0.15, Math.max(tl * 1.4, sw * 2.1)),
    at((S[0] + H[0]) / 2, H[1] - tl * 0.2, Math.max(tl * 1.4, sw * 2.1)),
    at(body[0][0], body[0][1] + neck * 0.05, neck * 2.5),
    at((H[0] + K[0]) / 2, (H[1] + K[1]) / 2, Math.max(sw * 1.6, tl * 1.4)),
    at((K[0] + A[0]) / 2, (K[1] + A[1]) / 2, Math.max(sw * 1.6, tl * 1.4)),
  ].filter((q) => q.y < h && q.y + q.s > 0);
}

async function segment(parts, source, list, w, h) {
  const n = w * h, sum = new Float32Array(n), out = [0, 1, 4].map(() => new Float32Array(n)), k = canvas(256, 256);
  k.imageSmoothingQuality = "high";
  for (const { x, y, s } of list) {
    k.clearRect(0, 0, 256, 256);
    k.drawImage(source, x, y, s, s, 0, 0, 256, 256);
    const r = parts.segment(k.canvas), m = [0, 1, 4].map((c) => r.confidenceMasks[c].getAsFloat32Array().slice()), mw = r.confidenceMasks[0].width, mh = r.confidenceMasks[0].height;
    r.close();
    for (let Y = Math.max(0, Math.ceil(y)); Y < Math.min(h, y + s); Y++) for (let X = Math.max(0, Math.ceil(x)); X < Math.min(w, x + s); X++) {
      const u = clamp((X + 0.5 - x) / s * mw - 0.5, 0, mw - 1.01), v = clamp((Y + 0.5 - y) / s * mh - 0.5, 0, mh - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * mw + i;
      // a square counts most in its middle, and a small one more than a large one
      const edge = (t, open) => (open ? 1 : clamp(t * 6)), q = edge((X - x) / s, x < 0) * edge((x + s - X) / s, x + s > w) * edge((Y - y) / s, y < 0) * edge((y + s - Y) / s, y + s > h) / s ** 2 + 1e-12, at = Y * w + X;
      sum[at] += q;
      for (let c = 0; c < 3; c++) out[c][at] += q * ((m[c][o] * (1 - f) + m[c][o + 1] * f) * (1 - g) + (m[c][o + mw] * (1 - f) + m[c][o + mw + 1] * f) * g);
    }
    await rest();
  }
  const [none, hair, cloth] = out;
  for (let i = 0; i < n; i++) { if (!sum[i]) { none[i] = 1; continue; } none[i] /= sum[i]; hair[i] /= sum[i]; cloth[i] /= sum[i]; }
  return { person: none.map((v) => 1 - v), hair, cloth };
}


const over = (rgba, c, w8, n) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = rgba[i * 4 + c] / 255 * w8[i]; return o; };
/** Mean colour round every pixel of the pixels where on is 1, and how much it varies there. */
function around(rgba, on, w, h, r) {
  const n = w * h, d = blur(on, w, h, r), square = new Float32Array(n);
  const mean = [0, 1, 2].map((c) => { const v = over(rgba, c, on, n); for (let i = 0; i < n; i++) square[i] += v[i] * v[i]; const m = blur(v, w, h, r); for (let i = 0; i < n; i++) m[i] /= Math.max(d[i], 1e-4); return m; });
  const spread = blur(square, w, h, r);
  for (let i = 0; i < n; i++) spread[i] = Math.max(0, spread[i] / Math.max(d[i], 1e-4) - mean[0][i] ** 2 - mean[1][i] ** 2 - mean[2][i] ** 2);
  return { mean, spread, d };
}

/** From the model's soft mask to a clean edge. Skin and cloth: the soft edge is made firm, a little inside the outline.
 *  Hair: how much of each pixel is hair is read from its colour, between the hair's and the background's beside it.
 *  A guided filter was worse than both here: it leaked into pale skies and pavements. */
function matte(rgba, person, hair, w, h, r) {
  const p = person.map((v) => clamp((v - 0.15) / 0.75)), sure = (test) => blur(p.map((v) => (test(v) ? 1 : 0)), w, h, r).map((v) => (v > 0.999 ? 1 : 0));
  const inside = sure((v) => v > 0.95), outside = sure((v) => v < 0.05), F = around(rgba, inside, w, h, r * 3), B = around(rgba, outside, w, h, r * 3), near = blur(hair, w, h, r * 2);
  return p.map((soft, i) => {
    const firm = clamp((soft - 0.5) / 0.4), much = clamp((near[i] - 0.03) * 6);
    if (!much || F.d[i] < 1e-3 || B.d[i] < 1e-3) return firm;
    if (inside[i] || outside[i]) return inside[i];
    let d = 0, q = 0;
    for (let c = 0; c < 3; c++) { const b = B.mean[c][i], f = F.mean[c][i] - b; d += f * f; q += (rgba[i * 4 + c] / 255 - b) * f; }
    const trust = d / (d + 4 * (F.spread[i] + B.spread[i]) + 0.01);
    return firm + (clamp((q / Math.max(d, 1e-4) - 0.08) / 0.84) - firm) * much * trust;
  });
}
/** Leaves only the person we found: no holes in the chest, nobody walking by behind. */
function onlyThem(person, body, w, h) {
  const [L, R, HL, HR] = [body[11], body[12], body[23], body[24]], top = (L[1] + R[1]) / 2, end = (HL[1] + HR[1]) / 2, mix = (a, b, t) => a + (b - a) * t;
  for (let y = Math.max(0, Math.ceil(top)); y < Math.min(h, end); y++) {
    const t = (y - top) / (end - top), a = mix(R[0], HR[0], t), b = mix(L[0], HL[0], t), in10 = (b - a) * 0.1;
    for (let x = Math.max(0, Math.ceil(a + in10)); x < Math.min(w, b - in10); x++) person[y * w + x] = 1;
  }
  const seen = new Uint8Array(w * h), stack = [clamp(Math.round((top + end) / 2), 0, h - 1) * w + clamp(Math.round((L[0] + R[0]) / 2), 0, w - 1)];
  while (stack.length) {
    const i = stack.pop(), x = i % w;
    if (seen[i] || person[i] < 0.3) continue;
    seen[i] = 1;
    if (x) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  for (let i = 0; i < person.length; i++) if (person[i] >= 0.3 && !seen[i]) person[i] = 0;
}

/** Looks at a picture. person, shirt and clothes (trousers too) are masks of its size, 0 to 255, one byte a pixel; null unless there is exactly one person.
 *  landmarks: left shoulder, right shoulder, left hip, right hip (theirs, not ours), in pixels. */
export async function look(bitmap) {
  const { pose, parts } = await loadVision(), { width: w, height: h } = bitmap, cx = canvas(w, h);
  cx.drawImage(bitmap, 0, 0);
  const found = people(pose, cx.canvas, w, h), { count, body } = found;
  if (count !== 1) return { ...found, w, h, person: null, shirt: null, landmarks: null };
  await rest();
  const list = squares(body, w, h), { person, hair, cloth } = await segment(parts, cx.canvas, list, w, h);
  onlyThem(person, body, w, h);
  const alpha = matte(cx.getImageData(0, 0, w, h).data, person, hair, w, h, Math.max(2, Math.round(list[1].s / 170)));
  // trousers are cloth to the model too: the shirt ends a little below the hips
  const hips = (body[23][1] + body[24][1]) / 2, end = hips + (hips - (body[11][1] + body[12][1]) / 2) * 0.2;
  const clothes = cloth.map((v, i) => Math.min(clamp((v - 0.45) / 0.3), alpha[i])), shirt = clothes.map((v, i) => (i / w < end ? v : 0)), bytes = (m) => Uint8ClampedArray.from(m, (v) => v * 255);
  return { ...found, w, h, person: bytes(alpha), shirt: bytes(shirt), clothes: bytes(clothes), landmarks: [11, 12, 23, 24].map((i) => body[i].slice(0, 2).map((v) => Math.round(v * 10) / 10)) };
}

/** What is wrong with the photo for a try-on, as a sentence for the person in it, or "". Takes what look() gives. */
export function miss({ count, body, turn, w, h }) {
  if (!count) return "We cannot find a person in this photo. Choose one with you in the middle.";
  if (count > 1) return "There is more than one person here. Choose a photo with only you in it.";
  const [L, R] = [body[11], body[12]], inside = ([x, y, seen]) => x > 0 && x < w && y > 0 && y < h * 0.99 && seen > 0.5;
  if (![11, 12, 23, 24].every((i) => inside(body[i]))) return "We need to see you from your head to below your hips. Take a step back and try again.";
  if (Math.abs(turn) > 0.7 || L[0] < R[0]) return "Please face the camera, so that we see the front of your shirt.";
  // shortcut: 150 px between the shoulders is a guess from one photo (221 px, read very well); set it anew when more photos went through
  if (L[0] - R[0] < 150) return "You are too small in this photo. Come closer, or choose a larger picture.";
  return "";
}

/** The person with the piece that was found on them: where our marks were read there is cloth, whatever the model thinks of a loud print. parts: the picture /api/fit gives.
 *  What the try-on (after) left as it was keeps the cut of the photo before it: {picture, person}. Changes person. */
export function withPiece(person, parts, w, h, after, before) {
  const pixels = (picture, filter = "none") => { const x = canvas(w, h); x.filter = filter; x.drawImage(picture, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
  const cloth = pixels(parts), [a, b] = before?.person.length === person.length ? [after, before.picture].map((p) => pixels(p, "blur(2px)")) : [];
  const changed = a && person.map((_, i) => (Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2]) < 30 ? 0 : 255));
  if (a) { const x = canvas(w, h), d = x.createImageData(w, h); changed.forEach((v, i) => { d.data[i * 4 + 3] = v; }); x.putImageData(d, 0, 0); const wide = pixels(x.canvas, "blur(4px)"); changed.forEach((_, i) => { changed[i] = wide[i * 4 + 3] > 40; }); } // a speck that looks the same inside what changed is chance
  const use = a && changed.reduce((n, v) => n + v, 0) < .6 * changed.length; // another picture altogether: no use
  const x = canvas(w, h), d = x.createImageData(w, h); for (let i = 3; i < cloth.length; i += 4) d.data[i] = cloth[i - 3] ? 255 : 0;
  const fill = (test, filter) => { for (let i = 0; i < person.length; i++) d.data[i * 4 + 3] = test(i); x.putImageData(d, 0, 0); return pixels(x.canvas, filter); };
  x.putImageData(d, 0, 0); const soft = pixels(x.canvas, "blur(1.8px)"), near = pixels(x.canvas, "blur(6px)"); // no saw teeth along the cloth
  if (use) for (let i = 0; i < person.length; i++) if (!changed[i]) person[i] = before.person[i];
  // Beside the cloth, what is thinner than a finger and not white like our pieces is a strip of the old background.
  const seen = a ?? pixels(after, "blur(2px)"), white = (i) => { const c = [seen[i * 4], seen[i * 4 + 1], seen[i * 4 + 2]], low = Math.min(...c); return low > 125 && Math.max(...c) - low < 40; };
  const beside = fill((i) => (person[i] > 127 && !cloth[i * 4] ? 255 : 0), "blur(4px)"), thick = fill((i) => (beside[i * 4 + 3] > 190 ? 255 : 0), "blur(5px)");
  for (let i = 0; i < person.length; i++) { if (near[i * 4 + 3] > 6 && thick[i * 4 + 3] < 20 && !white(i)) person[i] = 0; person[i] = Math.max(Math.min(255, (soft[i * 4 + 3] - 76) * 2.5), person[i]); }
  // Along the cloth one calm line, without the little steps of both masks; hair and hands stay as they are.
  const line = fill((i) => person[i], "blur(5px)");
  for (let i = 0; i < person.length; i++) { const k = Math.min(1, near[i * 4 + 3] / 60); person[i] = person[i] * (1 - k) + k * Math.max(0, Math.min(255, (line[i * 4 + 3] - 100) * 4.6)); }
  return person;
}

/** A mask from look() as a grey PNG, white = person or shirt. */
export function maskPng(mask, w, h) {
  const cx = canvas(w, h), d = cx.createImageData(w, h);
  for (let i = 0; i < mask.length; i++) { d.data.fill(mask[i], i * 4, i * 4 + 3); d.data[i * 4 + 3] = 255; }
  cx.putImageData(d, 0, 0);
  return cx.canvas.convertToBlob({ type: "image/png" });
}

/** For whoever cuts the person out: puts the person's own colour into the edge pixels, which hold some of the background, and the mask (0 to 255) into alpha. Changes rgba. */
export function cleanEdge(rgba, mask, w, h, r = 2) {
  const inside = Float32Array.from(mask, (v) => (v > 247 ? 1 : 0)), near = around(rgba, inside, w, h, r), wide = around(rgba, inside, w, h, r * 5);
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] && !inside[i]) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = 255 * (near.d[i] > 0.02 ? near : wide).mean[c][i];
    rgba[i * 4 + 3] = mask[i];
  }
  return rgba;
}

/** The photo with clean edges for a cut-out: the same picture, ready to stand on any colour. */
export async function trim(photo, cut) {
  if (!cut) return photo;
  const w = photo.width, h = photo.height, x = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  x.drawImage(cut, 0, 0, w, h);
  const m = x.getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h).map((_, i) => m[i * 4]);
  x.drawImage(photo, 0, 0);
  const d = x.getImageData(0, 0, w, h);
  cleanEdge(d.data, mask, w, h);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; // the cut itself stays a picture of its own
  return createImageBitmap(d, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}
