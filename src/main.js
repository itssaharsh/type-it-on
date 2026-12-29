import "./style.css"; import "./order-view.css"; import "./addphoto.css"; import "./check-view.css";
import * as THREE from "three";
import { Letters, loadFaces, SPREAD } from "./letters.js";
import { FACES, INKS, tidy } from "./type.js";
import { PersonPrint } from "./print.js";
import { Figure } from "./figure.js";
import { Stage } from "./stage.js";
import { lineUp, stands } from "./cast.js";
import { Words } from "./words.js";
import { Look, PIECES, CLOTHS, PLACES, homeOf, inkOn, plan, hashOf, lookFrom } from "./look.js";
import { LOOKS, LINES, OPENING } from "./looks.js";
import { IDS, designOf, repeats, clothOf, swatch, setOwn, redrawOwn } from "./dye.js";
import { fromPicture, openPad } from "./own.js";
import { loadClothes, kinds } from "./clothes.js";
import { Garment, Pegged, OnThem, Rope, Line } from "./dress.js"; import { Worn } from "./worn.js"; import { Marks } from "./marks.js";
import { savedPeople, savePerson, forgetPerson } from "./people.js";
import { orderView } from "./order-view.js"; import { SIZES } from "./order.js";
import { Curtain } from "./curtain.js"; import { checkView } from "./check-view.js";
import SAMPLES from "../public/people/all.json";   // written by scripts/people.sh; the first four are on the first screen

const $ = (s) => document.querySelector(s), root = document.documentElement, q = new URLSearchParams(location.search), film = q.has("film"), make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const slow = matchMedia("(prefers-reduced-motion: reduce)"), calm = () => slow.matches || q.has("still") || weak, later = [], wait = (s) => new Promise((r) => later.push([clock + s, r])), runs = [], run = (s, fn) => new Promise((done) => runs.push({ t: 0, s: calm() ? 0 : s, fn, done })); let clock = 0, weak = false;
const bitmap = async (u) => { const r = await fetch(u); if (!r.ok) throw Error(u); return createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }); };

const link = lookFrom(location.hash, IDS);
const FIRST = { ...OPENING, ...link?.look }, NOTHING = { text: "", face: FIRST.face, ink: FIRST.ink, cloth: "white", pattern: null, place: "all", wear: {} };
root.style.setProperty("--ink", NOTHING.ink);
/** Without WebGL there is nothing to draw on: say so, and show the picture of the page. */
function noStage(e) { const main = $("main"); main.className = "flat"; main.replaceChildren(make("h1", { textContent: "Type It On" }), make("p", { textContent: "This page draws the clothes with WebGL, and this browser has it switched off. Please open it in another browser. It looks like this:" }), make("img", { src: "/still.jpg", width: 1440, height: 900, alt: "Four people in a denim jacket, a hoodie, a kurta and a T-shirt, with the same flower design and words on all of them. AI-generated try-ons on sample pictures made with AI." })); $("header").remove(); throw e; }
const input = $("#text"), stage = (() => { try { return new Stage($("#scene"), NOTHING.ink); } catch (e) { return noStage(e); } })(), { scene } = stage, sections = () => [...document.querySelectorAll("main > section:not([hidden])")], people = [], crew = [], falling = [], ORDER = () => sections().indexOf($("#order"));
const INK = { value: new THREE.Color(NOTHING.ink) }, CLOTH = { value: new THREE.Color(CLOTHS.white) }, inkTo = new THREE.Color(NOTHING.ink), clothTo = new THREE.Color(CLOTHS.white), SHARED = { ink: INK, cloth: CLOTH };
let W = 0, H = 0, scroll = 0, ready = false, group = link?.group ?? "", seats = 4, letters = null, back = false, order = null, sharpest = 1.75, stale = true;

// ---- The words -----------------------------------------------------------------------------------------------
// Letters go to every chest that shows its front.
const chests = () => (scroll < H * .7 && !back ? crew.filter((f) => f.garment && f.garment.shown?.chest === "words") : []);
const spot = (f, l) => { const p = f.garment.where(l.x, l.y); return { ...p, size: l.size * p.inch }; }, faceName = (f) => Object.keys(FACES).find((k) => FACES[k] === f); let quiet = false;
const words = new Words({ text: "", ink: "#f00", face: NOTHING.face, scale: 1, dx: 0, dy: 0 }, { calm: () => calm() || quiet, landed: (l) => { for (const f of chests()) { f.thump((l.x - 6) / 6, .4); f.garment.knock((l.x - 6) / 6, .5); } },
  fly: (l, delay, land) => { const all = chests(); if (!all.length || !letters) return land(); let left = 1; for (const f of all) letters.fly({ c: l.c, face: faceName(l.face), to: () => spot(f, l), delay: delay * 1000, onLand: () => { if (left-- === 1) land(); } }); },
  peel: (l, many) => { for (const f of chests()) letters?.peel({ c: l.c, face: faceName(l.face), at: spot(f, l), many }); } });

