// Places that can kill you by themselves. The host decides when; every machine works out the same falling rocks from the same number and hurts only its own birds.
import { clamp, makeRng, TAU } from '../util.js';
import { MOUTH } from '../world/maps/volcano.js';
const hypot3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);

class Hazard {
  constructor(s) { this.s = s; this.W = s.W; this.t = 0; }
  /** Hurt every bird of ours near a point. Nobody is to blame unless somebody shot them there. */
  burst(x, y, z, r, dmg, w, throwing = 8) {
    const s = this.s; s.ev.push({ t: 'blast', x, y, z, r, a: null, w }); s.panes.blast(x, y, z, r * 1.1, s.ev, null);
    for (const v of [...s.actors.values()]) { if (!v.alive || !v.mine || v.shield > 0) continue; const dx = v.x - x, dy = v.y + .9 - y, dz = v.z - z, d = hypot3(dx, dy, dz); if (d > r + .5 || !this.W.bvh.clear(x, y + .3, z, v.x, v.y + 1.2, v.z)) continue; const k = 1 - clamp((d - .8) / r, 0, 1) * .75, q = throwing * k / (d || 1); s._take(v, Math.round(dmg * k), this.blame(v), { w, kx: dx * q, ky: 5.5 * k, kz: dz * q }, 8); }
  }
  /** Whoever hurt this bird in the last few seconds gets the kill. */
  blame(v) { const s = this.s, a = v.hurtBy != null && s.time - v.hurtT < 5 ? s.actors.get(v.hurtBy) : null; return a && a !== v ? a : null; }
}

/** Lava that burns, and a mountain that throws rocks every minute or so. */
export class Volcano extends Hazard {
  constructor(s) { super(s); this.next = 34; this.e = null; this.hot = []; this.need = []; }
  /** Seconds into the eruption, or -1. */
  get age() { return this.e ? this.e.t : -1; }
  begin(seed) {
    const r = makeRng(seed), B = this.W.bounds, bombs = [], n = 26; for (let i = 0; i < n; i++) { const x = (r() * 2 - 1) * B.x * .93, z = (r() * 2 - 1) * B.z * .93, fly = 3.0 + r() * .9, at = 4.2 + Math.pow(i / n, .9) * 10.5 + r() * .5, h = this.W.bvh.ray(x, 26, z, 0, -1, 0, 40), y = h ? h.y : 0, s = .75 + r() * .75; bombs.push({ i, x, y, z, at, fly, s, r: 2.9 + s * 1.5, x0: MOUTH[0] + (r() - .5) * 40, z0: MOUTH[2] + 20, y0: MOUTH[1], spin: r() * TAU, done: 0 }); }
    this.e = { t: 0, seed, bombs, big: 0 }; this.s.ev.push({ t: 'erupt', k: 'warn' });
  }
  /** Where a falling rock is, k from 0 at the mountain to 1 on the ground. */
  static at(b, k, o) { const T = b.fly, t = k * T, g = 60, vy = (b.y - b.y0 + .5 * g * T * T) / T; o.x = b.x0 + (b.x - b.x0) * k; o.z = b.z0 + (b.z - b.z0) * k; o.y = b.y0 + vy * t - .5 * g * t * t; return o; }
  step(dt) {
    const s = this.s; this.t += dt; if (s.host && !this.e && s.state === 'live' && (this.next -= dt) <= 0) { const seed = s.rng() * 1e9 | 0; s.net.push(['v', 1, seed]); this.begin(seed); }
    const e = this.e; if (e) { e.t += dt; if (!e.big && e.t > 3.4) { e.big = 1; s.ev.push({ t: 'erupt', k: 'blow' }); }
      for (const b of e.bombs) if (!b.done && e.t >= b.at + b.fly) { b.done = 1; this.burst(b.x, b.y + .25, b.z, b.r, 165 * b.s, 'lavabomb'); this.hot.push({ x: b.x, y: b.y, z: b.z, r: b.r * .52, t: 0, d: 4.5 + b.s * 2, n: 0 }); }
      if (e.t > 20) { this.e = null; this.next = 48 + s.rng() * 26; s.ev.push({ t: 'erupt', k: 'end' }); } }
    for (let i = this.hot.length - 1; i >= 0; i--) { const h = this.hot[i]; h.t += dt; if (h.t > h.d) { this.hot.splice(i, 1); continue; } if ((h.n -= dt) > 0) continue; h.n = .3; for (const v of s.actors.values()) if (v.alive && v.mine && Math.abs(v.y - h.y) < 1.2 && Math.hypot(v.x - h.x, v.z - h.z) < h.r) s._take(v, 13, this.blame(v), { w: 'lavabomb' }, 0); }
    const P = this.W.lava; if (P && P.length) for (const v of s.actors.values()) { let on = false; for (const p of P) if (v.x > p.x0 && v.x < p.x1 && v.z > p.z0 && v.z < p.z1 && v.y < p.y + .12 && v.y > p.y - 5) on = true; if (!on || !v.alive) { v.lavaT = 0; continue; } if (!v.lavaT) s.ev.push({ t: 'burn', a: v }); const was = v.lavaT || 0; v.lavaT = was + dt; if (!v.mine) continue; v.vx *= .9; v.vz *= .9; if (Math.floor(v.lavaT / .13) > Math.floor(was / .13)) { v.shield = 0; s._take(v, 34, this.blame(v), { w: 'lava' }, 0); if (v.alive) v.vy = Math.max(v.vy, 1.2); } }
  }
  /** A spot a sensible bird would leave: under a falling rock, or on glowing ground. */
  danger(a) { const e = this.e; if (e) for (const b of e.bombs) { const left = b.at + b.fly - e.t; if (left > 0 && left < 1.9 && Math.hypot(a.x - b.x, a.z - b.z) < b.r + 1.5 && Math.abs(a.y - b.y) < 4) return b; } for (const h of this.hot) if (Math.hypot(a.x - h.x, a.z - h.z) < h.r + .8 && Math.abs(a.y - h.y) < 2) return h; return null; }
}
export const HAZARDS = { volcano: Volcano };
