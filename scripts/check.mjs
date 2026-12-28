// node scripts/check.mjs: our print beside Clothsy's own try-on of the finished clothes, for everybody who has people/ID/PIECE/final.jpg. After scripts/people.sh.
// That picture is Clothsy's answer to the photo of the person and NAME-blank.png of "node scripts/measure.mjs OUT finished". Writes public/people/ID/PIECE/{ours,theirs}.jpg and, into person.json and all.json, how far apart the two are.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { withAiLabel } from "../src/label.js"; import { SAME } from "../src/compare.js";

const page = async () => {
  const get = async (f) => createImageBitmap(await (await fetch(f)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }), gl = new THREE.WebGLRenderer(), colour = (c) => ({ value: new THREE.Color(c) });
  await loadClothes("/clothes/"); await document.fonts.load('400 40px "Caprasimo"', OPENING.text); const words = new Words({ text: "", ink: "#f00", face: OPENING.face, scale: 1, dx: 0, dy: 0 }, { calm: () => true }); words.bare = true; words.change({ text: OPENING.text }); words.step(0);
  // The same part of both pictures, twice as large as the photo, on the red of the page.
  const cut = ({ target, w }, [x, y, wide, high]) => { const s = target.width / w, a = new Uint8Array(wide * high * s * s * 4), c = Object.assign(document.createElement("canvas"), { width: wide * s, height: high * s }), g = c.getContext("2d"), im = g.createImageData(c.width, c.height), red = [211, 25, 15]; gl.readRenderTargetPixels(target, x * s, y * s, c.width, c.height, a); for (let i = 0; i < a.length; i += 4) { for (let k = 0; k < 3; k++) im.data[i + k] = a[i + k] + red[k] * (1 - a[i + 3] / 255); im.data[i + 3] = 255; } g.putImageData(im, 0, 0); return c.toDataURL("image/jpeg", .9).split(",")[1]; };
  window.compare = async (id, piece, { landmarks: l }) => {
    const at = "/people/" + id + "/" + piece + "/", [photo, parts, mask, final, cutFinal, maps] = await Promise.all([...["clean.jpg", "parts.png", "cut.png", "final.jpg", "cut-final.png"].map((f) => get(at + f)), fetch(at + "maps.json").then((r) => r.json())]);
    const ours = new Worn(gl, { name: piece, photo, parts, cut: mask, maps, ink: colour(OPENING.ink), cloth: colour(CLOTHS[OPENING.cloth]), sharp: 2 }), on = new OnThem(piece, ours, null); on.print(OPENING, words); ours.draw();
    const { width: w, height: h } = final, theirs = new PersonPrint(gl, { photo: final, cut: cutFinal, map: { cols: 2, rows: 2, pts: [[0, 0], [w, 0], [0, h], [w, h]] } }); if (w !== photo.width || h !== photo.height) throw Error(id + ": Clothsy's two pictures differ in size");
    const y = (l[0][1] + l[1][1]) / 2, long = (l[2][1] + l[3][1]) / 2 - y, high = Math.round(long * 2.44), wide = Math.round(high * .72), box = [Math.round(Math.min(w - wide, Math.max(0, (l[0][0] + l[1][0]) / 2 - wide / 2))), Math.round(Math.max(0, y - long * .84)), wide, high], { x, y: down, same } = apart(ours, theirs, sheet({ ...OPENING }, 600));
    return { ours: cut(ours, box), theirs: cut(theirs, box), same, right: x, down, mm: (Math.hypot(x, down) + .5) / inch(ours) * 25.4 };   // half a pixel more: finer than that nobody looked
  };
  window.ready = true;
};
const js = (await build({ stdin: { contents: `import * as THREE from "three"; import { loadClothes } from "./src/clothes.js"; import { OnThem } from "./src/dress.js"; import { Worn } from "./src/worn.js"; import { PersonPrint } from "./src/print.js"; import { Words, sheet } from "./src/words.js"; import { CLOTHS } from "./src/look.js"; import { OPENING } from "./src/looks.js"; import { apart, inch } from "./src/compare.js"; (${page})().catch((e) => { window.ready = String(e); });`, resolveDir: "." }, bundle: true, format: "esm", write: false })).outputFiles[0].text;
const everybody = JSON.parse(readFileSync("public/people/all.json")), browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const p = await browser.newPage(); p.on("console", (m) => { if (m.type() === "error") console.log(m.text().slice(0, 600)); });
  await p.route("**/*", (r) => { const { hostname, pathname } = new URL(r.request().url()); if (hostname !== "localhost") return r.abort(); if (pathname === "/") return r.fulfill({ contentType: "text/html", body: '<!doctype html><style>@font-face { font-family: Caprasimo; src: url(/font/caprasimo.ttf); }</style><script type="module" src="/m.js"></script>' }); return pathname === "/m.js" ? r.fulfill({ contentType: "text/javascript", body: js }) : /^\/(clothes|font|people)\//.test(pathname) && existsSync("public" + pathname) ? r.fulfill({ body: readFileSync("public" + pathname) }) : r.fulfill({ status: 404 }); });
  await p.goto("http://localhost/"); await p.waitForFunction(() => window.ready); const ready = await p.evaluate(() => window.ready); if (ready !== true) throw new Error(ready);
  for (const who of everybody) {
    delete who.check;
    for (const piece in who.worn) if (existsSync("people/" + who.id + "/" + piece + "/final.jpg")) {
      const { ours, theirs, ...n } = await p.evaluate((a) => compare(...a), [who.id, piece, who.worn[piece]]); console.log(who.id, piece, JSON.stringify(n)); if (n.same < SAME) { console.log("not the same print: left out"); continue; }
      for (const [name, data] of [["ours", ours], ["theirs", theirs]]) writeFileSync("public/people/" + who.id + "/" + piece + "/" + name + ".jpg", withAiLabel(Buffer.from(data, "base64"), { description: "AI-generated try-on on a sample picture made with AI", credit: "Google AI, Clothsy AI" }));
      who.check = { piece, mm: Math.ceil(n.mm) };
    }
    writeFileSync("public/people/" + who.id + "/person.json", JSON.stringify(who));
  }
  writeFileSync("public/people/all.json", JSON.stringify(everybody) + "\n");
} finally { await browser.close(); }
