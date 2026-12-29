// Turns the match into picture and sound: poses everybody, runs the camera and the first-person arms, and answers every
// event from the simulation with effects and audio.
import { THREE, G } from './render/shared.js';
import { FX } from './render/fx.js';
import { ViewModel } from './render/viewmodel.js';
import { model } from './render/models.js';
import { Brew } from './render/brew.js';
import { Character, bodyMaterial, paint, birdTick, birdNeed, setBrew, spares } from './render/character.js';
import { gunMaterial, STUDIO } from './render/gunmat.js';
import { Probes } from './render/probes.js';
import { Jets } from './render/jets.js';
import { Things, lethalMat } from './render/lethal.js';
import { Fields } from './render/fields.js';
import { Sea } from './render/sea.js';
import { gearEvent, gearFrame, abilityFx } from './viewgear.js';
import { WEAPONS } from './data/weapons.js';
import { DEFAULT_LOOK, CHICKENS, skinOf, dressOf } from './data/chickens.js';
import { lin } from './render/chicken.js';
import { DT } from './game/sim.js';
import { KINDS } from './world/builder.js';
import { dips, bushOf } from './world/spots.js';
import { Mountain } from './render/volcano.js';
import { Journey } from './render/journey.js';
import { Legion } from './render/legion.js';
import { Nature } from './audio/nature.js';
import { clamp, damp, dirFrom, lerp, sat, smooth, wrapPi, DEG, PI } from './util.js';

const RED = [1, .06, .09], BLUE = [.03, .25, 1], FC = new Map(), fcol = a => { const k = skinOf(a.look); let c = FC.get(k); if (!c) FC.set(k, c = lin(CHICKENS[k].c[0]).map(v => Math.min(.8, v + .01))); return c; };
const hash = id => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const V = new THREE.Vector3(), D = { x: 0, y: 0, z: 0 }, FR = new THREE.Frustum(), SP = new THREE.Sphere(new THREE.Vector3(), 1.5);

export class View {
  constructor(stage, sound) {
    this.brew = new Brew(stage.P); setBrew(this.brew);
    this.S = stage; this.P = stage.P; this.snd = sound; this.fx = new FX(stage.P, stage.world); this.things = new Things(stage.P.scene, { value: STUDIO }); this.fields = new Fields(stage.P.scene); this.nat = new Nature(sound); this.bodies = []; this.vm = new ViewModel(stage.P); this.chars = new Map(); this.sim = null; this.me = null; this.mode = 'menu'; this.P.cam.rotation.order = 'YXZ';
    this.opt = { fov: 78, bob: 1, shake: 1, lines: 1 }; this.fov = 78; this.roll = 0; this.dip = { x: 0, v: 0 }; this.tr = 0; this.tm = 0; this.dash = 0; this.lines = 0; this.hurt = 0; this.heal = 0; this.ab = 0; this.white = 0; this.dark = 0; this.cam = { x: 0, y: 4, z: 0, yaw: 0, pitch: 0 }; this.sh = Probes.make(); this.vm.setProbe(this.sh); this.tick = 0; this.lite = 0; this.zoom = 1; this.inT = 0; this.shotI = 0; this.shotK = 0; this.legs = null; this.slideSnd = null; this.spec = null; this.step = new Map(); this.t = 0;
    this.fx.gate = (k, own) => this.want(k, own); sound.clear = (a, b, c, d, e, f) => this.B.clear(a, b, c, d, e, f); this.fx.onShell = p => sound.at(p.big ? 'hull' : Math.random() < .5 ? 'casing0' : 'casing1', p.x, p.y, p.z, { v: .5, ref: 1.6, max: 9, hr: false }); this.fx.onDrop = d => sound.at('clang', d.x, d.y, d.z, { v: .22, ref: 2, max: 16, r: .7 + Math.random() * .2, hr: false }); this.fx.onRing = p => { if (sound.once('ring', .05)) sound.at(Math.random() < .5 ? 'tink0' : 'tink1', p.x, p.y, p.z, { v: .5, ref: 3, max: 22, r: .92 + Math.random() * .2, hr: false }); };
  }
  /** What stops a look, a step or a falling thing right now: the map, plus whatever the mode has put on it. */
  get B() { return this.sim && this.sim.W.bvh || this.S.bvh; }
  attach(sim) { this.sim = sim; this.fx.W = this.fx.blood.W = sim.W; this.fields.attach(sim, this.S.probes); for (const c of this.chars.values()) c.dispose(); this.chars.clear(); this.step.clear(); this._bury(); this.fx.clear(); this.fx.setFlags(sim.flags); if (this.legion) { this.legion.dispose(); this.legion = null; } this.fx.blood.gore(sim.rules && sim.rules.think ? 1 : 0); if (sim.rules && sim.rules.think) { this.legion = new Legion(this); this.legion._air(); } }
  /** The stage has moved to another arena. */
  arena() { if (this.sea) { this.sea.dispose(); this.sea = null; } if (this.S.W.fleet) this.sea = new Sea(this); if (this.land) { this.land.dispose(); this.land = null; } const LK = { volcano: Mountain, train: Journey }[this.S.env.hazard]; if (LK) this.land = new LK(this); this.fx.arena(this.S.world); { const W = this.S.world; this.nat.arena(this.S.env, W.noises); const n = []; if (W.panes) n.push('glass0', 'glass1', 'glass2'); if (W.hide) n.push('rustle0', 'rustle1', 'rustle2'); if (n.length) this.snd.need(n); } this.shotI = this.shotK = 0; this._bury(); }
  /** Aerial Assault begins or ends. */
  airIn() { if (!this.jets) { this.jets = new Jets(this.P, [...(this.S.map.fires || []).filter(f => f.far), ...[[-150, 60], [140, -40], [30, 210], [-60, -230], [310, -60], [-300, 40]].map(([x, z]) => ({ x, z, y: this.S.map.height ? this.S.map.height(x, z) : 0, k: .8 }))]); this.jets.warm(); } this.jets.tr.clear(); this.hurt = this.white = this.tr = 0; this.fov = this.opt.fov; this.cut = 0; }
  airOut() { if (this.jets) { this.jets.dispose(); this.jets = null; } G.uFogK.value.set(...this.S.env.fog.k); }
  _bury() { for (const c of this.bodies) c.dispose(); this.bodies.length = 0; }

