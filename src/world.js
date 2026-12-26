// The place: a painted wall in the sun, a line, and on it the prints of the people and the shirts of those still to come.
import * as THREE from "three";
import { Shirt, pattern, INCH } from "./cloth.js";
import { PRINT } from "./design.js";

const rand = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const canvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; };
const texture = (c, { color = true, repeat } = {}) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; };

export const LINE = 2.03, FLOOR = .42, WALL = -.34;
export const wind = (x, y, t) => { const g = Math.sin(t * .55 - x * .9) * .5 + .5; return (Math.sin(t * 1.9 - x * 2.2 + y) * .55 + Math.sin(t * 3.7 - x * 3.1) * .25 + .35) * (.25 + g * g * .9) * wind.power; };
wind.power = 1.5;

function plaster(seed, w, h) {
  return canvas(w, h, (g) => { const r = rand(seed); g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = r() > .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${.012 + r() * .02})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 150, 8 + r() * 60, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 5200; i++) { const v = r() > .5 ? 255 : 0; g.strokeStyle = `rgba(${v},${v},${v},${.03 + r() * .06})`; g.lineWidth = .6 + r() * 1.6; const x = r() * w, y = r() * h, a = r() * .5 - .25 + (r() > .7 ? 1.4 : 0), l = 8 + r() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${.1 + r() * .22})`; g.beginPath(); g.arc(r() * w, r() * h, .6 + r() * 2.2, 0, 7); g.fill(); } });
}

export class World {
  constructor(el, { colour = "#1f5fc4", low = "#174a9c", inkTexture, heading, face }) {
    const gl = this.gl = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: "high-performance" }); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.NoToneMapping;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(colour); this.camera = new THREE.PerspectiveCamera(30, 1.6, .1, 40); this.shade = new THREE.Color(low).multiplyScalar(.35); this.things = []; this.shirts = []; this.t = 0;
    const sun = this.sun = new THREE.DirectionalLight("#fff1d8", 3.15); sun.position.set(-3.4, 6.1, 5.2); sun.target.position.set(.4, 1.2, 0); sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072); Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 3.2, bottom: -3.2, near: 1, far: 16 }); sun.shadow.radius = 2.2; sun.shadow.bias = -.0012; sun.shadow.normalBias = .02;
    this.sky = new THREE.HemisphereLight("#dbe9ff", colour, 1.35); s.add(sun, sun.target, this.sky);
    const rough = texture(plaster(3, 1024, 1024), { color: false, repeat: [6, 1.6] });
    const wall = this.wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 5), new THREE.MeshStandardMaterial({ color: colour, roughness: .93, bumpMap: rough, bumpScale: 2.2 })); wall.position.set(3, 2.5, WALL); wall.receiveShadow = true;
    const dado = this.dado = new THREE.Mesh(new THREE.PlaneGeometry(18, .62), new THREE.MeshStandardMaterial({ color: low, roughness: .7, bumpMap: rough, bumpScale: 1.6 })); dado.position.set(3, FLOOR + .31, WALL + .004); dado.receiveShadow = true;
    const stone = texture(plaster(11, 1024, 1024), { color: false, repeat: [7, 2] }), slabs = texture(canvas(2048, 512, (g, w, h) => { const r = rand(5); g.fillStyle = "#d9cbb2"; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${120 + r() * 60},${100 + r() * 50},${70 + r() * 40},${.06 + r() * .16})`; g.fillRect(i * w / 8, 0, w / 8, h); g.fillStyle = "rgba(70,50,30,.42)"; g.fillRect(i * w / 8, 0, 3, h); } g.fillRect(0, h * .55, w, 3); }), { repeat: [1.5, 1] });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 5), new THREE.MeshStandardMaterial({ map: slabs, roughness: .9, bumpMap: stone, bumpScale: 1.4 })); floor.rotation.x = -Math.PI / 2; floor.position.set(3, FLOOR, WALL + 2.5); floor.receiveShadow = true; s.add(wall, dado, floor);
    this.rope(-3.6, 9); this.palm(); this.inks = inkTexture; if (heading) this.paintHeading(heading, face);
    // Cloth: one weave for all, the print mixed in by its place in inches.
    const creased = texture(canvas(1024, 1024, (g, w, h) => { const r = rand(21); g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, l = 40 + r() * 190, a = 1.2 + (r() - .5) * 1.5, d = 5 + r() * 16; for (const s of [-1, 1]) { g.filter = `blur(${d * .55}px)`; g.strokeStyle = s > 0 ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.2)"; g.lineWidth = d; g.beginPath(); g.moveTo(x + s * d * .5, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 20 * r(), y + Math.sin(a) * l * .5, x + Math.cos(a) * l + s * d * .5, y + Math.sin(a) * l); g.stroke(); } } }), { color: false });
    const stitched = (back) => texture(canvas(1024, 1024, (g, w) => { const u = w / 32, X = (x) => (x + 16) * u, neck = back ? .9 : 3.3; g.fillStyle = "#fff"; g.fillRect(0, 0, w, w); g.strokeStyle = "rgba(90,90,110,.36)"; g.lineWidth = 1.4;
      const curve = (d) => { g.beginPath(); g.moveTo(X(-3.6 - d), 0); g.quadraticCurveTo(X(-2.9 - d), (neck * 1.02 + d) * u, X(0), (neck + d) * u); g.quadraticCurveTo(X(2.9 + d), (neck * 1.02 + d) * u, X(3.6 + d), 0); g.stroke(); }; curve(.8); g.setLineDash([3, 3]); curve(.95); 
      for (const y of [27.2, 27.35]) { g.beginPath(); g.moveTo(0, y * u); g.lineTo(w, (y + .1) * u); g.stroke(); } for (const s of [-1, 1]) { for (const k of [.85, 1]) { g.beginPath(); g.moveTo(X(s * (14.6 - k * .5)), (10.2 - k * .86) * u); g.lineTo(X(s * (10.6 - k * .5)), (12.4 - k * .86) * u); g.stroke(); } g.setLineDash([]); g.strokeStyle = "rgba(80,80,100,.3)"; g.beginPath(); g.moveTo(X(s * 8.2), 1.3 * u); g.quadraticCurveTo(X(s * 8.5), 7 * u, X(s * 9.9), 10.6 * u); g.stroke(); g.setLineDash([3, 3]); } }));
    const cloth = (back) => { const m = new THREE.MeshPhysicalMaterial({ color: "#f7f6f2", roughness: .92, sheen: .12, sheenRoughness: .8, sheenColor: "#ffffff", side: THREE.DoubleSide, map: stitched(back), bumpMap: creased, bumpScale: 5 });
      m.onBeforeCompile = (sh) => { sh.uniforms.inks = { value: inkTexture }; sh.vertexShader = sh.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n vMapUv = vec2((uv.x + 16.) / 32., 1. - uv.y / 32.); vBumpMapUv = vMapUv; vInch = uv;").replace("#include <common>", "#include <common>\nvarying vec2 vInch;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vInch; uniform sampler2D inks;").replace("#include <map_fragment>", `#include <map_fragment>
          ${back ? "" : `vec2 q = vec2(vInch.x / ${PRINT.w}. + .5, (vInch.y - 5.4) / ${PRINT.h}.); if (gl_FrontFacing && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 k = texture2D(inks, vec2(q.x, 1. - q.y)); vec3 c = k.a > 0. ? k.rgb / max(k.a, .001) : vec3(0.); c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); diffuseColor.rgb = mix(diffuseColor.rgb, c, k.a * .97); }`}`); }; return m; };
    this.cloth = [cloth(false), cloth(true)]; this.pat = pattern();
  }
  rope(a, b) {
    const pts = []; for (let i = 0; i <= 90; i++) { const x = a + (b - a) * i / 90; pts.push(new THREE.Vector3(x, this.ropeY(x), 0)); }
    const t = texture(canvas(64, 64, (g) => { g.fillStyle = "#e9dcc0"; g.fillRect(0, 0, 64, 64); g.strokeStyle = "rgba(90,60,20,.5)"; g.lineWidth = 7; for (let i = -64; i < 128; i += 21) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 40, 0); g.stroke(); } }), { repeat: [420, 1] });
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, .0062, 8), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })); m.castShadow = true; this.scene.add(m);
  }
  ropeY(x) { return LINE + .018 * Math.cos(x * 1.25); }
  /** The shadow of palm leaves that stand outside the picture, on the wall and its lettering. */
  palm() {
    const c = canvas(1024, 1024, (g) => { const r = rand(4); g.filter = "blur(5px)"; g.strokeStyle = g.fillStyle = "#000"; g.translate(60, 60); for (let i = 0; i < 64; i++) { const k = i / 63, x = k * 820, y = k * k * 330, l = (60 + 330 * Math.sin(Math.PI * (.1 + k * .86))); for (const s of [-1, 1]) { const a = .38 * k + s * (1.12 - k * .55) + (r() - .5) * .14, d = l * (.82 + r() * .25), X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d + d * .16; g.beginPath(); g.moveTo(x - 5, y); g.quadraticCurveTo(x + Math.cos(a) * d * .5 - 6, y + Math.sin(a) * d * .5, X, Y); g.quadraticCurveTo(x + Math.cos(a) * d * .5 + 9, y + Math.sin(a) * d * .5 + 4, x + 6, y); g.fill(); } } g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(410, 40, 820, 330); g.stroke(); });
    const map = texture(c); this.leaves = [[-2.25, 3.05, 1.7, .1], [-1.9, 3.3, 1.55, -.5], [2.6, 3.15, 1.7, -1.35], [5.6, 3.1, 1.8, -.2], [8.6, 3.2, 1.7, -.9]].map(([x, y, s, a], i) => { const g = new THREE.PlaneGeometry(1, 1); g.translate(.44, -.44, 0); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color: this.shade, transparent: true, opacity: .42, depthWrite: false })); o.position.set(x, y, WALL + .006 + i * .0005); o.scale.setScalar(s); o.rotation.z = a; o.userData.a = a; o.renderOrder = 3; this.scene.add(o); return o; });
  }
  paintHeading(text, face) {
    const W = 4096, H = 640, c = canvas(W, H, (g) => { g.fillStyle = "#fffaf0"; g.textAlign = "center"; g.textBaseline = "alphabetic"; let px = 560; g.font = `${face.weight} ${px}px "${face.css}"`; px *= (W * .985) / g.measureText(text).width; px = Math.min(px, 600); g.font = `${face.weight} ${px}px "${face.css}"`; g.fillText(text, W / 2, H * .5 + px * .34);
      g.globalCompositeOperation = "destination-out"; const r = rand(9); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${.05 + r() * .3})`; g.beginPath(); g.ellipse(r() * W, r() * H, .8 + r() * 5, .5 + r() * 2, r() * 3, 0, 7); g.fill(); } });
    const m = this.heading = new THREE.Mesh(new THREE.PlaneGeometry(1, H / W), new THREE.MeshStandardMaterial({ map: texture(c), transparent: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; m.position.set(0, 2.4, WALL + .003); this.scene.add(m);
  }
  peg(x, y, z = 0, turn = 0) {
    const g = new THREE.Group(), wood = this.wood ??= new THREE.MeshStandardMaterial({ color: "#d9a766", roughness: .75 }), steel = this.steel ??= new THREE.MeshStandardMaterial({ color: "#9aa0a8", roughness: .35, metalness: .6 }), shape = this.pegShape ??= (() => { const s = new THREE.Shape(); s.moveTo(-.0055, -.036); s.lineTo(.004, -.036); s.lineTo(.0055, .03); s.quadraticCurveTo(0, .041, -.0055, .03); return new THREE.ExtrudeGeometry(s, { depth: .0065, bevelSize: .0012, bevelThickness: .0012, bevelSegments: 2 }); })();
    for (const k of [-1, 1]) { const m = new THREE.Mesh(shape, wood); m.position.z = k > 0 ? .0045 : -.011; m.rotation.x = k * .05; m.castShadow = true; g.add(m); } const c = new THREE.Mesh(this.coil ??= new THREE.TorusGeometry(.0052, .0014, 6, 14), steel); c.rotation.y = Math.PI / 2; c.position.y = -.002; c.scale.set(1, 1, 3); g.add(c); g.position.set(x, y - .012, z); g.rotation.z = turn; g.scale.setScalar(1.35); this.scene.add(g); return g;
  }
  addShirt(x, seed) { const s = new Shirt(this.pat, this.cloth, { at: [x, this.ropeY(x) - .004, 0], seed }); this.scene.add(s.mesh); s.pins.forEach((i, k) => { s.p[i * 3 + 1] = s.q[i * 3 + 1] = this.ropeY(s.p[i * 3]) - .012; s.p[i * 3 + 2] = 0; this.peg(s.p[i * 3], this.ropeY(s.p[i * 3]), 0, (k ? -1 : 1) * .05); }); this.shirts.push(s); return s; }
  /** A person's print: in front the shirt of the team, on the back what they came in. crop is [x, y, w, h] in photo pixels. */
  addPrint(x, height, crop, front, back, size) {
    const [cx, cy, cw, ch] = crop, w = height * cw / ch, b = .022, g = new THREE.Group(), paper = new THREE.MeshStandardMaterial({ color: "#fbf8f1", roughness: .6 });
    const sheet = (W, H, m, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 14, 18), m); o.position.set(0, -height / 2 - b, z); o.castShadow = z === 0; o.receiveShadow = true; o.userData.flat = o.geometry.attributes.position.array.slice(); g.add(o); return o; };
    const picture = (map, flip, tw, th) => { const m = new THREE.MeshStandardMaterial({ map, roughness: .42 }), o = sheet(w, height, m, flip ? -.0016 : .0016), uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + (flip ? 1 - uv.getX(i) : uv.getX(i)) * cw) / tw, (cy + (1 - uv.getY(i)) * ch) / th); if (flip) { m.side = THREE.BackSide; } return o; };
    const parts = [sheet(w + b * 2, height + b * 2, Object.assign(paper, { side: THREE.DoubleSide }), 0), picture(front, false, ...size), picture(back, true, ...size)];
    g.position.set(x, this.ropeY(x) - .012, .004); this.scene.add(g); const pegs = [-.3, .3].map((k) => { const p = this.peg(0, .012, 0, k * .1); this.scene.remove(p); p.position.x = k * w; g.add(p); return p; });
    const thing = { g, parts, w, h: height, turn: 0, to: 0, v: 0, x, pegs, swing: 0, sv: 0 }; this.things.push(thing); return thing;
  }
  size(w, h, dpr = Math.min(2, devicePixelRatio)) { this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  step(dt) {
    this.t += dt; const { t } = this; for (const s of this.shirts) s.step(dt, wind, t, WALL + .01);
    for (const p of this.things) { const f = wind(p.x, 1.5, t); p.sv += ((f * .05 - .02) - p.swing) * 14 * dt - p.sv * 2.4 * dt; p.swing += p.sv * dt; p.v += ((p.to - p.turn) * 26 - p.v * 5.4) * dt; p.turn += p.v * dt; p.g.rotation.set(-Math.max(-.1, p.swing), p.turn * Math.PI, 0); p.g.position.y = this.ropeY(p.x) - .012;
      for (const o of p.parts) { const a = o.geometry.attributes.position, f0 = o.userData.flat; for (let i = 0; i < a.count; i++) { const x = f0[i * 3], y = f0[i * 3 + 1], d = (p.h / 2 - y) / p.h; a.setZ(i, d * d * (.05 * f + .016 * Math.sin(t * 2.6 + x * 3 - y * 2.4)) + (1 - Math.cos(x * 1.6)) * .05 * d); } a.needsUpdate = true; o.geometry.computeVertexNormals(); } }
    this.leaves.forEach((l, i) => { l.rotation.z = l.userData.a + Math.sin(t * .8 + i) * .035 + Math.sin(t * 2.1 + i * 2) * .012; });
  }
  render() { for (const s of this.shirts) s.normals(); this.gl.render(this.scene, this.camera); }
}
export { INCH };
