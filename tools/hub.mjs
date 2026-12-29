// Who is in which room, and passing on what they say. The same code runs in server.mjs on a normal computer and in cloud/worker.mjs on
// Cloudflare. It relays what players send without judging it, so it suits friends rather than strangers competing for prizes.
import crypto from 'node:crypto'; import { nameKey, rude } from '../js/data/names.js';
export const MAXMSG = 8192, MAXSTATE = 6144;
export function hub(acc) {
  const rooms = new Map(), people = new Set(), ids = new Map();
  class Player {
    /** wire: { send(text) } */
    constructor(wire) { this.wire = wire; this.id = null; this.rooms = new Map(); this.tok = 120; this.tokT = Date.now(); people.add(this); this.name(crypto.randomBytes(9).toString('hex')); this.tell({ t: 'hi', id: this.id }); }
    name(id) { if (ids.has(id)) return; if (this.id) ids.delete(this.id); this.id = id; ids.set(id, this); }
    tell(o) { this.wire.send(JSON.stringify(o)); }
    /** One message as text. Whoever talks too much is not heard for a moment. */
    said(s) { const now = Date.now(); this.tok = Math.min(120, this.tok + (now - this.tokT) * .08); this.tokT = now; if (--this.tok < 0 || s.length > MAXMSG) return; let m; try { m = JSON.parse(s); } catch { return; } if (m && typeof m === 'object') this.hear(m); }
    hear(m) {
      if (acc && acc.hear(this, m)) return;
      const ok = typeof m.r === 'string' && /^[a-z0-9][a-z0-9_.-]{0,47}$/.test(m.r); if (m.t === 'me' && !this.rooms.size && typeof m.id === 'string' && /^[0-9a-f]{18}$/.test(m.id)) return this.name(m.id); if (!ok) return;
      if (m.t === 'join' && this.rooms.size < 8 && !this.rooms.has(m.r)) { let R = rooms.get(m.r); if (!R) rooms.set(m.r, R = new Set()); this.tell({ t: 'peers', r: m.r, l: [...R].map(q => [q.id, q.rooms.get(m.r)]) }); R.add(this); this.rooms.set(m.r, {}); this.out(m.r, { t: 'p', r: m.r, id: this.id, d: {} }); }
      else if (m.t === 'leave') this.leave(m.r); else if (m.t === 'p' && this.rooms.has(m.r) && m.d && typeof m.d === 'object' && !Array.isArray(m.d)) { const s = { ...this.rooms.get(m.r) }; for (const k of Object.keys(m.d)) { if (!/^[a-z]\w{0,15}$/i.test(k)) return; if (m.d[k] === null) delete s[k]; else s[k] = m.d[k]; } if (JSON.stringify(s).length > MAXSTATE) return; this.rooms.set(m.r, s); this.out(m.r, { t: 'p', r: m.r, id: this.id, d: m.d }); }
    }
    out(r, o) { const b = JSON.stringify(o); for (const q of rooms.get(r) || []) if (q !== this) q.wire.send(b); }
    leave(r) { if (!this.rooms.delete(r)) return; this.out(r, { t: 'left', r, id: this.id }); const R = rooms.get(r); R.delete(this); if (!R.size) rooms.delete(r); }
    end() { if (!people.delete(this)) return; if (acc) acc.drop(this); for (const r of [...this.rooms.keys()]) this.leave(r); if (ids.get(this.id) === this) ids.delete(this.id); }
  }
  return { people, Player };
}

/** The leaderboard. all: { id: row }. put(id) and del(id) are told about every change. */
export function board(all, put, del) {
  const n = (v, m = 1e9) => Number.isFinite(+v) ? Math.max(0, Math.min(m, Math.floor(+v))) : 0, text = (s, m) => String(s || '').normalize('NFKC').replace(/[^\p{L}\p{N}_\-., ]/gu, '').slice(0, m), sorted = () => Object.entries(all).sort((a, b) => b[1].kills - a[1].kills), called = (s, id) => { s = text(s, 16).trim(); if (!s || rude(s)) s = 'Player'; const k = nameKey(s); for (const q in all) if (q !== id && nameKey(all[q].name) === k) return s.slice(0, 11).trim() + ' ' + (1000 + parseInt(id.slice(0, 6), 16) % 9000); return s; }; let writes = 0;
  return { list: me => sorted().slice(0, 100).map(([id, r]) => ({ ...r, me: id === me })), put(body) { let o; try { o = JSON.parse(body); } catch { return false; } if (!o || !/^[0-9a-f]{24}$/.test(o.id)) return false; all[o.id] = { name: called(o.name, o.id), look: text(o.look, 60), lv: n(o.lv, 9999), kills: n(o.kills), wins: n(o.wins), best: n(o.best, 999), rp: n(o.rp, 1e6) }; put(o.id); if (++writes % 50 === 0) for (const [id] of sorted().slice(1000)) { delete all[id]; del(id); } return true; } };
}
/** Pages opened from another address may only be the desktop version, which runs on the player's own computer. */
export const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
export const cors = from => LOCAL.test(from || '') ? { 'access-control-allow-origin': from, 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '600', vary: 'origin' } : {};