// ---- The design, and how it gets onto everybody ---------------------------------------------------------------
const look = new Look({ ...NOTHING, wear: {} }, (now, was) => { controls(); if (ready) show(now, was); }), curtain = new Curtain({ scene, stage, ink: NOTHING.ink, calm }); let clothes = null, shown = look.now, cover = null, origin = null, from = null;
const HEAD = $("#h-top").textContent, title = () => (document.body.classList.contains("worn") ? "One try-on. Then every design." : HEAD), head = (text = title(), label = title()) => {
  const h = $("#h-top"); if (h.textContent === text) return; const old = h.cloneNode(true); h.textContent = text; h.ariaLabel = label; if (calm()) return;
  old.removeAttribute("id"); old.ariaHidden = "true"; old.style.cssText = "position:absolute;inset:0 0 auto"; h.after(old); old.animate([{ opacity: 1 }, { translate: "0 -.42em", opacity: 0 }], { duration: 130, easing: "ease-in" }).finished.then(() => old.remove()); h.animate([{ translate: "0 .5em", opacity: 0 }, { opacity: 1, offset: .5 }, { translate: "0 0" }], { duration: 260, delay: 130, fill: "backwards", easing: "cubic-bezier(.2, 1.4, .4, 1)" });
};
/** A new design comes behind the big cloth, and everything else happens before everybody's eyes. Who tries one swatch after the other does not wait for the cloth each time: there the new design soaks in through the one before. */
let shows = 0, trying = false;
async function show(now, was) {
  if (telling) { untell(); was = shown; }
  if (!now.pattern || now.pattern === was.pattern || calm() || scroll > H * .6 || trying && shows > 1 && !cover) { await clothes; return put(Boolean(cover)); }
  const mine = cover = {}; shows++; document.body.classList.add("covered"); head("Nobody look."); await curtain.up({ repeat: clothOf(now.pattern), cloth: CLOTHS[now.cloth], ink: inkOn(now.cloth, now.ink), wait: !ready }); await clothes; if (cover !== mine) return;
  put(true); await wait(.45); if (cover !== mine) return; cover = null; document.body.classList.remove("covered"); const down = curtain.down(); await wait(.3); if (!cover && !picking) head(); await down;
}
const font = (k) => document.fonts.load(FACES[k].weight + ' 40px "' + FACES[k].css + '"');
function put(hidden = false, now = look.now) {
  const was = shown, changed = (...keys) => keys.some((k) => now[k] !== was[k]), p = plan(now, { repeats: now.pattern ? repeats(now.pattern) : true }); shown = now;
  if (changed("ink")) { const a = from && !calm() ? { x: from.x, y: from.y } : null; stage.setInk(now.ink); letters?.setInk(now.ink, a ?? (hidden && !calm() ? { x: 0, y: 0 } : null)); curtain.setInk?.(now.ink);
    const ring = a && letters?.waves.at(-1); for (const f of crew) f.wet = ring ? Math.hypot(f.x - ring.x, f.y - f.torso * f.s * .4 - ring.y) / ring.far * SPREAD : 0; } from = null;   // the colour reaches each of them with the same ring as the wall
  inkTo.set(inkOn(now.cloth, now.ink)); clothTo.set(CLOTHS[now.cloth]); if (hidden || calm()) { CLOTH.value.copy(clothTo); for (const u of [INK, ...crew.map((f) => f.ink)]) u.value.copy(inkTo); for (const f of crew) if (f.garment) f.garment.stale = true; }   // no fading, so nothing else says that their print changed
  if (words.bare !== p.bare) { words.bare = p.bare; words.dirty = true; }
  crew.forEach((f, i) => { const name = worn(now, f.who.id); if (f.garment?.name !== name) dress(f, name, hidden ? null : origin, i); });
  const print = changed("pattern", "place", "face") || (changed("text") && (Boolean(now.text.trim()) !== Boolean(was.text.trim()) || now.pattern)); if (print) for (const f of crew) f.garment.print(now, words, f.who, { dry: hidden || calm() || !changed("pattern", "place") });
  if (print && closet.items.length) for (const g of closet.items) g.print(now, words); origin = null;
  if (changed("text", "face")) { quiet = hidden || back; Promise.all([loadFaces({ [now.face]: FACES[now.face] }), font(now.face)]).then(() => { words.change({ text: look.now.text, face: look.now.face }); quiet = false; }); }
  if (changed("wear")) for (const b of document.querySelectorAll(".tag")) b.lastChild.textContent = PIECES[worn(now, b.dataset.id)];
  if (now.pattern === "number" && now.place === "back" && changed("pattern", "place") && !back) turn(true, .9); order?.update({ people: here(), look: now, group }); hangOrder(); save();
}
const worn = (l, id) => (kinds[l.wear[id]] ? l.wear[id] : "tshirt");
/** The new piece comes flying, the old one lets go. hang: it stays on its pegs. */
function dress(f, name, at, i = 0, hang = false) {
  if (f.garment?.on) f = takeOff(f); const old = f.garment; if (old && !calm() && at) { old.release(scene); falling.push(old); } else old?.dispose();
  f.garment = new Pegged(name, { ink: f.ink, cloth: CLOTH, phase: i * 1.7 }, f, calm() ? null : at); f.garment.print(shown, words, f.who); if (back) f.garment.to = f.garment.yaw = Math.PI; else if (!hang) putOn(f, at && !calm() ? .6 : 0);
}
/** The pictures of somebody whom Clothsy has dressed in a piece (scripts/people.sh, or their own photo), or nothing. */
const personOf = (f) => people.find((p) => p.id === f.who.id), tries = new Map(); function tried(p, name) {
  const w = p?.worn?.[name], key = p?.id + name, at = "/people/" + p?.id + "/" + name + "/"; if (!w) return null; if (!tries.has(key)) tries.set(key, Promise.all([...["clean.jpg", "parts.png", "cut.png"].map((f) => bitmap(w[f] ? URL.createObjectURL(w[f]) : at + f)), w.maps ?? fetch(at + "maps.json").then((r) => r.json()), bitmap(w["measured.jpg"] ? URL.createObjectURL(w["measured.jpg"]) : at + "measured.jpg").catch(() => null)]).then(([photo, parts, cut, maps, measured]) => ({ name, photo, parts, cut, maps, measured, landmarks: w.landmarks }), () => null)); return tries.get(key);
}
/** Where Clothsy has dressed them in this piece they wear it as soon as it has reached them, and the design is printed on the cloth in that picture. It shows the front only. */
async function putOn(f, after = 0) {
  const { garment: g } = f, w = await tried(personOf(f), g?.name); if (!w) return; if (after) await wait(after); if (f.garment !== g || back || !crew.includes(f)) return;
  const on = swap(f, g.name, w); if (after) on.thump(0, .8); if (!telling && !cover && !picking) head();
}
function swap(f, name, w) {
  // Clothsy gives the photo back in its own frame: then they stand on the very same spot.
  const p = personOf(f), { before } = p.images, same = before.width === w.photo.width && before.height === w.photo.height, on = new Figure(new Worn(stage.gl, { ...w, ink: f.ink, cloth: CLOTH, sharp: W < 760 ? 1 : 1.5 }), same ? { landmarks: p.landmarksBefore ?? p.landmarks } : w); Object.assign(on, { who: f.who, slot: f.slot, plain: f, ink: f.ink, wet: f.wet }); on.garment = new OnThem(name, on.print, on); on.garment.print(shown, words, on.who); on.place(f.at, true);
  crew[crew.indexOf(f)] = on; scene.add(on.group); f.garment?.dispose(); f.garment = null; scene.remove(f.group); document.body.classList.add("worn"); return on;
}
/** What everybody should see once: their own clothes, Clothsy's try-on in our marked piece, the marks lift off and leave a map of the cloth, the words land on it, the design soaks in. on: who wears Clothsy's picture; first: nobody has a design yet. */
let telling = null; const BLANK = { ...NOTHING, wear: {} };
async function tell(on, first = false) {
  untell(); if (!on.length) return; const mine = telling = { on }, over = () => telling !== mine, rest = (s) => wait(s * tio.pace), tries = await Promise.all(on.map((f) => tried(personOf(f), f.garment.name))); if (over()) return;
  const hem = (down) => Promise.all(on.map((f, i) => run(.85 + i * .13, (k) => { if (over()) return; const q = Math.min(1, Math.max(0, (k * (.85 + i * .13) - i * .13) / .85)), e = q * q * (3 - 2 * q), long = f.torso * f.s, y = f.y + long * (down ? 1.15 - 3.1 * e : -1.95 + 3.1 * e); f.pull.value.set(y, 1); f.under.pull.value.set(y, -1); })));
  const print = (l, dry) => { for (const f of on) f.garment.print(l, words, f.who, { dry }); };
  for (const f of on) { f.under = f.plain; f.under.place(f.at, true); f.pull.value.set(f.y - 1.95 * f.torso * f.s, 1); f.under.pull.value.set(f.pull.value.x, -1); scene.add(f.under.group); }
  if (!first) { await hem(false); if (over()) return; } else for (const f of on) { f.pull.value.x = f.y + 9; f.under.pull.value.x = f.y + 9; }
  print(BLANK, true); on.forEach((f, i) => { f.print.u.dyed.value = 0; if (tries[i].measured) f.marks = new Marks(f, tries[i]); }); await rest(first ? 1 : .5); if (over()) return;
  head("Clothsy dresses them once."); on.forEach((f) => { const s = personOf(f).worn[f.garment.name].seconds; if (s) $('.tag[data-id="' + f.who.id + '"]').lastChild.textContent = Math.round(s) + " seconds"; }); await hem(true); await rest(1.5); if (over()) return;
  head("The marks come off."); for (const f of on) if (f.marks) if (calm()) f.marks.group.visible = false; else f.marks.going = true; await rest(1.15); if (over()) return;
  if (first && on.length < crew.length) { untell(); return show(look.now, shown); }   // the others get theirs behind the big cloth
  head(); const bare = { ...look.now, pattern: null, place: "all" }, dye = (k) => { if (!over()) for (const f of on) { f.print.u.dyed.value = k; f.garment.stale = true; } };
  run(.5, dye); if (first) put(false, bare); else print(bare, false); await rest(look.now.pattern ? 1.5 : .9); if (over()) return; if (first) put(); else print(look.now, false); await rest(.9); if (!over()) untell();
}
function untell() { if (!telling) return; const { on } = telling; telling = null; for (const f of on) bare(f); for (const b of document.querySelectorAll(".tag")) b.lastChild.textContent = PIECES[worn(look.now, b.dataset.id)]; if (!cover && !picking) head(); }
const bare = (f) => { if (!f.under) return; if (f.under.group.parent) scene.remove(f.under.group); f.under.pull.value.set(0, 0); f.pull.value.set(0, 0); f.under = null; f.marks?.dispose(); f.marks = null; f.print.u.dyed.value = 1; f.garment.print(shown, words, f.who); };
$("#again").addEventListener("click", () => { if (scroll > H * .4) scrollTo(0, 0); closeCloset(); tell(crew.filter((f) => f.garment?.on)); });
function takeOff(on) { bare(on); const f = on.plain; crew[crew.indexOf(on)] = f; f.slot = on.slot; scene.add(f.group); f.place(on.at, true); on.garment.dispose(); document.body.classList.toggle("worn", crew.some((c) => c.garment?.on)); return f; }
const leave = (f) => { bare(f); scene.remove(f.group); f.garment?.dispose(); (f.plain ?? f).print.dispose(); };
/** Everybody, those in the row first. The link holds the pieces in this order, also for whoever has no place in the row: they are in the order list too. */
const inOrder = () => { const line = lineUp(people, seats); return [...line, ...people.filter((p) => !line.includes(p))]; };
let saving = 0; const save = () => { clearTimeout(saving); saving = setTimeout(() => history.replaceState(null, "", hashOf(look.now, inOrder().map((p) => p.id), group)), 500); };

