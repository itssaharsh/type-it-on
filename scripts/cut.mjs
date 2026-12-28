// node scripts/cut.mjs raj [checks]: cuts the person out of the pictures in people/raj with src/vision.js in Chrome. Writes to public/people/raj the cuts (white = person), the mask of all clothes in the measuring try-on, and the pictures themselves with clean edges, nothing of the place behind the person and the AI label inside. people/raj/look.json keeps where shoulders and hips are.
// With a second folder: the cut person on red and on blue at 2x, to look at. Needs public/vision (scripts/get-models.sh).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, extname, basename, dirname } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { withAiLabel } from "../src/label.js";

const [id, checks] = process.argv.slice(2);
if (!id) throw new Error("Who? node scripts/cut.mjs raj");
const dir = join("people", id), to = join("public/people", id); mkdirSync(to, { recursive: true });
const js = (await build({ entryPoints: ["src/vision.js"], bundle: true, format: "esm", write: false })).outputFiles[0].text;
const be32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const chunk = (name, data) => { const body = Buffer.concat([Buffer.from(name), data]); return Buffer.concat([be32(data.length), body, be32(crc32(body))]); };
// one byte a pixel: a browser's canvas can only write four
function greyPng(mask, w, h) {
  const rows = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) mask.copy(rows, y * (w + 1) + 1, y * w, (y + 1) * w);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", Buffer.from([...be32(w), ...be32(h), 8, 0, 0, 0, 0])), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const types = { ".js": "text/javascript", ".wasm": "application/wasm", ".jpg": "image/jpeg", ".png": "image/png" };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url()), file = url.pathname;
    if (url.hostname !== "localhost") return route.abort();
    if (file === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    const body = file === "/v.js" ? js : readFileSync(file.startsWith("/vision/") ? join("public", file) : file === "/parts.png" ? join(to, file) : file === "/was.png" ? join(dirname(dir), "before.png") : file === "/was-cut.png" ? join(dirname(to), "cut-before.png") : join(dir, basename(file)));
    return route.fulfill({ contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  await page.goto("http://localhost/");
  for (const [photo, out] of [["clean.jpg", "cut.png"], ["before.png", "cut-before.png"], ["clothsy.jpg", "cut-clothsy.png"], ["measured.jpg", "cut-measured.png"], ["final.jpg", "cut-final.png"]].filter(([f]) => existsSync(join(dir, f)))) {
    const { mask, clothes, landmarks, w, h, look, ms, only } = await page.evaluate(async ([photo, wantLook, parts]) => {
      const { look, miss, cleanEdge, withPiece } = await import("/v.js");
      const text = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
      const picture = await createImageBitmap(await (await fetch("/" + photo)).blob()), t = performance.now(), found = await look(picture), { w, h, person } = found, ms = Math.round(performance.now() - t);
      if (miss(found)) throw new Error(photo + ": " + miss(found));
      if (parts) {                           // on a try-on: what Clothsy left alone keeps the cut of the photo before
        const [on, was, cut] = await Promise.all(["parts", "was", "was-cut"].map(async (f) => createImageBitmap(await (await fetch("/" + f + ".png")).blob()))), c = new OffscreenCanvas(cut.width, cut.height).getContext("2d");
        c.drawImage(cut, 0, 0);
        withPiece(person, on, w, h, picture, { picture: was, person: c.getImageData(0, 0, cut.width, cut.height).data.filter((_, i) => i % 4 === 0) });
      }
      const mask = text(person), more = { clothes: text(found.clothes), landmarks: found.landmarks };
      const one = new OffscreenCanvas(w, h), x = one.getContext("2d"), both = new OffscreenCanvas(w * 4, h * 2), y = both.getContext("2d");
      x.drawImage(picture, 0, 0);
      const d = x.getImageData(0, 0, w, h);
      cleanEdge(d.data, person, w, h);
      x.putImageData(d, 0, 0);
      // Behind the person: their own colours, blurred, so that the picture's edge pixels hold nothing else.
      const flat = new OffscreenCanvas(w, h), z = flat.getContext("2d"); z.fillStyle = "#8a8a8a"; z.fillRect(0, 0, w, h); z.filter = "blur(8px)"; for (let i = 0; i < 6; i++) z.drawImage(one, 0, 0); z.filter = "none"; z.drawImage(one, 0, 0);
      const jpeg = async (c, quality) => text(new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality })).arrayBuffer())), only = await jpeg(flat, 0.94);
      if (!wantLook) return { mask, ...more, w, h, ms, only };
      ["#d3190f", "#1735c4"].forEach((ink, i) => { y.fillStyle = ink; y.fillRect(w * 2 * i, 0, w * 2, h * 2); y.drawImage(one, w * 2 * i, 0, w * 2, h * 2); });
      return { mask, ...more, w, h, ms, only, look: await jpeg(both, 0.9) };
    }, [photo, !!checks, ["clean.jpg", "measured.jpg"].includes(photo) && existsSync(join(to, "parts.png"))]);
    writeFileSync(join(to, out), greyPng(Buffer.from(mask, "base64"), w, h));
    writeFileSync(join(to, photo.replace(".png", ".jpg")), withAiLabel(Buffer.from(only, "base64"), photo === "before.png" ? { description: "Sample picture made with AI", credit: "Google AI" } : { description: "AI-generated try-on on a sample picture made with AI", credit: "Google AI, Clothsy AI" }));
    if (photo === "measured.jpg") writeFileSync(join(to, "mask.png"), greyPng(Buffer.from(clothes, "base64"), w, h));
    if (photo === (existsSync(join(dir, "measured.jpg")) ? "measured.jpg" : "before.png")) writeFileSync(join(dir, "look.json"), JSON.stringify({ landmarks }));
    if (checks) { mkdirSync(checks, { recursive: true }); writeFileSync(join(checks, out.replace(".png", "-on-red-and-blue.jpg")), Buffer.from(look, "base64")); }
    console.log(join(to, out), ms, "ms");
  }
} finally { await browser.close(); }
