// Empire: two armies in the desert, no guns. They form up, somebody shouts, and only one side walks away. Everything here is the
// game itself: who does what, arrows and spears in flight, horses, the bombing, and how a soldier thinks. js/render/legion.js draws it.
import { WEAPONS } from '../data/weapons.js';
import { step as walk, MV } from './movement.js';
import { clamp, dirFrom, makeRng, wrapPi, DEG, TAU } from '../util.js';

export const FORM = 15, SEAT = .98, ARMY = 50, BOMB_FALL = 2.3, JET_SPEED = 215, JET_HIGH = 78, RAID_LEAD = 5.2;
const FRONT = 60, D = { x: 0, y: 0, z: 0 }, HYP = Math.hypot, num = a => a.kind === 'me' || String(a.id)[0] !== 'b' ? 0 : parseInt(String(a.id).slice(1)) || 0;
/** What each soldier is, from their number: the leader, riders, flags, archers, and spears. */
export const ROLE = { foot: 0, bow: 1, ride: 2, flag: 3, lead: 4 };
export const roleOf = a => { if (a.role9 !== undefined) return a.role9; const n = num(a); if (!n) return 0; const k = (n - 1) >> 1; return k === 0 ? 4 : k < 9 ? 2 : k < 12 ? 3 : k < 25 ? 1 : 0; };
const LOOK = ['legion', 'archer', 'rider', 'legion', 'emperor'], LIFE = [200, 160, 220, 240, 700], HORSE = [0, 0, 330, 0, 800];

