// The recorder behind match replays. While a match runs it writes down, a dozen or two times a second, where everybody is and
// everything about the match that has changed, plus every event the picture and the sound react to. Nothing is filmed: playing
// a tape back draws the match again, so it can be watched from anywhere, at any speed.
import { DT } from './sim.js';
import { BALL } from './fleet.js';

/** What has to be known about a bird to draw it, besides where it is. */
const BIRD = ['alive', 'inMenu', 'name', 'team', 'look', 'tag', 'load', 'max', 'hp', 'shield', 'tonic', 'ghost', 'slot', 'guns', 'reload', 'melee', 'swap', 'lastShot', 'shots', 'emote', 'hook', 'hang', 'st', 'mount', 'sick', 'tg', 'wet', 'wy', 'jam', 'blind', 'surge', 'armor', 'thorn', 'leech', 'stand', 'role', 'form', 'crouch', 'ship', 'str', 'rope', 'rung', 'climb', 'swim', 'trig', 'spin', 'flag', 'kills', 'deaths', 'caps', 'mat', 'ground', 'sliding', 'sprint', 'hurtT', 'dive', 'fly', 'slow', 'mark', 'markBy', 'lead'];
const ROOT = ['score', 'state', 'winner', 'flags', 'orbs', 'gear', 'zones', 'barriers', 'tags'], RULES = ['live', 'meter', 'sweep', 'core', 'all', 'focus', 'inside', 'pts', 'gates', 'ships', 'balls', 'darts', 'loose', 'raids'], HAZ = ['e', 'hot'], AIR = ['flying', 'jets', 'pilots', 'left'];
const JET = ['id', 'name', 'st', 'hp', 'burn', 'c', 'seed'], PILOT = ['x', 'y', 'z', 't', 's'], SHOT = ['id', 'k', 'a', 's', 'w', 'x', 'y', 'z', 'vx', 'vy', 'vz', 't'], KEYS = { bird: BIRD, jet: JET, pilot: PILOT }, KIND = { darts: 'shot', balls: 'shot', jets: 'jet', pilots: 'pilot' };
/** Kept as they are: they never change once made. */
const WHOLE = new Set(['look', 'tag', 'load', 'c', 'c0']);
/** Bookkeeping of the bots and of the picture itself. */
const SKIP = new Set(['home', 'car', 'foes', 'path', 'px', 'py', 'pz', 'was', 'm', 'ro', 'ang', 'bar', 'say', 'next', 'think', 'moodT', 'crewT', 'mood', 'idle', 'err', 'erp', 'scan', 'n', 'look', 'cued', 'dy', 'alarm', 'tick', 'bump', 'seen']);
const NUMS = 6, INTS = 8, K1 = 1 / 1000; export const KEEP = 4; // seconds between two complete snapshots
export { NUMS, INTS, K1 };

/** One thing that is written down: a bird, a flag, a ship, a rocket in the air. */
export class Item { constructor(src, kind) { this.src = src; this.kind = kind; this.cur = {}; this.seen = -1; this.live = null; this.fix = false; } }
const isBird = o => o.in !== undefined && o.guns !== undefined && o.kind !== undefined, isGun = o => o.cls !== undefined;
export { isBird, isGun };

export class Tape {
  /** air: the Aerial Assault game around the match, when there is one. */
  constructor(sim, map, air, me) {
    this.sim = sim; this.mode = sim.modeId; this.map = map; this.me = me; this.air = null; this.of = new Map(); this.slots = []; this.frames = []; this.root = this._item(sim, 'root'); this.wait = []; this.n = 0; this.t = 0; this.t0 = sim.time; this.every = 3; this.done = false; this.size = 0; this.tail = 0; this.depth = 0;
    this.rules = null; this.haz = null; if (air) this.fly(air);
  }
  /** Aerial Assault: the jets keep their own time, and draw their own bursts and trails. */
  fly(air) {
    this.air = this._item(air, 'air'); this.airGame = air; const J = air.v.jets; for (const k of ['tracer', 'boom', 'hit', 'flak', 'flare', 'flame', 'spark']) { const f = Object.getPrototypeOf(J)[k]; J[k] = (fx, ...a) => { if (!this.depth && !this.done && air === this.airGame && k !== 'spark') this.wait.push({ t: 'jet', k, a: a.map(v => v && typeof v === 'object' ? { x: v.x, y: v.y, z: v.z, vx: v.vx, vy: v.vy, vz: v.vz, dx: v.dx, dy: v.dy, dz: v.dz, sp: v.sp, yaw: v.yaw } : v) }); this.depth++; try { return f.call(J, fx, ...a); } finally { this.depth--; } }; }
  }
  get long() { return this.frames.length ? this.frames[this.frames.length - 1].t : 0; }

