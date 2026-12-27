import "./style.css"; import "./order-view.css"; import "./addphoto.css";
import * as THREE from "three";
import { Letters, loadFaces, letterMesh } from "./letters.js";
import { FACES, INKS, set, tidy, PRINT, letters as split, paint } from "./type.js";
import { PersonPrint } from "./print.js";
import { Figure } from "./figure.js";
import { Stage } from "./stage.js";
import { lineUp, places, shirtFirst } from "./cast.js";
import { Words, measure, sheet, inkTexture, inkCanvas } from "./words.js";
import { apart, inch as pxPerInch, SAME } from "./compare.js";
import { drawnByClothsy, garment, isOpen } from "./check.js";
import { look as findPerson, maskPng, trim } from "./vision.js";
import { savedPeople, savePerson, forgetPerson } from "./people.js";
import { orderView } from "./order-view.js";
import { readHash } from "./order.js";

const $ = (s) => document.querySelector(s), root = document.documentElement, q = new URLSearchParams(location.search), film = q.has("film");
const slow = matchMedia("(prefers-reduced-motion: reduce)"), calm = () => slow.matches || q.has("still") || weak, wait = (s) => new Promise((r) => later.push([clock + s, r])), later = []; let clock = 0, weak = false;
const bitmap = async (u) => { const r = await fetch(u); if (!r.ok) throw Error(u); return createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }); };
const shared = readHash(location.hash), START = "Sorry we’re late", first = shared?.design.text ?? START;
const design = { text: "", ink: shared?.design.ink ?? INKS.tomato, face: FACES[shared?.design.face] ? shared.design.face : "iron", scale: 1, dx: 0, dy: 0 }; let group = shared?.group ?? "";
root.style.setProperty("--ink", design.ink);

const input = $("#text"), stage = new Stage($("#scene"), design.ink), { scene } = stage, sections = [...document.querySelectorAll("main > section")];
const fontsReady = Promise.all([...Object.values(FACES).map((f) => document.fonts.load(f.weight + ' 40px "' + f.css + '"')), loadFaces({ iron: FACES.iron })]);
const people = []; let line = [], scroll = 0, W = 0, H = 0, tries = new Set(), rest = 0, own = false, ready = false;

// Letters go to every chest in sight.
const inSight = (stop) => { const s = stage.stops?.[stop] ?? { top: 0, height: H }; return scroll > s.top - H * .8 && scroll < s.top + s.height - H * .2; };
const chests = () => [0, 1, 4].filter(inSight).flatMap((k) => sets[k]).filter((f) => !f.away && !f.bare);
const spot = (f, l) => { const p = f.where(l.x, l.y); return { x: p.x, y: p.y, z: p.z, rz: p.rz, wide: p.wide, size: l.size * p.inch }; };
const words = new Words(design, { calm, landed: (l) => { for (const f of chests()) f.thump((l.x - 6) / 6, .5); },
  fly: (l, delay, land) => { const all = chests(); if (!all.length || !letters) return land(); let left = 1; all.forEach((f, i) => letters.fly({ c: l.c, face: faceName(l.face), to: () => spot(f, l), delay: delay * 1000, onLand: () => { if (left-- === 1) land(); } })); },
  peel: (l) => { for (const f of chests()) letters?.peel({ c: l.c, face: faceName(l.face), at: spot(f, l) }); } });
const faceName = (f) => Object.keys(FACES).find((k) => FACES[k] === f);
let letters = null, sharpest = 1.75; const sets = [[], [], [], [], []];                              // the people of each stop

