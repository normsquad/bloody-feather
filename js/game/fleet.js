// Naval Warfare: six ships on a storm, ten birds and a captain's chair on each. While your ship floats you come back in its
// cabin; once it is gone you swim, climb aboard somebody else's, and that life is your last.
// Everything on a ship moves in the ship's own frame: birds walk a level deck that is then carried over the waves.
import { gunStats } from '../data/mods.js';
import { step as walk, MV } from './movement.js';
import { WEAPONS } from '../data/weapons.js';
import { botLoadout } from './bots.js';
import { seaH } from '../world/waves.js';
import { SHIP as D, hw, ROCKS, SEA_R, RING } from '../world/ship.js';
import { clamp, damp, wrapPi, DEG, PI } from '../util.js';
import { Pack, Unpack } from '../net/bits.js';

export const SHIPS = [['Widowmaker', '#2c5d9c'], ['Marrow', '#a3261f'], ['Gallows', '#3f6b3a'], ['Carrion', '#c08a26'], ['Harrow', '#6b4390'], ['Requiem', '#2f3236']].map(([name, tint]) => ({ name, l: name[0], tint }));
export const HULL = 2600, WOOD = 1100, CREW = 10, VMAX = 6.6, SINK = 17, BALL = { v: 74, g: 13, r: 3.1 };
const ARC = 36 * DEG, UP = 14 * DEG, DOWN = -7 * DEG, TURN = .175, LOAD = 4.4, FUSE = 6, BACK = 5, COLD = 22, STORM = 400;
/** Abilities that make sense on a small, moving, crowded deck. */
const SAFE = ['tonic', 'barrier', 'plate', 'medic', 'leech', 'surge', 'smoke', 'thorns', 'shock', 'supply', 'stand', 'dazzle'], KIT = ['frag', 'semtex', 'thermite', 'knives', 'tomahawk', 'impact', 'dynamite'];
const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), A = { x: 0, y: 0, z: 0 }, B = { x: 0, y: 0, z: 0 };

/** Where a ship is and how it leans: position, heading, and the rotation worked out from them. */
class Pose {
  constructor() { this.x = this.y = this.z = this.yaw = this.pitch = this.roll = 0; this.m = new Float64Array(9); this.set(); }
  copy(p) { this.x = p.x; this.y = p.y; this.z = p.z; this.yaw = p.yaw; this.pitch = p.pitch; this.roll = p.roll; this.m.set(p.m); return this; }
  set() { const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cx = Math.cos(this.pitch), sx = Math.sin(this.pitch), cz = Math.cos(this.roll), sz = Math.sin(this.roll), m = this.m; m[0] = cy * cz + sy * sx * sz; m[1] = -cy * sz + sy * sx * cz; m[2] = sy * cx; m[3] = cx * sz; m[4] = cx * cz; m[5] = -sx; m[6] = -sy * cz + cy * sx * sz; m[7] = sy * sz + cy * sx * cz; m[8] = cy * cx; return this; }
  /** Part of the way between two poses. */
  mix(a, b, k) { for (const q of ['x', 'y', 'z', 'pitch', 'roll']) this[q] = a[q] + (b[q] - a[q]) * k; this.yaw = a.yaw + wrapPi(b.yaw - a.yaw) * k; return this.set(); }
  out(x, y, z, o) { const m = this.m; o.x = m[0] * x + m[1] * y + m[2] * z + this.x; o.y = m[3] * x + m[4] * y + m[5] * z + this.y; o.z = m[6] * x + m[7] * y + m[8] * z + this.z; return o; }
  in(x, y, z, o) { const m = this.m; x -= this.x; y -= this.y; z -= this.z; o.x = m[0] * x + m[3] * y + m[6] * z; o.y = m[1] * x + m[4] * y + m[7] * z; o.z = m[2] * x + m[5] * y + m[8] * z; return o; }
  dir(x, y, z, o) { const m = this.m; o.x = m[0] * x + m[1] * y + m[2] * z; o.y = m[3] * x + m[4] * y + m[5] * z; o.z = m[6] * x + m[7] * y + m[8] * z; return o; }
  undir(x, y, z, o) { const m = this.m; o.x = m[0] * x + m[3] * y + m[6] * z; o.y = m[1] * x + m[4] * y + m[7] * z; o.z = m[2] * x + m[5] * y + m[8] * z; return o; }
}
export { Pose };

/** The rocks and all six hulls as one thing to bump into, look past and shoot at. */
class Hulls {
  constructor(ships, rocks, hull) { this.s = ships; this.rocks = rocks; this.hull = hull; this.h = { d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, mat: 0, tri: -1, back: false, ship: -1 }; this.t = {}; this.o = {}; this.skip = -1; }
  /** Does a line of this length come near a ship at all? */
  _by(S, ox, oy, oz, dx, dy, dz, max) { if (S.state < 0 || S.i === this.skip) return false; const x = S.at.x - ox, y = S.at.y + 6 - oy, z = S.at.z - oz, t = clamp(x * dx + y * dy + z * dz, 0, max), a = x - dx * t, b = y - dy * t, c = z - dz * t; return a * a + b * b + c * c < 484; }
  ray(ox, oy, oz, dx, dy, dz, max = 1e9) {
    const H = this.h, r = this.rocks.ray(ox, oy, oz, dx, dy, dz, max); let hit = false, lim = max; if (r) { Object.assign(H, r); H.ship = -1; lim = r.d; hit = true; }
    for (const S of this.s) { if (!this._by(S, ox, oy, oz, dx, dy, dz, lim)) continue; S.at.in(ox, oy, oz, A); S.at.undir(dx, dy, dz, B); const q = this.hull.ray(A.x, A.y, A.z, B.x, B.y, B.z, lim); if (!q) continue; lim = q.d; hit = true; H.d = q.d; H.mat = q.mat; H.tri = q.tri; H.back = q.back; H.ship = S.i; S.at.dir(q.nx, q.ny, q.nz, B); H.nx = B.x; H.ny = B.y; H.nz = B.z; H.x = ox + dx * q.d; H.y = oy + dy * q.d; H.z = oz + dz * q.d; }
    return hit ? H : null;
  }
  clear(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; for (const S of this.s) { if (!this._by(S, ax, ay, az, dx / l, dy / l, dz / l, l)) continue; S.at.in(ax, ay, az, A); S.at.in(bx, by, bz, B); if (!this.hull.clear(A.x, A.y, A.z, B.x, B.y, B.z)) return false; } return this.rocks.clear(ax, ay, az, bx, by, bz);
  }
  capsule(x, y, z, r, h, out) {
    let hit = this.rocks.capsule(x, y, z, r, h, out); this.last = -1; const T = this.t; for (const S of this.s) { if (S.state < 0) continue; const X = x - S.at.x, Z = z - S.at.z; if (X * X + Z * Z > 480) continue; S.at.in(x, y, z, A); if (Math.abs(A.x) > 6 || !this.hull.capsule(A.x, A.y, A.z, r, h, T) || hit && T.pen <= out.pen) continue; S.at.dir(T.nx, T.ny, T.nz, B); out.nx = B.x; out.ny = B.y; out.nz = B.z; out.pen = T.pen; out.mat = T.mat; out.fy = T.fy; hit = true; this.last = S.i; } return hit;
  }
}

