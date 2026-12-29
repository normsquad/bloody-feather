// Rules for the big battles that need more than a kill count: Conquer (hold ground) and Infection (hold the fort).
// The ships have a file of their own, fleet.js. A rules object is asked by Sim and Brains at a few marked places.
import { gunStats } from '../data/mods.js';
import { Empire } from './empire.js';
import { clamp } from '../util.js';
import { WEAPONS } from '../data/weapons.js';
import { botLoadout } from './bots.js';
import { Fleet } from './fleet.js';

const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Pick up to n navigation points around (x, z) between r0 and r1 metres away, at least `gap` apart. */
function around(nav, x, z, r0, r1, gap, n, ok) { const L = [], c = []; for (let i = 0; i < nav.n; i++) { const p = nav.at(i), d = Math.hypot(p.x - x, p.z - z); if (d >= r0 && d <= r1 && (!ok || ok(p))) c.push([d, p]); } c.sort((a, b) => a[0] - b[0]); for (const [, p] of c) { if (L.length >= n) break; if (L.every(q => D2(p, q) > gap || Math.abs(p.y - q.y) > 1.5)) L.push(p); } return L; }
/** The most open bit of ground near a wished-for place. */
function open(nav, x, z, y) { let b = null, bs = -1e9; const c = []; for (let i = 0; i < nav.n; i++) { const p = nav.at(i); if (Math.hypot(p.x - x, p.z - z) < 13) c.push(p); } for (const p of c) { const d = Math.hypot(p.x - x, p.z - z); if (d > 8 || y !== undefined && Math.abs(p.y - y) > .9) continue; let n = 0; for (const q of c) if (Math.abs(q.y - p.y) < .7 && D2(p, q) < 5) n++; const s = n - d * 3.2 - (y === undefined ? Math.abs(p.y) * 6 : 0); if (s > bs) { bs = s; b = p; } } return b; }

/** Where the four points lie, where the open middle of the map would not do: [x, z, y]. */
const PLACES = { city: [[-37, -19], [0, -28], [0, 28], [37, 19]], farm: [[-35, -25], [0, -18.5], [0, 18.5], [35, 25]], rig: [[-24, -17, 3.5], [-7, -14], [7, 14], [24, 17, 3.5]], war: [[-34, -14], [0, -26], [0, 26], [34, 14]], train: [[-38, -4.9, 0], [-13, 4.9, 0], [13, -4.9, 0], [38, 4.9, 0]], volcano: [[-24, 8], [-26, -14], [26, 14], [24, -8]] };

