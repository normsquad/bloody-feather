// What the big battles put on the map: the fort's gates and the ground of its keep (Infection), and the rings, poles and
// flags over the four points (Conquer).
import { THREE, shader } from './shared.js';
import { HEAD, NOISE, LIGHT, LIFT, PROBE } from './glsl.js';
import { Solid, lethalMat } from './lethal.js';
import { Probes } from './probes.js';
import { makeRng, damp, sat, TAU } from '../util.js';

const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const US = [.06, .30, 1.0], THEM = [1.0, .05, .06], NONE = [.55, .58, .62];
const WOOD = ['#6b4c30', '#5b4129', '#745537', '#4f3924', '#67492e'];

/** One gate as it looks at four stages of damage (0 whole, 3 nearly gone) and as a wreck (4). Width 5.2, bars up to 3.4. */
const gates = [];
function gate(level) {
  if (gates[level]) return gates[level]; const s = new Solid(), r = makeRng(19), j = k => (r() - .5) * k;
  if (level === 4) { for (let i = 0; i < 15; i++) { const l = .6 + r() * 1.8; s.box(WOOD[i % 5], 0, [j(4.2), .05 + r() * .10, j(1.9)], [l, .06, .19], [j(.25), r() * TAU, j(.2)], .012); } for (let i = 0; i < 7; i++) s.cyl('#4c4a45', 1, [j(4), .06 + r() * .1, j(2)], .02, .02, 1.2 + r(), [Math.PI / 2, 0, r() * TAU], 7); for (const x of [-2.45, 2.45]) s.box('#3d2c1d', 0, [x, .5, 0], [.17, 1.0 + r() * .5, .17], [j(.2), 0, j(.2)], .02); return gates[4] = s.done(); }
  const gone = [[], [3], [1, 3], [1, 2, 3]][level], half = [[], [], [4], [4, 0]][level];
  for (let i = 0; i < 5; i++) { const y = .15 + i * .265, z = i % 2 ? .055 : -.055; r(); if (gone.includes(i)) { for (const q of [-1, 1]) { const l = .35 + r() * .7; s.box(WOOD[i], 0, [q * (2.6 - l / 2), y, z], [l, .235, .07], [0, 0, q * j(.16)], .012); } continue; } if (half.includes(i)) { const l = 2.1 + r() * .6, q = r() < .5 ? -1 : 1; s.box(WOOD[i], 0, [q * (2.6 - l / 2), y, z], [l, .235, .07], [0, 0, j(.05)], .012).box(WOOD[(i + 2) % 5], 0, [-q * 1.4, y - .06, z + .05], [1.3, .16, .05], [0, 0, q * .32], .012); continue; } s.box(WOOD[i], 0, [0, y, z], [5.18, .235, .07], [0, 0, level ? j(.02) : 0], .012); for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) for (const q of [-1, 1]) s.sph('#8a8880', 1, [x, y + q * .055, z + Math.sign(z) * .036], .013, null, null, 6); }
  for (const x of [-2.5, -1.25, 0, 1.25, 2.5]) s.box('#46331f', 0, [x, .69 + (Math.abs(x) > 2 ? .98 : 0), 0], [.13, Math.abs(x) > 2 ? 3.4 : 1.42, .11], level > 1 && Math.abs(x) < 2 ? [0, 0, j(.14)] : null, .015);
  if (level < 2) { s.box('#565b5e', 0, [-1.55, .66, .115], [1.15, .82, .02], [0, 0, .03], .01).box('#6b4326', 0, [1.75, .50, -.115], [1.0, .74, .02], [0, 0, -.05], .01); } s.bar('#3a2a1a', 0, [-2.3, .12, .13], [level > 2 ? -.6 : -.1, 1.28, .13], .11).bar('#3a2a1a', 0, [2.3, .12, .13], [.1, 1.28, .13], .11);
  for (const y of [1.44, 2.42, 3.36]) if (!(level === 3 && y < 3)) s.box('#55585a', 1, [0, y, 0], [5.0, .055, .045], [0, 0, level > 1 ? j(.03) : 0], .01);
  for (let i = -5; i <= 5; i++) { const x = i * .43, k = r(); if (level && k < level * .26) { if (k < level * .12) s.cyl('#4d4b47', 1, [x + j(.16), 2.95, j(.3)], .018, .018, .8, [j(.7), 0, j(.8)], 7); continue; } s.cyl('#4d4b47', 1, [x, 2.4, 0], .018, .018, 1.95, level ? [0, 0, j(.05 * level)] : null, 7); }
  for (const y of level > 2 ? [3.42] : [1.52, 3.42]) for (let i = 0; i < 15; i++) s.add(new THREE.TorusGeometry(.10, .0065, 4, 9), '#7d7f80', 1, [-2.45 + i * .35, y, j(.04)], [.4, Math.PI / 2 - .35 + j(.3), 0]); // razor wire
  return gates[level] = s.done();
}