// ---- People ---------------------------------------------------------------------------------------------------
async function adopt(p) { const get = (v) => bitmap(v instanceof Blob ? URL.createObjectURL(v) : v); if (p.before) { const [before, cutBefore] = await Promise.all([get(p.before), get(p.cutBefore)]); p.images = { before, cutBefore }; } return p; }
function castAll() {
  untell();
  people.forEach((p, i) => (p.number ??= [7, 10, 18, 23, 45, 77, 99][i % 7])); const line = lineUp(people, seats); for (const f of crew.splice(0)) leave(f);
  for (const [i, p] of line.entries()) if (p.images) seat(p, i); names();
}
function names() {
  const line = lineUp(people, seats), idle = bench().slice(0, 2); others.hidden = !idle.length; others.querySelector("span").textContent = idle.length; others.ariaLabel = "Let " + idle.map((p) => p.name).join(" and ") + " in";
  const ai = people.some((p) => p.sample), [first, rest] = $("#credit").childNodes; first.data = ai ? "Sample pictures made with AI" : ""; rest.firstChild.data = ai ? ", " : "";
  $("#who").replaceChildren(...line.map((p) => { const b = make("button", { type: "button", className: "tag" }, make("b", { textContent: p.name }), make("span", { textContent: PIECES[look.now.wear[p.id] ?? "tshirt"] })); b.dataset.id = p.id; b.ariaHasPopup = "true"; b.addEventListener("click", () => openCloset(p.id)); return b; }));
}
function seat(p, slot) { const f = new Figure(new PersonPrint(stage.gl, { photo: p.images.before, cut: p.images.cutBefore }), { landmarks: p.landmarksBefore ?? p.landmarks }); f.who = { id: p.id, name: p.name, number: p.number }; f.ink = { value: INK.value.clone() }; f.wet = 0; f.slot = slot; crew.push(f); crew.sort((a, b) => a.slot - b.slot); scene.add(f.group); if (ready) dress(f, worn(look.now, p.id), null, slot); return f; }
/** Somebody's picture has come: they get up out of the heap at their place. */
function arrive(p) { const slot = lineUp(people, seats).indexOf(p); if (slot < 0) return; const f = seat(p, slot); layout(); if (!calm()) { f.lift = -f.torso * f.s * 2.2; f.pose(0); } $("#who").children[f.slot].classList.add("on"); }
/** Everybody who is here now; more sample people wait on the bench, two at a time change places with two who stand. */
const others = $("#others"), sinking = [], bench = () => people.filter((p) => p.sample).slice(seats), here = () => { const idle = new Set(bench()); return people.filter((p) => !idle.has(p)); }; let round = 0;
others.addEventListener("click", async () => {
  const idle = bench().slice(0, 2), line = people.filter((p) => p.sample); others.disabled = true; untell(); await Promise.all(idle.map((p) => p.images || adopt(p).then(() => { p.coming = false; }))); if (picking) closeCloset();
  idle.forEach((p, k) => { const gone = line[(round % 2 + 2 * k) % seats], a = people.indexOf(gone), b = people.indexOf(p); [people[a], people[b]] = [p, gone]; const i = crew.findIndex((f) => f.who.id === gone.id); if (i >= 0) { const [f] = crew.splice(i, 1); f.to.lift = -f.torso * f.s * 3; sinking.push(f); } }); round++;
  names(); layout(false); for (const f of crew) $("#who").children[f.slot].classList.add("on"); order?.update({ people: here(), look: look.now, group }); hangOrder(); await wait(calm() ? 0 : .22); idle.forEach(arrive); others.disabled = false;
});
function recast() { castAll(); layout(); for (const b of document.querySelectorAll(".tag")) b.classList.add("on"); hangOrder(); }
$("#add").addEventListener("click", () => addPhoto());
async function addPhoto(again) { const { openAddPhoto } = await import("./addphoto.js"), p = await openAddPhoto(again); if (!p) return; if (p.before) await adopt(p); const i = people.findIndex((x) => x.id === p.id); if (i < 0) people.push(p); else people[i] = p; if (again || p.late) onPegs(p); look.now = Object.freeze({ ...look.now, wear: Object.freeze({ ...look.now.wear, [p.id]: p.wear ?? "tshirt" }) }); await savePerson(p).catch(() => {}); order?.update({ people: here(), look: look.now, group }); recast(); if (p.worn) { await tried(p, p.wear); await wait(.3); tell(crew.filter((f) => f.who.id === p.id && f.garment?.on)); } }
/** Clothsy did not get to them: they wear pegged clothes, and one line says so until they ask again or are happy. */
function onPegs(p) { const line = $("#late"), l = p?.late; line.hidden = !l; line.dataset.id = p?.id ?? ""; line.replaceChildren(...(l ? [make("span", { textContent: l.why + ", so it is pegs for now." }), make("button", { type: "button", textContent: "Ask again", onclick: () => addPhoto(l) }), make("button", { type: "button", textContent: "Pegs are fine", onclick: () => { onPegs(); layout(false); } })] : [])); }

