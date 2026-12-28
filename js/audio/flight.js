// What an air battle sounds like from a cockpit: your own engine in layers, every jet near you as its own moving source with
// Doppler, missiles tearing past, cannon fire, explosions that roll in from far away, and wrecks hitting the ground.
import { clamp, damp, sat } from '../util.js';
const JETS = 6, MSLS = 3, R = Math.random;
export class FlightAudio {
  constructor(snd) { this.s = snd; this.own = {}; this.ext = []; this.mis = []; this.beep = 0; this.lit = false; this.lx = null; }
  /** A looping source. Placed ones get a panner and a filter that dulls them with distance. */
  _loop(k, placed) {
    const S = this.s, c = S.ctx, b = S.buf.get(k); if (!c || !b || c.state !== 'running') return null; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; const v = { s, g, id: null, r: 1 }; s.connect(g); if (placed) { v.f = c.createBiquadFilter(); v.f.type = 'lowpass'; v.f.frequency.value = 9000; v.p = c.createPanner(); v.p.panningModel = 'equalpower'; v.p.distanceModel = 'linear'; v.p.rolloffFactor = 0; g.connect(v.f); v.f.connect(v.p); v.p.connect(S.world); } else g.connect(S.sfx); s.start(0, R() * b.duration); return v;
  }
  _own(k, v, r = 1, tc = .12) { const q = this.own[k] || (v > .001 && (this.own[k] = this._loop(k))); if (!q) return; const t = this.s.ctx.currentTime; q.g.gain.setTargetAtTime(v, t, tc); q.s.playbackRate.setTargetAtTime(r, t, .15); }
  _put(v, x, y, z, gain, rate, cut) {
    const L = this.s.L, t = this.s.ctx.currentTime, dx = x - L.x, dy = y - L.y, dz = z - L.z, m = Math.max(1, Math.hypot(dx, dy, dz)), a = (dx * L.rx + dz * L.rz) / m, b = -(dx * L.fx + dz * L.fz) / m; if (v.p.positionX) { v.p.positionX.setTargetAtTime(a, t, .03); v.p.positionY.setTargetAtTime(dy / m, t, .03); v.p.positionZ.setTargetAtTime(b, t, .03); } else v.p.setPosition(a, dy / m, b); v.g.gain.setTargetAtTime(gain, t, v.fresh ? .02 : .07); v.s.playbackRate.setTargetAtTime(rate, t, v.fresh ? .01 : .06); v.f.frequency.setTargetAtTime(cut, t, .08); v.fresh = 0;
  }
  /** Give the nearest few things a voice each and keep it on the same one while it stays near. */
  _voices(pool, max, name, L, dt, f) {
    const want = L.slice(0, max); for (const v of pool) if (v.id && !want.some(q => q.o === v.id)) { v.id = null; v.g.gain.setTargetAtTime(0, this.s.ctx.currentTime, .12); } for (const q of want) { let v = pool.find(a => a.id === q.o); if (!v) { v = pool.find(a => !a.id); if (!v && pool.length < max) { v = this._loop(name, 1); if (v) pool.push(v); } if (!v) continue; v.id = q.o; v.d = q.d; v.fresh = 1; } const near = dt > 0 ? clamp((v.d - q.d) / dt, -420, 420) : 0; v.c = damp(v.fresh ? 0 : v.c, near, 8, dt); v.d = q.d; f(v, q, clamp(520 / (520 - v.c), .62, 1.75)); }
  }
  update(dt, air, cam) {
    const S = this.s; if (!S.ctx || S.ctx.state !== 'running') return; if (this.c !== S.ctx) { this.c = S.ctx; this.own = {}; this.ext = []; this.mis = []; } const p = air.me, fly = air.flying && !air.over && p.st !== 'gone', bad = p.st === 'doomed', sp = sat((p.sp - 90) / 170);
    if (fly && p.on !== this.lit) { this.lit = p.on; if (p.on) S.play('abon', { v: .8 }); } const wob = bad ? 1 + .06 * Math.sin(air.t * 23) + .05 * Math.sin(air.t * 7.3) : 1;
    this._own('jetroar', fly ? .30 + p.burn * .22 : 0, (.82 + p.thr * .22 + (p.on ? .1 : 0)) * wob); this._own('jetwhine', fly ? .11 + p.thr * .09 : 0, (.72 + p.thr * .42 + (p.on ? .12 : 0)) * wob * (bad ? .82 : 1)); this._own('jetwind', fly ? .05 + sp * sp * .26 + Math.min(.12, (Math.abs(p.ry) + Math.abs(p.rp)) * .08) : 0, .8 + sp * .4); this._own('jetburn', fly && (p.on || bad) ? .42 : 0, bad ? .8 : 1, p.on ? .05 : .2);
    const J = []; for (const j of air.jets) { const d = Math.hypot(j.x - cam.x, j.y - cam.y, j.z - cam.z); if (d < 700) J.push({ o: j, d: d * (j.st === 'dying' ? .6 : 1) }); } J.sort((a, b) => a.d - b.d); this._voices(this.ext, JETS, 'jetext', J, dt, (v, q, dop) => { const j = q.o, die = j.st === 'dying', d = q.d; this._put(v, j.x, j.y, j.z, (die ? 1.25 : .85) * Math.min(1, (55 / d) ** 1.05) * sat((700 - d) / 160), dop * (die ? 1.35 - Math.min(.5, .16 * (4 - (j.dt || 0))) : .8 + (j.burn || 0) * .25), 11000 * Math.exp(-d / 300)); });
    const M = []; let hot = 1e9; for (const m of air.msls) { const d = Math.hypot(m.x - cam.x, m.y - cam.y, m.z - cam.z); if (d < 600) M.push({ o: m, d }); if (m.j === p && fly) hot = Math.min(hot, d); } M.sort((a, b) => a.d - b.d); this._voices(this.mis, MSLS, 'mslloop', M, dt, (v, q, dop) => { const m = q.o; this._put(v, m.x, m.y, m.z, 1.0 * Math.min(1, (45 / q.d) ** 1.05) * sat((600 - q.d) / 120), dop, 14000 * Math.exp(-q.d / 280)); });
    this.beep -= dt; this.hot = hot; if (hot < 1e8 && this.beep <= 0) { this.beep = clamp(hot / 1300, .085, .4); S.play('rwr', { v: .62 }); }
  }
  /** Somebody else's cannon. */
  gun(j, near) { if (near < 560 && this.s.once('jg', near < 160 ? .045 : .075)) this.s.at('jgun' + (R() * 3 | 0), j.x, j.y, j.z, { v: .95, ref: 75, max: 560, dull: 230, r: .74 + R() * .16, hr: false, thru: true }); }
  flak(x, y, z) { this.s.at(R() < .5 ? 'jfar0' : 'jfar1', x, y, z, { v: .9, r: .9 + R() * .3, ref: 130, max: 950, dull: 380, hr: false, thru: true }); }
  boom(x, y, z, k) { const L = this.s.L, d = Math.hypot(x - L.x, y - L.y, z - L.z), o = { ref: 100 * k, max: 1500, dull: 480, hr: false, thru: true, d: Math.min(.7, d / 900), echo: .8 }; if (d < 420) this.s.at('jboom' + (R() * 3 | 0), x, y, z, { ...o, v: 1.25, r: .85 + R() * .3 }); if (d > 170) this.s.at(R() < .5 ? 'jfar0' : 'jfar1', x, y, z, { ...o, v: 1.1, ref: 190, r: .8 + R() * .3 }); }
  /** A wreck meets the ground. */
  crash(x, y, z) { this.boom(x, y, z, 1.25); const L = this.s.L, d = Math.hypot(x - L.x, y - L.y, z - L.z); if (d < 700) this.s.at('crash', x, y, z, { v: 1.3, ref: 110, max: 800, dull: 420, hr: false, thru: true, d: .08 + Math.min(.7, d / 900), r: .85 + R() * .25 }); }
  end() { for (const v of [...Object.values(this.own), ...this.ext, ...this.mis]) if (v) { try { v.g.gain.setTargetAtTime(0, this.s.ctx.currentTime, .08); v.s.stop(this.s.ctx.currentTime + .6); } catch { /* already stopped */ } } this.own = {}; this.ext = []; this.mis = []; }
}
