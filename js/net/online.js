// Online play. Everyone moves and shoots for their own player, and the owner of a player has the last word on their health.
// Whoever has been in the match longest is its host: they also run the bots and keep the score. If they leave, the next in line takes over.
import { Brains } from '../game/bots.js';
import { RESPAWN } from '../game/sim.js';
import { MV } from '../game/movement.js';
import { WEAPONS } from '../data/weapons.js';
import { MODES } from '../data/modes.js';
import { MAPS } from '../world/env.js';
import { clamp, damp, wrapPi, lerp } from '../util.js';
import { rankOf } from '../data/ranks.js';
import * as C from './codec.js';
import * as B from './big.js';
import { pageRooms, socketRooms } from './rooms.js';

const F = C.F, STALE = 3000, KEEP = 2500, ROOM = 5600, FAST = 66, SOON = 33, COUNT = ['kills', 'deaths', 'assists', 'caps'], isBot = id => typeof id === 'string' && /^b\d{1,5}$/.test(id), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Somebody else in the room and everything they have told us lately. */
class Peer {
  constructor(id) { this.id = id; this.sid = C.shortId(id); this.who = null; this.seen = -1e9; this.t = -1; this.off = null; this.jit = 20; this.delay = 130; this.seq = -1; this.q = []; this.buf = new Map(); this.r = null; this.b = null; }
  hear(d, now) {
    if (d.i !== this.ri) { this.ri = d.i; const k = JSON.stringify(d.i); if (k !== this.rk) { this.rk = k; this.who = C.readWho(d.i); } }
    if (!d.r) this.r = null; else if (!this.r || d.r.v !== this.r.v) { this.r = C.readRound(d.r); if (this.r) this.r.open = !!d.r.y; } if (!d.b) this.b = null; else if (!this.b || d.b[0] !== this.b.v) this.b = typeof d.b[2] === 'string' ? B.readCrew(d.b) : C.readBots(d.b); this.u = typeof d.u === 'string' ? d.u : ''; if (Array.isArray(d.z) && Array.isArray(d.z[2])) this.z = d.z; else this.z = null;
    const s = d.s; if (Array.isArray(s) && Number.isFinite(s[0]) && s[0] !== this.t) {
      const t = s[0], o = now - t; if (t < this.t) { this.buf.clear(); this.off = null; } this.t = t; this.seen = now; if (this.off === null || o < this.off) this.off = o; else this.off += (o - this.off) * .004; this.jit = Math.max(this.jit * .985, Math.min(o - this.off, 400));
      const keep = (id, q) => { let L = this.buf.get(id); if (!L) this.buf.set(id, L = []); L.push(q); if (L.length > 40) L.splice(0, L.length - 40); }; if (typeof s[1] === 'string') { for (const q of B.birds(s[1], [this.sid], t)) keep(q.id, q); if (this.b && s[3] === this.b.v) for (const q of B.birds(s[2], this.b.list.map(b => b.id), t)) keep(q.id, q); this.fly = typeof s[4] === 'string' ? { t, me: B.jets(s[4], 1)[0], all: typeof s[5] === 'string' ? B.jets(s[5], 64) : null } : null; }
      else for (const r of s.slice(1, 16)) { const q = C.readRow(r, t); if (!q) continue; const id = q.id === 0 ? this.sid : isBot(q.id) ? q.id : null; if (id) keep(id, q); }
    }
    const e = Array.isArray(d.e) ? d.e.filter(m => Array.isArray(m) && Number.isFinite(m[0])) : []; if (this.seq < 0) this.seq = e.length ? e[e.length - 1][0] : 0; else for (const m of e) if (m[0] > this.seq) { this.seq = m[0]; if (this.q.length < 200) this.q.push(m.slice(1)); }
  }
}

const SOLO = 'You and bots. Invite friends to play together';
export class Online {
  /** o: { prof, stage, ses, toast } */
  constructor(o) {
    this.o = o; this.kit = null; this.room = null; this.peers = new Map(); this.bySid = new Map(); this.state = 'off'; this.sid = 'me'; this.modeId = 'tdm'; this.map = 'canal'; this.tier = -1; this.code = ''; this.mid = ''; this.hp = null; this.tk = 0; this.j = Date.now(); this.out = []; this.n = 0; this.cnt = new Map(); this.clk = 0; this.last = 0; this.slowT = 0; this.free = 0; this.near = 0; this.down = 0; this.v = 1; this.sent = {}; this.hid = false; this.seenWho = new Set(); this.retry = 0; this.why = ''; this.line = 'Offline: you and bots';
    const me = this; this.info = { get online() { return me.on; }, get words() { return me.line; }, humans: () => me.humans(), count: (id, map) => me.count(id, map), countRank: r => me.countRank(r), get can() { return !!me.kit && !me.kit.dead; }, get code() { return me.code; }, get why() { return me.why; } };
  }
  get ses() { return this.o.ses; }
  get on() { return this.state === 'host' || this.state === 'guest'; }
  /** Real people in this match besides me. */
  humans() { return this.on ? this.near : 0; }
  /** How many people are playing a mode right now. */
  count(id, map) { if (!this.kit) return 0; let n = 0; this.kit.lobby.each((_, d) => { if (d.mode === id && !d.closed && !(d.rk >= 0) && (!map || d.map === map)) n++; }); if (this.modeId === id && !this.code && this.tier < 0 && this.on && (!map || this.map === map)) n++; return n; }
  /** How many others of a rank are playing ranked right now. */
  countRank(r) { let n = 0; if (this.kit) this.kit.lobby.each((_, d) => { if (d.rk === r) n++; }); return n; }
  hello() { this.whoK = ''; }

