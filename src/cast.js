// Who stands where: real people in the middle, empty shirts at the sides.
/** people: everybody on the list. Returns the line from left to right: {id, name, photo: true or false, ask: a question when nobody is there yet}. */
export function lineUp(people, most = 7) {
  const real = people.filter((p) => p.map), named = people.filter((p) => !p.map), all = [...real, ...named].slice(0, most).map((p) => ({ id: p.id, name: p.name, photo: Boolean(p.map) }));
  for (const [id, ask] of [["you", "You?"], ["boss", "Boss?"], ["mum", "Mum?"]]) if (all.length < 3 || (all.length < 5 && !all.some((a) => a.ask))) all.push({ id, ask, photo: false });
  const line = []; all.forEach((a, i) => (i % 2 ? line.unshift(a) : line.push(a))); return line;   // the first one stands in the middle
}
/** Where they stand in a window of W x H: shoulders at (x, y), torso is shoulder to hip, all in CSS px; back is how far behind. */
export function places(n, W, H, { big = 1 } = {}) {
  const phone = W < 760, mid = (n - 1) / 2, u = Math.min(H / 900, W / 1150);
  return Array.from({ length: n }, (_, i) => {
    const off = i - mid, far = Math.abs(off), c = far < .75;
    if (phone) { const torso = W * (n < 3 || c ? .83 : .67) * big * (n > 3 ? .8 : 1), step = n > 3 ? .8 / (n - 1) : .465; return { x: W * (.51 + off * step), y: Math.min(H * (c ? .985 : .9), H * .9 + W * .1) - torso, torso, back: far * .16, rz: -off * .05 }; }
    const gap = Math.min(W * .99 / n, 480 * u), torso = Math.min(403 * u, gap * (n > 3 ? 1.12 : .87)) * (c ? 1 : .915) * big; return { x: W / 2 + off * gap - (n === 3 ? 10 * u : 0), y: H * (c ? .985 : .925) - torso, torso, back: Math.min(.5, far * .16), rz: -off * .042 };
  });
}