  _skin(k, own) { return [own ? k + ':v' : k, () => gunMaterial(k, own), model('warden').low]; }
  /** Build the shaders a set of weapon skins needs ahead of time, so nothing stutters when they first appear. */
  warm(skins, own = []) { return Promise.all([...skins.map(s => this.brew.need(...this._skin(s, false))), ...own.map(s => this.brew.need(...this._skin(s, true)))]); }
  /** Skins wanted in the middle of a match: true once ready, plain metal until then. */
  want(k, own, first) { return this.brew.ask(...this._skin(k, !!own), first); }
  ready(skin) { return this.brew.has(skin); }
  /** Called from time to time behind the menu: gets your own loadout ready as soon as its finishes are. */
  ahead(load, look) { const k = look + load.guns.map(g => g + (load.skins[g] || '') + ((load.mods || {})[g] || '')).join(); if (this.own === k) return; if (Object.values(load.skins).filter(s => s && s !== 'stock' && !this.want(s, true)).length) return; this.own = k; this.vm.setLook(look); this.vm.prime(this.P, load); }
  /** Compile everything a match can put on screen during the loading picture: birds, outlines, shadows, effects, grenades. */
  async prime(look) { const P = this.P, m = Object.keys(P).filter(k => /^m[A-Z]/.test(k) && P[k] && P[k].isMaterial).map(k => P[k]), d = dressOf(look); await Promise.all([this.brew.all([P.scene, P.casters, P.statics], [...m, ...spares(), lethalMat({ value: STUDIO })]), birdNeed(d), this.warm(['stock'], ['stock'])]); this.brew.wide = 1; this.brew.rest = 60; birdNeed(d, true); }

  // ------------------------------------------------------------------------------------------------------------ people
  char(a) {
    let c = this.chars.get(a.id); if (c) return c; const look = Array.isArray(a.look) ? a.look : DEFAULT_LOOK; c = new Character(look, 1 + hash(a.id) % 98, { soon: true }); c.eyeT = Math.random() * .1; c.seenT = 0; c.num = 1 + hash(a.id) % 98; c.sh = Probes.make(); c.mat.uniforms.uSH = c.sh; c.first = true; c.ground = (x, y, z) => { const h = this.B.ray(x, y + .5, z, 0, -1, 0, 1); return h ? h.y : y; }; c.r = Object.create(a); c.flash = 0; this.P.scene.add(c.group); this.P.casters.add(c.casters); this.chars.set(a.id, c); return c;
  }
  drop(id) { const c = this.chars.get(id); if (c) { c.dispose(); this.chars.delete(id); } this.step.delete(id); }
  /** Remember where everyone is before the next simulation step, so frames in between can be blended. */
  before() { for (const a of this.sim.actors.values()) { a.px = a.x; a.py = a.y; a.pz = a.z; a.pe = a.eye + a.step; a.pd = a.dist; a.pa = a.ads; } }

