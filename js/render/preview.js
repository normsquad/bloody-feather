// Real 3D weapons and chickens inside the menus: still icons are drawn once and kept, live ones turn while you look at them.
import { THREE, G } from './shared.js';
import { gunMaterial, lensMaterial, STUDIO } from './gunmat.js';
import { model } from './models.js';
import { Character, birdReady } from './character.js';
import { dressOf } from '../data/chickens.js';
import { icon, here } from './icons.js';
import { ICONS } from '../data/icons.js';
import { WEAPONS } from '../data/weapons.js';
import { lethalGeo, lethalMat } from './lethal.js';
import { damp, sat, PI } from '../util.js';
/** A finish on its own: a thick rounded plate, built like a weapon so that every finish works on it. */
function swatch() {
  const N = 56, M = 20, pos = [], nor = [], info = [], ix = [], A = .150, B = .098, D = .026, se = (c, e) => Math.sign(c) * Math.abs(c) ** e; // a superellipse, domed on both sides
  const at = (i, j) => { const a = i / N * PI * 2, r = j / M, k = r < 1 ? r : 1, bow = Math.cos(a) ** 2 * k * k * .010; return [D * (1 - k ** 5) ** .5 * .8 + (1 - k * k) * .006 - bow, se(Math.sin(a), .46) * B * k, se(Math.cos(a), .46) * A * k]; };
  for (const s of [1, -1]) { const o = pos.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const J = j === 0 ? .001 : (j / M) ** .7 * M, p = at(i, J), u = at(i + .05, J), v = at(i, Math.min(M, J + .02)), w = at(i, Math.max(0, J - .02)); const e = [u[0] - p[0], u[1] - p[1], u[2] - p[2]], f = [v[0] - w[0], v[1] - w[1], v[2] - w[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; if (n[0] < 0 || l < 1e-12) n = n.map(q => -q); if (j < 1) { n = [1, 0, 0]; l = 1; } const bow2 = (j / M) ** 2 * 0; pos.push(s * (p[0] + .002) + bow2, p[1], p[2]); nor.push(s * n[0] / l, n[1] / l, n[2] / l); info.push(0, 0, j > M - 3 ? 120 : 0, 255); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; s > 0 ? ix.push(a, b, d, a, d, c) : ix.push(a, d, b, a, c, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('info', new THREE.BufferAttribute(new Float32Array(info), 4)); g.setIndex(ix); g.setDrawRange(0, ix.length); return { full: g, meta: { tone: undefined }, size: 1, box: [-D, -B, -A, D, B, A] };
}
let SWATCH = null;
export const STILL = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, vy: 0, ground: true, sliding: false, reload: null, melee: null, emote: null, swap: 0, ads: 0, sprint: false, lastShot: -99 }, C = new THREE.Vector3();

export class Preview {
  constructor(P) { this.P = P; this.cache = new Map(); this.jobs = []; this.live = new Map(); this.guns = new Map(); this.frames = new Map(); this.people = new Map(); this.t = 0; this.gate = null; }
  /** Skins whose shader is still being built are drawn a moment later instead of freezing the page. */
  _ok(s, first) { return !s || s === 'stock' || !this.gate || this.gate(s, first); }
  _all(s) { const l = s.head || s.body, a = s.white || this._ok(s.skin), b = this._ok(s.holdSkin), c = !l || birdReady(dressOf(l)); return a && b && c; }
  _snap(sc, cam, x, w, h, t, sun, ss = 2) { const G0 = [G.uTime.value, G.uSun.value.clone(), G.uRes.value.clone(), G.uExposure.value]; G.uTime.value = t; G.uSun.value.set(...sun).normalize(); G.uRes.value.set(w * ss, h * ss); G.uExposure.value = .80; if (x.live) this.P.show(sc, cam, x.x, x.y, w, h, x.clear); else this.P.snap(sc, cam, x, w, h, ss); G.uTime.value = G0[0]; G.uSun.value.copy(G0[1]); G.uRes.value.copy(G0[2]); G.uExposure.value = G0[3]; }

  // ---- weapons
  _gun(id, skin, mods = '') {
    const k = id + ':' + skin + ':' + mods; let g = this.guns.get(k); if (g) { this.guns.delete(k); this.guns.set(k, g); return g; } const M = id === 'swatch' ? SWATCH || (SWATCH = swatch()) : model(id, mods), sc = new THREE.Scene(), m = gunMaterial(skin, false, M.meta.tone); m.uniforms.uSize.value = M.size; const q = new THREE.Mesh(M.full, m); if (id === 'swatch') m.side = THREE.DoubleSide; q.frustumCulled = false; sc.add(q); if (M.glass) { const l = lensMaterial(false); l.uniforms.uSize.value = M.size; const e = new THREE.Mesh(M.glass, l); e.frustumCulled = false; sc.add(e); }
    if (!M.box) { const a = M.full.attributes.position, r = M.full.drawRange, ix = M.full.index, b = M.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = r.start; i < r.start + r.count; i++) { const v = ix.getX(i), p = [a.getX(v), a.getY(v), a.getZ(v)]; for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], p[c]); b[c + 3] = Math.max(b[c + 3], p[c]); } } }
    const b = M.box, s = M.size; g = { sc, m, len: (b[5] - b[2]) * s, hgt: (b[4] - b[1]) * s, c: [(b[0] + b[3]) / 2 * s, (b[1] + b[4]) / 2 * s, (b[2] + b[5]) / 2 * s], cam: new THREE.PerspectiveCamera(20, 1, .01, 50) }; this.guns.set(k, g); if (this.guns.size > 14) { const [f, v] = this.guns.entries().next().value; v.m.dispose(); this.guns.delete(f); } return g;
  }
  _drawGun(x, w, h, id, skin, o) {
    const g = this._gun(id, skin, o.mods), { yaw = .02, pitch = .05, zoom = 1, t = 3.3, roll = 0 } = o, T = Math.tan(PI / 18), cs = Math.abs(Math.cos(yaw)), W = g.len * cs + .08 * Math.abs(Math.sin(yaw)), cr = Math.abs(Math.cos(roll)), sr = Math.abs(Math.sin(roll)), bw = W * cr + g.hgt * sr, bh = g.hgt * cr + W * sr, d0 = Math.max(bw * .5 / T / (w / h) * 1.10, bh * .5 / T * 1.14) / zoom + g.len * .5 * Math.abs(Math.sin(yaw)), a = PI / 2 - yaw, cam = g.cam; let d = d0; C.set(...g.c); const F = o.focus && model(id).meta.box; if (F) { const k = F[2][2] - F[0][1]; C.set(0, (F[2][2] - k * .62) / 100, -(F[0][2] + F[1][2]) / 200); d = Math.max(k * 1.5, 11) / 100 * .5 / T * 1.1; } cam.position.set(C.x + Math.sin(a) * Math.cos(pitch) * d, C.y + Math.sin(pitch) * d, C.z + Math.cos(a) * Math.cos(pitch) * d); cam.up.set(0, 1, 0); cam.lookAt(C); if (roll) cam.rotateZ(roll); const S = [.55, .75, .45], u = g.m.uniforms; u.uEyeG.value.copy(cam.position); u.uSunG.value.set(...S).normalize(); this._snap(g.sc, cam, x, w, h, t, S, o.ss);
  }
  // ---- lethals
  _drawLethal(x, w, h, id, o) {
    const k = 'L' + id; let g = this.guns.get(k); if (!g) { const sc = new THREE.Scene(), m = lethalMat({ value: STUDIO }), q = new THREE.Mesh(lethalGeo(id), m); q.frustumCulled = false; sc.add(q); const b = q.geometry.boundingBox; g = { sc, m, q, c: b.getCenter(new THREE.Vector3()), r: b.getSize(new THREE.Vector3()).length() / 2, cam: new THREE.PerspectiveCamera(20, 1, .01, 60) }; this.guns.set(k, g); }
    const { yaw = .5, pitch = .18, zoom = 1, t = 3.3, roll = .16 } = o, d = g.r / Math.tan(PI / 18) * 1.02 / zoom, cam = g.cam; C.copy(g.c); cam.aspect = w / h; cam.up.set(0, 1, 0); cam.position.set(C.x + Math.sin(yaw) * Math.cos(pitch) * d, C.y + Math.sin(pitch) * d, C.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(C); cam.rotateZ(roll); cam.updateProjectionMatrix(); this._snap(g.sc, cam, x, w, h, t, [Math.sin(yaw) * .5 + .45, .75, Math.cos(yaw) * .6], o.ss);
  }
  // ---- chickens
  _person(look, num) { const k = look.join() + num; let c = this.people.get(k); if (c) return c; c = new Character(look, num, { outline: false, shadow: false }); c.sc = new THREE.Scene(); c.sc.add(c.group); c.cam = new THREE.PerspectiveCamera(26, 1, .05, 60); this.people.set(k, c); if (this.people.size > 14) { const [f, v] = this.people.entries().next().value; v.dispose(); this.people.delete(f); } return c; }
  /** Where the camera has to stand so that nothing of this bird is cut off: hats, wings, tails, the gun. 'spin' leaves room for a full turn. */
  _frame(c, look, o, s, gun, view, py, asp) {
    const spin = o.fit === 'spin', key = [look.join(), gun, o.mods || '', spin ? 's' : view, py, s.emote ? s.emote.k : ''].join(); let q = this.frames.get(key); const kept = spin && ICONS.spin && ICONS.spin[dressOf(look)]; if (!q && kept) { q = kept[c.gm && this._long(gun) ? 1 : 0]; this.frames.set(key, q); } if (!q) {
      const N = 96, D = 7, el = this.fcv || (this.fcv = document.createElement('canvas')), k = Math.tan(13 * PI / 180) * D; el.width = el.height = N; const x = this.fcx || (this.fcx = el.getContext('2d', { willReadFrequently: true })); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const v of spin ? [0, .8, 1.57, 2.4, 3.9, 4.7, 5.5] : [view]) { const ya = v + PI; c.cam.position.set(Math.sin(ya) * Math.cos(py) * D, 1 + Math.sin(py) * D, Math.cos(ya) * Math.cos(py) * D); c.cam.lookAt(0, 1, 0); this._snap(c.sc, c.cam, x, N, N, 3, [0, 1, 0], 1); const d = x.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) if (d[i * 4 + 3] > 30) { const a = (i % N + .5) / N * 2 - 1, b = 1 - ((i / N | 0) + .5) / N * 2; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); } }
      if (x1 < x0) return { ox: 0, oy: .95, hx: .8, hy: 1 }; if (spin) { x1 = Math.max(x1, -x0); x0 = -x1; } q = { ox: (x0 + x1) / 2 * k, oy: 1 + (y0 + y1) / 2 * k, hx: (x1 - x0) / 2 * k, hy: (y1 - y0) / 2 * k }; this.frames.set(key, q);
    }
    const T = Math.tan(13 * PI / 180); return { ...q, dist: Math.max(q.hy / T, q.hx / T / asp) * (o.room || 1.06) + .35 };
  }
  _long(id) { try { return this._gun(id, 'stock').len > 1.02; } catch { return false; } }
  _drawPerson(x, w, h, look, o) {
    const { num = 7, gun = null, skin = 'stock', mods = '', view = .45, dist = 4.9, cy = .95, py = .12, emote = 8, t = 3, warm = 40, step = 1 / 30, a = {} } = o, c = this._person(look, num), s = { ...STILL, ...a, emote: gun && emote === 8 ? null : { k: emote, t: 0 } }; c.setGun(gun || 'knife', gun ? skin : 'stock', gun ? mods || '' : ''); for (let i = 0; i < warm; i++) c.pose(s, WEAPONS[gun || 'knife'], step, t - (warm - i - 1) * step); if (!gun) c.gun.visible = false; const ya = view + PI, cam = c.cam, F = o.fit ? this._frame(c, look, o, s, gun, view, py, w / h) : null, Z = F ? F.dist : dist, Y = F ? F.oy : cy, ox = F ? F.ox * Math.cos(ya) : 0, oz = F ? -F.ox * Math.sin(ya) : 0; cam.position.set(ox + Math.sin(ya) * Math.cos(py) * Z, Y + Math.sin(py) * Z, oz + Math.cos(ya) * Math.cos(py) * Z); cam.lookAt(ox, Y, oz); this._snap(c.sc, cam, x, w, h, t, [Math.sin(ya) * .5 + .35, .72, Math.cos(ya) * .7], o.ss);
  }

  // ---- still pictures: put(canvas, spec) fills the canvas now if it is known, or within the next few frames
  /** spec: { gun, skin, white } or { head: look } or { body: look }, plus w, h and view options. */
  has(spec) { return this.cache.has(JSON.stringify(spec)) || !spec.mods && !spec.part && here(spec); }
  put(el, spec) {
    const w = spec.w || 160, h = spec.h || 80; if (el.width !== w || el.height !== h) { el.width = w; el.height = h; } const k = JSON.stringify(spec); if (el._pv === k && el._ok) return el; el._pv = k; el._ok = 0; const c = this.cache.get(k); if (c) { const x = el.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(c, 0, 0); el._ok = 1; return el; } const live = () => { if (!this.jobs.some(j => j.el === el && j.k === k)) this.jobs.push({ el, k, spec, w, h }); }; if (spec.mods || spec.part || !icon(el, spec, w, h, k, live)) live(); return el;
  }
  _make({ spec: s, w, h }) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (s.gun) { this._drawGun(x, w, h, s.gun, s.skin || 'stock', s); if (s.white) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; const k = h < 60 ? .9 : .6; for (const [i, j] of [[k, 0], [-k, 0], [0, k], [0, -k]]) x.drawImage(c, i, j); } } else if (s.lethal) { this._drawLethal(x, w, h, s.lethal, s); if (s.white) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; } } else if (s.head) this._drawPerson(x, w, h, s.head, { dist: s.dist || 2.2, cy: s.cy || 1.64, py: .04, view: .32, num: s.num, warm: 30 }); else this._drawPerson(x, w, h, s.body, { ...s, gun: s.hold, skin: s.holdSkin }); return c;
  }
  // ---- live pictures
  /** Keep drawing into a canvas until it leaves the page. o: { gun, skin } or { body: look, hold, emote }, spin, drag. */
  watch(el, o) { const old = this.live.get(el), q = Object.assign(old || { yaw: o.gun || o.lethal ? .5 : .45, vy: 0, pitch: .10, t0: this.t }, o); this.live.set(el, q); if (old) return q; if (o.drag !== false) { el.style.touchAction = 'none'; let d = null; el.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY]; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } }); el.addEventListener('pointermove', e => { if (!d) return; q.yaw += (e.clientX - d[0]) * .011 * (q.gun ? 1 : -1); q.pitch = Math.max(-.7, Math.min(.9, q.pitch + (e.clientY - d[1]) * .006)); q.hold2 = 1.6; d = [e.clientX, e.clientY]; }); const up = () => { d = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); } return q; }
  stop(el) { this.live.delete(el); }
  /** Pictures on the screen go before the ones that are only being prepared. */
  _seen(el) { if (!el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }
  /** Copying a picture off the graphics chip waits for everything it was told before. In a match, only do that when it has caught up. */
  _idle() {
    const g = this.P.r.getContext(); if (!this.fence) { this.fence = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); return false; } const q = g.getSyncParameter(this.fence, g.SYNC_STATUS); if (q === null) this.fence = null; if (q !== g.SIGNALED) return false; g.deleteSync(this.fence); this.fence = null; return true;
  }
  /** Once a frame, before the arena is drawn. */
  tick(dt) {
    this.t += dt; const t0 = performance.now(); const J = this.jobs, late = []; let n = J.length, seen = n; if (n && this.inMatch && !this._idle()) n = 0; while (n-- > 0 && performance.now() - t0 < (seen < J.length ? 13 : 7)) { seen = J.findIndex(j => this._seen(j.el)); if (seen < 0) seen = J.length; const j = J.splice(seen < J.length ? seen : 0, 1)[0]; if (j.el._pv !== j.k) continue; if (!this._all(j.spec)) { late.push(j); continue; } let c = this.cache.get(j.k); if (!c) { c = this._make(j); this.cache.set(j.k, c); if (this.cache.size > 90) this.cache.delete(this.cache.keys().next().value); } const x = j.el.getContext('2d'); x.clearRect(0, 0, j.w, j.h); x.drawImage(c, 0, 0); j.el._ok = 1; if (this.inMatch) break; } J.push(...late);
    const on = []; for (const [el, q] of this.live) { if (!el.isConnected) { this.live.delete(el); continue; } if (el.clientWidth && el.clientHeight && (!el.checkVisibility || el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }))) on.push([el, q]); }
    let top = on[on.length - 1]; if (top && top[0].classList.contains('mate')) top = on.find(q => q[0].classList.contains('hero') && !q[0].classList.contains('mate')) || top; this.side = []; const room = top && top[0].closest('.lucky,.cele,#wins,#menu'); this.main = null;
    for (const [el, q] of on) {
      if (el.closest('.lucky,.cele,#wins,#menu') !== room) continue; const main = el === top[0]; q.lag = (q.lag || 0) + dt; q.hold2 = Math.max(0, (q.hold2 || 0) - dt); if (q.spin !== false && !q.hold2) { q.sw = (q.sw || 0) + dt; q.yaw = q.gun === 'swatch' ? damp(q.yaw, .34 * Math.sin(q.sw * .7), 3, dt) : q.yaw + dt * (q.speed ?? .45); q.pitch = damp(q.pitch, .10, 2, dt); }
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5), w = Math.max(2, Math.round(el.clientWidth * dpr)), h = Math.max(2, Math.round(el.clientHeight * dpr)); if (el.width !== w || el.height !== h) { el.width = w; el.height = h; el._ic = ''; }
      // until the shader of what is shown has been built, its stored picture stands in
      const ready = q.lethal ? true : q.gun ? this._ok(q.skin, true) : birdReady(dressOf(q.body), false, true); if (!ready) { const k = 'ic' + (q.gun ? q.gun + q.skin : q.body.join()); if (el._ic !== k) { el._ic = el._pv = k; el.getContext('2d').clearRect(0, 0, w, h); icon(el, q.gun ? { gun: q.gun, skin: q.skin, zoom: .9 } : { body: q.body, hold: 'warden', fit: 1 }, w, h, k, () => {}); } continue; }
      if (main) { this.main = { el, q, home: el.classList.contains('hero') }; continue; } if (el.classList.contains('mate')) { this.side.push({ el, q }); continue; } if (q.seen && q.lag < .066) continue; this._live(el.getContext('2d'), w, h, q);
    }
  }
  /** Draw the one that matters straight onto the screen. The canvas is over the whole page (home) or fills the panel. */
  paint() { const M = this.main; if (M.home) for (const s of this.side) this._paint(s, true); this._paint(M, M.home); }
  _paint({ el, q }, home) {
    const P = this.P; if (el._ic || el._ic === undefined || el._cp) { el._ic = null; el._cp = 0; el._pv = null; el.getContext('2d').clearRect(0, 0, el.width, el.height); }
    if (!home) { P.fitTo(el.width, el.height); this._live({ live: 1, x: 0, y: 0, clear: true }, el.width, el.height, q); return; } const r = el.getBoundingClientRect(), k = P.W / P.canvas.clientWidth; this._live({ live: 1, x: Math.round(r.left * k), y: Math.round(P.H - r.bottom * k), clear: false }, Math.max(2, Math.round(r.width * k)), Math.max(2, Math.round(r.height * k)), q);
  }
  /** The same into its own canvas, for a small window over a running match. */
  copy() { const { el, q } = this.main; if (q.seen && q.lag < .066) return; el._ic = el._pv = null; el._cp = 1; this._live(el.getContext('2d'), el.width, el.height, q); }
  _live(x, w, h, q) {
    const z = (q.zoom || 1) * (q.pop ? sat((this.t - q.t0) * 4) * .3 + .7 : 1), hs = this._ok(q.holdSkin) ? q.holdSkin : 'stock', id = q.gun || q.lethal ? 1 : JSON.stringify([q.body, q.hold, q.mods]), ss = x.live ? 1 : 1.6;
    if (q.lethal) this._drawLethal(x, w, h, q.lethal, { yaw: q.yaw, pitch: q.pitch, t: this.t + 3, zoom: z, ss }); else if (q.gun) this._drawGun(x, w, h, q.gun, q.skin || 'stock', { mods: q.mods, yaw: q.yaw, pitch: q.pitch, t: this.t + 3, zoom: z, ss });
    else this._drawPerson(x, w, h, q.body, { num: q.num, mods: q.mods, gun: q.hold, skin: hs, emote: q.emote ?? 8, view: q.yaw, py: q.pitch, t: this.t + 3 + (q.late || 0), dist: q.dist || 5.5, cy: q.cy ?? 1.08, fit: q.fit, room: q.room, ...(q.seen === id ? { warm: 1, step: Math.min(.05, q.lag) } : {}), ss }); q.seen = id; q.lag = 0;
  }
}