// The sample people, and the shirt for everybody who is not here yet.
const SAMPLES = ["raj", "joey", "harsh", "jem"], SHOWN = "joey";   // the measuring stop shows one of them
async function loadPerson(id) {
  const at = "/people/" + id + "/", p = await (await fetch(at + "person.json")).json(), get = (n) => (p[n] ? bitmap(at + p[n]) : null), [clean, mask, cut, before, cutBefore] = await Promise.all(["clean", "mask", "cut", "before", "cutBefore"].map(get));
  return { ...p, at, images: { clean, mask, cut, before, cutBefore } };
}
const prints = new Map(), printOf = (p) => prints.get(p.id) ?? prints.set(p.id, new PersonPrint(stage.gl, p.map ? { photo: p.images.clean, shirt: p.images.mask, cut: p.images.cut, map: p.map, inkTexture: words.texture } : { photo: p.images.before, cut: p.images.cutBefore, map: corners(p.images.before) })).get(p.id);
const corners = ({ width: w, height: h }) => ({ cols: 2, rows: 2, pts: [[0, 0], [w, 0], [0, h], [w, h]] });   // no words on somebody's own clothes
let empty = null;
const figureOf = (p) => p.map ? new Figure(printOf(p), { landmarks: p.landmarks, own: p.images.before && p.images.cutBefore ? { photo: p.images.before, cut: p.images.cutBefore } : null }) : p.images ? Object.assign(new Figure(printOf(p), { landmarks: p.landmarks }), { bare: true }) : new Figure(empty.print, { landmarks: empty.landmarks });

let narrow = false;
function castAll() {
  line = lineUp(people, { narrow: (narrow = root.clientWidth < 760) }); for (const k of [0, 1, 4]) { for (const f of sets[k]) scene.remove(f.group); sets[k] = line.map((a) => { const p = people.find((x) => x.id === a.id), f = figureOf(a.photo ? p : {}); f.who = a; scene.add(f.group); return f; }); }
  const box = $("#who"); box.replaceChildren(...line.filter((a) => !a.photo).map((a) => { const b = document.createElement("button"); b.type = "button"; b.className = "who"; b.dataset.id = a.id; b.append(a.ask ?? a.name); const s = document.createElement("small"); s.textContent = "Add a photo"; b.append(s); b.addEventListener("click", () => addPhoto(a.ask ? "" : a.name)); return b; }));
}

// ---- Layout -------------------------------------------------------------------------------------------------
function layout(now = true) {
  W = root.clientWidth; H = innerHeight; const phone = W < 760; if (phone !== narrow && sets[0].length) castAll(); stage.view(W, H, sections.map((s) => ({ top: s.offsetTop, height: s.offsetHeight })), Math.min(film ? 2 : sharpest, devicePixelRatio)); letters?.view({ w: W / 100, h: H / 100, phone, floors: stage.floors });
  const put = (f, slot, stop, z = -.35) => { const a = stage.at(slot.x, slot.y, stop, z - (slot.back ?? 0)); f.place({ x: a.x, y: a.y, torso: slot.torso * a.k, z: z - (slot.back ?? 0), rz: slot.rz ?? 0, floor: stage.floors[stop] }, now); };
  const lead = shirtFirst(people); places(line.length, W, H, { lead }).forEach((s, i) => { put(sets[0][i], s, 0); const b = document.querySelector('.who[data-id="' + line[i].id + '"]'); if (b) { b.hidden = phone && lead; const half = Math.min(80, b.offsetWidth / 2); b.style.left = Math.min(W - half - 6, Math.max(half + 6, s.x)) + "px"; b.style.top = Math.max(120, lead ? s.y - s.torso * .12 - 12 - b.offsetHeight : s.y - s.torso * .5 - b.offsetHeight * .5) + "px"; } });
  places(line.length, W, H, { big: 1.08, lead }).forEach((s, i) => put(sets[1][i], { ...s, y: s.y + H * (phone ? -.02 : .025) }, 1));
  const u = Math.min(H / 900, W / 1300), last = sections[4], foot = last.offsetHeight, room = parseFloat(getComputedStyle(last).paddingBottom);
  places(line.length, W, room * 1.12, { big: !phone ? 1 : line.length > 3 ? 1.15 : .66, lead }).forEach((s, i) => put(sets[4][i], { ...s, y: s.y + foot - room * 1.12 - (!phone ? 55 : line.length > 3 ? 50 : 88) }, 4));
  if (sets[2].length) { const s = phone ? { x: W * .755, y: H * .56, torso: W * .56 } : { x: W * .81, y: H * .985 - 420 * u, torso: 420 * u }; put(sets[2][0], s, 2); const px = phone ? W * .0155 : 16 * u, x = phone ? W * .245 : W * .482, y = phone ? H * .6 : H * .56, a = stage.at(x, y, 2, -.2); flat.position.set(a.x, a.y, -.2); flat.scale.setScalar(px * a.k); const el = $("#flat"); Object.assign(el.style, { left: x - 6 * px + "px", top: y + (333.33 / 42.667 - 18.75) * px + "px", width: 12 * px + "px", height: 15 * px + "px" }); }
  if (sets[3].length) { const t = phone ? W * .54 : 385 * u, y = H * (phone ? .87 : .96) - t; sets[3].forEach((f, i) => { const x = W * (phone ? [.27, .75][i] : [.55, .835][i]); put(f, { x, y, torso: t }, 3); const el = $(i ? ".under.theirs" : ".under.ours"); el.style.left = x + "px"; el.style.top = y + t * (phone ? .6 : .66) + "px"; }); }
  buildBig();
}