export class Conquer {
  constructor(s) {
    this.s = s; const W = s.W, B = W.bounds, L = PLACES[W.id] || [[-B.x * .48, -B.z * .42], [0, -B.z * .58], [0, B.z * .58], [B.x * .48, B.z * .42]]; this.land = [0, 0]; this.sweep = 0; this.t = 0;
    if (!W.nav) throw new Error('Conquer needs the map\'s paths'); if (!W.held) { // worked out once per map
      const pts = L.map(([x, z, y]) => open(W.nav, x, z, y) || { x, y: y || 0, z }), mid = t => { const S = W.spawns[t]; return { x: S.reduce((a, p) => a + p.x, 0) / S.length, z: S.reduce((a, p) => a + p.z, 0) / S.length }; };
      W.held = { pts, near: pts.map(p => around(W.nav, p.x, p.z, 5, 17, 2.6, 16)), base: [0, 1].map(t => { const m = mid(t), sx = Math.sign(m.x) || (t ? 1 : -1); return [...W.spawns[t], ...around(W.nav, m.x, m.z, 0, 26, 2.3, 34, p => p.x * sx > B.x * .55)]; }) }; }
    this.pts = W.held.pts.map((p, i) => ({ id: 'ABCD'[i], i, x: p.x, y: p.y, z: p.z, r: 6.5, own: -1, k: 0, n: [0, 0], hot: 0, by: [] }));
  }
  /** Points held right now. */
  held(t) { let n = 0; for (const p of this.pts) if (p.own === t) n++; return n; }
  /** k runs from -1 (side 0 has it) to 1 (side 1). */
  step(dt) {
    const s = this.s; if (s.host && (this.ordT = (this.ordT || 0) - dt) <= 0) { this.ordT = 1; this._orders(); } for (const p of this.pts) { p.n[0] = p.n[1] = 0; p.by.length = 0; }
    for (const a of s.actors.values()) if (a.alive) for (const p of this.pts) if (Math.abs(a.y - p.y) < 3.2 && Math.hypot(a.x - p.x, a.z - p.z) < p.r) { p.n[a.team]++; p.by.push(a); }
    for (const p of this.pts) {
      const d = p.n[1] - p.n[0], hot = p.n[0] > 0 && p.n[1] > 0; if (hot && !p.hot && p.own >= 0) s.ev.push({ t: 'point', k: 'hot', p }); p.hot = hot ? 1 : 0; const was = p.own;
      if (d) p.k = clamp(p.k + Math.sign(d) * Math.min(3, Math.abs(d)) * dt * (p.own >= 0 ? .085 : .11), -1, 1); else if (!p.n[0] && !p.n[1] && p.own >= 0) p.k = clamp(p.k + (p.own ? 1 : -1) * dt * .06, -1, 1);
      if (!s.host) { p.k = p.own === 0 ? Math.min(p.k, -.01) : p.own === 1 ? Math.max(p.k, .01) : clamp(p.k, -.99, .99); if (p.own >= 0) this.land[p.own] += dt; continue; } // the host says when a point changes hands
      if (p.own === 0 && p.k >= 0 || p.own === 1 && p.k <= 0) p.own = -1; if (p.k <= -1) p.own = 0; else if (p.k >= 1) p.own = 1;
      if (p.own !== was) this._flip(p, was, d > 0 ? 1 : 0);
      if (p.own >= 0) this.land[p.own] += dt;
    }
    s.score[0] = this.held(0); s.score[1] = this.held(1); const all = s.score[0] === 4 ? 0 : s.score[1] === 4 ? 1 : -1; if (all < 0 || all !== this.all) { this.sweep = 0; if (all >= 0) s.ev.push({ t: 'sweep', team: all }); } else this.sweep += dt; this.all = all;
  }
  _flip(p, was, t) { const s = this.s, who = p.by.filter(a => a.team === (p.own >= 0 ? p.own : t)); if (p.own >= 0 && s.host) for (const a of who) a.caps++; s.ev.push({ t: 'point', k: p.own >= 0 ? 'take' : 'lose', p, team: p.own, from: was, who }); }
  // ---- online: what the host tells the others, and how they take it
  open() { return this.s.left > 45; }
  pack() { return [...this.pts.flatMap(p => [p.own, Math.round(p.k * 100)]), Math.round(this.land[0]), Math.round(this.land[1]), Math.round(this.sweep * 10), this.swept ? 1 : 0]; }
  read(z, age, hard) { this.pts.forEach((p, i) => { const o = z[i * 2], was = p.own; p.k = z[i * 2 + 1] / 100; if (o === was || ![-1, 0, 1].includes(o)) return; p.own = o; if (!hard) this._flip(p, was, was === 0 ? 1 : 0); }); this.land = [z[8], z[9]]; if (Math.abs(this.sweep - z[10] / 10) > .7) this.sweep = z[10] / 10; this.swept = z[11]; if (hard) this.all = this.held(0) === 4 ? 0 : this.held(1) === 4 ? 1 : -1; }
  check() { const s = this.s; if (this.sweep > 15) { this.swept = 1; s.end(this.all); } else if (s.left <= 0) { const d = s.score[0] - s.score[1] || Math.round(this.land[0] - this.land[1]); s.end(d === 0 ? -1 : d > 0 ? 0 : 1); } }
  spawnPoint(a) {
    const s = this.s; if (a.kind === 'bot' && a.deaths) a.load = botLoadout(s.rng, s.wear); /* fresh guns every life, so neither side is stuck with a bad draw */ const H = s.W.held, foes = s.list.filter(b => b.alive && b.team !== a.team), G = this.pts.filter(p => p.own === a.team && !p.n[1 - a.team] && !foes.some(f => D2(f, p) < 11)); let L = H.base[a.team];
    if (G.length && s.rng() < .62) { const t = this.pts.filter(p => p.own !== a.team); G.sort((p, q) => Math.min(...t.map(o => D2(p, o)), 99) - Math.min(...t.map(o => D2(q, o)), 99)); const need = a.kind === 'bot' && s.rng() < .6 ? G.map(p => { let n = 0; for (const o of s.actors.values()) if (o.alive && o !== a && D2(o, p) < 18) n += o.team === a.team ? 1 : -2; return [n, p]; }).sort((x, y) => x[0] - y[0])[0][1] : null; L = H.near[(need || G[Math.min(G.length - 1, s.rng() * 1.6 | 0)]).i]; }
    let b = null, bs = -1e9; for (let i = 0; i < 9; i++) { const q = L[s.rng() * L.length | 0]; let v = s.rng() * 6; for (const p of s.actors.values()) if (p.alive) { const d = D2(p, q); if (d < 1.5) v -= 40; if (p.team !== a.team) { if (d < 12) v -= 25; else if (d < 34 && s.W.bvh.clear(p.x, p.y + 1.6, p.z, q.x, q.y + 1.4, q.z)) v -= 14; } } if (v > bs) { bs = v; b = q; } }
    return { x: b.x, y: b.y, z: b.z, yaw: b.yaw ?? Math.atan2(b.x, b.z) };
  }
  goal(a, b) {
    const s = this.s, r = s.rng, t = a.team; b.obj = true; if (b.def !== undefined && this.pts[b.def].own === t) return this._post(a, b, this.pts[b.def]); if (b.att !== undefined && this.pts[b.att].own !== t) return this._at(this.pts[b.att], r); const cur = b.pt !== undefined ? this.pts[b.pt] : null; if (cur && b.ptT > s.time && (cur.own !== t || cur.k * (t ? 1 : -1) < .95 || cur.n[1 - t])) return this._at(cur, r);
    let best = null, bs = -1e9; for (const p of this.pts) { const mine = p.own === t, d = D2(a, p); let v = -d * .5 + r() * 22; if (mine) v += p.n[1 - t] ? 14 : b.role < 1 ? 6 : -16; else v += 12 + (p.own === -1 ? 5 : 0); const pals = this.go ? this.go[t][p.i] : 0; v -= pals * 1.5; if (v > bs) { bs = v; best = p; } }
    b.pt = best.i; b.ptT = s.time + r.range(9, 18); this.go = [[0, 0, 0, 0], [0, 0, 0, 0]]; if (s.brains) for (const [id, q] of s.brains.m) { const o = s.actors.get(id); if (o && o.alive && q.pt !== undefined) this.go[o.team][q.pt]++; } return this._at(best, r);
  }
  /** Standing guard: most of them inside the circle, the others at the ways in. When somebody comes for the point, everybody steps back into it. */
  _post(a, b, p) { const s = this.s, r = s.rng, N = s.W.held.near[p.i]; b.obj = true; if (p.n[1 - a.team] || p.k * (a.team ? 1 : -1) < .95 || !N.length || b.role < 3) { if (!p.n[1 - a.team] && D2(a, p) < 4.5 && r() < .55) return null; return this._at(p, r); } if (b.nook === undefined || b.nookP !== p.i || r() < .16) { b.nook = r() * N.length | 0; b.nookP = p.i; } const q = N[b.nook]; return D2(a, q) < 1.6 && Math.abs(a.y - q.y) < 1 ? null : q; }
  /** Once a second each side decides who holds what it has and who goes for the next point. Guards come from whoever is nearest, so the birds that take a point are the ones that stay. */
  _orders() {
    const s = this.s, M = s.brains && s.brains.m; if (!M) return; for (const t of [0, 1]) {
      const all = []; let mx = 0, mz = 0; for (const [id, b] of M) { const a = s.actors.get(id); if (a && a.mine && a.kind === 'bot' && a.team === t && a.alive) { all.push([a, b]); mx += a.x; mz += a.z; } else if (b) b.def = b.att = undefined; } if (!all.length) continue; mx /= all.length; mz /= all.length;
      const own = this.pts.filter(p => p.own === t), rest = this.pts.filter(p => p.own !== t), unit = all.length / 31, foes = s.list.filter(v => v.alive && v.team !== t), near = p => { let n = 0; for (const v of foes) if (Math.abs(v.y - p.y) < 6 && D2(v, p) < 21) n++; return n; };
      const W = own.map(p => { const q = near(p) + p.n[1 - t]; return { p, q, n: Math.max(1, Math.round((3.6 + Math.min(8, q * 1.3)) * unit)) }; }).sort((x, y) => y.q - x.q); let left = Math.floor(all.length * (rest.length ? .58 : 1)); for (const w of W) { w.n = Math.min(w.n, Math.max(0, left)); left -= w.n; }
      for (const e of all) if (e[1].def !== undefined && !W.some(w => w.p.i === e[1].def)) e[1].def = undefined;
      for (const w of W) { const G = all.filter(e => e[1].def === w.p.i).sort((x, y) => D2(x[0], w.p) - D2(y[0], w.p)); while (G.length > w.n + 1) { const e = G.pop(); e[1].def = undefined; e[1].goalT = Math.min(e[1].goalT, .3); } if (G.length < w.n) { const F = all.filter(e => e[1].def === undefined).sort((x, y) => D2(x[0], w.p) - D2(y[0], w.p)); for (const e of F.slice(0, w.n - G.length)) { e[1].def = w.p.i; e[1].att = undefined; e[1].goalT = Math.min(e[1].goalT, .3); } } }
      const T = this.aim && this.aim[t]; let A = T && T.p.own !== t && s.time < T.t ? T.p : null; if (!A && rest.length) { let bs = -1e9; for (const p of rest) { const v = -Math.hypot(p.x - mx, p.z - mz) - near(p) * 2.2 + (p.own === -1 ? 14 : 0) + s.rng() * 22; if (v > bs) { bs = v; A = p; } } this.aim = this.aim || []; this.aim[t] = { p: A, t: s.time + s.rng.range(28, 45) }; } const B = rest.filter(p => p !== A).sort((x, y) => near(x) - near(y))[0];
      for (const [a, b] of all) { if (b.def !== undefined) continue; if (b.att !== undefined && this.pts[b.att].own !== t && b.attT > s.time) continue; if (!A) { b.att = undefined; continue; } const p = B && (b.role === 4 || D2(a, B) < 16 && D2(a, A) > 30) ? B : A; b.att = p.i; b.attT = s.time + s.rng.range(14, 24); }
    }
  }
  // ---- what the player is shown
  hud(me) { const s = this.s, t = me.team, L = this.pts.map(p => ({ l: p.id, c: p.own < 0 ? 'n' : p.own === t ? 'us' : 'them', g: Math.abs(p.k) < .01 ? 'n' : (p.k > 0 ? 1 : 0) === t ? 'us' : 'them', k: Math.abs(p.k), hot: p.hot })), at = this.pts.find(p => me.alive && Math.abs(me.y - p.y) < 3.2 && D2(me, p) < p.r); let bar = null; if (at) { const mine = (at.k > 0 ? 1 : 0) === t, full = Math.abs(at.k) >= 1; bar = { t: at.n[0] && at.n[1] ? `${at.id} is contested` : at.own === t && full ? `${at.id} is yours` : mine || !at.k ? `Taking ${at.id}` : `Clearing ${at.id}`, k: Math.abs(at.k), c: mine ? 'us' : 'them' }; } if (this.sweep > 0) bar = { t: `${this.all === t ? 'You hold' : 'They hold'} every point: ${Math.ceil(15 - this.sweep)}`, k: this.sweep / 15, c: this.all === t ? 'us' : 'them' }; return { a: this.held(t), b: this.held(1 - t), mode: 'POINTS HELD', row: L, bar, sub: [Math.round(this.land[t]), Math.round(this.land[1 - t])], subT: 'LAND' }; }
  get intro() { return 'Take the four points and hold them'; }
  result(me, won) { const t = me.team, L = this.land.map(Math.round), s = this.s, n = [this.held(t), this.held(1 - t)]; return { why: this.swept ? (won ? 'You took every point and held on.' : 'They took every point and held on.') : n[0] !== n[1] ? `${n[0]} point${n[0] === 1 ? '' : 's'} to ${n[1]} when time ran out.` : L[0] === L[1] ? 'Level on points and on ground held.' : `Level on points. ${won ? 'You' : 'They'} had held more ground.`, extra: ['zone', 'Points taken', me.caps], lines: [['Points held at the end', `${n[0]} to ${n[1]}`], ['Ground held', `${L[t]} to ${L[1 - t]}`]], land: s.time }; }
  marks(me) { return this.pts.map(p => ({ x: p.x, y: p.y + 6.4, z: p.z, l: p.id, c: p.own < 0 ? 'n' : p.own === me.team ? 'us' : 'them', g: (p.k > 0 ? 1 : 0) === me.team ? 'us' : 'them', k: Math.abs(p.k), hot: p.hot, t: p.own === me.team ? (p.n[1 - me.team] ? 'DEFEND' : '') : p.own < 0 ? 'TAKE' : 'ATTACK', near: 5 })); }
  _at(p, r) { return { x: p.x + r.range(-3.6, 3.6), y: p.y, z: p.z + r.range(-3.6, 3.6) }; }
}