// ---- The rope with every piece: what does one of them wear? ----------------------------------------------------
const closet = new Rope(scene), ropes = new Rope(scene), rope = new Line(scene); let picking = null, forAll = false;
function openCloset(id) {
  const p = people.find((x) => x.id === id); if (!p || !ready) return; untell(); picking = id; if (back) turn(false); if (closet.items.length !== Object.keys(kinds).length) { closet.clear(); for (const [i, name] of Object.keys(PIECES).filter((n) => kinds[n]).entries()) { const g = new Garment(name, { ...SHARED, phase: i * 2.1 }); g.print(look.now, words); closet.items.push(g); closet.group.add(g.group); } }
  const asks = "What does " + (p.name.length > 13 ? p.name.slice(0, 12) + "…" : p.name) + " wear?"; head(asks, asks); $("#closet").ariaLabel = asks; $("#pieces").replaceChildren(...closet.items.map((g) => { const b = make("button", { type: "button", className: "piece" }, make("span", { textContent: PIECES[g.name] })); b.dataset.piece = g.name; b.addEventListener("click", () => wear(g)); return b; })); pressed();
  document.body.classList.add("picking"); $("#closet").hidden = $("#closet").inert = false; layout(false); closet.show(true); if (calm()) closet.in = 1; $("#pieces [aria-pressed=true]")?.focus({ preventScroll: true });
}
const pressed = () => { for (const b of $("#pieces").children) b.ariaPressed = String(b.dataset.piece === worn(look.now, picking)); };
function closeCloset() { if (!picking) return; const id = picking; picking = null; if (!cover) head(); closet.show(false); $("#closet").inert = true; if (calm()) $("#closet").hidden = true; document.body.classList.remove("picking"); layout(false); document.querySelector('.tag[data-id="' + id + '"]')?.focus({ preventScroll: true }); }
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 12), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); shadow.visible = false; shadow.renderOrder = 3; scene.add(shadow);
{ const P = shadow.geometry.attributes.position, c = new Float32Array(P.count * 4); for (let i = 0; i < P.count; i++) { const y = .5 - P.getY(i); c[i * 4 + 3] = .86 * THREE.MathUtils.smoothstep(y, .12, .5); } shadow.geometry.setAttribute("color", new THREE.BufferAttribute(c, 4)); }
function wear(g) { const p = g.group.getWorldPosition(new THREE.Vector3()); origin = { x: p.x, y: p.y, z: p.z, inch: g.size }; g.up = .5; look.change({ wear: Object.fromEntries((forAll ? here().map((p) => p.id) : [picking]).map((id) => [id, g.name])) }); pressed(); if (!forAll) { const id = picking; wait(.55).then(() => { if (picking === id) closeCloset(); }); } }
$("#done").addEventListener("click", closeCloset); $("#same").addEventListener("click", (e) => { forAll = !forAll; e.currentTarget.ariaPressed = String(forAll); });

