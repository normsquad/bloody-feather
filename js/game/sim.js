// The match itself: shooting, damage, abilities, scoring and rounds. No graphics, sound or DOM in here.
// Every client simulates the actors it owns (its player, plus the bots if it is the host) and hears about the rest
// through js/net/net.js, so offline and online play run the same code.
import { tune, gunStats } from '../data/mods.js';
import { Panes } from './panes.js';
import { step, moveState, MV } from './movement.js';
import { WEAPONS, falloff, LADDER } from '../data/weapons.js';
import { ABILITIES } from '../data/abilities.js';
import { LETHALS } from '../data/lethals.js';
import { MODES } from '../data/modes.js';
import { RULES } from './rules.js';
import { HAZARDS } from './hazard.js';
import { STATUS, tickStatus, toss, launch, cast, stepAll, traceGear, remove, moveFx, smoky, danger } from './gear.js';
import { clamp, dirFrom, hypot3, makeRng, wrapPi, DEG, TAU } from '../util.js';

export const DT = 1 / 60, HP = 200, RESPAWN = 3, SHIELD = 1.6;
export const NO_INPUT = { mx: 0, mz: 0, jump: false, slide: false, slideP: false, sprint: false, fire: false, fireP: false, ads: false, reload: false, slot: -1, melee: false, abil: -1, leth: false, use: false };
const D = { x: 0, y: 0, z: 0 }, HIT = {};

/** Hit boxes in an actor's own frame (forward is -z): [part, cx, cy, cz, hx, hy, hz]. */
const STAND = [['head', 0, 1.58, -0.12, 0.17, 0.24, 0.24], ['body', 0, 1.02, 0.02, 0.36, 0.36, 0.44], ['legs', 0, 0.33, 0, 0.28, 0.33, 0.24]];
const SLIDE = [['head', 0, 1.24, 0.10, 0.18, 0.25, 0.26], ['body', 0, 0.66, 0.12, 0.37, 0.36, 0.46], ['legs', 0, 0.24, -0.40, 0.30, 0.24, 0.42]];

/** On a horse: the bird one saddle higher, and the animal under it. */
const RIDE = [...STAND.slice(0, 2), ['horse', 0, .02, .05, .36, .36, 1.05], ['horse', 0, .55, -1.05, .2, .45, .32], ['legs', 0, -.62, 0, .3, .36, .85]];

export class Sim {
  /** world: { bvh, bounds, spawns, ffa, flags, pads } */
  constructor(world, o = {}) {
    this.W = this.W0 = world; this.rng = makeRng(o.seed || (Math.random() * 1e9) | 0); this.host = o.host !== false; this.level = o.level || 'normal'; this.skill = o.skill ?? -1;
    this.actors = new Map(); this.ev = []; this.net = []; this.time = 0; this.barriers = []; this.orbs = []; this.gear = []; this.zones = []; this.nextId = 1; this.brains = null; this.newRound(o.mode || 'tdm');
  }
  get list() { return [...this.actors.values()]; }

  // ------------------------------------------------------------------ roster
  add(o) {
    const a = { ...moveState(), id: o.id ?? this.nextId++, name: o.name, kind: o.kind, mine: o.kind !== 'net', team: o.team ?? 0, look: o.look || {}, tag: o.tag || null, load: null, hp: HP, max: HP, alive: false, inMenu: !!o.inMenu, deadT: 0, shield: 0, guns: [], slot: 0, cd: [0, 0, 0],
      tonic: 0, ghost: 0, ads: 0, bloom: 0, next: 0, shots: 0, reload: null, swap: 0, melee: null, rp: 0, ry: 0, lastShot: -9, hurtT: -9, hurtBy: null, by: new Map(), hist: [], histT: 0, kills: 0, deaths: 0, assists: 0, dealt: 0, streak: 0, best: 0, coins: 0, step3: 0, rung: 0, flag: -1, caps: 0, ping: 0, emote: null, in: { ...NO_INPUT }, human: o.kind !== 'bot', lastKill: -99, usedAt: [-99, -99, -99], leth: null, ...STATUS };
    this.actors.set(a.id, a); this.equip(a, o.load); return a;
  }
  remove(id) { const a = this.actors.get(id); if (!a) return; if (a.flag >= 0) this._dropFlag(a); this.actors.delete(id); this.ev.push({ t: 'left', a }); }
  /** load: { guns:[primary, secondary, melee], skins:{gun: skin}, mods:{gun: parts}, abil:[3], pass:[2], leth } */
  equip(a, load) {
    if (this.rules && this.rules.equip && this.rules.equip(a)) return; a.load = load; const p = new Set(load.pass || []), only = this.mode.only;
    a.mods = { speed: p.has('runner') ? 1.08 : 1, slide: p.has('greased') ? 1.25 : 1, jumps: p.has('feather') ? 1 : 0, reload: p.has('quick') ? 1 / 1.3 : 1, regen: p.has('regen') ? 2 : 1, cd: p.has('charge') ? 0.75 : 1, crit: p.has('deadeye') ? 0.20 : 0.10, vamp: p.has('vampire') ? 0.15 : 0, scav: p.has('scavenge'), blast: p.has('blast'), magnet: p.has('magnet') ? 3 : 1 };
    a.max = HP + (p.has('tank') ? 40 : 0); let g = load.guns.slice(); if (only) g = g.map((k, i) => only[i] || k); if (this.mode.ladder) g = [LADDER[Math.min(a.rung, LADDER.length - 1)], null, 'knife'];
    a.guns = g.map(id => { if (!id) return id; const mods = this.mode.ladder ? '' : (load.mods || {})[id] || '', w = tune(id, mods); return { id, mag: w.mag || 0, res: w.reserve || 0, skin: (load.skins || {})[id] || 'stock', mods }; }); a.slot = a.guns[0] ? 0 : 2; a.reload = null; a.swap = 0;
    const l = LETHALS[load.leth] || LETHALS.frag; a.leth = this.mode.ladder || only ? null : { id: l.id, n: l.n, max: l.n };
  }
  gun(a) { return a.guns[a.slot]; }
  wpn(a) { return gunStats(a.guns[a.slot]); }
  foes(a, b) { return a !== b && (this.mode.teams ? a.team !== b.team : true); }

