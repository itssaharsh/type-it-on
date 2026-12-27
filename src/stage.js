// The world: one camera that goes down past five stops, the wall, the light, and the tapes the heaps lie on.
import * as THREE from "three";
import { wave, inkGLSL } from "./letters.js";

export const RAD = Math.PI / 18;
export class Stage {
  constructor(canvas, ink) {
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(20, 1, 1, 120); this.tapes = []; this.look = { x: 0, y: 0 }; this.eye = { x: 0, y: 0 };
    const sun = this.sun = new THREE.DirectionalLight("#fff3e6", 2.75); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 4; this.sky = new THREE.HemisphereLight("#ffffff", ink, 1.2); this.scene.add(sun, sun.target, this.sky);
    // The wall is exactly the ink of the page; the light only throws shadows on it.
    const paint = new THREE.MeshBasicMaterial(); paint.onBeforeCompile = (s) => { Object.assign(s.uniforms, wave); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.)).xy;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlace; " + inkGLSL).replace("#include <color_fragment>", "diffuseColor.rgb = inkAt(vPlace, .5);"); };
    this.under = new THREE.MeshBasicMaterial(); this.tops = { value: [0, 0, 0, 0, 0] }; const plane = new THREE.PlaneGeometry(1, 1); this.wall = new THREE.Group(); this.shade = new THREE.ShadowMaterial({ opacity: .55 }); const shade = new THREE.Mesh(plane, this.shade);
    // Shadows of the heap above stop short of the next heading.
    this.shade.onBeforeCompile = (s) => { s.uniforms.tops = this.tops; s.vertexShader = s.vertexShader.replace("void main() {", "varying float vHigh; void main() { vHigh = (modelMatrix * vec4(position, 1.)).y;"); s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float vHigh; uniform float tops[5]; void main() {").replace("#include <tonemapping_fragment>", "for (int i = 0; i < 5; i++) { float d = tops[i] - vHigh; if (d > 0. && d < 5.) gl_FragColor.a *= smoothstep(1.2, 3., d); }\n#include <tonemapping_fragment>"); };
    shade.receiveShadow = true; shade.position.z = .01; this.wall.add(new THREE.Mesh(plane, paint), shade); this.wall.position.z = -3.4; this.scene.add(this.wall); this.setInk(ink);
    const c = document.createElement("canvas"); c.width = 128; c.height = 64; const g = c.getContext("2d"); g.fillStyle = "#f7f3ee"; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 128; i += 4) { g.fillStyle = i % 8 ? "rgba(120,90,80,.10)" : "rgba(255,255,255,.5)"; g.fillRect(i, 0, 2, 64); } g.fillStyle = "rgba(90,60,60,.62)"; for (const y of [9, 51]) { g.beginPath(); g.roundRect(14, y, 78, 5, 2.5); g.fill(); }
    const t = this.tapeMap = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  }
  /** stops: [{top, height}] of the sections in CSS px, from the top of the page. */
  view(W, H, stops, dpr) {
    Object.assign(this, { W, H, stops }); this.D = H / 200 / Math.tan(RAD); this.gl.setPixelRatio(dpr); this.gl.setSize(W, H, false); this.camera.aspect = W / H; this.camera.far = this.D + 12; this.camera.near = Math.max(.5, this.D - 14); this.camera.updateProjectionMatrix();
    const last = stops[stops.length - 1], deep = (last.top + last.height) / 100; this.wall.scale.set(W / 100 * 1.6 + 6, deep + H / 50, 1); this.wall.position.y = -deep / 2 + H / 200;
    this.floors = stops.map((s) => (s.height ? H / 200 - (s.top + s.height) / 100 : -1e4)); for (const m of this.tapes) { this.scene.remove(m); m.geometry.dispose(); m.userData.front.map.dispose(); m.userData.front.dispose(); }
    // Each heap lies on a shelf: a woven tape in front, dark felt below.
    this.tapes = this.floors.map((y) => { const w = W / 100 * 1.5 + 4, map = this.tapeMap.clone(); map.repeat.set(w / .52, 1); map.needsUpdate = true; const front = new THREE.MeshStandardMaterial({ map, roughness: .9 }), m = new THREE.Mesh(new THREE.BoxGeometry(w, .26, 5.75), [this.under, this.under, this.under, this.under, front, this.under]); m.position.set(0, y - .13, -.525); m.receiveShadow = true; m.userData.front = front; this.scene.add(m); return m; });
    this.tops.value = this.floors.slice(0, 5); while (this.tops.value.length < 5) this.tops.value.push(-1e4);
    const { shadow } = this.sun, a = W / 200 + 2.5, b = H / 200 + 2.5; Object.assign(shadow.camera, { left: -a, right: a, top: b, bottom: -b, near: 1, far: 50 }); shadow.camera.updateProjectionMatrix();
  }
  /** World place of a point given in CSS px inside the window when the camera is at that stop. */
  at(px, py, stop, z = 0) { const k = (this.D - z) / this.D; return { x: (px - this.W / 2) / 100 * k, y: -this.stops[stop].top / 100 + (this.H / 2 - py) / 100 * k, k: k / 100 }; }
  /** The light from below carries a little of the ink; white cloth stays white. */
  setInk(hex) { this.sky.groundColor.set(hex).lerp(new THREE.Color("#ffffff"), .6); this.shade.color.set(hex).multiplyScalar(.12); this.under.color.set(hex).multiplyScalar(.2); }
  step(dt, scroll) {
    const { eye, look } = this, k = 1 - Math.exp(-dt * 5); eye.x += (look.x - eye.x) * k; eye.y += (look.y - eye.y) * k; const moves = Math.abs(look.x - eye.x) + Math.abs(look.y - eye.y) > .002;
    const y = -scroll / 100; this.camera.position.set(eye.x, y + eye.y, this.D); this.camera.lookAt(eye.x * .45, y + eye.y * .45, -.35); this.y = y; this.sun.position.set(-10, y + 3, 13); this.sun.target.position.set(0, y - .6, 0); return moves;
  }
  render() { if (!this.blind) this.gl.render(this.scene, this.camera); }
}