// ---- Layout ---------------------------------------------------------------------------------------------------
const high = (el) => el.getBoundingClientRect().top + window.scrollY;
function layout(now = true) {
  W = root.clientWidth; H = innerHeight; const phone = W < 760; stage.view(W, H, sections().map((s) => ({ top: s.offsetTop, height: s.offsetHeight })), Math.min(film ? 2 : sharpest, devicePixelRatio)); letters?.view({ w: W / 100, h: H / 100, phone, floors: stage.floors });
  const low = $("#top").offsetHeight - 140, tools = $("#tools"), top = high(tools) + tools.offsetHeight, shelf = high($("#shelf")) + (phone ? 14 : 0), label = phone ? 46 : 48, foot = shelf - label - (phone ? 27 : 22), slots = stands(Math.max(1, $("#who").children.length), W, top + 8, foot - 4);
  crew.forEach((f) => { const s = slots[f.slot], z = -.35 - s.back, mine = picking === f.who.id, k = picking ? (mine ? 1.05 : .95) : 1, a = stage.at(s.x, s.y, 0, z); f.place({ x: a.x, y: a.y, torso: s.torso * a.k * k, z, floor: stage.floors[0] }, now); const b = $("#who").children[f.slot], w = phone ? Math.min(96, W / slots.length - 11) : Math.min(180, s.torso * 1.3 + 30); for (const [key, v] of Object.entries({ x: s.x, y: s.back > .6 ? s.y + s.torso * .9 : foot + 4, w, tall: s.back > .6 ? 0 : foot - s.y + s.torso * .8 })) b.style.setProperty("--" + key, v + "px"); b.classList.toggle("tight", phone || w < 174); });
  const t = slots[0]?.torso ?? 100; others.style.setProperty("--y", top + (phone ? 6 : 14) + "px"); curtain.view({ rope: Math.min(...slots.map((s) => s.y)) - t * .19, foot: low - (phone ? 90 : 60), phone, torso: t, faces: slots.map((s) => s.x) });
  // Nine pieces on one rope, on a phone on two.
  const z = 2.9, n = closet.items.length || 9, per = phone ? Math.ceil(n / 2) : n, wide = (W - (phone ? 8 : 48)) / per, px = Math.min(wide / 30, phone ? 3.1 : 5.4), rowsAt = phone ? [low - 372, low - 196] : [low - Math.min(300, 42 * px + 96)];   const span = (y, sag, stop = 0, z0 = z) => { const l = stage.at(-W * .08, y, stop, z0), r = stage.at(W * 1.08, y, stop, z0); return { left: l.x, right: r.x, y: l.y, sag: sag / 100 }; }; closet.span(rowsAt.map((y) => span(y, 9)), z, phone ? .018 : .028); closet.wide = W / 100; closet.z = z; closet.k = stage.at(0, 0, 0, z).k;
  closet.items.forEach((g, i) => { const row = phone ? Math.floor(i / per) : 0, k = i - row * per, of = row ? n - per : per, x = W / 2 + (k - (of - 1) / 2) * wide, a = stage.at(x, rowsAt[row], 0, z); closet.hang(g, a.x, row, px * a.k, i); const b = $("#pieces").children[i]; if (b) for (const [key, v] of Object.entries({ x, y: rowsAt[row] - 14, w: wide - 2, h: phone ? 168 : 42 * px + 66 })) b.style.setProperty("--" + key, v + "px"); });
  // Behind the rope it gets dark towards the floor, so that its pieces stand out from the ones that are worn.
  { const a = stage.at(W / 2, rowsAt[0] - 190, 0, z - .4), b = stage.at(W / 2, low + 60, 0, z - .4); shadow.position.set(a.x, (a.y + b.y) / 2, z - .4); shadow.scale.set(W / 100 * 1.2, a.y - b.y, 1); }
  hangOrder(); placeWhere(); fitWords();
}
/** The last stop: what everybody wears, on one rope above their names. */
function hangOrder() {
  if (!ready || !stage.stops || !order) return; const spots = order.spots(); if (!spots || !ready || !stage.stops) return; const z = -.3, at = (x, y) => stage.at(x, y, ORDER(), z), keep = new Map(ropes.items.map((g) => [g.whose, g])), rows = [...new Set(spots.map((s) => Math.round(s.y)))]; if (!spots.length) return ropes.clear();
  // The cards leave room above themselves for the longest piece: 43 inches and the pegs.
  const phone = W < 760, room = parseFloat(getComputedStyle($("#order li")).paddingTop), px = Math.min(room / 47, (Math.min(W, 1500) / Math.max(1, spots.filter((s) => Math.round(s.y) === rows[0]).length)) / 32), l = at(-W * .08, 0).x, r = at(W * 1.08, 0).x; ropes.span(rows.map((y) => ({ left: l, right: r, y: at(0, y - room + 2.6 * px).y, sag: .13 })), z, phone ? .02 : .034); ropes.in = ropes.to = 1; ropes.group.visible = true; ropes.wide = W / 100; ropes.z = z;
  ropes.items = spots.map((s, i) => { const name = worn(shown, s.id), p = people.find((x) => x.id === s.id), was = keep.get(s.id); let g = was; if (was?.name !== name) { was?.dispose(); g = new Garment(name, { ...SHARED, phase: i * 1.3 }); g.whose = s.id; } keep.delete(s.id); g.print(shown, words, p); const a = at(s.x, s.y); ropes.hang(g, a.x, rows.indexOf(Math.round(s.y)), px * a.k * (1 + .035 * (Math.max(0, SIZES.indexOf(p?.size ?? "M")) - 2)), i); return g; }); for (const g of keep.values()) g.dispose();
}