const FLAG_VS = 'precision highp float; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uTime; in vec3 position, normal; out vec3 vP, vN, vL; void main(){ vec3 p = position, n = normal; vL = p;\n#ifdef CLOTH\n float k = p.x, q = k*3.0 - uTime*5.2 + p.y*0.8; p.z += sin(q)*0.11*k + sin(k*7.0 - uTime*9.0)*0.02*k; p.y -= k*k*0.045; n = normalize(vec3(-cos(q)*0.33*k, 0.0, 1.0));\n#endif\n vec4 w = modelMatrix*vec4(p, 1.0); vP = w.xyz; vN = mat3(modelMatrix)*n; gl_Position = projectionMatrix*viewMatrix*w; }';
const FLAG_FS = HEAD + NOISE + LIGHT + LIFT + PROBE + `in vec3 vP, vN, vL; layout(location=0) out vec4 o; uniform vec3 uCol; void main(){ vec3 n = normalize(vN), v = normalize(uCam - vP); if (dot(n, v) < 0.0) n = -n; vec3 a = uCol; float sss = 0.0;\n#ifdef CLOTH\n float d = abs(abs(vL.y) - 0.30); a *= 0.80 + 0.30*vnoise(vL*vec3(60.0, 60.0, 1.0)); if (d < 0.05) a = mix(a, vec3(0.85), 0.8); float tear = vnoise2(vec2(vL.y*9.0, 1.0))*0.22; if (vL.x > 1.95 - tear) discard; sss = 0.8;\n#endif\n Surf s; s.p = vP; s.n = n; s.v = v; s.alb = a*0.8; s.rough = 0.62; s.metal = 0.0; s.ao = 1.0; s.E = probe(n); s.sss = sss; s.sssCol = a; s.spec = 1.0; o = vec4(shade(s, sunShadow(vP, n)) + a*sss*0.10, 1.0); }`;
const RING_VS = 'precision highp float; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; in vec3 position; out vec3 vL, vP; void main(){ vL = position; vec4 w = modelMatrix*vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
/** A low curtain of light around a point. The coloured part of it is how far the point has been taken. */
const RING_FS = HEAD + NOISE + 'in vec3 vL, vP; layout(location=0) out vec4 o; uniform float uTime, uK, uHot; uniform vec3 uCol, uBase, uCam; void main(){ float a = fract(atan(vL.x, vL.z)/6.2831853 + 0.5), h = sat(vL.y/1.25), on = smoothstep(0.004, -0.004, a - uK), f = pow(1.0 - h, 2.6), ln = smoothstep(0.10, 0.0, abs(vL.y - 0.10)), tick = step(0.5, fract(a*48.0)); vec3 c = mix(uBase*0.55, uCol*1.5, on); float s = 0.5 + 0.5*sin(a*150.8 - uTime*3.0), p = mix(1.0, 0.45 + 0.75*step(0.5, fract(uTime*2.6)), uHot), near = smoothstep(0.6, 3.5, length(vP - uCam)); float k = (f*(0.20 + 0.10*s) + ln*(0.75 + 0.5*tick*on))*p*mix(0.65, 1.0, on)*near; o = vec4(c*k*1.35, k*0.30); }';
/** The floor of the keep: a border, stripes that crawl inwards while it is being taken, and a level that rises. */
const KEEP_FS = HEAD + NOISE + 'in vec3 vL, vP; layout(location=0) out vec4 o; uniform float uTime, uK, uHot; uniform vec3 uCol, uBase; uniform vec2 uSize; void main(){ vec2 q = abs(vL.xz), e = uSize - q; float d = min(e.x, e.y), b = smoothstep(0.05, 0.0, abs(d - 0.12)), co = smoothstep(0.03, 0.0, abs(d - 0.30))*step(1.0, step(e.x, 1.5) + step(e.y, 1.5) - 1.0 + 1.0)*step(max(e.x, e.y), 1.5), rim = exp(-d*2.4)*0.35; float st = step(0.5, fract((vL.x + vL.z)*0.55 - uTime*0.9))*exp(-d*0.9)*uHot*0.55, fill = smoothstep(0.03, -0.03, max(q.x/uSize.x, q.y/uSize.y) - uK)*(0.16 + 0.10*sin(uTime*5.0))*step(0.004, uK); vec3 c = mix(uBase, uCol, max(uHot, step(0.004, uK))); float k = (b + co)*0.9 + rim*0.5 + st + fill; o = vec4(c*k*1.1, k*0.22); }';