/** The map's collision plus doors that can be broken down. Planks stop bullets up to chest height; nobody walks through at any height. */
export class Doors {
  constructor(base, gates) { this.base = base; this.g = gates; this.hit = { d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, mat: 2, tri: -1 }; }
  _slab(g, ox, oy, oz, dx, dy, dz, max) { const hx = g.nx ? .16 : g.w / 2, hz = g.nx ? g.w / 2 : .16; let t0 = 0, t1 = max, ax = 0, sg = 0; for (const [o, d, lo, hi, k] of [[ox, dx, g.x - hx, g.x + hx, 0], [oy, dy, 0, 1.32, 1], [oz, dz, g.z - hz, g.z + hz, 2]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; } let a = (lo - o) / d, b = (hi - o) / d, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; } if (a > t0) { t0 = a; ax = k; sg = s; } if (b < t1) t1 = b; if (t0 > t1) return null; } return sg ? [t0, ax, sg] : null; }
  ray(ox, oy, oz, dx, dy, dz, max = 1e9) { let h = this.base.ray(ox, oy, oz, dx, dy, dz, max), lim = h ? h.d : max; for (const g of this.g) { if (!g.up) continue; const q = this._slab(g, ox, oy, oz, dx, dy, dz, lim); if (q) { const r = this.hit; lim = r.d = q[0]; r.x = ox + dx * lim; r.y = oy + dy * lim; r.z = oz + dz * lim; r.nx = q[1] === 0 ? q[2] : 0; r.ny = q[1] === 1 ? q[2] : 0; r.nz = q[1] === 2 ? q[2] : 0; r.gate = g; h = r; } } return h; }
  clear(ax, ay, az, bx, by, bz) { if (!this.base.clear(ax, ay, az, bx, by, bz)) return false; for (const g of this.g) if (g.up && this._slab(g, ax, ay, az, bx - ax, by - ay, bz - az, 1)) return false; return true; }
  capsule(x, y, z, r, h, out) {
    let hit = this.base.capsule(x, y, z, r, h, out); if (y > 3.5 || y + h < 0) return hit; for (const g of this.g) { if (!g.up) continue; const hx = g.nx ? .16 : g.w / 2, hz = g.nx ? g.w / 2 : .16, lx = x - g.x, lz = z - g.z, cx = clamp(lx, -hx, hx), cz = clamp(lz, -hz, hz), dx = lx - cx, dz = lz - cz, d = Math.hypot(dx, dz); if (d >= r) continue; let nx, nz, pen; if (d > 1e-4) { nx = dx / d; nz = dz / d; pen = r - d; } else { nx = g.nx ? Math.sign(lx) || 1 : 0; nz = g.nx ? 0 : Math.sign(lz) || 1; pen = r + .16 - Math.abs(g.nx ? lx : lz); } if (!hit || pen > out.pen) { out.nx = nx; out.ny = 0; out.nz = nz; out.pen = pen; out.mat = 2; out.fy = 0; hit = true; } }
    return hit;
  }
}