// ---- The words as tall as a person ---------------------------------------------------------------------------
const big = new THREE.Group(); scene.add(big); let bigKey = "";
function buildBig() {
  const { lines, face } = set({ ...words.design, scale: 1 }, measure), key = [lines, faceName(face), W, H].join("|"); if (key === bigKey || !letters || !stage.stops) return; bigKey = key; big.clear(); if (!lines.length) return;
  // The words stand on each other between two shelves and fill the space: as often as it takes.
  const z = -2.5, k = (stage.D - z) / stage.D, wide = W / 100 * k * 1.02, foot = stage.floors[1], tall = stage.floors[0] - .3 - foot, sizes = lines.map((l) => Math.min(wide / measure(l, face), tall * .46 / face.cap)), rows = []; let sum = 0, seed = 7;
  for (let i = 0; i < 24; i++) { const s = sizes[i % lines.length], h = s * face.cap * 1.06; if (rows.length >= lines.length && sum + h * .5 > tall) break; rows.push([lines[i % lines.length], s]); sum += h; }
  const fit = Math.min(1.25, tall / sum), rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let y = foot + tall; for (const [l, s0] of rows) {
    const s = s0 * fit, w = measure(l, face) * s; let before = ""; y -= s * face.cap * 1.06;
    for (const c of split(l)) { const cw = measure(c, face) * s, m = c.trim() && letterMesh(c, faceName(face), s, .5); before += c; if (!m) continue; m.position.set(-w / 2 + measure(before, face) * s - cw / 2, y + rnd() * .05, z + rnd() * .1); m.rotation.set((rnd() - .5) * .06, (rnd() - .5) * .12, (rnd() - .5) * .05); m.castShadow = m.receiveShadow = true; big.add(m); }
  }
}

// ---- One try-on each: the same letter on the flat shirt and on the chest -------------------------------------
const spotCanvas = inkCanvas(600), spotTexture = inkTexture(spotCanvas), spotOnFlat = inkTexture(spotCanvas), hold = { x: 6, y: 5, tx: 6, ty: 5, by: 0 }; let flat = new THREE.Group();
function drawSpot() { const c = [...tidy(words.text)].find((x) => /\S/.test(x))?.toUpperCase() ?? "A", f = set(words.design, measure).face; const x = spotCanvas.getContext("2d"), n = 50; paint(x, f, "#ffffff", [{ c, x: hold.x, y: hold.y + 1.05, size: 3, a: 1 }]); x.save(); x.globalCompositeOperation = "destination-over"; x.beginPath(); x.arc(hold.x * n, hold.y * n, 1.8 * n, 0, 7); x.fillStyle = design.ink; x.fill(); x.restore(); spotTexture.needsUpdate = spotOnFlat.needsUpdate = true; for (const s of sets[2]) s.print.draw(); }
$("#flat").addEventListener("pointermove", (e) => { const b = e.currentTarget.getBoundingClientRect(); hold.tx = (e.clientX - b.left) / b.width * PRINT.w; hold.ty = (e.clientY - b.top) / b.height * PRINT.h; hold.by = clock; });