export class Fields {
  constructor(scene) { this.g = new THREE.Group(); scene.add(this.g); this.G = []; this.C = []; this.keep = null; this.sim = null; }
  clear() { this.g.traverse(m => { if (m.material) m.material.dispose(); if (m.own) m.geometry.dispose(); }); this.g.clear(); this.G.length = this.C.length = 0; this.keep = null; this.rules = null; }
  attach(sim, probes) {
    this.clear(); const R = this.rules = sim.rules; this.sim = sim; if (!R) return; const mesh = (g, m, lay = 0) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; if (lay) q.layers.set(1); return q; };
    if (R.gates) { for (const g of R.gates) { const sh = Probes.make(); probes.sample(g.x + g.nx, 1.4, g.z + g.nz, sh); const m = mesh(gate(0), lethalMat(sh)); m.position.set(g.x, 0, g.z); m.rotation.y = Math.atan2(g.nx, g.nz); this.g.add(m); this.G.push({ g, m, lv: 0, a: 0, v: 0, hurt: 0 }); }
      const c = sim.W.core, q = new THREE.PlaneGeometry(c.hx * 2, c.hz * 2); q.rotateX(-Math.PI / 2); q.deleteAttribute('uv'); q.deleteAttribute('normal'); const m = mesh(q, shader(RING_VS, KEEP_FS, { ...PRE, uniforms: { uK: { value: 0 }, uHot: { value: 0 }, uCol: { value: new THREE.Vector3(1.6, .10, .05) }, uBase: { value: new THREE.Vector3(.18, .55, 1.3) }, uSize: { value: new THREE.Vector2(c.hx, c.hz) } } }), 1); m.own = 1; m.position.set(c.x, .075, c.z); m.renderOrder = 3; this.g.add(m); this.keep = m; }
    if (R.pts) for (const p of R.pts) {
      const sh = Probes.make(); probes.sample(p.x, p.y + 2, p.z, sh); const o = new THREE.Group(), U = { uCol: { value: new THREE.Vector3(...NONE) }, uSH: sh }, grey = { value: new THREE.Vector3(.42, .43, .45) }, pole = new THREE.CylinderGeometry(.045, .06, 5.6, 12), ball = new THREE.SphereGeometry(.10, 14, 10), foot = new THREE.CylinderGeometry(.42, .55, .28, 18), cloth = new THREE.PlaneGeometry(2, 1.25, 20, 6); pole.translate(0, 2.8, 0); ball.translate(0, 5.65, 0); foot.translate(0, .12, 0); cloth.translate(1.04, 0, 0); const mp = shader(FLAG_VS, FLAG_FS, { uniforms: { uCol: grey, uSH: sh } }), mc = shader(FLAG_VS, FLAG_FS, { defines: { CLOTH: 1 }, side: THREE.DoubleSide, uniforms: U }), F = mesh(cloth, mc); for (const g of [pole, ball, foot]) { const q = mesh(g, mp); q.own = 1; o.add(q); } F.own = 1; F.position.y = 1; o.add(F);
      const rg = new THREE.CylinderGeometry(p.r, p.r, 2.65, 72, 1, true); rg.translate(0, -.075, 0); rg.deleteAttribute('uv'); rg.deleteAttribute('normal'); const rm = shader(RING_VS, RING_FS, { ...PRE, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uHot: { value: 0 }, uCol: { value: new THREE.Vector3(...NONE) }, uBase: { value: new THREE.Vector3(...NONE) } } }), ring = mesh(rg, rm, 1); ring.own = 1; ring.renderOrder = 4; o.add(ring); o.position.set(p.x, p.y, p.z); this.g.add(o); this.C.push({ p, o, F, U, rm, h: 0 });
    }
  }
  event(e, fx) {
    if (e.t !== 'gate') return; const q = this.G[e.g.i]; if (!q) return; const g = e.g, tx = g.nx ? 0 : 1, tz = g.nx ? 1 : 0;
    if (e.k === 'hit') { q.v += (e.a && (g.nx ? (e.a.x - g.x) * g.nx : (e.a.z - g.z) * g.nz) > 0 ? -1 : 1) * 1.1; q.hurt = .5; fx.dust(e.x, e.y, e.z, 2, .6); for (let i = 0; i < 3; i++) this._chip(fx, e.x, e.y, e.z, 1); }
    else if (e.k === 'half') { for (let i = 0; i < 14; i++) this._chip(fx, g.x + tx * (Math.random() - .5) * 4.6, .3 + Math.random() * 1.8, g.z + tz * (Math.random() - .5) * 4.6, 2.4); }
    else if (e.k === 'down') { for (let i = 0; i < 46; i++) this._chip(fx, g.x + tx * (Math.random() - .5) * 5, .2 + Math.random() * 3, g.z + tz * (Math.random() - .5) * 5, 4.5); for (let i = -2; i <= 2; i++) fx.dust(g.x + tx * i, .2, g.z + tz * i, 9, 2); }
    else if (e.k === 'fix') { const a = e.a, x = g.nx ? g.x : Math.max(g.x - 2.3, Math.min(g.x + 2.3, a.x)), z = g.nx ? Math.max(g.z - 2.3, Math.min(g.z + 2.3, a.z)) : g.z; q.v += .35; for (let i = 0; i < 4; i++) fx.add({ x, y: 1, z, vx: (Math.random() - .5) * 4, vy: 1 + Math.random() * 2, vz: (Math.random() - .5) * 4, g: 8, life: .3, s0: .018, s1: .005, r: 5, G: 2.6, b: .7, type: 0 }); }
  }
  _chip(fx, x, y, z, v) { const c = .6 + Math.random() * .7; fx.bit('cube', { x, y, z, vx: (Math.random() - .5) * v * 1.6, vy: Math.random() * v, vz: (Math.random() - .5) * v * 1.6, s: .02 + Math.random() * .055, c: [.12 * c, .075 * c, .04 * c, 0], life: 1.4 + Math.random() }); }
  frame(dt, me) {
    const R = this.rules; if (!R) return; if (this.sim.rules !== R) { this.stale = 1; return; } const side = me ? me.team : 0;
    for (const q of this.G) { const k = q.g.hp / 3300, lv = !q.g.up ? 4 : k > .75 ? 0 : k > .5 ? 1 : k > .25 ? 2 : 3; if (lv !== q.lv) { q.lv = lv; q.m.geometry = gate(lv); } for (let i = 0; i < 2; i++) { q.v += (-q.a * 620 - q.v * 13) * dt / 2; q.a += q.v * dt / 2; } q.a = Math.max(-.12, Math.min(.12, q.a)); q.m.rotation.set(lv === 4 ? 0 : q.a, Math.atan2(q.g.nx, q.g.nz), 0, 'YXZ'); q.hurt = Math.max(0, q.hurt - dt * 3); q.m.material.uniforms.uHurt.value = q.hurt; }
    if (this.keep) { const u = this.keep.material.uniforms; u.uK.value = damp(u.uK.value, R.meter, 6, dt); u.uHot.value = damp(u.uHot.value, R.core ? 1 : 0, 5, dt); }
    for (const q of this.C) { const p = q.p, own = p.own < 0 ? NONE : p.own === side ? US : THEM, go = Math.abs(p.k) < .004 ? NONE : (p.k > 0 ? 1 : 0) === side ? US : THEM; q.h = damp(q.h, Math.abs(p.k), 5, dt); q.F.position.y = 1.0 + 3.85 * q.h; const e = 1 - Math.exp(-6 * dt); q.U.uCol.value.x += (own[0] - q.U.uCol.value.x) * e; q.U.uCol.value.y += (own[1] - q.U.uCol.value.y) * e; q.U.uCol.value.z += (own[2] - q.U.uCol.value.z) * e; const u = q.rm.uniforms; u.uK.value = sat(q.h) * 1.01; u.uCol.value.set(...go); u.uHot.value = p.hot; }
  }
}