export class Fleet {
  constructor(s) {
    this.s = s; const W = s.W, F = W.fleet; if (!F) throw new Error('Naval Warfare needs the open sea'); this.hull = F.bvh; this.nav = F.nav; this.t0 = s.time; this.balls = []; this.nBall = 0; this.over = 0;
    this.ships = SHIPS.map((q, i) => { const a = i / 6 * Math.PI * 2, S = { i, ...q, team: i, hp: HULL, max: HULL, wood: WOOD, state: 1, sunk: 0, v: 3, w: 0, rud: 0, sail: .75, px: 0, pz: 0, vx: 0, vz: 0, dy: 0, at: new Pose(), was: new Pose(), helm: null, man: 0, tg: null, mood: 'broad', moodT: 16 + s.rng() * 26, think: s.rng(), crewT: s.rng() * .8, crunch: 0, burn: 0, fuse: null, side: s.rng() < .5 ? 1 : -1, hurt: 0, by: null, alarm: -99,
      guns: [-1, 1].flatMap(k => D.guns.map((z, j) => ({ i: (k > 0 ? 4 : 0) + j, side: k, z, by: null, t: 3 + s.rng() * 5, yaw: 0, pitch: .04, kick: 0, tg: null, idle: 0, err: 0, erp: 0 }))) }; S.at.x = Math.cos(a) * RING; S.at.z = Math.sin(a) * RING; { const q = a + Math.PI - .42 * S.side; S.at.yaw = Math.atan2(-Math.cos(q), -Math.sin(q)); } S.at.y = seaH(S.at.x, S.at.z, s.time); S.at.set(); S.was.copy(S.at); return S; });
    this.hulls = new Hulls(this.ships, W.bvh, F.bvh); this.deckW = { bvh: F.bvh, bounds: { x: 99, z: 99 } }; s.W = { ...W, bvh: this.hulls, deep: -40, bounds: { x: SEA_R + 40, z: SEA_R + 40 }, water: false }; s.ships = this.ships; s.aboard = a => a.ship >= 0 && a.ship !== a.team; s.score = [0, 0, 0, 0, 0, 0]; this.spots = this._spots();
  }
  /** Free places along both rails where somebody can climb or swing aboard, in the ship's own frame. */
  _spots() { const L = [], o = {}; for (const s of [-1, 1]) for (let z = -7.7; z < 3.7; z += .45) if (!this.hull.capsule(s * 3.28, D.DECK + .04, z, MV.R, MV.H, o) || o.pen < .02) L.push({ x: s * 3.28, y: D.DECK + .04, z, s }); return L; }
  get time() { return this.s.time - this.t0; }
  height(x, z) { return seaH(x, z, this.s.time); }
  crew(t) { let n = 0; for (const a of this.s.actors.values()) if (a.team === t && a.alive) n++; return n; }
  /** Is anybody of this crew still in it? */
  alive(t) { return this.ships[t].state > 0 || this.crew(t) > 0; }
  left() { let n = 0; for (let i = 0; i < 6; i++) if (this.alive(i)) n++; return n; }
  sides() { for (const a of this.s.actors.values()) if (a.human) a.team = 0; }
  fill(ses) { const s = this.s, n = [0, 0, 0, 0, 0, 0], lite = ses.mode === 'menu' && !ses.full, want = lite ? 3 : CREW; for (const a of s.actors.values()) if (a.kind === 'bot') n[a.team]++; for (let t = 0; t < 6; t++) while (n[t] < want) { const a = ses.bot(t); this.kit(a); s.equip(a, a.load); a.deadT = 99; n[t]++; } }
  // ---- online: the host sails the ships for everybody; the others keep their own copy close to it
  open() { return this.time < STORM - 60 && this.ships.filter(S => S.state > 0).length > 2; }
  /** People spread out over the ships that still float. */
  seat() { const n = [0, 0, 0, 0, 0, 0]; for (const a of this.s.actors.values()) if (a.human) n[a.team]++; let b = 0, bs = 1e9; for (const S of this.ships) { if (S.state <= 0) continue; const v = n[S.i] * 10 - S.hp / S.max; if (v < bs) { bs = v; b = S.i; } } return b; }
  adopt() { for (const a of this.s.actors.values()) if (a.kind === 'bot') { a.job = null; if (a.climb || a.swing) { a.climb = a.swing = a.rope = null; } } }
  pack() { const p = new Pack(), L = []; for (const S of this.ships) { p.num(S.at.x, -190, 190, 15).num(S.at.z, -190, 190, 15).ang(S.at.yaw, 11).num(S.v, 0, 9, 8).num(S.w, -.25, .25, 8).num(S.rud, -1, 1, 6).num(S.sail, 0, 1, 5).num(S.hp, 0, HULL, 11).num(S.wood, 0, WOOD, 6).put(S.state + 1, 2).num(S.sunk, 0, 21, 6).num(S.fuse ? S.fuse.k : 0, 0, 1, 6).num(S.px, -6, 6, 7).num(S.pz, -6, 6, 7); if (S.state <= 0) L.push(S.i, S.by || '', S.how || ''); } return [p.end(), ['', 'last', 'time'].indexOf(this.how || ''), ...L]; }
  read(z, age, hard) {
    const s = this.s, u = new Unpack(z[0]); if (u.s.length < 100) return; this.how = ['', 'last', 'time'][z[1]] || this.how; const gone = new Map(); for (let i = 2; i + 2 < z.length; i += 3) gone.set(z[i], [z[i + 1], z[i + 2]]);
    for (const S of this.ships) {
      let x = u.num(-190, 190, 15), zz = u.num(-190, 190, 15), yaw = u.ang(11); const v = u.num(0, 9, 8), w = u.num(-.25, .25, 8), rud = u.num(-1, 1, 6), sail = u.num(0, 1, 5), hp = u.num(0, HULL, 11), wood = u.num(0, WOOD, 6), st = u.get(2) - 1, sunk = u.num(0, 21, 6), fuse = u.num(0, 1, 6), px = u.num(-6, 6, 7), pz = u.num(-6, 6, 7), h = S.helm != null ? s.actors.get(S.helm) : null;
      const t = clamp(age, 0, .8); yaw = wrapPi(yaw + w * t); x += (-Math.sin(yaw) * v + px) * t; zz += (-Math.cos(yaw) * v + pz) * t; const ex = x - S.at.x, ez = zz - S.at.z, ey = wrapPi(yaw - S.at.yaw); if (S.state >= 0 && st >= 0) { if (hard || Math.hypot(ex, ez) > 14) { S.at.x = x; S.at.z = zz; S.at.yaw = yaw; S.at.y = seaH(x, zz, s.time); S.at.set(); S.was.copy(S.at); S.err = null; } else S.err = [ex, ez, ey]; }
      if (!(h && h.mine)) { S.rud = rud; S.sail = sail; S.w += (w - S.w) * .5; } S.v += (v - S.v) * .5; S.px = px; S.pz = pz; S.wood = wood; const f = S.fuse, mine = f && f.mine && s.time - f.t < .6; if (!mine) S.fuse = fuse > .02 ? { k: fuse, by: null, t: s.time } : null;
      if (st > 0) { const a = S.hp / S.max, k = hp / S.max; if (!hard && hp < S.hp - 14) S.hurt = 1; if (!hard) for (const q of [.5, .25]) if (a > q && k <= q) s.ev.push({ t: 'ship', k: 'hurt', S, q }); S.hp = hp; }
      else if (S.state > 0) { const g = gone.get(S.i) || []; S.how = g[1]; if (hard) { S.hp = 0; S.state = 0; S.sunk = sunk; } else this._sink(S, g[0] ? s.actors.get(g[0]) : null, g[1]); } if (st < 0 && S.state === 0 && hard) { S.state = -1; S.at.y = -60; S.at.set(); S.was.copy(S.at); } else if (st === 0 && S.state === 0 && Math.abs(sunk - S.sunk) > 1.5) S.sunk = sunk;
    }
  }
  /** Work somebody on another computer did on a hull. */
  news(a, k, i, v) {
    const S = this.ships[i], s = this.s, T = {}; if (!S || S.state !== 1) return; if (k === 5) { S.at.out(D.hatch[0], D.hatch[1] + .4, D.hatch[2], T); s.ev.push({ t: 'ship', k: 'powder', a, S, ...T }); } else if (k === 3) s.ev.push({ t: 'ship', k: 'mend', a, S }); if (!s.host) return;
    if (k === 2) this.harm(S, clamp(v, 0, 120), a, 'cannon'); else if (k === 3 && S.team === a.team) { const n = Math.min(S.wood, S.max - S.hp, clamp(v, 0, 30)); S.hp += n; S.wood -= n; } else if (k === 4 && S.team !== a.team) { const f = S.fuse || (S.fuse = { k: 0 }); f.by = a.id; f.t = s.time + .3; f.k = Math.min(.98, Math.max(f.k, v / 100)); if (s.time - S.alarm > 10) { S.alarm = s.time; s.ev.push({ t: 'ship', k: 'fuse', a, S }); } } else if (k === 5 && S.team !== a.team) { S.fuse = null; S.blown = true; this.harm(S, HULL * .46, a, 'powder'); }
  }
  /** Somebody else's cannon went off: the ball flies here too, but only its owner says what it hits. */
  shell(a, q, x, y, z, vx, vy, vz) { const S = this.ships[q >> 3], g = S && S.guns[q & 7]; if (!g) return; g.t = LOAD * (a.human ? 1 : 1.9); g.kick = 1; const v = Math.hypot(vx, vy, vz) || 1; const b = { id: ++this.nBall, x, y, z, vx, vy, vz, a, s: S.i, t: 0, ghost: 1 }; this.balls.push(b); a.lastShot = this.s.time; this.s.ev.push({ t: 'ship', k: 'fire', S, g, a, b, x, y, z, dx: vx / v, dy: vy / v, dz: vz / v }); }
  /** A hand on the wheel somewhere else. */
  steer(a, i, rud, sail) { const S = this.ships[i]; if (S && a.st && a.st.k === 'helm' && a.st.s === i) { S.rud = clamp(rud, -1, 1); S.sail = clamp(sail, 0, 1); } }
  /** What a bird from another computer is doing on a ship: 1 the helm, 2 to 9 a gun, 10 climbing, 11 on a rope. k is the ship, or -1. */
  post(a, k, c, lx, ly, lz) {
    const s = this.s, S = k >= 0 ? this.ships[k] : null, was = a.ship ?? -1; if (was !== k) { a.ship = k; if (S && S.team !== a.team && a.last !== k) { a.last = k; s.ev.push({ t: 'ship', k: 'board', a, S }); } } const on = a.st ? a.st.k === 'helm' ? 1 : 2 + a.st.i : 0, to = S && c > 0 && c < 10 ? c : 0; a.swim = k < 0 && a.wet;
    if (on !== to || a.st && a.st.s !== k) { this.quit(a); if (to && S.state === 1) { const g = to > 1 ? S.guns[to - 2] : null, o = s.actors.get(g ? g.by : S.helm); if (!(o && o !== a && o.human)) { if (o && o !== a) this.quit(o); if (g) g.by = a.id; else S.helm = a.id; a.st = { k: g ? 'gun' : 'helm', s: k, i: g ? g.i : 0 }; } } } if (a.st && a.st.k === 'gun') { const g = S.guns[a.st.i], b = g.side > 0 ? -PI / 2 : PI / 2; g.yaw = clamp(wrapPi(a.yaw - S.at.yaw - b), -ARC, ARC); g.pitch = clamp(a.pitch + (a.human ? .035 : 0), DOWN, UP); }
    if (c === 10 && S) { if (!a.climb) { const sd = Math.sign(lx) || 1; a.climb = { k, s: sd, z: lz, t: 0, y: Math.min(ly, 0), to: this._near(sd, lz) }; s.ev.push({ t: 'ship', k: 'climb', a, S }); } const q = a.climb, top = D.DECK + D.RAIL - .13; q.t = Math.abs(lx) < 3.9 && ly > top - .4 ? .9 : clamp((ly - q.y) / (top - q.y), 0, 1) * .76; } else a.climb = null;
    if (c === 11 && S) { const m = Math.abs(lz - D.masts[0][0]) < Math.abs(lz - D.masts[1][0]) ? 0 : 1; if (!a.swing) { a.swing = { far: 1 }; s.ev.push({ t: 'ship', k: 'swing', a, S }); } if (!a.rope) a.rope = {}; S.at.out(Math.sign(lx || 1) * 4.4, 15.4, D.masts[m][0], a.rope); } else if (a.swing) a.swing = a.rope = null;
  }
  kit(a) { const r = this.s.rng, L = botLoadout(r, this.s.wear); L.abil = r.shuffle(SAFE.slice()).slice(0, 3); L.leth = r.pick(KIT); a.load = L; }