  // ------------------------------------------------------------------------------------------------------------ events
  shake(v) { this.tr = Math.min(1, this.tr + v * this.opt.shake); }
  event(e) {
    const s = this.snd, fx = this.fx, me = this.me, a = e.a, own = a && a === me && this.mode === 'play', R = () => .96 + Math.random() * .08, pick = (k, n) => k + (Math.random() * n | 0);
    if (e.t === 'erupt' || e.t === 'burn') { if (this.land) this.land.event(e, own); return; } if (this.legion && this.legion.event(e, own)) return; if (e.t === 'ship') { if (this.sea) this.sea.event(e, own); return; } if (gearEvent(this, e, own) || this._field(e, own)) return; switch (e.t) {
      case 'left': this.drop(a.id); break;
      case 'round': this._bury(); fx.clear(); fx.setFlags(this.sim.flags); fx.W = fx.blood.W = this.sim.W; if (this.S.W && this.S.W.glass) this.S.W.glass.reset(); this.fields.attach(this.sim, this.S.probes); break;
      case 'spawn': { const c = this.char(a); c.s.bodyYaw = null; c.first = true; c.flash = 0; if (a.sick) { const i = this.bodies.findIndex(b => b.aid === a.id); if (i >= 0) { this.bodies[i].dispose(); this.bodies.splice(i, 1); } } if (a === me) s.play('respawn', { v: .5 }); else s.at('respawn', a.x, a.y + 1, a.z, { v: .3, ref: 3, max: 16 }); break; }
      case 'move': this._move(e, own); break;
      case 'splash': if (this.sea) { if (a.wet) this.sea.geyser(a.x, a.y + 1.2, a.z, .5); } else fx.splash(a.x, a.z, 1, a.wy); own ? s.play('splash', { v: .6, r: R() }) : s.at('splash', a.x, a.y, a.z, { v: .8, ref: 4, max: 34, r: R() }); break;
      case 'pad': fx.column(a.x, a.y, a.z); own ? s.play('pad', { v: .55 }) : s.at('pad', a.x, a.y, a.z, { v: .8, ref: 4, max: 34 }); if (own) this.dash = Math.max(this.dash, .8); break;
      case 'shot': this._shot(e, own); break;
      case 'hit': {
        const c = this.chars.get(e.on.id), by = e.by; if (e.on === me && this.mode === 'play') break; const dx = e.on.x - by.x, dz = e.on.z - by.z, d = Math.hypot(dx, dz) || 1; if (!e.dot) fx.feathers(e.x, e.y, e.z, dx / d, dz / d, fcol(e.on), e.head ? 6 : 3); if (c) { c.hx = e.x - e.on.x; c.hy = e.y - e.on.y; c.hz = e.z - e.on.z; c.ht = this.t; }
        if (by === me && e.dot) { if (c) c.flash = Math.max(c.flash, .5); if (s.once('dot', .12)) s.play('hit0', { v: .5, r: 1.3 }); break; } if (by === me) { if (c) { c.flash = 1; c.red = 1; } if (e.crit) s.play('crit', { v: .62, r: R() }); if (e.head) s.play('head', { v: .72 }); else if (!e.crit) s.play(pick('hit', 2), { v: 1.15, r: R(), d: .016 }); } break; }
      case 'took': if (e.on === me) { const k = sat(e.dmg / 90); this.hurt = Math.min(1, this.hurt + (e.dot ? .14 : .30) + k * .6); this.shake(.18 + k * .35); s.play(pick('hurt', 2), { v: .5 + k * .35, r: R() }); this.kickR = (Math.random() < .5 ? -1 : 1) * (.012 + k * .03); } break;
      case 'kill': this._kill(e); break;
      case 'swing': own ? s.play(pick('swing', 2), { v: .45, r: e.id === 'axe' || e.id === 'sledge' ? .8 : R() }) : s.at(pick('swing', 2), a.x, a.y + 1.2, a.z, { v: .6, ref: 2, max: 16, r: R() }); break;
      case 'slash': { const v = e.on; own ? s.play('slash', { v: .75, r: R() }) : s.at('slash', v.x, v.y + 1, v.z, { v: .8, ref: 3, max: 24 }); if (own) this.shake(.2); break; }
      case 'clang': fx.impact(e, { cls: '' }); own ? s.play('clang', { v: .45, r: R() }) : s.at('clang', e.x, e.y, e.z, { v: .5, max: 18 }); if (own) this.shake(.14); break;
      case 'reload': if (!own && a !== me) { s.at('magout', a.x, a.y + 1.2, a.z, { v: .55, ref: 2, max: 14 }); s.at('magin', a.x, a.y + 1.2, a.z, { v: .6, ref: 2, max: 14, d: (a.reload ? a.reload.d : 2) * .55 }); } break;
      case 'shell': own ? s.play('shellin', { v: .55, r: R() }) : s.at('shellin', a.x, a.y + 1.2, a.z, { v: .5, ref: 2, max: 14 }); break;
      case 'spin': own ? s.play('spin', { v: .5 }) : s.at('spin', a.x, a.y + 1, a.z, { v: .5, ref: 2, max: 18 }); break;
      case 'dry': if (own) s.play('dry', { v: .7 }); break;
      case 'swap': case 'rung': if (own) { s.play('swap', { v: .55 }); this.vm.heat = 0; } break;
      case 'ability': this._ability(e, own); break;
      case 'fizzle': if (own) s.play('no', { v: .5, ui: 1 }); break;
      case 'glass': { const G = this.S.W.glass; if (G) G.smash(e.i, e.dx, e.dz, e.x, e.y, e.z, fx.q ? 1 : .5); if (s.once('glass', .05)) s.at(pick('glass', 3), e.x, e.y, e.z, { v: Math.min(1.1, .55 + e.big * .10), ref: 4, max: 46, r: (e.big > 5 ? .86 : 1.04) * R() }); if (own) this.shake(.05); break; }
      case 'barrierEnd': fx.wall(e.b, false); s.at('breakw', e.b.x, e.b.y + 1, e.b.z, { v: .8, ref: 5, max: 40 }); break;
      case 'emote': s.at('blip', a.x, a.y + 1.5, a.z, { v: .6, max: 20 }); break;
    }
  }
  /** Gates, points and bites. Returns true when the event was one of these. */
  _field(e, own) {
    const s = this.snd, R = () => .94 + Math.random() * .12, g = e.g; this.fields.event(e, this.fx); if (e.t === 'gate') {
      if (e.k === 'hit') { if (s.once('gate' + g.i, .07)) s.at('gate' + (Math.random() * 2 | 0), e.x, 1.2, e.z, { v: own ? .9 : .8, ref: 6, max: 60, r: R() }); if (own) this.shake(.16); } else if (e.k === 'fix') s.at('hammer', g.x, 1, g.z, { v: e.a === this.me ? .8 : .5, ref: 4, max: 34, r: R() }); else if (e.k === 'half') s.at('gatecrack', g.x, 1.2, g.z, { v: 1.1, ref: 9, max: 90, r: 1.2 }); else if (e.k === 'down') { s.at('gatecrack', g.x, 1.2, g.z, { v: 1.5, ref: 14, max: 140 }); const d = Math.hypot(g.x - this.cam.x, g.z - this.cam.z); this.shake(sat(1 - d / 24) * .6); } else if (e.k === 'up') s.at('clang', g.x, 1.2, g.z, { v: .9, ref: 6, max: 50, r: .7 }); return true; }
    if (e.t === 'turn') { const a = e.a; if (!e.first) s.at('screech' + (Math.random() * 2 | 0), a.x, a.y + 1, a.z, { v: .9, ref: 6, max: 60, r: R() }); return true; } return e.t === 'point' || e.t === 'sweep' || e.t === 'bite' || e.t === 'breach';
  }
  /** The infected are heard before they are seen. */
  _growl(dt) { if (!this.sim.rules || !this.sim.rules.gates) return; this.grT = (this.grT || 0) - dt; if (this.grT > 0) return; this.grT = .5 + Math.random() * .8; const c = this.cam, L = []; for (const a of this.sim.actors.values()) if (a.sick && a.alive && a !== this.me) { const d = Math.hypot(a.x - c.x, a.z - c.z); if (d < 42) L.push([d, a]); } if (!L.length) return; L.sort((p, q) => p[0] - q[0]); const a = L[Math.min(L.length - 1, Math.random() * Math.random() * 6 | 0)][1]; this.snd.at(a.tg && Math.random() < .5 ? 'screech' + (Math.random() * 2 | 0) : 'growl' + (Math.random() * 3 | 0), a.x, a.y + 1.2, a.z, { v: .8, ref: 4, max: 44, r: .85 + Math.random() * .3 }); }
  _move({ k, a }, own) {
    const s = this.snd, fx = this.fx, kind = a.wet ? 'water' : KINDS[a.mat] || 'stone', f = (n, v, o = {}) => own ? s.play(n, { v: v * .75, ...o }) : s.at(n, a.x, a.y + .2, a.z, { v, ref: 2.6, max: 24, ...o });
    if (k === 'slide') { if (own) { this.slideSnd = s.play('slide', { v: .62 }); this.vm.bump(.8); this.kickR = .012; } else f('slide', .8); fx.dust(a.x, a.y, a.z, 5, 1); }
    else if (k === 'slideEnd') { if (own && this.slideSnd && s.ctx) { this.slideSnd.g.gain.setTargetAtTime(0, s.ctx.currentTime, .06); this.slideSnd = null; } }
    else if (k === 'jump') f('jump', .5, { r: .95 + Math.random() * .1 }); else if (k === 'jump2') { f('jump2', .7); fx.dust(a.x, a.y, a.z, 6, 1); }
    else if (k === 'land') { f('st_' + (s.buf.has('st_' + kind + '0') ? kind : 'stone') + '1', .7); f('land', .6); if (own) { this.dip.v -= 1.0; this.vm.bump(1.3); } } else if (k === 'landHard') { f('landHard', .9); fx.dust(a.x, a.y, a.z, 10, 1.4); if (own) { this.dip.v -= 2.3; this.vm.bump(2.8); this.shake(.16); } }
  }
  _shot({ a, w, tr }, own) {
    const s = this.snd, fx = this.fx, c = this.chars.get(a.id), n = 'shot_' + w.sound + (Math.random() * 3 | 0), r = (w.rate || 1) * (a.tonic > 0 ? 1.06 : 1) * (.97 + Math.random() * .06), me = this.me; let mx, my, mz; dirFrom(a.yaw + a.ry, a.pitch + a.rp, D);
    if (own) { this.vm.shot(w); ({ x: mx, y: my, z: mz } = this.vm.muzzle); s.play(n, { v: w.scope ? .62 : w.pellets ? .60 : .50, r, echo: .22 }); if (!w.cycle && w.style !== 'revolver' && w.style !== 'break' && w.cls !== 'Crossbow') { const v = this.vm; fx.shell(v.eject.x, v.eject.y, v.eject.z, v.ejectDir, a.vx, a.vz, w); } if (this.vm.scoped < .5) fx.muzzle(mx, my, mz, D.x, D.y, D.z, w, true); this.shake(w.kick[0] * .035); }
    else {
      if (c && c.meta && c.group.visible) ({ x: mx, y: my, z: mz } = c.muzzle); else { mx = a.x + D.x * .7; my = a.y + a.eye - .15; mz = a.z + D.z * .7; } const d = Math.hypot(mx - this.cam.x, my - this.cam.y, mz - this.cam.z), k = sat((d - 12) / 26), foe = me && this.sim.foes(me, a); fx.muzzle(mx, my, mz, D.x, D.y, D.z, w, false);
      s.at(n, mx, my, mz, { v: (foe ? 1.15 : .72) * (1 - k * .75) * (w.quiet ? .55 : 1), r, ref: w.quiet ? 4 : 8, max: w.quiet ? 34 : 70, echo: .6 }); if (k > .1 && !w.quiet) s.at(Math.random() < .5 ? 'far0' : 'far1', mx, my, mz, { v: .75 * k, r: r * (w.slot === 1 || w.cls === 'SMG' ? 1.25 : 1), ref: 22, max: 130, hr: false, echo: .9, thru: true }); if (!w.cycle && d < 14 && w.style !== 'break' && w.cls !== 'Crossbow') fx.shell(mx - D.x * .4, my + .02, mz - D.z * .4, { x: -D.z, y: .5, z: D.x }, a.vx, a.vz, w);
      if (foe && this.mode === 'play') for (const t of tr) { const lx = t.x - mx, ly = t.y - my, lz = t.z - mz, L = lx * lx + ly * ly + lz * lz || 1, u = sat(((this.cam.x - mx) * lx + (this.cam.y - my) * ly + (this.cam.z - mz) * lz) / L), px = mx + lx * u, py = my + ly * u, pz = mz + lz * u; if (t.on !== me && u > .05 && u < .98 && Math.hypot(px - this.cam.x, py - this.cam.y, pz - this.cam.z) < 1.7 && s.once('whiz', .07)) { s.at('whiz', px, py, pz, { v: .8, ref: 1.5, max: 12, r: .9 + Math.random() * .3, thru: true }); break; } }
    }
    let snd = 0; tr.forEach((t, i) => {
      if (!w.pellets || i % 2 === 0) fx.tracer(mx, my, mz, t.x, t.y, t.z, w, !own && me && this.sim.foes(me, a)); if (t.b) { fx.wallHit(t.b, t.x, t.y, t.z); if (!snd++) s.at('zap', t.x, t.y, t.z, { v: .5, max: 30 }); return; } if (t.on || t.miss) return;
      { const q = dips(this.S.world, mx, my, mz, t.x, t.y, t.z); if (q) { fx.splash(q.x, q.z, .4, q.y); if (!snd++) s.at('st_water' + (Math.random() * 4 | 0), q.x, q.y, q.z, { v: .8, max: 26 }); return; } }
      fx.impact(t, w); if (!snd++ && s.once('imp', .03)) { const k = KINDS[t.mat]; s.at(k === 'metal' ? 'imp_metal' : k === 'wood' || k === 'leaf' ? 'imp_wood' : 'imp_stone', t.x, t.y, t.z, { v: .7, ref: 3, max: 34, r: .88 + Math.random() * .26, hr: false }); }
    });
  }
  /** Somebody died: the bird goes limp where it stands, bleeds, and its weapon falls. */
  _kill({ by, on, gun, blast, head, w }) {
    const s = this.snd, fx = this.fx, c = this.chars.get(on.id), me = this.me; let kx = 0, kz = 0, W = WEAPONS[w], p = blast ? 7 : W && W.pellets ? 4.6 : W && W.scope ? 4.4 : 2.6; if (by) { const dx = on.x - by.x, dz = on.z - by.z, d = Math.hypot(dx, dz) || 1; kx = dx / d; kz = dz / d; } const hit = c && this.t - (c.ht ?? -9) < .4, hy = head ? 1.55 : hit ? clamp(c.hy, .3, 1.7) : 1.05;
    if (c && (c.group.visible || on === me || Math.hypot(on.x - this.cam.x, on.z - this.cam.z) < 45) && c.muzzle) { this.chars.delete(on.id); c.scatter(kx * p, blast ? 4.2 : head ? 1.5 : .7, kz * p, on.vx, on.vy, on.vz, hy); c.flash = by === me ? .8 : 0; if (c.hull) c.hull.visible = false; if (c.ghull) c.ghull.visible = false; c.col0 = fcol(on); c.aid = on.id; this.bodies.push(c); if (this.legion) c.detail(1); while (this.bodies.length > (fx.q > 1 ? 12 : fx.q ? 8 : 4) * (this.legion ? 2.5 : 1)) this.bodies.shift().dispose(); const far = Math.hypot(on.x - this.cam.x, on.z - this.cam.z); if (far < 55) { fx.blood.burst(on.x + (hit ? c.hx : 0), on.y + hy, on.z + (hit ? c.hz : 0), kx, .12, kz, (blast ? 1.5 : head || W && W.pellets ? 1.2 : 1) * (far > 28 ? .5 : 1) * (this.legion ? 1.7 : 1)); fx.feathers(on.x, on.y + hy, on.z, kx, kz, c.col0, blast ? 26 : 14); s.at('splat', on.x, on.y + 1, on.z, { v: .7, ref: 3, max: 26, r: .9 + Math.random() * .2 }); } }
    if (gun && WEAPONS[gun.id].mag && !this.legion && !this.sim.mode.ladder && !this.sim.mode.only) fx.drop(gun.id, gun.skin, on.x, on.y, on.z, kx * 1.4 + on.vx * .3, kz * 1.4 + on.vz * .3, gun.mods);
    if (this.legion) this.legion.gore(on, kx, kz, hy, blast, Math.hypot(on.x - this.cam.x, on.z - this.cam.z));
    { const C = this.S.W.crowd; if (C) { C.uCheer.value = Math.min(1, C.uCheer.value + (by === me || on === me ? .9 : .35)); if (s.once('cheer', by === me ? 1.2 : 5)) s.play('cheer' + (Math.random() * 2 | 0), { v: by === me ? .34 : .16, r: .94 + Math.random() * .1 }); } }
    if (on === me) { s.play('death', { v: .7 }); this.shake(.7); this.killer = by; this.deadAt = { x: on.x, y: on.y, z: on.z }; } else s.at('death', on.x, on.y + 1, on.z, { v: by === me ? .7 : .45, ref: 4, max: 34, r: 1.25 });
  }
  _bodies(dt) {
    const S = this.S, F = { bvh: this.B, probes: S.probes, grav: S.world.grav }; for (let i = this.bodies.length - 1; i >= 0; i--) { const c = this.bodies[i], D = c.dead; if (!c.fall(dt, F)) { c.dispose(); this.bodies.splice(i, 1); continue; } SP.center.set(D.x, D.y + .2, D.z); c.group.visible = FR.intersectsSphere(SP); c.casters.visible = Math.hypot(D.x - this.cam.x, D.z - this.cam.z) < 30; c.flash = Math.max(0, c.flash - dt * 7); c.mat.uniforms.uFlash.value.w = c.flash * .8; c.lt = (c.lt || 0) - dt; if (c.lt <= 0) { c.lt = .12; S.probes.sample(D.x, D.y + .4, D.z, c.sh, .5); }
      if (D.hit > 0) { if (D.hit > 2.6) { this.snd.at('thud', D.x, D.y, D.z, { v: Math.min(.9, D.hit * .11), ref: 2.6, max: 22, r: .9 + Math.random() * .2 }); this.fx.dust(D.x, D.y - .1, D.z, 3, .7); } D.hit = 0; } if (!c.pool && D.t > .8 && (D.touch || D.sleep)) { c.pool = 1; this.fx.blood.under(D.x, D.y, D.z); } if (c.pool === 1 && D.t > 2.2 && D.sleep) { c.pool = 2; this.fx.blood.under(D.x, D.y, D.z); } }
  }
  _ability(e, own) {
    const { a, id } = e, s = this.snd, fx = this.fx, me = this.me, vis = !this.sim.mode.teams || !me || a === me || a.team === me.team; own ? s.play('a_' + id, { v: .62 }) : s.at('a_' + id, a.x, a.y + 1, a.z, { v: .85, ref: 5, max: 42 }); if (own) this.vm.cast();
    if (abilityFx(this, e, own)) return; if (id === 'gust') { const v = Math.hypot(a.vx, a.vz) || 1; fx.gust(a.x, a.y, a.z, a.vx / v, a.vz / v); if (own) this.dash = 1; } else if (id === 'uplift') { fx.column(e.x, e.y, e.z); if (own) this.dash = .7; } else if (id === 'tonic') { fx.rise(a.x, a.y, a.z, [.3, 2.4, .7], 16); if (own) this.heal = 1; }
    else if (id === 'barrier') fx.wall(e.b, true); else if (id === 'rewind') { for (const h of e.trail || []) fx.trail(h[0], h[1], h[2], [1.4, .7, 3], 2); fx.trail(e.fx ?? a.x, e.fy ?? a.y, e.fz ?? a.z, [1.4, .7, 3], 12); if (own) { this.ab = 1; this.white = .35; } }
    else if (id === 'ghost') fx.trail(a.x, a.y, a.z, [.5, 2, 2.6], 14); else if (id === 'shock') { fx.add({ x: a.x, y: a.y + .1, z: a.z, life: .5, s0: .6, s1: 7.6, ease: 1, r: .8, G: 2.6, b: 5.2, type: 10, a: 1 }); fx.add({ x: a.x, y: a.y + 1, z: a.z, life: .35, s0: .4, s1: 5, ease: 1, r: .6, G: 2, b: 4, type: 4, a: .8 }); fx.dust(a.x, a.y, a.z, 22, 4); fx.light(1, a.x, a.y + 1, a.z, 14, 1.2, 3.2, 6, .3); const d = Math.hypot(a.x - this.cam.x, a.z - this.cam.z); this.shake(own ? .45 : sat(1 - d / 12) * .5); } void vis;
  }

