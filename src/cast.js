// Who stands where: people with a photo in the middle, empty shirts at the sides.
/** people: everybody on the list. Returns the line from left to right: {id, name, photo: true or false, ask: a question when nobody is there yet}. narrow: a phone, where four people need all the room. */
export function lineUp(people, { most = 7, narrow = false } = {}) {
  const seen = (p) => Boolean(p.map || p.images), all = [...people.filter(seen), ...people.filter((p) => !seen(p))].slice(0, most).map((p) => ({ id: p.id, name: p.name, photo: seen(p) }));
  if (shirtFirst(people)) all.unshift({ id: "you", ask: "You?", photo: false });
  for (const [id, ask] of [["you", "You?"], ["boss", "Boss?"], ["mum", "Mum?"]]) if (!all.some((a) => a.id === id) && (all.length < 3 || (all.length < (narrow ? 4 : 5) && !all.some((a) => a.ask)))) all.push({ id, ask, photo: false });
  const line = []; all.forEach((a, i) => (i % 2 ? line.unshift(a) : line.push(a))); return line;   // the first one stands in the middle
}
/** Everybody still in their own clothes: then an empty shirt stands in the middle and carries the words. */
export const shirtFirst = (people) => people.some((p) => p.images) && !people.some((p) => p.map);
/** Where they stand in a window of W x H: shoulders at (x, y), torso is shoulder to hip, all in CSS px; back is how far behind. lead: the one in the middle is larger, and stands alone in front on a phone. */
export function places(n, W, H, { big = 1, lead = false } = {}) {
  const phone = W < 760, mid = (n - 1) / 2, u = Math.min(H / 900, W / 1150);
  if (phone && lead) { const m = n >> 1, t = Math.min(W * .56, H * .26) * big, small = Math.min(W / (n - 1) * 1.04, H * .172) * big, y = H * .87 - t; return Array.from({ length: n }, (_, i) => (i === m ? { x: W / 2, y, torso: t, back: 0, rz: 0 } : { x: W * ((i > m ? i - 1 : i) + .5) / (n - 1), y: y - small * 1.12, torso: small, back: .5, rz: (m - i) * .02 })); }
  // More than three on a phone stand in two rows, like for a team photo.
  if (phone && n > 3) { const behind = Math.ceil(n / 2), torso = Math.min(W * .74 / behind, H * .172) * big; return Array.from({ length: n }, (_, i) => { const back = i < behind, k = back ? i : i - behind, of = back ? behind : n - behind; return { x: W * ((k + .5) / of + (back ? .012 : -.012)), y: H * .862 - torso * (back ? 2.52 : 1), torso, back: back ? .5 : 0, rz: (of / 2 - k - .5) * .03 }; }); }
  return Array.from({ length: n }, (_, i) => {
    const off = i - mid, far = Math.abs(off), c = far < .75;
    if (phone) return { x: W * (.51 + off * .465), y: Math.min(H * (c ? .985 : .9), H * .9 + W * .1) - W * (n < 3 || c ? .83 : .67) * big, torso: W * (n < 3 || c ? .83 : .67) * big, back: far * .16, rz: -off * .05 };
    // The front letters of the heap are up to 205 px tall and must not hide the words, so smaller people stand higher, up to the heading.
    const gap = Math.min(W * .99 / n, 480 * u), torso = Math.min(403 * u, gap * (n > 3 ? 1.06 : .87)) * (c ? (lead && i === n >> 1 ? 1.3 : 1) : .915) * big;
    return { x: W / 2 + off * gap - (n === 3 ? 10 * u : 0), y: Math.min(H * (c ? .985 : .925) - torso, Math.max(H * .2 + torso * .76, H - 205 - torso * .74)), torso, back: Math.min(.5, far * .16), rz: -off * .042 };
  });
}
