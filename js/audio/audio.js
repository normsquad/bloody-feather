// Plays sounds: flat ones for the interface and your own gun, and placed ones that pan around your head, fade and dull with
// distance, lose their edge behind walls and echo differently indoors.
import { clamp, damp, sat } from '../util.js';
const MAX = 60;
/** Echoes only play at the exact rate of the sound card (44100 on some computers, 48000 on most), so they are converted first. */
function rate(a, from, to) { if (from === to) return a; const n = Math.max(1, Math.round(a.length * to / from)), o = new Float32Array(n), k = from / to; for (let i = 0; i < n; i++) { const x = i * k, j = Math.min(a.length - 1, x | 0), f = x - j; o[i] = a[j] + ((a[j + 1] ?? 0) - a[j]) * f; } return o; }
export class Sound {
  constructor() {
    this.vol = { master: .8, sfx: 1, music: .55, ui: .8 }; this.raw = new Map(); this.buf = new Map(); this.ctx = null; this.live = 0; this.loops = {}; this.L = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0 }; this.inside = 0; this.clear = null; this.last = new Map(); this.want = {}; this.ready = false; this.muted = false; this.ir = {}; this.beat = [0, 0];
    try { const w = this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => this._got(e.data); w.onerror = () => this._slow(); } catch { this._slow(); }
  }
  /** Without workers, compute the sounds here in small slices instead. */
  async _slow() { if (this.slow || this.ready) return; this.slow = true; try { const { SOUNDS, SR, impulse } = await import('./synth.js'), M = await import('./music.js'); for (const k in SOUNDS) { if (!this.raw.has(k) && !this.buf.has(k)) this._got([k, SOUNDS[k](), null, SR]); await new Promise(r => setTimeout(r, 4)); } const [l, r] = impulse(1.5, .34, .55); this._got(['ir_out', l, r, SR]); for (const k in M.LOOPS) { const o = M.LOOPS[k](); this._got([k, o.l, o.r || null, o.sr]); await new Promise(q => setTimeout(q, 4)); } this._got(['done']); } catch { /* the game plays on silently */ } }
  _got([k, l, r, sr]) { if (k === 'done') { this.ready = true; return; } if (this.ctx && this.master) this._make(k, l, r, sr); else this.raw.set(k, [l, r, sr]); }
  /** Sounds only some arenas use, made the first time they are asked for. */
  need(names) { this.asked = this.asked || new Set(); const L = names.filter(k => !this.asked.has(k)); if (!L.length) return; for (const k of L) this.asked.add(k); if (this.w && !this.slow) this.w.postMessage(L); else this._more(L); }
  async _more(L) { try { const { WILD, WILD_LOOPS } = await import('./wild.js'); for (const k of L) { await new Promise(r => setTimeout(r, 30)); if (WILD[k]) this._got([k, WILD[k](), null, 44100]); else if (WILD_LOOPS[k]) { const o = WILD_LOOPS[k](); this._got([k, o.l, o.r || null, o.sr]); } } } catch { /* the arena stays a little quieter */ } }
  /** One bad sound must never take the others down with it. */
  _make(k, l, r, sr) { try { if (k === 'ir_out' || k === 'ir_in') { this.ir[k] = [l, r, sr]; this._echo(k); return; } const b = this.ctx.createBuffer(r ? 2 : 1, l.length, sr); b.copyToChannel(l, 0); if (r) b.copyToChannel(r, 1); this.buf.set(k, b); if (this.want[k]) this._loop(k); } catch (e) { this.err = e; } }
  _echo(k) { const [l, r, sr] = this.ir[k], c = this.ctx, a = rate(l, sr, c.sampleRate), z = rate(r, sr, c.sampleRate), b = c.createBuffer(2, a.length, c.sampleRate); b.copyToChannel(a, 0); b.copyToChannel(z, 1); (k === 'ir_out' ? this.rvO : this.rvI).buffer = b; }
  /** Browsers only allow sound after a click or key press, so this is called from one. */
  unlock() { if (this.ctx && this.ctx.state === 'closed') this._drop(); if (!this.ctx) this._open(); const c = this.ctx; if (c && c.state !== 'running') c.resume().catch(() => {}); }
  /** Forget a sound output that died (headphones pulled, driver restarted) but keep the sounds; the next click opens a new one. */
  _drop() { const c = this.ctx; this.ctx = this.master = null; this.loops = {}; this.live = 0; this.li = this.lw = this.lf = undefined; try { if (c && c.state !== 'closed') c.close(); } catch { /* already gone */ } }
  /** Once a second: is the sound clock really moving? Some computers say "running" but never play a thing. */
  _watch(dt) { this.wt = (this.wt || 0) + dt; if (this.wt < 1) return; this.wt = 0; const c = this.ctx; if (!c || document.hidden) return; if (c.state !== 'running') { if (navigator.userActivation && navigator.userActivation.hasBeenActive) c.resume().catch(() => {}); this.dead = 0; return; } this.dead = c.currentTime === this.beat[0] ? (this.dead || 0) + 1 : 0; this.beat[0] = c.currentTime; if (this.dead >= 3) { this.dead = 0; this._drop(); this.unlock(); } }
  _open() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let c; try { c = this.ctx = new AC({ latencyHint: 'interactive' }); } catch { try { c = this.ctx = new AC(); } catch { return; } }
    const g = v => { const n = c.createGain(); n.gain.value = v; return n; }; this.master = g(0); const mix = g(.8), lim = c.createDynamicsCompressor(); lim.threshold.value = -13; lim.knee.value = 8; lim.ratio.value = 7; lim.attack.value = .002; lim.release.value = .14; mix.connect(lim); lim.connect(this.master); this.master.connect(c.destination);
    this.sfx = g(1); this.world = g(1); this.ui = g(1); this.mus = g(0); this.amb = g(1); this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 20000; this.world.connect(this.duck); this.duck.connect(this.sfx); for (const n of [this.sfx, this.ui, this.mus, this.amb]) n.connect(mix);
    this.send = g(.30); this.rvO = c.createConvolver(); this.rvI = c.createConvolver(); this.gO = g(1); this.gI = g(0); this.send.connect(this.rvO); this.send.connect(this.rvI); this.rvO.connect(this.gO); this.rvI.connect(this.gI); this.gO.connect(this.duck); this.gI.connect(this.duck);
    this.levels(); for (const k in this.ir) try { this._echo(k); } catch (e) { this.err = e; } for (const [k, v] of this.raw) this._make(k, ...v); this.raw.clear(); for (const k in this.want) if (this.want[k]) this._loop(k); this.mus.gain.setTargetAtTime((this.music || 0) * this.vol.music ** 1.4, c.currentTime, .4);
  }
  levels(v) { if (v) Object.assign(this.vol, v); if (!this.ctx) return; const t = this.ctx.currentTime, V = this.vol, s = (n, x) => n.gain.setTargetAtTime(x, t, .04); s(this.master, this.muted ? 0 : V.master ** 1.6 * .82); s(this.sfx, V.sfx); s(this.ui, V.ui); s(this.amb, V.sfx * .55); s(this.mus, (this.music || 0) * V.music ** 1.4); }
  mute(m) { if (this.muted !== m) { this.muted = m; this.levels(); } }

  /** Flat sound. o: { v volume, r pitch, pan, d delay, ui }. */
  play(k, o = {}) {
    const b = this.buf.get(k), c = this.ctx; if (!b || !c || c.state !== 'running' || this.live > MAX + 14) return null; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = o.r || 1; g.gain.value = o.v ?? 1; s.connect(g); let n = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); n = p; } n.connect(o.ui ? this.ui : this.sfx); if (o.echo) { const e = c.createGain(); e.gain.value = o.echo; n.connect(e); e.connect(this.send); } this._go(s, o.d); return { s, g };
  }
  _go(s, d) { this.live++; s.onended = () => { this.live--; s.disconnect(); }; s.start(d ? this.ctx.currentTime + d : 0); }
  /** Sound at a point. o: { v, r, ref full volume within this many metres, max silent beyond, dull how far away the edge is lost, hr use head filtering, thru ignore walls }. */
  at(k, x, y, z, o = {}) {
    const b = this.buf.get(k), c = this.ctx, L = this.L; if (!b || !c || c.state !== 'running') return null; const dx = x - L.x, dy = y - L.y, dz = z - L.z, d = Math.hypot(dx, dy, dz), ref = o.ref || 3, max = o.max || 45; if (d > max) return null; let v = (o.v ?? 1) * (d <= ref ? 1 : (ref / d) ** 1.15) * sat((max - d) / (max * .25)); let f = 20000 * Math.exp(-d / (o.dull || 62));
    if (!o.thru && this.clear && d > 1.2 && !this.clear(L.x, L.y, L.z, x, y, z)) { v *= .52; f = Math.min(f, 1500); } if (v < .006 || this.live > MAX && v < .12 || this.live > MAX + 14) return null;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = o.r || 1; g.gain.value = v; let n = s; if (f < 15000) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = f; q.Q.value = .4; n.connect(q); n = q; } n.connect(g);
    const p = c.createPanner(); p.panningModel = o.hr === false || this.live > 26 ? 'equalpower' : 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; const r = (dx * L.rx + dz * L.rz), w = -(dx * L.fx + dz * L.fz), m = Math.max(d, .35), near = d < .6 ? .3 : 1; if (p.positionX) { p.positionX.value = r / m * near; p.positionY.value = dy / m; p.positionZ.value = w / m - (near < 1 ? .5 : 0); } else p.setPosition(r / m, dy / m, w / m); g.connect(p); p.connect(this.world); const e = c.createGain(); e.gain.value = (o.echo ?? .5) * (1 + Math.min(1.4, d / 22)); g.connect(e); e.connect(this.send); this._go(s, o.d); return { s, g, p };
  }
  /** Skip a sound if the same one just played. */
  once(k, gap) { const t = performance.now(), q = this.last.get(k) || -1e9; if (t - q < gap * 1000) return false; this.last.set(k, t); return true; }

  // ---- loops: music, open air, canal, guns on the horizon, heartbeat
  _loop(k) { if (this.loops[k] || !this.buf.has(k)) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf.get(k); s.loop = true; g.gain.value = 0; s.connect(g); let p = null; if (k === 'water') { p = c.createStereoPanner(); g.connect(p); p.connect(this.amb); } else g.connect(k === 'music' || k === 'under' ? this.mus : k === 'heart' ? this.sfx : this.amb); s.start(0, k === 'music' || k === 'under' ? 0 : Math.random() * 2); this.loops[k] = { s, g, p }; const v = this.want[k]; if (v > 0) { this.loops[k].v = v; g.gain.setTargetAtTime(v, c.currentTime, .25); } }
  _lv(k, v, tc = .25) { this.want[k] = v; if (!this.ctx) return; if (v > 0) this._loop(k); const l = this.loops[k]; if (l && Math.abs((l.v ?? -1) - v) > .004) { l.v = v; l.g.gain.setTargetAtTime(v, this.ctx.currentTime, tc); } }
