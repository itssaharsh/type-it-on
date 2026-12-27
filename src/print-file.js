// What the print shop gets: a zip with a folder for each piece, in it a PNG for every place that is printed, a READ-ME and the order list.
// A file is painted, read and packed in strips, so that no canvas is larger than a phone allows; empty is bare cloth, and blue stands for the lines to cut along.
import { PIECES, CLOTHS, plan, inkOn } from "./look.js";
import { FACES, fontOf, set, patch } from "./type.js";
import { DESIGNS } from "./designs.js";
import { piles, saysOn, orderCsv, designName, nounOf } from "./order.js";
import { fileBase } from "./order-view.js";
import { PNG_SIG, be32, concat, crc32, pngChunk, pngWithDpi, utf8 } from "./label.js";

const CLOTH_DPI = 150, SPOT_DPI = 300, MORE = 0.5, LINE = 0.02, NOTCH = 0.25, ROOM = MORE + NOTCH + 0.05;
const JACKET_INK = "#fff3dc"; // as in dress.js
const PARTS = { front: "front", back: "back", left: "right-sleeve", right: "left-sleeve" }; // the page names them as seen, a shop as worn
/** The largest box of a given shape at the top of a place, as in dress.js: [x, y, w, h]. */
const fit = ([, x, y, w, h], tall) => { const wide = Math.min(w, h / tall); return [x + (w - wide) / 2, y, wide, wide * tall]; };
const designOf = (look, own) => (look.pattern === "own" ? own : DESIGNS.find((d) => d.id === look.pattern));
const inches = (n) => String(Math.round(n * 10) / 10);

/** Every PNG of the order: { name, w, h (inches), dpi, about, ink } and either { part, polygons, tile, band, words } or { rect, what, says }. */
export function printJobs({ look, people, heads, own }) {
  const p = plan(look, { repeats: Boolean(designOf(look, own)?.repeat) }), ink = inkOn(look.cloth, look.ink), used = new Set(), jobs = [];
  const add = (folder, name, job) => {
    let path = folder + "/" + name, n = 1;
    while (used.has(path)) path = folder + "/" + name + "-" + ++n;
    used.add(path);
    jobs.push({ folder, name: path + ".png", ...job });
  };
  for (const { piece, people: who } of piles(people, look.wear)) {
    const top = heads[piece] ?? heads.tshirt, over = Boolean(top.over), main = over ? heads[top.over] : top, folder = fileBase(PIECES[piece]), chest = (over && top.area.under) || main.area.chest;
    // How a file of the jacket and one of the piece below it are named and inked. The sleeves are those of the jacket, if it has any.
    const under = { head: main, pre: over ? fileBase(PIECES[top.over]) + "-" : "", of: over ? " of the " + nounOf(top.over) : "", ink }, outer = over ? { head: top, pre: "jacket-", of: " of the jacket", ink: JACKET_INK } : under, arms = top.area.sleeve ? outer : under, on = p.only ? arms : under, cut = on.head;
    if (p.repeat || p.border) for (const [part, name] of Object.entries(PARTS)) {
      const polygons = cut.outline?.[part]; if (!polygons || (p.only && part !== "left" && part !== "right")) continue;
      const xs = polygons.flat().map((q) => q[0]), ys = polygons.flat().map((q) => q[1]), box = [Math.min(...xs) - ROOM, Math.min(...ys) - ROOM], tall = cut.area.border?.hem ?? 3, hem = part === "front" || part === "back" ? cut.hem.front : cut.hem.sleeve, label = name.replace("-", " ") + on.of;
      const words = p.repeat && p.chest === "words" && part === chest[0] ? fit(chest, 1.25) : null;
      add(folder, on.pre + name, { dpi: CLOTH_DPI, ink: on.ink, label, polygons, box, w: Math.max(...xs) + ROOM - box[0], h: Math.max(...ys) + ROOM - box[1], tile: p.repeat, band: p.border && hem ? { tall, hem } : null, words,
        about: "The " + label + (p.repeat ? ", whole cloth" + (words ? " with the words on it" : "") : ", only the edge is printed") + "." });
    }
    const spot = (what, area, on, name) => {
      if (!what || !area) return;
      let [x, y, w, h] = fit(area, what === "words" ? 1.25 : 1);
      const pad = what === "words" ? w / 12 : 0; // the signs above a Hindi line reach out of the print area
      x -= pad; y -= pad; w += 2 * pad; h += pad;
      const rect = [x, y, w, h], about = (what === "words" ? "The words" : designName(look.pattern)) + " for the " + name.replace("-", " ") + on.of + ". Top edge " + inches(y) + " in below the top of the shoulder, in the middle.";
      if (what === "spot" && look.pattern === "number") for (const one of who) add(folder, on.pre + name + "-" + fileBase(one.name + " " + (one.number ?? ""), "person"), { dpi: SPOT_DPI, ink: on.ink, rect, w, h, pad, what, says: saysOn(look, one), about: "For " + one.name + ". " + about });
      else add(folder, on.pre + name, { dpi: SPOT_DPI, ink: on.ink, rect, w, h, pad, what, says: look.text, about });
    };
    if (!p.repeat || p.only) spot(p.chest, chest, under, "chest");
    spot(p.back, top.area.back, outer, "back");
    spot(p.sleeve, arms.head.area.sleeve, arms, PARTS.left);
  }
  return jobs;
}