// ---- What the visitor can press --------------------------------------------------------------------------------
const SHIRT = "M11 3 4 6.5 1.5 13l4.5 2 1.5-2.5V27h17V12.5L26 15l4.5-2L28 6.5 21 3c-1 2-2.8 3-5 3s-4-1-5-3Z", DYED = { all: SHIRT, chest: "M12 10h8v8h-8z", back: "M10 9h12v11H10z", sleeve: "M4 6.5 1.5 13l4.5 2 2.6-5.6z", hem: "M7.5 22h17v5h-17z" };
const radio = (into, name, value, label, on, inner, pick) => { const i = make("input", { type: "radio", name, value, checked: on, ariaLabel: label }), l = make("label", { className: "pick", title: label }, i, inner); i.addEventListener("change", () => pick(value, l)); into.append(l); return i; }, svg = (d) => { const t = document.createElement("template"); t.innerHTML = '<svg viewBox="0 0 32 30" aria-hidden="true">' + d.map(([p, c]) => '<path class="' + c + '" d="' + p + '"/>').join("") + "</svg>"; return t.content.firstChild; };
const middle = (el) => { const b = el.getBoundingClientRect(), a = stage.at(b.left + b.width / 2, b.top + b.height / 2, 0, 0); return { x: a.x, y: a.y - scroll / 100 }; };
const PINKED = (() => { const n = 11, p = []; for (const [f] of [[(k) => [k, 0]], [(k) => [1, k]], [(k) => [1 - k, 1]], [(k) => [0, 1 - k]]]) for (let i = 0; i < n; i++) { p.push(f(i / n)); const [x, y] = f((i + .5) / n); p.push([x + (.5 - x) * (x === 0 || x === 1 ? .1 : 0), y + (.5 - y) * (y === 0 || y === 1 ? .1 : 0)]); } return "polygon(" + p.map(([a, b]) => (a * 100).toFixed(1) + "% " + (b * 100).toFixed(1) + "%").join(",") + ")"; })(), inches = () => ({ cloth: CLOTHS[look.now.cloth], ink: inkOn(look.now.cloth, look.now.ink) });
const FEW = ["booti", "ajrakh", "bandhani", "blooms", "spiral", "checker", "leopard", "ikat"];   // what lies on the counter at first
function build() {
  for (const [name, hex] of Object.entries(INKS)) radio($("#inks"), "ink", hex, name + " ink", false, Object.assign(make("span"), { style: "--c:" + hex }), (v, l) => { from = middle(l); look.change({ ink: v }); });
  for (const [name, hex] of Object.entries(CLOTHS)) { const s = svg([[SHIRT, ""]]); s.style.setProperty("--c", hex); radio($("#cloths"), "cloth", name, name + " cloth", false, s, (v) => look.change({ cloth: v })); }
  for (const [k, f] of Object.entries(FACES)) radio($("#faces"), "face", k, f.name + " letters", false, Object.assign(make("span", { textContent: "Aa" }), { style: "font-family:'" + f.css + "';font-weight:" + f.weight }), (v) => look.change({ face: v }));
  $("#shelf").style.setProperty("--pinked", PINKED); $("#shelf").append(...[...FEW, ...IDS.filter((id) => !FEW.includes(id))].map((id, i) => { const c = make("canvas", { width: 116, height: 116 }), b = make("button", { type: "button", className: "swatch", ariaLabel: designOf(id).name }, c); b.dataset.id = id; b.dataset.name = designOf(id).name; b.style.setProperty("--r", ((i * 37 % 11) - 5) * .5 + "deg"); b.addEventListener("click", () => design(id)); for (const e of ["pointerenter", "focus"]) b.addEventListener(e, () => { if (look.now.pattern === id) ask(true); }); return b; }), yours, draw, more); for (const b of [yours, draw]) { b.style.setProperty("--r", b === yours ? "-1.5deg" : "2deg"); b.addEventListener("pointerenter", () => { if (b.ariaPressed === "true") ask(true); }); }
  $("#where").append(...Object.entries(PLACES).map(([k, name]) => { const b = make("button", { type: "button" }, svg([[DYED[k], "dyed"], [SHIRT, ""]]), name); b.dataset.place = k; b.addEventListener("click", () => { look.change({ place: k }); if (back !== (k === "back")) turn(k === "back"); }); return b; }));
}
function design(id) { asking = true; const now = look.now.pattern === id ? null : id; trying = true; look.change({ pattern: now, place: now ? homeOf(id, repeats(id)) : "all" }); trying = false; if (back && id !== "number") turn(false); }
// Your own: a picture (chosen or dropped on the page) or a drawing.
const mine = { picture: null, drawing: null }, yours = make("button", { type: "button", className: "swatch", ariaLabel: "Your own picture" }, make("i", { textContent: "Yours" })), draw = make("button", { type: "button", className: "swatch", ariaLabel: "Draw your own" }, make("i", { textContent: "Draw" })), file = make("input", { type: "file", accept: "image/*", hidden: true });
yours.dataset.name = "Your picture"; draw.dataset.name = "Draw it"; document.body.append(file); let ownKind = null;
function useOwn(d) { mine[d.kind] = d; ownKind = d.kind; setOwn(d); asking = d.kind === "picture"; if (back) turn(false); if (look.now.pattern === "own") { for (const g of [...crew.map((f) => f.garment), ...closet.items, ...ropes.items]) if (g) g.print(look.now, words, crew.find((f) => f.garment === g)?.who, { dry: calm() }); controls(); } else look.change({ pattern: "own", place: homeOf("own", true) }); }
const takePicture = async (f) => { try { useOwn(await fromPicture(f)); } catch { $("#said").textContent = "This file does not open as a picture."; tip(yours, "That is not a picture"); } }; file.addEventListener("change", () => { if (file.files[0]) takePicture(file.files[0]); file.value = ""; });
yours.addEventListener("click", () => (mine.picture && !(look.now.pattern === "own" && ownKind === "picture") ? useOwn(mine.picture) : file.click())); addEventListener("dragover", (e) => e.preventDefault()); addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith("image/")); if (f && !document.querySelector("dialog[open]")) takePicture(f); });
draw.addEventListener("click", async () => { closeCloset(); document.body.classList.add("drawing"); let was = 0; await openPad({ into: $("#top"), colours: inches, on: (d, first) => { if (first || look.now.pattern !== "own" || ownKind !== "drawing") useOwn(d); else { redrawOwn(); clearTimeout(was); was = setTimeout(redye, 200); } } }); document.body.classList.remove("drawing"); redye(); draw.focus({ preventScroll: true }); });
const tip = (b, text) => { const was = b.dataset.name; b.dataset.name = text; b.classList.add("tell"); setTimeout(() => { b.dataset.name = was; b.classList.remove("tell"); }, 2600); };
function redye() { const { ink, cloth } = inches(); for (const [b, kind] of [[yours, "picture"], [draw, "drawing"]]) if (ownKind === kind) { if (b.firstChild.tagName !== "CANVAS") b.replaceChildren(make("canvas", { width: 116, height: 116 })); swatch(b.firstChild, "own", ink, cloth); } }
const more = make("button", { type: "button", className: "swatch", ariaLabel: "More designs, your own picture, or draw one" }, make("i", { textContent: "More" })); more.style.setProperty("--r", "1.5deg");
let dyedAs = "";
function controls() {
  const n = look.now; root.style.setProperty("--ink", n.ink); for (const [name, v] of [["ink", n.ink], ["cloth", n.cloth], ["face", n.face]]) for (const i of document.querySelectorAll('input[name="' + name + '"]')) i.checked = i.value === v;
  for (const b of $("#shelf").children) if (b !== more) b.ariaPressed = String(b.dataset.id ? b.dataset.id === n.pattern : n.pattern === "own" && ownKind === (b === yours ? "picture" : "drawing")); for (const b of $("#where").children) { b.ariaPressed = String(b.dataset.place === n.place); b.hidden = b.dataset.place === "all" && Boolean(n.pattern) && !repeats(n.pattern); } if (tidy(input.value) !== n.text) input.value = n.text; $("#undo").disabled = !look.past.length;
  const as = n.ink + n.cloth; if (as !== dyedAs) { dyedAs = as; const { ink, cloth } = inches(); for (const b of $("#shelf").children) if (b.dataset.id) swatch(b.firstChild, b.dataset.id, ink, cloth); } redye(); placeWhere(); fitWords();
}
more.addEventListener("click", () => { $("#shelf").classList.remove("few"); more.remove(); $("#shelf").children[FEW.length].focus({ preventScroll: true }); placeWhere(); });
/** Long words get smaller in their field before they are cut off. */
const pen = make("canvas").getContext("2d");
function fitWords() { input.style.fontSize = ""; const k = input.clientWidth * .95 / input.scrollWidth; if (input.scrollWidth > input.clientWidth) input.style.fontSize = Math.max(.62, k) * parseFloat(getComputedStyle(input).fontSize) + "px"; pen.font = getComputedStyle(input).font; input.parentNode.style.setProperty("--end", Math.min(input.clientWidth, pen.measureText(input.value || input.placeholder).width * .99 + 3) + "px"); }
/** The five places, above the design that is on: they come when it is pressed and go when the visitor turns to something else. */
let asking = false; const ask = (on) => { if (asking !== on) { asking = on; placeWhere(); } }, below = (e) => Boolean(e.target.closest?.("#shelf, #where"));
addEventListener("pointerdown", (e) => { if (!below(e)) ask(false); }); addEventListener("focusin", (e) => { if (!below(e)) ask(false); }); addEventListener("pointermove", (e) => { if (asking && e.pointerType === "mouse" && e.clientY < $("#where").getBoundingClientRect().top - 70) ask(false); }, { passive: true });
function placeWhere() { const b = $('#shelf [aria-pressed="true"]'), w = $("#where"); w.hidden = !b || !asking; if (w.hidden) { for (const t of document.querySelectorAll(".tag.under")) t.classList.remove("under"); return; } const r = b.getBoundingClientRect(), half = w.offsetWidth / 2, x = r.left + r.width / 2, at = Math.min(W - half - 10, Math.max(half + 10, x)); w.style.setProperty("--x", at + "px"); w.style.setProperty("--y", high($("#shelf")) - (W < 760 ? 46 : 24) + "px"); w.style.setProperty("--nub", x - at + "px"); for (const t of document.querySelectorAll(".tag")) { const b = t.getBoundingClientRect(); t.classList.toggle("under", at - half < b.right && at + half > b.left); } }
function turn(round, delay = 0) {
  untell();
  // Clothsy's picture has no back, so for that the piece comes down onto its pegs once more.
  if (round) [...crew].forEach((f, i) => { if (f.garment?.on) dress(f, f.garment.name, { x: f.x, y: H / 200 + 2, z: 2, inch: f.torso * f.s / 20.5 }, i, true); }); else for (const f of crew) if (f.garment) putOn(f, delay + .9);
  back = round; $("#turn").ariaPressed = String(round); crew.forEach((f, i) => wait(calm() ? 0 : delay + i * .07).then(() => { f.garment?.turn(back); if (calm() && f.garment) f.garment.yaw = f.garment.to; })); }
