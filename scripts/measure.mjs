// node scripts/measure.mjs OUT [JOBS]: draws every piece straight from the front, white, on white, and where each pixel lies on the flat cloth. scripts/measure.py puts the marks on. Both at once: bash scripts/measure.sh
// JOBS: JSON, [{ out, name, w, h, ppi, x, y, swing, turn, look }] with sizes in pixels, x and y the inches in the middle of the picture; without it the four shop pictures.
// look: the piece carries the design of the first screen. JOBS "finished": the four shop pictures of that, for Clothsy.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const NAMES = ["tshirt", "kurta", "hoodie", "denim"], [out = "out/measure", jobs] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const page = async (names) => {
  await loadClothes("/clothes/", names); const make = (antialias) => new THREE.WebGLRenderer({ antialias, preserveDrawingBuffer: true }), seen = make(true), flat = make(false); seen.shadowMap.enabled = true; seen.shadowMap.type = THREE.PCFShadowMap;
  // The last line of the cloth's own shader is changed, so that both pictures hang exactly alike. 1 front, 2 left, 3 right, 4 collar or hood, 5 the rest of the piece, 6 the jacket over it.
  const where = (p, over, which) => { const own = p.material, m = own.clone(); m.defines = own.defines; m.customProgramCacheKey = () => "where" + over; m.onBeforeCompile = (s) => { own.onBeforeCompile(s); s.uniforms.which = which; s.fragmentShader = "uniform float which;\n" + s.fragmentShader.replace(/}\s*$/, `float code = ${over ? "6." : "gl_FrontFacing && (is(0.) || is(2.) || is(3.)) ? max(1., vPart) : is(5.) ? 4. : 5."}; vec2 q = floor((vFlat + 32.) * 100. + .5); gl_FragColor = vec4((which < .5 ? vec3(code, floor(q.x / 256.), mod(q.x, 256.)) : vec3(code, floor(q.y / 256.), mod(q.y, 256.))) / 255., 1.); }`); }; return m; };
  await document.fonts.load('400 40px "Caprasimo"', OPENING.text); const words = new Words({ text: "", ink: "#f00", face: OPENING.face, scale: 1, dx: 0, dy: 0 }, { calm: () => true }); words.bare = true; words.change({ text: OPENING.text }); words.step(0);
  const finished = (name, swing) => { const g = new Garment(name, { ink: { value: new THREE.Color(OPENING.ink) }, cloth: { value: new THREE.Color(CLOTHS[OPENING.cloth]) } }); g.print(OPENING, words); g.swing.set(...swing); return [g.main, g.jacket].filter(Boolean); };
  window.head = (name) => kinds[name].head;
  window.shoot = ({ name, w, h, ppi, x, y, swing = [0, 0], turn = 0, look }) => {
    const scene = new THREE.Scene(), g = new THREE.Group(), { over } = kinds[name].head, o = { cloth: "#ffffff", thread: "#e4e2de", swing: new THREE.Vector2(...swing) }; scene.add(g); g.rotation.y = turn * Math.PI / 180;
    const pieces = look ? finished(name, swing) : over ? [new Piece(over, { ...o, under: true }), new Piece(name, { ...o, cloth: "#2f4a73", thread: undefined })] : [new Piece(name, o)]; g.add(...pieces);
    const far = h / ppi / 2 / Math.tan(Math.PI / 45), cam = new THREE.PerspectiveCamera(8, w / h, far - 40, far + 40); cam.position.set(x, -y, far); cam.lookAt(x, -y, 0);
    const sun = new THREE.DirectionalLight("#ffffff", 1.45), sky = new THREE.HemisphereLight("#ffffff", "#dcdad7", 1.85); sun.position.set(-50, 40, 90); sun.target.position.set(0, -20, 0); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 220 }); sun.shadow.normalBias = .12; sun.shadow.bias = -.0004; sun.shadow.radius = 6; scene.add(sun, sun.target, sky);
    const take = (gl, back) => { gl.setPixelRatio(1); gl.setSize(w, h); gl.setClearColor(back, 1); gl.render(scene, cam); return gl.domElement.toDataURL().split(",")[1]; }, blank = take(seen, "#ffffff"), which = { value: 0 };
    pieces.forEach((p, i) => { p.material = where(p, over && i ? 1 : 0, which); }); const a = take(flat, "#000000"); which.value = 1; return { blank, x: a, y: take(flat, "#000000") };
  };
  window.ready = true;
};
const js = (await build({ stdin: { contents: `import * as THREE from "three"; import { loadClothes, kinds, Piece } from "./src/clothes.js"; import { Garment } from "./src/dress.js"; import { Words } from "./src/words.js"; import { CLOTHS } from "./src/look.js"; import { OPENING } from "./src/looks.js"; (${page})(${JSON.stringify(NAMES)}).catch((e) => { window.ready = String(e); });`, resolveDir: "." }, bundle: true, format: "esm", write: false })).outputFiles[0].text;
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const p = await browser.newPage(); p.on("console", (m) => { if (m.type() === "error") console.log(m.text().slice(0, 600)); });
  await p.route("**/*", (r) => { const { hostname, pathname } = new URL(r.request().url()); if (hostname !== "localhost") return r.abort(); if (pathname === "/") return r.fulfill({ contentType: "text/html", body: '<!doctype html><style>@font-face { font-family: Caprasimo; src: url(/font/caprasimo.ttf); }</style><script type="module" src="/m.js"></script>' }); return pathname === "/m.js" ? r.fulfill({ contentType: "text/javascript", body: js }) : /^\/(clothes|font)\//.test(pathname) ? r.fulfill({ body: readFileSync("public" + pathname) }) : r.fulfill({ status: 404 }); });
  await p.goto("http://localhost/"); await p.waitForFunction(() => window.ready); const ready = await p.evaluate(() => window.ready); if (ready !== true) throw new Error(ready);
  const shop = async (name) => { const { box: [a, b] } = await p.evaluate((n) => window.head(n), name), high = b[1] - a[1]; return { out: name, name, w: 3200, h: 3200, ppi: 3200 * .95 / high, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  for (const job of jobs?.startsWith("[") ? JSON.parse(jobs) : (await Promise.all(NAMES.map(shop))).map((j) => ({ ...j, look: jobs === "finished" }))) { const t = Date.now(), got = await p.evaluate((j) => window.shoot(j), job); for (const k in got) writeFileSync(out + "/" + job.out + "-" + k + ".png", Buffer.from(got[k], "base64")); writeFileSync(out + "/" + job.out + ".json", JSON.stringify(job)); console.log(job.out, Date.now() - t, "ms"); }
} finally { await browser.close(); }