async function laterStops() {
  const p = people.find((x) => x.id === SHOWN) ?? people.find((x) => x.sample); if (!p?.map) return; const [drawing, worn, cutMeasured] = await Promise.all([bitmap("/people/flat.png"), bitmap(p.at + p.measured), bitmap(p.at + p.cutMeasured)]);
  const map = new THREE.Texture(drawing); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.needsUpdate = true; const inch = 1600 / 42.6667, g = new THREE.PlaneGeometry(inch, inch); for (let i = 0; i < 4; i++) g.attributes.uv.setY(i, 1 - g.attributes.uv.getY(i));
  const cloth = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: .4 })); cloth.castShadow = true; cloth.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .5 });
  const over = new THREE.Mesh(new THREE.PlaneGeometry(PRINT.w, PRINT.h), new THREE.MeshBasicMaterial({ map: spotOnFlat, transparent: true, depthWrite: false })); spotOnFlat.colorSpace = THREE.SRGBColorSpace; over.material.premultipliedAlpha = true; over.position.set(0, inch / 2 - 333.33 / 42.6667 - PRINT.h / 2, .02); over.renderOrder = 3; flat.add(cloth, over); scene.add(flat);
  sets[2] = [dressed(p, worn, spotTexture, cutMeasured)]; drawSpot(); await breath();
  $("#marks").textContent = p.fit.inPrintArea + " marks found on " + p.name + "’s chest. Hide one, and we guess its place to about " + Math.max(1, Math.round(p.fit.heldOutPx / pxPerInch(sets[2][0].print) * 25.4)) + " mm.";
  // One name for each picture Clothsy has made of the finished words.
  const seen = people.filter((x) => x.sample && x.clothsy); $("#pairs").replaceChildren(...seen.map((x) => { const b = document.createElement("button"); b.type = "button"; b.textContent = x.name; b.dataset.id = x.id; b.addEventListener("click", () => showPair(x)); return b; })); if (seen.length) await showPair(seen.includes(p) ? p : seen[0]); laterStops.done = true; layout(); warm(2, 3);
}
/** Clothsy's saved picture of one of the sample people, beside ours with the same words. */
async function showPair(p) {
  const [theirs, cut] = await Promise.all([p.clothsy.image, p.clothsy.cut].map((n) => bitmap(p.at + n))); await pair(p, theirs, cut, sheet({ scale: 1, dx: 0, dy: 0, ...p.clothsy.design }, 1200));
  $("#gap").textContent = far(p.clothsy.apart ?? measured()); for (const b of $("#pairs").children) b.ariaPressed = String(b.dataset.id === p.id); layout();
}
const breath = () => new Promise((r) => setTimeout(r));      // lets the page draw between two heavy steps
const dressed = (p, photo, inkTexture, cut = p.images.cut) => { const f = new Figure(new PersonPrint(stage.gl, { photo, shirt: p.images.mask, cut, map: p.map, inkTexture }), { landmarks: p.landmarks }); f.group.visible = false; scene.add(f.group); return f; };
/** Our picture and Clothsy's own beside each other, and how far apart their words sit. */
async function pair(p, theirs, cut, words) {
  const two = []; two.push(dressed(p, p.images.clean, inkTexture(words))); await breath(); two.push(dressed(p, theirs, null, cut)); await breath(); for (const f of two) f.still = true;
  for (const f of sets[3]) { scene.remove(f.group); f.print.dispose(); } sets[3] = two; two.words = words;
}
const measured = () => apart(sets[3][0].print, sets[3][1].print, sets[3].words);
const far = (d) => (d.same < SAME ? "Clothsy drew something else here, so there is nothing to measure." : d.mm < 3 ? "The words sit in the same place." : "Clothsy sets the words " + Math.round(d.mm) + " mm " + (Math.abs(d.y) >= Math.abs(d.x) ? (d.y > 0 ? "lower" : "higher") : d.x > 0 ? "to the right" : "to the left") + (d.mm < 25 ? ", about a finger’s width." : "."));

