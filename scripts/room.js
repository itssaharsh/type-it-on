// In the browser, for scripts/room.mjs: every piece is drawn with its real material, but each pixel says which point of the flat cloth it shows. So we know what a visitor can see of it: folds, jacket, strings and pegs are all in the way as they are on the page.
import * as THREE from "three";
import { loadClothes, NAMES } from "../src/clothes.js";
import { Garment } from "../src/dress.js";
import { set } from "../src/type.js";
import { measure } from "../src/words.js";

const CELL = .2, PX = 26, W = 40, H = 46, POSES = [[0, 0, 0], [.22, 0, 0], [-.22, 0, 0], [0, .2, 0], [0, -.2, 0], [0, 0, .1], [0, 0, -.1]];
await loadClothes("/clothes/"); const FONTS = ["400 40px Caprasimo", '900 40px "Archivo Black Cut"', '900 40px "Sofia Tall"']; await Promise.all(FONTS.map((f) => document.fonts.load(f)));
const gl = new THREE.WebGLRenderer(), into = new THREE.WebGLRenderTarget(W * PX, H * PX, { type: THREE.FloatType }), D = H / 2 / Math.tan(Math.PI / 18), cam = new THREE.PerspectiveCamera(20, W / H, 10, D + 60), out = new Float32Array(W * PX * H * PX * 4); cam.position.set(0, -18, D); gl.toneMapping = THREE.NoToneMapping; gl.setClearColor(0, 0);
/** Cells of the flat part that can be seen from this side in every pose: { "x,y": share of the pixels a flat cloth would show }. */
function seen(g, piece, part, round) {
  const scene = new THREE.Scene(); scene.add(g.group); g.pegs.forEach((p) => { p.scale.setScalar(1.3); }); let least = null;
  g.group.traverse((m) => { if (!m.isMesh) return; if (!m.u) { m.material = new THREE.MeshBasicMaterial({ color: 0 }); return; } const was = m.material.onBeforeCompile, mine = m === piece ? 1 : 0, { defines } = m.material; m.material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, toneMapped: false }); m.material.defines = { ...defines }; m.material.onBeforeCompile = (s) => { was(s); s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `gl_FragColor = ${mine} == 1 && gl_FrontFacing ? vec4(vFlat, vPart + 1., 1.) : vec4(0.);`); }; m.material.customProgramCacheKey = () => "room" + mine + m.head.look; });
  for (const [a, b, yaw] of POSES) {
    g.swing.set(a, b); g.body.rotation.y = (round ? Math.PI : 0) + yaw; gl.setRenderTarget(into); gl.clear(); gl.render(scene, cam); gl.readRenderTargetPixels(into, 0, 0, W * PX, H * PX, out); const n = new Map();
    for (let i = 0; i < out.length; i += 4) if (Math.abs(out[i + 2] - part - 1) < .02) { const k = Math.floor(out[i] / CELL) + "," + Math.floor(out[i + 1] / CELL); n.set(k, (n.get(k) ?? 0) + 1 / (PX * PX * CELL * CELL)); }
    if (!least) least = n; else for (const [k, v] of least) least.set(k, Math.min(v, n.get(k) ?? 0));
  } return least;
}
const TEXT = ["Hi", "Sorry we’re late", "Congratulations", "नमस्ते दोस्तों", "Raj and Joey get married in Jaipur"], U = 40, PHONE = 5.1;   // so many pixels is an inch of cloth on a phone of 390 x 844
/** Points of ink of every letter, on the 12 x 15 inches of the words. */
const INK = TEXT.flatMap((text) => ["iron", "block", "tall"].map((face) => { const laid = set({ text, face }, measure), c = document.createElement("canvas"); c.width = 12 * U; c.height = 15 * U; const q = c.getContext("2d", { willReadFrequently: true });
  return { text, face, cap: laid.size * laid.face.cap / 12, letters: laid.letters.map((l) => { q.clearRect(0, 0, c.width, c.height); q.font = `${laid.face.weight} ${l.size * U}px "${laid.face.css}"`; q.textAlign = "center"; q.fillText(l.c, l.x * U, l.y * U); const d = q.getImageData(0, 0, c.width, c.height).data, at = []; for (let j = 0; j < c.height; j += 4) for (let i = 0; i < c.width; i += 4) if (d[(j * c.width + i) * 4 + 3] > 128) at.push([i / U, j / U]); return { c: l.c, at }; }) }; }));
/** A cell counts when at least .42 of a flat one is left; a hole of a button is no harm. */
function free(mask) { const raw = (x, y) => (mask.get(x + "," + y) ?? 0) >= .42; return (x, y) => raw(x, y) || raw(x - 3, y) && raw(x + 3, y) && raw(x, y - 3) && raw(x, y + 3); }
const share = (ok, letter, [x, y, w, h]) => { let n = 0; for (const [i, j] of letter.at) if (ok(Math.floor((x + i / 12 * w) / CELL), Math.floor((y + j / 15 * h) / CELL))) n++; return n / letter.at.length; };
/** The letter of every text that is hidden most. */
const whole = (ok, rect) => INK.map(({ text, face, letters }) => letters.reduce((worst, l) => { const s = share(ok, l, rect); return s < worst[2] ? [text, face, +s.toFixed(2), l.c] : worst; }, [text, face, 1, ""]));
/** The widest place where every letter of every text is whole, as high as it goes. */
function best(ok, from, most) { for (let w = most; w > 3; w -= .2) for (let y = from - .5; y < from + 5; y += .2) for (const dx of [0, .1, -.1, .2, -.2, .3, -.3]) { const r = [dx - w / 2, y, w, w * 1.25]; if (INK.every(({ letters }) => letters.every((l) => share(ok, l, r) >= .94))) return r.map((v) => +v.toFixed(2)); } return null; }
const shared = { ink: { value: new THREE.Color("#d3190f") }, cloth: { value: new THREE.Color("#fff") } };
window.room = NAMES.map((name) => { const res = { name }; for (const side of ["front", "back"]) {
  const g = new Garment(name, shared), piece = side === "back" ? g.top : g.main, area = side === "back" ? g.head.area.back : null, rect = side === "back" ? (g.behind ?? (() => { const [, x, y, w, h] = area, wide = Math.min(w, h / 1.25); return [x + (w - wide) / 2, y, wide, wide * 1.25]; })()) : g.words.slice(1), mask = seen(g, piece, side === "back" ? 1 : 0, side === "back");
  res[side] = { rect, words: whole(free(mask), rect), small: INK.map(({ text, face, cap }) => [text, face, +(cap * rect[2] * PHONE).toFixed(1)]).sort((a, b) => a[2] - b[2])[0], best: best(free(mask), side === "back" ? 4.4 : { hoodie: 6.6 }[name] ?? 5, 13.4), mask: [...mask].map(([k, v]) => [...k.split(",").map(Number), +v.toFixed(2)]) }; } return res; });
