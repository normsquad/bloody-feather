// One player's evening: which match is running, whether they are fighting, watching or in the menu, and everything they earn.
import { Sim, DT, RESPAWN } from './game/sim.js';
import { Brains, botLoadout, botName, wardrobe } from './game/bots.js';
import { randomTag } from './data/titles.js';
import { FEAT_IDS } from './data/feats.js';
import { bushOf } from './world/spots.js';
import { rankOf, rankPoints, RANKS, QUIT } from './data/ranks.js';
import { View } from './view.js';
import { WEAPONS } from './data/weapons.js';
import { LETHALS, OTHER } from './data/lethals.js';
import { ABILITIES } from './data/abilities.js';
import { MODES } from './data/modes.js';
import { randomLook, lookOf } from './data/chickens.js';
import { EMOTES } from './render/character.js';
import { Air } from './game/air.js';
import { recruit, wearOf } from './net/big.js';
import { Tape } from './game/tape.js';
import { Reel } from './game/reel.js';
import { makeRng } from './util.js';

const STREAK = 11, MAXMULT = 5, MULTI = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'PENTA KILL', 'RAMPAGE'], G = '#e5b94e', RESULT = 12, NEXT = 14, STILL = { mx: 0, mz: 0, jump: false, fire: false, fireP: false, ads: false, slide: false, slideP: false, reload: false, slot: -1, melee: false, abil: -1, leth: false, use: false, useH: false, useP: false };
/** What runs behind the menu: the big battles are set up fresh when you deploy, so a small match stands in for them. */
export const backdrop = (m, map) => map === 'sea' ? 'naval' : MODES[m].air ? 'ffa' : MODES[m].big ? 'tdm' : m;
const GATES = { N: 'North', S: 'South', E: 'East', W: 'West' };
export class Session {
  /** o: { stage, sound, profile, hud, overlay, input, ui }. ui: { screen(mode), result(data), placed(data), level(up), toast(...), travel(map, mode, progress) } */
  constructor(o) {
    Object.assign(this, { S: o.stage, snd: o.sound, prof: o.profile, hud: o.hud, ov: o.overlay, input: o.input, ui: o.ui }); this.view = new View(o.stage, o.sound); this.mode = 'menu'; this.acc = 0; this.net = null; this.rng = makeRng((Math.random() * 1e9) | 0); this.sim = null; this.me = null; this.k = { mult: 1, left: 0 }; this.air = null; this.cheat = { god: false, ammo: false, cd: false, freeze: false }; this.hold = false; this.sec = 0; this.dmg = 0; this.slow = 0; this.paused = false; this.note = ''; this.noteT = 0; this.fresh();
    this.view.fx.onCoin = p => this._coin(p); this.prof.on(k => { if (!this.me) return; if (k === 'load' || k === 'look') { this.me.load = this.prof.loadout(); this.me.look = this.prof.d.look.slice(); this.me.tag = this.prof.tag(this.ranked); this.me.name = this.prof.d.name; if (!this.me.alive) this.sim.equip(this.me, this.me.load); if (this.net) this.net.hello(); } });
  }
  fresh() { this.match = { coins: 0, xp: 0, played: false, late: 0, t0: null, heads: 0, kills0: 0, lv0: this.prof.d.lv, xp0: this.prof.d.xp }; this.k.mult = 1; this.k.left = 0; this.multi = 0; this.multiT = -9; this.lastVictim = null; this.warned = 0; this.lost = false; this.lostT = 0; this.fixN = 0; if (this.decks) this.decks.clear(); }
  get alone() { return !this.net || !this.net.humans(); }

