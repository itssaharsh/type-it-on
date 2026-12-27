// The words on the shirt: set once in inches, then painted into one canvas that every shirt prints from.
export const PRINT = { w: 12, h: 15 };                       // the print area, inches
export const LIMIT = { chars: 120, lines: 6 };
export const INKS = { tomato: "#d3190f", blue: "#1735c4", green: "#0d6b45", plum: "#8a1456", black: "#1b1b20" };
export const FACES = {
  iron: { name: "Iron-on", css: "Caprasimo", weight: 400, ttf: "/font/caprasimo.ttf", cap: .7, lead: .9, most: 3.1 },
  block: { name: "Block", css: "Archivo Black Cut", weight: 900, ttf: "/font/archivo-900.ttf", cap: .69, lead: .86, most: 3.1 },
  tall: { name: "Tall", css: "Sofia Tall", weight: 900, ttf: "/font/sofia-xc-900.ttf", cap: .68, lead: .82, most: 4.4 },
};
const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const letters = (s) => Array.from(segments.segment(s), (g) => g.segment);
/** What a visitor may type or a link may carry: plain letters, at most six lines. */
export const tidy = (s) => letters(String(s).replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/'/g, "’").split("\n").slice(0, LIMIT.lines).join("\n")).slice(0, LIMIT.chars).join("");
export const fontOf = (f, px) => `${f.weight} ${px}px "${f.css}"`;

/** Breaks words into the lines that let the letters be largest. A line break that was typed stays. */
function breaks(text, wide, f) {
  const typed = text.split("\n").map((l) => l.trim()).filter(Boolean); if (typed.length !== 1) return typed;
  const words = typed[0].split(" "); let best = null;
  for (let n = 1; n <= Math.min(LIMIT.lines, words.length); n++) {
    // The narrowest measure that still fits the words in n lines, tried from the narrowest up.
    const spans = new Set(); for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) spans.add(wide(words.slice(i, j).join(" ")));
    for (const measure of [...spans].sort((a, b) => a - b)) {
      const lines = []; for (const w of words) { const last = lines[lines.length - 1]; if (last !== undefined && wide(last + " " + w) <= measure + 1e-6) lines[lines.length - 1] += " " + w; else lines.push(w); }
      if (lines.length > n || Math.max(...lines.map(wide)) > measure + 1e-6) continue;
      const score = Math.min(f.most, PRINT.w * .97 / Math.max(...lines.map(wide)), 10.5 / (lines.length * f.lead)) * (1 - .04 * lines.length); if (!best || score > best.score + 1e-9) best = { lines, score }; break;
    }
  }
  return best.lines;
}

/** Every letter with its place in inches from the top left of the print area: x its middle, y its baseline, i its place in the text. measure(string, face) gives the width at size 1. */
export function set(design, measure) {
  const f = FACES[design.face] ?? FACES.iron, up = tidy(design.text).toUpperCase(), wide = (s) => measure(s, f), lines = breaks(up, wide, f); if (!lines.length) return { size: 0, letters: [], lines, face: f };
  const size = Math.min(f.most, PRINT.w * .97 / Math.max(...lines.map(wide)), 10.5 / (lines.length * f.lead)) * (design.scale ?? 1), out = [], all = letters(up), over = /\p{M}/u.test(up.normalize("NFD")) ? .26 : 0; let i = 0;   // signs that stand over the letters need room above the first line
  lines.forEach((line, row) => {
    const left = PRINT.w / 2 + (design.dx ?? 0) - wide(line) * size / 2, y = .1 + size * (f.cap + over) + row * size * f.lead + (design.dy ?? 0); let before = "";
    for (const c of letters(line)) { while (i < all.length && all[i] !== c) i++; const w = wide(c) * size, x = left + (wide(before + c) - wide(c)) * size + w / 2; if (c.trim()) out.push({ c, x, y, w, size, row, i }); before += c; i++; }
  });
  return { size, letters: out, lines, face: f };
}

/** Paints placed letters: each {c, x, y, size, a} with a from 0 (not there) to 1; a letter may have its own face and ink while the word changes. */
export function paint(ctx, face, ink, placed) {
  const u = ctx.canvas.width / PRINT.w; ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; let font = "";
  for (const l of placed) { if (l.a <= 0) continue; const f = fontOf(l.face ?? face, l.size * u); if (f !== font) ctx.font = font = f; ctx.fillStyle = l.ink ?? ink; ctx.globalAlpha = Math.min(1, l.a); ctx.fillText(l.c, l.x * u, l.y * u); } ctx.globalAlpha = 1;
}