/** Volume and piece: 'music' in the menus, 'under' in matches. */
  /** Pull the music back for a moment so that something else can be heard. */
  hush(sec) { if (!this.ctx || !this.mus) return; const g = this.mus.gain, t = this.ctx.currentTime, v = (this.music || 0) * this.vol.music ** 1.4; g.cancelScheduledValues(t); g.setTargetAtTime(v * .28, t, .06); g.setTargetAtTime(v, t + sec, .8); }
  setMusic(v, k = 'music') { if (v === this.music && k === this.piece) return; this.music = v; this.piece = k; for (const q of ['music', 'under']) this._lv(q, q === k && v > 0 ? 1 : this.loops[q] ? .0001 : 0, 1.1); if (this.ctx) this.mus.gain.setTargetAtTime(v * this.vol.music ** 1.4, this.ctx.currentTime, .7); }

  /** Once a frame: where the ears are, and how enclosed that spot is. */
  update(dt, cam, o = {}) {
    const L = this.L; L.x = cam.x; L.y = cam.y; L.z = cam.z; L.fx = -Math.sin(cam.yaw); L.fz = -Math.cos(cam.yaw); L.rx = Math.cos(cam.yaw); L.rz = -Math.sin(cam.yaw); this._watch(dt); if (!this.ctx) return; this.inside = damp(this.inside, o.inside ? 1 : 0, 3, dt); const t = this.ctx.currentTime;
    if (Math.abs(this.inside - (this.li ?? -1)) > .03) { this.li = this.inside; this.gO.gain.setTargetAtTime(1 - this.inside * .8, t, .1); this.gI.gain.setTargetAtTime(this.inside * 1.5, t, .1); }
    const world = o.world ?? 1; if (world !== this.lw) { this.lw = world; this.world.gain.setTargetAtTime(world < 1 ? .16 : 1, t, .25); } this._lv('air', world * (1 - this.inside * .65) * .55 * (o.air ?? 1)); if (o.front !== undefined) this._lv('front', world * o.front); this._lv('gale', o.gale ? world * o.gale * (1 - this.inside * .45) : 0); const cx = clamp(L.x, -5.2, 5.2), cd = Math.hypot(L.x - cx, L.y + 1); this._lv('water', o.water ? world * .55 / (1 + (cd / 4) ** 2) : 0); if (this.loops.water) this.loops.water.p.pan.setTargetAtTime(cd > .5 ? clamp((cx - L.x) / cd * L.rx, -.8, .8) : 0, t, .1);
    this._lv('heart', o.low > 0 ? .5 + o.low * .5 : 0, .12); const f = o.muffle > 0 ? 20000 * Math.exp(-o.muffle * 3.2) : 20000; if (Math.abs(f - (this.lf ?? 0)) > 60) { this.lf = f; this.duck.frequency.setTargetAtTime(f, t, .06); }
  }
}
