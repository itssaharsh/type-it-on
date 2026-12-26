// Test page for the photo dialog; removed later.
import "./style.css"; import "./addphoto.css";
import { openAddPhoto } from "./addphoto.js";
import { cleanEdge } from "./vision.js";
import { savedPeople, savePerson, forgetPerson } from "./people.js";

const list = document.querySelector("#list"), pixels = (b, w, h) => { const x = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, w, h); };
async function draw() {
  list.replaceChildren();
  for (const p of await savedPeople()) {
    const li = document.createElement("li"), forget = document.createElement("button"); forget.className = "demo"; forget.textContent = "Forget " + p.name + " " + p.size; forget.onclick = async () => { await forgetPerson(p.id); draw(); };
    for (const [photo, mask] of p.map ? [[p.before, p.cutBefore], [p.clean, p.cut]] : []) {
      const b = await createImageBitmap(photo), { width: w, height: h } = b, d = pixels(b, w, h), m = pixels(await createImageBitmap(mask), w, h).data, c = Object.assign(document.createElement("canvas"), { width: w, height: h });
      cleanEdge(d.data, m.filter((_, i) => i % 4 === 0), w, h); c.getContext("2d").putImageData(d, 0, 0); c.style.display = "inline-block"; li.append(c);
    }
    li.append(forget); list.append(li);
  }
}
document.querySelector("#add").onclick = async () => { const p = await openAddPhoto({ name: "" }); window.last = p; window.closed = (window.closed ?? 0) + 1; if (p) await savePerson(p); await draw(); };
await draw(); window.ready = true;