/** The ink and its deeper shade, as src/clothes.js mixes them: [r, g, b] for how deep it is, 0 to 255. */
export function shades(hex) {
  const lin = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return Array.from({ length: 256 }, (_, g) => lin.map((v) => { v *= 1 - 0.58 * g / 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }));
}
const hexOf = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");

/** 32 steps from nothing to full: nobody sees them on cloth, and soft dye packs to half the size. */
const LEVELS = Uint8Array.from({ length: 256 }, (_, v) => Math.round(Math.round(v / 255 * 31) * 255 / 31));

/** From the map (red how much ink, green how deep, blue a line) to ink on nothing. */
export function inked(rgba, table) {
  const px = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
  for (let i = 0; i < px.length; i++) {
    const v = px[i], r = v & 255, b = (v >>> 16) & 255, a = v >>> 24, most = b > r ? b : r;
    px[i] = (LEVELS[a === 255 ? most : Math.round(most * a / 255)] << 24) | (b > r ? 0 : table[LEVELS[(v >>> 8) & 255]]);
  }
}

/** A PNG in true colour. rows(y, n): RGBA of n rows from y. */
export async function png(w, h, dpi, rows, breath = () => {}) {
  const pack = new CompressionStream("deflate"), packed = new Response(pack.readable).arrayBuffer(), into = pack.writable.getWriter(), long = w * 4, strip = Math.max(1, Math.floor(4e6 / w));
  let above = new Uint8Array(long);
  for (let y = 0; y < h; y += strip) {
    const n = Math.min(strip, h - y), from = rows(y, n), out = new Uint8Array(n * (long + 1));
    for (let j = 0, o = 0; j < n; j++) {
      const at = j * long;
      out[o++] = 2; // what changed since the row above: flat ink becomes zeros, and those pack to nothing
      if (j) for (let i = 0; i < long; i++) out[o++] = from[at + i] - from[at + i - long];
      else for (let i = 0; i < long; i++) out[o++] = from[i] - above[i];
    }
    above = from.slice((n - 1) * long, n * long);
    await into.write(out);
    await breath();
  }
  await into.close();
  const none = new Uint8Array();
  return pngWithDpi(concat([Uint8Array.from(PNG_SIG), pngChunk("IHDR", Uint8Array.from([...be32(w), ...be32(h), 8, 6, 0, 0, 0])), pngChunk("IDAT", new Uint8Array(await packed)), pngChunk("IEND", none)]), dpi);
}

/** A zip whose files lie in it as they are: PNGs are packed already. files: [[name, bytes], ...]. */
export function zip(files, now = new Date()) {
  const le = (n, size) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255), parts = [], list = []; let at = 0;
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  for (const [name, bytes] of files) {
    const id = utf8(name), same = [...le(0x0800, 2), 0, 0, ...le(time, 2), ...le(day, 2), ...le(crc32(bytes), 4), ...le(bytes.length, 4), ...le(bytes.length, 4), ...le(id.length, 2), 0, 0]; // 0x0800: the name is UTF-8
    list.push(Uint8Array.from([0x50, 0x4b, 1, 2, 20, 0, 20, 0, ...same, ...le(0, 10), ...le(at, 4), ...id]));
    const head = Uint8Array.from([0x50, 0x4b, 3, 4, 20, 0, ...same, ...id]);
    parts.push(head, bytes);
    at += head.length + bytes.length;
  }
  const size = list.reduce((n, b) => n + b.length, 0);
  return new Blob([...parts, ...list, Uint8Array.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le(files.length, 2), ...le(files.length, 2), ...le(size, 4), ...le(at, 4), 0, 0])], { type: "application/zip" });
}