  // ------------------------------------------------------------------------------------------------- getting connected
  async start(board, store) {
    const c = window.claude; this.line = 'Connecting...'; if (c && c.use) { this._cloud(c, board, store).catch(() => {}); this.kit = await pageRooms().catch(() => null); }
    else if (document.querySelector('meta[name="bloody-feather-server"]')) { const far = document.querySelector('meta[name="bloody-feather-online"]'), base = far ? far.content : location.href; board.api = far ? new URL('api/scores', base).href : new URL('api/scores', base).pathname; const u = new URL('ws', base); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; const acct = this.o.acct; if (acct) await acct.open(window.desktop && !far ? null : new URL('.', base).href).catch(() => {}); this.kit = await socketRooms(u.href.split('#')[0], acct).catch(() => null); }
    if (!this.kit) { this.line = 'Offline: you and bots'; if (c && c.use) { this.why = 'For online matches, the owner of this page has to give you more than view access.'; this.o.toast('Playing against bots', null, 'people', this.why); } return; } this.kit.lobby.change = () => {}; await this.go();
  }
  /** Saved progress and the shared leaderboard, when the page has somewhere to keep them. */
  async _cloud(c, board, store) { const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; board.db = db; board.id = id; if (await store.link(db.doc(`data/users/${id}/save`), this.o.prof)) this.o.toast('Progress loaded', null, 'cloud', 'Welcome back!'); board.submit(); }
  /** Join the room for the chosen mode. Full rooms overflow into the next one. */
  async go() {
    const tk = ++this.tk, big = this.big; if (this.room) { this.room.leave(); this.room = null; } this.peers.clear(); this.bySid.clear(); this.near = 0; if (!this.kit) return; this._lobby(); if (!this.code) { this.state = 'off'; this.retry = 0; this.line = SOLO; return; } /* no strangers: people meet only in a friend's lobby */ this.state = 'join'; this.line = 'Looking for your friends...'; const base = 'p-' + this.code + (big ? '-' + this.modeId + '-' + this.map : ''), size = big ? 12 : this.code ? 10 : MODES[this.modeId].size;
    for (let i = 1; i <= 9; i++) {
      let room; try { room = await this.kit.join(i === 1 ? base : base + '-' + i); } catch { if (tk === this.tk) { this.state = 'off'; this.line = 'Offline: you and bots'; this.retry = performance.now() + 9000; } return; } for (let k = 0; k < 80 && !room.id; k++) await new Promise(n => setTimeout(n, 100)); if (tk !== this.tk) { room.leave(); return; } if (!room.id) { room.leave(); this.state = 'off'; this.line = 'Offline: you and bots'; this.retry = performance.now() + 9000; return; }
      this.room = room; this.j = Date.now(); this.sid = C.shortId(room.id); this.peers.clear(); this.bySid.clear(); this.sent = {}; this.whoK = ''; this.last = 0; this.out.length = 0; room.change = () => this._hear(); this._hear(); this._send(performance.now());
      for (let k = 0; k < 13; k++) { await new Promise(n => setTimeout(n, 100)); if (tk !== this.tk) return; if (k > 4 && this._active(performance.now()).some(p => p.r)) break; } if (this._active(performance.now()).filter(p => p.who.j < this.j || p.who.j === this.j && p.id < room.id).length < size) break; room.leave(); this.room = null;
    }
    if (this.room) { this.state = this.hid ? 'away' : 'choose'; this.free = 0; } else { this.state = 'off'; this.line = 'Offline: you and bots'; }
  }
  /** Everyone on the page shares one lobby: it carries who they are, what they play and any trade they are in. */
  _lobby() { const d = this.o.prof.d; this.lobby({ mode: this.modeId, map: this.map, closed: this.code ? 1 : null, rk: this.tier >= 0 ? this.tier : null, playing: this.ses.mode === 'play' ? 1 : null, name: C.packWho(d, this.ses.me.load, 0).n, look: C.packLook(d.look), lv: d.lv }); }
  lobby(patch) { if (this.kit) this.kit.lobby.send(patch); }
  get myId() { return this.kit ? this.kit.lobby.id : null; }
  people() { const L = []; if (this.kit && !this.kit.dead) this.kit.lobby.each((id, d) => { if (typeof d.name === 'string') L.push({ id, name: C.readWho({ n: d.name }).name, look: C.readLook(d.look), lv: Math.max(1, Math.min(9999, d.lv | 0)), mode: d.mode, x: d.trade }); }); return L.slice(0, 60); }
  _hear() { const now = performance.now(), on = new Set(); this.room.each((id, d) => { on.add(id); let p = this.peers.get(id); if (!p) { this.peers.set(id, p = new Peer(id)); this.bySid.set(p.sid, p); } p.hear(d, now); }); for (const [id, p] of this.peers) if (!on.has(id)) { this.peers.delete(id); this.bySid.delete(p.sid); this.slowT = 0; } }
  _active(now) { return [...this.peers.values()].filter(p => p.who && !p.who.away && now - p.seen < STALE); }

