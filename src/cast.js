// Who stands where.
/** The people in sight, from left to right: your own in the middle, at most so many. */
export function lineUp(people, most = 7) {
  const seen = people.filter((p) => p.images || p.coming), mine = seen.filter((p) => !p.sample).slice(-most), rest = seen.filter((p) => p.sample).slice(0, most - mine.length), half = Math.ceil(rest.length / 2); return [...rest.slice(0, half), ...mine, ...rest.slice(half)];
}
/** n people between two heights of a window: shoulders at (x, y), torso is shoulder to hip, in CSS px; back: how far behind. */
export function stands(n, W, top, foot) {
  const phone = W < 760, tall = Math.max(120, foot - top);
  if (phone && n > 4) { const behind = Math.ceil(n / 2), t = Math.min(W / behind / 1.12, tall / 3.5); return Array.from({ length: n }, (_, i) => { const b = i < behind, k = b ? i : i - behind, of = b ? behind : n - behind; return { x: W * (k + .5) / of, y: top + t * (b ? .86 : 2.02), torso: t, back: b ? .7 : 0 }; }); }
  // Four on a phone stand like in a group picture: every other one half a step behind and higher, so that all can be larger.
  if (phone && n === 4) { const t = Math.min(W * .245 / .92, tall / 2.85), low = Math.max(top + t * 1.4, foot - t * 2.62 + t * .3); return Array.from({ length: n }, (_, i) => ({ x: W / 2 + (i - 1.5) * W * .235, y: low - (i % 2 ? 0 : t * .5), torso: t, back: i % 2 ? 0 : .5 })); }
  const gap = Math.min(W * (phone ? .98 : .925) / n, tall * .78); let t = Math.min(gap / (phone ? 1.09 : 1.56), tall / 2.36), spare = Math.max(0, tall - t * 2.36);
  if (!phone && spare > t) { t = Math.min(gap / 1.22, tall / 3.4); spare = tall - t * 2.36; }   // a tall window: closer together, so larger
  // Shoes stand in the heap, however much room there is above.
  return Array.from({ length: n }, (_, i) => ({ x: W / 2 + (i - (n - 1) / 2) * gap, y: Math.max(top + t * .86 + spare * .35, foot - t * 2.62) + (i % 2 ? 0 : t * .045), torso: t, back: 0 }));
}