$("#turn").addEventListener("click", () => turn(!back)); $("#undo").addEventListener("click", undo); function undo() { look.undo(); }
let last = -1; $("#surprise").addEventListener("click", () => {
  closeCloset(); const on = crew.some((f) => f.garment?.on); let i; do i = Math.floor(Math.random() * LOOKS.length); while (i === last || on && LOOKS[i].place === "back"); last = i; const { wear: line, ...l } = LOOKS[i], have = line.filter((n) => kinds[n]); if (back) turn(false);
  look.change({ ...l, face: Object.keys(FACES)[i % 3], ...(typed ? {} : { text: LINES[(LINES.indexOf(look.now.text) + 1) % LINES.length] }), wear: Object.fromEntries(crew.map((f, k) => [f.who.id, f.garment?.on ? f.garment.name : have[k % have.length]])) }); $("#said").textContent = designOf(l.pattern).name + ", on everybody.";
});
// Words that nobody typed by hand are picked as a whole, so that typing replaces them. The click itself would undo that, so it comes after; a key that is faster than that replaces them too.
let typed = false, fresh = false; input.addEventListener("input", (e) => { if (fresh && e.data) input.value = e.data; fresh = false; typed = true; if (back) turn(false); look.change({ text: tidy(input.value) }, "text"); }); input.addEventListener("focus", () => { fresh = !typed; setTimeout(() => { if (fresh) input.select(); fresh = false; }); });
addEventListener("keydown", (e) => {
  if (e.key === "Escape") return closeCloset(); if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey && document.activeElement !== input) { e.preventDefault(); return undo(); }
  // Nobody has to find the field first: any letter starts it.
  if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement === document.body && !picking && scroll < H * .6) { input.focus({ preventScroll: true }); if (!typed) input.select(); }
});
$("#words").addEventListener("submit", (e) => { e.preventDefault(); input.blur(); });
for (const a of document.querySelectorAll('header a[href^="#"], a.skip')) a.addEventListener("click", (e) => { e.preventDefault(); const to = $(a.getAttribute("href")); to.scrollIntoView(); to.tabIndex = -1; to.focus({ preventScroll: true }); });
addEventListener("pointermove", (e) => { stage.look.x = (e.clientX / W - .5) * .5; stage.look.y = (.5 - e.clientY / H) * .22; const a = stage.at(e.clientX, e.clientY, 0, 0); letters?.poke(a.x, a.y - scroll / 100, e.movementX / 100, -e.movementY / 100); if (cover && Math.abs(e.movementX) > 2) curtain.poke(e.clientX, Math.min(1, Math.abs(e.movementX) / 60)); for (const f of crew) if (f.garment && Math.abs(f.x - a.x) < f.torso * f.s * .7 && Math.abs(e.movementX) > 6) f.garment.knock(Math.sign(e.movementX), Math.min(.5, Math.abs(e.movementX) / 90)); }, { passive: true });

/** Everybody as they stand, for the group chat. */
async function picture() { const y = scroll, ratio = stage.gl.getPixelRatio(); stage.gl.setPixelRatio(2); stage.step(0, 0); for (const f of crew) f.group.visible = true; stage.render(); const s = stage.gl.domElement, k = s.width / W, tools = $("#tools"), top = (high(tools) + tools.offsetHeight) * k, c = make("canvas", { width: s.width, height: s.height - top }), x = c.getContext("2d"); x.fillStyle = look.now.ink; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, -top); stage.gl.setPixelRatio(ratio); stage.step(0, y); stage.render(); return { canvas: c, tryOn: crew.some((f) => f.garment?.on) }; }

