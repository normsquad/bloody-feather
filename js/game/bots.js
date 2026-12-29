// Bot players. They press the same buttons a person would: this file only fills in actor.in, yaw and pitch.
import { benches, randomMods } from '../data/mods.js';
import { WEAPONS, GUN_IDS, LADDER } from '../data/weapons.js';
import { BOT_LEVELS, botLevel, BOT_NAMES } from '../data/modes.js';
import { ABILITY_IDS, PASSIVE_IDS } from '../data/abilities.js';
import { SKIN_IDS } from '../data/skins.js';
import { randomLook } from '../data/chickens.js';
import { LETHAL_IDS, LETHALS } from '../data/lethals.js';
import { clamp, wrapPi, dirFrom, DEG, TAU } from '../util.js';
import { WALK, JUMP, PAD } from '../world/nav.js';
import { bushOf, veiled } from '../world/spots.js';

const RANGE = { 'Marksman Rifle': 24, Crossbow: 17, Launcher: 15, Shotgun: 5, SMG: 9, 'Machine Pistol': 7, 'Assault Rifle': 16, 'Machine Gun': 17, 'Sniper Rifle': 28, Pistol: 12, Revolver: 14, Melee: 1.4 };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const BY = [0, 1, 2].map(k => GUN_IDS.filter(g => WEAPONS[g].slot === k)), COMMON = GUN_IDS.filter(g => ['Assault Rifle', 'SMG'].includes(WEAPONS[g].cls)), LOUD = SKIN_IDS.filter(k => k !== 'stock');
/** What the bots of one match may wear: a fresh mix every match, small enough that nobody waits for it. */
export function wardrobe(r, looks = 26, skins = 14) { const L = new Map(); for (let i = 0; i < 400 && L.size < looks; i++) { const l = randomLook(r); L.set(l.join(), l); } return { looks: [...L.values()], skins: r.shuffle(LOUD.slice()).slice(0, skins), bench: benches(r) }; }
/** A random but sensible set of gear for a bot. Every gun a bot can end up holding gets its own random skin. */
export function botLoadout(r, W = null) {
  const prim = r() < .5 ? r.pick(COMMON) : r.pick(BY[0]), sec = r.pick(BY[1]), mel = r() < .4 ? 'knife' : r.pick(BY[2]), skins = {}, ab = r.shuffle(ABILITY_IDS.slice()), pa = r.shuffle(PASSIVE_IDS.slice());
  for (const g of new Set([prim, sec, mel, 'longbow', 'striker', 'knife', ...LADDER])) skins[g] = r.pick(W ? W.skins : LOUD); const mods = {}; for (const g of new Set([prim, sec, 'longbow', 'striker'])) { const k = W && W.bench ? W.bench[g] && r.pick(W.bench[g]) : randomMods(r, g); if (k) mods[g] = k; } return { guns: [prim, sec, mel], skins, mods, abil: ab.slice(0, 3), pass: pa.slice(0, 2), leth: r.pick(LETHAL_IDS) };
}
export function botName(r, used) { const f = BOT_NAMES.filter(n => !used.has(n)); return f.length ? r.pick(f) : 'Bot' + r.int(100, 999); }

export class Brains {
  constructor(sim, nav) { this.s = sim; this.nav = nav; this.m = new Map(); this.budget = 0; sim.brains = this; }
  get lv() { return this.s.skill >= 0 ? botLevel(this.s.skill) : BOT_LEVELS[this.s.level] || BOT_LEVELS.normal; }
  /** Routes are costly, so only a few are worked out per step. Starting the round somewhere else each time keeps it fair. */
  step(dt) { const L = this.s.list, n = L.length, o = this.rr = ((this.rr || 0) + 7) % (n || 1); this.budget = n > 40 ? 3 : 2; for (let i = 0; i < n; i++) { const a = L[(i + o) % n]; if (a.kind !== 'bot' || !a.mine) continue; { let b = this.m.get(a.id); if (!b) this.m.set(a.id, b = this._new(a)); if (a.alive) this._think(a, b, dt); else { b.target = null; b.path = null; b.seen = -9; b.lost = null; } } } }
  _new(a) { const r = this.s.rng; return { path: null, pi: 0, goalT: 0, target: null, seen: -9, first: 0, lost: null, see: false, per: r() * 0.2, ex: 0, ey: 0, et: 0, tx: 0, ty: 0, strafe: r() < 0.5 ? 1 : -1, st: 0, burst: 0, pause: 0, jt: 1, slT: r() * 3, slide: 0, px: 0, pz: 0, stT: 0, stuck: 0, abT: r() * 4, role: (parseInt(String(a.id).replace(/\D/g, '')) || 0) % 5, look: 0, tap: 0, lethT: 8 + r() * 45, flee: null, seed: (r() * 1e6) | 0, fwd: 1, headshot: false }; }
  /** Sounds let bots notice people behind them. */
  hear(x, z, by, loud) { const L = this.lv; for (const a of this.s.actors.values()) { if (a.kind !== 'bot' || !a.mine || !a.alive || !this.s.foes(a, by)) continue; const b = this.m.get(a.id); if (b && !b.target && Math.hypot(a.x - x, a.z - z) < L.hear * loud) { b.lost = { x, y: by.y, z, t: this.s.time }; b.goalT = Math.min(b.goalT, 0.2); } } }

