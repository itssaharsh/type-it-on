// node scripts/cut.mjs public/people/saharsh [checks]: writes cut.png (for clean.jpg), cut-before.png (for before.jpg) and cut-clothsy.png (for clothsy.jpg) with src/vision.js in Chrome.
// White = person. With a second folder: the cut person on red and on blue at 2x, to look at. Needs public/vision (scripts/get-models.sh).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, extname, basename } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const [dir, checks] = process.argv.slice(2);
if (!dir) throw new Error("Which folder? node scripts/cut.mjs public/people/saharsh");
const js = (await build({ entryPoints: ["src/vision.js"], bundle: true, format: "esm", write: false })).outputFiles[0].text;
const be32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const chunk = (name, data) => { const body = Buffer.concat([Buffer.from(name), data]); return Buffer.concat([be32(data.length), body, be32(crc32(body))]); };
// one byte a pixel: a browser's canvas can only write four
function greyPng(mask, w, h) {
  const rows = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) mask.copy(rows, y * (w + 1) + 1, y * w, (y + 1) * w);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", Buffer.from([...be32(w), ...be32(h), 8, 0, 0, 0, 0])), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const types = { ".js": "text/javascript", ".wasm": "application/wasm", ".jpg": "image/jpeg" };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url()), file = url.pathname;
    if (url.hostname !== "localhost") return route.abort();
    if (file === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    const body = file === "/v.js" ? js : readFileSync(file.startsWith("/vision/") ? join("public", file) : join(dir, basename(file)));
    return route.fulfill({ contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  await page.goto("http://localhost/");
  for (const [photo, out] of [["clean.jpg", "cut.png"], ["before.jpg", "cut-before.png"], ["clothsy.jpg", "cut-clothsy.png"]].filter(([f]) => existsSync(join(dir, f)))) {
    const { mask, w, h, look, ms } = await page.evaluate(async ([photo, wantLook]) => {
      const { look, miss, cleanEdge } = await import("/v.js");
      const text = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
      const picture = await createImageBitmap(await (await fetch("/" + photo)).blob()), t = performance.now(), found = await look(picture), { w, h, person } = found, ms = Math.round(performance.now() - t);
      if (miss(found)) throw new Error(photo + ": " + miss(found));
      const mask = text(person);
      if (!wantLook) return { mask, w, h, ms };
      const one = new OffscreenCanvas(w, h), x = one.getContext("2d"), both = new OffscreenCanvas(w * 4, h * 2), y = both.getContext("2d");
      x.drawImage(picture, 0, 0);
      const d = x.getImageData(0, 0, w, h);
      cleanEdge(d.data, person, w, h);
      x.putImageData(d, 0, 0);
      ["#d3190f", "#1735c4"].forEach((ink, i) => { y.fillStyle = ink; y.fillRect(w * 2 * i, 0, w * 2, h * 2); y.drawImage(one, w * 2 * i, 0, w * 2, h * 2); });
      return { mask, w, h, ms, look: text(new Uint8Array(await (await both.convertToBlob({ type: "image/jpeg", quality: 0.9 })).arrayBuffer())) };
    }, [photo, !!checks]);
    writeFileSync(join(dir, out), greyPng(Buffer.from(mask, "base64"), w, h));
    if (checks) { mkdirSync(checks, { recursive: true }); writeFileSync(join(checks, out.replace(".png", "-on-red-and-blue.jpg")), Buffer.from(look, "base64")); }
    console.log(join(dir, out), ms, "ms");
  }
} finally { await browser.close(); }
