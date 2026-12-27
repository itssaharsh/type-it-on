// A person, or an empty shirt, standing in the heap like a cut-out from a photo.
import * as THREE from "three";

const VERT = `varying vec2 vAt; void main(){ vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAG = `uniform sampler2D team, own, ownCut; uniform vec2 size; uniform float inOwn; uniform vec4 loupe; varying vec2 vAt;
vec4 look(vec2 at){ if (inOwn < .5) return texture2D(team, at); float a = texture2D(ownCut, at).r; return vec4(texture2D(own, at).rgb * a, a); }
void main(){ vec2 at = vAt; float ring = 0.; if (loupe.z > 0.) { vec2 d = vAt * size - loupe.xy; float r = length(d) / loupe.z; if (r < 1.) { at = (loupe.xy + d / loupe.w) / size; ring = smoothstep(.945, .955, r); } }
  vec4 c = look(at); if (at != vAt) c = c + vec4(vec3(.62, .64, .66) * (1. - c.a), 1. - c.a); if (c.a < .004) discard;
  c.rgb = mix(12.92 * c.rgb / c.a, 1.055 * pow(max(c.rgb / c.a, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c.rgb / c.a)); c.rgb = mix(c.rgb, vec3(1.), ring); gl_FragColor = vec4(c.rgb * c.a, c.a); }`;
const spring = (o, k, dt, stiff, damp) => { o[k + "V"] = (o[k + "V"] ?? 0) + ((o.to[k] - o[k]) * stiff - (o[k + "V"] ?? 0) * damp) * dt; o[k] += o[k + "V"] * dt; };

export class Figure {
  /** print: a PersonPrint; own: {photo, cut} in their own clothes, if we have it; shoulders: [y, distance to the hips] in photo pixels, so that people from different photos stand as tall as each other. */
  constructor(print, { own, landmarks }) {
    const { w, h } = print, geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const tex = (b, srgb) => { const t = new THREE.Texture(b); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
    this.print = print; this.own = own ? { photo: tex(own.photo, true), cut: tex(own.cut) } : null;
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { team: { value: print.texture }, own: { value: this.own?.photo ?? null }, ownCut: { value: this.own?.cut ?? null }, size: { value: [w, h] }, inOwn: { value: 0 }, loupe: { value: new THREE.Vector4(0, 0, 0, 2.4) } } });
    const body = new THREE.Mesh(geo, this.material); body.castShadow = true; body.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: print.texture, alphaTest: .5 }); body.renderOrder = 1;
    // The shadows of letters that fly past or lie in front.
    const shade = new THREE.Mesh(geo, new THREE.ShadowMaterial({ color: "#2a0a18", opacity: .38, depthWrite: false })); shade.receiveShadow = true; shade.position.z = 2; shade.renderOrder = 2;
    shade.material.onBeforeCompile = (s) => { s.uniforms.cutout = { value: print.texture }; s.vertexShader = s.vertexShader.replace("void main() {", "varying vec2 vAt; void main() { vAt = uv;"); s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec2 vAt; uniform sampler2D cutout; void main() {").replace("#include <tonemapping_fragment>", "gl_FragColor.a *= texture2D(cutout, vAt).a;\n#include <tonemapping_fragment>"); };
    this.group = new THREE.Group(); this.group.add(body, shade); this.shoulder = (landmarks[0][1] + landmarks[1][1]) / 2; this.torso = (landmarks[2][1] + landmarks[3][1]) / 2 - this.shoulder; this.middle = (landmarks[0][0] + landmarks[1][0] + landmarks[2][0] + landmarks[3][0]) / 4;
    Object.assign(this, { x: 0, y: 0, s: 1, rz: 0, squash: 0, lift: 0, to: { x: 0, y: 0, s: 1, rz: 0, squash: 0, lift: 0 }, z: -.35, still: false });
  }
  /** Stands so that the shoulders are at (x, y) in world units and shoulder to hip measures torso units. */
  place(at, now = false) { const { x, y, torso, z = -.35, rz = 0, floor } = this.at = at; Object.assign(this.to, { x, y, s: torso / this.torso, rz }); this.z = z; if (floor !== undefined) this.cutAt(y, torso / this.torso, floor); if (now) Object.assign(this, { x, y, s: this.to.s, rz }); this.pose(0); }
  /** Nothing of a person is seen below the shelf they stand on. */
  cutAt(y, s, floor) { const { w, h } = this.print, row = Math.min(h, this.shoulder + (y - floor) / s), { position: p, uv } = this.group.children[0].geometry.attributes; for (const i of [2, 3]) { p.setY(i, h / 2 - row); uv.setY(i, row / h); } p.needsUpdate = uv.needsUpdate = true; }
  /** Falls from above; resolves when it lands. */
  fall(from) { this.lift = from; this.to.lift = 0; this.drop = { v: 0 }; return new Promise((r) => (this.drop.done = r)); }
  /** A letter lands: the person gives a little. side runs from -1 to 1 over the chest. */
  thump(side = 0, force = 1) { this.squashV = (this.squashV ?? 0) - .34 * force; this.rzV = (this.rzV ?? 0) - side * .22 * force; }
  step(dt, t) {
    for (const k of ["x", "y", "s", "rz"]) spring(this, k, dt, 130, 20); spring(this, "squash", dt, 420, 19); if (this.drop) { this.drop.v -= 62 * dt; this.lift += this.drop.v * dt; this.liftV = 0; if (this.lift <= 0) { this.lift = 0; const { done } = this.drop; this.drop = null; done(); } } else spring(this, "lift", dt, 90, 15);
    this.pose(this.still ? 0 : t); return Boolean(this.drop) || ["x", "y", "s", "rz", "squash", "lift"].some((k) => Math.abs(this[k + "V"]) > .002);
  }
  pose(t) { const g = this.group, { s } = this, wide = 1 - this.squash * .5, high = 1 + this.squash, sway = t ? Math.sin(t * .9 + this.x) * .006 : 0, foot = this.torso * 1.25 * s; g.scale.set(s * wide, s * high, s); g.rotation.z = this.rz + sway;
    // It turns and gives around its feet, deep in the heap.
    const dx = (this.print.w / 2 - this.middle) * s * wide, dy = (this.print.h / 2 - this.shoulder) * s * high, base = this.y - foot, up = foot * high; const px = dx, py = up - dy, c = Math.cos(g.rotation.z), n = Math.sin(g.rotation.z); g.position.set(this.x + px * c - py * n, base + this.lift + px * n + py * c, this.z); }
  /** A place in the print area (inches) in the world, with the size of one inch there, how much wider than tall it is, and the turn of the cloth. */
  where(x, y, z = .06) { const { print, group: g } = this, a = print.where(x, y), b = print.where(x, Math.max(0, y - 1)), c = print.where(x, Math.min(15, y + 1)), P = ([u, v]) => { const m = (u - print.w / 2) * g.scale.x, n = (print.h / 2 - v) * g.scale.y, k = Math.cos(g.rotation.z), q = Math.sin(g.rotation.z); return [g.position.x + m * k - n * q, g.position.y + m * q + n * k]; }, [px, py] = P(a), [bx, by] = P(b), [cx, cy] = P(c); const inch = Math.hypot(cx - bx, cy - by) / (Math.min(15, y + 1) - Math.max(0, y - 1)), l = Math.max(0, x - .5), r = Math.min(12, x + .5), [lx, ly] = P(print.where(l, y)), [rx, ry] = P(print.where(r, y)); return { x: px, y: py, z: this.z + z, inch, wide: Math.hypot(rx - lx, ry - ly) / (r - l) / inch, rz: Math.atan2(cx - bx, by - cy) }; }
  dispose() { this.group.removeFromParent(); for (const m of this.group.children) { m.geometry.dispose(); m.material.dispose(); } }
  set inOwn(v) { this.material.uniforms.inOwn.value = v && this.own ? 1 : 0; } get inOwn() { return this.material.uniforms.inOwn.value === 1; }
}
