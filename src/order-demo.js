// Test page for the order view. Removed once the view is on the real page.
import "./order-view.css";
import { orderView } from "./order-view.js";
import { INKS, FACES, set, paint, fontOf } from "./type.js";

const q = new URLSearchParams(location.search);
const NAMES = ["Saharsh", "Priya", "Dev", "Ananya", "Kabir", "Meera", "Rohan", "Zoya", "Arjun", "Tara", "Ishaan", "Nikhil", "Sana", "Vikram", "Aditi", "Farhan", "Neha", "Siddharth", "Lakshmi", "Omar"];
const n = Number(q.get("n") ?? 5);
const people = Array.from({ length: n }, (_, i) => ({ id: "d" + i, name: NAMES[i % 20] + (i < 20 ? "" : " " + NAMES[(i + 7) % 20][0]), size: n > 1 && (i === 1 || i === 2) ? "" : ["L", "M", "L", "XL", "L", "M", "S"][i % 7] }));
const design = { text: q.get("t") ?? "Sorry we’re late", ink: INKS[q.get("ink")] ?? INKS.tomato, face: "iron", scale: 1, dx: 0, dy: 0 };

await document.fonts.load(fontOf(FACES.iron, 100));
const measure = (s, f) => {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = fontOf(f, 100);
  return ctx.measureText(s).width / 100;
};
function printCanvas(px) {
  const c = Object.assign(document.createElement("canvas"), { width: px, height: (px * 15) / 12 });
  const { letters, face } = set(design, measure);
  paint(c.getContext("2d"), face, design.ink, letters.map((l) => ({ ...l, a: 1 })));
  return c;
}
async function picture() {
  const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 800 });
  const ctx = c.getContext("2d");
  ctx.fillStyle = design.ink;
  ctx.fillRect(0, 0, 1200, 800);
  ctx.drawImage(printCanvas(480), 360, 100);
  return c;
}
window.state = { people, group: q.get("g") ?? "" };
orderView(document.getElementById("order"), {
  people, design, group: window.state.group, printCanvas, picture,
  onPeople: (list) => (window.state.people = list),
  onGroup: (g) => (window.state.group = g),
});