const SIDE = g => g.nx ? (g.nx > 0 ? 'E' : 'W') : g.nz > 0 ? 'S' : 'N';
export const GATE = 3300, TAKE = 36;                         // strength of a gate, and seconds one zombie needs alone in the keep
const LAST = 10;
export class Infect {
  constructor(s) {
    this.s = s; const W = s.W; this.gates = W.gates.map((g, i) => ({ ...g, i, hp: GATE, up: true, hit: -99, fix: 0 })); s.W = { ...W, bvh: new Doors(W.bvh, this.gates) }; this.meter = 0; this.focus = s.rng() * 4 | 0; this.focT = 25; this.inside = 0; this.push = 1; this.first = 1; this.bites = 0; this.warn = 0;
  }
  n(t) { let n = 0; for (const a of this.s.actors.values()) if (a.team === t && !a.due) n++; return n; }
  /** Everybody is there from the first second; nobody is added later, only replaced. */
  fill(ses) { if (this.set) return; for (let n = this.s.actors.size; n < this.s.mode.size; n++) ses.bot(0); }
  // ---- online: who joins whom, and what the host tells the others
  open() { return this.s.left > 50 && this.n(0) > LAST + 5; }
  /** A person who arrives takes over from a bot on the wall, as long as there are enough of them. */
  seat() { const s = this.s, L = s.list.filter(a => a.kind === 'bot' && !a.sick && !a.due); if (L.length <= LAST) return 1; s.remove(L.sort((a, b) => a.alive - b.alive || a.kills - b.kills)[0].id); return 0; }
  leave(a, ses) { if (this.s.state !== 'live') return; const b = ses.bot(0); if (a.sick || a.due) this.turn(b); }
  /** Whatever the host says about sides only ever goes one way. */
  side(a, t) { if (t === 1 && !a.sick) { this.turn(a); if (a.alive) this.s.equip(a, a.load); } }
  /** Bots that somebody else was running need a place on the wall again. */
  adopt() { for (const a of this.s.actors.values()) if (a.kind === 'bot' && !a.sick) { let b = null, d = 1e9; for (const q of this.s.W.hold) { const e = D2(a, q) + Math.abs(a.y - q.y) * 3; if (e < d) { d = e; b = q; } } a.post = b; } }
  pack() { return [...this.gates.map(g => Math.round(g.hp) * (g.up ? 1 : -1) - (g.up ? 0 : 1)), Math.round(this.meter * 1000), Math.round(this.push * 100), this.bites, this.focus, ['', 'keep', 'all', 'time'].indexOf(this.how || '')]; }
  read(z, age, hard) {
    const s = this.s, me = s.list.find(a => a.kind === 'me'); this.gates.forEach((g, i) => { const v = +z[i] || 0, up = v >= 0, hp = up ? v : -v - 1, was = g.hp, by = me && s.time - (g.mineT ?? -9) < 1.2 ? me : null; g.hp = hp; if (hard) { g.up = up; return; } if (hp < was - 20) { g.hit = s.time; const n = (Math.random() - .5) * 4; s.ev.push({ t: 'gate', k: 'hit', g, a: null, x: g.x + (g.nx ? g.nx * .2 : n), y: 1.1, z: g.z + (g.nx ? n : g.nz * .2) }); } if (was > GATE * .5 && hp <= GATE * .5) s.ev.push({ t: 'gate', k: 'half', g }); if (up !== g.up) { g.up = up; s.ev.push({ t: 'gate', k: up ? 'up' : 'down', g, a: by }); } });
    this.meter = z[4] / 1000; this.push = z[5] / 100; this.bites = z[6]; this.focus = z[7] & 3; this.how = ['', 'keep', 'all', 'time'][z[8]] || this.how;
  }
  /** Work somebody on another computer did on a gate. */
  news(a, k, i, v) { const g = this.gates[i], s = this.s; if (!g) return; if (k === 0 && g.up) { s.ev.push({ t: 'gate', k: 'hit', g, a, x: g.nx ? g.x + Math.sign(a.x - g.x) * .2 : clamp(a.x, g.x - 2.3, g.x + 2.3), y: 1.1, z: g.nx ? clamp(a.z, g.z - 2.3, g.z + 2.3) : g.z + Math.sign(a.z - g.z) * .2 }); if (s.host) this.batter(g, clamp(v, 0, 90), a); } else if (k === 1) { if (s.host) this._fix(g, clamp(v, 0, 130), a); else s.ev.push({ t: 'gate', k: 'fix', g, a }); } }
  /** Three bots start out sick. The player never does. */
  sides() { const s = this.s; this.set = 1; for (const a of s.actors.values()) if (a.load === a.zload && a.load0) { a.load = a.load0; a.sick = 0; } const L = s.rng.shuffle(s.list.filter(a => a.kind === 'bot')); for (const a of s.actors.values()) { a.team = 0; a.sick = 0; a.due = 0; a.late = 0; a.rise = null; if (a.look0) { a.look = a.look0; a.look0 = null; } s.equip(a, a.load); a.hp = a.max; } for (const a of L.slice(0, 3)) this.turn(a); this.first = 1; }
  turn(a) { a.team = 1; a.sick = 1; a.due = 0; a.look0 = a.look; a.look = ['infected']; this.s.ev.push({ t: 'turn', a, first: this.first }); }
  /** Fewer zombies are tougher zombies. `push` leans gently against whoever is running away with it. */
  hp() { const d = Math.max(1, this.n(0)), z = Math.max(1, this.n(1)); return Math.round(clamp(158 * (d / z) ** .62 * this.push, 70, 1900)); }
  equip(a) { if (!a.sick) return false; if (a.load !== a.zload) a.load0 = a.load; a.mods = { speed: 1.22, slide: 1.2, jumps: 0, reload: 1, regen: 1, cd: 1, crit: 0, vamp: 0, scav: false, blast: false, magnet: 1 }; a.max = this.hp(); a.guns = [null, null, { id: 'bite', mag: 0, res: 0, skin: 'stock' }]; a.slot = 2; a.reload = null; a.swap = 0; a.leth = null; a.zload = { guns: [null, null, 'bite'], skins: {}, abil: ['gust', 'recon'], pass: [], leth: null }; a.load = a.zload; return true; }
  wait(a) { return a.due ? 1e9 : a.sick ? a.rise ? 2.8 : 3.6 + (a.human ? 0 : this.n(1) * .16) : .3; } // a big horde comes back more slowly
  spawnPoint(a) { const s = this.s, r = s.rng, W = s.W; if (a.rise) { const p = a.rise; a.rise = null; return { x: p.x, y: p.y, z: p.z, yaw: r() * 6.28 }; } const L = a.sick ? W.horde : W.hold; let b = L[0], bs = -1e9; for (let i = 0; i < 10; i++) { const q = L[r() * L.length | 0]; let v = r() * 6; for (const p of s.actors.values()) if (p.alive && p !== a && D2(p, q) < 1.2 && Math.abs(p.y - q.y) < 1.5) v -= 12; if (v > bs) { bs = v; b = q; } } if (!a.sick) a.post = b; return { x: b.x + r.range(-.5, .5), y: b.y, z: b.z + r.range(-.5, .5), yaw: b.yaw }; }
  died(v, a, w) { if (v.sick) return; v.late = this.n(0) <= LAST ? 1 : 0; v.due = 1; this.bites++; v.rise = w === 'bite' && v.ground ? { x: v.x, y: v.y, z: v.z } : null; this.s.ev.push({ t: 'bite', on: v, by: a && a !== v ? a : null, left: this.n(0) }); }
  within(a) { return Math.abs(a.x) < 16.8 && Math.abs(a.z) < 12.8; }
  /** Is there a standing gate between these two? Nobody bites through one. */
  bars(a, v) { if (this.within(a) === this.within(v)) return false; return this.gates.some(g => g.up && (g.nx ? Math.abs(a.x - g.x) < 3 && Math.abs(a.z - g.z) < 3.4 : Math.abs(a.z - g.z) < 3 && Math.abs(a.x - g.x) < 3.4)); }
  /** A bite that found no throat may find a gate. */
  swing(a, w, x, y, z) { if (!a.sick) return false; for (const g of this.gates) { if (!g.up) continue; const n = g.nx ? Math.abs(a.x - g.x) : Math.abs(a.z - g.z), l = g.nx ? Math.abs(a.z - g.z) : Math.abs(a.x - g.x); if (n > 2.1 || l > g.w / 2 + .3 || (g.nx ? Math.sign(g.x - a.x) * x : Math.sign(g.z - a.z) * z) < .3) continue; this.batter(g, 46 * (a.human ? 1.6 : 1), a); this.s.ev.push({ t: 'gate', k: 'hit', g, a, x: g.nx ? g.x + Math.sign(a.x - g.x) * .2 : clamp(a.x, g.x - 2.3, g.x + 2.3), y: 1.1, z: g.nx ? clamp(a.z, g.z - 2.3, g.z + 2.3) : g.z + Math.sign(a.z - g.z) * .2 }); return true; } return false; }
  batter(g, n, a) { if (!this.s.host) { if (a.mine) { this.s.net.push(['q', a.id, 0, g.i, Math.round(n)]); g.mineT = g.hit = this.s.time; g.hp = Math.max(1, g.hp - n); } return; } const was = g.hp; g.hp -= n; g.hit = this.s.time; if (was > GATE * .5 && g.hp <= GATE * .5) this.s.ev.push({ t: 'gate', k: 'half', g }); if (g.hp <= 0) { g.hp = 0; g.up = false; this.focus = g.i; this.focT = 22; this.s.ev.push({ t: 'gate', k: 'down', g, a }); } }
  /** One hammer blow by a defender standing at a gate. */
  mend(a) { if (a.sick || !a.alive || this.s.time < (a.ham || 0)) return null; const g = this.gates.find(g => (g.nx ? Math.abs(a.x - g.x) < 3 && Math.abs(a.z - g.z) < g.w / 2 + .6 : Math.abs(a.z - g.z) < 3 && Math.abs(a.x - g.x) < g.w / 2 + .6) && a.y < 1 && g.hp < GATE); if (!g) return null; a.ham = this.s.time + .42; const n = a.human ? 120 : 34; if (!g.up) { for (const v of this.s.actors.values()) if (v.alive && (g.nx ? Math.abs(v.x - g.x) < .8 && Math.abs(v.z - g.z) < 2.8 : Math.abs(v.z - g.z) < .8 && Math.abs(v.x - g.x) < 2.8)) return null; } if (this.s.host) this._fix(g, n, a); else { this.s.net.push(['q', a.id, 1, g.i, n]); g.mineT = this.s.time; if (g.up) g.hp = Math.min(GATE, g.hp + n); this.s.ev.push({ t: 'gate', k: 'fix', g, a }); } return g; }
  _fix(g, n, a) { g.hp = Math.min(GATE, g.hp + n); if (!g.up && g.hp >= GATE * .3) { g.up = true; this.s.ev.push({ t: 'gate', k: 'up', g, a }); } this.s.ev.push({ t: 'gate', k: 'fix', g, a }); }
  step(dt) {
    const s = this.s, T = s.time; let z = 0, core = 0, safe = 0; const c = s.W.core; for (const a of s.actors.values()) { if (a.due && a.deadT > .06) this.turn(a); if (!a.alive) continue; if (a.sick && this.within(a)) z++; if (Math.abs(a.x - c.x) < c.hx && Math.abs(a.z - c.z) < c.hz && a.y < 2) a.sick ? core++ : safe++; }
    // no player defends a fort with an empty gun: the last round spent brings the full load back. Bots have to make theirs last
    for (const a of s.actors.values()) if (a.human && a.alive && !a.sick) for (const g of a.guns) if (g && WEAPONS[g.id].mag && g.mag <= 0 && g.res <= 0) { g.mag = gunStats(g).mag; g.res = gunStats(g).reserve || 0; s.ev.push({ t: 'ammo', a }); }
    this.first = 0; if (z && !this.inside && T - this.warn > 12) { this.warn = T; s.ev.push({ t: 'breach' }); } this.inside = z; this.core = core; this.safe = safe; const net = core - safe; this.meter = clamp(this.meter + (net > 0 ? Math.min(2.5, .6 + net * .4) / TAKE : core ? 0 : -1 / 80) * dt, 0, 1); // defenders standing in the keep hold it
    if (!s.host) { s.score[0] = this.n(0); s.score[1] = this.n(1); return; } this.focT -= dt; if (this.focT <= 0) { const o = this.gates.filter(g => !g.up); this.focus = o.length ? o[s.rng() * o.length | 0].i : s.rng() * 4 | 0; this.focT = s.rng.range(20, 34); }
    // how far along the infected ought to be by now, against how far they are
    this.dirT = (this.dirT || 0) - dt; if (this.dirT <= 0) { this.dirT = 1; const t = 1 - s.left / s.mode.time, d = this.n(0), all = d + this.n(1), gone = 1 - d / (all - 3), gate = 1 - Math.min(...this.gates.map(g => g.hp)) / GATE, at = Math.max(gone * 1.15, this.meter, gate * .30), want = t * .62; this.push = clamp(1 + (want - at) * 2.4, .34, 2.4); }
    s.score[0] = this.n(0); s.score[1] = this.n(1);
  }
  check() { const s = this.s; if (this.meter >= 1) { this.how = 'keep'; s.end(1); } else if (this.n(0) === 0) { this.how = 'all'; s.end(1); } else if (s.left <= 0) { this.how = 'time'; s.end(0); } }

