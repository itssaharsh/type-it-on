// The last step: Clothsy itself draws the finished words on the person, from the person's own photo.
import { sheet } from "./words.js";
import { PRINT, tidy } from "./type.js";

// The flat shirt, 1200 units wide with 32 units to the inch: the same drawing as the measuring shirt, so the print area is the same.
const BODY = "M486 120 Q600 215 714 120 L850 160 Q905 180 935 240 L1085 470 L945 555 L920 500 L920 1010 Q600 1030 280 1010 L280 500 L255 555 L115 470 L265 240 Q295 180 350 160 Z", LINES = [["#c4c4c0", "M486 120 Q600 215 714 120 M468 125 Q600 246 732 125"], ["#d0d0cc", "M350 160 Q276 300 280 500 M850 160 Q924 300 920 500"], ["#cfcfcb", "M280 992 Q600 1012 920 992"]];
/** The finished design as a shop would show it: what Clothsy gets as the garment. */
export function garment(design) {
  const c = document.createElement("canvas"); c.width = c.height = 1600; const x = c.getContext("2d"), g = x.createLinearGradient(280, 0, 920, 0); for (const [at, v] of [[0, "#dcdcda"], [.22, "#f3f3f1"], [.78, "#f3f3f1"], [1, "#dcdcda"]]) g.addColorStop(at, v);
  x.scale(4 / 3, 4 / 3); x.fillStyle = "#fff"; x.fillRect(0, 0, 1200, 1200); x.lineWidth = 3; x.strokeStyle = "#c4c4c0"; x.fillStyle = g; const body = new Path2D(BODY); x.fill(body); x.stroke(body); x.drawImage(sheet(design, 1536), 600 - PRINT.w * 16, 250, PRINT.w * 32, PRINT.h * 32); for (const [v, d] of LINES) { x.strokeStyle = v; x.stroke(new Path2D(d)); }
  return c.toDataURL("image/jpeg", .93);
}

async function call(path, init) {
  let res; try { res = await fetch(path, init); } catch { throw Error("The connection is gone. Please try again."); }
  const json = await res.json().catch(() => ({})); if (!res.ok) throw Object.assign(Error(json.error ?? "Something went wrong on our side. Please try again."), { code: json.code }); return json;
}
const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); }), asked = new Map();
export const isOpen = () => call("/api/open").then((r) => r.open);
/** Asks for the picture and waits for it. The same words on the same person are paid for once. */
export async function drawnByClothsy(person, design, every = 1500) {
  const same = [person.id, tidy(design.text), design.ink, design.face].join("|"), key = asked.get(same) ?? asked.set(same, crypto.randomUUID()).get(same);
  const { id } = await call("/api/tryon", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ person: await dataUrl(person.before), garment: garment(design), agreed: person.agreed }) });
  for (const end = Date.now() + 150_000; Date.now() < end;) {
    await new Promise((r) => setTimeout(r, every)); const s = await call("/api/tryon?id=" + encodeURIComponent(id)).catch(() => null);   // a gap in the connection is not the end
    if (s?.status === "success") return createImageBitmap(await (await fetch(s.image)).blob()); if (s?.status === "failed") { asked.delete(same); throw Error(s.message); }
  }
  throw Error("This takes longer than usual. Your place is kept, so try again in a moment.");
}