  // ------------------------------------------------------------------------------------------------------------ matches
  /** Set up a match on this computer, with bots. A guest starts empty and hears from the host who is playing. */
  begin(mode, id, guest, crew) {
    if (this.reel) this.unwatch(); if (this.air) { this.air.end(); this.air = null; } const big = MODES[mode].big || MODES[mode].air; this.crew = crew || this.rng.int(1, 1e9); this.wait = null; const sim = this.sim = new Sim(this.S.world, { mode, level: this.prof.d.set.bots, seed: this.rng.int(1, 1e9), host: !guest, skill: this.ranked ? RANKS[rankOf(this.prof.d.rp).r].skill : -1 }); sim.wear = big ? wearOf(this.crew) : wardrobe(this.rng); if (this.ranked) { const r = rankOf(this.prof.d.rp).r; for (let i = 0; i < r; i++) sim.wear.looks.push(lookOf(RANKS[i].bird)); } this.modeId = mode; this.brains = new Brains(sim, this.S.nav); this.bn = 1; this.fresh();
    this.me = sim.add({ id: id || 'me', name: this.prof.d.name, kind: 'me', team: 0, look: this.prof.d.look.slice(), tag: this.prof.tag(this.ranked), inMenu: true, load: this.prof.loadout() }); this.view.attach(sim); this.fill(); sim.balance(); this.ov.clear(); sim.ev.length = 0; { const Q = new Map(); if (!sim.mode.ladder) for (const a of sim.list) for (const g of sim.mode.only ? sim.mode.only : a.load ? a.load.guns : []) { const k = g && a.load && a.load.mods && a.load.mods[g]; if (k) Q.set(g + k, [g, k]); } this.view.stock = [...Q.values()]; } this.view.fx.setFlags(sim.flags); this.tape = new Tape(sim, this.S.id, null, this.me); return sim;
  }
  /** Move everybody to another arena, behind a loading picture, and start over there. */
  async travel(map, mode, done) {
    const M = MODES[mode], was = this.mode; map = M.map || map; if (this.S.id !== map) { this.going = (this.going || 0) + 1; this.ui.travel(map, mode, 0); try { await this.S.go(map, f => this.ui.travel(map, mode, f)); this.view.arena(); } finally { this.going--; } }
    const id = this.me ? this.me.id : 'me'; this.net = null; this.begin(backdrop(mode, this.S.id), id); if (done) done(); if (was === 'play' || was === 'dead' || was === 'over') { this.me.inMenu = false; this.me.deadT = RESPAWN - .8; this.set('dead'); this.hud.died(null); } else if (was === 'spec') this.spectate(0);
    if (!this.going) { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); if (!this.going) this.ui.travel(null); }
  }
  bot(team, no) { const s = this.sim; if (s.mode.big || s.mode.air) { const n = no || this.bn++, q = recruit(this.crew, n), a = s.add({ id: 'b' + n, name: q.name, kind: 'bot', team, look: q.look, tag: q.tag, load: q.load }); a.deadT = RESPAWN - this.rng() * .9; return a; } const used = new Set(s.list.map(a => a.name)); let id; do id = 'b' + this.bn++; while (s.actors.has(id)); const a = s.add({ id, name: botName(this.rng, used), kind: 'bot', team, look: this.rng.pick(s.wear.looks).slice(), tag: randomTag(this.rng, FEAT_IDS, this.ranked ? rankOf(this.prof.d.rp).r * 3 + this.rng.int(0, 2) : -1), load: botLoadout(this.rng, s.wear) }); a.deadT = RESPAWN - this.rng() * .9; return a; }
  /** Bots take every seat no person is sitting in. */
  fill() {
    const s = this.sim, m = s.mode; if (!s.host || m.once) return; if (s.rules && s.rules.fill) { s.rules.fill(this); return; } const seat = a => !(m.size <= 2 && a.inMenu && a.human), n = () => { const c = [0, 0]; for (const a of s.actors.values()) if (seat(a)) c[m.teams ? a.team : 0]++; return c; }; let c = n(), g = 0;
    while (c[0] + c[1] < m.size && g++ < 90) { this.bot(m.teams ? (c[0] <= c[1] ? 0 : 1) : 0); c = n(); } while (c[0] + c[1] > m.size && g++ < 180) { const t = m.teams ? (c[0] >= c[1] ? 0 : 1) : -1, L = s.list.filter(a => a.kind === 'bot' && (t < 0 || a.team === t)); const b = (L.length ? L : s.list.filter(a => a.kind === 'bot')).sort((p, q) => p.kills - q.kills)[0]; if (!b) break; s.remove(b.id); c = n(); }
  }
  /** Seat for somebody who just arrived: the side with fewer people. */
  seat() { const s = this.sim, c = [0, 0]; if (s.rules && s.rules.seat) return s.rules.seat(this); if (!s.mode.teams) return 0; for (const a of s.actors.values()) if (a.human) c[a.team]++; return c[0] === c[1] ? (s.score[0] <= s.score[1] ? 0 : 1) : c[0] < c[1] ? 0 : 1; }
  nextRound(mode = this.modeId) { const s = this.sim; if (!s.host) return; this.modeId = mode; s.level = this.prof.d.set.bots; s.newRound(mode); s.balance(); this.fill(); }

  // ------------------------------------------------------------------------------------------------- moving between states
  set(mode) { if (this.mode === mode) return; this.mode = mode; this.ui.screen(mode); }
  /** The big red button. */
  spawn(mode = this.modeId) {
    if (MODES[mode].air) { this.fly(); return; } if (MODES[mode].big) { this.battle(mode); return; } const s = this.sim, a = this.me; if (!s || !a) return; if (s.mode.size <= 2 && this.alone && a.inMenu) { a.inMenu = false; s.newRound(this.modeId); this.fill(); } else if (s.state !== 'live' && s.host && this.alone) this.nextRound(); a.inMenu = false; a.load = this.prof.loadout(); this.spec = null; this.hold = false; this.paused = false;
    if (s.state === 'live') { s.spawn(a); this._in(); this.set('play'); if (this.ranked) this.hud.shout('RANKED', `${s.mode.name}, ${rankOf(this.prof.d.rp).name}`, '#e5b94e'); else if (!this.told) { this.told = 1; this.hud.shout(s.mode.name.toUpperCase(), s.mode.desc, '#fff'); } this.snd.play('start', { v: .5 }); } else { a.deadT = 0; this.set('dead'); this.hud.died(null); }
  }
  /** Taking part from now on. Whoever comes in after half time can not lose rank points. */
  _in() { const m = this.match, s = this.sim; if (m.played) return; m.played = true; m.t0 = s.time; m.late = s.left < s.mode.time * .5 || Math.max(...s.score) > s.mode.goal * .5 ? 1 : 0; }
  /** Take a place in a big battle that somebody else is running. We watch over the field until the host has seated us. */
  enlist(mode, id, crew) {
    if (this.air) this.view.airOut(); this.full = true; this.begin(mode, id, true, crew); this.full = false; const a = this.me; a.load = this.prof.loadout(); this.spec = null; this.hold = false; this.paused = false; this.acc = 0; this.begun = performance.now(); if (MODES[mode].air) { this.match.played = true; this.air = new Air(this, true); this.tape.fly(this.air); this.set('air'); this.snd.play('start', { v: .5 }); return; }
    this.wait = { t: performance.now() }; this.set('dead'); this.hud.died(null);
  }
  /** The host has a place for us: in we go. If it never answers, we fight a battle of our own. */
  _seat() { const a = this.me, s = this.sim, N = this.net; if (N && N.seated && s.state === 'live') { this.wait = null; a.inMenu = false; a.load = this.prof.loadout(); s.spawn(a); this.match.played = true; this.set('play'); this.hud.shout(s.mode.name.toUpperCase(), s.rules.intro || s.mode.desc, '#fff'); this.snd.play('start', { v: .5 }); } else if (performance.now() - this.wait.t > 4500 || s.state !== 'live') { const m = this.modeId; this.wait = null; if (this.link) this.link.quit(); this.battle(m, true); } }
  /** Conquer, Infection and Naval Warfare: join one that has just begun, or start a new match from the first second. */
  battle(mode, own) { this._settle(); if (this.link) { this.link.quit(); if (!own && this.link.enter(mode)) return; } this.begun = performance.now(); this.full = true; this.begin(mode, this.me && this.me.id); this.full = false; const s = this.sim, a = this.me; a.inMenu = false; a.load = this.prof.loadout(); this.spec = null; this.hold = false; this.paused = false; this.acc = 0; s.spawn(a); this.match.played = true; this.set('play'); this.hud.shout(s.mode.name.toUpperCase(), s.rules.intro || s.mode.desc, '#fff'); this.snd.play('start', { v: .5 }); }
  /** Into a cockpit: Aerial Assault. */
  fly() { if (this.link) { this.link.quit(); if (this.link.enter('air')) return; } this.begun = performance.now(); this.begin('air'); this.me.inMenu = true; this.match.played = true; this.spec = null; this.hold = false; this.paused = false; this.air = new Air(this); this.tape.fly(this.air); this.set('air'); this.snd.play('start', { v: .5 }); }
  /** Space while down: straight back in. Not in duels, and there is no second life in the trenches. */
  respawn() { const a = this.me, m = this.sim.mode; { const R = this.sim.rules; if (R && R.again) { if (this.mode !== 'dead' && this.mode !== 'spec' || a.inMenu || !R.again(a)) return false; this.spec = null; this.input.edge.clear(); return true; } } if (this.mode !== 'dead' || m.size <= 2 || m.once || this.sim.state !== 'live' || a.alive || a.inMenu || this.hold || a.deadT < .25) return false; const w = this.sim.waitOf(a); if (w > 1e6) return false; a.deadT = Math.max(RESPAWN, w) + 1; this.input.edge.clear(); return true; }
  /** What walking out of the ranked match on screen would cost. */
  get stake() { const m = this.match, s = this.sim; return this.ranked && m.played && !m.paid && !m.late && s.state === 'live' && s.time - m.t0 > 12 ? QUIT(rankOf(this.prof.d.rp).r) : 0; }
  toMenu() { if (this.reel) { this.unwatch(); return; } this._settle(); this.wait = null; { const q = this.stake; if (q) { this.match.paid = true; const r = this.prof.rank(q, false); this.ui.toast('Left a ranked match', null, 'rank', `${r.p} rank points`); } } if (this.link && (this.air || this.sim && this.sim.mode.big)) this.link.quit(); if (this.air || this.sim && this.sim.rules) { if (this.air) this.view.airOut(); this.k.mult = 1; this.k.left = 0; this.hold = false; this.paused = false; this.spec = null; this.begin(backdrop(this.air ? 'ffa' : 'tdm', this.S.id), this.me.id); this.set('menu'); this.prof.save(); return; } const a = this.me; if (a) { if (a.flag >= 0) this.sim._dropFlag(a); a.alive = false; a.inMenu = true; a.deadT = 0; a.hook = null; } this.k.mult = 1; this.k.left = 0; this.hold = false; this.paused = false; this.spec = null; this.ov.clear(); if (this.sim && this.sim.mode.size <= 2) this.fill(); this.set('menu'); this.prof.save(); }
  /** Back to the menu, controls and all. */
  leave() { this.ui.quit ? this.ui.quit() : this.toMenu(); }
  spectate(d = 1) { if (this.air) { this.air.look(d); this.set('spec'); return; } const was = this.spec, now = was && (this.sim.actors.get(was.id) || this.sim.list.find(a => a.name === was.name)); if (now && now !== this.me) this.spec = now; let L = this.sim.list.filter(a => (a.alive || a === this.spec) && a !== this.me); if (!L.length) return; if (this.lost) { const M = L.filter(a => a.team === this.me.team); if (M.length) L = [...M, ...L.filter(a => a.team !== this.me.team)]; } const i = L.indexOf(this.spec); this.spec = L[((i < 0 ? 0 : i + d) + L.length) % L.length]; this.set('spec'); }
  emote(k) { const a = this.me, s = this.sim; if (!a || !a.alive || a.emote) return; s.emote(a, k); const v = this.lastVictim; if (v && s.time - v.t < 9 && Math.hypot(a.x - v.x, a.z - v.z) < 9) { this.lastVictim = null; this.quest('taunt'); } }
  emotes() { return EMOTES; }

  // -------------------------------------------------------------------------------------------------------------- earning
  earn(n) { n = Math.round(n); this.match.coins += n; this.prof.coins(n); return n; }
  xp(n) { this.match.xp += n; for (const u of this.prof.addXp(n)) { this.ui.level(u); } }
  quest(on, data, n) { for (const q of this.prof.progress(on, data, n)) { this.snd.play('quest', { v: .7, ui: 1 }); this.ui.toast('Challenge complete', q.give, 'quest', q.text); } }
  _coin(p) { const n = this.earn(p.value || 5); void n; this.pickN = performance.now() - (this.pickT || 0) < 900 ? Math.min(14, (this.pickN || 0) + 1) : 0; this.pickT = performance.now(); this.snd.play('coin', { v: .34, r: 1 + this.pickN * .045 }); this.quest('pickup'); this.hud.coinBump(); }

  /** Words, coins and sounds for a kill by this player. */
  _myKill(e) {
    const s = this.sim, a = this.me, v = e.on, w = WEAPONS[e.w], t = s.time, k = this.k, tags = []; const up = k.left > 0 && k.mult < MAXMULT; if (k.left > 0) k.mult = Math.min(MAXMULT, k.mult + 1); else k.mult = 1; k.left = 1; this.multi = t - this.multiT < 4.2 ? this.multi + 1 : 1; this.multiT = t; const c = this.earn(100 * k.mult), add = (n, m, col) => tags.push([n, this.earn(m), col]);
    if (e.head) { add('HEADSHOT', 50, '#ff5a60'); this.match.heads++; this.prof.d.stats.heads++; } else if (e.crit && !e.back) add('CRIT', 25, '#e5b94e'); if (e.back) add('BACKSTAB', 75, '#cdb8e6'); if (e.bonus) add('BONUS', 100, '#a9c97a'); if (e.first) add('FIRST BLOOD', 100, '#ff5a60'); if (e.lost >= 5) add('SHUTDOWN', 100, '#a9d0ff'); if (this.revenge === v.id) { add('REVENGE', 50, '#e59a5a'); this.revenge = null; } if (a.sliding) add('SLIDE KILL', 25, '#a9d0ff'); else if (!a.ground && a.airT > .25) add('AIRBORNE', 25, '#a9d0ff');
    if (this.multi > 1) { add(MULTI[Math.min(this.multi, MULTI.length - 1)], 50 * (this.multi - 1), G); this.hud.shout(MULTI[Math.min(this.multi, MULTI.length - 1)], '', G); } else if (a.streak && a.streak % 5 === 0) this.hud.shout(a.streak + ' KILLSTREAK', 'Keep going', '#fff');
    this.hud.kill(v.name, c, tags, v.tag); this.ov.mark('kill'); this.snd.play('kill', { v: .66 }); if (up) this.snd.play('streak', { v: .5, r: .9 + k.mult * .08, d: .09 }); if (e.bonus || e.first || this.multi > 1) this.snd.play('bonus', { v: .5, d: .16 }); this.xp(100 + (e.head ? 25 : 0)); this.lastVictim = { x: v.x, z: v.z, t };
    this.view.fx.coins(v.x, v.y, v.z, 8, 10); const far = Math.hypot(v.x - a.x, v.z - a.z), L = LETHALS[e.w]; this.quest('kill', { cls: w ? w.cls : '', slot: w ? w.slot : -1, head: !!e.head, sliding: !!a.sliding, air: !a.ground && a.airT > .2, back: !!e.back, first: !!e.first, shut: e.lost >= 5, rev: tags.some(q => q[0] === 'REVENGE'), far: far > 50, near: far < 3, low: a.hp < 15, lethal: !!L, dual: !!(w && w.dual), gun: e.w, bush: !!bushOf(s.W, a), space: s.W.id === 'station', counter: s.W.id === 'kitchen' && a.y > 6.5, trap: e.w === 'claymore' || e.w === 'betty', abil: !w && !L && !['sea', 'lava', 'lavabomb', 'rails', 'airstrike', 'horse'].includes(e.w) && !!(OTHER[e.w] || ABILITIES[e.w]), board: !!(s.ships && s.aboard && s.aboard(a)) }); if ([2, 3, 6].includes(this.multi)) this.quest('multi', { n: this.multi }); if (w) this.prof.mark('used', e.w); else if (L) { this.prof.mark('used', '_' + e.w); const q = this.lk; if (q && q.w === e.w && t - q.t < .4) { if (!q.done) { q.done = 1; this.quest('lethal2'); } } else this.lk = { w: e.w, t }; } if (k.mult === 4 && up) this.quest('streak4');
  }
  event(e) {
    const s = this.sim, me = this.me, live = this.mode === 'play' || this.mode === 'dead'; switch (e.t) {
      case 'hit': if (e.by === me && e.on !== me) { e.on.tagT = s.time; const k = e.head ? 'head' : e.back ? 'back' : e.crit ? 'crit' : ''; this.ov.num(e.on, e.dmg, k); this.ov.mark(k === 'head' || k === 'crit' ? 'crit' : 'hit'); this.dmg += e.dmg; } break;
      case 'took': if (e.on === me && e.by && e.by !== me) this.ov.from(e.by.x, e.by.z); if (e.on === me) this.input.rumble(.25 + (e.dmg || 20) / 90, .5, 130); break;
      case 'shot': if (e.a === me) { const k = Math.min(1, (e.w.dmg * (e.w.pellets || 1)) / 120); this.input.rumble(.12 + k * .75, .25 + k * .5, 55 + k * 90); } this.brains.hear(e.a.x, e.a.z, e.a, e.w.quiet ? .22 : 1); break;
      case 'kill': {
        this.hud.feed(e, me, s); if (e.by === me && e.on !== me) this._myKill(e); else if (e.on !== me) this.view.fx.coins(e.on.x, e.on.y, e.on.z, 4, 5); if (e.assist === me) { const c = this.earn(40); this.hud.kill('Assist: ' + e.on.name, c); this.snd.play('assist', { v: .5 }); this.xp(40); }
        if (e.on === me) { this.input.rumble(1, 1, 420); this.revenge = e.by ? e.by.id : null; this.slayer = e.by; this.k.mult = 1; this.k.left = 0; if (live) { this.set('dead'); this.hud.died(e.by, e.w, s); } if (this.air) this.air.shot(e); } if (this.air) { this.air.gone(e); break; } if (s.rules) break; if (s.mode.goal - Math.max(...(s.mode.teams ? s.score : [s.goalOf(s.ranking()[0])])) === 1 && !s.flags.length && !s.mode.tags && !this.mp && live) { this.mp = 1; this.hud.shout('MATCH POINT', '', '#ff5a60'); this.snd.play('beep', { v: .5 }); } break; }
      case 'spawn': if (e.a === me) { this._in(); this.set('play'); } break;
      case 'ability': if (e.a === me) this.quest('ability'); break;
      case 'ammo': if (e.a === me) { this.snd.play('equip', { v: .5 }); this._note('Ammo refilled'); } break;
      case 'rung': if (e.a === me && live) { this.hud.shout(WEAPONS[s.gun(me).id].name.toUpperCase(), `Weapon ${me.rung + 1} of ${s.mode.goal}`, G); } break;
      case 'erupt': if (live) { if (e.k === 'warn') this.hud.shout('ERUPTION', 'The mountain is about to blow. Get under a roof', '#ff7a3a'); this.input.rumble(.8, 1, e.k === 'blow' ? 900 : 400); } break;
      case 'blast': { const d = Math.hypot(e.x - me.x, e.z - me.z); if (live && d < 22) this.input.rumble(1 - d / 22, .6 * (1 - d / 22), 260); break; }
      case 'glass': if (e.a === me && live) this.quest('glass'); break;
      case 'flag': this._flag(e, live); break;
      case 'tag': { const q = e.q; if (e.a === me) { const own = q.by === me.id; this._tag(e.k === 'deny' ? 'KILL DENIED' : own ? 'KILL CONFIRMED' : 'TAG COLLECTED', e.k === 'deny' ? 60 : 90); this.xp(e.k === 'deny' ? 40 : 60); this.snd.play(e.k === 'deny' ? 'assist' : 'capture', { v: .5, r: 1.35 }); } else if (live && q.id === me.id && e.k === 'deny') this._note(`${e.a.name} saved your tag`); if (s.mode.goal - Math.max(...s.score) === 1 && !this.mp && live) { this.mp = 1; this.hud.shout('MATCH POINT', '', '#ff5a60'); this.snd.play('beep', { v: .5 }); } break; }
      case 'point': case 'sweep': case 'turn': case 'bite': case 'gate': case 'breach': this._field(e, live); break;
      case 'round': this.fresh(); this.mp = 0; this.ov.clear(); if (this.mode === 'over') this.toMenu(); if (!me.inMenu && this.mode !== 'menu') { me.deadT = RESPAWN; this.hud.shout(s.mode.name.toUpperCase(), s.mode.desc); } break;
      case 'ship': this._ship(e, live); break;
      case 'empire': this._empire(e, live); break;
      case 'over': this._over(e); break;
    }
  }
  _note(t) { this.note = t; this.noteT = 1.6; }
  _flag({ k, a, f }, live) {
    const me = this.me; if (!live) return; const ours = f.team === me.team, mine = a === me, s = this.snd; if (k === 'take') { if (mine) { this._tag('FLAG TAKEN', 50); this.hud.shout('YOU HAVE THE FLAG', 'Run it back to your base', '#a9c97a'); s.play('capture', { v: .45, r: 1.2 }); } else if (ours) { this.hud.shout('YOUR FLAG WAS TAKEN', a ? a.name + ' has it' : '', '#ff5a60'); s.play('alarm', { v: .5 }); } else { this.hud.shout('YOUR TEAM HAS THE FLAG', a ? 'Protect ' + a.name : '', '#8fc1ff'); s.play('assist', { v: .5 }); } }
    else if (k === 'cap') { const us = a && a.team === me.team; if (mine) { this._tag('CAPTURE', 400); this.xp(300); } this.hud.shout(us ? 'YOUR TEAM SCORED' : 'THEY SCORED', a ? a.name : '', us ? '#8fc1ff' : '#ff5a60'); s.play(us ? 'capture' : 'alarm', { v: .7 }); } else if (k === 'home') { if (mine) this._tag('FLAG RETURNED', 75); this._note(ours ? 'Your flag is safe' : 'Their flag went home'); } else if (k === 'drop') this._note(ours ? 'Your flag was dropped' : 'Their flag was dropped');
  }
  /** News from Conquer and Infection, told from this player's side. */
  _field(e, live) {
    const me = this.me, s = this.sim, snd = this.snd, H = this.hud, B = '#8fc1ff', Rd = '#ff5a60'; if (e.t === 'point') { const p = e.p, us = e.team === me.team, mine = e.who && e.who.includes(me); if (e.k === 'take') { if (mine) { this._tag(`POINT ${p.id} TAKEN`, 250); this.xp(150); this.quest('point'); } if (live) { H.shout(us ? `WE HOLD ${p.id}` : `THEY TOOK ${p.id}`, '', us ? B : Rd); snd.play(us ? 'capture' : 'alarm', { v: us ? .55 : .35 }); } } else if (e.k === 'lose') { if (mine) this._tag(`${p.id} CLEARED`, 75); if (live && e.from === me.team) { this._note(`We lost ${p.id}`); snd.play('beep', { v: .4, r: .8 }); } } else if (live && p.own === me.team && snd.once('hot' + p.id, 9)) this._note(`${p.id} is under attack`); return; }
    if (e.t === 'sweep') { if (e.team === me.team) this.quest('sweep'); if (live) { H.shout(e.team === me.team ? 'WE HOLD EVERY POINT' : 'THEY HOLD EVERY POINT', e.team === me.team ? 'Keep them for 15 seconds to win' : 'Take one back before time runs out', e.team === me.team ? B : Rd); snd.play('streak', { v: .5 }); } return; }
    if (e.t === 'turn') { if (e.a === me && live) { H.shout('YOU ARE INFECTED', 'Bite the others and take the keep', '#b9d24a'); snd.play('screech0', { v: .6 }); } return; }
    if (e.t === 'bite') { if (e.by === me) { this.quest('bite'); this._tag('BITTEN', 60); } if (live && [40, 30, 20, 10, 5, 3, 1].includes(e.left)) { H.shout(e.left === 1 ? 'ONE DEFENDER LEFT' : `${e.left} DEFENDERS LEFT`, '', me.sick ? B : Rd); snd.play('beep', { v: .5 }); } return; }
    if (e.t === 'breach') { if (live) { H.shout(me.sick ? 'WE ARE INSIDE' : 'THEY ARE INSIDE', me.sick ? 'Stand in the keep to take it' : 'Get to the keep and hold it', me.sick ? B : Rd); snd.play('alarm', { v: .5 }); } return; }
    const g = e.g, N = GATES[Math.abs(g.nx) ? (g.nx > 0 ? 'E' : 'W') : g.nz > 0 ? 'S' : 'N']; if (e.k === 'down') { if (e.a === me) { this._tag('GATE BROKEN', 200); this.xp(100); } if (live) { H.shout(`${N.toUpperCase()} GATE IS DOWN`, me.sick ? 'Get in there' : `Hold ${this.input.label('use')} at the gate to rebuild it`, me.sick ? B : Rd); snd.play('alarm', { v: .5 }); } } else if (e.k === 'half') { if (live) this._note(`${N} gate is giving way`); } else if (e.k === 'up') { if (e.a === me) this._tag('GATE REBUILT', 200); if (live) this._note(`${N} gate is standing again`); } else if (e.k === 'fix' && e.a === me) { this.fixN = (this.fixN || 0) + 1; if (this.fixN % 8 === 0) { this._tag('REPAIRS', 50); this.xp(20); } }
  }
  /** The battle in the desert, told from where this soldier stands. */
  _empire(e, live) {
    const me = this.me, H = this.hud, snd = this.snd, B = '#8fc1ff', Rd = '#ff5a60', mine = e.a === me; switch (e.k) {
      case 'ready': if (live) H.shout(e.n === 4 ? 'HOLD THE LINE' : String(e.n), e.n === 4 ? 'Wait for the horn' : '', '#ffd9a0'); this.input.rumble(.2, .4, 120); break;
      case 'charge': if (live) H.shout('CHARGE!', 'Leave nobody standing', '#ffb347', 'huge'); this.input.rumble(1, 1, 900); break;
      case 'raid': if (live) { H.shout('JETS INCOMING', 'Bombs are about to fall. Good luck', '#ff7a3a'); this.input.rumble(.4, .6, 300); } break;
      case 'over': this.input.rumble(.7, 1, 700); break;
      case 'boom': { const d = Math.hypot(e.b.x - me.x, e.b.z - me.z); if (live && d < 50) this.input.rumble(1 - d / 50, 1 - d / 50, 420); break; }
      case 'lead': { const ours = e.team === me.team; if (e.by === me) { this._tag('EMPEROR SLAIN', 600); this.xp(400); this.quest('emperor'); } if (live) H.shout(ours ? 'OUR EMPEROR HAS FALLEN' : 'THEIR EMPEROR IS DEAD', ours ? 'Avenge him' : e.by === me ? 'By your hand' : e.by ? `Slain by ${e.by.name}` : '', ours ? Rd : B); break; }
      case 'block': if (e.on === me) this.input.rumble(.5, .3, 120); break;
      case 'trample': if (mine) this._tag('TRAMPLED', 30); break;
      case 'horse': if (mine && live) this._note('Your horse is down'); break;
      case 'mount': if (mine) { this._note('Ride them down'); this.quest('mount'); } break;
      case 'pick': if (mine) this._note('Spear picked up'); break;
      case 'again': if (mine && live) this._note(`You fight on as ${e.on.name}`); break;
    }
  }
  /** What happens on the water, told from this player's deck. */
  _ship(e, live) {
    const me = this.me, s = this.sim, snd = this.snd, H = this.hud, B = '#8fc1ff', Rd = '#ff5a60', S = e.S, home = S && S.i === me.team, mine = e.a === me; switch (e.k) {
      case 'fire': if (mine) this.input.rumble(.9, .5, 200); break;
      case 'hit': if (mine && !home) { this._tag('HULL HIT', 40); this.xp(12); this.quest('cannon'); this.ov.mark('hit'); } else if (home && live && me.ship === S.i) this.input.rumble(.5, .3, 160); break;
      case 'hurt': if (home && live) this.hud.shout(e.q < .3 ? 'THE HULL IS BREAKING' : 'WE ARE TAKING WATER', 'Patch her from the hatch by the main mast', Rd); break;
      case 'sink': { const by = e.by; if (by === me) { this.quest('sink'); this._tag('SHIP SUNK', 500); this.xp(300); } if (!live) break; if (home) { H.shout('ABANDON SHIP', 'You have one life left. Take somebody else\'s deck', Rd); snd.play('alarm', { v: .6 }); this.input.rumble(1, 1, 500); } else H.shout(`${S.name.toUpperCase()} IS GOING DOWN`, by === me ? 'Your work' : by ? (by.team === me.team ? `Sunk by ${by.name}` : `Sunk by the ${s.ships[by.team].name}`) : 'The storm took her', B); break; }
      case 'fuse': if (!live) break; if (home && !mine) { H.shout('THEY ARE AT OUR POWDER', 'Clear the hatch by the main mast', Rd); snd.play('alarm', { v: .5 }); } break;
      case 'powder': if (mine) { this._tag('POWDER LIT', 300); this.xp(150); } break;
      case 'board': if (mine && live) { const own = S.i === me.team; this._note(own ? 'Back aboard your own ship' : `Aboard the ${S.name}`); if (!own && !(this.decks || (this.decks = new Set())).has(S.i)) { this.decks.add(S.i); this._tag('BOARDED', 75); this.xp(40); } } else if (home && live && me.ship === S.i && e.a && e.a.team !== me.team && snd.once('boarders', 14)) this._note('Boarders on our deck'); break;
      case 'mend': if (mine) { this.fixN = (this.fixN || 0) + 1; if (this.fixN % 8 === 0) { this._tag('REPAIRS', 50); this.xp(20); } } break;
    }
  }
  /** Your ship is gone and so are you: show how it went, with the choice to stay and watch your crew. */
  _lost() {
    const s = this.sim, a = this.me, d = this.prof.d, m = this.match, S = s.ships[a.team], q = this.slayer, L = s.ships.filter(o => o.state > 0).length, crew = s.rules.crew(a.team); m.paid = true; this.lost = true; this.earn(250); this.xp(200); this.flush(); const vip = d.vip ? Math.round(m.coins * .2) : 0; if (vip) this.prof.coins(vip); m.vip = vip; this.set('over'); this.snd.play('defeat', { v: .7, ui: 1 }); const g = a.guns[0] || {}, k = q && q.guns && q !== a ? { name: q.name, look: q.look, kills: q.kills, mods: (q.guns[0] || {}).mods, gun: (q.guns[0] || {}).id, skin: (q.guns[0] || {}).skin, how: `From the ${s.ships[q.team].name}` } : null;
    this.ui.placed({ sea: 1, ship: S.name, ships: s.rules.fleet(a), afloat: L, crew, by: k, me: { name: a.name, look: a.look, mods: g.mods, gun: g.id, skin: g.skin }, lv0: m.lv0, xp0: m.xp0, kills: a.kills, balls: a.balls || 0, hull: Math.round(a.hull || 0), dealt: a.dealt, time: s.time - s.rules.t0, tape: this.tape, coins: m.coins + vip, xp: m.xp, best: { kills: a.kills > d.stats.best && a.kills > 0 } }); this.prof.save();
  }
  /** Leaving before the end of a battle you are already out of: it counts as lost. */
  _settle() { if (!this.lost) return; this.lost = false; const a = this.me; this.quest('match', { mode: this.modeId, side: a.team, online: !!this.match.real }); this.prof.matchDone({ won: false, draw: false, kills: a.kills, deaths: a.deaths, assists: a.assists, dealt: a.dealt, best: a.best, mvp: false, caps: a.caps }); if (this.onMatch) this.onMatch(); }
  _tag(n, c) { this.hud.kill(n, this.earn(c)); }
  _over({ team, who }) {
    const s = this.sim, a = this.me, d = this.prof.d, m = this.match; this.slow = 1.1; const was = m.paid; if (!m.played || this.mode === 'menu' || this.mode === 'spec' && !this.lost) { this.mode === 'spec' && this.toMenu(); return; } const won = (s.mode.teams ? team === a.team : who === a) && !(s.rules && s.rules.denied && s.rules.denied(a)), draw = s.mode.teams ? team === -1 : !who, mvp = s.mvp(), place = s.ranking().indexOf(a) + 1; this.lost = false; this.earn((was ? 0 : 250) + (won ? 1000 : draw ? 400 : place <= 3 ? 300 : 0)); this.xp((was ? 0 : 200) + (won ? 500 : 0));
    const mi = { mode: this.modeId, side: a.team, map: s.W.id, online: !!this.match.real }; this.quest('match', mi); if (won) { this.quest('win', mi); this.prof.mark('won', s.W.id); } this.flush(); const vip = Math.round(m.coins * .2) - (m.vip || 0), best = { kills: a.kills > d.stats.best && a.kills > 0, streak: a.best > d.stats.streak && a.best > 1 }; if (d.vip) this.prof.coins(vip); this.prof.matchDone({ won, draw, kills: a.kills, deaths: a.deaths, assists: a.assists, dealt: a.dealt, best: a.best, mvp: mvp === a, caps: a.caps });
    const X = s.rules && s.rules.result ? s.rules.result(a, won) : {}; let rk = null; if (this.ranked) { const r0 = rankOf(d.rp).r; rk = this.prof.rank(rankPoints({ teams: s.mode.teams, won, draw, place, n: s.list.length, kills: a.kills, deaths: a.deaths, mvp: mvp === a, late: m.late }, r0), won); rk.late = m.late; m.paid = true; } this.set('over'); this.snd.play(won ? 'victory' : 'defeat', { v: .75, ui: 1 }); this.ui.result({ tape: this.tape, won, draw, place, teams: s.mode.teams, dealt: a.dealt, kills: a.kills, deaths: a.deaths, assists: a.assists, caps: s.flags.length ? a.caps : null, coins: m.coins, vip: vip + (m.vip || 0), hasVip: !!d.vip, xp: m.xp, mvp: { name: mvp.name, tag: mvp.tag, look: mvp.look, kills: mvp.kills, me: mvp === a, bot: mvp.kind === 'bot' || mvp.bot, mods: (mvp.guns[0] || {}).mods, gun: (mvp.guns[0] || {}).id, skin: (mvp.guns[0] || {}).skin }, time: RESULT, best, heads: m.heads, run: a.best, lv0: m.lv0, xp0: m.xp0, foes: s.ships ? 'Enemy crews' : null, names: X.names || ['Your team', 'Enemy team'], why: X.why, extra: X.extra, lines: X.lines, rows: this.rows(mvp), ships: X.order ? s.rules.fleet(a) : null, score2: X.score || (s.mode.teams ? [s.score[a.team], s.score[1 - a.team]] : null), mapId: s.W.id, rank: rk, mode: (this.ranked ? 'Ranked ' : '') + s.mode.name, map: s.W.env ? s.W.env.name : '', score: s.mode.teams ? `${s.score[a.team]} : ${s.score[1 - a.team]}` : '' }); this.prof.save(); if (this.onMatch) this.onMatch();
  }
  /** The final table, best first. */
  rows(mvp) { const s = this.sim, me = this.me; return s.ranking().map(a => ({ name: a.name, tag: a.tag, look: a.look, kills: a.kills, deaths: a.deaths, assists: a.assists, dealt: a.dealt, me: a === me, mvp: a === mvp, crew: s.ships ? s.ships[a.team].name : '', foe: !!s.mode.teams && a.team !== me.team })); }
  flush() { if (this.dmg > 0) { this.quest('damage', {}, this.dmg); this.dmg = 0; } }

  // --------------------------------------------------------------------------------------------------------- every frame
  update(dt, real) {
    if (this.reel) { this.reel.frame(real); return; } const s = this.sim; let me = this.me; if (!s) return; let sp = 1; const all = this.air ? [] : null; if (this.slow > 0) { this.slow -= real; sp = .28; } const paused = this.paused && this.alone; if (this.air) this.air.frame(paused ? 0 : dt); const hold = this.air && this.air.flying && !this.air.ground && this.alone; if (!paused && !hold) this.acc = Math.min(this.acc + dt * sp, .15); const inp = this.input, play = this.mode === 'play' && me.alive; if (!paused && play) inp.look(me, this.view, this.prof.d.set); const C = this.cheat, solo = this.alone && !this.ranked;
    while (this.acc >= DT && !hold) {
      this.acc -= DT; if (play && me.alive) inp.write(me.in, this); else Object.assign(me.in, STILL); if (this.hold && !me.alive) me.deadT = Math.min(me.deadT, .2); this.view.before(); if (this.net) this.net.before(DT);
      if (solo && me.alive) { if (C.god) { me.shield = Math.max(me.shield, .05); me.hp = me.max; } if (C.ammo) { const g = s.gun(me), w = g && s.wpn(me); if (w && w.mag) { g.mag = w.mag; me.reload = null; } } if (C.ammo && me.leth) me.leth.n = Math.max(me.leth.n, me.leth.max); if (C.cd) me.cd.fill(0); }
      if (me.in.use && me.alive) this._use(); else if (me.alive && s.rules && s.rules.use && (me.in.useH || me.in.useP)) s.rules.use(me, me.in); if (this.air) this.air.before(DT); if (s.host) { if (C.freeze && solo) { for (const a of s.list) if (a.kind === 'bot') Object.assign(a.in, STILL); } else this.brains.step(DT); } s.step(); if (this.net) this.net.after(DT); const ev = s.ev.splice(0); if (this.mode === 'menu') this.tape = null; else { if (!this.tape || ev.some(e => e.t === 'round')) this.tape = new Tape(s, this.S.id, null, me); if (all) all.push(...ev); else this.tape.step(ev); } for (const e of ev) { this.view.event(e); this.event(e); } if (!this.net) s.net.length = 0; me = this.me; if (s !== this.sim) break;
    }
    if (this.air && all && !paused && this.tape && this.sim === s) this.tape.drift(dt * sp, all); if (this.wait && this.sim === s) { this._seat(); if (this.sim !== s) return; }
    if (this.sim !== s) return this.update(0, 0); if (!paused) { if (this.k.left > 0 && play) { this.k.left -= dt / STREAK; if (this.k.left <= 0) { this.k.left = 0; this.k.mult = 1; } } this.noteT -= dt; }
    if (!this.air) { if (s.state === 'over' && s.host && !s.mode.big && s.endT > NEXT && this.mode !== 'over') this.nextRound(); const L = Math.ceil(s.left); if (s.state === 'live' && play && L !== this.warned && (L <= 10 || L === 30 || L === 60)) { this.warned = L; if (L > 10) this.hud.shout(L === 60 ? 'ONE MINUTE LEFT' : '30 SECONDS LEFT', '', '#fff'); if (L > 0) this.snd.play(L > 10 ? 'beep' : 'tick', { v: .5 }); } }
    this.sec += dt; if (this.sec > 1) { this.sec -= 1; this.flush(); if (!this.alone && this.mode !== 'menu') this.match.real = 1; if (!document.hidden) this.prof.played(1); if (++this.saveT > 12) { this.saveT = 0; this.prof.save(); } else if (!this.saveT) this.saveT = 1; }
    if (this.mode === 'spec' && !this.spec) this.spectate(0); // whoever you watch stays the one you watch, dead or alive: only the arrows change that
    if (this.mode === 'dead' && !this.lost && s.state === 'live' && s.ships && s.rules.out(me)) { this.lostT += dt; if (this.lostT > 2.8) this._lost(); }
    this.ask = play && s.rules && s.rules.prompt ? s.rules.prompt(me) : null; this.drop = play && !this.ask && !me.sick ? this.view.fx.nearDrop(me) : null; this.view.frame(paused ? 0 : dt * sp, paused ? 1 : this.acc / DT, { mode: this.mode === 'over' ? (me.alive ? 'play' : 'dead') : this.mode, me, spec: this.spec, air: this.air });
  }
  /** Watch a match that is over. The one behind the menu waits until the tape is put away. */
  watch(tape, on) { tape.done = true; const r = new Reel(tape, this, on); this.reel = r; this.ov.clear(); this.view.attach(r.sim); if (tape.air) { this.view.airIn(); } r.seek(r.start); r.play = true; this.set('replay'); return r; }
  unwatch() { const r = this.reel; if (!r) return; this.reel = null; if (r.tape.air) this.view.airOut(); r.close(); this.view.attach(this.sim); if (this.mode === 'replay') this.set('menu'); if (r.on.gone) r.on.gone(); }
  /** Developer tool: drop every bot in the match. */
  nuke() { const s = this.sim, me = this.me; if (!this.alone || this.ranked || this.mode !== 'play' || !me.alive) return false; const g = s.gun(me); let n = 0; for (const a of s.list) if (a.alive && a.kind === 'bot' && s.foes(me, a)) { a.shield = 0; s.hurt(a, 9999, me, { w: g ? g.id : 'knife', head: false, crit: false, x: a.x, y: a.y + 1.1, z: a.z }); n++; } return n > 0; }
  _use() { const d = this.view.fx.nearDrop(this.me), s = this.sim, a = this.me; if (!d) return; const old = s.pickup(a, d.id, d.skin, d.mods); this.quest('grab'); this.view.fx.take(d); if (old) this.view.fx.drop(old.id, old.skin, a.x, a.y, a.z, -Math.sin(a.yaw) * 2.2, -Math.cos(a.yaw) * 2.2, old.mods); }
  hudState() { const s = this.sim; return { sim: s, me: this.me, mode: this.mode, coins: this.prof.d.coins, W: s.W, nav: this.S.nav, see: id => this.ov.see.get(id), god: this.cheat.god, hid: !!this.view.hid, air: this.air ? this.air.hud() : null, streak: this.k, drop: this.drop, note: this.noteT > 0 ? this.note : '', scoped: this.view.vm.scoped }; }
}
export { MODES };