  // ------------------------------------------------------------------------------------------------------ coming back
  wait(a) { return this.ships[a.team].state > 0 ? BACK : 1e9; }
  /** Nobody comes back without a ship. */
  out(a) { return this.ships[a.team].state <= 0 && !a.alive; }
  spawnPoint(a) {
    const s = this.s, S = this.ships[a.team], r = s.rng; if (a.kind === 'bot' && a.deaths) this.kit(a); let b = null, bs = -1e9; const L = [...s.W.spawns[0], ...s.W.spawns[1]]; for (const q of L) { let v = r() * 5 + (q.y < 3 ? 6 : 0); S.at.out(q.x, q.y, q.z, A); for (const p of s.actors.values()) if (p.alive && p !== a && p.ship === S.i) { const d = Math.hypot(p.x - A.x, p.z - A.z); if (Math.abs(p.y - A.y) > 1.6) continue; if (d < 1) v -= 30; if (p.team !== a.team) v -= 26 / (1 + d * .3); } if (v > bs) { bs = v; b = q; } }
    this._reset(a); a.ship = S.i; S.at.out(b.x, b.y + .03, b.z, A); return { x: A.x, y: A.y, z: A.z, yaw: wrapPi(S.at.yaw + (b.yaw || 0)) };
  }
  _reset(a) { this.quit(a); a.climb = a.swing = a.rope = null; a.swim = false; a.cold = 0; a.job = null; }
  died(v, a) { if (a) this.s.score[a.team]++; this._reset(v); v.out = this.out(v); }

  // ------------------------------------------------------------------------------------------------------------ stations
  /** Leave the helm or a gun. */
  quit(a) { const q = a.st; if (!q) return; a.st = null; const S = this.ships[q.s]; if (q.k === 'helm') { if (S.helm === a.id) S.helm = null; } else if (S.guns[q.i].by === a.id) { S.guns[q.i].by = null; } }
  take(a, S, k, i = 0) { this.quit(a); const g = k === 'gun' ? S.guns[i] : null, old = this.s.actors.get(g ? g.by : S.helm); if (old && old !== a) { if (old.human) return false; this.quit(old); old.job = null; } if (g) { g.by = a.id; g.idle = 0; } else S.helm = a.id; a.st = { k, s: S.i, i }; a.vx = a.vz = a.vy = 0; a.sliding = false; a.reload = null; a.sprint = false; this.s.ev.push({ t: 'ship', k: 'take', a, S, g }); return true; }
  busy(a) { return !!(a.st || a.climb); }