  // ---------------------------------------------------------------------------------------------- choices from the menu
  /** Play another mode or map. Resolves to false when this room's host decides that. */
  async mode(id, map, ranked) {
    const rk = ranked ? rankOf(this.o.prof.d.rp).r : -1, s = this.ses, M = MODES[id], stage = this.o.stage, big = !!(M.air || M.big); map = M.map || (MAPS[map] ? map : this.map); if (M.maps && !M.maps.includes(map)) map = M.maps[0]; if (this.code && this.on && !big && !this.big) {
      if (this.state !== 'host') { this.o.toast('The room\'s host picks the mode', null, 'people', 'Leave the match to play something else.'); return false; } this.modeId = id; this.map = map; if (stage.id === map) s.nextRound(id); else await s.travel(map, id, () => { this.mid = ''; this._host(); }); this._lobby(); return true; }
    if (id === this.modeId && map === this.map && rk === this.tier && stage.id === map && (big || id === s.modeId)) return true; this.modeId = id; this.map = map; this.tier = rk; this._solo(); s.ranked = rk >= 0; if (this.room) { this.tk++; this.room.leave(); this.room = null; this.state = 'off'; } await s.travel(map, id); this.go(); return true;
  }
  async private(code) { const s = this.ses; if (code === this.code) return; this.code = code; this.mates = false; this.tier = -1; this.ses.ranked = false; if (this.big) { this.go(); return; } const guest = !s.sim.host; this._solo(); if (guest || !code && (s.modeId !== this.modeId || this.o.stage.id !== this.map)) await s.travel(this.map, this.modeId); this.go(); }
  /** A lobby starts: everybody goes to the same mode and map first and meets in the lobby's own room. */
  async party(code, id, map, split, rk) {
    const M = MODES[id], s = this.ses; if (!M || M.air) return false; map = M.map || (MAPS[map] ? map : this.map); if (M.maps && !M.maps.includes(map)) map = M.maps[0]; this.tk++; if (this.room) { this.room.leave(); this.room = null; } this.state = 'off'; this.code = code; this.mates = !split; const was = s.ranked; this.tier = rk ? rankOf(this.o.prof.d.rp).r : -1; s.ranked = !!rk; this._solo(); this.modeId = id; this.map = map; if (this.o.stage.id !== map || s.modeId !== id || rk || was) await s.travel(map, id); await this.go(); return this.code === code;
  }
  /** The team for somebody new. Friends from a lobby stay together while there is room, unless they chose to play against each other. */
  side(s, m) { if (this.code && this.mates && m.mode.teams && !(m.rules && m.rules.seat)) { let n = 0; for (const a of m.actors.values()) if (a.human && a.team === s.me.team) n++; if (n < m.mode.size / 2) return s.me.team; } return s.seat(); }
  /** Wait until we know our place in the room: in a big battle that means the leader's battle is open. */
  async settled(lead, ms = 9000) { const t = performance.now(); while (performance.now() - t < ms) { if (!this.room) return; if (this.big ? lead || this._open(performance.now()).length : this.on) return; await new Promise(n => setTimeout(n, 150)); } }
  /** The tab went to the background: browsers stop our clock there, so hand the match over and step out. */
  away(on) { this.hid = on; if (!this.room || this.state === 'join') return; if (on) { this.state = 'away'; this.last = 0; this._send(performance.now()); } else if (this.state === 'away') { this.state = 'choose'; this.free = 0; this.clk = performance.now(); this.last = 0; for (const p of this.peers.values()) p.q.length = 0; this._hear(); } }

  // ------------------------------------------------------------------------------------------------ the big battles
  get big() { const M = MODES[this.modeId]; return !!(M.big || M.air); }
  /** Is there a big battle on this screen that others can share? */
  get field() { const s = this.ses, m = s.sim, a = s.air; return !!m && s.mode !== 'menu' && this.big && s.modeId === this.modeId && (a ? !a.dead : m.mode.big && (m.state === 'live' || m.endT < 2.5)); }
  _open(now, any) { return this._active(now).filter(p => p.r && p.b && p.z && p.r.mode === this.modeId && p.r.map === this.map && !p.r.over && (any || p.r.open && p.r.x !== this.was)).sort((a, b) => a.who.j - b.who.j || (a.id < b.id ? -1 : 1)); }
  /** PLAY was pressed: step into a battle that is still young enough. False when there is none, then we start our own and others may come. */
  enter(mode) { if (!this.room || mode !== this.modeId || this.state !== 'choose' && this.state !== 'wait') return false; const h = this._open(performance.now())[0]; if (!h) return false; this._join(h); return true; }
  _join(h) {
    const s = this.ses, r = h.r; this.mid = r.x; this.hp = h; this.free = 0; s.enlist(r.mode, this.sid, h.b.seed); const m = s.sim; for (const p of this.peers.values()) p.q.length = 0; m.round = r.n; m.left = this._left(h); m.score = r.score.slice(); this.state = 'guest'; this.sync = this.syncB = this.zv = -1; s.net = this; this._sync(h, true); this.last = 0;
  }
  /** Has the host given us a place yet? */
  get seated() { const h = this.hp; return !!(h && h.r && h.z && h.r.people.some(q => q.id === this.sid)); }
  /** Out of the battle, on purpose or because it is over. Whoever is left carries on without us. */
  quit() { if (!this.big || !this.mid) return; if (this.modeId !== 'conquer') this.was = this.mid; const s = this.ses; this.mid = ''; this.hp = null; this.free = 0; this.last = 0; if (s.net === this) s.net = null; if (this.on || this.state === 'wait') this.state = 'choose'; }
  /** One host for each battle. When it goes, the next in line takes over where everything stands. */
  _muster(now) {
    const s = this.ses, first = (a, b) => a.who.j - b.who.j || (a.id < b.id ? -1 : 1), me = { who: { j: this.j }, id: this.room.id }; if (!this.field) { if (this.on) this.quit(); return; }
    const all = this._open(now, 1), same = this.mid ? all.find(p => p.r.x === this.mid) : null; if (same && s.net === this && (this.state !== 'host' || first(same, me) < 0)) { this.free = 0; if (this.state !== 'guest' || this.hp !== same) this._attach(same); return; }
    if (this.state !== 'guest' && now - (s.begun || 0) < 6000) { const h = this._open(now)[0]; if (h && h.r.x !== this.mid && (this.state !== 'host' || first(h, me) < 0)) { this._join(h); this.o.toast('Joined a live battle', null, 'people', 'You are now playing with your friends.'); return; } } if (this.state === 'host') return;
    if (this.state === 'guest') { if (s.sim.state !== 'live') return; if (!this.free) this.free = now; const line = this._active(now).filter(p => p.u === this.mid).concat(me).sort(first); if (now - this.free < 250 + line.indexOf(me) * 700) return; } this._host();
  }
  _attach(h) { const s = this.ses; if (s.sim.host) { s.sim.host = false; for (const a of s.sim.list) if (a.kind === 'bot') { a.kind = 'net'; a.mine = false; a.bot = true; } } this.hp = h; this.state = 'guest'; this.sync = this.zv = -1; }

