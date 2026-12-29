// Aerial Assault: fifty bot pilots and you, one life. A dogfight over the front, an ejection seat, a parachute, and then the
// trenches with everybody else who made it down. Whoever is still breathing at the end wins.
import { AIR } from '../world/maps/war.js';
import { botLoadout, wardrobe } from './bots.js';
import { FlightAudio } from '../audio/flight.js';
import { recruit, jet, jets } from '../net/big.js';
import { Pack, Unpack } from '../net/bits.js';
import { clamp, damp, sat, wrapPi, dirFrom, PI } from '../util.js';

export const TOTAL = 51, FUEL = 240, MSL = 4, FLARES = 3, BOOM = 5; const DT = 1 / 60, V = { x: 0, y: 0, z: 0 }, W = { x: 0, y: 0, z: 0 };
const PAINT = [[.20, .22, .24], [.26, .27, .25], [.15, .17, .20], [.30, .27, .20], [.17, .19, .14], [.33, .33, .33], [.12, .12, .13], [.24, .14, .12]];
/** How many birds may be in the trenches at once. */
const GROUND = { easy: 7, normal: 10, hard: 14, insane: 20 };
const HUNT = { easy: 2, normal: 3, hard: 4, insane: 6 }, BITE = { easy: .42, normal: .68, hard: .95, insane: 1.25 }, ROCKETS = { easy: 26, normal: 17, hard: 12, insane: 8 };

/** Turn a flying thing's nose towards a heading, banking into the turn like an aircraft. Used by you and by the bots. */
function steer(j, yaw, pitch, max, dt, tilt = 0) {
  const g = max * clamp(1.35 - j.sp / 420, .6, 1.1), wy = clamp(wrapPi(yaw - j.yaw) * 3.4, -g, g), wp = clamp((pitch - j.pitch) * 3.4, -g * .9, g * .9); j.ry = damp(j.ry, wy, 5, dt); j.rp = damp(j.rp, wp, 6, dt); j.yaw = wrapPi(j.yaw + j.ry * dt); j.pitch = clamp(j.pitch + j.rp * dt, -1.3, 1.3); j.roll = damp(j.roll, clamp(j.ry * 1.25, -1.35, 1.35) + tilt, 4.5, dt);
}
/** Your own jet: the nose settles on the cursor quickly and without swinging past it. */
function fly(p, yaw, pitch, max, dt, tilt) {
  const g = max * clamp(1.35 - p.sp / 460, .75, 1.1); p.ry = damp(p.ry, clamp(wrapPi(yaw - p.yaw) * 4.2, -g, g), 13, dt); p.rp = damp(p.rp, clamp((pitch - p.pitch) * 4.2, -g, g), 13, dt); p.yaw = wrapPi(p.yaw + p.ry * dt); p.pitch = clamp(p.pitch + p.rp * dt, -1.3, 1.3); p.roll = damp(p.roll, clamp(p.ry * 1.05, -1.15, 1.15) + tilt, 5, dt);
}
const keep = j => { j.px = j.x; j.py = j.y; j.pz = j.z; j.pyaw = j.yaw; j.ppitch = j.pitch; j.proll = j.roll; }, mix = (a, b, k) => a + (b - a) * k;

export class Air {
  constructor(ses, guest) {
    this.ses = ses; this.v = ses.view; this.S = ses.S; this.snd = ses.snd; this.r = ses.rng; this.t = 0; this.acc = 0; this.flying = true; this.ground = false; this.over = null; this.jetKills = 0; this.jetDmg = 0; this.pool = []; this.fallen = 0; this.bullets = []; this.msls = []; this.pilots = []; this.trickle = 4; this.left = TOTAL; this.say = 0; this.lead = null; this.cut = 0; this.chase = !!ses.prof.d.set.chase; this.kr = 0; this.height = ses.S.map.height || (() => 0);
    this.ai = []; this.crew = ses.crew; for (let i = 0; i < TOTAL - 1; i++) { const n = recruit(ses.crew, i + 1).name, a = i / (TOTAL - 1) * PI * 2 + this.r() * .1, d = this.r.range(300, 640), k = this.r() < .5 ? 1 : -1; this.ai.push({ id: 'j' + i, n: i + 1, name: n, net: !!guest, seen: !guest, x: Math.sin(a) * d, y: this.r.range(150, 350), z: Math.cos(a) * d, yaw: a + k * 1.3, pitch: 0, roll: 0, ry: 0, rp: 0, sp: this.r.range(115, 150), hp: 100, st: 'fly', tgt: null, think: this.r() * .5, c: PAINT[(ses.crew + i * 5) % PAINT.length], seed: this.r() * 9, hitT: -9, gun: 0, wob: this.r() * 6, burn: .4, bar: 1, tagT: -9, off: 0 }); } this.jets = guest ? [] : this.ai.slice(); this.folk = new Map(); this.zero = 0; const dA = guest ? Math.random() * 6 : 0;
    this.me = { id: 'jme', name: ses.prof.d.name, me: true, x: Math.sin(dA) * 700, y: 270, z: Math.cos(dA) * 700, yaw: wrapPi(dA), pitch: 0, roll: 0, ry: 0, rp: 0, sp: 150, thr: .75, hp: 100, st: 'fly', boost: 100, heat: 0, hot: false, fuel: FUEL, msl: MSL, mslT: 0, fl: FLARES, flT: 0, lock: null, lockT: 0, gun: 0, side: 1, hitT: -9, c: [.2, .21, .23], seed: 3.1, burn: .5, boomT: 0, why: '' }; this.aim = { yaw: wrapPi(dA), pitch: 0, ads: 0 }; this.v.airIn(); this.count(); this.fa = new FlightAudio(this.snd);
  }
  get level() { return this.ses.prof.d.set.bots; }
  get crowd() { return GROUND[this.level] || 10; }
  /** Everything still in the fight, you included. */
  count() { const s = this.ses.sim, me = this.ses.me, bots = s.list.reduce((n, a) => n + (a !== me && a.alive ? 1 : 0), 0); this.up = this.jets.reduce((n, j) => n + (j.st === 'fly' || j.st === 'doomed' ? 1 : 0), 0); this.others = this.up + this.pool.length + bots; this.left = this.others + (this.over && !this.over.won || this.ground && !me.alive ? 0 : 1); return this.left; }
  hud() { return { flying: this.flying, left: this.left, jets: this.jetKills, kills: this.jetKills + this.ses.me.kills }; }
  end() { this.dead = true; this.fa.end(); }

