// The words on the shirt: laid out once in inches, painted into one canvas that every shirt and every photo prints from.
export const PRINT = { w: 12, h: 15 };                       // the print area, inches
export const LIMIT = { chars: 120, lines: 6 };
export const FACES = {
  block: { name: "Block", css: "Archivo Variable", weight: 900, track: -.01, lead: .86, caps: true },
  tall: { name: "Tall", css: "Sofia Sans Extra Condensed Variable", weight: 900, track: 0, lead: .8, caps: true },
  round: { name: "Round", css: "Baloo 2 Variable", weight: 800, track: -.01, lead: .84, caps: false },
};
export const tidy = (s) => s.replace(/\r/g, "").replace(/\t/g, " ").split("\n").slice(0, LIMIT.lines).join("\n").slice(0, LIMIT.chars);
const font = (f, px) => `${f.weight} ${px}px "${f.css}"`;

/** Every letter with its place, in inches from the top left of the print area: x is the letter's middle, y its baseline. */
export function layout(ctx, d) {
  const f = FACES[d.face] ?? FACES.block, lines = tidy(d.text).split("\n").map((l) => (f.caps ? l.toUpperCase() : l).trimEnd()), full = lines.filter((l) => l.trim());
  if (!full.length) return { letters: [], size: 0 };
  ctx.font = font(f, 100); const wide = (l) => ctx.measureText(l).width / 100 + Math.max(0, l.length - 1) * f.track;
  const size = Math.min(3.4, PRINT.w * .98 / Math.max(...full.map(wide)), 11 / (lines.length * f.lead)) * (d.scale ?? 1), letters = [];
  lines.forEach((l, i) => { let x = PRINT.w / 2 + (d.dx ?? 0) - wide(l) * size / 2; const y = .15 + size * .74 + i * size * f.lead + (d.dy ?? 0); [...l].forEach((c, k) => { const w = ctx.measureText(c).width / 100 * size; if (c.trim()) letters.push({ c, x: x + w / 2, y, size, w, line: i, k }); x += w + f.track * size; }); });
  return { letters, size };
}
/** Paints the letters into the print area's canvas; land(letter) runs from 0, still in the air, to 1, pressed. */
export function paint(ctx, d, laid, land = () => 1) {
  const { canvas } = ctx, u = canvas.width / PRINT.w, f = FACES[d.face] ?? FACES.block; ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = d.ink; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.font = font(f, laid.size * u);
  for (const l of laid.letters) { const k = land(l); if (k <= 0) continue; if (k >= 1) { ctx.fillText(l.c, l.x * u, l.y * u); continue; } const s = 1 + (1 - k) * (1 - k) * .7; ctx.save(); ctx.globalAlpha = Math.min(1, k * 2.2); ctx.translate(l.x * u, (l.y - l.size * .35) * u); ctx.rotate((1 - k) * .16 * (l.k % 2 ? 1 : -1)); ctx.scale(s, s); ctx.fillText(l.c, 0, l.size * .35 * u); ctx.restore(); }
}
