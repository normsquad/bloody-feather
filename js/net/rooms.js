// Ways to reach other players. Each gives the same small set of calls, so the rest of the game does not care which one is in use:
// a room has { id, send(patch), each(fn), change, up, leave() } where every peer is { id, d } and d is what they last said.
import { shortId } from './codec.js';
const plain = p => p.kind === 'viewer';

/** The room that comes with the page when it is opened from Claude. Everybody who has the page open is in it. */
class PageRoom {
  constructor(r) { this.r = r; this.id = null; this.L = []; this.up = r.connected(); this.dead = false; this.change = null; this.match = null; r.onPeers(c => this._take(c.peers), () => this._end()); r.onConnection(u => { this.up = u; }, () => this._end()); }
  _take(L) { this.L = L.filter(plain); const me = L.find(p => p.sameTab); if (me) this.id = me.peer; this._say(); }
  _end() { this.dead = true; this.up = false; this.L = []; this._say(); }
  _say() { if (this.change) this.change(); if (this.match && this.match.change) this.match.change(); }
  each(fn) { for (const p of this.L) if (!p.sameTab) fn(p.peer, p.presence || {}); }
  send(patch, no) { this.r.presence(patch).catch(e => { if (no) no(e); }); }
}
/** One match inside that room. The page has a single room for everyone, so players say which match they are in and only listen to that one. */
class MatchRoom {
  constructor(lobby, name) { this.lobby = lobby; this.at = shortId(name); this.mine = new Set(); this.change = null; this.limit = 3400; this.again = false; lobby.match = this; lobby.send({ at: this.at }); }
  get id() { return this.lobby.id; } get up() { return this.lobby.up; } get dead() { return this.lobby.dead; }
  each(fn) { this.lobby.each((id, d) => { if (d.at === this.at) fn(id, d); }); }
  /** What we say here shares one message with our lobby details, so it has to stay a little shorter. If it is ever refused, say everything again, and shorter if size was the trouble. */
  send(patch) { for (const k in patch) this.mine.add(k); this.lobby.send(patch, e => { this.again = true; if (e && e.code === 'invalid_argument') this.limit = Math.max(2800, this.limit - 200); }); }
  leave() { if (this.lobby.match !== this) return; this.lobby.match = null; const off = { at: null }; for (const k of this.mine) off[k] = null; this.lobby.send(off); }
}
export async function pageRooms() {
  const c = window.claude; if (!c || !c.use) return null; const r = await c.use('room'); if (!r) return null; const lobby = new PageRoom(r); for (let i = 0; i < 60 && !lobby.id && !lobby.dead; i++) await new Promise(n => setTimeout(n, 250)); if (!lobby.id) return null;
  return { lobby, join: async name => new MatchRoom(lobby, name), get up() { return lobby.up; }, get dead() { return lobby.dead; } };
}

/** Our own small server (server.mjs): one socket carries every room this player is in. */
class SocketRoom {
  constructor(hub, name) { this.hub = hub; this.name = name; this.m = new Map(); this.mine = {}; this.change = null; }
  get id() { return this.hub.id; } get up() { return this.hub.up; } get dead() { return false; }
  each(fn) { for (const [id, d] of this.m) fn(id, d); }
  send(patch) { for (const k in patch) if (patch[k] === null) delete this.mine[k]; else this.mine[k] = patch[k]; this.hub.tell({ t: 'p', r: this.name, d: patch }); }
  leave() { this.hub.rooms.delete(this.name); this.hub.tell({ t: 'leave', r: this.name }); this.m.clear(); }
  hear(m) { if (m.t === 'peers') { this.m = new Map(m.l); } else if (m.t === 'p') { const o = { ...(this.m.get(m.id) || {}) }; for (const k in m.d) if (m.d[k] === null) delete o[k]; else o[k] = m.d[k]; this.m.set(m.id, o); } else if (m.t === 'left') this.m.delete(m.id); if (this.change) this.change(); }
}
export async function socketRooms(url, acct) {
  const hub = { id: null, up: false, rooms: new Map(), ws: null, wait: 500, tell(m) { if (hub.up) hub.ws.send(JSON.stringify(m)); }, open(done) {
    const ws = hub.ws = new WebSocket(url); ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'hi') { hub.id = hub.id || m.id; hub.up = true; hub.wait = 500; ws.send(JSON.stringify({ t: 'me', id: hub.id })); for (const r of hub.rooms.values()) { hub.tell({ t: 'join', r: r.name }); hub.tell({ t: 'p', r: r.name, d: r.mine }); } if (acct) acct.up(hub.tell); if (done) { done(true); done = null; } return; } if (!m.r) { if (acct) acct.hear(m); return; } const r = hub.rooms.get(m.r); if (r) r.hear(m); };
    ws.onclose = () => { hub.up = false; if (acct) acct.down(); for (const r of hub.rooms.values()) { r.m.clear(); if (r.change) r.change(); } if (done) { done(false); done = null; } setTimeout(() => hub.open(), hub.wait); hub.wait = Math.min(8000, hub.wait * 1.7); }; } };
  const make = name => { let r = hub.rooms.get(name); if (!r) { r = new SocketRoom(hub, name); hub.rooms.set(name, r); hub.tell({ t: 'join', r: name }); } return r; };
  const ok = await new Promise(n => { hub.open(n); setTimeout(() => n(false), 6000); }); if (!ok && !hub.id) { /* keeps trying in the background */ } return { lobby: make('lobby'), join: async n => make(n), get up() { return hub.up; }, get dead() { return false; } };
}