export function readMe({ look, people, heads, own }, jobs) {
  const design = designOf(look, own), p = plan(look, { repeats: Boolean(design?.repeat) }), ink = inkOn(look.cloth, look.ink), cream = jobs.some((j) => j.ink !== ink), whole = jobs.find((j) => j.tile), cut = jobs.find((j) => j.polygons), lines = ["PRINT FILE", ""];
  for (const { piece, people: who, sizes } of piles(people, look.wear)) {
    const folder = fileBase(PIECES[piece]), mine = jobs.filter((j) => j.folder === folder), open = who.length - sizes.reduce((n, [, k]) => n + k, 0);
    lines.push(PIECES[piece].toUpperCase() + ", " + who.length + " in all: " + [...sizes.map(([s, k]) => k + " x " + s), open && open + " x size not known yet"].filter(Boolean).join(", "));
    const { over } = heads[piece] ?? heads.tshirt;
    if (over) lines.push("Hangs open over a " + nounOf(over) + ". Each needs both.");
    if (!heads[piece]) lines.push("Drawn on the shape of a T-shirt for now.");
    if ((p.repeat || p.border) && !mine.some((j) => j.polygons)) lines.push("The pattern of this piece is not ready yet, so the files for its cloth are missing.");
    for (const j of mine) lines.push("  " + j.name, "    " + inches(j.w) + " x " + inches(j.h) + " in, " + j.dpi + " dpi. " + j.about);
    lines.push("");
  }
  lines.push("COLOURS", "Cloth " + CLOTHS[look.cloth] + ". Ink " + ink + (design ? ", its deeper shade " + hexOf(shades(ink)[255]) : "") + "." + (cream ? " On the jacket " + JACKET_INK + (design ? ", deeper " + hexOf(shades(JACKET_INK)[255]) : "") + "." : ""), "The files have no background: where a file is empty, the cloth stays bare.", "");
  lines.push("HOW TO PRINT", "Print at 100 percent. The true size is in each file.");
  if (cut) {
    const front = cut.polygons.flat().map((q) => q[0]);
    lines.push("Cloth: cut along the thin black line. Seams and hems are half an inch inside it. The short marks show the middle.", "The shapes are one size: the " + cut.label + " is " + inches(Math.max(...front) - Math.min(...front)) + " in wide without the half inch. For other sizes use your own pattern." + (whole ? " The design comes again every " + inches(design.repeat[0]) + " x " + inches(design.repeat[1]) + " in." : ""));
  }
  if (p.only) lines.push("Only the two sleeves are printed, the rest stays plain.");
  else if (whole) lines.push("Collars, cuffs, hoods and ribs have no file: they stay plain, or are cut from what is left of the cloth.");
  lines.push("Left and right are those of the person who wears it.", "", "order.csv says who gets what, in which size.", "");
  return lines.join("\r\n");
}