// Clothsy draws your own words on you.
const askBar = $("#ask"), told = askBar.firstElementChild, go = askBar.lastElementChild; let drawing = false, drawn = "";
const mine = () => people.findLast((p) => p.agreed && p.before instanceof Blob), nowOn = () => [mine()?.id, tidy(words.text), words.design.ink, words.design.face].join("|");
function tell(text, button = "") { told.textContent = text; go.textContent = button; go.hidden = !button; }
function askAgain() { if (drawing || (drawn && drawn === nowOn())) return; const p = mine(); tell(p ? "Your words on " + p.name + ", drawn by Clothsy." : "Your words on you, drawn by Clothsy.", p ? "Ask Clothsy" : "Add a photo"); }
go.addEventListener("click", async () => {
  const p = mine(); if (!p) return addPhoto(""); if (!words.text.trim()) return tell("Type some words first.", "Ask Clothsy"); const design = { ...words.design }, now = nowOn(); drawing = true; tell("Clothsy is drawing. About 20 seconds.");
  try {
    if (!(await isOpen())) return tell("Clothsy’s fitting room is closed right now. This pair was made before.");
    const theirs = await drawnByClothsy(p, design), seen = await findPerson(theirs); if (seen.count !== 1) throw Error("The picture came back without a clear person in it."); const cut = await createImageBitmap(await maskPng(seen.person, seen.w, seen.h));
    await pair(p, await trim(theirs, cut), cut, sheet(design, 1200)); const d = measured(); $("#gap").textContent = far(d); for (const b of $("#pairs").children) b.ariaPressed = "false"; drawn = now; layout(); tell("That is Clothsy’s own picture of " + p.name + ".");
  } catch (e) { tell(e.message, "Try again"); } finally { drawing = false; }
});

// The same magnifying glass on both pictures.
const glass = { x: 0, y: 0, r: 0, goal: null }, pointer = {};
function lens(dt) {
  if (!sets[3].length || !inSight(3)) return; const [a] = sets[3], f = sets[3].reduce((m, f) => (Math.abs(f.group.position.x - pointer.wx) < Math.abs(m.group.position.x - pointer.wx) ? f : m)), x = (pointer.wx - f.group.position.x) / f.group.scale.x + f.print.w / 2, y = f.print.h / 2 - (pointer.wy - f.group.position.y) / f.group.scale.y, [l, top] = a.print.where(0, 0), [r, low] = a.print.where(12, 11);
  const over = x > l && x < r && y > top && y < low, k = 1 - Math.exp(-dt * 12); if (over) { if (glass.r < .02) Object.assign(glass, { x, y }); glass.x += (x - glass.x) * k; glass.y += (y - glass.y) * k; } glass.r += ((over ? .17 : 0) - glass.r) * k; if (glass.r < .004) glass.r = 0; for (const f of sets[3]) f.material.uniforms.loupe.value.set(glass.x, glass.y, a.torso * glass.r, 1.9);
}
addEventListener("pointermove", (e) => { stage.look.x = (e.clientX / W - .5) * .5; stage.look.y = (.5 - e.clientY / H) * .22; const a = stage.at(e.clientX, e.clientY, 0, 0), y = a.y + (stage.stops[0].top - scroll) / 100; letters?.poke(a.x, y, e.movementX / 100, -e.movementY / 100); const k = (stage.D + .35) / stage.D; pointer.wx = (e.clientX - W / 2) / 100 * k; pointer.wy = -scroll / 100 + (H / 2 - e.clientY) / 100 * k; }, { passive: true });