  // ------------------------------------------------------------------------------------------------------------ online
  /** The host flies the bots for everybody. Everyone flies their own jet and says themselves when it has had enough. */
  get host() { return this.ses.sim.host; }
  get alone() { return this.ses.alone; }
  open() { return this.t < 45 && !this.over; }
  idOf(j) { return !j ? null : j.me ? this.ses.me.id : j.id; }
  find(id) { return id === null ? null : id === this.ses.me.id ? this.me : this.folk.get(id) || this.ai.find(j => j.id === id) || null; }
  tell(...e) { if (!this.alone) this.ses.sim.net.push(e); }
  rows(host) { const p = this.me; return [jet(this.flying && !this.over ? p : null, this.in && this.in.gun && !p.hot), host ? this.ai.map(j => jet(j.st === 'fly' ? j : null, this.t - (j.shotT ?? -9) < .2)).join('') : '']; }
  pack() { const p = new Pack(); for (const n of this.pool) p.put(n, 6); return [Math.round(this.t * 10), p.end(), this.pool.length]; }
  read(z, age, hard) { const t = z[0] / 10 + age; if (hard || Math.abs(t - this.t) > 1) this.t = t; const u = new Unpack(z[1]); this.pool = Array.from({ length: Math.min(50, z[2] | 0) }, () => u.get(6)); }
  /** The host left and we are next: the bots are ours to fly now. */
  adopt() { for (const j of this.ai) if (j.net) { j.net = false; j.tgt = null; j.think = Math.random() * .5; if (!j.seen) j.st = 'gone'; } for (const a of this.ses.sim.list) if (a.kind === 'bot') { this.opened = 1; if (a.hang) { a.hang = this._hang(a, this.r.pick(this.ses.sim.W.ffa), 52); a.hang.open = 1; } } }
  /** Where everybody else's jets are, from what their computers said last. */
  _others(now) {
    const N = this.ses.net; if (!N || !N.peers) return; const P = [...N.peers.values()].filter(p => p.u === N.mid && p.fly && p.who), on = new Set(), put = (j, r, p) => { const a = clamp((now - p.off - p.fly.t) / 1000, 0, .35); dirFrom(r.yaw + (j.ry || 0) * a * .5, r.pitch, V); j.g = { x: r.x + V.x * r.sp * a, y: r.y + V.y * r.sp * a, z: r.z + V.z * r.sp * a, yaw: r.yaw, pitch: r.pitch, roll: r.roll, sp: r.sp }; j.hp = this.t - (j.hitT ?? -9) < .4 ? Math.min(j.hp, r.hp) : r.hp; j.fire = r.gun; j.lost = 0; if (!j.seen || Math.hypot(j.g.x - j.x, j.g.y - j.y, j.g.z - j.z) > 160) { Object.assign(j, j.g); keep(j); j.seen = true; j.st = 'fly'; if (!this.jets.includes(j)) this.jets.push(j); } };
    for (const p of P) {
      on.add(p.sid); if (p.fly.t === p.flyT) continue; p.flyT = p.fly.t; const r = p.fly.me; let j = this.folk.get(p.sid); if (r && !j) { let q = 0; for (const c of p.sid) q = q * 31 + c.charCodeAt(0) & 1023; this.folk.set(p.sid, j = { id: p.sid, human: 1, net: true, name: p.who.name, look: p.who.look, load: p.who.load, x: r.x, y: r.y, z: r.z, yaw: r.yaw, pitch: 0, roll: 0, ry: 0, rp: 0, sp: r.sp, vx: 0, vy: 0, vz: 0, hp: 100, st: 'fly', c: PAINT[q % PAINT.length], seed: q % 9, hitT: -9, gun: 0, burn: .5, tagT: -9 }); if (this.host) { const L = this.ai.filter(a => a.st === 'fly' && a.tgt !== this.me).sort((a, b) => Math.hypot(b.x - this.me.x, b.z - this.me.z) - Math.hypot(a.x - this.me.x, a.z - this.me.z)); if (L[0]) L[0].st = 'gone'; } }
      if (j && r && j.st !== 'gone') { put(j, r, p); j.st = r.st === 'doomed' ? 'doomed' : 'fly'; } else if (j && !r && j.st !== 'gone' && j.st !== 'dying') { j.st = 'dying'; j.net = false; j.dt = 2.2; j.spin = 1.6; } // bailed out: the jet goes on without a pilot
      if (p === N.hp && p.fly.all) p.fly.all.forEach((q, i) => { const a = this.ai[i]; if (!a || !a.net) return; if (q) { if (a.st === 'fly' || !a.seen) put(a, q, p); } else if (a.st === 'fly' && a.seen) { a.lost = (a.lost || 0) + 1; if (a.lost > 6) { const far = Math.hypot(a.x - this.v.cam.x, a.z - this.v.cam.z) > 320; if (far) a.st = 'gone'; else { a.st = 'dying'; a.dt = 2; a.spin = 2; a.by = null; } } } });
    }
    for (const [id, j] of this.folk) if (!on.has(id)) { this.folk.delete(id); if (j.st === 'fly' || j.st === 'doomed') { j.st = 'dying'; j.net = false; j.dt = 2; j.spin = 2; } }
  }
  /** A jet somebody else is flying: carried on along its course, and pulled gently onto what they say. */
  _ghost(j, dt) {
    const g = j.g; if (!g) return; dirFrom(g.yaw, g.pitch, V); g.x += V.x * g.sp * dt; g.y += V.y * g.sp * dt; g.z += V.z * g.sp * dt; const k = 1 - Math.exp(-7 * dt), oy = j.yaw; j.yaw = wrapPi(j.yaw + wrapPi(g.yaw - j.yaw) * k); j.pitch += (g.pitch - j.pitch) * k; j.roll += (g.roll - j.roll) * k; j.ry = damp(j.ry || 0, wrapPi(j.yaw - oy) / dt, 8, dt); j.sp = g.sp; j.vx = V.x * g.sp; j.vy = V.y * g.sp; j.vz = V.z * g.sp; j.x += j.vx * dt + (g.x - j.x) * k; j.y += j.vy * dt + (g.y - j.y) * k; j.z += j.vz * dt + (g.z - j.z) * k; j.burn = damp(j.burn, j.sp > 150 ? 1 : .35, 2, dt);
    if (j.fire && (j.gun -= dt) <= 0) { j.gun = j.human ? .06 : .1; const c = this.v.cam, near = Math.hypot(j.x - c.x, j.y - c.y, j.z - c.z); if (near < 900) { dirFrom(j.yaw + (Math.random() - .5) * .02, j.pitch + (Math.random() - .5) * .02, W); const to = W.x * (c.x - j.x) + W.y * (c.y - j.y) + W.z * (c.z - j.z); this.v.jets.tracer(this.v.fx, j.x + W.x * 6, j.y + W.y * 6, j.z + W.z * 6, W.x, W.y, W.z, 0, to > near * .985); this.fa.gun(j, near); } }
    this._hurtSmoke(j, dt);
  }
  /** News from the others: hits, missiles and jets going down. */
  news(e, p, host) {
    const [k, by, to] = e, a = this.find(by), t = this.find(to), theirs = by === p.sid || by === null || host && typeof by === 'string' && by[0] === 'j'; if (k === 'j') { if (!theirs || !t) return; const n = clamp(e[3], 0, 40); if (t === this.me) { if (this.flying && !this.over && this.me.st === 'fly') this._bitten(n, a, .07); } else if (!t.human && this.host && a) this._hurt(t, Math.min(90, e[3]), a, 'jet'); }
    else if (k === 'o') { if (!theirs || !a) return; this.msls.push({ x: e[3], y: e[4], z: e[5], dx: e[6], dy: e[7], dz: e[8], sp: a.sp + 50, t: 0, j: t, by: a, ghost: 1, sm: 0 }); if (t === this.me) this.mAt = this.t; this.snd.at('mslfire', e[3], e[4], e[5], { v: 1.1, ref: 90, max: 800, dull: 500, hr: false, thru: true }); }
    else if (k === 'z') { if (!t || t === this.me || !(to === p.sid || host && !t.human)) return; if (t.human) { if (t.st === 'gone') return; t.st = 'gone'; this.v.jets.boom(this.v.fx, t.x, t.y, t.z, 1.6); this.fa.crash(t.x, t.y, t.z); this._feed(a, t, 'jet'); if (a === this.me) this._ace(t); } else if (t.st === 'fly') { t.seen = true; this._down(t, a, e[3] === 'rocket' ? 'rocket' : 'jet'); } }
  }