/** look: the state; people: [{ id, name, size, number }]; heads: the heads of the pieces; own: the visitor's design, made like those of designs.js. */
export async function printFile({ look, people, heads, own, progress = () => {} }) {
  const { measure } = await import("./words.js"), order = { look, people, heads, own }, design = designOf(look, own), jobs = printJobs(order), files = [], made = new Map(), breath = () => new Promise((r) => setTimeout(r));
  await Promise.all(Object.values(FACES).map((f) => document.fonts.load(fontOf(f, 40))));
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) }), sheet = canvas(1, 1), c = sheet.getContext("2d", { willReadFrequently: true }), face = FACES[look.face] ?? FACES.iron, laid = set({ text: look.text, face: look.face }, measure), kept = new Map();
  // One repeat, or six inches of the edge, once for all parts. Only the spiral is so large that it gets fewer dots, and it is all blur.
  const tileOf = (kind, w, h) => kept.get(kind) ?? kept.set(kind, (() => { const k = Math.min(CLOTH_DPI, Math.sqrt(4.5e6 / (w * h))), t = canvas(w * k, h * k); design[kind](t.getContext("2d", { willReadFrequently: true }), t.width, t.height); return t; })()).get(kind);

  /** The words with their place at (x, y), u pixels an inch; bare: cloth without print round them, as in words.js. */
  function write(x, y, u, bare) {
    c.save(); c.translate(x, y); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.strokeStyle = "#000"; c.fillStyle = "#f00";
    const each = (draw) => { for (const l of laid.letters) { c.font = fontOf(laid.face, l.size * u, l.c); draw(l, l.x * u, l.y * u); } };
    if (bare) { c.fillStyle = "#000"; for (const l of laid.letters) patch(c, laid.face, l, u); c.fillStyle = "#f00"; }
    each((l, x, y) => c.fillText(l.c, x, y)); c.restore();
  }
  function cloth({ polygons, box: [x0, y0], w, h, tile, band, words, dpi }) {
    const path = () => { c.beginPath(); for (const q of polygons) { q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); } }, lay = (t, wide, tall, y, from, high) => { const p = c.createPattern(t, "repeat"); p.setTransform(new DOMMatrix([wide / t.width, 0, 0, tall / t.height, 0, y])); c.fillStyle = p; c.fillRect(x0, from, w, high); };
    c.scale(dpi, dpi); c.translate(-x0, -y0); c.lineJoin = "round"; c.fillStyle = c.strokeStyle = "#000"; c.lineWidth = 2 * MORE; path(); c.fill(); c.stroke();
    c.globalCompositeOperation = "source-atop";
    if (tile) lay(tileOf("cloth", ...design.repeat), ...design.repeat, 0, y0, h);
    if (band) lay(tileOf("border", 6, 3), band.tall * 2, band.tall, band.hem - band.tall, band.hem - band.tall, band.tall);
    if (words) { c.save(); c.scale(1 / dpi, 1 / dpi); write(words[0] * dpi, words[1] * dpi, words[2] / 12 * dpi, true); c.restore(); }
    // Below everything, so that only what sticks out of the print is seen.
    c.globalCompositeOperation = "destination-over"; c.strokeStyle = "#00f"; c.lineWidth = 2 * (MORE + LINE); path(); c.stroke(); c.lineWidth = LINE; c.beginPath();
    const at = middle(polygons); if (at) for (const [y, way] of [[at[0], -1], [at[1], 1]]) { c.moveTo(0, y + way * MORE); c.lineTo(0, y + way * (MORE + NOTCH)); } c.stroke();
  }
  for (const [i, job] of jobs.entries()) {
    // A T-shirt under a jacket has the same back and sleeves as the T-shirt, and the same words fit more than one piece.
    const same = JSON.stringify([job.polygons ?? [job.w, job.h], job.words, job.what, job.says, job.ink]); let bytes = made.get(same);
    if (!bytes) {
      const W = Math.round(job.w * job.dpi), H = Math.round(job.h * job.dpi), table = shades(job.ink).map(([r, g, b]) => r | (g << 8) | (b << 16));
      bytes = await png(W, H, job.dpi, (y, n) => {
        Object.assign(sheet, { width: W, height: n }); c.translate(0, -y);
        if (job.polygons) cloth(job); else if (job.what === "words") write(job.pad * job.dpi, job.pad * job.dpi, job.pad * job.dpi); else design.spot(c, W, H, { text: job.says, face });
        const { data } = c.getImageData(0, 0, W, n); inked(data, table); return data;
      }, breath); made.set(same, bytes);
    }
    files.push([job.name, bytes]); progress(i + 1, jobs.length); await breath();
  }
  sheet.width = sheet.height = 0;
  return zip([["READ-ME.txt", utf8("\u{FEFF}" + readMe(order, jobs))], ["order.csv", utf8(orderCsv(people, look, Boolean(design?.repeat)))], ...files]);
}

/** Where the middle of a part (x = 0) meets its edge, above and below; nothing for the halves of an open front. */
function middle(polygons) {
  const ys = polygons.flatMap((q) => q.flatMap(([x, y], i) => { const [u, v] = q[(i + 1) % q.length]; return x <= 0 !== u <= 0 ? [y + (v - y) * x / (x - u)] : []; }));
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
}