  // ------------------------------------------------------------------------------------------------------------- frame
  /** k: how far between the last two simulation steps this frame sits. o: { mode: play | dead | menu | spec, me, spec } */
  frame(dt, k, o) {
    if (this.stock && this.stock.length) model(...this.stock.pop()); // the guns of this match, one a frame, before somebody carries them into view
    const sim = this.sim, P = this.P, me = this.me = o.me, t = sim.time + (k - 1) * DT; this.t += dt; this.mode = o.mode; const play = o.mode === 'play' && me && me.alive; this.tm += dt; if (this.sea) this.sea.frame(dt, k, t);
    for (const a of sim.actors.values()) { const c = this.char(a), r = c.r; if (a.px === undefined || Math.abs(a.x - a.px) + Math.abs(a.y - a.py) + Math.abs(a.z - a.pz) > 3) { a.px = a.x; a.py = a.y; a.pz = a.z; a.pe = a.eye + a.step; } r.x = lerp(a.px, a.x, k); r.y = lerp(a.py, a.y, k); r.z = lerp(a.pz, a.z, k); r.dist = lerp(a.pd ?? a.dist, a.dist, k); r.ads = lerp(a.pa ?? a.ads, a.ads, k); r.camY = r.y + lerp(a.pe ?? a.eye, a.eye + a.step, k); if (a.warp) { a.warp = false; c.s.bodyYaw = null; } } if (this.legion) this.legion.pre(dt);
    const air = o.mode === 'menu' ? null : o.air; if (play) this._first(dt, this.chars.get(me.id).r, me); else if (!(air && air.cam(this.cam, dt, this))) this._other(dt, o); else { this.vm.scoped = 0; this.fv = undefined; this.zoom = 1; this.roll = 0; this.cut = 0; } this._camera(dt, play ? me : null);
    const pq = this.P.name; this.fx.q = pq === 'low' ? 0 : pq === 'medium' ? 1 : 2; this.fx.blood.q = pq === 'low' ? 1 : 2;
    this._people(dt, t, me, play); this._bodies(dt); if (o.mode !== 'menu') this._growl(dt); const busy = play && !this.legion && this.sim.rules && this.sim.rules.busy && this.sim.rules.busy(me); if (play && !busy) this._arms(dt, me, k); else { const H = busy && this.sea ? this.sea.hands(this.sim, me, this.P.cam.position) : null; if (H) { const c = this.chars.get(me.id); this.S.probes.sample(this.cam.x, this.cam.y, this.cam.z, this.sh, 1 - Math.exp(-9 * dt)); this.vm.setLook(Array.isArray(me.look) ? me.look : DEFAULT_LOOK, c.num); this.vm.visible = true; this.vm.crew(me, dt, this.P.cam.matrixWorld.elements, this.fov, this.P.w / this.P.h, H); } else this.vm.root.visible = false; if (this.legs) this.legs.visible = false; }
    if (this.land) this.land.frame(dt, sim, k); if (this.legion) this.legion.frame(dt, sim, k, G.uTime.value); if (this.jets) this._sky(dt, air); if (this.sea) this.sea.late(dt, k, me, play);
    const hooks = []; for (const a of sim.actors.values()) if (a.hook && a.alive) { const c = this.chars.get(a.id); if (a === me && play) { const m = this.cam; dirFrom(m.yaw, m.pitch, D); hooks.push({ x0: m.x + D.x * .5 - Math.cos(m.yaw) * .22, y0: m.y - .2 + D.y * .5, z0: m.z + D.z * .5 + Math.sin(m.yaw) * .22, x1: a.hook.x, y1: a.hook.y, z1: a.hook.z }); } else hooks.push({ x0: c.r.x, y0: c.r.y + 1.3, z0: c.r.z, x1: a.hook.x, y1: a.hook.y, z1: a.hook.z }); }
    for (const f of sim.flags) f.car = f.by != null ? sim.actors.get(f.by) : null; if (!(this.tick & 7)) this.fx.dress(play ? me : null); this.fx._tags(sim.tags, me ? me.team : 0, dt); this.fx.update(dt, me && me.alive && o.mode === 'play' ? me : null, me ? me.mods.magnet : 1, sim.orbs, hooks); if (this.things.root.parent) { gearFrame(this, dt); this.things.update(sim.orbs, sim.gear, sim.time); } this.fields.frame(dt, me); this._post(dt, me, play);
    this.inT -= dt; if (this.inT < 0) { this.inT = .2; const h = this.B.ray(this.cam.x, this.cam.y, this.cam.z, 0, 1, 0, 9); this.inside = !!h; } this.snd.update(dt, this.cam, { inside: this.inside, water: !!this.S.env.water, front: this.S.env.front || 0, gale: this.S.env.gale || 0, low: play && me.hp < 70 ? 1 - me.hp / 70 : 0, muffle: play && me.hp < 45 ? 1 - me.hp / 45 : o.mode === 'dead' ? .55 : 0, world: o.mode === 'menu' ? .55 : 1, air: this.S.env.amb ? this.S.env.amb.air ?? 1 : 1 }); this.nat.frame(dt, this.cam, o.mode === 'menu' ? .4 : 1, this.snd.inside); { const w = this.S.W, W = this.S.world; if (w && w.glass) w.glass.frame(dt, W.grav || 1); if (w && w.crowd) w.crowd.uCheer.value = Math.max(0, w.crowd.uCheer.value - dt * .28); this.hid = play && W.hide ? bushOf(W, me) : null; }
  }
  /** Jets, parachutes and cloud, and air that is clearer the higher you are. */
  _sky(dt, air) {
    const L = []; for (const a of this.sim.actors.values()) { const c = this.chars.get(a.id), on = a.alive && a.hang && a.hang.open; if (!on && !c.can) continue; c.can = damp(c.can || .02, on ? 1 : 0, on ? 5 : 7, dt); if (c.can < .03 && !on) { c.can = 0; continue; } if (a.alive) L.push([c.r.x, c.r.y - (on ? 0 : (1 - c.can) * 2.4), c.r.z, a.yaw, c.can, hash(a.id) % 7]); }
    this.jets.update(dt, air, this.cam, L); const k = this.S.env.fog.k, h = smooth(sat((this.cam.y - 14) / 90)); G.uFogK.value.set(lerp(k[0], 60, h), lerp(k[1], .00095, h), lerp(k[2], .86, h));
  }
  _first(dt, r, a) {
    const c = this.cam; c.x = r.x; c.y = r.camY + (this.stand = damp(this.stand || 0, a.st && a.st.k === 'gun' ? -.20 : a.st ? .10 : 0, 9, dt)); c.z = r.z; c.yaw = a.yaw + a.ry; c.pitch = clamp(a.pitch + a.rp, -1.56, 1.56); const side = a.vx * Math.cos(a.yaw) - a.vz * Math.sin(a.yaw), sp = Math.hypot(a.vx, a.vz), w = this.sim.wpn(a), z = lerp(1, w.zoom || 1.15, smooth(r.ads)); this.zoom = z; this.dash = Math.max(0, this.dash - dt * 2.6);
    let f = this.opt.fov + (a.sprint ? 5 : 0) + (a.sliding ? 9 : 0) + this.dash * 12 + (a.hook ? 9 : 0) + clamp((sp - 13) * .7, 0, 6); f = lerp(f, this.opt.fov, smooth(r.ads)); this.fv = damp(this.fv ?? f, f, 9, dt); this.fov = 2 * Math.atan(Math.tan(this.fv * DEG / 2) / z) / DEG;
    this.kickR = damp(this.kickR || 0, 0, 9, dt); this.roll = damp(this.roll, (a.sliding ? .065 : 0) - clamp(side / 9, -1, 1) * .016 * (1 - r.ads), 9, dt); const d = this.dip; for (let i = 0; i < 2; i++) { d.v += (-190 * d.x - 19 * d.v) * dt / 2; d.x += d.v * dt / 2; } const b = this.opt.bob * this.vm.lay * (1 - r.ads * .9); c.y += d.x * .55 + Math.cos(r.dist * 2.9) * -.016 * b; c.x += Math.cos(c.yaw) * Math.sin(r.dist * 1.45) * .012 * b; c.z -= Math.sin(c.yaw) * Math.sin(r.dist * 1.45) * .012 * b; c.roll = this.roll + this.kickR + (this.sea ? this.sea.lean || 0 : 0) + (this.land && this.land.v.sway || 0); c.pitch += d.x * .10;
    const want = (a.sliding ? .92 : a.sprint ? .34 : 0) + this.dash * .6 + (a.hook ? .7 : 0) + clamp((sp - 12) * .07, 0, .4) + clamp(-a.vy * .03 - .25, 0, .5); this.lines = damp(this.lines, Math.min(1, want) * (1 - r.ads), 8, dt);
  }
  /** Cameras for everything that is not first person: after dying, spectating, and drifting over the arena in the menu. */
  _other(dt, o) {
    const c = this.cam, B = this.B; this.lines = damp(this.lines, 0, 8, dt); this.fov = damp(this.fov, o.mode === 'menu' ? 58 : 68, 5, dt); this.roll = damp(this.roll, 0, 6, dt); c.roll = this.roll; this.vm.scoped = 0; this.fv = undefined; this.zoom = 1;
    const chase = (x, y, z, yaw, back, up, kk) => { const tx = x + Math.sin(yaw) * back, tz = z + Math.cos(yaw) * back, ty = y + up, hy = y + 1.5, dx = tx - x, dy = ty - hy, dz = tz - z, l = Math.hypot(dx, dy, dz), h = B.ray(x, hy, z, dx / l, dy / l, dz / l, l + .3), q = h ? Math.max(.35, h.d - .3) / l : 1; const nx = x + dx * q, ny = hy + dy * q, nz = z + dz * q; c.x = lerp(c.x, nx, kk); c.y = lerp(c.y, ny, kk); c.z = lerp(c.z, nz, kk); };
    if (o.mode === 'dead' && this.deadAt) { const d = this.deadAt, K = this.killer; let yaw = c.yaw; if (K && K.alive !== undefined && K !== this.me) yaw = Math.atan2(-(K.x - d.x), -(K.z - d.z)); chase(d.x, d.y, d.z, yaw, 4.6, 3.3, 1 - Math.exp(-4 * dt)); const ly = K && K !== this.me ? Math.atan2(K.y + 1.1 - c.y, Math.hypot(K.x - c.x, K.z - c.z)) * .55 - .20 : -.50; c.yaw += wrapPi(yaw - c.yaw) * (1 - Math.exp(-5 * dt)); c.pitch = damp(c.pitch, ly, 5, dt); }
    else if (o.mode === 'spec' && o.spec && (!o.spec.alive || !this.chars.get(o.spec.id)) && o.spec.st === undefined && this.specId === o.spec.id) { this.specId = o.spec.id; } // the one you watch is down: stay where it happened until they are back
    else if (o.mode === 'spec' && o.spec && this.chars.get(o.spec.id)) { const r = this.chars.get(o.spec.id).r, a = o.spec, j = this.specId !== a.id || Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z) > 14; this.specId = a.id; c.yaw += wrapPi(a.yaw - c.yaw) * (j ? 1 : 1 - Math.exp(-9 * dt)); c.pitch = damp(c.pitch, a.pitch * .7 - .13, j ? 99 : 9, dt); chase(r.x, r.y, r.z, c.yaw, 3.0, 2.25, j ? 1 : 1 - Math.exp(-13 * dt)); }
    else if (this.sea) { this.sea.menu(dt); return; } else { // menu flight: ease along one shot, then fade to the next
      this.shotK += dt / 15; if (this.shotK >= 1) { this.shotK = 0; this.shotI = (this.shotI + 1) % this.S.map.shots.length; } const [p, q, l, m] = this.S.map.shots[this.shotI], u = this.shotK; c.x = lerp(p[0], q[0], u); c.y = lerp(p[1], q[1], u) + Math.sin(this.t * .5) * .06; c.z = lerp(p[2], q[2], u); const lx = lerp(l[0], m[0], u) - c.x, ly = lerp(l[1], m[1], u) - c.y, lz = lerp(l[2], m[2], u) - c.z; c.yaw = Math.atan2(-lx, -lz); c.pitch = Math.atan2(ly, Math.hypot(lx, lz)); this.cut = Math.max(sat(1 - u * 15 / .5), sat(1 - (1 - u) * 15 / .5)); return; }
    this.cut = 0;
  }
  _camera(dt, a) {
    const c = this.cam, m = this.P.cam; if (a) this.cut = 0; this.tr = Math.max(0, this.tr - dt * 1.7); const q = this.tr * this.tr, t = this.t * 31, n = (s) => Math.sin(t * 1.13 + s) * .6 + Math.sin(t * 1.97 + s * 2.3) * .4; m.position.set(c.x + .0013, c.y, c.z + .0017) /* never exactly on a seam of the map */; m.rotation.set(c.pitch + n(1) * q * .035, c.yaw + n(4) * q * .035, (c.roll || 0) + n(7) * q * .05); m.fov = this.fov; m.updateProjectionMatrix(); m.updateMatrixWorld(true); m.matrixWorldInverse.copy(m.matrixWorld).invert(); G.uCam.value.copy(m.position); FR.setFromProjectionMatrix(V4.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse));
  }
  _people(dt, t, me, play) {
    const sim = this.sim, S = this.S, now = sim.time; birdTick(); this.tick++; let nth = 0; for (const a of sim.actors.values()) { nth++;
      const c = this.chars.get(a.id), r = c.r, own = a === me; if (Array.isArray(a.look)) c.setLook(a.look, c.num); if (!a.alive) { c.group.visible = c.casters.visible = false; continue; }
      if (c.hull) c.hull.visible = true; const d = Math.hypot(r.x - this.cam.x, r.z - this.cam.z); SP.center.set(r.x, r.y + .9, r.z); const seen = FR.intersectsSphere(SP) && (own || this._spot(c, r, d, dt)), near = d < (this.lite ? 14 : seen ? 26 : 16); c.detail(d > 24 || this.fx.q === 0 ? 1 : 0); c.foot = d < 13 ? c.ground : null; c.group.visible = seen && !(own && play); c.casters.visible = near; if (!seen && !near && !c.first) { this._steps(a, r, own && play); c.muzzle.x = r.x; c.muzzle.y = r.y + 1.4; c.muzzle.z = r.z; continue; }
      const g = sim.gun(a), w = sim.wpn(a); let sk = g ? g.skin || 'stock' : 'stock'; if (sk !== 'stock' && !this.want(sk)) sk = 'stock'; const bite = g && g.id === 'bite'; c.setGun(g && !bite ? g.id : 'knife', sk, g && g.mods); r.bare = bite; c.sinceShot = t - a.lastShot; c.owe = (c.owe || 0) + dt; const skip = !own && !c.first && (d > 55 ? this.legion && d > 90 ? 5 : 3 : d > (this.legion ? 24 : 32) || this.lite && d > 16 ? 2 : 1); if (skip > 1 && (this.tick + nth) % skip) { if (c.bx !== undefined) c.shift(r.x - c.bx, r.y - c.by, r.z - c.bz); } else { c.pose(r, w, c.owe, t); S.probes.sample(r.x, r.y + 1, r.z, c.sh, c.first ? 1 : 1 - Math.exp(-9 * c.owe)); c.owe = 0; } c.bx = r.x; c.by = r.y; c.bz = r.z; c.first = false;
      const u = c.mat.uniforms, foe = me ? sim.foes(me, a) : true, col = foe ? RED : BLUE; c.col.set(col[0] * 1.5, col[1] * 1.5, col[2] * 1.5, 1); u.uRim.value.set(col[0] * .20, col[1] * .20, col[2] * .20); if (c.hull) c.hull.visible = !own && !!me && this.mode !== 'menu' && (!this.legion || foe && d < 34); if (c.ghull) c.ghull.visible = c.hull.visible && d < 28; c.pxw.value = clamp(2.1 - d * .022, 1.1, 2.1) * (this.P.h / 1080) * 1.15; if (c.ghull) c.ghull.material.uniforms.uPxW.value = c.pxw.value * .75;
      c.flash = Math.max(0, c.flash - dt * 1.05); u.uFlash.value.w = smooth(Math.min(1, c.flash * 1.35)) * .88; u.uShield.value = damp(u.uShield.value, a.shield > 0 ? 1 : 0, 10, dt); u.uTonic.value = damp(u.uTonic.value, a.tonic > 0 ? 1 : 0, 8, dt); u.uFade.value = a.ghost > 0 ? (foe ? .13 + sat(now - a.hurtT < .4 ? .4 : 0) : .5) : play && !own && me.st && !foe && d < 2.7 ? .24 : 1; if (c.gm && seen && d < 26) this._gunEye(c); this._steps(a, r, own && play); if (a.tonic > 0 && Math.random() < dt * 9 && !(own && play)) this.fx.rise(r.x, r.y, r.z, [.3, 2.4, .7], 1);
    } for (const id of [...this.chars.keys()]) if (!sim.actors.has(id)) this.drop(id);
  }
  /** Can the camera see any of this bird? A few sight lines, several times a second; walls hide it completely, so nothing of it is worked out or drawn. */
  _spot(c, r, d, dt) {
    if (d < 3.5) { c.seenT = this.t; return true; } c.eyeT -= dt; if (c.eyeT <= 0) { c.eyeT = (this.t - c.seenT < .35 ? .16 : .05) + Math.random() * .03; const m = this.cam, B = this.B, px = (r.z - m.z) / d * .62, pz = -(r.x - m.x) / d * .62; if (B.clear(m.x, m.y, m.z, r.x, r.y + 1.55, r.z) || B.clear(m.x, m.y, m.z, r.x, r.y + .7, r.z) || B.clear(m.x, m.y, m.z, r.x + px, r.y + 1.15, r.z + pz) || B.clear(m.x, m.y, m.z, r.x - px, r.y + 1.15, r.z - pz)) c.seenT = this.t; } return this.t - c.seenT < .35;
  }
  /** Tell a carried weapon's shader where the camera and sun are from its own point of view (foil, storm and nebula skins use it). */
  _gunEye(c) { const e = c.gmesh.matrix.elements, s = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], o = this.cam, dx = o.x - e[12], dy = o.y - e[13], dz = o.z - e[14], u = c.gm.uniforms, q = G.uSun.value, i = 1 / s, j = 1 / Math.sqrt(s); u.uEyeG.value.set((dx * e[0] + dy * e[1] + dz * e[2]) * i, (dx * e[4] + dy * e[5] + dz * e[6]) * i, (dx * e[8] + dy * e[9] + dz * e[10]) * i); u.uSunG.value.set((q.x * e[0] + q.y * e[1] + q.z * e[2]) * j, (q.x * e[4] + q.y * e[5] + q.z * e[6]) * j, (q.x * e[8] + q.y * e[9] + q.z * e[10]) * j); }
  _steps(a, r, own) {
    const n = Math.floor(a.dist / 2.17), w = this.step.get(a.id); if (w === n) return; this.step.set(a.id, n); if (w === undefined || !a.ground || a.sliding || Math.abs(n - w) > 2) return; const s = this.snd, k = a.wet ? 'water' : a.ship >= 0 ? 'deck' : KINDS[a.mat] || 'stone', nm = 'st_' + (s.buf.has('st_' + k + '0') ? k : 'stone') + (Math.random() * 4 | 0), v = a.sprint ? 1 : .72, p = .92 + Math.random() * .16; if (own) s.play(nm, { v: .26 * v, r: p, pan: n % 2 ? .12 : -.12 }); else s.at(nm, r.x, r.y + .1, r.z, { v: .85 * v, r: p, ref: 2.4, max: 26, echo: .25 }); if (k === 'deck' && Math.random() < (own ? .22 : .06)) own ? s.play('creak' + (Math.random() * 3 | 0), { v: .16, r: .85 + Math.random() * .3 }) : s.at('creak' + (Math.random() * 3 | 0), r.x, r.y, r.z, { v: .4, ref: 2.4, max: 16 }); if (a.wet) this.fx.ripple(r.x, r.z, .5); if (this.S.world.hide && bushOf(this.S.world, a)) { const q = 'rustle' + (Math.random() * 3 | 0); own ? s.play(q, { v: .34 * v, r: p, d: .05 }) : s.at(q, r.x, r.y + .9, r.z, { v: .75 * v, r: p, ref: 2.6, max: 20 }); }
  }
  _arms(dt, me, k) {
    const sim = this.sim, w = sim.wpn(me), g = sim.gun(me) || { id: 'knife', skin: 'stock' }, P = this.P, c = this.chars.get(me.id), r = c.r, s = this.snd; this.S.probes.sample(this.cam.x, this.cam.y, this.cam.z, this.sh, 1 - Math.exp(-9 * dt)); this.vm.setLook(Array.isArray(me.look) ? me.look : DEFAULT_LOOK, c.num); const sub = (k - 1) * DT; r.reload = me.reload ? { ...me.reload, t: Math.max(0, me.reload.t + sub) } : null; r.melee = me.melee ? { ...me.melee, t: Math.max(0, me.melee.t + sub) } : null; this.vm.visible = true;
    const sk = !g.skin || g.skin === 'stock' || this.want(g.skin, true) ? g : { ...g, skin: 'stock' }; this.vm.update(r, w, sk, dt, P.cam.matrixWorld.elements, this.fov, P.w / P.h, n => s.play(n, { v: .5, r: .97 + Math.random() * .06 }));
    if (this.vm.want) { this.vm.want = 0; const v = this.vm; this.fx.shell(v.eject.x, v.eject.y, v.eject.z, v.ejectDir, me.vx, me.vz, w); } if (this.vm.spill) { const v = this.vm; for (let i = 0; i < this.vm.spill; i++) this.fx.shell(v.muzzle.x * .2 + v.eject.x * .8 + (Math.random() - .5) * .05, v.eject.y - .05, v.muzzle.z * .2 + v.eject.z * .8 + (Math.random() - .5) * .05, { x: 0, y: -1, z: 0 }, me.vx, me.vz, w); this.vm.spill = 0; }
    this._legs(dt, me, c);
  }
  /** Your own legs stretch out in front of you while you slide. */
  _legs(dt, me, c) {
    this.lk = damp(this.lk || 0, me.sliding ? 1 : 0, 15, dt); if (this.lk < .02) { if (this.legs) this.legs.visible = false; return; } if (!this.legs) { this.legs = new THREE.Mesh(c.mesh.geometry, bodyMaterial(c.id)); this.legs.frustumCulled = false; this.legs.matrixAutoUpdate = false; this.legs.layers.set(1); this.P.scene.add(this.legs); }
    const L = this.legs, u = L.material.uniforms, b = u.uBones.value, s = c.bones, k = smooth(this.lk), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw); L.visible = true; L.geometry = c.mesh.geometry; if (L.material.bird !== c.mat.bird) paint(L.material, c.mat.bird); u.uSH = c.mat.uniforms.uSH; u.uFade.value = me.ghost > 0 ? .5 : 1; b.fill(0); for (let i = 9; i < 15; i++) for (let j = 0; j < 16; j++) b[i * 16 + j] = s[i * 16 + j];
    const f = .20 * k + .05, up = lerp(-.55, .13, k), sd = -.10; for (let i = 9; i < 15; i++) { b[i * 16 + 12] += fx * f + rx * sd; b[i * 16 + 13] += up; b[i * 16 + 14] += fz * f + rz * sd; }
  }
  _post(dt, me, play) {
    const F = this.P.fx; this.hurt = Math.max(0, this.hurt - dt * 1.5); this.heal = Math.max(0, this.heal - dt * 1.4); this.ab = Math.max(0, this.ab - dt * 1.8); this.white = Math.max(0, this.white - dt * 2.2); F.lines = this.lines * this.opt.lines; F.hurt = this.hurt; F.low = damp(F.low, play && me.hp < 60 ? sat((60 - me.hp) / 60) * .8 : this.mode === 'dead' ? .22 : 0, 6, dt); F.heal = this.heal; F.aberr = this.ab + this.tr * .5 + (play && (me.tonic > 0 || me.surge > 0) ? .10 : 0) + (play && me.jam > 0 ? .35 : 0); F.flash = Math.max(this.white * .6, play && me.blind > 0 ? sat(me.blind * 1.1) * .97 : 0); this.dark = this.cut || 0; F.dark = Math.max(this.dark, this.fade || 0);
  }
  /** World point to CSS pixels. Returns false when it is behind the camera. */
  project(x, y, z, out) { V.set(x, y, z).applyMatrix4(this.P.cam.matrixWorldInverse); if (V.z > -.1) return false; const zed = -V.z; V.applyMatrix4(this.P.cam.projectionMatrix); out.x = (V.x * .5 + .5) * this.P.canvas.clientWidth; out.y = (-V.y * .5 + .5) * this.P.canvas.clientHeight; out.z = zed; return true; }
}
const V4 = new THREE.Matrix4(); void PI;
