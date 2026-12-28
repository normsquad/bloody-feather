// The online server on Cloudflare: accounts, friends, private lobbies, matches and the leaderboard. It does what server.mjs does on a normal
// computer, with the same code from tools/. Everything runs in one "Durable Object", a small program with its own storage that Cloudflare
// starts when the first player arrives. The game's files are not here: the Windows version has them already.
// Put it online with put-online.bat. Settings (Cloudflare page, your Worker, Settings, Variables and Secrets), all optional:
//   MAIL_URL + MAIL_KEY, GOOGLE_ID + GOOGLE_SECRET, CONTACT (an address players may write to), PUBLIC_URL (only with your own domain)
import { DurableObject } from 'cloudflare:workers';
import { accounts, paper } from '../tools/accounts.mjs'; import { hub, board, cors, LOCAL, MAXMSG } from '../tools/hub.mjs';

export default { fetch: (req, env) => env.HUB.get(env.HUB.idFromName('one')).fetch(req) };

/** Where accounts live: one row each, so a change writes one row and not everything. */
function shelf(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID'); const put = (k, v) => { sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v); }, del = k => { sql.exec('DELETE FROM kv WHERE k = ?', k); }, all = p => { const o = {}; for (const r of sql.exec('SELECT k, v FROM kv WHERE k >= ? AND k < ?', p + ':', p + ';')) o[r.k.slice(2)] = JSON.parse(r.v); return o; };
  const users = all('a'), late = new Set(); let t = null; const write = () => { t = null; for (const a of late) if (users[a.id] === a) put('a:' + a.id, JSON.stringify(a)); late.clear(); };
  return { box: { all: users, put(a) { late.add(a); t ||= setTimeout(write, 300); }, del(id) { del('a:' + id); del('s:' + id); }, load(id) { for (const r of sql.exec('SELECT v FROM kv WHERE k = ?', 's:' + id)) return r.v; return ''; }, save(id, s) { put('s:' + id, s); } }, all, put, del };
}

export class Hub extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.shelf = shelf(ctx.storage.sql); this.scores = this.shelf.all('b'); this.board = board(this.scores, id => this.shelf.put('b:' + id, JSON.stringify(this.scores[id])), id => this.shelf.del('b:' + id)); this.hits = new Map(); this.hitT = 0; this.max = +(env.MAX_PLAYERS || 300); }
  /** The first visitor tells us our own address, so nobody has to type it in. */
  ready(origin) { if (this.acc) return; const env = { ...this.env, PUBLIC_URL: this.env.PUBLIC_URL || origin }; this.acc = accounts({ box: this.shelf.box, env }); this.hub = hub(this.acc); }
  /** Codes for new accounts wait in memory. An alarm now and then keeps us awake until they have run out. */
  async alarm() { if (this.acc && this.acc.busy()) await this.ctx.storage.setAlarm(Date.now() + 4e4); }
  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, from = req.headers.get('origin') || '', ip = req.headers.get('cf-connecting-ip') || ''; this.ready(url.origin);
    if (p === '/ws') return this.socket(req, from, url); if (p === '/api/scores' || p.startsWith('/api/a/')) return this.api(req, url, from, ip); if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('', { status: 405 });
    if (/^\/auth\/google(\/back)?$/.test(p)) { const q = await this.acc.page(url, ip); return new Response(q.body, { status: q.status, headers: q.head }); }
    const c = String(this.env.CONTACT || '').replace(/[<>&"]/g, ''), P = p === '/' ? paper('Bloody Feather', `<p>The game server is running. Players online now: ${this.hub.people.size}</p><p><a href="/privacy">Privacy</a></p>`) : p === '/privacy' ? paper('Privacy', `<p>What this server keeps when you make an account:</p><ul><li>Your e-mail address, the name you chose, and a scrambled password that cannot be turned back.</li><li>If you sign in with Google: your Google account number. Nothing else from Google.</li><li>Your friends and blocked players, your progress in the game, and when you were last online.</li></ul><p>It is used only to run the game. It is not sold and there are no ads. The server runs at Cloudflare. Your friends see your name and whether you are online.</p><p>You can delete your account and all of this in the game: Friends, Account, Delete account. You need to be 13 or older to make one.</p>${c ? `<p>Questions: ${c}</p>` : ''}`) : null;
    return P ? new Response(P.body, { headers: P.head }) : new Response('Not found', { status: 404 });
  }
  async api(req, url, from, ip) {
    const app = cors(from), send = (s, o) => new Response(JSON.stringify(o), { status: s, headers: { ...app, 'content-type': 'application/json', 'cache-control': 'no-store' } }); if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: app });
    const now = Date.now(); if (now - this.hitT > 6e4) { this.hits.clear(); this.hitT = now; } const h = (this.hits.get(ip) || 0) + 1; this.hits.set(ip, h); if (h > 240) return send(429, { error: 'slow down' }); const A = url.pathname.startsWith('/api/a/'); if (req.method === 'GET' && !A) return send(200, this.board.list(url.searchParams.get('me') || '')); if (req.method !== 'POST') return send(405, { error: 'no' });
    const max = A ? 7e5 : 2000; if (+(req.headers.get('content-length') || 0) > max) return send(413, { error: 'That is too big.' }); const b = await req.text(); if (b.length > max) return send(413, { error: 'That is too big.' });
    if (!A) return this.board.put(b) ? send(200, { ok: 1 }) : send(400, { error: 'bad' }); const r = await this.acc.ask(url.pathname.slice(7), req.headers.get('authorization') || '', b, ip); if (this.acc.busy() && !await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(Date.now() + 4e4); return send(...r);
  }
  socket(req, from, url) {
    if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return new Response('', { status: 400 }); let same = !from || LOCAL.test(from); try { same = same || new URL(from).host === url.host; } catch { /* not a real address */ } if (!same) return new Response('', { status: 403 }); if (this.hub.people.size >= this.max) return new Response('', { status: 503 });
    const { 0: theirs, 1: ws } = new WebSocketPair(); ws.accept(); const w = { send(s) { try { ws.send(s); } catch { /* it is closing */ } } }, p = new this.hub.Player(w), end = () => { p.end(); try { ws.close(1000); } catch { /* closed already */ } };
    ws.addEventListener('message', e => { if (typeof e.data !== 'string' || e.data.length > MAXMSG) return end(); p.said(e.data); }); ws.addEventListener('close', end); ws.addEventListener('error', end); return new Response(null, { status: 101, webSocket: theirs });
  }
}