export class Empire {
  constructor(s) {
    this.s = s; this.t = 0; this.live = false; this.darts = []; this.stuck = []; this.loose = []; this.raids = []; this.nextRaid = 22; this.raidN = 0; this.fell = [0, 0]; this.gone = [false, false]; this.lost = [0, 0]; this.cnt = new Map(); this.cntT = 0; this.uid = 1; this.frame = 0; this.first = [0, 0]; const H = s.W.height; this.h = H || ((x, z) => { const q = s.W.bvh.ray(x, 40, z, 0, -1, 0, 80); return q ? q.y : 0; });
  }
  // ---------------------------------------------------------------------------------------------------------- the armies
  get mine() { if (!this._me || !this.s.actors.has(this._me.id)) this._me = [...this.s.actors.values()].find(a => a.kind === 'me'); return this._me ? this._me.team : 0; }
  n(t) { let n = 0; for (const a of this.s.actors.values()) if (a.team === t && a.alive) n++; return n; }
  /** Everybody is there from the first second. Bots with odd numbers fight for the first army, even ones for the second. */
  fill(ses) { if (this.set) return; this.set = 1; const h = [0, 0]; for (const a of this.s.actors.values()) if (a.human) h[a.team]++; for (let k = 0; k < ARMY; k++) for (const t of [0, 1]) if (k < ARMY - h[t]) ses.bot(t, k * 2 + 1 + t); ses.bn = 101; }
  sides() { const s = this.s, H = s.list.filter(a => a.human && a.kind !== 'me'); H.forEach((a, i) => { a.team = i % 2 ? 0 : 1; }); for (const a of s.actors.values()) { a.role9 = undefined; if (a.kind === 'bot') a.team = num(a) % 2 ? 0 : 1; s.equip(a, a.load); a.hp = a.max; } }
  open() { return !this.live && this.t < FORM - 3 && this.n(0) + this.n(1) > 20; }
  /** Somebody new takes over from a foot soldier. */
  seat() { const s = this.s, c = [0, 0]; for (const a of s.actors.values()) if (a.human) c[a.team]++; const t = c[0] <= c[1] ? 0 : 1, L = s.list.filter(a => a.kind === 'bot' && a.team === t && a.alive && roleOf(a) === 0); if (L.length) s.remove(L[L.length - 1].id); return t; }
  leave() {}
  side(a, t) { a.team = t; this._dress(a); }
  adopt() {}
  equip(a) {
    const r = roleOf(a), hu = a.human; a.role = r; if (a.load !== a.wload) a.load0 = a.load; a.mods = { speed: r === 1 ? 1 : 1.04, slide: 1, jumps: 0, reload: 1, regen: hu ? 1 : 0, cd: 1, crit: 0, vamp: 0, scav: false, blast: false, magnet: 1 }; a.max = hu ? 260 : LIFE[r]; const G = hu ? ['warbow', 'javelin', 'spear'] : r === 1 ? ['warbow', null, 'spear'] : r === 3 ? [null, null, 'spear'] : [null, 'javelin', 'spear'];
    a.guns = G.map(id => id && { id, mag: WEAPONS[id].mag || 0, res: WEAPONS[id].reserve || 0, skin: 'stock' }); a.slot = !hu && r === 1 ? 0 : 2; a.reload = null; a.swap = 0; a.leth = null; a.wload = { guns: G, skins: {}, abil: [], pass: [], leth: null }; a.load = a.wload; a.mount = HORSE[r] ? { hp: HORSE[r], max: HORSE[r] } : null; this._dress(a); return true;
  }
  /** Your own side is always the blue one. */
  _dress(a) { if (!a.look0) a.look0 = a.look; const t = a.team === this.mine ? 0 : 1, k = LOOK[a.role || 0] + t; if (!Array.isArray(a.look) || a.look[0] !== k) a.look = [k]; }
  /** One life each: only those who have not been on the field yet come in. */
  wait(a) { return a.been === this ? 1e9 : 0; }
  /** A place in the ranks. Forward is towards the other army. */
  post(a, _, st) {
    if (st !== undefined) { /* told by the network: in the saddle or not */ if (st === 12 && !a.mount) { const m = a.role === 4 ? 800 : 330; a.mount = { hp: m, max: m, net: 1 }; } else if (st !== 12 && a.mount && this.live) this._unhorse(a); return; }
   
    if (a.post9) return a.post9; const n = num(a), k = n ? (n - 1) >> 1 : -1, r = roleOf(a), s = a.team ? 1 : -1; let d = 0, z = 0; if (r === 4) { d = -7; z = 0; } else if (r === 2) { const i = k - 1, w = i % 2 ? 1 : -1; d = (i >> 2) * 3.6; z = w * (24.5 + (i >> 1 & 1) * 3.4); } else if (r === 3) { d = 5.6; z = [0, -13, 13][k - 9]; } else if (r === 1) { d = 8.6; z = (k - 12 - 6) * 2.9; } else if (k < 0) { d = 0; z = 0; const H = this.s.list.filter(q => q.human && q.team === a.team).sort((p, q) => p.id < q.id ? -1 : 1).indexOf(a); if (H > 0) { d = 2.6; z = (H % 2 ? 1 : -1) * (H + 1 >> 1) * 1.6; } } else { const i = k - 25, q = i < 12; d = q ? 0 : 2.6; const j = q ? i : i - 12; z = q ? (j < 6 ? j - 6.2 : j - 4.8) * 3.0 : (j - 6) * 3.0; }
    const x = s * (FRONT + d); return a.post9 = { x, z, y: this.h(x, z), yaw: s > 0 ? Math.PI / 2 : -Math.PI / 2 };
  }
  spawnPoint(a) { a.been = this; const p = this.post(a); return { x: p.x, y: p.y + .02, z: p.z, yaw: p.yaw }; }
  /** Fall in as another soldier: the count of the living stays honest. */
  again(me) {
    const s = this.s; if (!me || me.alive || s.state !== 'live' || me.deadT < 2.2) return false; let b = null, bs = -1e9; for (const a of s.actors.values()) { if (a.kind !== 'bot' || !a.alive || a.team !== me.team || a.role === 4) continue; let d = 60; for (const v of s.actors.values()) if (v.alive && v.team !== a.team) d = Math.min(d, HYP(v.x - a.x, v.z - a.z)); const v = -Math.abs(d - 26) + a.hp * .05 + (a.mount ? 4 : 0); if (v > bs) { bs = v; b = a; } } if (!b) return false;
    const at = { x: b.x, y: b.y, z: b.z, yaw: b.yaw }, m = b.mount; if (!s.host) s.net.push(['q', me.id, 7, num(b), 0]); s.remove(b.id); me.been = this; s.spawn(me, at); me.mount = m ? { ...m } : null; me.shield = .6; s.ev.push({ t: 'empire', k: 'again', a: me, on: b }); return true;
  }
  get spare() { let n = 0; for (const a of this.s.actors.values()) if (a.kind === 'bot' && a.alive && a.team === this.mine && a.role !== 4) n++; return n; }
  // ------------------------------------------------------------------------------------------------------------- online
  pack() { return [Math.round(this.t * 100), this.live ? 1 : 0, this.fell[0], this.fell[1], this.raidN, this.gone[0] ? 1 : 0, this.gone[1] ? 1 : 0]; }
  read(z, age, hard) { const t = z[0] / 100 + (this.s.state === 'live' ? age || 0 : 0); if (hard || Math.abs(t - this.t) > .5) this.t = t; if (z[1] && !this.live) this._charge(hard); this.fell = [z[2] | 0, z[3] | 0]; this.gone = [!!z[5], !!z[6]]; }
  news(a, k, i, v) { const s = this.s; if (k === 5) { if (a.human || a.kind !== 'me') this._raid(i, v); } else if (k === 6) { const j = this.loose.findIndex(h => h.id === i); if (j >= 0) this.loose.splice(j, 1); } else if (k === 7 && s.host) { const b = s.actors.get('b' + i); if (b && b.kind === 'bot' && b.team === a.team) s.remove(b.id); } }
  // ------------------------------------------------------------------------------------------------------ rules of the field
  get truce() { return !this.live; }
  busy() { return !this.live; }
  move(a, inp, dt, mod, ev) {
    const m = a.mount; if (m) { mod.speed *= inp.sprint ? 1.62 : 1.35; inp.slide = inp.slideP = false; } if (inp.ads && !m) mod.speed *= .9; if (this.gone[a.team]) mod.speed *= .97; const ax = a.vx, az = a.vz; walk(a, inp, dt, this.s.W, mod, ev); if (m) { /* a horse does not turn on the spot */ const k = 1 - Math.exp(-(a.ground ? 4.6 : 1.5) * dt); a.vx = ax + (a.vx - ax) * k; a.vz = az + (a.vz - az) * k; a.eye = MV.EYE + SEAT; a.step = (a.step || 0) * .9; if (this.live) this._trample(a, m); }
    if (!this.live && a.human) { const s = a.team ? 1 : -1; if (a.x * s < FRONT - 3) { a.x = s * (FRONT - 3); a.vx = 0; } }
  }
  _trample(a, m) { const s = this.s, sp = HYP(a.vx, a.vz); if (sp < 7.5) return; const fx = a.vx / sp, fz = a.vz / sp; for (const v of s.actors.values()) { if (!v.alive || v.team === a.team || v.mount) continue; const dx = v.x - a.x - fx * .9, dz = v.z - a.z - fz * .9; if (dx * dx + dz * dz > 1.5 || Math.abs(v.y - a.y) > 1.6) continue; const k = m.hit || (m.hit = new Map()); if (s.time - (k.get(v.id) ?? -9) < 1.6) continue; k.set(v.id, s.time); s.hurt(v, 95, a, { w: 'horse', head: false, crit: false, x: v.x, y: v.y + 1, z: v.z, kx: fx * 9, ky: 4.5, kz: fz * 9 }); s.ev.push({ t: 'empire', k: 'trample', a, on: v }); } }
  /** Half of what hits a rider hits the horse. Shields stop some of what comes from the front. */
  soak(v, amt, a, o, f) {
    const s = this.s; if (!this.live) return 0; if (a && a.kind === 'bot') amt *= v.human ? .8 : .125 * clamp(Math.sqrt((s.score[v.team] + 2) / (s.score[a.team] + 2)), .55, 1.8); /* fewer birds fight harder: a battle, not a car crash */ if (a && this.gone[a.team]) amt *= .85; const from = o.w === 'warbow' || o.w === 'javelin' || o.w === 'spear'; if (from && a && !v.mount && (v.role === 0 || v.role === 3) && v.slot !== 0 && !v.melee) { const c = Math.cos(wrapPi(v.yaw - Math.atan2(-(a.x - v.x), -(a.z - v.z)))); if (c > .35 && s.rng() < (v.human ? .22 : .38)) { amt *= .15; s.ev.push({ t: 'empire', k: 'block', on: v, x: v.x - Math.sin(v.yaw) * .6, y: v.y + 1.1, z: v.z - Math.cos(v.yaw) * .6 }); } }
    if (v.mount) { const m = v.mount, h = amt * (o.w === 'airstrike' ? .7 : .5); m.hp -= h; amt -= o.w === 'airstrike' ? h * .5 : h; if (m.hp <= 0) this._unhorse(v, o); } void f; return Math.max(1, Math.round(amt));
  }
  _unhorse(v, o = {}) { v.mount = null; v.eye = MV.EYE + SEAT * .6; v.vy = Math.max(v.vy, 3.2); v.ground = false; this.s.ev.push({ t: 'empire', k: 'horse', a: v, kx: o.kx || 0, kz: o.kz || 0 }); }
  died(v, a) {
    const s = this.s; this.lost[v.team]++; if (v.mount) { const n = num(v) || 200 + (v.kills | 0) + s.time * 10 % 90 | 0, w = (n * 2.399) % TAU; this.loose.push({ id: n, x: v.x, y: v.y, z: v.z, yaw: v.yaw, w, t: 0, v: 9, team: v.team, lead: v.role === 4 }); v.mount = null; }
    if (v.role === 4 && !this.gone[v.team]) { this.gone[v.team] = true; s.ev.push({ t: 'empire', k: 'lead', on: v, by: a, team: v.team }); if (a && a.mine) a.hp = a.max; }
  }
  // ----------------------------------------------------------------------------------------------- arrows and spears in flight
  /** Called for every shot, on every machine. Only the shooter's own does harm. */
  fly(a, g, w, yaw, pitch, spread, seed, real) { const r = makeRng(seed), an = r() * TAU, q = Math.sqrt(r()) * spread * DEG, W = w.dart; dirFrom(yaw + Math.cos(an) * q, pitch + W.up + Math.sin(an) * q, D); const ey = a.y + a.eye; this.darts.push({ id: this.uid++, k: W.k, a, w, x: a.x + D.x * .5, y: ey + D.y * .5 - .04, z: a.z + D.z * .5, vx: D.x * W.v + a.vx * .25, vy: D.y * W.v, vz: D.z * W.v + a.vz * .25, g: W.g, t: 0, d: 0, real }); this.s.ev.push({ t: 'shot', a, g, w, tr: [] }); }
  _darts(dt) {
    const s = this.s, L = this.darts; for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.t += dt; q.vy -= q.g * dt; const v = HYP(q.vx, q.vy, q.vz), l = v * dt, dx = q.vx / v, dy = q.vy / v, dz = q.vz / v, h = s.trace(q.x, q.y, q.z, dx, dy, dz, l, q.a);
      if (h.actor && !(h.actor.shield > 0)) { const on = h.actor, x = q.x + dx * h.d, y = q.y + dy * h.d, z = q.z + dz * h.d, head = h.part === 'head'; if (q.real) s.hurt(on, q.w.dmg * (head ? q.w.hs : h.part === 'legs' ? .85 : 1) * (q.d > q.w.fall[0] ? .85 : 1), q.a, { w: q.w.id, head, crit: false, x, y, z, far: q.d }); s.ev.push({ t: 'empire', k: 'stab', q, on, x, y, z, part: h.part }); L.splice(i, 1); continue; }
      if (h.d < l && !h.actor) { q.x += dx * h.d; q.y += dy * h.d; q.z += dz * h.d; const e = { t: 'empire', k: 'stick', q, x: q.x, y: q.y, z: q.z, mat: h.mat, nx: h.nx, ny: h.ny, nz: h.nz }; s.ev.push(e); if (q.k === 1) { const o = { x: q.x, y: q.y, z: q.z, id: q.id }; this.stuck.push(o); e.o = o; if (this.stuck.length > 60) this.stuck.shift(); } L.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.d += l; if (q.t > 7 || q.y < -30) L.splice(i, 1);
    }
  }
  // ------------------------------------------------------------------------------------------------------------ the bombing
  /** Everybody works out the same three jets and the same bombs from two numbers. */
  _raid(seed, at) {
    const r = makeRng(seed), cx = Math.floor(at / 50) * 6 - 120, cz = (at % 50) * 6 - 120, w = r() * TAU, dx = Math.sin(w), dz = Math.cos(w), bombs = [], jets = [0, 1, 2].map(j => ({ j, side: (j - 1) * 27 + (r() - .5) * 5, back: j === 1 ? 0 : 34, seed: r() }));
    for (const J of jets) for (let i = 0; i < 11; i++) { const al = (i - 5) * 12.5 + (r() - .5) * 9, si = J.side + (r() - .5) * 9, x = clamp(cx + dx * al + dz * si, -150, 150), z = clamp(cz + dz * al - dx * si, -140, 140), hit = RAID_LEAD + (al + J.back) / JET_SPEED + .5 + i * .05; bombs.push({ x, z, y: this.h(x, z), hit, r: 8.2 + r() * 2, j: J.j, spin: r() * TAU, done: 0, sx: x - dx * 62, sz: z - dz * 62 }); }
    const R = { t: 0, seed, cx, cz, dx, dz, w, jets, bombs, big: 0 }; this.raids.push(R); this.raidN++; this.s.ev.push({ t: 'empire', k: 'raid', R });
  }
  _raids(dt) {
    const s = this.s; if (s.host && this.live && (this.nextRaid -= dt) <= 0) { this.nextRaid = 34 + s.rng() * 12; let x = 0, z = 0, n = 0; for (const a of s.actors.values()) if (a.alive) { x += a.x; z += a.z; n++; } if (n > 8) { const at = clamp(Math.round((x / n + s.rng.range(-12, 12) + 120) / 6), 0, 40) * 50 + clamp(Math.round((z / n + s.rng.range(-10, 10) + 120) / 6), 0, 40), seed = s.rng() * 2900 | 0, me = s.list.find(a => a.mine); if (me) s.net.push(['q', me.id, 5, seed, at]); this._raid(seed, at); } }
    for (let i = this.raids.length - 1; i >= 0; i--) { const R = this.raids[i]; R.t += dt; if (!R.over && R.t > RAID_LEAD - .35) { R.over = 1; s.ev.push({ t: 'empire', k: 'over', R }); } for (const b of R.bombs) { if (!b.fall && R.t > b.hit - BOMB_FALL) { b.fall = 1; s.ev.push({ t: 'empire', k: 'bomb', b, R }); } if (!b.done && R.t >= b.hit) { b.done = 1; this._boom(b); } } if (R.t > 14) this.raids.splice(i, 1); }
  }
  _boom(b) { const s = this.s; s.ev.push({ t: 'empire', k: 'boom', b }); for (const v of [...s.actors.values()]) { if (!v.alive || !v.mine || v.shield > 0) continue; const dx = v.x - b.x, dy = v.y + .9 - b.y, dz = v.z - b.z, d = HYP(dx, dy, dz); if (d > b.r) continue; const k = 1 - clamp((d - 2) / b.r, 0, 1) * .8, q = 13 * k / (d || 1); s._take(v, Math.round(430 * k), null, { w: 'airstrike', kx: dx * q, ky: 7 + 5 * k, kz: dz * q }, 8); } }
  // ------------------------------------------------------------------------------------------------------------- every step
  _charge(quiet) { if (this.live) return; this.live = true; this.t = Math.max(this.t, FORM); for (const a of this.s.actors.values()) a.form = 0; if (!quiet) this.s.ev.push({ t: 'empire', k: 'charge' }); }
  step(dt) {
    const s = this.s; this.t += dt; this.frame++; if (!this.live) { s.left = s.mode.time; for (const a of s.actors.values()) { a.form = 1; a.shield = 0; } const k = Math.floor(FORM - this.t); if (k !== this.beat && k < 4 && k >= 0) { this.beat = k; s.ev.push({ t: 'empire', k: 'ready', n: k + 1 }); } if (this.t >= FORM && s.host || this.t > FORM + 1.5) this._charge(); }
    if (this.frame % 60 === 0) for (const a of s.actors.values()) if (a.kind === 'bot' && a.guns[0]) a.guns[0].res = 60; this._darts(dt); this._raids(dt); for (let i = this.loose.length - 1; i >= 0; i--) { const h = this.loose[i]; h.t += dt; if (h.v > .2) { h.yaw += wrapPi(h.w - h.yaw) * Math.min(1, dt * 2); h.x = clamp(h.x - Math.sin(h.yaw) * h.v * dt, -170, 170); h.z = clamp(h.z - Math.cos(h.yaw) * h.v * dt, -135, 135); h.y = this.h(h.x, h.z); h.v = Math.max(0, h.v - dt * (h.t > 1.2 ? 3.4 : 0)); } else h.v = 0; if (h.t > 70) this.loose.splice(i, 1); }
    for (const a of s.actors.values()) if (a.human && a.mine && a.alive) { const g = a.guns[0], j = a.guns[1]; if (g) g.res = 60; if (j && j.res < 3) for (let i = this.stuck.length - 1; i >= 0; i--) { const o = this.stuck[i]; if (HYP(o.x - a.x, o.z - a.z) < 1.5 && Math.abs(o.y - a.y) < 2.4) { this.stuck.splice(i, 1); o.took = 1; j.res++; s.ev.push({ t: 'empire', k: 'pick', a, o }); break; } } if (this.live && !this.first[0] && s.time) this.first[0] = 1; }
    if (this.frame % 30 === 1) { this.cnt.clear(); for (const a of s.actors.values()) if (a.alive && a.foe && a.foe.alive) this.cnt.set(a.foe.id, (this.cnt.get(a.foe.id) || 0) + 1); } if (this.frame % 6 === 1) { this.A = [...s.actors.values()].filter(a => a.alive); } s.score[0] = this.n(0); s.score[1] = this.n(1);
  }
  check() { const s = this.s; if (!this.live) return; const a = this.n(0), b = this.n(1); if (!a || !b) { this.how = 'all'; s.end(a ? 0 : b ? 1 : -1); } else if (s.left <= 0) { this.how = 'time'; s.end(a === b ? -1 : a > b ? 0 : 1); } }