// ---- Typing, colour, face -------------------------------------------------------------------------------------
function say(text, { byHand = true } = {}) { if (byHand) own = true; design.text = tidy(text); words.change({ text }); rest = clock; askAgain(); order?.update({ people, design: words.design, group }); }
// Words that nobody typed by hand are picked as a whole, so that typing replaces them. The click itself would undo that, so it comes after; a key that is faster than that replaces them too.
let typed = false, fresh = false; input.addEventListener("input", (e) => { if (fresh && e.data) input.value = e.data; fresh = false; typed = true; say(input.value); }); input.addEventListener("focus", () => { own = true; fresh = !typed; setTimeout(() => { if (fresh) input.select(); fresh = false; }); });
// Nobody has to find the field first: any letter starts it.
addEventListener("keydown", (e) => { if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement === document.body && (inSight(0) || inSight(1))) { input.focus({ preventScroll: true }); if (!typed) input.select(); } });
$("#words").addEventListener("submit", (e) => { e.preventDefault(); input.blur(); });
for (const b of document.querySelectorAll(".try")) b.addEventListener("click", () => { const t = b.textContent, was = tidy(input.value); own = true; typed = false; input.value = t; say(t); b.textContent = was.trim() || START; });
async function type(text, pace = .075) { for (const c of split(text)) { if (own) return; input.value += c; say(input.value, { byHand: false }); await wait(pace * (c === " " ? 1.6 : 1)); } }
function look() {
  const box = $("#look"), set1 = document.createElement("fieldset"), set2 = document.createElement("fieldset"); set1.className = "ink"; set2.className = "face"; set1.innerHTML = '<legend class="skip">Ink</legend>'; set2.innerHTML = '<legend class="skip">Letters</legend>';
  const radio = (into, name, value, label, on, style, pick) => { const l = document.createElement("label"), i = document.createElement("input"), s = document.createElement("span"); Object.assign(i, { type: "radio", name, value, checked: on }); i.setAttribute("aria-label", label); s.style.cssText = style; if (name === "face") s.textContent = "Aa"; i.addEventListener("change", (e) => pick(value, l)); l.append(i, s); into.append(l); };
  for (const [name, hex] of Object.entries(INKS)) radio(set1, "ink", hex, name, hex === design.ink, "--c:" + hex, (v, l) => ink(v, l)); for (const [k, f] of Object.entries(FACES)) radio(set2, "face", k, f.name, k === design.face, "font-family:'" + f.css + "';font-weight:" + f.weight, async (v) => { await loadFaces({ [v]: FACES[v] }); design.face = v; words.change({ face: v }); rest = clock; order?.update({ people, design: words.design, group }); }); box.replaceChildren(set1, set2);
}
function ink(hex, from) { const b = from?.getBoundingClientRect(), a = b && !calm() ? stage.at(b.left + b.width / 2, b.top + b.height / 2, 0, 0) : null, p = a && { x: a.x, y: a.y - scroll / 100 }; design.ink = hex; root.style.setProperty("--ink", hex); stage.setInk(hex); letters?.setInk(hex, p); words.change({ ink: hex, wait: .22 }); rest = clock; order?.update({ people, design: words.design, group }); }

// ---- People ---------------------------------------------------------------------------------------------------
let order = null; $("#add").addEventListener("click", () => addPhoto(""));
async function addPhoto(name) { const { openAddPhoto } = await import("./addphoto.js"), p = await openAddPhoto({ name }); if (!p) return; const i = people.findIndex((x) => !x.map && x.name === p.name); if (i >= 0) people.splice(i, 1, p); else people.push(p); if (p.map) await adopt(p); await savePerson(p).catch(() => {}); recast(); order?.update({ people, design: words.design, group });
  const f = sets[0].find((x) => x.who.id === p.id); if (f?.own && !calm() && inSight(0)) { f.inOwn = true; dress(f); } }
async function adopt(p) { const get = async (v) => (v instanceof ImageBitmap ? v : v ? bitmap(v instanceof Blob ? URL.createObjectURL(v) : v) : null), [clean, mask, cut, before, cutBefore] = await Promise.all([p.clean, p.mask, p.cut, p.before, p.cutBefore].map(get)); p.images = { clean: await trim(clean, cut), mask, cut, before: await trim(before, cutBefore), cutBefore }; }
function recast() { castAll(); layout(); askAgain(); for (const b of document.querySelectorAll(".who")) b.classList.add("on"); }
/** Everybody in their shirt, for the group chat. */
async function picture() { const y = scroll; for (const f of sets[0]) f.group.visible = true; stage.step(0, stage.stops[0].top); stage.render(); const s = stage.gl.domElement, c = document.createElement("canvas"); c.width = s.width; c.height = s.height; const x = c.getContext("2d"); x.fillStyle = design.ink; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, 0); stage.step(0, y); stage.render(); return c; }

