// Plays a tape back: puts every bird, flag, ship and rocket where it was at any moment, lets the picture draw it, and looks at
// it over somebody's shoulder, through their eyes, or from a camera that flies wherever you like.
import { Sim } from './sim.js';
import { Item, KEEP, NUMS, INTS, K1, isBird, isGun } from './tape.js';
import { clamp, damp, dirFrom, lerp, sat, wrapPi } from '../util.js';

const WHOLE = new Set(['look', 'tag', 'load', 'c', 'c0']), SLIDE = new Set(['x', 'y', 'z', 'yaw', 'pitch', 'roll', 't', 'aim', 'tilt', 'kick', 'vx', 'vy', 'vz']), TURN = new Set(['yaw', 'aim']), PLACE = new Set(['x', 'y', 'z']), V = { x: 0, y: 0, z: 0 };
export const CAMS = ['follow', 'eyes', 'fly'], RATES = [.25, .5, 1, 2, 4, 8];
/** Smoothly through four points in time. */
const curve = (a, b, c, d, u) => b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));

export class Reel {
  /** on: { kill(event), end() } */
  constructor(tape, ses, on = {}) {
    this.tape = tape; this.ses = ses; this.view = ses.view; this.F = tape.frames; this.on = on; this.t = this.F[0].t; this.i = -1; this.rate = 1; this.play = true; this.cam = 'follow'; this.off = { yaw: 0, pitch: 0 }; this.zoom = 1; this.pos = { x: 0, y: 6, z: 0, yaw: 0, pitch: -.2, vx: 0, vy: 0, vz: 0 }; this.move = { x: 0, y: 0, z: 0, fast: false }; this.tw = []; this.back = false; this.long = this.F[this.F.length - 1].t; this.start = this.F[0].t; this.real = 0; this.mine = null; this.smoke = 0; this.calm = 0;
    const s = this.sim = new Sim(ses.S.world, { mode: tape.mode, seed: 1, host: false }); s.ev.length = 0; for (const q of tape.of.values()) { q.live = null; q.fix = false; }
    this.poses = []; this._link(tape.root, s); if (tape.rules && s.rules) this._link(tape.rules, s.rules); if (tape.haz && s.haz) this._link(tape.haz, s.haz); this.game = tape.air ? { flying: false, jets: [], all: [], pilots: [], over: null, chase: true, me: null, k: 1, kr: 0 } : {}; if (tape.air) this._link(tape.air, this.game);
    this.people = []; for (const q of tape.slots) { const a = q.src; if (q.kind === 'jet') { q.fix = true; q.live = { id: a.id, name: a.name, jet: 1, me: a.me, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, ry: 0, rp: 0, vx: 0, vy: 0, vz: 0, sp: 150, hp: 100, burn: .5, c: a.c, seed: a.seed, st: 'gone', thr: .8 }; } else { const b = q.live = s.add({ id: a.id, name: a.name, kind: 'net', team: a.team, look: a.look, tag: a.tag, load: a.load }); b.human = a.human; b.bot = a.kind === 'bot'; q.fix = true; } this.people.push(q); } s.actors.clear(); s.ev.length = 0;
    this.eye = { id: '_eye', team: tape.me ? tape.me.team : 0, alive: false, hp: 100, max: 100, mods: { magnet: 1 }, look: null, x: 0, y: 0, z: 0, flag: -1 }; this.game.cam = (c, dt) => this._cam(c); this._read(); const M = this.people.find(q => q.src === tape.me); this.who = M ? M.live : (this.people[0] || {}).live || null; this.restore(0, true); if (tape.air && this.game.me) this.who = this.game.me; if (!this._there(this.who)) this.next(1);
  }
  /** Tie a thing on the tape to the one of the fresh match, and the parts that were there from the first moment with it. */
  _link(q, o) { q.live = o; q.fix = true; if (o && o.set && o.m) this.poses.push(o); const D = this.F[0].D; for (let i = 0; i < D.length; i += 3) if (D[i] === q) { const k = D[i + 1], v = D[i + 2]; if (v instanceof Item && o[k] && typeof o[k] === 'object' && !(o[k] instanceof Item)) this._link(v, o[k]); else if (Array.isArray(v) && Array.isArray(o[k]) && o[k].length === v.length && ['flags', 'pts', 'gates', 'ships', 'guns'].includes(k)) v.forEach((w, j) => { if (w instanceof Item && o[k][j]) this._link(w, o[k][j]); }); } }
  /** Once through the whole tape: complete snapshots to jump to, what broke when, and who fell when. */
  _read() {
    const F = this.F, all = new Map(); this.snaps = []; this.kills = []; this.glass = []; let next = 0; const T = this.tape, roots = [T.root, T.rules, T.haz, T.air].filter(Boolean);
    for (let i = 0; i < F.length; i++) {
      const D = F[i].D; for (let k = 0; k < D.length; k += 3) { let d = all.get(D[k]); if (!d) all.set(D[k], d = {}); d[D[k + 1]] = D[k + 2]; } for (const e of F[i].E) if (e.t === 'kill' || e.t === 'feed') this.kills.push({ t: F[i].t, by: e.by ? e.by.id : null, on: e.on.id, e }); else if (e.t === 'glass') this.glass.push({ t: F[i].t, i: e.i });
      if (F[i].t >= next || !i) { next = F[i].t + KEEP; const keep = new Set(), go = q => { if (keep.has(q)) return; keep.add(q); const d = all.get(q); if (d) for (const k in d) { const v = d[k]; if (v instanceof Item) go(v); else if (Array.isArray(v) && v.length && v.some(w => w instanceof Item)) for (const w of v) if (w instanceof Item) go(w); } }; for (const q of roots) go(q); for (const q of T.slots) if (q.kind === 'bird') go(q); this.snaps.push([i, [...keep].filter(q => all.has(q)).map(q => [q, { ...all.get(q) }])]); }
    }
  }

