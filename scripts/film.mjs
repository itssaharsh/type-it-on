// node scripts/film.mjs out/film.mp4 [seconds] [every]: films the real page, frame by frame, by its own clock. Real clicks and keys; writes the moments that make a sound to out/film.json. every = 6 keeps one frame in six, for a quick draft.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process"; import { chromium } from "playwright-core";
const [out = "out/film.mp4", most = 999, every = 1] = process.argv.slice(2), FPS = 30, W = 1440, H = 810, T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
const sv = http.createServer((q, r) => { let f = path.join("public", decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": T[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(r); }); await new Promise((k) => sv.listen(0, "127.0.0.1", k));
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 4 / 3 }); p.on("pageerror", (e) => console.log("ERR", e.stack?.slice(0, 600)));
await p.goto("http://127.0.0.1:" + sv.address().port + "/?film"); await p.waitForFunction(() => window.tio?.ready, null, { timeout: 120000 });
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS / every), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] }), cdp = await p.context().newCDPSession(p);
await p.evaluate(() => {
  document.documentElement.style.scrollBehavior = "auto"; const heard = (window.heard = []), was = tio.words.landed, thump = Object.getPrototypeOf(tio.sets[0][0]), t0 = thump.thump, peel = tio.words.peel; window.now = 0;
  tio.words.landed = (l) => { heard.push([now, "land"]); was(l); }; tio.words.peel = (...a) => { heard.push([now, "peel"]); peel(...a); }; thump.thump = function (side, force = 1) { if (force > 1.5) heard.push([now, "shirt"]); return t0.call(this, side, force); };
  const c = document.createElement("div"); c.id = "hand"; c.style.cssText = "position:fixed;z-index:99;left:0;top:0;width:30px;height:36px;pointer-events:none;filter:drop-shadow(0 2px 3px #0008)"; c.innerHTML = '<svg viewBox="0 0 20 24" width="30" height="36"><path d="M2 1v18l4.6-4.2 3 7 3.4-1.5-3-6.8H16z" fill="#1b1b20" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'; document.body.append(c);
  // CSS moves by the clock of the film too.
  const seen = new WeakMap(); window.step = (dt, hand, show) => { now += dt; for (const a of document.getAnimations()) { const t = (seen.get(a) ?? -dt * 1000) + dt * 1000; if (!seen.has(a)) a.pause(); seen.set(a, t); const end = a.effect.getComputedTiming().endTime; if (t >= end) a.finish(); else a.currentTime = t; }
    c.style.translate = hand.x + "px " + hand.y + "px"; c.style.scale = hand.down ? ".86" : "1"; c.style.opacity = hand.off || document.elementFromPoint(hand.x, hand.y)?.id === "flat" ? 0 : 1; if (hand.scroll !== undefined) scrollTo(0, hand.scroll); tio.stage.blind = true; tio.tick(dt / 2); tio.stage.blind = !show; tio.tick(dt / 2); return scrollY; };
});
let n = 0, hand = { x: W * .62, y: H + 60, off: false }, at = 0; const own = [], note = (what) => own.push([n / FPS, what]), began = Date.now(), ease = (k) => (k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
async function frame() { const show = n % every === 0; at = await p.evaluate(([dt, h, show]) => step(dt, h, show), [1 / FPS, hand, show]); hand.scroll = undefined; if (show) { const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true, clip: { x: 0, y: at, width: W, height: H, scale: 1 } }); if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((k) => ff.stdin.once("drain", k)); } if (++n % 60 === 0) console.log(n / FPS + " s", Math.round((Date.now() - began) / n), "ms a frame"); if (n / FPS >= most) { await end(); process.exit(0); } }
const hold = async (s) => { for (let i = 0; i < Math.round(s * FPS); i++) await frame(); };
async function move(x, y, s = .6) { const a = { ...hand }, f = Math.max(1, Math.round(s * FPS)); for (let i = 1; i <= f; i++) { const k = ease(i / f); hand.x = a.x + (x - a.x) * k; hand.y = a.y + (y - a.y) * k - Math.sin(k * Math.PI) * 18; await p.mouse.move(hand.x, hand.y); await frame(); } }
const middle = async (sel) => { const r = await p.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
async function click(sel, s = .55, dx = 0) { const [x, y] = await middle(sel); await move(x + dx, y + 4, s); hand.down = true; note("click"); await p.mouse.down(); await frame(); await frame(); await p.mouse.up(); hand.down = false; await frame(); }
async function type(text, cps = 15) { let t = 0; for (const c of text) { note("key"); await p.keyboard.type(c); t += FPS / cps * (c === " " ? 1.5 : .75 + .5 * ((c.charCodeAt(0) * 7) % 10) / 10); while (t >= 1) { await frame(); t--; } } }
async function go(y, s = 1.3) { const a = at; note("scroll"); const f = Math.round(s * FPS); for (let i = 1; i <= f; i++) { hand.scroll = Math.round(a + (y - a) * ease(i / f)); await frame(); } }
const top = (sel) => p.evaluate((s) => document.querySelector(s).offsetTop, sel);
async function end() { ff.stdin.end(); await new Promise((k) => ff.on("close", k)); const heard = await p.evaluate(() => heard); fs.writeFileSync(out.replace(/mp4$/, "json"), JSON.stringify({ length: n / FPS, heard: [...heard, ...own].sort((a, b) => a[0] - b[0]) })); await b.close(); sv.close(); console.log("done", n / FPS, "s of film in", Math.round((Date.now() - began) / 1000), "s"); }

// Own clothes, shirts, words.
await hold(5.3); await p.waitForFunction(() => tio.gap(), null, { timeout: 120000 }); await click(".try:last-of-type", .7); await hold(2.1);
await click("#text", .5, -40); await hold(.35); await type("I was told there would be snacks"); await hold(1.6);
// Colour and letters.
hand.off = true; await go(await top("#colour")); hand.off = false; await hold(.3); for (const [name, s] of [["blue", 1.2], ["green", 1.2]]) { const i = { blue: 2, green: 3 }[name]; note("ink"); await click("#look .ink label:nth-of-type(" + i + ")", .45); await hold(s); } await click("#look .face label:nth-of-type(3)", .5); await hold(1.3); await click("#look .face label:nth-of-type(1)", .4); await hold(.9);
// One try-on each: the patch.
await go(await top("#once")); await hold(.9); { const r = await p.locator("#flat").boundingBox(), at = (x, y) => [r.x + r.width * x, r.y + r.height * y]; await move(...at(.2, .12), .8); await hold(.4); await move(...at(.82, .3), 1); await hold(.3); await move(...at(.5, .55), .9); await move(...at(.16, .8), .9); await move(...at(.85, .72), 1); await hold(.5); }
// Clothsy's own picture.
await go(await top("#check")); await hold(1.6); { const [x, y] = await p.evaluate(() => { const f = tio.sets[3][0], a = f.where(1.6, 1.4), k = tio.stage.D / (tio.stage.D + .35); return [innerWidth / 2 + a.x * 100 * k, innerHeight / 2 - (a.y + scrollY / 100) * 100 * k]; }); await move(x, y, .8); await move(x + 175, y + 4, 2.2); await hold(.2); await move(x + 90, y + 220, .5); }
for (const i of [1, 4]) { await click("#pairs button:nth-of-type(" + i + ")", .7); await p.waitForFunction((i) => document.querySelector("#pairs button:nth-of-type(" + i + ")").ariaPressed === "true", i); await hold(1.3); }
// Who wears what.
await go(await top("#order")); await click("#order .ov-label input", .5, -120); await type("Nani, Intern", 15); note("key"); await p.keyboard.press("Enter"); await hold(.6);
for (const [row, size] of [[5, 2], [6, 1]]) await click("#order li:nth-child(" + row + ") .ov-sizes label:nth-of-type(" + size + ")", .32); await hold(.7);
// Everybody.
hand.off = true; await go(await p.evaluate(() => document.querySelector("footer").offsetTop - innerHeight), 1.1); await hold(1.5); await go(0, 1.9); await hold(.3);
// The last words are the name.
hand.off = false; Object.assign(hand, { x: W * .5, y: H + 40 }); await click("#text", .5, -40); await p.keyboard.press("Control+A"); await hold(.25); await type("Type it on", 10); hand.off = true; await hold(3.6); await end();