// ---- The clock ------------------------------------------------------------------------------------------------
const far = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) > .002;
function tick(dt) {
  clock += dt; for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= clock) later.splice(i, 1)[0][1](); for (const r of runs.slice()) { r.fn(Math.min(1, (r.t += dt) / (r.s || dt))); if (r.t >= r.s) { runs.splice(runs.indexOf(r), 1); r.done(); } } scroll = window.scrollY; stage.step(dt, scroll); const t = calm() ? 0 : clock, k = 1 - Math.exp(-dt * 7); INK.value.lerp(inkTo, k); CLOTH.value.lerp(clothTo, k);
  const top = scroll < stage.stops[0].top + stage.stops[0].height; for (const f of crew) { if ((f.wet -= dt) <= 0) f.ink.value.lerp(inkTo, 1 - Math.exp(-dt * 16)); f.group.visible = top; if (top) { f.step(dt, t); f.garment?.step(dt, t); if (f.under) { if (f.under.at !== f.at) f.under.place(f.at, true); f.under.group.visible = true; f.under.step(dt, t); } if (f.marks && !f.marks.step(dt)) f.marks.group.visible = false; } }
  for (let i = sinking.length - 1; i >= 0; i--) { const f = sinking[i]; f.step(dt, t); f.garment?.step(dt, t); if (calm() || f.lift < -f.torso * f.s * 2.6) { sinking.splice(i, 1); leave(f); } }
  for (let i = falling.length - 1; i >= 0; i--) if (!falling[i].fall(dt, stage.floors[0] - 2)) falling.splice(i, 1)[0].dispose();
  for (const g of closet.items) if (g.up) g.up = g.up < .004 ? 0 : g.up * Math.exp(-dt * 9); closet.step(dt, t, { width: closet.wide, z: closet.z }); shadow.visible = closet.group.visible; if (!$("#closet").hidden) { if (!closet.group.visible) $("#closet").hidden = true; $("#pieces").style.translate = (1 - closet.in) * closet.wide * 1.15 / closet.k + "px"; } shadow.material.opacity = Math.min(1, Math.max(0, closet.in)); if (ropes.items.length) { ropes.group.visible = scroll > stage.stops[ORDER()].top - H; ropes.step(dt, t, { width: ropes.wide, z: ropes.z }); }
  if (top) { const on = crew.filter((f) => f.garment), line = on.map((f) => f.garment.ends()).sort((a, b) => a[0].x - b[0].x), far = W / 200 * 1.12; rope.group.visible = on.some((f) => !f.garment.on); if (rope.group.visible) rope.step([...line, [{ ...line.at(-1)[1], x: far, y: line.at(-1)[1].y + .12 }]].map((e, i) => [i ? line[i - 1][1] : { ...e[0], x: -far, y: e[0].y + .12 }, e[0]]), W < 760 ? .017 : .026, t); } else rope.group.visible = false;
  letters?.step(dt, stage.y); const moved = words.step(dt) || far(CLOTH.value, clothTo); if (top) for (const f of crew) f.garment?.draw?.(moved || far(f.ink.value, inkTo)); curtain.step(dt); stage.render();
}
/** The slowest line counts: the letters are there at once, then the people one by one; the big cloth goes up in front of them and hides how long their clothes take. */
async function start() {
  look.now = Object.freeze({ ...NOTHING, ...FIRST }); build(); controls(); checkView($("#check"), SAMPLES);
  const samples = SAMPLES.map((p) => ({ ...p, before: "/people/" + p.id + "/" + p.before, cutBefore: "/people/" + p.id + "/" + p.cutBefore, coming: true })); people.push(...samples); for (const p of await savedPeople()) await adopt(p).then(() => people.push(p), () => {});
  look.now = Object.freeze({ ...look.now, wear: Object.freeze({ ...Object.fromEntries(inOrder().map((p, i) => [p.id, link?.wear[i] ?? p.wear ?? "tshirt"])), ...look.now.wear }) });
  await loadFaces({ iron: FACES.iron, [FIRST.face ?? "iron"]: FACES[FIRST.face ?? "iron"] }); letters = new Letters({ scene, ink: NOTHING.ink }); castAll();
  order = orderView($("#order"), { people: here(), look: look.now, group, onGroup: (g) => { group = g; save(); }, onWear: (id, piece) => look.change({ wear: { [id]: piece } }), picture, files: (progress) => import("./print-file.js").then(({ printFile }) => printFile({ look: look.now, people: here(), heads: Object.fromEntries(Object.entries(kinds).map(([n, v]) => [n, v.head])), own: designOf("own"), progress })),
    onPeople: (list) => { if (!list.some((x) => x.id === $("#late").dataset.id)) onPegs(); const idle = bench(); seats = Math.min(4, list.filter((p) => p.sample).length); for (const p of people) if (!p.sample && !list.some((x) => x.id === p.id)) forgetPerson(p.id).catch(() => {}); const faces = () => people.map((p) => p.id + p.name).join(); const was = faces(); people.splice(0, people.length, ...list.map((p) => Object.assign(people.find((x) => x.id === p.id) ?? {}, p)), ...idle); for (const p of people) if (!p.sample) savePerson(p).catch(() => {}); if (faces() !== was) recast(); else hangOrder(); } });
  layout(); addEventListener("resize", () => layout()); new ResizeObserver(() => { if (stage.stops?.some((s, i) => s.height !== sections()[i]?.offsetHeight)) layout(); }).observe($("main")); await stage.gl.compileAsync(scene, stage.camera); weak = !film && cost() > 150; if (!film) requestAnimationFrame(loop);
  const came = Promise.all(samples.slice(0, seats).map((p) => adopt(p).then(() => { p.coming = false; if (people.includes(p)) arrive(p); }, () => { p.coming = false; recast(); }))), first = new Set(["tshirt", ...Object.values(look.now.wear)]); if (first.has("nehru")) first.add("kurta");
  clothes = came.then(() => Promise.all([loadClothes("/clothes/", [...first]), font(look.now.face), ...lineUp(people, seats).map((p) => tried(p, worn(look.now, p.id)))])).then(() => { ready = true; document.body.classList.add("ready"); }); await came;
  // Whoever Clothsy has dressed shows how; without that everybody stands there in their own clothes for a moment.
  if (crew.some((f) => personOf(f).worn)) await clothes;
  for (const f of [...crew]) { const name = worn(look.now, f.who.id), w = await tried(personOf(f), name); if (w && crew.includes(f) && !f.garment) swap(f, name, w); }
  const on = crew.filter((f) => f.garment?.on); if (on.length && !calm()) await tell(on, true); else { if (!calm()) await wait(1); await show(look.now, shown); } await loadClothes("/clothes/"); if (picking) openCloset(picking); for (const p of bench()) await adopt(p).then(() => { p.coming = false; }, () => {});
}
/** How many ms one picture takes here. Without a graphics chip it can be a second: then nothing falls or flies, it is simply there. */
function cost() { const x = stage.gl.getContext(), draw = () => { stage.render(); x.readPixels(0, 0, 1, 1, x.RGBA, x.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now(); }, t = draw(); return draw() - t; }
let lastT = 0, heavy = 0, late = 0;
function loop(t) {
  requestAnimationFrame(loop); const took = lastT && t - lastT; lastT = t; if (document.hidden) return;
  // A slow machine gets fewer pixels rather than fewer frames; before the drawing, for a new size empties the picture.
  heavy = Math.max(0, heavy + (took > (stage.gl.getPixelRatio() > 1 ? 22 : 40) && took < 2000 ? 1 : -1)); if (heavy > 30 && stage.gl.getPixelRatio() > .7) { heavy = 0; sharpest = stage.gl.getPixelRatio() * .75; stage.gl.setPixelRatio(sharpest); }
  // One long frame is stretched; where every frame is long, time goes on as on the wall and the steps in between are not drawn.
  late = took > 50 ? late + 1 : 0; let left = Math.min(late > 1 ? 1 : .05, took / 1000); for (stage.blind = true; left > .05; left -= .05) tick(.05); stage.blind = false; tick(left);
}
// ?speed shows in a corner how many pictures a second this machine makes, and how sharp they are.
if (q.has("speed")) { const o = make("output", { style: "position:fixed;left:8px;bottom:8px;z-index:99;padding:4px 8px;background:#000;color:#fff;font:600 14px monospace" }); document.body.append(o); let n = 0, worst = 0, was = 0, from = performance.now(); (function count(t) { n++; if (was) worst = Math.max(worst, t - was); was = t; if (t - from > 1000) { o.textContent = Math.round(n * 1000 / (t - from)) + " a second, longest " + Math.round(worst) + " ms, " + W + " x " + H + " at " + stage.gl.getPixelRatio().toFixed(2); n = worst = 0; from = t; } requestAnimationFrame(count); })(from); }
/** For the film and for tests: time goes on only when it is told to. */
window.tio = { pace: film ? 4.5 : 1, get telling() { return Boolean(telling); }, curtain, ropes, falling, tick, get ready() { return ready; }, stage, crew, words, look, people, closet, design, turn, openCloset, wear, info: () => stage.gl.info.render };
start().catch((e) => { console.error(e); document.body.classList.add("plain"); });