  // ---- what the bots do
  /** Out in front of a gate, or on the way in. */
  goal(a, b) {
    const s = this.s, r = s.rng; b.obj = true;
    if (!a.sick) { const g = this.gates[this.focus], res = b.role === 0 && (g.hp < GATE * .85 || !g.up); b.fix = res ? g : null; if (res) return { x: g.x - g.nx * 1.5 + (g.nx ? 0 : r.range(-2, 2)), y: 0, z: g.z - g.nz * 1.5 + (g.nx ? r.range(-2, 2) : 0) }; if (this.core && b.role === 1) return { x: r.range(-3, 3), y: 0, z: r.range(-3, 3) }; const p = a.post || s.W.hold[0]; return D2(a, p) < 1.6 && Math.abs(a.y - p.y) < .8 ? null : p; }
    if (this.within(a)) { if (b.see && b.target && D2(a, b.target) < 15 && b.role < 4) { b.obj = false; return b.target; } return { x: r.range(-3.6, 3.6), y: 0, z: r.range(-2.8, 2.8) }; }
    if (b.gate === undefined || !(b.gateT > s.time)) { b.gate = r() < .72 ? this.focus : r() * 4 | 0; b.gateT = s.time + r.range(12, 25); } const o = this.gates.find(g => !g.up && (g.i === b.gate || r() < .5)); if (o) b.gate = o.i; const g = this.gates[b.gate]; const n = g.nx ? Math.abs(a.x - g.x) : Math.abs(a.z - g.z), l = g.nx ? Math.abs(a.z - g.z) : Math.abs(a.x - g.x); if (!g.up && n < 5 && l < 2.4) return { x: r.range(-3.6, 3.6), y: 0, z: r.range(-2.8, 2.8) };
    return { x: g.x + g.nx * 1.0 + (g.nx ? 0 : r.range(-2, 2)), y: 0, z: g.z + g.nz * 1.0 + (g.nx ? r.range(-2, 2) : 0) };
  }
  hold(a) { return a.sick ? 0 : 1; }
  // ---- what the player is shown
  hud(me) { const z = me.sick, t = z ? 1 : 0, L = [1, 2, 3, 0].map(i => this.gates[i]).map(g => ({ l: SIDE(g), c: g.up ? (z ? 'them' : 'us') : 'n', g: z ? 'them' : 'us', k: g.hp / GATE, hot: g.up && this.s.time - g.hit < 1.2, x: !g.up })); return { a: this.n(t), b: this.n(1 - t), mode: z ? 'BREAK IN' : 'KEEP THEM OUT', row: L, rowT: 'GATES', bar: this.meter > .002 || this.core ? { t: z ? 'Taking the keep' : this.safe ? 'The keep is being held' : 'They are taking the keep', k: this.meter, c: z ? 'us' : 'them' } : null }; }
  get intro() { return 'Hold the fort for five minutes. A bite turns you'; }
  /** Turned when only the last few were left: the infected winning is not your win. */
  denied(a) { return !!(a.sick && a.late); }
  result(me, won) { const z = me.sick, left = Math.ceil(this.s.left), at = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; return { names: z ? ['Infected', 'Defenders'] : ['Defenders', 'Infected'], why: this.how === 'time' ? `The fort held for five minutes with ${this.n(0)} bird${this.n(0) === 1 ? '' : 's'} left.` : this.how === 'keep' ? `The infected took the keep with ${at} to go.` : `Nobody was left to defend it, with ${at} to go.` + (this.denied(me) && this.how !== 'time' ? ` You were one of the last ${LAST} defenders, so this one does not count as your win.` : ''), lines: [['Birds bitten', String(this.bites)], ['Gates standing', `${this.gates.filter(g => g.up).length} of 4`]] }; }
  marks(me) { const s = this.s, z = me.sick, L = []; for (const g of this.gates) { const bad = s.time - g.hit < 2.5; if (z ? !this.within(me) && (g.up ? g.i === this.focus : true) : !g.up || g.hp < GATE * .7 || bad) L.push({ x: g.x, y: 4.6, z: g.z, l: SIDE(g), c: z ? (g.up ? 'them' : 'us') : g.up ? 'us' : 'them', g: z ? 'them' : 'us', k: g.hp / GATE, hot: bad, t: z ? (g.up ? 'BREAK IT' : 'OPEN') : g.up ? 'REPAIR' : 'BROKEN', near: 3 }); } if (z ? this.within(me) || L.some(q => q.t === 'OPEN') : this.core) { const c = s.W.core; L.push({ x: c.x, y: 2.4, z: c.z, l: '', c: z ? 'them' : 'us', g: z ? 'us' : 'them', k: this.meter, hot: this.core > 0, t: z ? 'TAKE THE KEEP' : 'DEFEND THE KEEP', near: 5 }); } return L; }
  _near(a) { return a.sick || !a.alive || a.y > 1.2 ? null : this.gates.find(g => g.hp < GATE && (g.nx ? Math.abs(a.x - g.x) < 3 && Math.abs(a.z - g.z) < g.w / 2 + .6 : Math.abs(a.z - g.z) < 3 && Math.abs(a.x - g.x) < g.w / 2 + .6)) || null; }
  prompt(a) { const g = this._near(a); return g ? { v: 'Hold to repair', t: `Gate ${Math.round(g.hp / GATE * 100)}%`, k: g.i } : null; }
  use(a) { return !!this.mend(a); }
  /** Last word on where a bot walks. Returns [x, z] or null. */
  drive(a, b, inp, see, dist) {
    const s = this.s; if (!a.sick) { if (b.fix && (!see || dist > 9)) { this.mend(a); } const p = a.post; if (see && p) { const d = D2(a, p); if (d > 1.3 && !b.fix) { if (d < 7 && Math.abs(a.y - p.y) < .6) return [(p.x - a.x) / d, (p.z - a.z) / d]; return null; } const k = .32 * b.strafe, yv = a.yaw; return [Math.cos(yv) * k, -Math.sin(yv) * k]; } return null; }
    if (!this.within(a)) for (const g of this.gates) if (g.up) { const n = g.nx ? Math.abs(a.x - g.x) : Math.abs(a.z - g.z), l = g.nx ? Math.abs(a.z - g.z) : Math.abs(a.x - g.x); if (n < 1.9 && l < 2.5) { a.yaw = Math.atan2(g.nx, g.nz); a.pitch = -.1; inp.fire = true; inp.jump = false; inp.slideP = false; b.slide = 0; b.stuck = 0; b.stT = 0; return n > .8 ? [-g.nx * .5, -g.nz * .5] : [0, 0]; } }
    inp.ads = false; if (see && dist > 4 && dist < 13 && a.cd[0] <= 0 && this.within(a) && s.rng() < .04) inp.abil = 0; else if (!see && a.cd[0] <= 0 && s.rng() < .004) inp.abil = 0; return null;
  }
}
export const RULES = { conquer: Conquer, infect: Infect, naval: Fleet, empire: Empire };
