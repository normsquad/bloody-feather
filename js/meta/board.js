// The leaderboard: shared by everyone who can open the page when there is somewhere to keep it, otherwise just this player.
import { cleanName } from './profile.js';
import { cleanLook } from '../data/chickens.js';
const row = P => { const d = P.d, s = d.stats; return { name: d.name, look: d.look.join(','), lv: d.lv, kills: s.kills, wins: s.wins, best: s.best, rp: d.rp }; }, num = v => Number.isFinite(+v) ? Math.max(0, Math.min(1e9, Math.floor(+v))) : 0;
const read = (r, me) => ({ name: cleanName(r.name) || 'Player', look: cleanLook(String(r.look || '').split(',').map(Number)), lv: num(r.lv) || 1, kills: num(r.kills), wins: num(r.wins), best: num(r.best), rp: num(r.rp), me });
export class Board {
  constructor(prof) { this.P = prof; this.db = null; this.id = null; this.api = ''; this.sent = ''; }
  async submit() { const r = row(this.P), s = JSON.stringify(r); if (s === this.sent || !this.P.d.stats.matches) return; try { if (this.db) await this.db.doc('leaderboard/' + this.id).set(r); else if (this.api) await fetch(this.api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: this.key(), ...r }) }); else return; this.sent = s; } catch { /* try again after the next match */ } }
  key() { let k = this.P.d.seen._key; if (!k) { k = this.P.d.seen._key = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); this.P.dirty = true; } return k; }
  async top() {
    const mine = read(row(this.P), true); try {
      if (this.db) { await this.submit(); const q = await Promise.race([this.db.collection('leaderboard').orderBy('kills', 'desc').limit(100).get(), new Promise((_, n) => setTimeout(() => n(new Error('slow')), 9000))]); return { rows: q.docs.map(d => read(d.data(), d.id === this.id)), note: 'Everyone who plays on this page. Updated after each match.' }; }
      if (this.api) { await this.submit(); const r = await (await fetch(this.api + '?me=' + this.key())).json(); return { rows: r.map(q => read(q, q.me)), note: 'Everyone who plays on this server. Updated after each match.' }; }
    } catch { /* fall through to the local view */ }
    return { rows: this.P.d.stats.matches ? [mine] : [], note: 'Not connected to a shared leaderboard right now, so this only shows you.' };
  }
}
