// Your account on the online server: signing in, friends, private lobbies, and progress that follows you to another computer.
import { local, worth } from '../meta/store.js';
const T = 'voltslide.token', OWN = 'voltslide.owner', GUEST = 'voltslide.guest', get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* private window */ } };
export class Account {
  /** o: { prof, store, toast(title, text, icon), go(d), left(), load(save) } */
  constructor(o) { this.o = o; this.base = null; this.off = 'none'; this.info = { google: false, mail: false }; this.token = ''; this.soc = null; this.lobby = null; this.tell = null; this.v = 0; this.asks = []; this.say = ''; }
  get in() { return !!this.token; } get me() { return this.soc && this.soc.me; }
  /** Every change counts one up, so that a page knows when to draw itself again. */
  bump() { this.v++; }
  async call(op, b = {}) {
    let r; try { r = await fetch(new URL('api/a/' + op, this.base), { method: 'POST', headers: { 'content-type': 'application/json', ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) }, body: JSON.stringify(b), signal: AbortSignal.timeout(15000) }); } catch { throw new Error('The server does not answer. Check your connection and try again.'); }
    const j = await r.json().catch(() => ({})); if (r.status === 401 && this.token && !['login', 'register'].includes(op)) this.out(); if (!r.ok) throw new Error(j.error && j.error.length > 4 ? j.error : 'That did not work. Try again.'); return j;
  }
  /** base: address of the online server, or null when there is none. */
  async open(base) {
    this.base = base; if (!base) { this.off = 'none'; this.bump(); return; } this.token = get(T); try { this.info = await this.call('info'); this.off = ''; } catch { this.off = 'far'; this.bump(); return; } if (!this.token) { this.bump(); return; }
    try { this.take(await this.call('me')); if (get(OWN) === this.me.id) { await this._sync(); if (this.o.prof.d.name !== this.me.name) { this.o.prof.d.name = this.me.name; this.o.prof.touch('look'); } } else await this._enter(); } catch { this.off = this.token && !this.soc ? 'far' : ''; } this._auth(); this.bump();
  }
  take(d) { this.soc = d; this.bump(); return d; }

  // ---------------------------------------------------------------------------------------------------- signing in and out
  async enter(r) { this.token = r.token; put(T, r.token); this.soc = { me: r.me, fr: [], in: [], out: [], no: [] }; await this._enter(); this.take(await this.call('me')); this._auth(); }
  /** The account's progress is the one that counts. What was played here without an account is put aside and comes back after signing out. */
  async _enter() {
    const own = get(OWN), id = this.me.id, far = (await this.call('load')).save; if (own === id) return this._sync(far); if (!own) put(GUEST, JSON.stringify(this.o.prof.d)); put(OWN, id);
    if (far) this._swap(far); else if (own) this._swap(''); else { this._link(); this.o.prof.d.name = this.me.name; this.o.prof.touch('look'); this.o.prof.save(); }
  }
  async _sync(s) { const far = s === undefined ? (await this.call('load')).save : s, d = this.o.prof.d; let o = null; try { o = JSON.parse(far); } catch { o = null; } if (o && ((o.t || 0) > (d.t || 0) + 3000 && worth(o) >= worth(d) * .5 && worth(o) !== worth(d) || worth(o) > worth(d) * 1.5)) { this.o.load(o); this._link(); this.o.toast('Progress loaded', 'You played on another computer. Welcome back!', 'cloud'); } else this._link(); }
  _link() { this.o.store.doc = { set: d => this.call('save', { save: d.s }) }; }
  /** Start again with other progress. */
  _swap(s) { this.o.store.doc = null; this.o.prof.store = null; if (s) { try { local.save({ ...JSON.parse(s), set: this.o.prof.d.set, t: Date.now() }); } catch { local.clear(); } } else local.clear(); setTimeout(() => location.reload(), 60); }
  async leave() { try { this.o.prof.dirty = true; this.o.prof.save(); if (this.o.store.doc) await this.call('save', { save: JSON.stringify(this.o.prof.d) }); } catch { throw new Error('Your progress could not be saved online, so you are still signed in. Try again in a moment.'); } await this.call('logout').catch(() => {}); this._forget(); }
  _forget() { const g = get(GUEST); put(T, ''); put(OWN, ''); put(GUEST, ''); this.token = ''; this._swap(g); }
  /** The server does not know us any more: signed out somewhere else, or the password changed. */
  out() { if (!this.token) return; this.token = ''; put(T, ''); this.soc = null; this.lobby = null; this.o.store.doc = null; this.o.toast('You are signed out', 'Sign in again to see your friends.', 'people'); this.bump(); }
  async remove(b) { await this.call('remove', b); this._forget(); }

  // -------------------------------------------------------------------------------------------------- news over the socket
  up(tell) { this.tell = tell; if (this.off === 'far' && this.base) this.open(this.base); else this._auth(); } down() { this.tell = null; this.lobby = null; this.bump(); }
  _auth() { if (this.tell && this.token && this.soc) { this.tell({ t: 'auth', token: this.token }); if (this.say) this.tell({ t: 'st', s: this.say }); if (this.on) this.tell({ t: 'wear', w: this.on }); } }
  /** What my chicken has on, for the friends who see it next to theirs. */
  wear(w) { const k = JSON.stringify(w); if (k === this.onK) return; this.onK = k; this.on = w; if (this.tell && this.token) this.tell({ t: 'wear', w }); }
  /** Our row in the lobby, whether we lead it, and whom it still waits for. */
  get mine() { const L = this.lobby; return L && this.me ? L.m.find(q => q.id === this.me.id) : null; } get lead() { return !!this.lobby && !!this.me && this.lobby.lead === this.me.id; }
  get late() { const L = this.lobby; return L ? L.m.filter(q => q.id !== L.lead && q.here && !q.ready) : []; }
  invite(id) { this.lb('invite', { id, ...this.o.pick() }); }
  join(q) { this.asks = this.asks.filter(k => k !== q); this.lb('join', { code: q.code }); this.bump(); }
  status(s) { if (s === this.say) return; this.say = s; if (this.tell && this.token) this.tell({ t: 'st', s }); }
  lb(op, o = {}) { if (this.tell) this.tell({ t: 'lb', op, ...o }); else this.o.toast('Not connected', 'Trying to reach the server again.', 'people'); }
  hear(m) {
    if (m.t === 'soc' && m.d) this.take(m.d); else if (m.t === 'out') this.out(); else if (m.t === 'lobby') { const had = this.lobby; this.lobby = m.d; if (this.o.lobby) this.o.lobby(m.d, had); if (had && !m.d) this.o.left(); if (m.d) this.asks = this.asks.filter(q => q.code !== m.d.code); if (m.why) this.o.toast('Lobby', m.why, 'people'); this.bump(); } else if (m.t === 'go') this.o.go(m);
    else if (m.t === 'say') { if (m.k === 'ask') this.o.toast('Friend request', `${m.from.name} wants to be your friend.`, 'people'); else if (m.k === 'yes') this.o.toast('New friend', `${m.from.name} accepted.`, 'people'); else if (m.k === 'inv') { this.asks = [...this.asks.filter(q => q.from.id !== m.from.id), m].slice(-5); this.o.toast('Lobby invite', `${m.from.name} wants to play with you.`, 'people'); } else if (m.k === 'sent') this.o.toast('Invite sent', m.from.name, 'people'); else if (m.k === 'here') this.o.toast('Lobby', `${m.from.name} joined your lobby.`, 'people'); else if (m.k === 'no') this.o.toast('Lobby', String(m.text), 'people'); this.bump(); }
  }
  /** Things that wait for an answer. */
  get news() { return this.soc ? this.soc.in.length + this.asks.length : 0; }
}