  // --------------------------------------------------------------------------------------------------------- how soldiers think
  _go(a, wx, wz) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw), i = a.in; i.mx = c * wx - s * wz; i.mz = -s * wx - c * wz; }
  _face(a, yaw, rate, dt) { const d = wrapPi(yaw - a.yaw); a.yaw = wrapPi(a.yaw + clamp(d, -rate * dt, rate * dt)); return Math.abs(d); }
  think(a, b, dt) {
    const s = this.s, r = s.rng, i = a.in, R = a.role; Object.assign(i, { mx: 0, mz: 0, jump: false, slideP: false, slide: false, sprint: false, fire: false, fireP: false, ads: false, reload: false, slot: -1, melee: false, abil: -1, leth: false });
    if (!this.live) { // in the ranks
      const p = this.post(a); if (R === 4) { const w = this.t * .55, z = Math.sin(w) * 21, tx = p.x + (a.team ? 1 : -1) * 2.5, dx = tx - a.x, dz = z - a.z, d = HYP(dx, dz) || 1, left = FORM - this.t; if (left < 2.6) { this._face(a, p.yaw, 4, dt); return; } this._face(a, Math.atan2(-dx, -dz), 3.2, dt); this._go(a, dx / d * Math.min(1, d * .5) * .8, dz / d * Math.min(1, d * .5) * .8); return; }
      const dx = p.x - a.x, dz = p.z - a.z, d = HYP(dx, dz); this._face(a, p.yaw + Math.sin(s.time * .4 + b.seed) * .04, 3, dt); if (d > .35) this._go(a, dx / d * .5, dz / d * .5); return; }
    if (b.go0 === undefined) b.go0 = s.time + r() * .5 + (R === 1 ? .8 : 0) + (R === 2 ? .3 : 0); if (s.time < b.go0) return;
    // whom to go for
    b.per -= dt; if (b.per <= 0 || !a.foe || !a.foe.alive) { b.per = .5 + r() * .5; let best = null, bs = 1e9; const vx = -Math.sin(a.yaw), vz = -Math.cos(a.yaw); for (const v of this.A || s.actors.values()) { if (!v.alive || v.team === a.team) continue; const dx = v.x - a.x, dz = v.z - a.z, d = HYP(dx, dz); let c = d + (this.cnt.get(v.id) || 0) * (R === 1 ? 1.5 : 4) + (v === a.foe ? -3 : 0) - (v.human ? 2 : 0); if (R === 2) c -= (dx * vx + dz * vz) / (d || 1) * 7; if (v.role === 4 && d > 12) c += 8; if (c < bs) { bs = c; best = v; } } a.foe = best; } const v = a.foe; if (!v) return; a.tg = v;
    const dx = v.x - a.x, dz = v.z - a.z, d = HYP(dx, dz) || 1, ux = dx / d, uz = dz / d, to = Math.atan2(-ux, -uz), g = a.guns[a.slot], w = WEAPONS[g.id], dy = v.y + (v.mount ? 1.3 : .9) - (a.y + a.eye); let wx = ux, wz = uz, k = 1, face = to, turn = 8;
    b.st -= dt; if (b.st <= 0) { b.st = .5 + r() * 1.1; b.strafe = r() < .5 ? 1 : -1; b.mood = r(); }
    if (R === 2 || R === 4) { // ride through them, turn, come back
      if (a.mount) { if (d < 3 && !(b.pass > s.time)) { b.pass = s.time + 1.1 + r() * .8; b.px = -Math.sin(a.yaw); b.pz = -Math.cos(a.yaw); } const on = b.pass > s.time; if (on) { wx = b.px; wz = b.pz; face = d < 4.5 ? to : Math.atan2(-wx, -wz); turn = 7; } else { face = to; turn = 3.6; const c = Math.cos(wrapPi(to - a.yaw)); wx = -Math.sin(a.yaw); wz = -Math.cos(a.yaw); k = c > .2 ? 1 : .75; } i.sprint = true; } }
    if (R === 1) { if (d < 7 || a.slot === 2 && d < 13) { if (a.slot !== 2) i.slot = 2; } else if (a.slot !== 0) i.slot = 0; const far = Math.max(12, 40 + (b.seed % 17) - Math.max(0, this.t - 70) * .4); if (a.slot === 0) { k = d > far + 8 ? 1 : d > far ? .5 : 0; if (d < 20 && b.mood < .6) { k = -.7; } if (k <= 0 || k < 1) { wx = wx * k + Math.cos(to) * b.strafe * .18; wz = wz * k - Math.sin(to) * b.strafe * .18; k = 1; } i.sprint = d > far + 8; } else i.sprint = d > 5; }
    else if (R !== 2 && R !== 4 || !a.mount) { i.sprint = d > 4.5; if (d < 2.5) { const back = d < 1.7 ? -.8 : b.mood < .35 ? -.4 : .2; wx = ux * back + Math.cos(to) * b.strafe * .55; wz = uz * back - Math.sin(to) * b.strafe * .55; } else { const sw = Math.sin(s.time * 1.3 + b.seed) * .16; wx += Math.cos(to) * sw; wz -= Math.sin(to) * sw; } }
    // weapons
    if (g.id === 'spear') { if (a.guns[1] && a.guns[1].mag > 0 && d > 10 && d < 27 && a.swap <= 0 && !a.melee) { if (!(b.jv > s.time)) { b.jv = s.time + 1.2; if (r() < .30) i.slot = 1; } } const off = Math.abs(wrapPi(to - a.yaw)); a.pitch += (clamp(Math.atan2(dy, d), -.7, .5) - a.pitch) * Math.min(1, dt * 10); if (d < 3.55 + (a.mount ? .5 : 0) && off < .55) { if (b.hitT === undefined || s.time > b.hitT) { i.fire = i.fireP = true; if (a.melee) b.hitT = s.time + a.melee.d + .06 + r() * .42; } } }
    else { const W = w.dart, V = W.v, tt = d / V * 1.05, px = v.x + v.vx * tt * .8 - a.x, pz = v.z + v.vz * tt * .8 - a.z, q = HYP(px, pz), G = W.g, disc = V ** 4 - G * (G * q * q + 2 * dy * V * V); if (b.er === undefined || b.erT !== a.lastShot) { b.erT = a.lastShot; const m = (W.k ? 2.2 : 1.35) * DEG; b.er = r.gauss() * m; b.ep = r.gauss() * m * .6; b.hold = s.time + .25 + r() * .6; } const pit = disc > 0 ? Math.atan((V * V - Math.sqrt(disc)) / (G * q)) : .7; face = Math.atan2(-px, -pz) + b.er; turn = 9; a.pitch += (pit - W.up + b.ep - a.pitch) * Math.min(1, dt * 9); const ok = Math.abs(wrapPi(face - a.yaw)) < .05 && s.time > b.hold && a.swap <= 0 && !a.reload && g.mag > 0; if (W.k) { if (g.mag <= 0 && s.time - a.lastShot > .35 || d < 6.5) { i.slot = 2; if (g.res <= 0) a.guns[1] = null; } else if (ok && d < 30) i.fire = i.fireP = true; } else { i.ads = d < 80; if (ok && d < 88) i.fire = i.fireP = true; } }
    this._face(a, face, turn, dt);
    // do not walk into walls, or into each other
    if ((a.sepT = (a.sepT || 0) - 1) <= 0) { a.sepT = 6; let sx = 0, sz = 0; for (const o of this.A || s.actors.values()) { if (o === a || !o.alive) continue; const ex = a.x - o.x, ez = a.z - o.z, e = ex * ex + ez * ez, m = a.mount && o.mount ? 3 : o.team === a.team ? 1.7 : 1.15; if (e > m * m || e < 1e-6) continue; const l = Math.sqrt(e), f = (m - l) / m; sx += ex / l * f; sz += ez / l * f; } a.sx = clamp(sx, -1.2, 1.2); a.sz = clamp(sz, -1.2, 1.2); }
    if (!(b.dodge > s.time) && s.time > (b.look || 0)) { b.look = s.time + .22 + r() * .1; const l = HYP(wx, wz) || 1, X = wx / l, Z = wz / l, L = a.mount ? 6 : 2.6, y = a.y + .9; if (k && s.W.bvh.ray(a.x, y, a.z, X, .06, Z, L)) { for (const q of [.7, -.7, 1.3, -1.3, 2, -2]) { const u = q * b.strafe, c = Math.cos(u), n = Math.sin(u), ex = X * c - Z * n, ez = X * n + Z * c; if (!s.W.bvh.ray(a.x, y, a.z, ex, .06, ez, L * 1.2)) { b.dx = ex; b.dz = ez; b.dodge = s.time + .55; break; } } if (r() < .2) i.jump = true; } }
    if (b.dodge > s.time) { wx = b.dx; wz = b.dz; if (a.mount) this._face(a, Math.atan2(-wx, -wz), 5, dt); }
    for (const R2 of this.raids) if (R2.t > RAID_LEAD - 1.2 && b.mood > .55) for (const q of R2.bombs) if (!q.done && q.hit - R2.t < 1.3) { const ex = a.x - q.x, ez = a.z - q.z, l = HYP(ex, ez); if (l < q.r + 1) { wx = ex / (l || 1); wz = ez / (l || 1); i.sprint = true; k = 1; break; } }
    this._go(a, wx * k + (a.sx || 0) * .8, wz * k + (a.sz || 0) * .8); const l = HYP(i.mx, i.mz); if (l > 1) { i.mx /= l; i.mz /= l; }
  }

  // --------------------------------------------------------------------------------------------------------- what you are shown
  _lead(t) { for (const a of this.s.actors.values()) if (a.role === 4 && a.team === t) return a; return null; }
  hud(me) { const t = me.team, chip = (q, c) => { const a = this._lead(q), up = a && a.alive && !this.gone[q]; return { l: '♛', c, g: c, k: up ? clamp((a.hp + (a.mount ? 0 : 0)) / a.max, 0, 1) : 0, hot: up && this.s.time - a.hurtT < 1.2, x: !up }; }; return { a: this.n(t), b: this.n(1 - t), mode: this.live ? 'NO SURVIVORS' : `CHARGE IN ${Math.max(1, Math.ceil(FORM - this.t))}`, row: [chip(t, 'us'), chip(1 - t, 'them')], rowT: 'EMPERORS', bar: me.mount && me.alive ? { t: 'Your horse', k: clamp(me.mount.hp / me.mount.max, 0, 1), c: 'us' } : null, dead: me.alive ? null : this.spare ? me.deadT < 2.2 ? 'You have fallen' : 'Take the place of another soldier' : 'Nobody is left to take over from', wait: !me.alive && (!this.spare || me.deadT < 2.2) }; }
  get intro() { return 'Hold the line. Wait for the horn'; }
  result(me) { const t = me.team, left = this.n(t), foe = this.n(1 - t); return { names: ['Blue Empire', 'Red Empire'], why: this.how === 'time' ? `The sun went down with ${left} of yours and ${foe} of theirs still standing.` : left ? `Nobody is left of the red army. ${left} of yours ${left === 1 ? 'walks' : 'walk'} home.` : `Your army was wiped out. ${foe} of theirs ${foe === 1 ? 'is' : 'are'} still standing.`, lines: [['Their emperor', this.gone[1 - t] ? 'Dead' : 'Alive'], ['Your emperor', this.gone[t] ? 'Dead' : 'Alive'], ['Air strikes', String(this.raidN)]] }; }
  marks(me) { if (!this.live) return []; const L = []; for (const t of [0, 1]) { const a = this._lead(t); if (!a || !a.alive || a === me || this.gone[t]) continue; const us = t === me.team; L.push({ x: a.x, y: a.y + 3.4, z: a.z, l: '♛', c: us ? 'us' : 'them', g: us ? 'us' : 'them', k: clamp(a.hp / a.max, 0, 1), hot: this.s.time - a.hurtT < 1, t: us ? 'YOUR EMPEROR' : 'KILL THE EMPEROR', near: 8 }); } return L; }
  _near(a) { if (!a.alive || a.mount || !this.live) return null; let b = null, d = 3; for (const h of this.loose) { const q = HYP(h.x - a.x, h.z - a.z); if (q < d && h.t > 1) { d = q; b = h; } } return b; }
  prompt(a) { const h = this._near(a); return h ? { v: 'Mount', t: 'Horse', k: h.id } : null; }
  use(a) { const h = this._near(a); if (!h || this.s.time < (a.ham || 0)) return false; a.ham = this.s.time + .6; this.loose.splice(this.loose.indexOf(h), 1); a.mount = { hp: h.lead ? 420 : 260, max: h.lead ? 420 : 260 }; a.x = h.x; a.z = h.z; a.y = Math.max(a.y, h.y); this.s.net.push(['q', a.id, 6, h.id, 0]); this.s.ev.push({ t: 'empire', k: 'mount', a }); return true; }
}