  // ------------------------------------------------------------------------------------------------ who runs the match
  _pick(now) {
    if (this.big) { this._muster(now); return; }
    const first = (a, b) => a.j - b.j || (a.id < b.id ? -1 : 1), on = this._active(now), me = { j: this.j, id: this.room.id }, of = p => ({ j: p.who.j, id: p.id, p }), claims = on.filter(p => p.r).map(of).sort(first);
    if (this.state === 'host') { if (claims.length && first(claims[0], me) < 0) { this.state = 'choose'; this.last = 0; } return; } if (claims.length) { this.free = 0; this._follow(claims.find(c => c.p === this.hp)?.p || claims[0].p); return; }
    if (!this.free) this.free = now; const line = on.filter(p => !p.who.wait).map(of).concat(me).sort(first); if (now - this.free >= line.indexOf(me) * 900) this._host();
  }
  /** Run the match from here. Bots that somebody else was running carry on where they stand. */
  _host() { const s = this.ses; this.free = 0; this.hp = null; if (!this.mid || !s.net) this.mid = Math.random().toString(36).slice(2, 10); this.state = 'host'; this._bots(); this._rename(); s.net = this; this.v++; this.last = 0; this.bk = this.rk = this.zk = ''; }
  _bots() { const s = this.ses, m = s.sim; if (m.host) return; m.host = true; m.level = this.o.prof.d.set.bots; for (const a of m.list) if (a.bot && a.kind === 'net') { a.kind = 'bot'; a.mine = true; a.next = m.time + .4; a.lastShot = m.time; s.bn = Math.max(s.bn, +a.id.slice(1) + 1); } s.brains = new Brains(m, this.o.stage.nav); if (m.rules && m.rules.adopt) m.rules.adopt(); if (s.air) s.air.adopt(); }
  _rename() { const s = this.ses, m = s.sim, a = s.me; if (a.id === this.sid) return; const old = a.id; a.id = this.sid; m.actors = new Map([...m.actors.values()].map(b => [b.id, b])); for (const f of m.flags) if (f.by === old) f.by = a.id; for (const S of m.ships || []) { if (S.helm === old) S.helm = a.id; if (S.by === old) S.by = a.id; for (const g of S.guns) if (g.by === old) g.by = a.id; } s.view.drop(old); }
  /** Play in a match somebody else runs. Nobody is pulled out of a fight for it: we wait for a quiet moment. */
  _follow(h) {
    const s = this.ses, r = h.r; if (this.state === 'guest' && this.hp === h && this.mid === r.x || this.trip) return; if (this.mid === r.x && s.net === this) { if (s.sim.host) { s.sim.host = false; for (const a of s.sim.list) if (a.kind === 'bot') { a.kind = 'net'; a.mine = false; a.bot = true; } } this.hp = h; this.state = 'guest'; this.sync = -1; return; }
    if (s.mode === 'play' && this.code && s.net === this) { s.me.alive = false; s.set('dead'); s.hud.died(null); } // the room moved on: go along
    if (s.mode === 'play' || s.mode === 'over') { if (this.state !== 'wait') { this.state = 'wait'; s.net = null; this.last = 0; for (const a of s.sim.list) if (a.human && a !== s.me) s.sim.remove(a.id); s.fill(); } return; }
    if (r.map !== this.o.stage.id) { this.trip = true; s.travel(r.map, r.mode).catch(() => {}).finally(() => { this.trip = false; }); return; }
    const was = s.mode; s.begin(r.mode, this.sid, true); for (const p of this.peers.values()) p.q.length = 0; const m = s.sim; this.modeId = this.code ? this.modeId : r.mode; m.round = r.n; m.left = this._left(h); m.score = r.score.slice(); if (r.over) { m.state = 'over'; m.endT = r.end; m.winner = r.win; } this.mid = r.x; this.hp = h; this.state = 'guest'; this.sync = -1; s.net = this; this._sync(h, true);
    if (was === 'dead') { s.me.inMenu = false; s.me.deadT = RESPAWN - .8; this.o.toast('Joined a live match', null, 'people', 'You are now playing with your friends.'); } else if (was === 'spec') s.spectate(0);
  }
  /** Back to a match of our own, keeping the score and the bots. */
  _solo() { const s = this.ses, m = s.sim; if (!m) return; s.net = null; this.mid = ''; this.hp = null; this.near = 0; this._bots(); for (const a of m.list) if (a.human && a !== s.me) this._gone(a); m.net.length = 0; s.fill(); }
  _gone(a) { const s = this.ses, m = s.sim; m.remove(a.id); if (m.host && m.rules && m.rules.leave) m.rules.leave(a, s); }
  _left(h) { const r = h.r; return r.over ? r.left : Math.max(0, r.left - Math.max(0, performance.now() - h.off - r.q) / 1000); }
  _person(p, team) { const m = this.ses.sim, w = p.who; let a = m.actors.get(p.sid); if (!a) { a = m.add({ id: p.sid, name: w.name, kind: 'net', team, look: w.look, load: w.load, tag: w.tag, inMenu: true }); a.wk = w.key; if (m.rules && m.rules.side) { a.team = 0; m.rules.side(a, team); } if (!this.seenWho.has(p.id) && performance.now() - this.t1 > 2500) this.o.toast(w.name + ' joined', null, 'people'); this.seenWho.add(p.id); } else { if (a.wk !== w.key) { a.wk = w.key; a.name = w.name; if (!a.sick) { a.look = w.look; a.load = w.load; } a.tag = w.tag; } if (m.rules && m.rules.side) m.rules.side(a, team); else a.team = team; } return a; }