  // ------------------------------------------------------------------------------------------------------------- writing
  /** After every step of the match, with what happened in it. */
  step(ev) {
    if (this.done) return; for (const e of ev) if (e.t !== 'round') this.wait.push(e); this.t += DT; if (this.sim.state === 'over' && !this.air && (this.tail += DT) > 3.2) { this._write(); this.done = true; return; } if (++this.n >= this.every) this._write();
  }
  /** The same for Aerial Assault, once a picture: up there the match below may stand still. */
  drift(dt, ev) { if (this.done) return; if (ev) for (const e of ev) this.wait.push(e); this.t += dt; this.gap = (this.gap || 0) + dt; if (this.airGame.over && this.airGame.over.done && (this.tail += dt) > 2) this.done = true; if (this.gap >= .066) { this.gap = 0; this._write(); } }
  _item(o, kind) { let q = this.of.get(o); if (!q) { this.of.set(o, q = new Item(o, kind)); if (kind === 'bird' || kind === 'jet') { q.slot = this.slots.length; this.slots.push(q); } } return q; }
  _write() {
    const s = this.sim, D = this.D = [], f = this.stamp = this.frames.length; this.n = 0; if (f > 45000) { this.done = true; return; }
    const birds = [...s.actors.values()]; this.every = birds.length > 60 ? 5 : birds.length > 26 ? 4 : 3; this._list(this.root, 'here', birds, D); this._look(this.root, s, ROOT); if (s.rules) this._look(this.rules || (this.rules = this._item(s.rules, 'rules')), s.rules, RULES); if (s.haz) this._look(this.haz || (this.haz = this._item(s.haz, 'haz')), s.haz, HAZ); const A = this.air;
    if (A) { const g = this.airGame; this._look(A, g, AIR); this._set(A, 'mine', g.flying && g.me.st !== 'gone' ? this._item(g.me, 'jet') : null, D); if (g.flying) this._visit(this._item(g.me, 'jet')); }
    const n = this.slots.length, F = new Float32Array(n * NUMS), I = new Int16Array(n * INTS), c = v => v > 32767 ? 32767 : v < -32767 ? -32767 : v; for (let i = 0; i < n; i++) { const a = this.slots[i].src, o = i * NUMS, q = i * INTS; F[o] = a.x; F[o + 1] = a.y; F[o + 2] = a.z; F[o + 3] = a.yaw; F[o + 4] = a.pitch; if (this.slots[i].kind === 'jet') { F[o + 5] = a.roll; continue; } F[o + 5] = a.dist; I[q] = c(a.vx * 1000); I[q + 1] = c(a.vy * 1000); I[q + 2] = c(a.vz * 1000); I[q + 3] = c(a.eye * 1000); I[q + 4] = c(a.step * 1000); I[q + 5] = c(a.ads * 1000); I[q + 6] = c(a.rp * 10000); I[q + 7] = c(a.ry * 10000); }
    this.frames.push({ t: this.t, st: s.time, left: s.left, F, I, D, E: this.wait }); this.wait = [];
  }
  _set(q, k, v, D = this.D) { if (q.cur[k] !== v) { if (v === undefined && !(k in q.cur)) return; q.cur[k] = v; D.push(q, k, v); } }
  /** A list counts as changed when something came or went. */
  _list(q, k, L, D = this.D) {
    const was = q.cur[k], n = L.length, kind = KIND[k] || 'thing'; let same = Array.isArray(was) && was.length === n, now = same ? was : new Array(n);
    for (let i = 0; i < n; i++) { const v = this._val(L[i], kind); if (same && was[i] !== v) { same = false; now = was.slice(); } if (!same) now[i] = v; } if (!same) { q.cur[k] = now; D.push(q, k, now); }
  }
  _val(v, kind = 'thing') { if (v === null || typeof v !== 'object') return v; if (isGun(v)) return v; const q = this._item(v, isBird(v) ? 'bird' : kind); this._visit(q); return q; }
  _visit(q) {
    if (q.seen === this.stamp) return; q.seen = this.stamp; const o = q.src; if (KEYS[q.kind]) { this._look(q, o, KEYS[q.kind]); return; }
    if (q.kind === 'shot') { if (q.at === undefined) { q.at = this.t; q.g = o.g ?? BALL.g; this._look(q, o, SHOT); } return; } // in the air on its own: where it started says it all
    for (const k in o) if (!SKIP.has(k) && k[0] !== '_') this._key(q, k, o[k]);
  }
  _look(q, o, keys) { for (const k of keys) this._key(q, k, o[k]); }
  _key(q, k, v) {
    if (k === 's' && v && v.actors) return; if (v === null || typeof v !== 'object') { if (typeof v === 'number') { if (k === 'hp' && q.kind === 'bird') v = Math.ceil(v); else if (v !== v) v = 0; } else if (typeof v === 'function') return; this._set(q, k, v); return; }
    if (WHOLE.has(k)) { this._set(q, k, v); return; } if (Array.isArray(v)) { if (k === 'by') return; this._list(q, k, v); return; } if (ArrayBuffer.isView(v) || v instanceof Map || v instanceof Set) return; this._set(q, k, this._val(v));
  }
}