  _perceive(a, b) {
    const s = this.s, W = s.W, L = this.lv; b.flee = s.rng() < .35 + L.ability * .6 ? s.danger(a) : null; if (a.blind > .3) { b.see = false; b.target = null; return; } let best = null, bs = -1e9; const ey = a.y + a.eye, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    for (const v of s.actors.values()) {
      if (!v.alive || !s.foes(a, v) || v.shield > 0.2) continue; const dx = v.x - a.x, dz = v.z - a.z, d = Math.hypot(dx, dz); if (d > 75 || v.ghost > 0 && d > 5) continue; const known = b.target === v || a.hurtBy === v.id && s.time - a.hurtT < 1.5; if (!known && d > 5 && (dx * fx + dz * fz) / d < 0.30) continue;
      const top = v.y + v.h; if (!W.bvh.clear(a.x, ey, a.z, v.x, top - 0.25, v.z) && !W.bvh.clear(a.x, ey, a.z, v.x, v.y + v.h * 0.5, v.z)) continue; if (d > 14 && !known && W.corn && s.time - v.lastShot > 1.5 && W.corn.some(c => v.x > c[0] && v.x < c[2] && v.z > c[1] && v.z < c[3] && v.y < .6)) continue; if (d > 3 && s.smoky(a.x, ey, a.z, v.x, v.y + 1.2, v.z)) continue; if (W.hide && s.time - v.lastShot > 1.8) { const m = Math.hypot(v.vx, v.vz); if (d > (m > 6 ? 13 : m > 2 ? 8 : 4.5) && bushOf(W, v)) continue; if (d > 5 && veiled(W, a.x, ey, a.z, v.x, v.y + 1.1, v.z)) continue; } /* leaves hide whoever keeps still in them */ const sc = -d + (b.target === v ? 9 : 0) + (known ? 6 : 0) + (v.flag >= 0 ? 14 : 0) + (v.hp < 80 ? 4 : 0); if (sc > bs) { bs = sc; best = v; }
    }
    const t = s.time; if (best) { if (b.target !== best || t - b.seen > 1.2) { b.first = t + s.rng.range(L.react[0], L.react[1]); b.ex = s.rng.gauss() * L.aim * 1.7; b.ey = s.rng.gauss() * L.aim * 0.8; b.headshot = s.rng() < 0.10 + (L.burst - 0.6) * 0.7; } b.target = best; b.seen = t; b.see = true; b.lost = { x: best.x, y: best.y, z: best.z, t }; }
    else { b.see = false; if (b.target && (t - b.seen > 1.6 || !b.target.alive)) b.target = null; }
  }
  /** Is this a good moment for one of the crate abilities? */
  _useNew(a, b, id, see, low, dist, off, near) {
    const r = this.s.rng; switch (id) {
      case 'recon': return !see && r() < .10; case 'smoke': return see && low && dist > 8; case 'plate': case 'thorns': return see && (low || dist < 12); case 'supply': { const g = this.s.gun(a); return !!g && g.res === 0 && !this.s.wpn(a).melee; }
      case 'surge': case 'leech': return see && off < 15 && dist < 26; case 'medic': return a.hp < 120 && dist > 7; case 'dazzle': return see && off < 14 && dist < 16 && r() < .12; case 'stasis': return see && dist > 5 && dist < 18 && off < 10; case 'dive': return see && dist > 4 && dist < 11 && a.ground; case 'yank': return see && off < 3 && dist < 20;
      case 'emp': return see && dist < 14 && r() < .4; case 'fireline': return see && off < 7 && dist < 14; case 'sentry': return see && dist > 7 && dist < 26; case 'mortar': return see && dist > 16 && off < 4 && b.target.ground; case 'stand': return low && see; case 'crows': return see && dist < 32; case 'blink': return see ? low && r() < .5 : near > 2 && r() < .04; case 'glide': return !see && r() < .02 && (a.pitch = .35, true); } return false;
  }
  /** Bots share one clock for lethals, so a fight never turns into a rain of grenades. */
  _threw() { const s = this.s, n = s.actors.size; this.nextThrow = s.time + s.rng.range(5, 12) * (n > 30 ? .45 : 1); }
  /** Throw or plant what is in the lethal slot. */
  _lethal(a, b, inp, see, dist, off) {
    const s = this.s, r = s.rng, L = this.lv, P = LETHALS[a.leth.id]; b.lethT = r.range(1.2, 3); if (a.leth.id === 'c4' && s.gear.some(g => g.k === 'c4' && g.a === a)) { if (s.gear.some(g => g.k === 'c4' && g.a === a && s.list.some(v => v.alive && s.foes(a, v) && Math.hypot(v.x - g.x, v.z - g.z) < 3.6))) inp.leth = true; else b.lethT = .25; return; } if (a.leth.n < 1 || s.time < (this.nextThrow || 0) || r() > (.05 + L.ability * .14) * (P.blind || P.id === 'flash' ? .35 : 1)) return;
    if (P.how === 'plant') { if (P.id === 'seeker' ? see && dist < 24 : !see && a.ground && r() < .12) { inp.leth = true; b.lethT = r.range(25, 60); this._threw(); } return; } if (!see || off > 9 || dist < Math.max(5, (P.r || 0) * .9) || dist > 24) return;
    const v = P.v, dy = b.target.y - a.y, k = P.g * (s.W.grav || 1) * dist / (v * v); a.pitch = clamp(Math.atan2(dy, dist) + (P.how === 'stab' ? k * .5 : k * .5 - .10), -1, .9); inp.leth = true; b.lethT = r.range(22, 60); this._threw();
  }
  _goal(a, b) { // somewhere worth going
    if (this.s.rules && this.s.rules.goal) return this.s.rules.goal(a, b); const s = this.s, r = s.rng, foes = s.list.filter(v => v.alive && s.foes(a, v));
    b.obj = false; if (s.flags.length) { // attackers commit to a flag run, defenders hang around home
      const mine = s.flags.find(f => f.team === a.team), theirs = s.flags.find(f => f.team !== a.team); b.obj = true; if (a.flag >= 0) return mine.home; if (mine.away && mine.by == null && d2(a, mine) < 30) return mine; if (mine.by != null && r() < 0.6) return mine;
      const crew = s.list.filter(v => v.kind === 'bot' && v.team === a.team), guard = crew.indexOf(a) < (crew.length > 4 ? 2 : crew.length > 2 ? 1 : 0); // counted inside the team, so that both sides attack equally
      if (guard) { if (r() < 0.7) { b.obj = false; return { x: mine.home.x * 0.93 + r.range(-7, 9), y: 0, z: mine.home.z + r.range(-10, 10) }; } } else if (theirs.by == null) return theirs; else { const c = s.actors.get(theirs.by); if (c && r() < 0.6) return { x: c.x + r.range(-4, 4), y: c.y, z: c.z + r.range(-4, 4) }; } b.obj = false; }
    if (s.tags.length) { let q = null, bd = 26; for (const k of s.tags) { const d = Math.hypot(k.x - a.x, (k.y - a.y) * 3, k.z - a.z) + (k.by === a.id ? -8 : 0); if (d < bd) { bd = d; q = k; } } if (q && r() < .85) { b.obj = true; return q; } }
    if (b.lost && s.time - b.lost.t < 5) return b.lost;
    if (s.W.perch && s.W.perch.length) { const u = b.up; if (u && s.time < u.t && Math.hypot(a.x - u.p.x, a.z - u.p.z) > 2.6) return u.p; if (r() < 0.24) { b.up = { p: r.pick(s.W.perch), t: s.time + 16 }; return b.up.p; } } // somewhere high up, and they finish the climb
    if (foes.length && r() < 0.8) { foes.sort((p, q) => d2(a, p) - d2(a, q)); const v = foes[Math.floor(r() * r() * foes.length)]; return { x: v.x + r.range(-6, 6), y: v.y, z: v.z + r.range(-6, 6) }; }
    return this.nav.at(Math.floor(r() * this.nav.n));
  }
  _think(a, b, dt) {
    if (this.s.rules && this.s.rules.think) { this.s.rules.think(a, b, dt); return; }
    const s = this.s, r = s.rng, L = this.lv, t = s.time, inp = a.in; Object.assign(inp, { mx: 0, mz: 0, jump: false, slideP: false, sprint: true, fire: false, fireP: false, ads: false, reload: false, slot: -1, melee: false, abil: -1, leth: false });
    b.per -= dt; if (b.per <= 0) { b.per = 0.11 + r() * 0.06; this._perceive(a, b); }
    const g = s.gun(a), w = s.wpn(a), v = b.target, see = b.see && v && v.alive, dist = v ? Math.hypot(v.x - a.x, v.y - a.y, v.z - a.z) : 99, want = RANGE[w.cls] || 12;

    // ---- where to walk
    let mx = 0, mz = 0, face = null, near = 9; b.goalT -= dt; const hold = s.rules && s.rules.hold && s.rules.hold(a), chase = !hold && !see || !hold && (dist > want * 1.5 || w.melee || a.flag >= 0 || b.obj && dist > 5);
    if ((b.goalT <= 0 || !b.path) && this.budget > 0) { this.budget--; const G = see && chase && a.flag < 0 && !b.obj && !(s.rules && s.rules.goal) ? v : this._goal(a, b); b.path = !G ? null : this.nav.path(a, G, 0.55, b.seed + Math.floor(t / 20)); b.pi = 1; b.goalT = see ? 0.9 + r() * 0.5 : r.range(2.5, 5); if (!G) b.goalT = r.range(1, 2); else if (!b.path || b.path.length < 2) { b.path = null; b.goalT = 0.4; } }
    const P = b.path; if (P && (chase || !see)) {
      while (b.pi < P.length) { const n = P[b.pi], d = d2(a, n); if (d < (n.kind === JUMP || n.kind === PAD ? 0.4 : 0.62) && Math.abs(a.y - n.y) < 1.1 || (b.pi + 1 < P.length && P[b.pi + 1].kind === WALK && d2(a, P[b.pi + 1]) < d && Math.abs(P[b.pi + 1].y - a.y) < 0.7)) b.pi++; else break; }
      if (b.pi >= P.length) { b.path = null; b.goalT = Math.min(b.goalT, r() * 0.4); } else {
        let n = P[b.pi]; for (let k = 1; k <= 2 && b.pi + k < P.length; k++) { const q = P[b.pi + k]; if (q.kind !== WALK || P[b.pi].kind !== WALK || Math.abs(q.y - a.y) > 0.5 || !s.W.bvh.clear(a.x, a.y + 0.45, a.z, q.x, q.y + 0.45, q.z)) break; n = q; }
        const dx = n.x - a.x, dz = n.z - a.z, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; near = d; const look = P[Math.min(P.length - 1, b.pi + 5)]; face = Math.atan2(-(look.x - a.x), -(look.z - a.z));
        if (P[b.pi].kind === JUMP && a.ground && d < 1.7 && (P[b.pi].y > a.y + 0.2 || d < 1.4)) inp.jump = true;
        b.slT -= dt; if (b.slT <= 0 && !see && a.ground && P.length - b.pi > 7) { b.slT = r.range(2.2, 6); const q = P[b.pi + 6]; if (Math.abs(q.y - a.y) < 0.5 && s.W.bvh.clear(a.x, a.y + 0.5, a.z, q.x, q.y + 0.5, q.z)) { b.slide = 0.75; inp.slideP = true; if (r() < 0.4) b.hop = 0.35; } }
      }
    }
    if (see) { // dodge from side to side while fighting
      b.st -= dt; if (b.st <= 0) { b.st = r.range(0.35, 1.1); b.strafe = r() < 0.75 ? -b.strafe : b.strafe; b.fwd = dist > want ? 0.7 : dist < want * 0.55 ? -0.7 : r.range(-0.3, 0.3); if (r() < 0.12 + L.ability * 0.08 && a.ground) inp.jump = true; if (r() < 0.10 + L.ability * 0.14 && a.ground) { b.slide = 0.6; inp.slideP = true; } }
      const yv = Math.atan2(-(v.x - a.x), -(v.z - a.z)), sx = Math.cos(yv) * b.strafe, sz = -Math.sin(yv) * b.strafe, fx = -Math.sin(yv), fz = -Math.cos(yv), k = b.obj && chase ? 0.38 : chase ? 0.55 : 1; if (!chase) { mx = 0; mz = 0; } mx = mx * (chase ? 1 : 0) + sx * k + fx * (chase ? 0 : b.fwd); mz = mz * (chase ? 1 : 0) + sz * k + fz * (chase ? 0 : b.fwd); if (w.scope && a.ads > 0.4) { mx *= 0.35; mz *= 0.35; }
    }
    if (b.flee) { const dx = a.x - b.flee.x, dz = a.z - b.flee.z, l = Math.hypot(dx, dz) || 1; mx = mx * .3 + dx / l; mz = mz * .3 + dz / l; if (b.slide <= -.5 && a.ground) { b.slide = .6; inp.slideP = true; } }
    if (s.W.edge && a.ground && (mx || mz)) { // somewhere you can fall to your death: look before you step
      const nx = P && b.pi < P.length ? P[b.pi] : null, leap = nx && nx.kind === JUMP && near < 3.2, ok = (x, z) => { const h = s.W.bvh.ray(a.x + x, a.y + .6, a.z + z, 0, -1, 0, 4.6); return !!h && !(s.W.lava || []).some(q => h.y < q.y + .12 && a.x + x > q.x0 && a.x + x < q.x1 && a.z + z > q.z0 && a.z + z < q.z1); };
      if (!leap) { const l = Math.hypot(mx, mz), ux = mx / l, uz = mz / l; if (!ok(ux * 1.05, uz * 1.05) || !ok(ux * .5, uz * .5)) { let f = 0; for (const q of [.7, -.7, 1.4, -1.4, 2.4, -2.4]) { const c = Math.cos(q), n = Math.sin(q), x = ux * c - uz * n, z = ux * n + uz * c; if (ok(x * 1.05, z * 1.05)) { mx = x * .8; mz = z * .8; f = 1; break; } } if (!f) { mx = mz = 0; } b.strafe = -b.strafe; b.st = .3; b.slide = 0; inp.slideP = false; inp.jump = false; b.hop = 0; inp.sprint = false; } }
    }
    if (b.hop > 0) { b.hop -= dt; if (b.hop <= 0) inp.jump = true; } b.slide -= dt; inp.slide = b.slide > 0;

    // ---- where to aim
    b.et -= dt; if (b.et <= 0) { b.et = r.range(0.12, 0.34); const m = L.aim * (see && Math.hypot(v.vx, v.vz) > 6 ? 1.25 : 0.85) * (a.vy ? 1.2 : 1); b.tx = r.gauss() * m; b.ty = r.gauss() * m * 0.55; } const ke = 1 - Math.exp(-4.5 * dt); b.ex += (b.tx - b.ex) * ke; b.ey += (b.ty - b.ey) * ke;
    let yaw = face ?? a.yaw, pitch = 0, rate = L.turn * 0.75, off = 9;
    if (v && (see || t - b.seen < 0.5)) {
      const ty = v.y + (v.sliding ? 0.65 : b.headshot ? 1.6 : 1.15), dx = v.x - a.x, dy = ty - (a.y + a.eye), dz = v.z - a.z, dh = Math.hypot(dx, dz); const ay = Math.atan2(-dx, -dz), ap = Math.atan2(dy, dh); yaw = ay + b.ex * DEG - a.ry * L.burst; pitch = ap + b.ey * DEG - a.rp * L.burst; rate = L.turn; off = Math.max(Math.abs(wrapPi(ay - a.yaw - a.ry)) * Math.min(1, dh / 6), Math.abs(ap - a.pitch - a.rp)) / DEG;
    } else if (b.lost && t - b.lost.t < 2.5) yaw = Math.atan2(-(b.lost.x - a.x), -(b.lost.z - a.z)); else if (face !== null) { b.look -= dt; if (b.look <= 0) { b.look = r.range(0.8, 2.4); b.lo = r.gauss() * 0.35; } yaw += b.lo || 0; }
    const ky = 1 - Math.exp(-rate * dt), dyaw = wrapPi(yaw - a.yaw), cap = rate * 1.1 * dt; a.yaw = wrapPi(a.yaw + clamp(dyaw * ky * 1.6, -cap, cap)); a.pitch = clamp(a.pitch + clamp((pitch - a.pitch) * ky * 1.6, -cap, cap), -1.45, 1.45);

    // ---- shooting
    if (see && t > b.first && !w.melee && g) {
      const size = 34 / Math.max(3, dist) + (w.pellets ? 3 : 1.4), scoped = w.scope && dist > 9; inp.ads = scoped || !w.pellets && dist > 13; const ok = off < size * (1.5 - L.burst * 0.6) && (!scoped || a.ads > 0.9);
      if (w.launch) { inp.ads = false; b.tap -= dt; if (dist > 5 && dist < 45 && off < 14 && b.tap <= 0) { a.pitch += dist * .0042; inp.fire = inp.fireP = true; b.tap = 1.5; } } else if (w.auto) { if (w.spin && dist < 45) inp.ads = true; if (b.pause > 0) b.pause -= dt; else if (ok || b.burst > 0) { if (b.burst <= 0) b.burst = r.range(0.25, 0.9) * (dist < 10 ? 1.6 : 1); inp.fire = true; b.burst -= dt; if (b.burst <= 0) b.pause = r.range(0.08, 0.42) * (1.4 - L.burst); } }
      else { b.tap -= dt; if (ok && b.tap <= 0) { inp.fire = inp.fireP = true; b.tap = Math.max(60 / w.rpm, 0.13) * r.range(1.02, 1.9 - L.burst * 0.6); } }
      if (g.mag === 0 && a.slot === 0 && dist < 14 && a.guns[1] && a.guns[1].mag > 0) inp.slot = 1; if (dist < 2.1 && r() < 0.04) inp.melee = true;
    }
    if (w.melee && see && dist < w.reach + 0.2 && off < 40) inp.fire = true;
    if (!see && t - b.seen > 1.4 && g) { if (a.slot !== 0 && a.guns[0] && (a.guns[0].mag > 0 || a.guns[0].res > 0)) inp.slot = 0; else if (!w.melee && g.mag < w.mag * 0.6 && g.res > 0) inp.reload = true; } if (g && !w.melee && g.mag === 0 && g.res === 0) inp.slot = a.slot === 0 && a.guns[1] ? 1 : 2;

    // ---- abilities
    b.abT -= dt; if (b.abT <= 0) {
      b.abT = r.range(0.5, 1.4); if (r() < L.ability) for (let k = 0; k < 3; k++) { const id = a.load.abil[k]; if (a.cd[k] > 0) continue; const low = a.hp < 95; let use = false;
        if (id === 'tonic') use = a.hp < 130 || see && r() < 0.2; else if (id === 'gust') use = see ? low || dist > want * 1.6 : near > 1 && r() < 0.12; else if (id === 'uplift') use = see && r() < 0.18; else if (id === 'barrier') use = see && low && dist > 7; else if (id === 'ghost') use = low; else if (id === 'rewind') use = a.hp < 75 && a.hist[0] && a.hist[0][3] > a.hp + 70; else if (id === 'shock') use = see && dist < 5.5; else if (id === 'orb') { use = see && dist > 6 && dist < 21 && off < 12; if (use) a.pitch += dist * 0.0075; } else if (id === 'grapple') use = !see && a.ground && r() < 0.05 && (a.pitch = 0.5, true); else use = this._useNew(a, b, id, see, low, dist, off, near);
        if (use) { inp.abil = k; break; } }
    }

    b.lethT -= dt; if (b.lethT <= 0 && a.leth) this._lethal(a, b, inp, see, dist, off);

    if (s.rules && s.rules.drive) { const q = s.rules.drive(a, b, inp, see, dist); if (q) { mx = q[0]; mz = q[1]; } }

    // ---- turn a world direction into stick movement, and wriggle free when stuck
    const l = Math.hypot(mx, mz); if (l > 0.05) { mx /= Math.max(1, l); mz /= Math.max(1, l); const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw); inp.mx = cs * mx - sn * mz; inp.mz = -sn * mx - cs * mz; }
    b.stT += dt; if (b.stT > 0.55) { const m = Math.hypot(a.x - b.px, a.z - b.pz); if (l > 0.3 && m < 0.4 && !see) { b.stuck++; inp.jump = true; if (b.stuck > 1) { b.path = null; b.goalT = 0; b.lost = null; } if (b.stuck > 5) { b.stuck = 0; const n = this.nav.at(Math.max(0, this.nav.nearest(a))); a.x = n.x; a.y = n.y + 0.02; a.z = n.z; } } else b.stuck = 0; b.px = a.x; b.pz = a.z; b.stT = 0; }
  }
}