  /** Host: give arriving people a seat, let bots leave for them, and fill up again when somebody goes. */
  _duty(now) {
    const s = this.ses, m = s.sim, on = this._active(now).filter(p => !p.who.wait && (!this.big || p.u === this.mid)), ids = new Set(on.map(p => p.sid)); for (const p of on) { const a = m.actors.get(p.sid); this._person(p, a ? a.team : this.side(s, m)); } for (const a of m.list) if (a.human && a !== s.me && !ids.has(a.id)) this._gone(a); s.fill();
    if (m.mode.size <= 2) { const n = m.list.filter(a => a.human && !a.inMenu).length; if (n > 1 && this.duo < 2 && m.state === 'live') s.nextRound(); this.duo = n; }
  }
  /** Guest: bring our copy of the match in line with the host's. */
  _sync(h, hard) {
    const s = this.ses, m = s.sim, r = h.r, me = s.me; if (!r) return; if (h.z && m.mode && (m.mode.big || s.air) && h.z[0] !== this.zv && r.x === this.mid) this._state(h, hard); if (r.v === this.sync && (!h.b || h.b.v === this.syncB)) return; this.sync = r.v; this.syncB = h.b ? h.b.v : 0; if (r.x !== this.mid) return;
    if (r.n !== m.round || r.mode !== s.modeId) { s.modeId = r.mode; m.newRound(r.mode, { left: this._left(h), score: r.score.slice() }); m.round = r.n; for (const a of m.list) a.tally = null; hard = true; }
    const keep = new Set([me.id]); for (const q of r.people) { if (q.id === me.id) { if (m.rules && m.rules.side) { if (hard || me.inMenu) { m.rules.side(me, q.team); } } else if (me.team !== q.team) { me.team = q.team; if (me.alive) { me.alive = false; me.deadT = RESPAWN; } } continue; } const p = this.bySid.get(q.id); if (!p || !p.who) continue; keep.add(q.id); this._person(p, q.team); }
    if (h.b && h.b.seed !== undefined) { if (s.crew !== h.b.seed) { s.crew = h.b.seed; m.wear = B.wearOf(s.crew); } for (const b of h.b.list) { keep.add(b.id); let a = m.actors.get(b.id); if (!a) { const q = B.recruit(s.crew, b.n); a = m.add({ id: b.id, name: q.name, kind: 'net', team: b.team, look: q.look, load: q.load, tag: q.tag }); a.human = false; a.bot = true; if (m.rules && m.rules.side) { a.team = 0; m.rules.side(a, b.team); } } else if (m.rules && m.rules.side) m.rules.side(a, b.team); else a.team = b.team; }
      if (r.c === h.b.v && r.tally) r.stats = B.readTally(r.tally, [...r.people.map(q => q.id), ...h.b.list.map(b => b.id)]); }
    else for (const b of h.b ? h.b.list : []) { keep.add(b.id); const k = `${b.name}|${b.look}|${b.load}`; let a = m.actors.get(b.id); if (a && a.wk !== k && a.kind === 'net' && a.wk !== undefined) { m.remove(b.id); a = null; } if (!a) { a = m.add({ id: b.id, name: b.name, kind: 'net', team: b.team, look: C.readLook(b.look), load: C.readLoad(b.load), tag: C.tagOf(b.tag) }); a.human = false; a.bot = true; } a.wk = k; a.team = b.team; }
    for (const a of m.list) if (!keep.has(a.id) && !(m.mode.big && a.human && this._active(performance.now()).some(p => p.sid === a.id && p.u === this.mid))) m.remove(a.id); for (const k of r.stats) { const a = m.actors.get(k.id); if (!a) continue; for (const f of COUNT) this._count(a, f, k[f], hard); a.dealt = Math.max(a.dealt, k.dealt); if (a !== me) a.rung = k.rung; }
    m.score = r.score.slice(); if (r.over) { if (m.state === 'live') { m.left = r.left; m.end(r.win ? r.win.team : -1, r.win && r.win.who ? m.actors.get(r.win.who) : null); m.endT = r.end; } } else { const l = this._left(h); if (Math.abs(l - m.left) > .5) m.left = l; }
    r.flags.forEach((q, i) => { const f = m.flags[i]; if (!f) return; const same = (f.by || null) === q.by && !!f.away === q.away; f.odd = same ? 0 : (f.odd || 0) + 1; if (same || f.odd < 3) return; f.odd = 0; for (const a of m.list) if (a.flag === i) a.flag = -1; f.by = q.by; f.away = q.away; f.t = 0; f.x = q.x; f.y = q.y; f.z = q.z; const c = q.by && m.actors.get(q.by); if (c) c.flag = i; });
  }

  /** Points, gates, hulls and jets, and the clock the waves run on. */
  _state(h, hard) {
    const s = this.ses, m = s.sim, z = h.z, age = Math.max(0, performance.now() - h.off - z[1]) / 1000; this.zv = z[0]; const t = +z[2][0] / 100 + age; if (Number.isFinite(t)) { const e = t - m.time; if (hard || Math.abs(e) > .6) { m.time = t; for (const a of m.actors.values()) { a.next = Math.min(a.next, t); } } else m.time += e * .08; } const L = z[2].slice(1); if (s.air) s.air.read(L, age, hard); else if (m.rules) m.rules.read(L, age, hard);
  }

  /** The host's totals can arrive before or after the news of the same kill. Keep track of which came first, so nothing counts twice. */
  _count(a, f, v, hard) { const now = performance.now(), T = a.tally || (a.tally = {}), q = T[f] || (T[f] = { n: 0, t: 0, over: 0 }), d = v - a[f]; if (d > 0) { a[f] = v; if (now - q.t > KEEP) q.n = 0; if (!hard) { q.n += d; q.t = now; } q.over = 0; } else if (d < 0) { if (hard || q.over && now - q.over > 2000) { a[f] = v; q.over = 0; } else if (!q.over) q.over = now; } else q.over = 0; }
  _tell(m, e) {
    const L = e[0] === 'k' ? [[e[1], 'kills'], [e[2], 'deaths'], [e[5], 'assists']] : e[0] === 'f' && (e[1] === 1 || e[1] === 3 && m.tags.some(q => q.id === e[3] && q.team !== (m.actors.get(e[2]) || q).team)) ? [[e[2], 'caps']] : [], was = L.map(([id, f]) => { const a = m.actors.get(id); return a && a.tally && a.tally[f] ? [a, f, a[f], a.tally[f]] : null; });
    m.apply(e); const now = performance.now(); for (const w of was) if (w && w[0][w[1]] > w[2] && w[3].n > 0 && now - w[3].t < KEEP) { w[0][w[1]]--; w[3].n--; }
  }

