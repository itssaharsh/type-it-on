// The words on the shirt: set once in inches, then painted into one canvas that every shirt prints from.
export const PRINT = { w: 12, h: 15, rim: .6 };             // the print area, inches; the rim is for the bare cloth round the letters
export const LIMIT = { chars: 48, lines: 8 };
const WIDE = PRINT.w - 2 * PRINT.rim, HIGH = PRINT.h - 2 * PRINT.rim, READ = 2.05;   // letters smaller than READ are hard to read on a phone: before that a long word breaks
/** The bare cloth behind a letter, so that it is read on any print: those of a line run into one calm patch with round corners. c: { x, y, w, size } in inches, u pixels each. */
export function patch(ctx, f, l, u) { const r = PRINT.rim * .92, strange = foreign(l.c), top = l.y - l.size * (strange ? .95 : f.cap), x = (l.x - l.w / 2) * u, y = top * u, w = l.w * u, h = (l.y + (strange ? l.size * .22 : 0) - top) * u; ctx.lineJoin = "round"; ctx.lineWidth = 2 * r * u; ctx.strokeRect(x, y, w, h); ctx.fillRect(x, y, w, h); }
export const INKS = { tomato: "#d3190f", blue: "#1735c4", green: "#0d6b45", plum: "#8a1456", black: "#1b1b20" };
export const FACES = {
  iron: { name: "Iron-on", css: "Caprasimo", weight: 400, ttf: "/font/caprasimo.ttf", cap: .7, lead: .9, most: 8 },
  block: { name: "Block", css: "Archivo Black Cut", weight: 900, ttf: "/font/archivo-900.ttf", cap: .69, lead: .86, most: 8 },
  tall: { name: "Tall", css: "Sofia Tall", weight: 900, ttf: "/font/sofia-xc-900.ttf", cap: .68, lead: .82, most: 9 },
};
const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const letters = (s) => Array.from(segments.segment(s), (g) => g.segment);
/** What a visitor may type or a link may carry: plain letters, at most six lines. */
export const tidy = (s) => letters(String(s).replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/'/g, "’").split("\n").slice(0, LIMIT.lines).join("\n")).slice(0, LIMIT.chars).join("");
/** Letters that a face does not have (Hindi) come from the machine: heavy ones, or they look thin beside the others. */
const foreign = (s) => letters(s).some((c) => /\p{L}/v.test(c) && !/\p{Script=Latin}/v.test(c));
export const fontOf = (f, px, s = "") => `${foreign(s) ? 800 : f.weight} ${px}px "${f.css}", sans-serif`;

/** A word that is too long for its letters to be read, in even parts: rather CONGRA TULA TIONS than CONGR ATULA TIONS. */
function chop(word, wide, most) {
  const l = letters(word), k = Math.ceil(wide(word) / most - 1e-6), vowel = (c) => /[AEIOUY]/.test(c), odd = (i) => (!/[A-Z]/.test(l[i]) ? 0 : (vowel(l[i]) ? 4 : 0) + (l[i + 1] && !vowel(l[i + 1]) ? 3 : 0) + (vowel(l[i - 1]) ? 0 : .5) + (i < 2 || i > l.length - 2 ? 4 : 0) + (/[RLH]/.test(l[i]) && !vowel(l[i - 1]) ? 5 : 0));
  if (k < 2 || l.length < k) return [word]; let rows = [[0, []]];
  for (let n = 1; n <= k; n++) { const next = []; for (let j = n; j <= l.length; j++) for (let i = 0; i < j; i++) { if (!rows[i]) continue; const cost = rows[i][0] + wide(l.slice(i, j).join("")) ** 2 + (j < l.length ? odd(j) : 0); if (!next[j] || cost < next[j][0]) next[j] = [cost, [...rows[i][1], l.slice(i, j).join("")]]; } rows = next; }
  return rows[l.length][1];
}
const sizeOf = (lines, wide, f) => Math.min(f.most, WIDE / Math.max(...lines.map(wide)), HIGH / (f.cap + (lines.length - 1) * f.lead));
/** Breaks words into the lines that let the letters be largest. A line break that was typed stays. */
function breaks(text, wide, f) {
  const typed = text.split("\n").map((l) => l.trim()).filter(Boolean), most = WIDE / READ, cut = (line) => line.split(" ").flatMap((w) => { const parts = chop(w, wide, most); return parts.map((t) => ({ t, alone: parts.length > 1 })); });
  const fill = (words, measure) => { const lines = []; let before = true; for (const { t, alone } of words) { const last = lines[lines.length - 1]; if (!before && !alone && wide(last + " " + t) <= measure + 1e-6) lines[lines.length - 1] += " " + t; else lines.push(t); before = alone; } return lines; };
  if (typed.length !== 1) return typed.flatMap((l) => fill(cut(l), most));
  const words = cut(typed[0]); let best = null;
  // The narrowest measure that still fits the words in so many lines, tried from the narrowest up.
  const spans = new Set(); for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) spans.add(wide(words.slice(i, j).map((w) => w.t).join(" ")));
  for (const measure of [...spans].sort((a, b) => a - b)) { const lines = fill(words, measure); if (Math.max(...lines.map(wide)) > measure + 1e-6) continue; const score = sizeOf(lines, wide, f) * (1 - .04 * lines.length); if (!best || score > best.score + 1e-9) best = { lines, score }; }
  return best.lines;
}

/** Every letter with its place in inches from the top left of the print area: x its middle, y its baseline, i its place in the text. measure(string, face) gives the width at size 1. */
export function set(design, measure) {
  const f = FACES[design.face] ?? FACES.iron, up = tidy(design.text).toUpperCase(), wide = (s) => measure(s, f), lines = breaks(up, wide, f); if (!lines.length) return { size: 0, letters: [], lines, face: f };
  const size = sizeOf(lines, wide, f) * (design.scale ?? 1), out = [], all = letters(up), over = /\p{M}/u.test(up.normalize("NFD")) ? .26 : 0; let i = 0;   // signs that stand over the letters need room above the first line
  lines.forEach((line, row) => {
    const left = PRINT.w / 2 + (design.dx ?? 0) - wide(line) * size / 2, y = PRINT.rim + size * (f.cap + over) + row * size * f.lead + (design.dy ?? 0); let before = "";
    for (const c of letters(line)) { while (i < all.length && all[i] !== c) i++; const w = wide(c) * size, x = left + (wide(before + c) - wide(c)) * size + w / 2; if (c.trim()) out.push({ c, x, y, w, size, row, i }); before += c; i++; }
  });
  return { size, letters: out, lines, face: f };
}

/** Paints placed letters: each {c, x, y, size, a} with a from 0 (not there) to 1; a letter may have its own face and ink while the word changes. */
export function paint(ctx, face, ink, placed) {
  const u = ctx.canvas.width / PRINT.w; ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; let font = "";
  for (const l of placed) { if (l.a <= 0) continue; const f = fontOf(l.face ?? face, l.size * u, l.c); if (f !== font) ctx.font = font = f; ctx.fillStyle = l.ink ?? ink; ctx.globalAlpha = Math.min(1, l.a); ctx.fillText(l.c, l.x * u, l.y * u); } ctx.globalAlpha = 1;
}