  // ------------------------------------------------------------------------------------------------ putting things in place
  _live(q) { if (!q.live) { const C = q.src.constructor; q.live = C && C !== Object ? new C() : {}; if (q.live.set && q.live.m) this.loose = true; q.live._q = q; } return q.live; }
  _out(v) { return v instanceof Item ? this._live(v) : v; }
  _put(q, k, v) {
    if (k === 'here' && q === this.tape.root) { const A = this.sim.actors; A.clear(); for (const b of v) A.set(b.live.id, b.live); return; } if (k === 'mine' && q === this.tape.air) { this.mine = v ? v.live : null; return; } if (k === 'jets' && q === this.tape.air) k = 'all'; const o = this._live(q);
    if (Array.isArray(v) && !WHOLE.has(k)) { const L = Array.isArray(o[k]) ? o[k] : o[k] = []; L.length = v.length; for (let i = 0; i < v.length; i++) L[i] = this._out(v[i]); } else o[k] = this._out(v);
  }
  _step(i) { const D = this.F[i].D; for (let k = 0; k < D.length; k += 3) this._put(D[k], D[k + 1], D[k + 2]); this.i = i; }
  /** Everything as it was at picture i. fresh: also make new copies of whatever came and went, so its bursts and sounds can happen again. */
  restore(i, fresh) {
    if (fresh) for (const q of this.tape.of.values()) if (!q.fix) q.live = null; let n = 0; while (n + 1 < this.snaps.length && this.snaps[n + 1][0] <= i) n++; const [at, all] = this.snaps[n]; for (const [q, d] of all) { if (q.fix || q.live) { const o = this._live(q); for (const k in q.cur) if (!(k in d) && k !== 'here' && k !== 'mine') o[k] = undefined; } for (const k in d) this._put(q, k, d[k]); } this.i = at; while (this.i < i) this._step(this.i + 1); this._ahead();
  }
  /** What will have moved by the next picture. */
  _ahead() { const N = this.F[this.i + 1], T = this.tw; T.length = 0; if (!N) return; const D = N.D; for (let k = 0; k < D.length; k += 3) { const v = D[k + 2], key = D[k + 1], q = D[k]; if (typeof v !== 'number' || !SLIDE.has(key) || q.kind === 'shot' || !q.live) continue; const a = q.live[key]; if (typeof a !== 'number' || key === 't' && (v < a || v - a > 1) || PLACE.has(key) && Math.abs(v - a) > 24) continue; T.push(q.live, key, a, TURN.has(key) ? wrapPi(v - a) : v - a); } }
  index(t) { let a = 0, b = this.F.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (this.F[m].t <= t) a = m; else b = m - 1; } return a; }
  /** Between two pictures: glide. */
  _pose() {
    const F = this.F, i = this.i, A = F[i], B = F[Math.min(i + 1, F.length - 1)], P = F[Math.max(0, i - 1)], N = F[Math.min(i + 2, F.length - 1)], u = B === A ? 0 : clamp((this.t - A.t) / (B.t - A.t), 0, 1), s = this.sim, T = this.tw; s.time = lerp(A.st, B.st, u); s.left = lerp(A.left, B.left, u); for (let k = 0; k < T.length; k += 4) T[k][T[k + 1]] = T[k + 2] + T[k + 3] * u; for (const p of this.poses) p.set();
    const S = this.tape.slots, Pf = P.F, Af = A.F, Bf = B.F, Nf = N.F, dt = Math.max(.001, B.t - A.t); for (let n = 0; n < S.length; n++) {
      const a = S[n].live, o = n * NUMS, q = n * INTS; if (o >= Af.length) continue; const has = o < Bf.length, far = !has || Math.abs(Bf[o] - Af[o]) + Math.abs(Bf[o + 1] - Af[o + 1]) + Math.abs(Bf[o + 2] - Af[o + 2]) > (a.jet ? 60 : 5), Q = far ? Af : Bf, p = o < Pf.length && Math.abs(Pf[o] - Af[o]) + Math.abs(Pf[o + 1] - Af[o + 1]) + Math.abs(Pf[o + 2] - Af[o + 2]) < (a.jet ? 60 : 5) ? Pf : Af, z = o < Nf.length && Math.abs(Nf[o] - Q[o]) + Math.abs(Nf[o + 1] - Q[o + 1]) + Math.abs(Nf[o + 2] - Q[o + 2]) < (a.jet ? 60 : 5) ? Nf : Q;
      a.x = curve(p[o], Af[o], Q[o], z[o], u); a.y = curve(p[o + 1], Af[o + 1], Q[o + 1], z[o + 1], u); a.z = curve(p[o + 2], Af[o + 2], Q[o + 2], z[o + 2], u); const y = Af[o + 3], y1 = wrapPi(Q[o + 3] - y); a.yaw = wrapPi(y + curve(wrapPi(p[o + 3] - y), 0, y1, y1 + wrapPi(z[o + 3] - Q[o + 3]), u)); a.pitch = curve(p[o + 4], Af[o + 4], Q[o + 4], z[o + 4], u);
      if (a.jet) { a.roll = Af[o + 5] + wrapPi(Q[o + 5] - Af[o + 5]) * u; if (!far && has) { a.vx = (Bf[o] - Af[o]) / dt; a.vy = (Bf[o + 1] - Af[o + 1]) / dt; a.vz = (Bf[o + 2] - Af[o + 2]) / dt; a.sp = Math.hypot(a.vx, a.vy, a.vz) || 1; a.ry = y1 / dt; a.rp = (Bf[o + 4] - Af[o + 4]) / dt; } continue; }
      a.dist = lerp(Af[o + 5], Q[o + 5], u); const I = A.I, J = far ? I : B.I, g = k => (I[q + k] + (J[q + k] - I[q + k]) * u) * K1; a.vx = g(0); a.vy = g(1); a.vz = g(2); a.eye = g(3); a.step = g(4); a.ads = g(5); a.rp = g(6) * .1; a.ry = g(7) * .1;
    }
    const R = s.rules; if (R) for (const L of [R.darts, R.balls]) if (L) for (const o of L) { const q = o && o._q; if (!q || q.at === undefined) continue; const c = q.cur, w = Math.max(0, this.t - q.at); o.x = c.x + c.vx * w; o.y = c.y + c.vy * w - q.g * w * w / 2; o.z = c.z + c.vz * w; o.vy = c.vy - q.g * w; o.t = c.t + w; }
  }

  // ------------------------------------------------------------------------------------------------------------- events
  /** An event again, with the birds and things of this match in it instead of those of the old one. */
  _ev(v, d = 0) {
    if (v === null || typeof v !== 'object' || d > 4 || isGun(v) || ArrayBuffer.isView(v)) return v; const q = this.tape.of.get(v); if (q) { if (q.live) return q.live; if (q.kind === 'bird' || q.kind === 'jet') return v; } if (v.actors || isBird(v)) return v; if (Array.isArray(v)) return v.map(w => this._ev(w, d + 1)); if (v.constructor && v.constructor !== Object) return v; const o = {}; for (const k in v) o[k] = this._ev(v[k], d + 1); return o;
  }
  _fire(i) {
    const V0 = this.view; for (const e of this.F[i].E) { if (e.t === 'jet') { if (V0.jets) { V0.jets[e.k](V0.fx, ...e.a); const c = V0.cam, [x, y, z] = typeof e.a[0] === 'object' ? [e.a[0].x, e.a[0].y, e.a[0].z] : e.a; if (e.k === 'boom') V0.snd.at('jboom' + (Math.random() * 3 | 0), x, y, z, { v: 1.6, ref: 60, max: 900, thru: true, echo: 1, d: Math.min(1.2, Math.hypot(x - c.x, y - c.y, z - c.z) / 340) }); else if (e.k === 'tracer' && V0.snd.once('jgun', .05)) V0.snd.at('jgun' + (Math.random() * 3 | 0), x, y, z, { v: 1, ref: 40, max: 500, thru: true }); } continue; } const q = this._ev(e); if (e.t === 'kill' || e.t === 'feed') { if (this.on.kill) this.on.kill(q); if (e.t === 'feed') continue; } V0.event(q); }
  }
  /** Bodies, stains, smoke and dropped guns belong to one run through a moment: away with them. */
  _wipe() { this.view.event({ t: 'round' }); if (this.view.legion) this.view.legion.wipe(); if (this.view.jets) this.view.jets.tr.clear(); }
  /** The glass and the walls that stood or lay there at this moment. */
  _settle() { const G = this.view.S.W.glass, t = this.F[this.i].t; let n = 0; while (n < this.glass.length && this.glass[n].t <= t) n++; if (G && (n !== this.panes || !this.back)) G.broken(this.glass.slice(0, n).map(q => q.i)); this.panes = n; if (!this.back) for (const b of this.sim.barriers) this.view.fx.wall(b, true); }

  // --------------------------------------------------------------------------------------------------------- the controls
  seek(t) { this.t = clamp(t, this.start, this.long); this.back = false; this._wipe(); this.restore(this.index(this.t), true); this._settle(); this.jump = 1; if (this.t >= this.long) this.play = false; }
  /** Those who can be watched right now. */
  crowd() { const L = [...this.sim.actors.values()].filter(a => !a.inMenu && !(this.tape.air && !a.alive)); if (this.tape.air) { if (this.mine) L.push(this.mine); for (const j of this.game.all) if (j.st !== 'gone' && j !== this.mine) L.push(j); } return L; }
  _there(a) { return !!a && (a.jet ? a === this.mine || this.game.all && this.game.all.includes(a) : this.sim.actors.has(a.id) && (!this.tape.air || a.alive && !a.inMenu)); }
  watch(a) { if (!a) return; this.who = a; this.off.yaw = this.off.pitch = 0; this.jump = 1; if (this.cam === 'fly') this.cam = 'follow'; }
  next(d) { const L = this.crowd(); if (!L.length) return; const i = L.indexOf(this.who); this.watch(L[((i < 0 ? (d > 0 ? 0 : -1) : i + d) + L.length) % L.length]); }
  set(cam) { if (cam === this.cam) return; const c = this.view.cam, p = this.pos; if (cam === 'fly') Object.assign(p, { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, vx: 0, vy: 0, vz: 0 }); this.cam = cam; this.off.yaw = this.off.pitch = 0; this.jump = 1; }
  /** Turn the camera by hand. */
  look(x, y) { const k = .0028; if (this.cam === 'fly') { const p = this.pos; p.yaw -= x * k; p.pitch = clamp(p.pitch - y * k, -1.5, 1.5); } else { this.off.yaw -= x * k * 1.5; this.off.pitch = clamp(this.off.pitch - y * k, -1.1, .8); } }

  // ------------------------------------------------------------------------------------------------------------ each frame
  frame(dt) {
    this.real = dt; const d = this.play ? dt * this.rate : 0, V0 = this.view; if (d > 0) {
      if (this.back) { this.back = false; this._wipe(); this.restore(this.i, true); this._settle(); } this.t = Math.min(this.long, this.t + d); let moved = 0; while (this.i + 1 < this.F.length && this.F[this.i + 1].t <= this.t) { this._step(this.i + 1); moved = 1; this._birds(); this._fire(this.i); } if (moved) this._ahead(); if (this.t >= this.long) { this.play = false; if (this.on.end) this.on.end(); }
    } else if (d < 0) { if (!this.back) { this.back = true; this._wipe(); this.panes = -1; } this.t = Math.max(this.start, this.t + d); this.restore(this.index(this.t)); this._settle(); if (this.t <= this.start) { this.play = false; this.rate = 1; if (this.on.end) this.on.end(); } }
    this._pose(); if (!this._there(this.who) && this.cam !== 'fly') this._lostSight(dt); else this.calm = 0; const a = this.who, eyes = this.cam === 'eyes' && a && !a.jet && a.alive && this._there(a), g = this.game; if (this.tape.air) { const pit = this.cam === 'eyes' && a && a.jet && this._there(a); g.chase = !pit; g.flying = pit || V0.cam.y > 30; g.over = null; g.me = pit ? a : this.mine || { st: 'gone', hp: 100, thr: 1, ry: 0, rp: 0, roll: 0, pitch: 0 }; g.jets = g.all.filter(j => j.st !== 'gone' && !(pit && j === a)); if (this.mine && this.mine !== a || this.mine && !pit) g.jets.push(this.mine); this._burn(d); }
    this.fp = eyes ? a : null; const f = Math.min(.1, Math.abs(d)); V0.frame(f, 1, { mode: eyes ? 'play' : 'spec', me: eyes ? a : this.eye, spec: null, air: this.game });
  }
  /** Straight to the exact places of a picture, for the events that happen in it. */
  _birds() { const A = this.F[this.i], S = this.tape.slots; for (let n = 0; n < S.length; n++) { const o = n * NUMS, a = S[n].live; if (o >= A.F.length || a.jet) continue; a.x = A.F[o]; a.y = A.F[o + 1]; a.z = A.F[o + 2]; a.yaw = A.F[o + 3]; a.pitch = A.F[o + 4]; const q = n * INTS; a.vx = A.I[q] * K1; a.vy = A.I[q + 1] * K1; a.vz = A.I[q + 2] * K1; a.eye = A.I[q + 3] * K1; } this.sim.time = A.st; }
  /** Whoever was watched has left: wait a moment, then look at somebody else. */
  _lostSight(dt) { this.calm += dt; if (this.calm < 1.4) return; this.calm = 0; const a = this.who; if (a && a.jet) { const b = this.crowd().find(q => !q.jet && (a.me ? q.id === (this.tape.me || {}).id : q.name === a.name)); if (b) { this.watch(b); return; } } else if (a && this.tape.air) { const own = this.tape.me && a.id === this.tape.me.id, b = this.crowd().find(q => q.jet && (own ? q === this.mine : q.name === a.name)); if (b) { this.watch(b); return; } } this.next(1); }
  _burn(d) { if (d <= 0 || !this.view.jets) return; if ((this.smoke -= d) > 0) return; this.smoke = .07; for (const j of this.game.jets) if (j.hp < 45 || j.st === 'dying') this.view.jets.spark(j, this.view.fx, j.st === 'dying' ? 2 : 3); }

  // -------------------------------------------------------------------------------------------------------------- cameras
  _cam(c) {
    const dt = this.real, V0 = this.view, a = this.who; V0.lines = damp(V0.lines, 0, 8, dt); c.roll = 0;
    if (this.cam === 'fly') { const p = this.pos, m = this.move, sp = (m.fast ? 34 : 11) * this.zoom * (this.tape.air ? 5 : 1), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), k = 1 - Math.exp(-7 * dt), cp = Math.cos(p.pitch), up = Math.sin(p.pitch); p.vx += ((fx * cp * m.z - fz * m.x) * sp - p.vx) * k; p.vy += ((up * m.z + m.y) * sp - p.vy) * k; p.vz += ((fz * cp * m.z + fx * m.x) * sp - p.vz) * k; p.x = clamp(p.x + p.vx * dt, -900, 900); p.y = clamp(p.y + p.vy * dt, -40, 600); p.z = clamp(p.z + p.vz * dt, -900, 900); c.x = p.x; c.y = p.y; c.z = p.z; c.yaw = p.yaw; c.pitch = p.pitch; V0.fov = damp(V0.fov, 74, 5, dt); this.jump = 0; return true; }
    if (!a) return true; const j = this.jump, near = (v, w, k) => j ? w : lerp(v, w, 1 - Math.exp(-k * dt)); if (a.jet && this.cam === 'eyes') { c.x = a.x; c.y = a.y; c.z = a.z; c.yaw = a.yaw + this.off.yaw; c.pitch = a.pitch + this.off.pitch; c.roll = a.roll * .24; V0.fov = damp(V0.fov, V0.opt.fov, 5, dt); this.jump = 0; return true; }
    const yaw = a.yaw + this.off.yaw, pitch = clamp((a.jet ? a.pitch * .7 - .1 : a.pitch * .6 - .22) + this.off.pitch, -1.45, 1.2); this.cy = j || this.cy === undefined ? yaw : this.cy + wrapPi(yaw - this.cy) * (1 - Math.exp(-9 * dt)); this.cp = near(this.cp ?? pitch, pitch, 9); c.yaw = this.cy; c.pitch = this.cp; dirFrom(c.yaw, c.pitch, V); let back = (a.jet ? 24 : a.mount ? 5.8 : 4.1) * this.zoom; const hx = a.x, hy = a.y + (a.jet ? 4 : a.alive ? 1.95 + (a.mount ? .9 : 0) : 1), hz = a.z;
    if (!a.jet) { const h = V0.B.ray(hx, hy, hz, -V.x, -V.y, -V.z, back + .3); if (h) back = Math.max(.35, h.d - .3); } this.bk = j || this.bk === undefined || back < this.bk ? back : damp(this.bk, back, 5, dt); this.hy = near(this.hy ?? hy, hy, 14); c.x = hx - V.x * this.bk; c.y = this.hy - V.y * this.bk; c.z = hz - V.z * this.bk; V0.fov = damp(V0.fov, a.jet ? 64 : 68, 5, dt); this.jump = 0; return true;
  }
  /** How a bird is doing at this moment, for the list of players. */
  score() { const s = this.sim, M = s.mode; return { teams: !!M.teams, score: s.score, left: s.left, time: this.t - this.start, long: this.long - this.start }; }
  close() { for (const q of this.tape.of.values()) q.live = null; const G = this.view.S.W.glass; if (G) G.reset(); this.sim.actors.clear(); void sat; }
}