  // --------------------------------------------------------------------------------------------------- every frame, step
  tick(dt) {
    const s = this.ses, now = performance.now(); if (!this.kit) return; if (this.trip && !this.room) return; if (!this.room) { if (this.retry && now > this.retry && !this.kit.dead) { this.retry = 0; this.go(); } return; } if (this.state === 'join') { this._send(now); return; }
    if (this.room.dead) { this._solo(); this.room.leave(); this.room = null; this.state = 'off'; this.line = 'Offline: you and bots'; if (!this.kit.dead) this.retry = now + 5000; return; }
    if (!this.room.up) { this.down += dt; if (this.down > 2.5 && this.state !== 'lost') { this._solo(); this.state = 'lost'; this.line = 'Reconnecting...'; } return; } if (this.state === 'lost') { this.down = 0; this.go(); return; } this.down = 0; if (this.state === 'away') return;
    this.slowT -= dt; if (this.slowT <= 0) { this.slowT = .1; const n0 = this.near; this._pick(now); this.near = this.on ? this._active(now).filter(p => !p.who.wait && (!this.big || p.u === this.mid)).length : this._active(now).length; if (this.near && !n0) this.last = 0; if (this.state === 'host') this._duty(now); else if (this.state === 'guest') this._sync(this.hp); if (!this.t1 && this.on) this.t1 = now;
      const n = this.humans(); this.line = this.big && !this.on ? this._words(now) : this.state === 'wait' ? 'Your friends are playing: you join after this life' : !this.on ? 'Looking for your friends...' : 'Lobby: ' + (n ? plural(n + 1, 'player') : 'waiting for your friends'); const k = this.modeId + this.code + (s.mode === 'play') + this.map + this.tier + this.o.prof.d.name + this.o.prof.d.look + this.o.prof.d.lv; if (k !== this.lk) { this.lk = k; this._lobby(); } for (const p of this.peers.values()) p.delay = damp(p.delay, clamp(FAST * 1.35 + p.jit + 12, 95, 320), 1.2, .1); }
    this._send(now);
  }
  /** What the menu says about a big battle. */
  _words(now) { const h = this._open(now)[0], r = 'Lobby: '; if (h) { const n = h.r.people.length; return `${r}${plural(n, 'player')} in battle now. Press PLAY to join`; } const L = this._active(now), n = L.filter(p => !p.u).length; return r + (n ? `${plural(n, 'player')} waiting. Press PLAY and they can join you` : L.length ? 'A battle is almost over. Press PLAY to start the next one' : 'Online: press PLAY and others can join you'); }
  /** Before a simulation step: hear the news, then move everyone who lives on another computer. */
  before(dt) {
    const m = this.ses.sim, now = performance.now(); this.clk += dt * 1000; const er = now - this.clk; this.clk += Math.abs(er) > 250 ? er : er * .06; for (const p of this.peers.values()) if (p.q.length) this._news(p, m); for (const a of m.actors.values()) if (a.kind === 'net') this._move(a, m, dt, now);
  }
  _news(p, m) { const host = p === this.hp, owns = id => id === p.sid || host && isBot(id) && !!m.actors.get(id) && !m.actors.get(id).mine; for (const e of p.q.splice(0)) { if (!C.fair(e, owns, host, this.big)) continue; if (this.big && this._war(p, m, e)) continue; if (e[0] === 'w') { const B = p.buf.get(e[1]); if (B) B.splice(0, B.length - 1); const a = m.actors.get(e[1]); if (a) { a.odd = 0; a.known = 1; } } this._tell(m, e); } }
  /** News that only big battles have. True when it is dealt with. */
  _war(p, m, e) { const a = m.actors.get(e[1]), R = m.rules, air = this.ses.air; if (p.u !== this.mid) return true; switch (e[0]) { case 'q': if (a && R && R.news) R.news(a, e[2], e[3], e[4]); return true; case 'c': if (a && R && R.shell) R.shell(a, e[2], ...e.slice(3, 9)); return true; case 'y': if (a && m.host && R && R.steer) R.steer(a, e[2], e[3], e[4]); return true; case 'j': case 'z': case 'o': if (air) air.news(e, p, p === this.hp); return true; } return false; }
  _move(a, m, dt, now) {
    m.netTick(a, dt); const p = a.human ? this.bySid.get(a.id) : this.hp, B = p && p.buf.get(a.id); if (!B || !B.length) return; const L = B[B.length - 1], up = !!(L.f & F.ALIVE); a.inMenu = !!(L.f & F.MENU);
    if (up !== a.alive) { a.odd = (a.odd || 0) + dt; if (a.odd > (L.big ? .06 : a.known ? .45 : .02)) { a.odd = 0; if (up) { const o = this._at(L, m); m.spawn(a, o); m.ev.pop(); a.shield = 0; a.warp = true; } else a.alive = false; } } else a.odd = 0; a.known = 1; if (!a.alive || !up) return;
    const T = this.clk - p.off - p.delay; let i = B.length - 1; while (i > 0 && B[i].t > T) i--; if (i > 0) B.splice(0, i); let q = B[0], n = B[1]; if (!(q.f & F.ALIVE)) { B.shift(); q = B[0]; n = B[1]; if (!q || !(q.f & F.ALIVE)) return; } if (n && !(n.f & F.ALIVE)) n = null;
    if (L.big && n && n.k !== q.k) { if (T >= (q.t + n.t) / 2) { q = n; n = null; } else n = null; } const sh = L.big && q.k > 0 && q.k < 7 && m.ships ? m.ships[q.k - 1] : null; let lx = 0, ly = 0, lz = 0;
    let x = q.x, y = q.y, z = q.z, yw = q.yaw, pt = q.pitch, k = 0; if (n) { const d = Math.max(1, n.t - q.t), far = Math.hypot(n.x - x, n.y - y, n.z - z) > 5; k = far ? (T >= n.t ? 1 : 0) : clamp((T - q.t) / d, 0, 1); x = lerp(x, n.x, k); y = lerp(y, n.y, k); z = lerp(z, n.z, k); yw += wrapPi(n.yaw - yw) * k; pt = lerp(pt, n.pitch, k); const u = far ? 0 : 1000 / d; a.nv = [(n.x - q.x) * u, (n.y - q.y) * u, (n.z - q.z) * u]; } else { const e = clamp(T - q.t, 0, 110) / 1000, v = a.nv || [0, 0, 0]; x += v[0] * e; y += v[1] * e; z += v[2] * e; if (T - q.t > 260) a.nv = [0, 0, 0]; }
    const c = k > .5 && n ? n : q, f = c.f; let v = a.nv || [0, 0, 0]; if (sh) { lx = x; ly = y; lz = z; const o = sh.at.out(x, y, z, {}), cs = Math.cos(sh.at.yaw), sn = Math.sin(sh.at.yaw); x = o.x; y = o.y; z = o.z; yw += sh.at.yaw; v = [cs * v[0] + sn * v[2], v[1], -sn * v[0] + cs * v[2]]; } if (Math.hypot(x - a.x, y - a.y, z - a.z) > 4) { a.x = x; a.y = y; a.z = z; a.warp = true; } else { a.x += (x - a.x) * .55; a.y += (y - a.y) * .55; a.z += (z - a.z) * .55; } a.vx = damp(a.vx, v[0], 20, dt); a.vy = damp(a.vy, v[1], 20, dt); a.vz = damp(a.vz, v[2], 20, dt); a.yaw = wrapPi(a.yaw + wrapPi(yw - a.yaw) * .6); a.pitch += (pt - a.pitch) * .6; a.rp = a.ry = 0;
    const g = !!(f & F.GROUND), sl = !!(f & F.SLIDE), wet = !!(f & F.WET), E = m.ev; if (sl && !a.sliding) E.push({ t: 'move', k: 'slide', a }); else if (!sl && a.sliding) E.push({ t: 'move', k: 'slideEnd', a }); if (!g && a.ground && v[1] > 2.5) E.push({ t: 'move', k: 'jump', a }); if (g && !a.ground && a.airT > .14) E.push({ t: 'move', k: 'land', a }); a.ground = g; a.sliding = sl; a.sprint = !!(f & F.SPRINT); if (wet !== a.wet) { a.wet = wet; E.push({ t: 'splash', a }); } if (L.big) { if (m.rules && m.rules.post) m.rules.post(a, sh ? sh.i : -1, c.st, lx, ly, lz); if (c.chute) { if (!a.hang) a.hang = { open: 1, t: 0, net: 1 }; } else a.hang = null; }
    a.h = sl ? MV.HS : MV.H; a.eye = damp(a.eye, (sl ? MV.EYES : MV.EYE) + (a.mount ? .98 : 0), 15, dt); a.step = 0; a.airT = g ? 0 : a.airT + dt; if (g && !sl) a.dist += Math.hypot(a.vx, a.vz) * dt; a.ads = clamp(a.ads + (f & F.ADS ? 1 : -1) * dt / .2, 0, 1); a.shield = f & F.SHIELD ? Math.max(a.shield, .12) : 0; a.tonic = f & F.TONIC ? Math.max(a.tonic, .12) : 0; a.ghost = f & F.GHOST ? Math.max(a.ghost, .12) : 0;
    if (a.hook && a.hook.t > .15 && (g || Math.hypot(a.hook.x - a.x, a.hook.y - a.y - 1.2, a.hook.z - a.z) < 2.3)) a.hook = null; a.matT = (a.matT || 0) - dt; if (a.matT <= 0) { a.matT = .3; const h = m.W.bvh.ray(a.x, a.y + .3, a.z, 0, -1, 0, 1.2); if (h) a.mat = h.mat; }
    const G = m.gun(a); if (!G || G.id !== c.gun || G.skin !== c.skin) { const w = WEAPONS[c.gun]; a.guns[w.slot] = { id: c.gun, mag: w.mag || 0, res: w.reserve || 0, skin: c.skin, mods: m.mode.ladder ? '' : ((a.load || {}).mods || {})[c.gun] || '' }; if (G && G.id !== c.gun) { a.swap = .38; a.reload = null; } a.slot = w.slot; } const hp = L.big ? Math.max(1, Math.ceil(L.q * a.max)) : L.hp; a.hp = now - (a.hitAt || -1e9) < 350 ? Math.min(a.hp, hp) : hp;
    if (a.nS === undefined) a.nS = c.n; const M = L.big ? 4 : 1000, d = (c.n - a.nS + M) % M; if (d && d < 500) a.nq = Math.min(6, (a.nq || 0) + d); a.nS = c.n; if (a.nq > 0 && m.time >= (a.nR || 0)) { a.nq--; const w = m.wpn(a), gn = m.gun(a); if (gn && w.melee && L.big) { if (!a.melee) { a.melee = { t: 0, d: 60 / w.rpm, id: w.id, quick: false, hit: true, n: (a.swingN = (a.swingN || 0) + 1) }; m.ev.push({ t: 'swing', a, id: w.id }); } a.nR = m.time + .2; } else if (gn && !w.melee) { m._rays(a, gn, w, a.yaw, a.pitch, a.ads > .5 ? w.spread[1] : w.spread[0] * .8, (Math.random() * 1e6) | 0, false); a.nR = m.time + 60 / w.rpm * (a.nq > 2 ? .5 : .9); } }
  }
  _at(L, m) { const S = L.big && L.k > 0 && L.k < 7 && m.ships ? m.ships[L.k - 1] : null; if (!S) return { x: L.x, y: L.y, z: L.z, yaw: L.yaw }; const o = S.at.out(L.x, L.y, L.z, {}); return { x: o.x, y: o.y, z: o.z, yaw: L.yaw + S.at.yaw }; }
  /** After a step: note down what our own players did. */
  after() { const m = this.ses.sim, now = performance.now(), big = this.big; for (const e of m.net.splice(0)) { if (e[0] === 's') { this.cnt.set(e[1], (this.cnt.get(e[1]) || 0) + 1); continue; } if (big && isBot(e[1]) && 'mrwe'.includes(e[0])) { if (e[0] === 'm') { const b = m.actors.get(e[1]); if (b && m.wpn(b).melee) this.cnt.set(e[1], (this.cnt.get(e[1]) || 0) + 1); } continue; } if (e[0] === 'h') { const v = m.actors.get(e[2]); if (v) v.hitAt = now; } if (!this.near) continue; this.out.push([++this.n, now, e]); if ('hkwf'.includes(e[0])) this.hot = true; } }