const IDEAS = "Ten ideas on six people would take 60 try-⁠ons. Here it takes six, and six more to check the winner.";

// ---- The clock ------------------------------------------------------------------------------------------------
function tick(dt) {
  clock += dt; for (let i = later.length - 1; i >= 0; i--) if (own || later[i][0] <= clock) later.splice(i, 1)[0][1](); scroll = window.scrollY; let busy = stage.step(dt, scroll) || words.dirty;
  sets.forEach((s, k) => { const on = inSight(k); for (const f of s) { f.group.visible = on; if ((on || f.drop) && f.step(dt, calm() ? 0 : clock)) busy = true; } }); big.visible = inSight(1); for (const f of extra) f.step(dt, 0);
  // First the people, then the letters that fly to them, then the print: so nothing trails by a frame.
  if (letters?.step(dt, stage.y)) busy = true; if (words.step(dt)) busy = stale = true; if (stale && !stage.blind) { stale = false; for (const p of prints.values()) p.draw(); }
  if (inSight(2) && sets[2].length) { flat.visible = true; if (clock - hold.by > 2.5 && !calm()) { hold.tx = 6 + 4.1 * Math.sin(clock * .8); hold.ty = 6.4 + 4.6 * Math.sin(clock * .53 + 1); } const k = 1 - Math.exp(-dt * 10), dx = hold.tx - hold.x, dy = hold.ty - hold.y; if (Math.abs(dx) + Math.abs(dy) > .004) { hold.x += dx * k; hold.y += dy * k; if (!stage.blind) drawSpot(); } } else flat.visible = false;
  lens(dt); if (rest && clock - rest > 1.1) { rest = 0; const d = words.design; if (d.text.trim()) tries.add([d.text.trim().toUpperCase(), d.ink, d.face].join("|")); const n = people.filter((p) => p.map).length || 1, t = tries.size; $("#tally").textContent = t < 2 ? IDEAS : "You tried " + t + " ideas on " + (n === 1 ? "one person" : n + " people") + ": " + t * n + " try-⁠ons. Here it took " + n + "."; buildBig(); }
  stage.render(); return busy;
}
const extra = []; let stale = false;
/** A blank shirt falls on somebody who still wears their own clothes. */
async function dress(f) { const s = new Figure(empty.print, { landmarks: empty.landmarks }); Object.assign(s, { x: f.x, y: f.y, s: f.s * f.torso / s.torso, rz: f.rz }); Object.assign(s.to, { x: f.x, y: f.y, s: s.s, rz: f.rz }); s.z = f.z + .02; s.still = true; scene.add(s.group); extra.push(s); await s.fall(H / 100 * 1.15); f.inOwn = false; f.thump(0, 2.2); scene.remove(s.group); extra.splice(extra.indexOf(s), 1); }

