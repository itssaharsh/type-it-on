// The order list and the share link. No dependencies: browser and node.
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

export function tally(people) {
  const counts = {};
  for (const s of SIZES) {
    const n = people.filter((p) => p.size === s).length;
    if (n) counts[s] = n;
  }
  return { counts, missing: people.filter((p) => !SIZES.includes(p.size)) };
}

const words = (text) => String(text).replace(/\r\n?|\n|\u{2028}|\u{2029}/gu, " / ");

function cell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

// design.widthIn: the printed width of the words in inches, measured by whoever draws them.
export function orderCsv(people, design) {
  const head = ["Name", "Size", "Words on the shirt", "Ink colour", "Print width (in)", "Agreed on"];
  const width = Number.isFinite(design.widthIn) ? design.widthIn.toFixed(1) : "";
  const rows = people.map((p) => [p.name, p.size, words(design.text), design.ink, width, p.agreed?.at]);
  return "\u{FEFF}" + [head, ...rows].map((r) => r.map(cell).join(",") + "\r\n").join("");
}

const within = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

function valid({ text, ink, face, scale, dx, dy }, group) {
  return [...text].length <= 120 && text.split("\n").length <= 6 && /^#[0-9a-f]{6}$/i.test(ink) &&
    /^[a-z0-9-]{1,40}$/.test(face) && within(scale, 0.5, 1.6) && within(dx, -4, 4) && within(dy, -4, 4) &&
    [...group].length <= 60;
}

// Only these fields are picked, so no person can end up in the link.
export function shareHash(design, group = "") {
  const { text, ink, face, scale, dx, dy } = design;
  const round = (n) => String(Math.round(n * 1000) / 1000);
  return "#" + new URLSearchParams({ t: text, i: ink.slice(1), f: face, s: round(scale), x: round(dx), y: round(dy), g: group });
}

export function readHash(hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, ""));
  if (["t", "i", "f", "s", "x", "y", "g"].some((k) => !q.has(k))) return null;
  const num = (k) => (q.get(k).trim() ? Number(q.get(k)) : NaN);
  const design = { text: q.get("t"), ink: "#" + q.get("i"), face: q.get("f"), scale: num("s"), dx: num("x"), dy: num("y") };
  return valid(design, q.get("g")) ? { design, group: q.get("g") } : null;
}