  // -------------------------------------------------------------------------------------------------------- every step
  /** Before anybody moves: sail the ships, then carry along everything that lies on them. */
  pre(dt) {
    const s = this.s, live = s.state === 'live'; for (const S of this.ships) { S.was.copy(S.at); if (S.state >= 0) this._sail(S, dt, live); } this._bump(dt); for (const S of this.ships) if (S.state >= 0) this._ride(S, dt);
    for (const a of s.actors.values()) if (!a.mine && a.alive && a.ship >= 0) { const S = this.ships[a.ship]; if (S.state >= 0) { S.was.in(a.x, a.y, a.z, B); S.at.out(B.x, B.y, B.z, a); a.yaw = wrapPi(a.yaw + S.dy); } }
    for (const L of [s.orbs, s.gear, s.zones, s.barriers]) for (const o of L) this.carry(o); for (const a of s.actors.values()) { if (a.hook) this.carry(a.hook); if (a.human && a.hist && a.ship >= 0) for (const h of a.hist) { A.x = h[0]; A.y = h[1]; A.z = h[2]; this.carry(A); h[0] = A.x; h[1] = A.y; h[2] = A.z; } }
  }
  /** Move a loose thing with the ship it is on. */
  carry(o) { for (const S of this.ships) { if (S.state < 0 || Math.abs(o.x - S.was.x) > 18 || Math.abs(o.z - S.was.z) > 18) continue; const q = S.was.in(o.x, o.y, o.z, B), b = D.box; if (Math.abs(q.x) > b[0] || q.y < b[1] || q.y > b[2] || q.z < b[3] || q.z > b[4]) continue; S.at.out(q.x, q.y, q.z, o); if (o.yaw !== undefined) o.yaw += S.dy; return S; } return null; }
  _sail(S, dt, live) {
    const p = S.at, h = S.helm != null ? this.s.actors.get(S.helm) : null; if (live && this.s.host && S.state > 0 && (!h || h.kind === 'bot')) this._captain(S, dt, !!h); if (S.state === 0) { S.sail = 0; S.sunk += dt; }
    const top = VMAX * (.55 + .45 * Math.max(.3, S.hp / S.max)) * S.sail; S.v += clamp(top - S.v, -1.1 * dt, .95 * dt); S.w = damp(S.w, S.rud * TURN * (.38 + .62 * S.v / VMAX), 1.5, dt); p.yaw = wrapPi(p.yaw + S.w * dt); const k = Math.exp(-1.3 * dt); S.px *= k; S.pz *= k;
    S.vx = -Math.sin(p.yaw) * S.v + S.px; S.vz = -Math.cos(p.yaw) * S.v + S.pz; p.x += S.vx * dt; p.z += S.vz * dt; if (S.err) { const e = S.err, q = 1 - Math.exp(-2.4 * dt); p.x += e[0] * q; p.z += e[1] * q; p.yaw = wrapPi(p.yaw + e[2] * q); e[0] -= e[0] * q; e[1] -= e[1] * q; e[2] -= e[2] * q; } const r = Math.hypot(p.x, p.z); if (r > SEA_R - 5) { const q = Math.min(6, (r - SEA_R + 5) * 1.2) * dt / r; p.x -= p.x * q; p.z -= p.z * q; }
    if (live && S.state > 0) { const T = this.time - STORM; if (T > 0) this.harm(S, T * .1 * dt, null, 'storm'); if (S.fuse && this.s.time - S.fuse.t > .25) { S.fuse.k -= dt / FUSE * .8; if (S.fuse.k <= 0) S.fuse = null; } }
    for (const g of S.guns) { g.t = Math.max(0, g.t - dt); g.kick = Math.max(0, g.kick - dt * 1.6); } S.hurt = Math.max(0, S.hurt - dt); S.crunch = Math.max(0, S.crunch - dt);
  }
  /** Hulls against hulls and rocks. */
  _bump(dt) {
    const L = this.ships, ends = (S, o) => { const x = -Math.sin(S.at.yaw) * 10.5, z = -Math.cos(S.at.yaw) * 10.5; o[0] = S.at.x - x; o[1] = S.at.z - z; o[2] = x * 2; o[3] = z * 2; return o; }, P = [], Q = [];
    const hit = (S, v, o) => { if (v < 1.2 || S.crunch > 0) return; S.crunch = 1.6; this.harm(S, Math.min(150, v * 20), o && o.team !== undefined ? this._who(o) : null, 'ram'); this.s.ev.push({ t: 'ship', k: 'ram', S, v, o }); };
    for (let i = 0; i < 6; i++) { const S = L[i]; if (S.state < 0) continue; ends(S, P); for (let j = i + 1; j < 6; j++) { const T = L[j]; if (T.state < 0 || D2(S.at, T.at) > 31) continue; ends(T, Q); // closest points of two keels
          let t = 0, u = 0; const rx = P[0] - Q[0], rz = P[1] - Q[1], a = 441, b = P[2] * Q[2] + P[3] * Q[3], c = P[2] * rx + P[3] * rz, f = Q[2] * rx + Q[3] * rz, den = a * a - b * b; t = den > 1 ? clamp((b * f - c * a) / den, 0, 1) : .5; u = clamp((b * t + f) / a, 0, 1); t = clamp((b * u - c) / a, 0, 1); const dx = rx + P[2] * t - Q[2] * u, dz = rz + P[3] * t - Q[3] * u, d = Math.hypot(dx, dz) || .01; if (d > 8.15) continue; const nx = dx / d, nz = dz / d, o = (8.15 - d) / 2, v = -((S.vx - T.vx) * nx + (S.vz - T.vz) * nz); S.at.x += nx * o; S.at.z += nz * o; T.at.x -= nx * o; T.at.z -= nz * o; if (v > 0) { S.px += nx * v * .55; S.pz += nz * v * .55; T.px -= nx * v * .55; T.pz -= nz * v * .55; if (S.state && T.state) { hit(S, v, T); hit(T, v, S); } } S.v *= 1 - .3 * dt; T.v *= 1 - .3 * dt; }
      for (const [x, z, r] of ROCKS) { const R = r * .92 + 4, ax = P[0] - x, az = P[1] - z, t = clamp(-(ax * P[2] + az * P[3]) / 441, 0, 1), dx = ax + P[2] * t, dz = az + P[3] * t, d = Math.hypot(dx, dz) || .01; if (d >= R) continue; const nx = dx / d, nz = dz / d, v = -(S.vx * nx + S.vz * nz); S.at.x += nx * (R - d); S.at.z += nz * (R - d); if (v > 0) { S.px += nx * v * 1.1; S.pz += nz * v * 1.1; if (S.state) hit(S, v * 1.6, null); } S.v *= 1 - .5 * dt; } }
  }
  _who(S) { const a = S.helm != null ? this.s.actors.get(S.helm) : null; return a && a.team === S.team ? a : null; }
  /** The waves lift the hull and lean it. A sinking ship goes down by the head or the stern. */
  _ride(S, dt) {
    const p = S.at, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), t = this.s.time, h = (x, z) => seaH(p.x + cy * x + sy * z, p.z - sy * x + cy * z, t), b = h(0, -11), a = h(0, 11), l = h(-4, 0), r = h(4, 0), c = h(0, 0); let y = (b + a + l + r + c * 2) / 6 * .92, P = clamp(Math.atan2(b - a, 22) * .8, -.085, .085), R = clamp(Math.atan2(r - l, 8) * .5 + S.w * .22, -.085, .085);
    if (S.state === 0) { const q = clamp(S.sunk / SINK, 0, 1.2), e = S.i & 1 ? 1 : -1; y -= 13.5 * q ** 2.1 + 1.2 * q; P += e * .52 * q ** 1.6; R += (S.i & 2 ? 1 : -1) * .42 * q ** 1.3; if (S.sunk > SINK + 1.5) { S.state = -1; this._lost(S); return; } }
    const k = S.state ? 2.6 : 5; p.y = damp(p.y, y, S.state ? 4 : 6, dt); p.pitch = damp(p.pitch, P, k, dt); p.roll = damp(p.roll, R, k, dt); p.set(); S.dy = wrapPi(p.yaw - S.was.yaw);
  }
  _lost(S) { S.at.y = -60; S.at.set(); S.was.copy(S.at); this.s.ev.push({ t: 'ship', k: 'gone', S }); for (const a of this.s.actors.values()) if (a.ship === S.i) { this.quit(a); a.climb = a.swing = null; a.ship = -1; } }
  harm(S, n, a, how) {
    if (!this.s.host) { if (a && a.mine && a.team !== S.team && S.state === 1) { a.hull = (a.hull || 0) + n; S.hurt = 1; this.s.net.push(['q', a.id, how === 'powder' ? 5 : 2, S.i, Math.round(n)]); } return; }
    if (S.state !== 1 || this.s.state !== 'live' || a && a.team === S.team) return; const was = S.hp / S.max; S.hp -= n; if (how !== 'storm') S.hurt = 1; if (a) { S.by = a.id; a.hull = (a.hull || 0) + n; } const k = S.hp / S.max; for (const q of [.5, .25]) if (was > q && k <= q) this.s.ev.push({ t: 'ship', k: 'hurt', S, q });
    if (S.hp <= 0) this._sink(S, a || (S.by != null ? this.s.actors.get(S.by) : null), how);
  }
  _sink(S, b, how) {
    S.hp = 0; S.state = 0; S.sunk = 0; S.fuse = null; S.how = how; S.by = b ? b.id : null; if (b) b.sunk = (b.sunk || 0) + 1; for (const g of S.guns) { const o = g.by != null && this.s.actors.get(g.by); if (o) this.quit(o); } const h = S.helm != null && this.s.actors.get(S.helm); if (h) this.quit(h); this.s.ev.push({ t: 'ship', k: 'sink', S, by: b, how }); for (const v of this.s.actors.values()) if (v.team === S.team) v.out = !v.alive;
  }
  step(dt) {
    // nobody runs dry at sea: the bag never empties, only the magazine
    for (const a of this.s.actors.values()) if (a.human && a.alive) for (const g of a.guns) { const w = g && gunStats(g); if (w && w.mag) g.res = w.reserve || w.mag; }
    this._balls(dt); if (!this.s.host) return; for (const S of this.ships) if (S.state > 0) { S.crewT -= dt; if (S.crewT <= 0) { S.crewT = .7; this._muster(S); } } }
  check() { const s = this.s, L = [0, 1, 2, 3, 4, 5].filter(t => this.alive(t)); if (L.length <= 1) { this.how = 'last'; s.end(L.length ? L[0] : -1); } else if (s.left <= 0) { this.how = 'time'; const q = this.ships.slice().sort((a, b) => (b.state > 0 ? b.hp : 0) - (a.state > 0 ? a.hp : 0) || s.score[b.i] - s.score[a.i]); s.end(q[0].i); } }

  // ------------------------------------------------------------------------------------------------------- moving birds
  /** Which ship is under this bird, by where the ships were when it last stood still. -1: none. */
  where(a) {
    let b = -1, bs = 1e9; for (const S of this.ships) { if (S.state < 0) continue; const p = S.was; if (Math.abs(a.x - p.x) > 18 || Math.abs(a.z - p.z) > 18) continue; const q = p.in(a.x, a.y, a.z, A); if (q.y < -.5 || q.y > 18 || q.z < -16.4 || q.z > 15.7 || Math.abs(q.x) > 4.5) continue; if (S.state === 0 && a.y < this.height(a.x, a.z) - .9) continue; const v = Math.abs(q.x) - (a.ship === S.i ? a.ground ? 9 : .7 : 0); if (v < bs) { bs = v; b = S.i; } } return b;
  }
  _hop(a, k) { const f = a.ship >= 0 ? this.ships[a.ship] : null, t = k >= 0 ? this.ships[k] : null; a.vx += (f ? f.vx : 0) - (t ? t.vx : 0); a.vz += (f ? f.vz : 0) - (t ? t.vz : 0); a.ship = k; if (t) { a.cold = 0; if (t.team !== a.team && a.last !== k) { a.last = k; this.s.ev.push({ t: 'ship', k: 'board', a, S: t }); } } }
  /** Takes the place of the ordinary step for everybody at sea. */
  move(a, i, dt, mod, ev) {
    if (a.ship === undefined) { a.ship = -1; a.cold = 0; } a.rope = null; if (a.swing) return this._swing(a, dt, ev); if (a.climb) return this._climb(a, dt, ev); if (a.st) return this._man(a, i, dt); const k = this.where(a); if (k !== a.ship) this._hop(a, k); if (k < 0) return this._wet(a, i, dt, mod, ev);
    const S = this.ships[k], P = S.was, Q = S.at, c = Math.cos(P.yaw), n = Math.sin(P.yaw), H = a.hook, hx = H && H.x, hy = H && H.y, hz = H && H.z; a.swim = false; a.wet = false; P.in(a.x, a.y, a.z, A); a.x = A.x; a.y = A.y; a.z = A.z; let vx = a.vx, vz = a.vz; a.vx = c * vx - n * vz; a.vz = n * vx + c * vz; a.yaw -= P.yaw; if (H) { Q.in(H.x, H.y, H.z, A); H.x = A.x; H.y = A.y; H.z = A.z; }
    walk(a, i, dt, this.deckW, mod, ev); if (H) { H.x = hx; H.y = hy; H.z = hz; } a.wet = false;
    const C = Math.cos(Q.yaw), N = Math.sin(Q.yaw); vx = a.vx; vz = a.vz; a.vx = C * vx + N * vz; a.vz = -N * vx + C * vz; a.yaw = wrapPi(a.yaw + Q.yaw); Q.out(a.x, a.y, a.z, a);
  }
  /** Out of the ships: on a rock, in the air, or in the water. */
  _wet(a, i, dt, mod, ev) {
    const h = this.height(a.x, a.z), sub = h - a.y, W = this.s.W, f = sub > -.5 ? this.hulls.rocks.ray(a.x, a.y + 1.3, a.z, 0, -1, 0, 2.7) : null, dry = f && f.ny > .5 && f.y > h - 1.02; if (dry && a.swim) { a.swim = false; a.y = Math.max(a.y, f.y + .02); }
    if (!a.swim && (sub < .95 || dry)) { walk(a, i, dt, W, mod, ev); a.wet = sub > .2; a.cold = Math.max(0, a.cold - dt * .3); if (a.cold <= 0) a.cold = 0; return; }
    if (!a.swim) { a.swim = true; a.sliding = false; a.hook = null; a.vy *= .35; } a.wet = true; a.ground = false; a.airT = 0; a.sprint = false; a.h = MV.H; a.eye = damp(a.eye, MV.EYE, 10, dt); a.step = 0; a.dist += dt * 1.4;
    const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), wx = cy * i.mx - sy * i.mz, wz = -sy * i.mx - cy * i.mz, l = Math.hypot(wx, wz), sp = (i.sprint ? 5.4 : 4.4) * mod.speed / Math.max(1, l), q = 1 - Math.exp(-3.4 * dt); a.vx += (wx * sp - a.vx) * q; a.vz += (wz * sp - a.vz) * q; a.vy = damp(a.vy, clamp((h - 1.2 - a.y) * 5, -4, 5), 7, dt); a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; const o = this.hulls.o; let side = -1;
    for (let n = 0; n < 3; n++) { if (!this.hulls.capsule(a.x, a.y, a.z, MV.R, a.h, o) || o.pen < 1e-3) break; if (this.hulls.last >= 0) side = this.hulls.last; a.x += o.nx * o.pen; a.z += o.nz * o.pen; a.y += Math.max(0, o.ny) * o.pen; const vn = a.vx * o.nx + a.vz * o.nz; if (vn < 0) { a.vx -= o.nx * vn; a.vz -= o.nz * vn; } }
    const B0 = W.bounds; a.x = clamp(a.x, -B0.x, B0.x); a.z = clamp(a.z, -B0.z, B0.z); a.cold += dt; if (a.cold > COLD) { a.coldT = (a.coldT || 0) - dt; if (a.coldT <= 0) { a.coldT = 1; a.shield = 0; this.s._take(a, 13, null, { w: 'sea' }, 0); if (!a.alive) return; } }
    // up the side of a ship: swim against it
    if (l > .2) for (const S of this.ships) { if (S.state !== 1 || S.i !== side && Math.abs(a.x - S.at.x) + Math.abs(a.z - S.at.z) > 24) continue; const e = S.at.in(a.x, a.y, a.z, A); if (e.z < -10 || e.z > 13 || Math.abs(e.x) > 5.3 || Math.abs(e.x) < 3) continue; const s = Math.sign(e.x), into = -(Math.cos(S.at.yaw) * wx - Math.sin(S.at.yaw) * wz) * s; if (into < .25) continue; const to = this._near(s, e.z); if (!to) continue; a.climb = { k: S.i, s, z: clamp(e.z, to.z - 1.4, to.z + 1.4), t: 0, y: e.y, to }; a.swim = false; a.vx = a.vy = a.vz = 0; a.wet = false; this._hop(a, S.i); this.s.ev.push({ t: 'ship', k: 'climb', a, S }); return; }
  }
  _near(s, z) { let b = null, d = 1e9; for (const q of this.spots) if (!s || q.s === s) { const e = Math.abs(q.z - z); if (e < d) { d = e; b = q; } } return b; }
  /** Hand over hand up the side, then over the rail. */
  _climb(a, dt, ev) {
    const c = a.climb, S = this.ships[c.k]; if (S.state !== 1) { a.climb = null; a.ship = -1; return; } c.t += dt / 2.1; const u = Math.min(1, c.t), T = c.to, top = D.DECK + D.RAIL + .12, x0 = c.s * (hw(c.z) + .72); let x, y, z; if (u < .76) { const k = u / .76, b = k + Math.sin(k * 25) * .012; x = x0; y = c.y + (top - .25 - c.y) * b; z = c.z + (T.z - c.z) * Math.min(1, k * 5); } else { const k = (u - .76) / .24; x = x0 + (T.x - x0) * k; y = top - .25 + (T.y - top + .25) * k + Math.sin(k * Math.PI) * .5; z = T.z; }
    S.at.out(x, y, z, a); a.ground = false; a.airT = 0; a.vx = a.vy = a.vz = 0; a.ship = c.k; a.yaw = wrapPi(a.yaw + S.dy); if (u < .30) { S.at.dir(-c.s, 0, 0, B); a.yaw = wrapPi(a.yaw + wrapPi(Math.atan2(-B.x, -B.z) - a.yaw) * (1 - Math.exp(-7 * dt))); a.pitch = damp(a.pitch, .08, 5, dt); } else if (a.kind !== 'bot') a.pitch = damp(a.pitch, u < .46 ? .08 : u < .82 ? -.62 : -.05, 4.5, dt); a.step = damp(a.step, 0, 14, dt); a.eye = damp(a.eye, MV.EYE, 10, dt); if (u >= 1) { a.climb = null; a.ground = true; a.land = .2; ev.push('land'); }
  }
  /** Across on a rope. */
  _swing(a, dt, ev) {
    const c = a.swing, S = this.ships[c.k], F = this.ships[c.from]; if (S.state !== 1) { a.swing = null; a.ship = -1; return; } c.t += dt / c.d; const u = Math.min(1, c.t), e = u * u * (3 - 2 * u); S.at.out(c.to.x, c.to.y, c.to.z, B); const x = B.x, y = B.y, z = B.z; if (F.state >= 0) { F.at.out(c.x, c.y, c.z, B); c.wx = B.x; c.wy = B.y; c.wz = B.z; F.at.out(c.mx, 15.4, c.mz, B); c.rx = B.x; c.ry = B.y; c.rz = B.z; }
    a.x = c.wx + (x - c.wx) * e; a.z = c.wz + (z - c.wz) * e; a.y = c.wy + (y - c.wy) * e + Math.sin(Math.PI * Math.min(1, u * 1.04)) * 2.5; a.rope = { x: c.rx, y: c.ry, z: c.rz }; a.vx = a.vz = 0; a.vy = 0; a.ground = false; a.airT += dt; a.yaw = wrapPi(a.yaw + (u < .5 ? F.dy : S.dy)); if (u >= 1) { a.swing = null; a.rope = null; a.ship = c.from; a.ground = true; a.land = .2; this._hop(a, S.i); a.vx = a.vz = 0; ev.push('land'); }
  }
  /** Is there an enemy deck within a rope's length? `look`: it has to be where the bird is facing. */
  reach(a, look) {
    const S = a.ship >= 0 ? this.ships[a.ship] : null; if (!S || S.state < 0 || !a.ground) return null; let b = null, bd = 16.5; for (const T of this.ships) { if (T === S || T.state !== 1 || T.team === a.team && this.s.time < 0) continue; if (D2(S.at, T.at) > 40) continue; for (const q of this.spots) { T.at.out(q.x, q.y, q.z, B); const dx = B.x - a.x, dz = B.z - a.z, d = Math.hypot(dx, dz); if (d >= bd || d < 2.6) continue; if (look && (-Math.sin(a.yaw) * dx - Math.cos(a.yaw) * dz) / d < .72) continue; bd = d; b = { S: T, to: q, d }; } }
    return b;
  }
  cross(a, r) { const S = this.ships[a.ship], q = S.at.in(a.x, a.y, a.z, A), m = Math.abs(q.z - D.masts[0][0]) < Math.abs(q.z - D.masts[1][0]) ? 0 : 1; this.quit(a); a.swing = { k: r.S.i, from: S.i, to: r.to, t: 0, d: .75 + r.d * .05, x: q.x, y: q.y, z: q.z, mx: Math.sign(q.x || 1) * 4.4, mz: D.masts[m][0] }; a.sliding = false; this.s.ev.push({ t: 'ship', k: 'swing', a, S: r.S }); }

  // ------------------------------------------------------------------------------------------------------ helm and guns
  _man(a, i, dt) {
    const q = a.st, S = this.ships[q.s]; if (S.state !== 1) { this.quit(a); return; } a.ship = S.i; a.vx = a.vy = a.vz = 0; a.ground = true; a.airT = 0; a.sliding = false; a.sprint = false; a.h = MV.H; a.eye = damp(a.eye, MV.EYE, 12, dt); a.step = damp(a.step, 0, 14, dt); a.yaw = wrapPi(a.yaw + S.dy); const human = a.kind !== 'bot'; if (human && i.jump) { this.quit(a); a.buf = 0; return; }
    if (q.k === 'helm') { S.at.out(D.helm[0], D.helm[1] + .03, D.helm[2], a); if (human) { S.rud = damp(S.rud, clamp(-i.mx, -1, 1), 5, dt); if (Math.abs(i.mz) > .2) S.sail = clamp(S.sail + i.mz * dt * .55, 0, 1); if (!this.s.host && this.s.time > (a.hwT || 0)) { a.hwT = this.s.time + .1; this.s.net.push(['y', a.id, S.i, Math.round(S.rud * 100) / 100, Math.round(S.sail * 100) / 100]); } } return; }
    const g = S.guns[q.i]; S.at.out(g.side * D.crewX, D.DECK + .03, g.z, a); if (!human) return; const base = g.side > 0 ? -Math.PI / 2 : Math.PI / 2, y = wrapPi(a.yaw - S.at.yaw - base), k = 3.6 * dt; g.yaw += clamp(clamp(y, -ARC, ARC) - g.yaw, -k, k); g.pitch += clamp(clamp(a.pitch + .035, DOWN, UP) - g.pitch, -k * .6, k * .6); if ((i.fireP || i.fire) && g.t <= 0) this.fire(S, g, a);
  }
  /** Where a gun's mouth is and which way it points, in the world. */
  muzzle(S, g, o, pose = S.at) { const b = (g.side > 0 ? -Math.PI / 2 : Math.PI / 2) + g.yaw, c = Math.cos(g.pitch), lx = -Math.sin(b) * c, ly = Math.sin(g.pitch), lz = -Math.cos(b) * c; pose.out(g.side * D.gunX + lx * D.muzzle, D.gunY + ly * D.muzzle, g.z + lz * D.muzzle, o); pose.dir(lx, ly, lz, B); o.dx = B.x; o.dy = B.y; o.dz = B.z; return o; }
  fire(S, g, a) { const o = this.muzzle(S, g, {}), r = this.s.rng; g.t = LOAD * (a.human ? 1 : r.range(1.75, 2.2)) * (a.surge > 0 ? .7 : 1); g.kick = 1; const b = { id: ++this.nBall, x: o.x, y: o.y, z: o.z, vx: o.dx * BALL.v + S.vx, vy: o.dy * BALL.v, vz: o.dz * BALL.v + S.vz, a, s: S.i, t: 0 }; this.balls.push(b); S.px -= o.dx * .22; S.pz -= o.dz * .22; a.lastShot = this.s.time; this.s.net.push(['c', a.id, S.i * 8 + g.i, ...[b.x, b.y, b.z, b.vx, b.vy, b.vz].map(v => Math.round(v * 100) / 100)]); this.s.ev.push({ t: 'ship', k: 'fire', S, g, a, b, ...o }); }
  _balls(dt) {
    const s = this.s, L = this.balls; for (let n = L.length - 1; n >= 0; n--) {
      const b = L[n]; b.t += dt; b.vy -= BALL.g * dt; const v = Math.hypot(b.vx, b.vy, b.vz), l = v * dt, dx = b.vx / v, dy = b.vy / v, dz = b.vz / v; this.hulls.skip = b.s; const h = this.hulls.ray(b.x, b.y, b.z, dx, dy, dz, l); this.hulls.skip = -1; const end = h ? h.d : l;
      if (!b.ghost) for (const a of s.actors.values()) { if (!a.alive || a.shield > 0 || !s.foes(b.a, a)) continue; const X = a.x - b.x, Y = a.y + .95 - b.y, Z = a.z - b.z, t = clamp(X * dx + Y * dy + Z * dz, 0, end), q = Math.hypot(X - dx * t, (Y - dy * t) * .5, Z - dz * t); if (q < .62) s.hurt(a, 420, b.a, { w: 'cannon', head: false, crit: false, blast: true, x: a.x, y: a.y + 1, z: a.z, kx: dx * 9, ky: 4, kz: dz * 9 }); }
      if (h) { L.splice(n, 1); const S = h.ship >= 0 ? this.ships[h.ship] : null, x = h.x, y = h.y, z = h.z; s.ev.push({ t: 'ship', k: S ? 'hit' : 'rock', S, b, a: b.a, x, y, z, nx: h.nx, ny: h.ny, nz: h.nz }); if (S && S.team !== b.a.team && !b.ghost) { b.a.balls = (b.a.balls || 0) + 1; this.harm(S, b.a.human ? s.rng.range(88, 108) : s.rng.range(52, 70), b.a, 'cannon'); for (const a of s.actors.values()) { if (!a.alive || a.shield > 0 || !s.foes(b.a, a)) continue; const X = a.x - x, Y = a.y + .9 - y, Z = a.z - z, d = Math.hypot(X, Y, Z); if (d > BALL.r) continue; const k = 1 - .65 * d / BALL.r; s.hurt(a, 125 * k, b.a, { w: 'cannon', head: false, crit: false, blast: true, x: a.x, y: a.y + 1.1, z: a.z, kx: X / d * 5 * k, ky: 3 * k, kz: Z / d * 5 * k }); } } continue; }
      b.x += dx * l; b.y += dy * l; b.z += dz * l; if (b.y < this.height(b.x, b.z)) { L.splice(n, 1); s.ev.push({ t: 'ship', k: 'miss', b, x: b.x, y: this.height(b.x, b.z), z: b.z }); } else if (b.t > 6) L.splice(n, 1);
    }
  }

  // ---------------------------------------------------------------------------------------------------- the powder store
  _hatch(a) { if (a.ship < 0 || a.st || a.climb || a.swing) return null; const S = this.ships[a.ship]; if (S.state !== 1) return null; const q = S.at.in(a.x, a.y, a.z, A); return Math.hypot(q.x - D.hatch[0], q.z - D.hatch[2]) < D.hatchR && q.y > 1.6 && q.y < 4 ? S : null; }
  /** Standing at the hatch: patch your own hull, or light a fuse under somebody else's. */
  tend(a, S, dt) {
    if (S.team === a.team) { if (S.hp >= S.max || S.wood <= 0) return; const n = Math.min(S.wood, S.max - S.hp, 24 * dt); S.hp += n; S.wood -= n; if (!this.s.host && (a.mendN = (a.mendN || 0) + n) > 6) { this.s.net.push(['q', a.id, 3, S.i, Math.round(a.mendN)]); a.mendN = 0; } if (this.s.time - (a.ham || 0) > .5) { a.ham = this.s.time; this.s.ev.push({ t: 'ship', k: 'mend', a, S }); } return; }
    const f = S.fuse || (S.fuse = { k: 0, by: a.id, t: 0 }); if (f.t === this.s.time) return; f.t = this.s.time; f.by = a.id; f.mine = 1; if (!this.s.host && this.s.time - (a.fuT || 0) > .25) { a.fuT = this.s.time; this.s.net.push(['q', a.id, 4, S.i, Math.round(f.k * 100)]); } if (this.s.time - S.alarm > 10) { S.alarm = this.s.time; this.s.ev.push({ t: 'ship', k: 'fuse', a, S }); } f.k += dt / (FUSE * (a.human ? 1 : 1.35) * (S.blown ? 1.7 : 1)); if (f.k < 1) return;
    S.fuse = null; S.blown = true; S.at.out(D.hatch[0], D.hatch[1] + .4, D.hatch[2], B); const x = B.x, y = B.y, z = B.z; this.s.ev.push({ t: 'ship', k: 'powder', a, S, x, y, z }); this.harm(S, HULL * .46, a, 'powder'); for (const v of this.s.actors.values()) { if (!v.alive || !this.s.foes(a, v) || v.shield > 0) continue; const X = v.x - x, Z = v.z - z, d = Math.hypot(X, v.y - y, Z); if (d < 7) this.s.hurt(v, 260 * (1 - d / 9), a, { w: 'cannon', head: false, crit: false, blast: true, x: v.x, y: v.y + 1, z: v.z, kx: X / (d + 1) * 9, ky: 6, kz: Z / (d + 1) * 9 }); }
  }

  // ------------------------------------------------------------------------------------------------------ the player
  /** What the USE key would do right now. */
  _can(a) {
    if (!a.alive || a.climb || a.swing) return null; if (a.st) return { k: 'leave' }; if (a.ship < 0) return null; const S = this.ships[a.ship]; if (S.state !== 1) return null; const q = S.at.in(a.x, a.y, a.z, A), x = q.x, y = q.y, z = q.z; if (Math.hypot(x - D.helm[0], z - D.helm[2]) < 1.7 && y > 3.8) { const o = this.s.actors.get(S.helm); if (!(o && o.human)) return { k: 'helm', S }; }
    if (Math.abs(x) > 2.15) { const r = this.reach(a, true); if (r) return { k: 'swing', S: r.S, r }; } // at the rail with a deck in reach: go. One step back: the gun
    if (y < 3.2) { let b = null, d = 1.5; for (const g of S.guns) { const e = Math.hypot(x - g.side * D.crewX, z - g.z); if (e < d) { d = e; b = g; } } if (this._hatch(a) && (S.team !== a.team || S.hp < S.max && S.wood > 0) && (!b || (-Math.sin(a.yaw - S.at.yaw)) * b.side < .4)) return { k: S.team === a.team ? 'mend' : 'fuse', S }; if (b) return { k: 'gun', S, g: b }; } const r = this.reach(a, true); return r ? { k: 'swing', S: r.S, r } : null;
  }
  prompt(a) {
    const c = this._can(a); this.can = c; if (!c) return null; const S = c.S || this.ships[a.st.s]; switch (c.k) { case 'leave': { const O = this.ships[a.st.s]; if (a.st.k === 'helm') return { v: 'Leave the helm', t: `Sails ${Math.round(O.sail * 100)}%. Left and right turn, forward and back trim`, k: 'lh' + Math.round(O.sail * 20) }; const t = O.guns[a.st.i].t; return { v: 'Leave the cannon', t: t > 0 ? `Loading ${t.toFixed(1)}` : 'Loaded. Fire when it bears', k: 'lg' + Math.ceil(t * 5) }; } case 'helm': return { v: 'Take the helm', t: S.team === a.team ? 'Steer the ' + S.name : 'Steal the ' + S.name, k: 'h' }; case 'gun': return { v: 'Man the cannon', t: c.g.t > 0 ? `Loading ${Math.ceil(c.g.t)}` : 'Loaded', k: 'g' + c.g.i }; case 'mend': return { v: 'Hold to patch the hull', t: `Hull ${Math.round(S.hp / S.max * 100)}%, planks for ${Math.ceil(S.wood / S.max * 100)}% more`, k: 'm' }; case 'fuse': return { v: 'Hold to light the powder', t: `Blow a hole in the ${S.name}`, k: 'f' }; default: return { v: 'Swing across', t: 'To the ' + S.name, k: 's' + S.i }; }
  }
  use(a, i) { const c = this._can(a); if (!c) return false; if (c.k === 'mend' || c.k === 'fuse') { if (i.useH) this.tend(a, c.S, 1 / 60); return true; } if (!i.useP) return false; if (c.k === 'leave') this.quit(a); else if (c.k === 'helm') this.take(a, c.S, 'helm'); else if (c.k === 'gun') { this.take(a, c.S, 'gun', c.g.i); a.yaw = wrapPi(c.S.at.yaw + (c.g.side > 0 ? -Math.PI / 2 : Math.PI / 2) + c.g.yaw); a.pitch = c.g.pitch - .035; } else this.cross(a, c.r); return true; }

  // ------------------------------------------------------------------------------------------------------ captains
  /** Pick somebody to fight and lay a course that keeps the guns on them, clear of rocks and other hulls. */
  _captain(S, dt, manned) {
    const p = S.at, s = this.s, r = s.rng; S.moodT -= dt; if (S.moodT <= 0) { const go = S.mood === 'broad' && S.hp > S.max * .3 && r() < .5; S.mood = go ? 'board' : 'broad'; S.moodT = go ? r.range(28, 42) : r.range(26, 48); if (r() < .5) S.side = -S.side; }
    S.think -= dt; if (S.think > 0) return; S.think = .35 + r() * .15; let T = null, bs = 1e9; for (const o of this.ships) { if (o === S || o.state !== 1) continue; let v = D2(p, o.at) + (S.tg === o.i ? -24 : 0) - (1 - o.hp / o.max) * 24; for (const q of this.ships) if (q !== S && q.state === 1 && q.tg === o.i) v += 34; if (v < bs) { bs = v; T = o; } } S.tg = T ? T.i : null;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let dx = fx, dz = fz, sail = .9; if (T) { const rx = T.at.x - p.x, rz = T.at.z - p.z, d = Math.hypot(rx, rz) || 1, ux = rx / d, uz = rz / d; if (S.mood === 'board') { const tx = Math.cos(T.at.yaw), tz = -Math.sin(T.at.yaw), k = -(rx * tx + rz * tz) > 0 ? 1 : -1, gx = T.at.x + tx * k * 9.6 + T.vx * d * .08 - p.x, gz = T.at.z + tz * k * 9.6 + T.vz * d * .08 - p.z, g = Math.hypot(gx, gz) || 1, w = clamp((g - 7) / 16, 0, 1), sg = fx * -Math.sin(T.at.yaw) + fz * -Math.cos(T.at.yaw) > 0 ? 1 : -1; dx = gx / g * w - Math.sin(T.at.yaw) * sg * (1 - w); dz = gz / g * w - Math.cos(T.at.yaw) * sg * (1 - w); sail = g > 24 ? 1 : clamp((T.v * sg + g * .16) / VMAX, .15, 1); }
      else { let k = S.side; const c = ux * fz - uz * fx; if (Math.abs(c) > .45) k = S.side = c > 0 ? 1 : -1; const e = clamp((d - 34) / 20, -1.1, 1.6); dx = uz * k + ux * e; dz = -ux * k + uz * e; sail = d > 60 ? 1 : .78; } }
    { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } for (const [x, z, R] of ROCKS) { const ax = x - p.x, az = z - p.z, f = ax * fx + az * fz, n = ax * fz - az * fx, w = R * .92 + 10; if (f < -6 || f > 46 || Math.abs(n) > w) continue; const k = (1 - f / 52) * 2.6 * (1.25 - Math.abs(n) / w), q = n >= 0 ? -1 : 1; dx += fz * q * k; dz -= fx * q * k; if (f < 22) sail = Math.min(sail, .6); }
    for (const o of this.ships) { if (o === S || o.state < 0 || o === T && S.mood === 'board') continue; const ax = o.at.x + o.vx * 2 - p.x, az = o.at.z + o.vz * 2 - p.z, f = ax * fx + az * fz, n = ax * fz - az * fx; if (f < -4 || f > 34 || Math.abs(n) > 14) continue; const k = (1 - f / 40) * 1.7, q = n >= 0 ? -1 : 1; dx += fz * q * k; dz -= fx * q * k; }
    const R = Math.hypot(p.x, p.z); if (R > SEA_R - 42) { const k = (R - SEA_R + 42) / 26; dx -= p.x / R * k * 1.8; dz -= p.z / R * k * 1.8; } const off = wrapPi(Math.atan2(-dx, -dz) - p.yaw); if (!manned) { S.rud = damp(S.rud, 0, 1, .4); S.sail = Math.max(.35, S.sail - .02); return; } S.rud = clamp(off * 1.9, -1, 1); S.sail = Math.abs(off) > 1.3 ? Math.max(.7, sail * .9) : sail;
  }
  /** Hand out the jobs on one ship: helm, guns that have somebody in front of them, and the rest to the rails or over the side. */
  _muster(S) {
    const s = this.s, C = [], foes = []; for (const a of s.actors.values()) if (a.alive && a.ship === S.i) { if (a.team !== S.team) foes.push(a); else if (a.kind === 'bot' && !a.climb && !a.swing) C.push(a); } S.foes = foes; const L = p => S.at.in(p.x, p.y, p.z, { x: 0, y: 0, z: 0 });
    const h = s.actors.get(S.helm); if (S.helm != null && (!h || !h.alive)) S.helm = null; for (const g of S.guns) if (g.by != null) { const o = s.actors.get(g.by); if (!o || !o.alive || !o.st) g.by = null; }
    const drop = a => { this.quit(a); a.job = null; }; for (const a of C) if (a.job && a.job.s !== S.i) drop(a);
    if (S.helm == null) { let b = C.find(a => a.job && a.job.k === 'helm'); if (!b) { let d = 1e9; for (const a of C) if (!a.st) { const q = L(a), e = Math.hypot(q.x - D.helm[0], (q.y - 4.5) * 2, q.z - D.helm[2]); if (e < d) { d = e; b = a; } } if (b) b.job = { k: 'helm', s: S.i }; } } else for (const a of C) if (a.job && a.job.k === 'helm' && S.helm !== a.id) a.job = null;
    // whom each gun could reach
    for (const g of S.guns) { g.tg = null; let bd = 96; const b = S.at.yaw + (g.side > 0 ? -Math.PI / 2 : Math.PI / 2); for (const T of this.ships) { if (T === S || T.state !== 1) continue; const dx = T.at.x - S.at.x, dz = T.at.z - S.at.z, d = Math.hypot(dx, dz), y = Math.abs(wrapPi(Math.atan2(-dx, -dz) - b)); if (y > ARC + .28 || d > bd) continue; bd = d; g.tg = T.i; } g.idle = g.tg == null ? g.idle + 1 : 0; }
    const few = foes.length > 2, most = Math.min(few ? 1 : 4, Math.floor((C.length - 1) * .55)); let n = 0; for (const a of C) if (a.job && a.job.k === 'gun') { const g = S.guns[a.job.i]; if (g.idle > 4 || g.by != null && g.by !== a.id || n >= most) drop(a); else n++; }
    if (n < most) for (const g of S.guns.slice().sort((p, q) => Math.abs(p.z) - Math.abs(q.z))) { if (n >= most) break; if (g.tg == null || g.by != null || C.some(a => a.job && a.job.k === 'gun' && a.job.i === g.i)) continue; let b = null, d = 1e9; for (const a of C) if (!a.st && !(a.job && (a.job.k === 'helm' || a.job.k === 'gun'))) { const q = L(a), e = Math.hypot(q.x - g.side * D.crewX, (q.y - 2.2) * 2, q.z - g.z); if (e < d) { d = e; b = a; } } if (!b) break; b.job = { k: 'gun', i: g.i, s: S.i }; n++; }
    const T = S.tg != null ? this.ships[S.tg] : null, near = T && T.state === 1 && D2(S.at, T.at) < 19, go = S.mood === 'board' && near && foes.length < 2 ? 4 : near && s.rng() < .12 ? 1 : 0; let over = 0, k = 0; const sd = T ? (S.at.in(T.at.x, 0, T.at.z, B).x > 0 ? 1 : -1) : S.side;
    for (const a of C) { if (a.job && (a.job.k === 'helm' || a.job.k === 'gun')) continue; if (foes.length) { a.job = { k: 'fight', s: S.i, t: foes[k++ % foes.length].id }; continue; } if (over < go) { over++; a.job = { k: 'over', s: S.i, side: sd }; continue; } if (S.hp < S.max * .55 && S.wood > 0 && k === 0 && !near) { k++; a.job = { k: 'mend', s: S.i }; continue; } let P = RAILS[k++ % RAILS.length]; if (S.guns.some(g => g.side === sd && g.by && P[1] < 3 && Math.abs(g.z - P[2]) < 2.4 && (this.s.actors.get(g.by) || {}).human)) P = RAILS[k++ % RAILS.length]; a.job = { k: 'rail', s: S.i, x: P[0] * sd, y: P[1], z: P[2] }; }
  }

  // ------------------------------------------------------------------------------------------------------------ bots
  goal() { return null; }
  hold() { return 1; }
  /** Walk to a place on the deck, in the ship's own frame. Returns a direction in the world. */
  _go(a, b, S, x, y, z, inp) {
    const q = S.at.in(a.x, a.y, a.z, A), px = q.x, py = q.y, pz = q.z, t = this.s.time; if (!b.sp || b.sk !== S.i || Math.hypot(b.gx - x, b.gz - z) > .9 || t > b.spT) { if (this.budget <= 0 && b.sp && b.sk === S.i) { /* keep the old way for now */ } else { this.budget--; b.sp = this.nav.path({ x: px, y: py, z: pz }, { x, y, z }, .3, b.seed) || []; b.sk = S.i; b.spi = 1; b.gx = x; b.gz = z; b.spT = t + 3.5 + this.s.rng() * 2; b.stk = 0; } }
    const P = b.sp; let n = null; while (b.spi < P.length) { n = P[b.spi]; if (Math.hypot(n.x - px, n.z - pz) < .5 && Math.abs(n.y - py) < 1.1) { b.spi++; n = null; } else break; } const gx = n ? n.x : x, gz = n ? n.z : z, dx = gx - px, dz = gz - pz, d = Math.hypot(dx, dz); if (d < .12) return [0, 0]; if (n && n.kind === 1 && a.ground && n.y > py + .3 && d < 1.7) inp.jump = true; // JUMP
    if (n && Math.hypot(px - (b.lx || 0), pz - (b.lz || 0)) < .02) { b.stk = (b.stk || 0) + 1; if (b.stk % 40 === 30) inp.jump = true; if (b.stk > 130) { b.stk = 0; b.sp = null; } } else b.stk = 0; b.lx = px; b.lz = pz; const c = Math.cos(S.at.yaw), s = Math.sin(S.at.yaw), k = Math.min(1, d * 1.6) / d; return [(c * dx + s * dz) * k, (-s * dx + c * dz) * k];
  }
  drive(a, b, inp, see, dist) {
    if (this.budT !== this.s.time) { this.budT = this.s.time; this.budget = 3; } b.stuck = 0; b.stT = 0; inp.slide = inp.slideP = false; b.slide = 0; if (a.climb || a.swing) return [0, 0]; const s = this.s; if (a.st) return this._work(a, b, inp); if (a.ship === undefined) return [0, 0];
    if (a.ship < 0) { // in the water: home if there still is one, else the closest deck
      let T = this.ships[a.team]; if (T.state !== 1) { T = null; let d = 1e9; for (const S of this.ships) if (S.state === 1 && D2(a, S.at) < d) { d = D2(a, S.at); T = S; } } inp.sprint = true; inp.jump = false; if (!T) return [0, 0]; const q = T.at.in(a.x, a.y, a.z, A), sd = q.x > 0 ? 1 : -1, off = Math.abs(q.z) > 12 && Math.abs(q.x) < 7; T.at.out(sd * (off ? 9 : 3.6), 0, clamp(q.z, -6, 6), B); const lead = Math.min(6, D2(a, T.at) / 5), x = B.x + T.vx * lead - a.x, z = B.z + T.vz * lead - a.z, l = Math.hypot(x, z) || 1; if (!see) a.yaw += clamp(wrapPi(Math.atan2(-x, -z) - a.yaw), -.08, .08); return [x / l, z / l]; }
    const S = this.ships[a.ship]; if (S.state === 0) { const o = S.at.in(a.x, a.y, a.z, A).x > 0 ? 1 : -1, w = this._out(S, o); if (a.y < this.height(a.x, a.z) + .6 || S.sunk > 7) { inp.jump = S.sunk > 7 && a.ground; return w; } return see ? [0, 0] : w; }
    if (S.team !== a.team) { // on somebody else's deck
      let v = null, d = 1e9; for (const o of s.actors.values()) if (o.alive && o.ship === S.i && s.foes(a, o)) { const e = D2(a, o); if (e < d) { d = e; v = o; } } const H = this._hatch(a), first = S.fuse ? S.fuse.by === a.id : b.role < 3; if (H && first && (!v || d > 5 || !see)) { this.tend(a, S, 1 / 60); return [0, 0]; } if (v && (!first || d < 5)) { const q = S.at.in(v.x, v.y, v.z, A); if (see && dist < 7) return this._dodge(a, b); return this._go(a, b, S, q.x, q.y, q.z, inp); } return this._go(a, b, S, D.hatch[0] + (b.role & 1 ? 1.4 : -1.4), 2.2, D.hatch[2], inp); }
    const J = a.job; if (!J) return see ? this._dodge(a, b) : [0, 0]; switch (J.k) {
      case 'helm': { const q = S.at.in(a.x, a.y, a.z, A); if (S.helm == null && Math.hypot(q.x - D.helm[0], q.z - D.helm[2]) < .8 && q.y > 3.8) { this.take(a, S, 'helm'); return [0, 0]; } return this._go(a, b, S, ...D.helm, inp); }
      case 'gun': { const g = S.guns[J.i], q = S.at.in(a.x, a.y, a.z, A); if (g.by == null && Math.hypot(q.x - g.side * D.crewX, q.z - g.z) < .8 && q.y < 3.2) { this.take(a, S, 'gun', g.i); return [0, 0]; } return this._go(a, b, S, g.side * D.crewX, D.DECK, g.z, inp); }
      case 'fight': { const v = s.actors.get(J.t); if (!v || !v.alive || v.ship !== S.i) { a.job = null; return [0, 0]; } if (see && dist < 8) return this._dodge(a, b); const q = S.at.in(v.x, v.y, v.z, A); return this._go(a, b, S, q.x, q.y, q.z, inp); }
      case 'over': { const q = S.at.in(a.x, a.y, a.z, A); if (Math.abs(q.x) > 1.5 && q.x * J.side > 0 && s.rng() < .06) { const r = this.reach(a); if (r && r.S.team !== a.team) { this.cross(a, r); return [0, 0]; } } return this._go(a, b, S, J.side * 2.0, D.DECK, clamp(q.z, -5, 1), inp); }
      case 'mend': { if (this._hatch(a) === S) { this.tend(a, S, 1 / 60 * .55); return see ? this._dodge(a, b, .4) : [0, 0]; } return this._go(a, b, S, 1.4, D.DECK, D.hatch[2], inp); }
      default: { const q = S.at.in(a.x, a.y, a.z, A); if (Math.hypot(q.x - J.x, q.z - J.z) < .7 && Math.abs(q.y - J.y) < 1) { if (!see && S.tg != null) { const T = this.ships[S.tg], e = wrapPi(Math.atan2(-(T.at.x - a.x), -(T.at.z - a.z)) - a.yaw); a.yaw += clamp(e, -.05, .05); } return see ? this._dodge(a, b, .3) : [0, 0]; } return this._go(a, b, S, J.x, J.y, J.z, inp); }
    }
  }
  _dodge(a, b, k = .8) { return [Math.cos(a.yaw) * b.strafe * k, -Math.sin(a.yaw) * b.strafe * k]; }
  _out(S, o) { return [Math.cos(S.at.yaw) * o, -Math.sin(S.at.yaw) * o]; }
  /** Bots at a station: keep the wheel over, or lay the gun ahead of a moving hull and fire when it bears. */
  _work(a, b, inp) {
    const q = a.st, S = this.ships[q.s], s = this.s, r = s.rng; inp.fire = inp.fireP = inp.ads = inp.reload = inp.melee = inp.leth = false; inp.abil = -1; if (q.k === 'helm') { a.yaw = wrapPi(a.yaw + clamp(wrapPi(S.at.yaw - a.yaw), -.1, .1)); a.pitch = 0; if (S.foes && S.foes.some(v => D2(v, a) < 6)) { this.quit(a); a.job = { k: 'fight', s: S.i, t: S.foes[0].id }; } return [0, 0]; }
    const g = S.guns[q.i], base = g.side > 0 ? -Math.PI / 2 : Math.PI / 2; a.yaw = wrapPi(S.at.yaw + base + g.yaw); a.pitch = g.pitch; if (S.foes && S.foes.some(v => D2(v, a) < 4)) { this.quit(a); a.job = { k: 'fight', s: S.i, t: S.foes[0].id }; return [0, 0]; } if (g.tg == null) return [0, 0]; const T = this.ships[g.tg]; if (T.state !== 1) return [0, 0];
    const d0 = D2(S.at, T.at), tf = d0 / BALL.v, lx = T.at.x + (T.vx - S.vx) * tf, lz = T.at.z + (T.vz - S.vz) * tf, m = S.at.in(lx, T.at.y + 1.3, lz, A), dx = m.x - g.side * D.gunX, dz = m.z - g.z, dy = m.y - D.gunY, d = Math.hypot(dx, dz), y = wrapPi(Math.atan2(-dx, -dz) - base) + g.err, p = Math.atan2(dy, d) + Math.asin(clamp(BALL.g * d / (BALL.v * BALL.v), 0, .9)) * .5 + g.erp, k = .9 / 60; g.yaw += clamp(clamp(y, -ARC, ARC) - g.yaw, -k, k); g.pitch += clamp(clamp(p, DOWN, UP) - g.pitch, -k, k);
    if (g.t <= 0 && Math.abs(y - g.yaw) < .03 && Math.abs(p - g.pitch) < .02 && d < 95 && r() < .08) { this.fire(S, g, a); const e = { easy: .052, normal: .038, hard: .026, insane: .017 }[s.level] || .038; g.err = r.gauss() * e; g.erp = r.gauss() * e * .55; } return [0, 0];
  }

  // -------------------------------------------------------------------------------------------------- what the player is shown
  get intro() { return 'Sink them all. When your ship goes down you do not come back'; }
  hud(me) {
    const t = me.team, S = this.ships[t], on = me.ship >= 0 ? this.ships[me.ship] : null, row = this.ships.map(q => ({ l: q.l, c: q.i === t ? 'us' : 'them', g: q.i === t ? 'us' : 'them', k: q.state > 0 ? q.hp / q.max : 0, hot: q.hurt > 0 && q.state > 0, x: q.state <= 0, me: q.i === t })); let bar = null;
    if (me.alive && on && on.fuse && on.team !== t) bar = { t: 'Lighting the powder', k: on.fuse.k, c: 'us' }; else if (me.st && me.st.k === 'gun' && this.ships[me.st.s].guns[me.st.i].t > 0) bar = { t: 'Loading', k: 1 - this.ships[me.st.s].guns[me.st.i].t / LOAD, c: 'n' }; else if (S.fuse && S.state > 0) bar = { t: 'They are at our powder store', k: S.fuse.k, c: 'them' }; else if (me.climb) bar = { t: 'Climbing aboard', k: me.climb.t, c: 'us' }; else if (me.alive && me.swim) bar = me.cold > COLD ? { t: 'Freezing. Get out of the water', k: 1, c: 'them' } : { t: S.state > 0 ? 'Swim to a ship and climb its side' : 'Your ship is gone. Climb aboard another', k: 1 - me.cold / COLD, c: 'n' }; else if (this.time > STORM && S.state > 0) bar = { t: 'The storm is breaking up every ship', k: S.hp / S.max, c: 'them' };
    return { a: this.crew(t), b: this.ships.filter(q => q.state > 0).length, an: 'CREW', bn: 'SHIPS', mode: S.state > 0 ? 'LAST CREW AFLOAT' : 'ONE LIFE LEFT', row, rowT: 'HULLS', bar, dead: S.state > 0 ? '' : 'Your ship is gone', wait: S.state <= 0, back: BACK };
  }
  marks(me) { const L = []; for (const S of this.ships) { if (S.state <= 0 || me.ship === S.i && me.alive) continue; const own = S.i === me.team, y = 21, g = S.hp / S.max; L.push({ x: S.at.x, y: S.at.y + y, z: S.at.z, l: S.l, c: own ? 'us' : 'them', g: own ? 'us' : 'them', k: g, hot: S.hurt > 0, t: own ? 'HOME' : '', near: 12, ship: S }); } return L; }
  /** The six hulls for the pages after a match. */
  fleet(me) { return this.ships.map(S => ({ name: S.name, l: S.l, tint: S.tint, me: S.i === me.team, k: S.state > 0 ? S.hp / S.max : 0, on: S.state > 0, crew: this.crew(S.i) })); }
  /** The line on top of the scoreboard. */
  tally() { const n = this.ships.filter(q => q.state > 0).length; return `${n} ship${n === 1 ? '' : 's'} afloat`; }
  result(me, won) {
    const t = me.team, S = this.ships[t], L = this.ships.slice().sort((a, b) => (b.i === this.s.winner.team) - (a.i === this.s.winner.team) || b.state - a.state || b.hp - a.hp), w = this.ships[this.s.winner.team]; return { names: ['Your crew', 'Best enemy crew'], score: [this.s.score[t], Math.max(...this.s.score.filter((_, i) => i !== t))], why: this.how === 'time' ? (won ? 'The storm blew out with your hull in the best shape.' : `The storm blew out with the ${w ? w.name : 'enemy'} in the best shape.`) : won ? (S.state > 0 ? `The ${S.name} is the last ship afloat.` : 'Your ship is gone, but your crew outlived them all.') : w ? `The crew of the ${w.name} outlived everybody.` : 'Nobody was left.', extra: ['ship', 'Cannon hits', me.balls || 0], order: L };
  }
}
/** Where riflemen stand along the side that faces the enemy: x, floor, z. */
const RAILS = [[3.25, 2.2, -4.8], [3.25, 2.2, -1.8], [3.2, 2.2, 1.05], [3.0, 4.5, 8.6], [2.5, 3.5, -10.2], [3.25, 2.2, -7.75], [2.9, 4.5, 10.8], [2.0, 3.5, -11.6]];