  // ------------------------------------------------------------------------------------------------------------ each frame
  frame(dt) {
    if (this.dead) return; if (dt > 0) this._others(performance.now()); const p = this.me, I = this.ses.input, set = this.ses.prof.d.set, fly = this.flying && !this.over; if (dt <= 0) return; this.t += dt; if (this.say > 0) this.say -= dt;
    if (fly && this.ses.mode === 'air') { I.look(this.aim, this.v, set); const k = I.down, T = I.tb, pad = I.pad, has = (a, b) => k.has(a) || T.has(b), sx = (has('rr') ? 1 : 0) - (has('rl') ? 1 : 0) + I.tl.x * .8 + (pad && Math.abs(pad.axes[0]) > .15 ? pad.axes[0] : 0), sy = (has('up') ? 1 : 0) - (has('dn') ? 1 : 0) - I.tl.y - (pad && Math.abs(pad.axes[1]) > .15 ? pad.axes[1] : 0); this.in = { x: clamp(sx, -1, 1), t: clamp(sy, -1, 1), boost: has('boost', 'jump'), gun: has('gun', 'fire'), msl: I.edge.has('msl') || I.edge.has('ads'), eject: I.edge.has('eject') || T.has('slide'), flare: I.edge.has('flare') || I.edge.has('reload') && I.dev === 'touch' }; if (I.edge.has('view')) { this.chase = !this.chase; set.chase = this.chase; this.ses.prof.dirty = true; } if (pad && I.dev === 'pad') this._stick(pad, set, dt); I.edge.clear(); if (T.has('ads')) { T.delete('ads'); this.in.msl = true; } if (this.in.eject) { this.eject(); return; } if (this.in.msl) this._rocket(); if (this.in.flare) this._flares(); }
    else this.in = { x: 0, t: 0, boost: false, gun: false };
    this.acc = Math.min(this.acc + dt, .1); while (this.acc >= DT) { this.acc -= DT; keep(p); for (const j of this.jets) keep(j); for (const m of this.msls) { m.px = m.x; m.py = m.y; m.pz = m.z; } this._step(DT); if (this.dead) return; } this.k = this.acc / DT; this.fa.update(dt, this, this.v.cam);
    this.ct = (this.ct || 0) - dt; if (this.ct <= 0) { this.ct = .25; this.count(); if (this.watching && this.others <= 1 && !this.champ) { const w = this.ses.sim.list.find(a => a.alive && a !== this.ses.me) || this.jets.find(j => j.st === 'fly'); this.champ = 6; if (w) { this.ses.hud.shout(w.name.toUpperCase() + ' WINS', 'Last bird standing', '#fff'); this.snd.play('victory', { v: .5, ui: 1 }); } } this.zero = this.others === 0 ? this.zero + 1 : 0; if (!this.over && this.zero > (this.alone ? 0 : 3)) this._finish(true, ''); }
    if (this.champ && (this.champ -= dt) <= 0) { this.champ = 0; this.ses.leave(); return; } if (this.over && (this.over.t -= dt) <= 0 && !this.over.done) { this.over.done = 1; this._place(); }
  }
  /** A stick holds the nose off to one side for as long as it is pushed; let go and the jet flies straight on. */
  _stick(pad, set, dt) {
    const p = this.me, A = this.aim, c = v => { const m = Math.abs(v); return m < .12 ? 0 : Math.sign(v) * ((m - .12) / .88) ** 1.5; }, x = clamp(c(pad.axes[2] || 0) + c(pad.axes[0] || 0) * .0, -1, 1), y = c(pad.axes[3] || 0) * (set.invert ? -1 : 1), s = clamp(set.sens, .5, 1.6), k = 1 - Math.exp(-11 * dt);
    const ty = wrapPi(p.yaw - x * .40 * s), tp = clamp(p.pitch - y * .36 * s, -1.2, 1.2); if (x || y || this.held) { A.yaw = wrapPi(A.yaw + wrapPi(ty - A.yaw) * k); A.pitch += (tp - A.pitch) * k; } this.held = x || y || Math.abs(wrapPi(A.yaw - p.yaw)) > .01 ? 1 : 0;
  }
  _step(dt) {
    const p = this.me; if (this.flying && p.st !== 'gone') this._mine(p, dt); for (const j of this.jets) if (j.net) this._ghost(j, dt); else if (j.st === 'fly') this._bot(j, dt); else if (j.st === 'dying') this._dying(j, dt); this._shots(dt); this._rockets(dt); for (let i = this.pilots.length - 1; i >= 0; i--) { const q = this.pilots[i]; q.t += dt; q.vy = damp(q.vy, q.t > 1.4 ? -8 : -30, 1.6, dt); q.vx *= 1 - .5 * dt; q.vz *= 1 - .5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < this.height(q.x, q.z)) this.pilots.splice(i, 1); }
    this.fk = (this.fk || 1) - dt; if (this.fk <= 0 && this.flying && !this.over) { this.fk = .25 + Math.random() * 1.1; const R = Math.random, a = p.yaw + (R() - .5) * 2.2, d = 110 + R() * 420, x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d, y = clamp(p.y + (R() - .5) * 170, 60, 420); this.v.jets.flak(this.v.fx, x, y, z); this.fa.flak(x, y, z); }
    if (this.jets.some(j => j.st === 'gone')) this.jets = this.jets.filter(j => j.st !== 'gone');
  }

  // ------------------------------------------------------------------------------------------------------------ your jet
  _mine(p, dt) {
    const i = this.in, A = this.aim, god = this.ses.cheat.god; A.yaw -= i.x * .95 * dt; p.thr = clamp(p.thr + i.t * .7 * dt, 0, 1); const on = i.boost && p.boost > 0 && !p.dry; p.boost = clamp(p.boost + (on ? -20 : 9) * dt, 0, 100); if (p.boost <= 0) p.dry = true; else if (p.boost > 25 || !i.boost) p.dry = false; p.burn = damp(p.burn, on ? 1 : p.thr * .45, 5, dt); if (on) this.buzz(p.on ? .07 : .5, p.on ? .2 : .8, p.on ? 110 : 280); p.on = on;
    // the cursor may lead the nose by this much, then it is pulled along
    const far = Math.hypot(p.x, p.z), alt = p.y - this.height(p.x, p.z); this.alt = alt; this.out = far > AIR.r - 180; if (far > AIR.r - 40 || p.y > AIR.top + 60) { const w = Math.atan2(p.x, p.z); A.yaw += clamp(wrapPi(w - A.yaw), -1, 1) * 2.4 * dt; if (p.y > AIR.top + 60) A.pitch = Math.min(A.pitch, -.12); }
    if (p.st === 'doomed') { A.pitch -= .16 * dt; } const dy = wrapPi(A.yaw - p.yaw), dp = A.pitch - p.pitch, l = Math.hypot(dy * Math.cos(p.pitch), dp), m = .52; if (l > m) { A.yaw = wrapPi(p.yaw + dy * m / l); A.pitch = p.pitch + dp * m / l; } A.pitch = clamp(A.pitch, -1.25, 1.25); fly(p, A.yaw, A.pitch, 1.4, dt, -i.x * .25);
    const top = p.st === 'doomed' ? 105 : 92 + p.thr * 78 + (on ? 82 : 0) - p.pitch * 26; p.sp = damp(p.sp, top, on ? 1.4 : .9, dt); this._go(p, dt); if (p.hp < 30 && p.st === 'fly' && !god) p.hp -= 1.1 * dt; if (!god) p.fuel -= dt * (on ? 1.4 : 1);
    if (p.fuel <= 0 && p.st === 'fly') { p.fuel = 0; p.why = 'Out of fuel'; this._doom(p); } if (p.hp <= 0 && p.st === 'fly') this._doom(p); if (p.st === 'doomed') { p.boomT -= dt; if (p.boomT <= 0) { this._mineGone(p.why || 'Your jet blew up'); return; } }
    if (alt < 2.6) { if (god && alt > -3) { p.y = this.height(p.x, p.z) + 3; A.pitch = Math.max(A.pitch, .15); } else { this._mineGone('You flew into the ground'); return; } }
    // cannon: runs hot instead of running out
    p.gun -= dt; const inf = this.ses.cheat.ammo; p.heat = Math.max(0, p.heat - (i.gun && !p.hot ? 0 : .42) * dt); if (p.hot && p.heat < .25) p.hot = false; if (i.gun && !p.hot && p.gun <= 0) { p.gun += .05; if (p.gun < 0) p.gun = 0; p.heat += inf ? 0 : .020; if (p.heat >= 1) { p.hot = true; this.snd.play('no', { v: .5 }); } p.side = -p.side; this._fire(p); }
    if (p.msl < MSL) { p.mslT += dt * (inf ? 20 : 1); if (p.mslT > 10) { p.mslT = 0; p.msl++; this.snd.play('equip', { v: .5 }); } } if (p.fl < FLARES) { p.flT += dt; if (p.flT > 14) { p.flT = 0; p.fl++; } } this._lock(p, dt); this.lead = this._leadOf(p);
    p.wt = (p.wt || 0) - dt; if (p.wt <= 0 && (p.st === 'doomed' || p.hp < 30 || alt < 60 && p.pitch < -.05)) { p.wt = p.st === 'doomed' ? .42 : .9; this.snd.play('warn', { v: p.st === 'doomed' ? .8 : .5 }); }
    if (p.hp < 45 || p.st === 'doomed') { p.sm = (p.sm || 0) - dt; if (p.sm <= 0) { p.sm = .09; this.v.jets.spark(p, this.v.fx, 1); } }
  }
  /** Controller vibration. */
  buzz(s, w, ms) { this.ses.input.rumble(s, w, ms); }
  _doom(p) { p.st = 'doomed'; p.boomT = BOOM; p.hp = Math.max(0, p.hp); this.v.shake(.5); this.buzz(1, 1, 520); this.snd.play('jboom0', { v: .8 }); }
  _mineGone(why) { const p = this.me; if (this.over) return; this.tell('z', p.hurtBy && this.t - p.hitT < 9 ? this.idOf(p.hurtBy) : null, this.ses.me.id, 'jet'); p.st = 'gone'; this.v.jets.boom(this.v.fx, p.x, p.y, p.z, 1.6); this.buzz(1, 1, 700); this.snd.play('jboom0', { v: 1 }); this.snd.play('crash', { v: .9 }); this.snd.play('death', { v: .5 }); this.v.white = .9; const b = p.hurtBy && this.t - p.hitT < 9 ? p.hurtBy : null; this._feed(b, p, 'jet'); this._finish(false, why, 1.7, b && this._who(b, 'in the air')); }
  _go(j, dt) { dirFrom(j.yaw, j.pitch, V); j.vx = V.x * j.sp; j.vy = V.y * j.sp; j.vz = V.z * j.sp; j.x += j.vx * dt; j.y += j.vy * dt; j.z += j.vz * dt; }
  _leadOf(p) { let b = null, bs = .32; dirFrom(p.yaw, p.pitch, V); for (const j of this.jets) { if (j.st !== 'fly') continue; const dx = j.x - p.x, dy = j.y - p.y, dz = j.z - p.z, d = Math.hypot(dx, dy, dz); if (d > 720 || d < 8) continue; const c = (dx * V.x + dy * V.y + dz * V.z) / d, a = Math.acos(clamp(c, -1, 1)) * (j === p.lock ? .7 : 1) + d * .00012; if (a < bs) { bs = a; b = j; } } if (!b) return null; const d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z), t = d / (980 + p.sp * .4); return { j: b, x: b.x + b.vx * t, y: b.y + b.vy * t, z: b.z + b.vz * t, d }; }
  _lock(p, dt) { const L = this._leadOf(p), j = L && L.d < 680 ? L.j : null; dirFrom(p.yaw, p.pitch, V); const c = j ? ((j.x - p.x) * V.x + (j.y - p.y) * V.y + (j.z - p.z) * V.z) / L.d : 0; if (!j || c < .955 || !p.msl) { p.lockT = Math.max(0, p.lockT - dt * 2); if (p.lockT <= 0) p.lock = null; return; } if (p.lock !== j) { p.lock = j; p.lockT = 0; } const was = p.lockT >= .75; p.lockT = Math.min(.8, p.lockT + dt); if (p.lockT < .75) { p.lb = (p.lb || 0) - dt; if (p.lb <= 0) { p.lb = .16; this.snd.play('beep', { v: .28, r: 1.1 }); } } else if (!was) this.snd.play('beep', { v: .6, r: 1.6 }); }
  /** One cannon round. Rounds bend a little towards the target in the sight, so a fast fight stays fun. */
  _fire(p) {
    const r = Math.random, L = this.lead; let ax = V.x, ay = V.y, az = V.z; dirFrom(p.yaw, p.pitch, V); ax = V.x; ay = V.y; az = V.z; const cr = Math.cos(p.roll), sr = Math.sin(p.roll), rx = Math.cos(p.yaw) * cr, rz = -Math.sin(p.yaw) * cr, ry = -sr, s = p.side * 1.5, x = p.x + rx * s + ax * 5, y = p.y + ry * s - .9 + ay * 5, z = p.z + rz * s + az * 5; let tx = p.x + ax * 520 - x, ty = p.y + ay * 520 - y, tz = p.z + az * 520 - z; if (L) { const qx = L.x - p.x, qy = L.y - p.y, qz = L.z - p.z, q = Math.hypot(qx, qy, qz), c = (qx * ax + qy * ay + qz * az) / q; if (c > .9965) { tx = L.x - x; ty = L.y - y; tz = L.z - z; } } const l = Math.hypot(tx, ty, tz), j = .0035; tx = tx / l + (r() - .5) * j; ty = ty / l + (r() - .5) * j; tz = tz / l + (r() - .5) * j;
    this.bullets.push({ x, y, z, vx: tx * 980 + p.vx * .4, vy: ty * 980 + p.vy * .4, vz: tz * 980 + p.vz * .4, t: 0 }); this.v.jets.tracer(this.v.fx, x, y, z, tx, ty, tz, 1); this.v.shake(.01); this.buzz(.16, .42, 55); this.kr = 1; this.snd.play('jgun' + (r() * 3 | 0), { v: .62, r: .96 + r() * .08, pan: p.side * .2 });
  }
  _shots(dt) {
    const B = this.bullets; for (let i = B.length - 1; i >= 0; i--) { const b = B[i], sx = b.vx * dt, sy = b.vy * dt, sz = b.vz * dt, L2 = sx * sx + sy * sy + sz * sz; b.t += dt; let hit = null; for (const j of this.jets) { if (j.st !== 'fly') continue; const dx = j.x - b.x, dy = j.y - b.y, dz = j.z - b.z, u = clamp((dx * sx + dy * sy + dz * sz) / L2, 0, 1), ex = dx - sx * u, ey = dy - sy * u, ez = dz - sz * u, R = 6.5 + b.t * 5; if (ex * ex + ey * ey + ez * ez < R * R) { hit = j; break; } } if (hit) { this._hurt(hit, 9 + (Math.random() * 4 | 0), this.me, 'jet'); this.v.jets.hit(this.v.fx, hit); B.splice(i, 1); continue; } b.x += sx; b.y += sy; b.z += sz; if (b.t > .85 || b.y < -5) B.splice(i, 1); }
  }
  _rocket() { const p = this.me; if (p.msl <= 0 || p.st !== 'fly') { this.snd.play('no', { v: .4, ui: 1 }); return; } p.msl--; dirFrom(p.yaw, p.pitch, V); const s = p.msl % 2 ? 1 : -1, x = p.x + Math.cos(p.yaw) * s * 2.6, z = p.z - Math.sin(p.yaw) * s * 2.6; this.tell('o', this.ses.me.id, p.lockT >= .75 ? this.idOf(p.lock) : null, ...[x, p.y - 1.6, z, V.x, V.y, V.z].map(v => Math.round(v * 100) / 100)); this.msls.push({ x, y: p.y - 1.6, z, dx: V.x, dy: V.y, dz: V.z, sp: p.sp + 60, t: 0, j: p.lockT >= .75 ? p.lock : null, sm: 0 }); this.buzz(.6, .8, 230); this.snd.play('mslfire', { v: .95, pan: s * .3 }); this.v.shake(.12); }
  /** Burning decoys: most missiles that are chasing you go for them instead. */
  _flares() { const p = this.me; if (p.fl <= 0 || p.st !== 'fly') { this.snd.play('no', { v: .4, ui: 1 }); return; } p.fl--; this.snd.play('flare', { v: .9 }); this.v.jets.flare(this.v.fx, p); for (const m of this.msls) if (m.j === p && Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) < 420 && Math.random() < .88) m.j = null; }
  _rockets(dt) {
    for (let i = this.msls.length - 1; i >= 0; i--) { const m = this.msls[i]; m.t += dt; m.sp = Math.min(410, m.sp + 260 * dt); if (m.j && (m.j.st === 'fly' || m.j === this.me && m.j.st === 'doomed')) { const j = m.j, d0 = Math.hypot(j.x - m.x, j.y - m.y, j.z - m.z), t = d0 / m.sp, tx = j.x + j.vx * t - m.x, ty = j.y + j.vy * t - m.y, tz = j.z + j.vz * t - m.z, l = Math.hypot(tx, ty, tz) || 1, k = 1 - Math.exp(-(m.by ? 2.1 : 3.4) * dt); m.dx += (tx / l - m.dx) * k; m.dy += (ty / l - m.dy) * k; m.dz += (tz / l - m.dz) * k; const n = Math.hypot(m.dx, m.dy, m.dz) || 1; m.dx /= n; m.dy /= n; m.dz /= n; }
      m.x += m.dx * m.sp * dt; m.y += m.dy * m.sp * dt; m.z += m.dz * m.sp * dt; m.sm -= dt; if (m.sm <= 0) { m.sm = .028; this.v.jets.flame(this.v.fx, m); this.v.jets.puff(this.v.fx, m.x, m.y, m.z, .5, 2.2, .75, .9); } let hit = null; for (const j of this.jets) if (j !== m.by && j.st === 'fly' && Math.hypot(j.x - m.x, j.y - m.y, j.z - m.z) < 13) { hit = j; break; } if (m.by && !hit && this.flying && !this.over && this.me.st === 'fly' && Math.hypot(this.me.x - m.x, this.me.y - m.y, this.me.z - m.z) < 11) hit = this.me;
      if (hit || m.t > 5 || m.y < this.height(m.x, m.z)) { this.msls.splice(i, 1); this.v.jets.boom(this.v.fx, m.x, m.y, m.z, .8); this.fa.boom(m.x, m.y, m.z, .9); if (hit === this.me) this._bitten(m.by && m.by.human ? 34 : 24 * (BITE[this.level] || .7), m.by, .5); else if (hit && !m.ghost && !(hit.human && (!m.by || m.by === this.me))) this._hurt(hit, m.by ? 55 : 85, m.by || this.me, 'rocket'); } }
  }

  // --------------------------------------------------------------------------------------------------------- everybody else
  _bot(j, dt) {
    const p = this.me, live = this.flying && !this.over && p.st === 'fly', r = this.r; j.think -= dt; j.t = (j.t || 0) + dt;
    if (j.think <= 0) { // pick somebody to chase: close, ahead, and not already mobbed
      j.think = r.range(.35, .8); if (!j.tgt || j.tgt.st !== 'fly' || r() < .10) { let b = null, bs = 1e9; dirFrom(j.yaw, j.pitch, W); const cap = HUNT[this.level] || 3, folk = this.jets.filter(q => q.human && q.st === 'fly'); if (live) folk.push(p); const w = folk.length ? folk[folk.length > 1 ? r() * folk.length | 0 : 0] : null, on = w ? this.jets.reduce((n, q) => n + (q.tgt === w && q.st === 'fly' ? 1 : 0), 0) : 0; for (const q of this.jets) { if (q === j || q.st !== 'fly' || q.human) continue; const dx = q.x - j.x, dy = q.y - j.y, dz = q.z - j.z, d = Math.hypot(dx, dy, dz) + 1, c = (dx * W.x + dy * W.y + dz * W.z) / d, s = d * (1.5 - c) * r.range(.7, 1.3); if (s < bs) { bs = s; b = q; } } if (w && on < cap && this.t > 5) { const d = Math.hypot(w.x - j.x, w.y - j.y, w.z - j.z); if (d < 650 && r() < .5) b = w; } j.tgt = b; }
      if (j.tgt === p && !live) j.tgt = null; j.off = r() < .2 ? r.range(-.5, .5) : 0; }
    let yaw = j.yaw, pitch = 0, want = 128, q = j.tgt; const far = Math.hypot(j.x, j.z), gy = this.height(j.x, j.z); if (q) { const dx = q.x - j.x, dy = q.y - j.y, dz = q.z - j.z, d = Math.hypot(dx, dy, dz) || 1, t = d / 1000, lx = dx + (q.vx || 0) * t, ly = dy + (q.vy || 0) * t, lz = dz + (q.vz || 0) * t, h = Math.hypot(lx, lz); yaw = Math.atan2(-lx, -lz) + j.off; pitch = Math.atan2(ly, h); want = d > 260 ? 158 : d < 110 ? 108 : 132;
      if (d < 75) j.brk = 1.2; if (j.brk > 0) { j.brk -= dt; yaw = j.yaw + (j.seed % 2 < 1 ? 1 : -1) * 1.2; pitch = .25; } else { dirFrom(j.yaw, j.pitch, V); const c = (lx * V.x + ly * V.y + lz * V.z) / (Math.hypot(lx, ly, lz) || 1); j.gun -= dt; if (c > .975 && d < 560 && j.gun <= 0) { j.gun = .1; j.gn = (j.gn || 0) + 1; if (j.gn > 9) { j.gn = 0; j.gun = r.range(.5, 1.3); } this._botFire(j, q, d, sat((c - .972) / .024)); } j.mt = (j.mt ?? r.range(4, 30)) - dt; if (j.mt <= 0 && c > .94 && d > 170 && d < 560) { j.mt = r.range(20, 45); if (q !== p && !q.human || this.t > 9 && this.t - (q.mAt || -99) > (ROCKETS[this.level] || 17)) this._botRocket(j, q); } } }
    else { yaw = j.yaw + .3; }
    if (this.t - j.hitT < 2.2) { yaw += Math.sin(this.t * 2.6 + j.seed) * .9; pitch += Math.cos(this.t * 2.1 + j.seed) * .45; want = 165; } if (far > 640) { const w = Math.atan2(j.x, j.z), k = sat((far - 640) / 120); yaw = j.yaw + wrapPi(w - j.yaw) * Math.max(k, .4); } if (j.y < gy + 75) pitch = Math.max(pitch, .35 + sat((gy + 75 - j.y) / 60) * .6); else if (j.y > 370) pitch = Math.min(pitch, -.15); steer(j, yaw, clamp(pitch, -.8, .85), .82, dt); j.sp = damp(j.sp, want - j.pitch * 20, .7, dt); j.burn = damp(j.burn, want > 150 ? 1 : .35, 2, dt); this._go(j, dt);
    if (j.y < gy + 4) j.y = gy + 4; this._hurtSmoke(j, dt);
  }
  _hurtSmoke(j, dt) {
    if (j.hp < 45) { j.sm = (j.sm || 0) - dt; if (j.sm <= 0) { j.sm = .16; this.v.jets.spark(j, this.v.fx, 0); } } j.fb = (j.fb || 0) - dt; if (j.fb <= 0) { j.fb = .3; const c = this.v.cam; if (Math.hypot(j.x - c.x, j.y - c.y, j.z - c.z) < (this.flying ? 110 : 190) && this.snd.once('flyby', 1.4)) this.snd.at('flyby', j.x, j.y, j.z, { v: 1.3, ref: 70, max: 600, dull: 600, thru: true, r: .85 + Math.random() * .4 }); }
  }
  _botFire(j, q, d, aim) {
    j.shotT = this.t;
    const c = this.v.cam, near = Math.hypot(j.x - c.x, j.y - c.y, j.z - c.z), R = Math.random; if (near < 900) { const dx = q.x - j.x + (q.vx || 0) * d / 900 + (R() - .5) * 9, dy = q.y - j.y + (q.vy || 0) * d / 900 + (R() - .5) * 9, dz = q.z - j.z + (q.vz || 0) * d / 900 + (R() - .5) * 9, l = Math.hypot(dx, dy, dz); this.v.jets.tracer(this.v.fx, j.x + dx / l * 6, j.y + dy / l * 6, j.z + dz / l * 6, dx / l, dy / l, dz / l, 0, q.me); this.fa.gun(j, near); }
    const k = .42 * (1 - d / 760) * aim; if (q.me) { if (R() < k) this._bitten(4 * (BITE[this.level] || .7), j, .07); else if (near < 200 && this.snd.once('zip', .12)) this.snd.play('whiz', { v: .7, r: .6 + R() * .3, pan: R() * 1.6 - .8 }); } else if (R() < k) this._hurt(q, q.human ? 4 * (BITE[this.level] || .7) : 5, j, 'jet');
  }
  /** Your jet took a hit. */
  _bitten(n, by, sh) { const p = this.me; if (this.ses.cheat.god || p.st === 'gone') return; p.hp -= n; p.hitT = this.t; p.hurtBy = by; this.v.hurt = Math.min(.5, this.v.hurt + .12 + n * .008); this.v.shake(sh); this.buzz(Math.min(1, .35 + n / 45), .7, 170); if (by) this.ses.ov.from(by.x, by.z); this.snd.play('hull' + (Math.random() * 2 | 0), { v: .9, r: .85 + Math.random() * .3 }); }
  _botRocket(j, q) { dirFrom(j.yaw, j.pitch, V); q.mAt = this.t; this.tell('o', j.id, this.idOf(q), ...[j.x + V.x * 6, j.y - 1.5, j.z + V.z * 6, V.x, V.y, V.z].map(v => Math.round(v * 100) / 100)); this.msls.push({ x: j.x + V.x * 6, y: j.y - 1.5, z: j.z + V.z * 6, dx: V.x, dy: V.y, dz: V.z, sp: j.sp + 40, t: 0, j: q, by: j, sm: 0 }); if (q === this.me) this.mAt = this.t; this.snd.at('mslfire', j.x, j.y, j.z, { v: 1.1, ref: 90, max: 800, dull: 500, hr: false, thru: true }); }
  _hurt(j, n, by, w) {
    if (j.st !== 'fly') return; if (by.me && j.human) n = Math.round(n * .5); j.hp -= n; j.hitT = this.t; j.by = by; if (by.me) { j.tagT = this.t; const s = this.ses; s.ov.num(j, n, ''); s.ov.mark('hit'); this.snd.play('hit' + (Math.random() * 2 | 0), { v: 1.2 }); this.jetDmg += n; s.dmg += n; if (!j.tgt || this.r() < .3) j.tgt = this.flying ? this.me : null; } if (j.human) { j.hp = Math.max(1, j.hp); this.tell('j', this.idOf(by), j.id, Math.round(n * 10) / 10); return; } if (!this.host) { j.hp = Math.max(1, j.hp); if (by.me) this.tell('j', this.ses.me.id, j.id, n); return; } if (by.human && (!j.tgt || this.r() < .3)) j.tgt = by; if (j.hp > 0) return; this.tell('z', this.idOf(by), j.id, w); this._down(j, by, w);
  }
  /** A bot's jet is done for. */
  _down(j, by, w) {
    j.net = false; j.st = 'dying'; j.dt = this.r.range(1.6, 4); j.spin = this.r.range(1.5, 4) * (this.r() < .5 ? -1 : 1); j.hp = 0; this.v.jets.boom(this.v.fx, j.x, j.y, j.z, .55); this.fa.boom(j.x, j.y, j.z, .8); this._feed(by, j, w); if (this.r() < .66) { if (this.host) this.pool.push(j.n); if (this.pilots.length < 14) this.pilots.push({ x: j.x, y: j.y + 3, z: j.z, vx: j.vx * .35, vy: 26, vz: j.vz * .35, t: 0, s: this.r() * 6 }); } else this.fallen++;
    if (by && by.me) this._ace(j); this.count();
  }
  /** One more for you. */
  _ace(j) { { const s = this.ses, k = s.k; this.jetKills++; if (k.left > 0) k.mult = Math.min(5, k.mult + 1); else k.mult = 1; k.left = 1; const c = s.earn(150 * k.mult); s.hud.kill(j.name, c, [['JET DOWN', 0, '#fff']]); s.ov.mark('kill'); this.snd.play('kill', { v: .66 }); s.xp(120); s.quest('jet'); if (this.jetKills % 5 === 0) s.hud.shout(this.jetKills + ' JETS DOWN', this.jetKills === 5 ? 'Ace' : 'Keep going', '#fff'); } }
  _dying(j, dt) { j.dt -= dt; j.pitch = clamp(j.pitch - .55 * dt, -1.25, 1); j.roll += j.spin * dt; j.burn = damp(j.burn, 0, 2, dt); j.sp = damp(j.sp, 150, .5, dt); this._go(j, dt); j.sm = (j.sm || 0) - dt; if (j.sm <= 0) { j.sm = .045; this.v.jets.spark(j, this.v.fx, 2); } const g = this.height(j.x, j.z); if (j.dt <= 0 || j.y < g + 2) { j.st = 'gone'; this.v.jets.boom(this.v.fx, j.x, Math.max(j.y, g + 1), j.z, 1.25); this.fa.crash(j.x, j.y, j.z); } }
  _feed(by, on, w) { const s = this.ses, T = s.tape; if (T && !T.done && by !== undefined) T.wait.push({ t: "feed", by, on, w }); const f = a => a && (a.me ? s.me : { id: a.id, name: a.name, team: 0, kind: 'bot', alive: true }); s.hud.feed({ by: f(by), on: f(on), w }, s.me, s.sim); }

  // --------------------------------------------------------------------------------------------- bailing out, and the ground
  eject() {
    const p = this.me, ses = this.ses, sim = ses.sim, W0 = sim.W, me = ses.me; if (!this.flying || this.over) return; this.flying = false; this.ground = true; this.snd.play('eject', { v: 1 }); this.v.shake(.6); this.buzz(1, .8, 380); this.v.white = .55; if (p.hp > 0 || p.st === 'doomed') this.jets.push({ ...p, me: false, id: 'wreck', name: '', st: 'dying', dt: Math.max(1.2, p.boomT || 3.5), spin: 1.6, pitch: p.pitch, hp: 0, tgt: null }); p.st = 'gone';
    this._first();
    const L = W0.ffa.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), t = L[Math.floor(this.r() * L.length * .7)]; me.inMenu = false; me.load = ses.prof.loadout(); sim.spawn(me, { x: p.x, y: p.y + 2, z: p.z, yaw: p.yaw }); ses.set('play'); Object.assign(me, { vx: (p.vx || 0) * .8, vy: 34, vz: (p.vz || 0) * .8, ground: false, shield: 99, pitch: -.25 }); me.hang = this._hang(me, t, 66); this.drop = 1; this.fallT = 0; this.count(); ses.hud.shout('YOU BAILED OUT', this.left - 1 + ' birds still want you dead', '#fff');
  }
  /** The first of us reaches the ground: everyone who bailed out earlier is already down there, and a few more jets came down meanwhile. */
  _first() {
    if (this.opened || !this.host) return; this.opened = 1; const ses = this.ses, sim = ses.sim; let n = 0; const lim = this.crowd; while (this.pool.length > lim * 1.5) { this.pool.pop(); this.fallen++; } const land = k => { const b = this._bird(k); if (!b) return; sim.spawn(b); b.shield = 0; n++; }; while (this.pool.length && n < lim) land(this.pool.shift()); const c = this.v.cam, ups = this.ai.filter(j => j.st === 'fly').sort((a, b) => Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(a.x - c.x, a.z - c.z)); while (n < lim && ups.length > 6) { const j = ups.shift(); j.st = 'gone'; land(j.n); }
  }
  /** Pilot number k, on foot. */
  _bird(k) { const s = this.ses.sim; if (s.actors.has('b' + k)) return null; return this.ses.bot(0, k); }
  _hang(a, t, at) { const g = this.height(t.x, t.z); return { open: 0, t: 0, tx: clamp(t.x, -54, 54), tz: clamp(t.z, -44, 44), at: Math.max(24, Math.min(at, a.y - g + 26)), g }; }
  /** Before each step of the ground fight: drop the shield, clear away the dead and send in the next parachute. */
  before(dt) {
    const s = this.ses.sim, me = this.ses.me; if (this.dead) return; if (this.ground && me.alive && me.shield > 5 && (!me.hang || me.hang.open)) me.shield = me.hang ? .6 : 2.4; if (this.ground && me.hang && me.hang.open === 1 && !me.hang.told) { me.hang.told = 1; this.snd.play('chute', { v: .8 }); this.buzz(.6, .3, 240); this.v.dip.v -= 2; this.v.shake(.4); }
    if (this.drop && me.alive && !me.hang) { this.drop = 0; this.fallT = 0; this.ses.hud.shout('STAY ALIVE', this.left - 1 + ' enemies left', '#fff'); }
    if (!this.host || !this.ground && !s.list.some(a => a.human && a !== me && a.alive)) return; this._first(); const solo = this.alone;
    let n = 0; for (const a of s.list) if (a.kind === 'bot') { if (a.alive) n++; else if (a.deadT > 2.5) s.remove(a.id); } this.trickle -= dt; if (this.trickle > 0 || n >= this.crowd || this.over && !this.watching && solo) return; this.trickle = n < 3 ? this.r.range(1.5, 3) : this.watching ? this.r.range(2, 4) : this.r.range(5, 9);
    let who = this.pool.shift(), x = this.r.range(-50, 50), z = this.r.range(-42, 42), y = this.r.range(110, 170); if (!who) { const ups = this.ai.filter(j => j.st === 'fly'); if (!ups.length) return; const j = ups.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; who = j.n; j.st = 'dying'; j.dt = this.r.range(1.6, 3.6); j.spin = 2; j.by = null; x = clamp(j.x, -70, 70); z = clamp(j.z, -60, 60); y = Math.max(80, j.y); this.v.jets.boom(this.v.fx, j.x, j.y, j.z, .5); }
    const b = this._bird(who); if (!b) return; s.spawn(b, { x, y, z, yaw: this.r() * 6 }); b.ground = false; b.shield = 0; b.vy = -20; b.hang = this._hang(b, this.r.pick(s.W.ffa), 52); b.hang.open = 1; this.count();
  }
  /** Somebody on the ground died. */
  gone(e) { this.count(); if (e.on !== this.ses.me && !this.over) { if (this.others === 0 && this.alone) this._finish(true, ''); else if (this.others === 9 || this.others === 4 || this.others === 1) this.ses.hud.shout(this.others === 1 ? 'ONE LEFT' : `TOP ${this.others + 1}`, '', '#fff'); } }
  /** You died on the ground. */
  shot(e) { const b = e.by && e.by !== this.ses.me ? e.by : null; this._finish(false, e.by && e.by !== this.ses.me ? 'Killed by ' + e.by.name : 'You did not make it', 2.4, b && this._who(b, 'on the ground')); }
  /** Who took you out, for the last screen. Pilots get the look and the gun they would have landed with. */
  _who(b, how) { if (!b.look) { const W = this.wear || (this.wear = wardrobe(this.r)); b.look = this.r.pick(W.looks).slice(); b.load = botLoadout(this.r, W); } const g = b.guns ? b.guns[0] : null, L = b.load; return { name: b.name, look: b.look, gun: g ? g.id : L ? L.guns[0] : 'warden', skin: g ? g.skin : L ? L.skins[L.guns[0]] : 'stock', kills: b.kills || 0, how }; }

  // ------------------------------------------------------------------------------------------------------------- the result
  _finish(won, why, t = 1.8, by) { if (this.over) return; this.count(); this.over = { won, why, t, by, place: won ? 1 : this.others + 1, time: this.t }; this.left = won ? 1 : this.others; if (won) { this.ses.slow = 1.1; this.ses.me.shield = 99; this.ses.hud.shout('VICTORY', 'Last bird standing', '#fff'); } }
  _place() {
    const s = this.ses, o = this.over, a = s.me, m = s.match, d = s.prof.d; s.earn(Math.round((TOTAL - o.place) * 45 + (o.won ? 6000 : o.place <= 3 ? 2500 : o.place <= 10 ? 1000 : 0))); s.xp(200 + (TOTAL - o.place) * 14 + (o.won ? 900 : 0)); const mi = { mode: 'air', map: 'war', online: !!s.match.real }; s.quest('match', mi); if (o.won) { s.quest('win', mi); s.prof.mark('won', 'war'); } s.flush(); const vip = Math.round(m.coins * .2), D = d.stats, best = { jets: this.jetKills > (D.jets || 0) && this.jetKills > 0, time: o.time > (D.longest || 0) }; D.jets = Math.max(D.jets || 0, this.jetKills); D.longest = Math.max(D.longest || 0, Math.floor(o.time)); if (d.vip) s.prof.coins(vip); s.prof.matchDone({ won: o.won, draw: false, kills: a.kills + this.jetKills, deaths: o.won ? 0 : 1, assists: a.assists, dealt: a.dealt, best: a.best, mvp: o.won, caps: 0 });
    s.set('over'); this.snd.play(o.won ? 'victory' : 'defeat', { v: .75, ui: 1 }); const g = a.guns[0] || {}; s.ui.placed({ tape: s.tape, best, dealt: a.dealt + this.jetDmg, by: o.by || null, me: { name: a.name, look: a.look, gun: g.id, skin: g.skin }, lv0: m.lv0, xp0: m.xp0, won: o.won, why: o.why, place: o.place, total: TOTAL, jets: this.jetKills, kills: a.kills, time: o.time, coins: m.coins + (d.vip ? vip : 0), xp: m.xp }); s.prof.save(); if (s.onMatch) s.onMatch();
  }

  // ------------------------------------------------------------------------------------------------------- what the eye sees
  /** Put the camera in the cockpit, or watch the wreck. Returns false once the player is on foot. */
  cam(c, dt, V0) {
    const p = this.me; if (this.watching) return this._follow(c, dt, V0); if (this.ground) return false; const k = this.k ?? 1; if (this.over && p.st === 'gone') { const q = this.eye || p; c.x = damp(c.x, q.x - Math.sin(-q.yaw) * -34, 2, dt); c.y = damp(c.y, q.y + 12, 2, dt); c.z = damp(c.z, q.z + Math.cos(q.yaw) * 34, 2, dt); c.yaw = Math.atan2(-(q.x - c.x), -(q.z - c.z)); c.pitch = Math.atan2(q.y - c.y, Math.hypot(q.x - c.x, q.z - c.z)); c.roll = damp(c.roll || 0, 0, 3, dt); return true; }
    // drawn between two steps of the flight model, and the horizon only leans a little however hard the jet banks: left stays left
    const N = this.nose = p.px === undefined ? { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, roll: p.roll } : { x: mix(p.px, p.x, k), y: mix(p.py, p.y, k), z: mix(p.pz, p.z, k), yaw: p.pyaw + wrapPi(p.yaw - p.pyaw) * k, pitch: mix(p.ppitch, p.pitch, k), roll: mix(p.proll, p.roll, k) }; this.kr = damp(this.kr, 0, 16, dt);
    if (this.chase) { const A = this.aim, wy = N.yaw + wrapPi(A.yaw - N.yaw) * .5, wp = N.pitch + (A.pitch - N.pitch) * .5; this.cy = this.cy === undefined ? wy : this.cy + wrapPi(wy - this.cy) * (1 - Math.exp(-12 * dt)); this.cp = damp(this.cp ?? wp, wp, 12, dt); dirFrom(this.cy, this.cp, V); c.x = N.x - V.x * 17; c.y = N.y - V.y * 17 + 4.6; c.z = N.z - V.z * 17; c.yaw = this.cy; c.pitch = this.cp - .05; c.roll = damp(c.roll || 0, N.roll * .1, 8, dt); }
    else { this.cy = undefined; c.x = N.x; c.y = N.y; c.z = N.z; c.yaw = N.yaw; c.pitch = N.pitch; c.roll = damp(c.roll || 0, N.roll * .24, 10, dt); } const f = V0.opt.fov + (p.on ? 9 : 0) + clamp((p.sp - 150) * .03, -2, 4); V0.fov = damp(V0.fov, f, 3.5, dt); V0.lines = damp(V0.lines, p.on ? .8 : sat((p.sp - 165) / 160) * .5, 5, dt); this.eye = { x: p.x, y: p.y, z: p.z, yaw: p.yaw }; return true;
  }
  // --------------------------------------------------------------------------------------------------- staying to watch
  /** Out of the fight but not out of the room: everybody else carries on until one bird is left. */
  watch() { this.watching = 1; this.flying = false; this.ground = true; this.drop = 0; this.trickle = .6; const k = this.me.hurtBy; this.ses.spec = k && k.st === 'fly' ? k : null; if (!this.ses.spec) this.look(1); }
  look(d) { const s = this.ses, L = [...s.sim.list.filter(a => (a.alive || a === s.spec) && a !== s.me), ...this.jets.filter(j => j.st === 'fly' || j === s.spec)]; if (!L.length) return; const i = L.indexOf(s.spec); s.spec = L[((i < 0 ? 0 : i + d) + L.length) % L.length]; }
  _follow(c, dt, V0) {
    const j = this.ses.spec; if (!j || j.st === undefined) return false; const k = this.k ?? 1, x = mix(j.px ?? j.x, j.x, k), y = mix(j.py ?? j.y, j.y, k), z = mix(j.pz ?? j.z, j.z, k), n = this.was !== j; this.was = j; dirFrom(j.yaw, j.pitch * .7, V); const q = n ? 1 : 1 - Math.exp(-5 * dt); c.yaw += wrapPi(j.yaw - c.yaw) * q; c.pitch += (j.pitch * .7 - .1 - c.pitch) * q; c.roll = damp(c.roll || 0, j.roll * .15, 5, dt); dirFrom(c.yaw, c.pitch + .1, V); c.x = x - V.x * 24; c.y = y - V.y * 24 + 6; c.z = z - V.z * 24; V0.fov = damp(V0.fov, 64, 4, dt); V0.lines = damp(V0.lines, 0, 5, dt); return true;
  }
}