$("#tally").textContent = IDEAS;
async function start() {
  const [photo, shirtOnly, nobody, samples] = await Promise.all([bitmap("/people/empty.png"), bitmap("/people/empty-mask.png"), fetch("/people/empty.json").then((r) => r.json()), Promise.allSettled(SAMPLES.map(loadPerson)).then((all) => all.flatMap((r) => r.value ?? [])), fontsReady]); people.push(...samples);
  // A stop is shown when there is a picture for it.
  for (const [id, on] of [["once", samples.some((p) => p.map)], ["check", samples.some((p) => p.clothsy)]]) { $("#" + id).classList.toggle("later", !on); $('nav [href="#' + id + '"]').hidden = !on; } $(".note").hidden = shirtFirst(people);
  for (const p of await savedPeople()) await (p.map ? adopt(p) : Promise.resolve()).then(() => people.push(p), () => {});
  empty = { landmarks: nobody.landmarks, print: new PersonPrint(stage.gl, { photo, shirt: shirtOnly, map: nobody.map, inkTexture: words.texture }) }; prints.set("empty", empty.print);
  askAgain(); letters = new Letters({ scene, ink: design.ink }); castAll(); look(); order = orderView($("#order"), { people, design: words.design, group, printCanvas: (px) => sheet(words.design, px), picture, onGroup: (g) => { group = g; }, onPeople: (list) => { for (const p of people) if (!list.some((x) => x.id === p.id)) { forgetPerson(p.id).catch(() => {}); prints.get(p.id)?.dispose(); prints.delete(p.id); } people.splice(0, people.length, ...list.map((p) => ({ ...people.find((x) => x.id === p.id), ...p }))); for (const p of people) if (!p.sample) savePerson(p).catch(() => {}); recast(); } });
  layout(); addEventListener("resize", () => layout()); new ResizeObserver(() => { if (stage.stops && stage.stops.some((s, i) => s.height !== sections[i].offsetHeight)) layout(); }).observe($("main")); ready = true; document.body.classList.add("ready");
  await stage.gl.compileAsync(scene, stage.camera); warm(1, 4); weak = !film && cost() > 150; if (calm()) { if (!own) { say(first, { byHand: false }); input.value = first; } for (const b of document.querySelectorAll(".who")) b.classList.add("on"); }
  // The later stops are made ready when the opening is over, or at once when somebody goes there first.
  Promise.race([calm() || scrollY ? null : opening(), new Promise((r) => addEventListener("scroll", r, { once: true }))]).then(laterStops).catch((e) => console.error(e)); if (!film) requestAnimationFrame(loop);
}
/** How many ms one picture takes here. Without a graphics chip it can be a second: then nothing falls or flies, it is simply there. */
function cost() { const x = stage.gl.getContext(), draw = () => { stage.render(); x.readPixels(0, 0, 1, 1, x.RGBA, x.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now(); }, t = draw(); return draw() - t; }
/** Draws stops that are not in sight yet once, so that arriving there does not stumble. */
function warm(...stops) { const y = window.scrollY; big.visible = flat.visible = true; for (const k of stops) { for (const f of sets[k]) f.group.visible = true; stage.step(0, stage.stops[k].top); letters.step(0, stage.y); stage.render(); } stage.step(0, y); letters.step(0, stage.y); }
/** The first seconds: own clothes, then the shirts fall, then the words come. */
async function opening() {
  const mine = sets[0].filter((f) => f.who.photo), rest = sets[0].filter((f) => !f.who.photo); for (const f of mine) f.inOwn = true; for (const f of rest) { f.away = true; f.lift = f.to.lift = H / 100 * 1.4; f.pose(0); } await wait(.9);
  const falls = [...mine.filter((f) => !f.bare).map((f, i) => wait(i * .12).then(() => dress(f))), ...rest.map((f, i) => wait(.22 + i * .14).then(async () => { f.away = false; await f.fall(H / 100 * 1.15); f.thump(i ? -.5 : .5, 1.6); document.querySelector('.who[data-id="' + f.who.id + '"]')?.classList.add("on"); }))]; await Promise.all(falls); await wait(.25); await type(first);
}
let last = 0, heavy = 0, late = 0;
function loop(t) {
  requestAnimationFrame(loop); const took = last && t - last; last = t; if (document.hidden) return;
  // One long frame is stretched; where every frame is long, time goes on as on the wall and the steps in between are not drawn.
  late = took > 50 ? late + 1 : 0; let left = Math.min(late > 1 ? 1 : .05, took / 1000); for (stage.blind = true; left > .05; left -= .05) tick(.05); stage.blind = false; tick(left);
  // A slow machine gets fewer pixels rather than fewer frames.
  heavy = Math.max(0, heavy + (took > 40 && took < 2000 ? 1 : -1)); if (heavy > 30 && stage.gl.getPixelRatio() > .7) { heavy = 0; sharpest = stage.gl.getPixelRatio() * .75; stage.gl.setPixelRatio(sharpest); }
}
/** For the film and for tests: time goes on only when it is told to. */
window.tio = { tick, get ready() { return ready; }, get busy() { return words.dirty; }, stage, sets, words, say, ink, people, info: () => stage.gl.info.render, gap: () => laterStops.done, measured, showPair, garment: () => garment(words.design) };
start().catch((e) => { console.error(e); document.body.classList.add("plain"); });