  /** Tell the room. State is absolute, and news stays in the message for a while, so a lost message does no harm. */
  _send(now) {
    const s = this.ses, m = s.sim, me = s.me, host = this.state === 'host', gap = this.on && this.near && (host || me.alive) ? (this.hot ? SOON : FAST) : this.near ? 350 : 1000; if (now - this.last < gap || !this.room || !me) return; this.last = now; this.hot = false; if (this.room.again) { this.room.again = false; this.sent = {}; this.whoK = ''; } const S = this.sent, patch = {}, put = (k, v) => { if (v === null) { if (S[k] !== undefined) { delete S[k]; patch[k] = null; } } else { S[k] = v; patch[k] = v; } };
    const away = this.hid, wait = !this.on && !away, wk = `${this.o.prof.d.name}|${this.o.prof.d.look}|${JSON.stringify(me.load)}|${this.o.prof.d.lv}|${me.tag}|${away}|${wait}|${this.j}`; if (wk !== this.whoK || !S.i) { this.whoK = wk; put('i', C.packWho(this.o.prof.d, me.load, this.j, away, wait, me.tag)); }
    const big = this.big && this.on, T = Math.round(now), bots = big && host ? m.list.filter(a => a.kind === 'bot') : null; put('u', big ? this.mid : null); if (big) {
      if (host) { const bk = s.crew + bots.map(a => a.id + a.team).join(); if (bk !== this.bk || !S.b) { this.bk = bk; put('b', B.packCrew(++this.v, s.crew, bots)); this.rk = ''; } } const w = [T, B.bird(me, this.cnt.get(me.id) || 0, m.rules), host ? bots.map(a => B.bird(a, this.cnt.get(a.id) || 0, m.rules)).join('') : '', host ? S.b[0] : 0]; if (s.air) w.push(...s.air.rows(host)); put('s', w);
      if (host) { const rk = `${m.state}|${m.list.map(a => a.id + a.team + '.' + a.kills + '.' + a.deaths + '.' + a.caps)}`; if (rk !== this.rk && now - this.rt > 200 || !S.r || now - this.rt > 700) { this.rk = rk; this.rt = now; const r = C.packRound(m, s.modeId, ++this.v, T, this.mid, L => B.packTally([...L.filter(a => a.human), ...bots]), S.b[0]); r.y = this.near < 11 && (s.air ? s.air.open() : m.rules.open()) ? 1 : 0; put('r', r); }
        const z = s.air ? s.air.pack() : m.rules.pack(), zk = z.join(); if (!S.z || zk !== this.zk && now - this.zt > 230 || now - this.zt > 900) { this.zk = zk; this.zt = now; put('z', [++this.v, T, [Math.round(m.time * 100), ...z]]); } } else { put('r', null); put('b', null); put('z', null); }
    } else {
    put('z', null); const rows = [T, this.on ? C.row(me, 0, this.cnt.get(me.id) || 0) : [0, F.MENU]]; if (host) for (const a of m.actors.values()) if (a.kind === 'bot') rows.push(C.row(a, a.id, this.cnt.get(a.id) || 0)); put('s', rows);
    if (host) { const B = m.list.filter(a => a.kind === 'bot'), bk = B.map(a => a.id + a.team + a.name).join(); if (bk !== this.bk || !S.b) { this.bk = bk; put('b', C.packBots(++this.v, B)); } const rk = `${m.round}|${s.modeId}|${m.state}|${m.score}|${m.flags.map(f => f.by + ':' + f.away)}|${m.list.map(a => a.id + a.team + '.' + a.kills + '.' + a.deaths + '.' + a.caps)}`; if (rk !== this.rk || !S.r || now - this.rt > 600) { this.rk = rk; this.rt = now; put('r', C.packRound(m, s.modeId, ++this.v, Math.round(now), this.mid)); } } else { put('r', null); put('b', null); } }
    this.out = this.out.filter(e => now - e[1] < (big ? 1700 : KEEP)); const ev = this.out.map(e => [e[0], ...e[2]]); S.e = undefined; delete S.e; let size = JSON.stringify(S).length + 8, n = 0; for (let i = ev.length - 1; i >= 0; i--) { size += JSON.stringify(ev[i]).length + 1; if (size > (this.room.limit || ROOM)) { n = i + 1; break; } } if (n) { ev.splice(0, n); this.out.splice(0, n); } if (ev.length || this.hadE) { S.e = ev; patch.e = ev; } this.hadE = ev.length > 0; this.room.send(patch);
  }
}