  // ------------------------------------------------------------------ rounds
  newRound(mode, o = {}) {
    this.mode = MODES[mode]; this.modeId = mode; this.round = (this.round || 0) + 1; this.left = o.left ?? this.mode.time; this.score = o.score || [0, 0]; this.state = 'live'; this.endT = 0; this.barriers.length = 0; this.orbs.length = 0; this.gear.length = 0; this.zones.length = 0; this.first = false;
    this.W = this.W0; this.panes = new Panes(this.W0.panes); this.rules = null; this.haz = null; const HZ = this.W0.env && HAZARDS[this.W0.env.hazard]; if (HZ && !this.mode.air) this.haz = new HZ(this); if (this.mode.rules) this.rules = new RULES[this.mode.rules](this);
    this.flags = this.mode.flags ? this.W.flags.map(f => ({ team: f.team, home: f, x: f.x, y: f.y, z: f.z, by: null, away: false, t: 0 })) : []; this.tags = [];
    for (const a of this.list) { Object.assign(a, { kills: 0, deaths: 0, assists: 0, dealt: 0, streak: 0, best: 0, rung: 0, caps: 0, flag: -1, coins: 0, alive: false, deadT: RESPAWN }); if (a.mine) this.equip(a, a.load); }
    this.ev.push({ t: 'round', mode });
  }
  /** Give everyone a side: people split evenly first, then bots even out the numbers. */
  balance() { if (this.rules && this.rules.sides) return this.rules.sides(); if (!this.mode.teams) return; const n = [0, 0]; for (const a of this.list.sort((p, q) => (q.human - p.human) || (p.id < q.id ? -1 : 1))) { const t = n[0] <= n[1] ? 0 : 1; if (a.team !== t) { a.team = t; if (a.alive && a.mine) a.alive = false; } n[t]++; } }
  goalOf(a) { return this.mode.ladder ? a.rung : a.kills; }
  ranking() { return this.list.sort((a, b) => this.goalOf(b) - this.goalOf(a) || b.kills - a.kills || a.deaths - b.deaths || b.dealt - a.dealt); }
  /** Best player overall: kills first, with captures worth three. */
  mvp() { const c = this.mode.tags ? 1 : 3; return this.list.sort((a, b) => (b.kills + b.caps * c + b.assists * 0.4 + b.rung) - (a.kills + a.caps * c + a.assists * 0.4 + a.rung) || b.dealt - a.dealt)[0]; }
  end(team, who) { if (this.state !== 'live') return; this.state = 'over'; this.endT = 0; this.winner = { team, who: who ? who.id : null }; this.ev.push({ t: 'over', team, who }); }
  _checkEnd() {
    const g = this.mode.goal; if (!this.host || this.state !== 'live' || this.mode.once) return; if (this.rules) return this.rules.check();
    if (this.mode.teams) { for (const t of [0, 1]) if (this.score[t] >= g) return this.end(t); if (this.left <= 0) this.end(this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1); }
    else { const r = this.ranking()[0]; if (r && this.goalOf(r) >= g) return this.end(-1, r); if (this.left <= 0) this.end(-1, r); }
  }

  // ------------------------------------------------------------------ spawning
  spawnPoint(a) {
    if (this.rules && this.rules.spawnPoint) return this.rules.spawnPoint(a);
    const L = this.mode.teams ? this.W.spawns[a.team] : [...this.W.ffa, ...this.W.spawns[0], ...this.W.spawns[1]], foes = this.list.filter(b => b.alive && this.foes(a, b)), pals = this.list.filter(b => b.alive && b !== a);
    const sc = L.map(s => { let d = 60, seen = 0, crowd = 0; for (const f of foes) { const k = Math.hypot(f.x - s.x, f.z - s.z); d = Math.min(d, k); if (k < 45 && this.W.bvh.clear(f.x, f.y + 1.6, f.z, s.x, s.y + 1.4, s.z)) seen++; } for (const p of pals) if (Math.hypot(p.x - s.x, p.z - s.z) < 1.6) crowd = 1; return { s, v: Math.min(d, 34) - seen * 14 - crowd * 40 + this.rng() * 9 }; });
    return sc.sort((p, q) => q.v - p.v)[0].s;
  }
  spawn(a, at) {
    const s = at || this.spawnPoint(a); Object.assign(a, moveState(), { x: s.x, y: s.y + 0.02, z: s.z, yaw: s.yaw || 0, alive: true, hp: a.max, deadT: 0, shield: SHIELD, tonic: 0, ghost: 0, ads: 0, bloom: 0, shots: 0, reload: null, swap: 0.35, melee: null, rp: 0, ry: 0, hist: [], cd: a.cd, inMenu: false, emote: null, streak: 0, hurtT: -9, doom: 0, hang: null, next: this.time + 0.3, ...STATUS }); a.by.clear(); this.equip(a, a.load); a.hp = a.max;
    this.ev.push({ t: 'spawn', a }); if (a.mine) this.net.push(['w', a.id, r2(a.x), r2(a.y), r2(a.z), r3(a.yaw)]);
  }

  // ------------------------------------------------------------------ one step
  step() {
    const dt = DT; this.time += dt; const live = this.state === 'live'; if (this.rules && this.rules.pre) this.rules.pre(dt); if (live) this.left = Math.max(0, this.left - dt); else this.endT += dt;
    for (const a of this.actors.values()) {
      a.tonic = Math.max(0, a.tonic - dt); a.ghost = Math.max(0, a.ghost - dt); a.shield = Math.max(0, a.shield - dt); tickStatus(a, dt); if (!a.mine) continue;
      if (!a.alive) { a.deadT += dt; const w = this.waitOf(a); if (live && !a.inMenu && !this.mode.once && a.deadT > w && (a.kind === 'bot' || a.deadT > w + 0.2)) this.spawn(a); continue; }
      this._update(a, dt);
    }
    stepAll(this, dt); if (this.haz) this.haz.step(dt); if (this.panes.left.length) for (const a of this.actors.values()) if (a.alive) this.panes.bump(a, dt, this.ev); for (let i = this.barriers.length - 1; i >= 0; i--) { const b = this.barriers[i]; if (this.time > b.until || b.hp <= 0) { this.barriers.splice(i, 1); this.ev.push({ t: 'barrierEnd', b }); } }
    if (this.rules && live) this.rules.step(dt); if (this.flags.length && live) this._flagStep(); if (this.tags.length) this._tagStep(live); if (live) this._checkEnd();
  }
  /** Seconds this bird stays down. */
  waitOf(a) { return this.rules && this.rules.wait ? this.rules.wait(a) : RESPAWN; }
  _update(a, dt) {
    const i = this.state === 'live' ? a.in : { ...NO_INPUT }, w = this.wpn(a), ev = [], spd = (a.tonic > 0 ? 1.25 : 1) * (a.slow > 0 ? .5 : 1); if (a.emote && (Math.abs(i.mx) + Math.abs(i.mz) > 0.1 || i.fire || i.jump || i.slide || this.time > a.emote.t + a.emote.d)) a.emote = null;
    const mod = { speed: a.mods.speed * (w.move || 1) * spd * (a.flag >= 0 ? 0.92 : 1), slide: a.mods.slide, jumps: a.mods.jumps }, ads = i.ads && !w.melee && !a.reload && a.swap <= 0.1 && !a.melee; const wet = a.wet; if (a.dive || a.fly > 0) moveFx(this, a, i, dt);
    const inp = { ...i, ads, sprint: i.sprint && !(i.fire && !w.melee) }, C = this.rules; if (a.hang) this._hang(a, i, dt, ev); else if (C && C.move) { C.move(a, inp, dt, mod, ev); if (!a.alive) return; } else step(a, inp, dt, this.W, mod, ev); const busy = !!(C && C.busy && C.busy(a)); for (const e of ev) this.ev.push({ t: 'move', k: e, a }); if (a.wet !== wet) this.ev.push({ t: 'splash', a });
    for (const p of this.W.pads) if (a.vy < 4 && Math.hypot(a.x - p.x, a.z - p.z) < p.r && Math.abs(a.y - p.y) < 0.35) { a.vy = p.vy; a.vx = p.vx; a.vz = p.vz; a.ground = false; a.coy = 0; a.sliding = false; a.dashT = 0; this.ev.push({ t: 'pad', a, p }); }
    a.ads = clamp(a.ads + (ads && !busy ? 1 : -1) * dt / (w.ads || 0.2), 0, 1);
    // health comes back after a few quiet seconds
    if (a.mods.regen && a.hp < a.max && this.time - a.hurtT > (a.mods.regen > 1 ? 2.6 : 4.2)) a.hp = Math.min(a.max, a.hp + 34 * a.mods.regen * dt);
    a.histT -= dt; if (a.histT <= 0) { a.histT = 0.1; a.hist.push([a.x, a.y, a.z, a.hp]); if (a.hist.length > 40) a.hist.shift(); }
    for (let k = 0; k < 3; k++) a.cd[k] = Math.max(0, a.cd[k] - dt); if (!busy) { if (i.abil >= 0) this.ability(a, i.abil); if (i.leth && a.leth) toss(this, a); }
    if (this.W.deep !== undefined && a.y < this.W.deep && !a.hang) { const k = a.hurtBy != null && this.time - a.hurtT < 6 ? this.actors.get(a.hurtBy) : null, how = this.W.fell || 'sea'; this.net.push(['k', k ? k.id : null, a.id, how, 0, null]); this.die(a, k && k !== a ? k : null, how, 0, null); return; }
    if ((!a.hang || a.hang.open) && !busy) this._gunStep(a, i, w, dt);
  }
  /** Falling out of a jet, then hanging under a parachute. */
  _hang(a, i, dt, ev) {
    const h = a.hang, W = this.W, sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), me = a.kind !== 'bot', mx = me ? i.mx : 0, mz = me ? i.mz : 0, wx = cy * mx - sy * mz, wz = -sy * mx - cy * mz; h.t += dt; a.ground = false; a.sliding = false; a.sprint = false; a.h = MV.H; a.eye = MV.EYE; a.airT += dt; const alt = a.y - h.g;
    if (!h.open) { a.vy = Math.max(-54, a.vy - 27 * dt); const tl = Math.max(.5, (alt - h.at) / 46), k = 1 - Math.exp(-1.5 * dt); a.vx += (clamp((h.tx - a.x) / tl, -170, 170) + wx * 22 - a.vx) * k; a.vz += (clamp((h.tz - a.z) / tl, -170, 170) + wz * 22 - a.vz) * k; if (a.vy < 0 && (alt < h.at || me && i.jump && alt < 230 && h.t > .8)) h.open = 1; }
    else { const k = 1 - Math.exp(-2.6 * dt), f = clamp(Math.hypot(h.tx - a.x, h.tz - a.z) / 40, 0, 1); a.vy += (-9.5 - a.vy) * k; const B = W.bounds, ix = Math.abs(a.x) > B.x - 8 ? -Math.sign(a.x) * 12 : 0, iz = Math.abs(a.z) > B.z - 8 ? -Math.sign(a.z) * 12 : 0, l = Math.hypot(h.tx - a.x, h.tz - a.z) || 1, au = wx || wz ? 0 : f * 9; a.vx += (wx * 11 + ix + (h.tx - a.x) / l * au - a.vx) * k; a.vz += (wz * 11 + iz + (h.tz - a.z) / l * au - a.vz) * k; }
    const dy = a.vy * dt, q = dy < 0 ? W.bvh.ray(a.x, a.y + 1.2, a.z, 0, -1, 0, 1.25 - dy) : null; a.x += a.vx * dt; a.z += a.vz * dt; if (q && q.ny > .3 || a.y + dy < h.g - 14) { a.y = q ? q.y + .03 : h.g + .1; a.hang = null; a.vy = 0; a.vx *= .4; a.vz *= .4; a.ground = !!q; a.mat = q ? q.mat : 0; ev.push('landHard'); } else a.y += dy;
  }

  // ------------------------------------------------------------------ weapons
  _gunStep(a, i, w, dt) {
    const g = this.gun(a), rate = (a.tonic > 0 ? 1.25 : 1) * (a.surge > 0 ? 1.35 : 1); a.swap = Math.max(0, a.swap - dt / a.mods.reload); a.bloom = Math.max(0, a.bloom - dt * 5.5); if (this.time - a.lastShot > 0.16) a.shots = Math.max(0, a.shots - dt * 22);
    { const k = 1 - Math.exp(-(this.time - a.lastShot > 0.09 ? 11 : 2.2) * dt); a.rp -= a.rp * k; a.ry -= a.ry * k; }
    if (i.slot >= 0 && i.slot !== a.slot && a.guns[i.slot]) this.swapTo(a, i.slot);
    if (a.melee) { a.melee.t += dt; if (!a.melee.hit && a.melee.t >= 0.11) { a.melee.hit = true; this._swing(a, WEAPONS[a.melee.id]); } if (!a.alive) return; if (a.melee && a.melee.t > a.melee.d) a.melee = null; }
    else if ((i.melee || w.melee && i.fire) && this.time >= a.next && a.swap <= 0) { const id = a.guns[2] ? a.guns[2].id : 'knife', m = WEAPONS[id]; a.melee = { t: 0, d: 60 / m.rpm * (w.melee ? 1 : 1.12), id, quick: !w.melee, n: (a.swingN = (a.swingN || 0) + 1) }; a.next = this.time + a.melee.d; a.reload = null; if (m.lunge) { dirFrom(a.yaw, 0, D); a.vx += D.x * m.lunge; a.vz += D.z * m.lunge; } if (a.ghost > 0) a.ghost = 0.01; this.ev.push({ t: 'swing', a, id }); this.net.push(['m', a.id, id]); }
    if (w.melee || !g) return;
    if (a.reload) {
      const r = a.reload; r.t += a.surge > 0 ? dt * 2 : dt; if (w.shells) { if (r.t >= r.d) { g.mag++; g.res--; this.ev.push({ t: 'shell', a }); if (g.mag >= w.mag || g.res <= 0) { a.reload = null; this.ev.push({ t: 'reloaded', a }); } else r.t = 0; } if (i.fireP && g.mag > 0) a.reload = null; }
      else { if (!r.done && r.t >= r.d * 0.80) { r.done = true; const n = Math.min(w.mag - g.mag, g.res); g.mag += n; g.res -= n; } if (r.t >= r.d) { a.reload = null; this.ev.push({ t: 'reloaded', a }); } }
    } else if ((i.reload && g.mag < w.mag || g.mag === 0 && this.time - a.lastShot > 0.22) && g.res > 0 && a.swap <= 0 && !a.melee) this.startReload(a);
    if (w.spin) { const on = (i.fire || i.ads) && !a.reload && a.swap <= 0 && !a.melee, was = a.spin; a.spin = clamp((a.spin || 0) + (on ? dt / w.spin : -dt * 1.4), 0, 1); if (on && !was) this.ev.push({ t: 'spin', a }); } else a.spin = 0;
    if (a.swap > 0 || a.melee || a.reload || this.time < a.next) { if (a.swap > 0 || a.melee || a.reload) a.left = 0; return; } if (w.spin && a.spin < 1) return; const pull = w.auto ? i.fire : a.left > 0 && g.mag > 0 || i.fireP || a.fireBuf > this.time; if (i.fireP && !w.auto) a.fireBuf = this.time + 0.16;
    if (pull) { if (g.mag > 0) { a.fireBuf = 0; this.shoot(a, g, w, rate); if (w.burst) { a.left = (a.left > 0 ? a.left : w.burst) - 1; if (a.left <= 0 || g.mag <= 0) { a.left = 0; a.next += w.gap / rate; } } } else if (i.fireP) { a.next = this.time + 0.2; this.ev.push({ t: 'dry', a }); } }
  }
  startReload(a) { const g = this.gun(a), w = gunStats(g), empty = g.mag === 0; a.reload = { t: 0, d: w.reload[empty ? 1 : 0] * a.mods.reload, empty, start: this.time }; this.ev.push({ t: 'reload', a, empty }); this.net.push(['r', a.id, empty ? 1 : 0]); }
  /** Pick up a weapon somebody dropped: it takes the place of the one in the same slot. Returns what was swapped out. */
  pickup(a, id, skin, mods = '') { const w = tune(id, mods), s = w.slot, old = a.guns[s]; if (old && old.id === id && old.skin === skin && (old.mods || '') === mods) { old.res = Math.min(w.reserve, old.res + w.mag * 2); this.ev.push({ t: 'ammo', a }); return null; } a.guns[s] = { id, mag: w.mag || 0, res: Math.round((w.reserve || 0) * .6), skin, mods }; a.slot = s === a.slot ? -1 : a.slot; this.swapTo(a, s); return old; }
  swapTo(a, s) { a.slot = s; a.swap = 0.38; a.reload = null; a.shots = 0; a.next = Math.max(a.next, this.time + 0.1); this.ev.push({ t: 'swap', a }); }
  spreadOf(a, w) { const v = Math.hypot(a.vx, a.vz); let s = w.spread[0] * (1 + Math.min(1, v / 9) * 0.35 + (a.ground ? 0 : 0.5)) + a.bloom * 0.34 * w.spread[0] * 0.4; s += (w.spread[1] * (1 + v / 9 * 0.5) + a.bloom * 0.05 - s) * a.ads ** 1.5; return s; }
  shoot(a, g, w, rate) {
    g.mag--; a.next = this.time + 60 / w.rpm / rate; if (a.ghost > 0) a.ghost = 0.01; a.shield = 0; const seed = (this.rng() * 1e6) | 0; this._rays(a, g, w, a.yaw + a.ry, a.pitch + a.rp, this.spreadOf(a, w), seed, true);
    this.net.push(['s', a.id, a.guns.indexOf(g), r3(a.yaw + a.ry), r3(a.pitch + a.rp), Math.round(this.spreadOf(a, w) * 100), seed]);
    const k = Math.min(1.35, 0.75 + a.shots * 0.07), h = a.ads > 0.6 ? 0.78 : 1, n = Math.sin(a.shots * 0.83 + (a.id === 1 ? 0 : 1)) + (this.rng() - 0.5) * 0.9; a.rp += w.kick[0] * DEG * k * h; a.ry += w.kick[1] * DEG * n * h; a.rp = Math.min(a.rp, 13 * DEG); a.shots++; a.bloom = Math.min(4, a.bloom + (w.auto ? 0.42 : 1.6)); a.lastShot = this.time;
  }
  /** Trace every pellet of one shot. `real` shots hurt people; replays of other players' shots only draw. */
  _rays(a, g, w, yaw, pitch, spread, seed, real) {
    const r = makeRng(seed), n = w.pellets || 1, ey = a.y + a.eye, tr = [], hits = new Map(); a.lastShot = this.time;
    if (w.dart) { if (this.rules && this.rules.fly) this.rules.fly(a, g, w, yaw, pitch, spread, seed, real); return; }
    if (w.launch) { dirFrom(yaw, pitch, D); const o = { a, w: w.id, x: a.x + D.x * .7, y: ey + D.y * .7 - .06, z: a.z + D.z * .7, vx: D.x * 42, vy: D.y * 42 + 1.5, vz: D.z * 42, t: 0, b: 9, real, r: 5.0, dmg: w.dmg }; this.orbs.push(o); this.ev.push({ t: 'shot', a, g, w, tr }); return; }
    for (let p = 0; p < n; p++) {
      const an = r() * TAU, q = (w.pellets ? Math.sqrt((p + r()) / n) : Math.sqrt(r())) * spread * DEG; dirFrom(yaw + Math.cos(an) * q / Math.max(0.3, Math.cos(pitch)), pitch + Math.sin(an) * q, D); const h = this.trace(a.x, ey, a.z, D.x, D.y, D.z, 160, a);
      tr.push({ x: a.x + D.x * h.d, y: ey + D.y * h.d, z: a.z + D.z * h.d, nx: h.nx, ny: h.ny, nz: h.nz, mat: h.mat, on: h.actor || null, b: h.barrier || null, miss: h.d >= 159.9 });
      if (h.barrier) h.barrier.hp -= w.dmg; if (h.gear) h.gear.hp -= w.dmg; if (h.actor && real && !(h.actor.shield > 0)) { const e = hits.get(h.actor) || { d: 0, head: 0, n: 0, x: tr[p].x, y: tr[p].y, z: tr[p].z }; const k = falloff(w, h.d) * (h.part === 'head' ? w.hs : h.part === 'legs' ? 0.9 : 1); e.d += w.dmg * k; e.n++; if (h.part === 'head') e.head++; hits.set(h.actor, e); }
    }
    this.ev.push({ t: 'shot', a, g, w, tr }); if (this.panes.left.length) for (const q of tr) this.panes.cross(a.x, ey, a.z, q.x, q.y, q.z, 0, this.ev, a); for (const [v, e] of hits) { const head = e.head * 2 >= e.n; this.hurt(v, e.d, a, { w: w.id, head, crit: this.rng() < a.mods.crit * (w.pellets || !w.auto ? 1.4 : 1), x: e.x, y: e.y, z: e.z }); }
  }
  /** First thing along a ray: world, a hard-light wall or an enemy. Returns a shared object. */
  trace(ox, oy, oz, dx, dy, dz, max, from) {
    const h = this.W.bvh.ray(ox, oy, oz, dx, dy, dz, max), R = HIT; R.d = h ? h.d : max; R.nx = h ? h.nx : -dx; R.ny = h ? h.ny : -dy; R.nz = h ? h.nz : -dz; R.mat = h ? h.mat : -1; R.actor = null; R.part = null; R.barrier = null; R.gear = null;
    for (const b of this.barriers) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), rx = ox - b.x, rz = oz - b.z, lx = c * rx - s * rz, lz = s * rx + c * rz, ex = c * dx - s * dz, ez = s * dx + c * dz; if (Math.abs(ez) < 1e-5) continue; const t = -lz / ez; if (t < 0.02 || t > R.d) continue; const x = lx + ex * t, y = oy + dy * t - b.y; if (Math.abs(x) < 1.7 && y > 0 && y < 2.3) { R.d = t; R.barrier = b; R.nx = -s * Math.sign(ez) * 1; R.nz = -c * Math.sign(ez); R.ny = 0; R.mat = 4; } }
    if (this.gear.length) traceGear(this, ox, oy, oz, dx, dy, dz, R, from);
    for (const v of this.actors.values()) {
      if (v === from || !v.alive || from && !this.foes(from, v)) continue; const cx = v.x - ox, up = v.mount ? 0.98 : 0, cy = v.y + 0.9 + up * .5 - oy, cz = v.z - oz, t = cx * dx + cy * dy + cz * dz; if (t < -1.5 || t > R.d + 1.5) continue; const m = cx * cx + cy * cy + cz * cz - t * t; if (m > (up ? 4.2 : 1.9)) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), rx = ox - v.x, ry = oy - v.y - up, rz = oz - v.z, lx = c * rx - s * rz, lz = s * rx + c * rz, ex = c * dx - s * dz, ez = s * dx + c * dz, pad = from && from.kind === 'me' ? 0.045 : 0;
      for (const [part, bx, by, bz, hx, hy, hz] of up ? RIDE : v.sliding ? SLIDE : STAND) { const q = slab(lx - bx, ry - by, lz - bz, ex, dy, ez, hx + pad, hy + pad, hz + pad); if (q !== null && q < R.d) { R.d = q; R.actor = v; R.part = part; R.barrier = null; R.gear = null; R.nx = -dx; R.ny = -dy; R.nz = -dz; R.mat = -2; } }
    }
    return R;
  }
  _swing(a, w) {
    const ey = a.y + a.eye; dirFrom(a.yaw + a.ry, a.pitch + a.rp, D); const fx = D.x, fy = D.y, fz = D.z; let best = null, bs = -1;
    for (const v of this.actors.values()) { if (!v.alive || !this.foes(a, v) || v.shield > 0) continue; const cy = v.y + (v.sliding ? 0.6 : 1.15), dx = v.x - a.x, dy = clamp(ey, v.y + 0.2, v.y + v.h + (v.mount ? 1 : 0)) - ey, dz = v.z - a.z, d = hypot3(dx, dy, dz); if (d > w.reach + 0.35) continue; const dot = (dx * fx + dy * fy + dz * fz) / (d || 1); if (dot < w.arc && d > 0.9) continue; if (!this.W.bvh.clear(a.x, ey, a.z, v.x, cy, v.z) || this.rules && this.rules.bars && this.rules.bars(a, v)) continue; const sc = dot * 2 - d * 0.2; if (sc > bs) { bs = sc; best = v; } }
    if (best) { const v = best, back = Math.cos(wrapPi(v.yaw - Math.atan2(-(v.x - a.x), -(v.z - a.z)))) > 0.45; this.hurt(v, back ? w.back : w.dmg, a, { w: w.id, head: false, crit: back, back, x: v.x - fx * 0.3, y: v.y + 1.2, z: v.z - fz * 0.3 }); this.ev.push({ t: 'slash', a, w, on: v }); return; }
    if (this.rules && this.rules.swing && this.rules.swing(a, w, fx, fy, fz)) return; const h = this.W.bvh.ray(a.x, ey, a.z, fx, fy, fz, w.reach); if (h) this.ev.push({ t: 'clang', a, w, x: h.x, y: h.y, z: h.z, nx: h.nx, ny: h.ny, nz: h.nz, mat: h.mat });
  }

  // ------------------------------------------------------------------ damage and kills
  /** Called on the attacker's machine. The victim's owner has the final say. */
  hurt(v, amt, a, o) {
    if (this.state !== 'live' || !v.alive || !v.mine && v.doom > this.time || this.rules && this.rules.truce) return; if (o.crit && !o.back) amt *= 1.5; if (a.kind === 'bot') amt *= v.human ? this._botDmg() : o.w === 'bite' ? 1 : .6; amt = Math.max(1, Math.round(amt));
    if (a !== v) { a.dealt += Math.min(amt, v.hp); const k = a.mods.vamp + (a.leech > 0 ? .5 : 0); if (k && a.alive) a.hp = Math.min(a.max, a.hp + amt * k); }
    this.ev.push({ t: 'hit', by: a, on: v, dmg: amt, ...o }); const f = (o.head ? 1 : 0) | (o.crit ? 2 : 0) | (o.back ? 4 : 0) | (o.blast ? 8 : 0);
    if (v.mine) this._take(v, amt, a, o, f); else { v.hp -= amt; if (v.hp <= 0) { v.hp = 1; v.doom = this.time + .5; } /* that should do it: wait for their word */ this.net.push(['h', a.id, v.id, amt, f, o.w, o.kx ? r2(o.kx) : 0, o.ky ? r2(o.ky) : 0, o.kz ? r2(o.kz) : 0]); }
  }
  _botDmg() { return this.skill >= 0 ? .4 + .6 * this.skill : { easy: 0.40, normal: 0.60, hard: 0.82, insane: 1 }[this.level] || 0.6; }
  _take(v, amt, a, o, f) {
    if (!v.alive || v.shield > 0) return; if (this.rules && this.rules.soak) { amt = this.rules.soak(v, amt, a, o, f); if (!amt) return; } if (v.armor > 0) amt = Math.ceil(amt * .5); if (v.thorn > 0 && a && a !== v && o.w !== 'thorns' && a.alive) this.hurt(a, amt * .5 / (v.kind === 'bot' ? a.human ? this._botDmg() : .6 : 1), v, { w: 'thorns', head: false, crit: false, x: a.x, y: a.y + 1.1, z: a.z }); if (v.stand > 0 && v.hp - amt < 1) amt = Math.max(0, v.hp - 1); v.hp -= amt; v.hurtT = this.time; v.hurtBy = a ? a.id : null; if (a) v.by.set(a.id, { d: (v.by.get(a.id)?.d || 0) + amt, t: this.time }); if (o.kx || o.ky || o.kz) { v.vx += o.kx || 0; v.vy = Math.max(v.vy, o.ky || 0); v.vz += o.kz || 0; v.ground = false; v.dashT = 0.12; }
    this.ev.push({ t: 'took', on: v, by: a, dmg: amt }); if (v.hp > 0) return;
    let as = null, ad = 40; for (const [id, q] of v.by) if (a && id !== a.id && this.time - q.t < 8 && q.d > ad && this.actors.has(id)) { ad = q.d; as = id; }
    const bonus = this.rng() < 0.14 ? 1 : 0; this.net.push(['k', a ? a.id : null, v.id, o.w, f | (bonus ? 16 : 0), as]); this.die(v, a, o.w, f | (bonus ? 16 : 0), as);
  }
  /** Everyone runs this when a kill is announced. flags: 1 head, 2 crit, 4 back, 8 blast, 16 bonus. */
  die(v, a, w, f, as) {
    if (!v.alive) return; v.alive = false; v.hp = 0; v.deadT = 0; v.deaths++; v.reload = null; v.melee = null; v.hook = null; v.emote = null; const lost = v.streak; v.streak = 0; if (v.flag >= 0) this._dropFlag(v);
    const self = !a || a === v; if (!self) {
      a.kills++; a.streak++; a.best = Math.max(a.best, a.streak); a.lastKill = this.time; if (this.mode.tags) this._tagDrop(v, a); else if (this.mode.teams && !this.mode.flags && !this.rules && this.host) this.score[a.team]++;
      if (a.mine) { const g = this.gun(a), W = g && gunStats(g); if (g && a.mods.scav && W.mag) g.mag = Math.min(W.mag, g.mag + Math.ceil(W.mag / 2)); if (g && W.mag) g.res = Math.min(W.reserve, g.res + Math.ceil(W.mag * 0.6)); a.hp = Math.min(a.max, a.hp + 25); if (a.mods.blast && !(f & 8)) this.blast(v.x, v.y + 1, v.z, 4.2, 70, a, 'blast', v); }
      if (this.mode.ladder && this.modeId === 'gungame') { const last = a.rung >= LADDER.length - 1; if (!last || w === 'knife') { a.rung++; if (a.mine && a.rung < LADDER.length) { const s = LADDER[a.rung]; a.guns = [{ id: s, mag: WEAPONS[s].mag || 0, res: WEAPONS[s].reserve || 0, skin: (a.load.skins || {})[s] || 'stock' }, null, { id: 'knife', mag: 0, res: 0, skin: (a.load.skins || {}).knife || 'stock' }]; a.slot = 0; a.swap = 0.38; a.reload = null; this.ev.push({ t: 'rung', a }); } } }
    }
    const h = as != null ? this.actors.get(as) : null; if (h) h.assists++; const first = !this.first && !self; if (first) this.first = true;
    this.ev.push({ t: 'kill', by: self ? null : a, on: v, w, head: !!(f & 1), crit: !!(f & 2), back: !!(f & 4), blast: !!(f & 8), bonus: !!(f & 16), assist: h, lost, first, gun: v.guns[0] ? { ...v.guns[0] } : null }); if (this.rules && this.rules.died) this.rules.died(v, self ? null : a, w);
  }
  blast(x, y, z, r, dmg, a, w, skip) {
    this.ev.push({ t: 'blast', x, y, z, r, a, w }); this.panes.blast(x, y, z, r * 1.1, this.ev, a); for (const v of this.list) { if (!v.alive || v === skip) continue; const own = v === a; if (!own && !this.foes(a, v)) continue; const dx = v.x - x, dy = v.y + 0.9 - y, dz = v.z - z, d = hypot3(dx, dy, dz); if (d > r + 0.5) continue; if (!this.W.bvh.clear(x, y + 0.1, z, v.x, v.y + 1.2, v.z)) continue; const k = 1 - clamp((d - 0.8) / r, 0, 1) * 0.75, q = 8.5 * k / (d || 1);
      if (own) { if (v.mine) { v.vx += dx * q * 0.9; v.vy = Math.max(v.vy, 7.5 * k); v.vz += dz * q * 0.9; v.ground = false; v.dashT = 0.1; } } else if (!(v.shield > 0)) this.hurt(v, dmg * k, a, { w, head: false, crit: false, blast: true, x: v.x, y: v.y + 1.2, z: v.z, kx: dx * q, ky: 5.5 * k, kz: dz * q }); }
  }

  // ------------------------------------------------------------------ abilities
  ability(a, k) {
    const id = (a.load.abil || [])[k]; if (!id || a.cd[k] > 0) return; if (a.jam > 0) { this.ev.push({ t: 'fizzle', a, id }); return; } const A = ABILITIES[id]; const ok = this._cast(a, id, a.yaw, a.pitch, true); if (ok === false) { this.ev.push({ t: 'fizzle', a, id }); a.cd[k] = 0.4; return; }
    a.cd[k] = A.cd * a.mods.cd; a.cdMax = a.cdMax || []; a.cdMax[k] = a.cd[k]; a.usedAt[k] = this.time; this.net.push(['a', a.id, id, r3(a.yaw), r3(a.pitch), ...(ok || []).map(r2)]);
  }
  /** The closest enemy of a to a point. */
  near(x, y, z, a) { let b = null, d = 1e9; for (const v of this.actors.values()) if (v.alive && this.foes(a, v)) { const q = hypot3(v.x - x, v.y - y, v.z - z); if (q < d) { d = q; b = v; } } return b; }
  smoky(...p) { return this.zones.length > 0 && smoky(this, ...p); }
  danger(a) { return this.haz && this.haz.danger(a) || (this.zones.length || this.orbs.length ? danger(this, a) : null); }
  /** Do an ability. `real` is false when replaying somebody else's: then only the shared parts happen. */
  _cast(a, id, yaw, pitch, real, args) {
    const e = { t: 'ability', a, id, x: a.x, y: a.y, z: a.z }; let ret; const ey = a.y + a.eye; dirFrom(yaw, pitch, D);
    if (id === 'gust') { if (real) { const i = a.in, s = Math.sin(yaw), c = Math.cos(yaw); let x = c * i.mx - s * i.mz, z = -s * i.mx - c * i.mz; const l = Math.hypot(x, z); if (l < 0.2) { x = -s; z = -c; } else { x /= l; z /= l; } a.vx = x * 19.5; a.vz = z * 19.5; a.vy = a.ground ? 0 : Math.max(a.vy, 2.4); a.dashT = 0.20; a.sliding = false; e.dx = x; e.dz = z; } }
    else if (id === 'uplift') { if (real) { a.vy = 14.2; a.ground = false; a.coy = 0; a.sliding = false; a.hook = null; } }
    else if (id === 'tonic') { a.tonic = ABILITIES.tonic.dur; if (real) a.hp = Math.min(a.max, a.hp + 80); }
    else if (id === 'grapple') { if (real) { const h = this.W.bvh.ray(a.x, ey, a.z, D.x, D.y, D.z, 34); if (!h) return false; a.hook = { x: h.x, y: h.y, z: h.z, t: 0 }; a.sliding = false; a.ground = false; ret = [h.x, h.y, h.z]; } else a.hook = { x: args[0], y: args[1], z: args[2], t: 0 }; }
    else if (id === 'barrier') { const s = Math.sin(yaw), c = Math.cos(yaw); let x, y, z; if (real) { x = a.x - s * 1.7; z = a.z - c * 1.7; const h = this.W.bvh.ray(x, a.y + 1, z, 0, -1, 0, 4); y = h ? h.y : a.y; ret = [x, y, z]; } else [x, y, z] = args; const b = { id: a.id + ':' + this.time.toFixed(2), a, x, y, z, yaw, hp: 260, until: this.time + ABILITIES.barrier.dur, born: this.time }; this.barriers.push(b); e.b = b; }
    else if (id === 'rewind') { if (real) { const h = a.hist[0]; if (!h) return false; e.fx = a.x; e.fy = a.y; e.fz = a.z; e.trail = a.hist.slice(); a.x = h[0]; a.y = h[1]; a.z = h[2]; a.vx = a.vy = a.vz = 0; a.hp = Math.max(a.hp, h[3]); a.hist = []; a.step = 0; a.hook = null; ret = [a.x, a.y, a.z]; } else { [e.x, e.y, e.z] = args; a.warp = true; } }
    else if (id === 'orb') { const o = { a, x: a.x + D.x * 0.6, y: ey + D.y * 0.6 - 0.1, z: a.z + D.z * 0.6, vx: D.x * 19 + a.vx * 0.4, vy: D.y * 19 + 3.2, vz: D.z * 19 + a.vz * 0.4, t: 0, b: 0, real }; if (!real) { o.x = args[0]; o.y = args[1]; o.z = args[2]; } else ret = [o.x, o.y, o.z]; this.orbs.push(o); e.o = o; }
    else if (id === 'ghost') a.ghost = ABILITIES.ghost.dur;
    else if (id === 'shock') { if (real) for (const v of this.list) { if (!v.alive || !this.foes(a, v) || v.shield > 0) continue; const dx = v.x - a.x, dy = v.y - a.y, dz = v.z - a.z, d = Math.hypot(dx, dz) || 1; if (d > 7 || Math.abs(dy) > 3.2 || !this.W.bvh.clear(a.x, a.y + 1, a.z, v.x, v.y + 1, v.z)) continue; this.hurt(v, 48, a, { w: 'shock', head: false, crit: false, blast: true, x: v.x, y: v.y + 1.2, z: v.z, kx: dx / d * 11, ky: 6.5, kz: dz / d * 11 }); } }
    else { ret = cast(this, a, id, yaw, pitch, real, args, e); if (ret === false) return false; }
    this.ev.push(e); return ret;
  }

  // ------------------------------------------------------------------ capture the flag (decided by the host)
  _dropFlag(a) { const f = this.flags[a.flag]; a.flag = -1; if (!f) return; f.by = null; f.away = true; f.t = 0; f.x = a.x; f.y = a.y + 0.05; f.z = a.z; this.ev.push({ t: 'flag', k: 'drop', a, f }); }
  _flagStep() {
    for (const f of this.flags) {
      if (f.by != null) { const a = this.actors.get(f.by); if (a && a.alive) { f.x = a.x; f.y = a.y; f.z = a.z; } else if (a) this._dropFlag(a); else { f.by = null; f.away = true; f.t = 0; } } else if (f.away && this.host) { f.t += DT; if (f.t > 20) this._flagHome(f, null); }
      if (!this.host) continue;
      for (const a of this.actors.values()) {
        if (!a.alive || Math.hypot(a.x - f.x, a.z - f.z) > 1.7 || Math.abs(a.y - f.y) > 1.6 || f.by != null) continue; const i = this.flags.indexOf(f);
        if (a.team !== f.team) { if (a.flag < 0) { f.by = a.id; f.away = true; a.flag = i; this.ev.push({ t: 'flag', k: 'take', a, f }); this.net.push(['f', 0, a.id, i]); break; } }
        else if (f.away) { this._flagHome(f, a); break; }
        else if (a.flag >= 0) { const g = this.flags[a.flag]; a.flag = -1; a.caps++; this.score[a.team]++; g.by = null; this._flagHome(g, null, true); this.ev.push({ t: 'flag', k: 'cap', a, f: g }); this.net.push(['f', 1, a.id, this.flags.indexOf(g)]); break; }
      }
    }
  }
  _flagHome(f, a, quiet) { f.by = null; f.away = false; f.x = f.home.x; f.y = f.home.y; f.z = f.home.z; if (!quiet) { this.ev.push({ t: 'flag', k: 'home', a, f }); this.net.push(['f', 2, a ? a.id : null, this.flags.indexOf(f)]); } }

  // ------------------------------------------------------------------ kill confirmed: who picks up a tag is decided by the host
  /** A bird falls and leaves its tag on the ground below. */
  _tagDrop(v, a) { const h = this.W.bvh.ray(v.x, v.y + .5, v.z, 0, -1, 0, 60), y = h ? h.y : v.y; if (!h || this.W.deep !== undefined && y < this.W.deep) return; if (this.tags.length > 39) this.tags.shift(); this.tags.push({ id: v.id, n: v.deaths, team: v.team, name: v.name, by: a.id, x: v.x, y, z: v.z, t: 0 }); }
  _tagStep(live) {
    for (let i = this.tags.length - 1; i >= 0; i--) { const q = this.tags[i]; q.t += DT; if (q.t > 32) { this.tags.splice(i, 1); continue; } if (!live || !this.host || q.t < .35) continue; let b = null, bd = 1.35; for (const a of this.actors.values()) { if (!a.alive || a.y - q.y > 2 || q.y - a.y > 1.6) continue; const d = Math.hypot(a.x - q.x, a.z - q.z); if (d < bd) { bd = d; b = a; } } if (b) { this.net.push(['f', 3, b.id, q.id]); this._tagTake(b, q); } }
  }
  _tagTake(a, q) { const i = this.tags.indexOf(q); if (i >= 0) this.tags.splice(i, 1); const own = a.team === q.team; if (!own) { a.caps++; if (this.host) this.score[a.team]++; } this.ev.push({ t: 'tag', k: own ? 'deny' : 'take', a, q }); }

  // ------------------------------------------------------------------ news from other players
  apply(m) {
    const [k, id] = m, a = this.actors.get(id); switch (k) {
      case 's': if (a && a.alive) { const g = a.guns[m[2]]; if (g) this._rays(a, g, gunStats(g), m[3], m[4], m[5] / 100, m[6], false); } break;
      case 'v': if (this.haz && !this.host) this.haz.begin(m[2]); break;
      case 'h': { const v = this.actors.get(m[2]); if (a && v && v.mine) { if (m[3] > 0 && m[3] <= 650) this._take(v, m[3], a, { w: m[5], kx: m[6], ky: m[7], kz: m[8] }, m[4]); } else if (v) this.ev.push({ t: 'hit', by: a, on: v, dmg: m[3], w: m[5], head: !!(m[4] & 1), crit: !!(m[4] & 2), x: v.x, y: v.y + 1.4, z: v.z }); break; }
      case 'k': { const v = this.actors.get(m[2]); if (v) this.die(v, a || null, m[3], m[4], m[5]); break; }
      case 'w': if (a) { const at = { x: m[2], y: m[3], z: m[4], yaw: m[5] }; const mine = a.mine; if (!mine) { this.spawn(a, at); a.warp = true; } } break;
      case 't': if (a && !a.mine) launch(this, a, m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], false); break;
      case 'g': { const g = this.gear.find(q => q.id === id + ':' + m[2]); if (g && !g.real) { if (m[3] !== 2) { g.x = m[4]; g.y = m[5]; g.z = m[6]; } remove(this, g, m[3]); } break; }
      case 'b': if (a) this.ev.push({ t: 'blast', x: m[3], y: m[4], z: m[5], r: m[6], a, w: m[2] }); break;
      case 'a': if (a && a.alive) this._cast(a, m[2], m[3], m[4], false, m.slice(5)); break;
      case 'm': if (a) { a.melee = { t: 0, d: 60 / WEAPONS[m[2]].rpm, id: m[2], quick: !this.wpn(a).melee, hit: true, n: (a.swingN = (a.swingN || 0) + 1) }; this.ev.push({ t: 'swing', a, id: m[2] }); } break;
      case 'r': if (a) { const w = this.wpn(a); if (w.reload) { a.reload = { t: 0, d: w.reload[m[2]] * (w.shells ? 5 : 1), empty: !!m[2], start: this.time, net: true }; this.ev.push({ t: 'reload', a, empty: !!m[2] }); } } break;
      case 'e': if (a) { a.emote = { k: m[2], t: this.time, d: 4 }; this.ev.push({ t: 'emote', a, k: m[2] }); } break;
      case 'f': { if (m[1] === 3) { const c = this.actors.get(m[2]), q = this.tags.find(q => q.id === m[3]); if (!this.host && c && q) this._tagTake(c, q); break; } const f = this.flags[m[3]]; if (!f || this.host) break; if (m[1] === 0) { const c = this.actors.get(m[2]); if (c) { f.by = c.id; f.away = true; c.flag = m[3]; this.ev.push({ t: 'flag', k: 'take', a: c, f }); } } else { const c = this.actors.get(m[2]); for (const q of this.actors.values()) if (q.flag === m[3]) q.flag = -1; f.by = null; f.away = false; Object.assign(f, { x: f.home.x, y: f.home.y, z: f.home.z }); if (m[1] === 1 && c) c.caps++; this.ev.push({ t: 'flag', k: m[1] === 1 ? 'cap' : 'home', a: c, f }); } break; }
    }
  }
  emote(a, k, d = 4) { a.emote = { k, t: this.time, d }; this.ev.push({ t: 'emote', a, k }); this.net.push(['e', a.id, k]); }
  /** Advance the timers of an actor that lives on another machine, so its animations keep running. */
  netTick(a, dt) { if (a.reload && (a.reload.t += dt) > a.reload.d) a.reload = null; if (a.melee && (a.melee.t += dt) > a.melee.d) a.melee = null; if (a.hook && (a.hook.t += dt) > 1.7) a.hook = null; a.swap = Math.max(0, a.swap - dt); if (a.emote && this.time > a.emote.t + a.emote.d) a.emote = null; }
}
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
function slab(ox, oy, oz, dx, dy, dz, hx, hy, hz) {
  let a = -1e9, b = 1e9; for (const [o, d, h] of [[ox, dx, hx], [oy, dy, hy], [oz, dz, hz]]) { if (Math.abs(d) < 1e-7) { if (Math.abs(o) > h) return null; continue; } let p = (-h - o) / d, q = (h - o) / d; if (p > q) { const t = p; p = q; q = t; } if (p > a) a = p; if (q < b) b = q; if (a > b) return null; } return b < 0 ? null : Math.max(a, 0);
}
