// A tiny game server for playing on your own machine, your home network or any host that runs Node 18 or newer.
//   node server.mjs            then open http://localhost:8080
//   PORT=3000 node server.mjs  to use another port
//   node server.mjs --open     also opens the game in your browser (the start files do this)
// It hands out the game's files, passes messages between players in the same room, and keeps a simple leaderboard in scores.json.
// It needs no packages. It relays what players send without judging it, so it suits friends rather than strangers competing for prizes.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import os from 'node:os'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { update } from './tools/update.mjs'; import { accounts } from './tools/accounts.mjs'; import { disk } from './tools/disk.mjs'; import { hub, board, cors, LOCAL, MAXMSG } from './tools/hub.mjs';

let PORT = +(process.env.PORT || 8080); const FIRST = PORT, OPENIT = process.argv.includes('--open'), APP = !!process.env.BF_DESKTOP;
/** Where the online server is: what this copy was told, or what came with the last update (js/data/server.json). */
const far = () => { if (process.env.BF_ONLINE) return process.env.BF_ONLINE; if (!APP) return ''; try { return String(JSON.parse(fs.readFileSync(path.join(HERE, 'js/data/server.json'), 'utf8')).online || ''); } catch { return ''; } };
const HERE = path.dirname(fileURLToPath(import.meta.url)), SCORES = process.env.SCORES || path.join(HERE, 'scores.json');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const OPEN = new Set(['js', 'css', 'assets', 'vendor']), MAXPLAYERS = +(process.env.MAX_PLAYERS || 200), LIVE = 45e3;

// ---------------------------------------------------------------------------------------------------------- leaderboard
const ACC = APP ? null : accounts({ box: disk(process.env.DATA || path.join(HERE, 'data')) }), whoAsks = req => process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || ''; // the desktop version only hands out files: accounts live on the online server
let scores = {}; try { scores = JSON.parse(fs.readFileSync(SCORES, 'utf8')); } catch { /* first start */ } let saving = null; const hits = new Map(); setInterval(() => hits.clear(), 60e3).unref();
const save = () => { if (saving) return; saving = setTimeout(() => { saving = null; fs.writeFile(SCORES + '.tmp', JSON.stringify(scores), e => { if (!e) fs.rename(SCORES + '.tmp', SCORES, () => {}); }); }, 2000); }, BOARD = board(scores, save, () => {});
function api(req, res, url) {
  const app = cors(req.headers.origin); if (req.method === 'OPTIONS') { res.writeHead(204, app); return res.end(); } // the desktop version asks from its own address
  const send = (c, o) => { res.writeHead(c, { ...app, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }; const ip = whoAsks(req), h = (hits.get(ip) || 0) + 1; hits.set(ip, h); if (h > 240) return send(429, { error: 'slow down' }); const A = url.pathname.startsWith('/api/a/'), max = A ? 7e5 : 2000; if (A && !ACC) return send(404, { error: 'no' }); if (req.method === 'GET' && !A) return send(200, BOARD.list(url.searchParams.get('me') || '')); if (req.method !== 'POST') return send(405, { error: 'no' });
  const parts = []; let size = 0; req.on('data', d => { size += d.length; if (size > max) { if (!res.writableEnded) send(413, { error: 'That is too big.' }); req.destroy(); } else parts.push(d); }); req.on('end', async () => { const b = Buffer.concat(parts).toString(); if (A) return send(...await ACC.ask(url.pathname.slice(7), req.headers.authorization, b, ip)); BOARD.put(b) ? send(200, { ok: 1 }) : send(400, { error: 'bad' }); });
}

// ---------------------------------------------------------------------------------------------------------------- files
const server = http.createServer((req, res) => {
  let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); } if (url.pathname === '/api/scores' || url.pathname.startsWith('/api/a/')) return api(req, res, url); if (ACC && req.method === 'GET' && /^\/auth\/google(\/back)?$/.test(url.pathname)) return ACC.page(url, whoAsks(req)).then(q => { res.writeHead(q.status, q.head); res.end(q.body); }); if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let p; try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); } if (p === '/') p = '/index.html'; const parts = p.split('/').filter(Boolean), ok = p === '/index.html' || p === '/files.json' || OPEN.has(parts[0]) && !parts.some(s => s.startsWith('.') || s.includes('\\') || s.includes('\0')), type = TYPE[path.extname(p)]; if (!ok || !type) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  const file = path.join(HERE, ...parts); fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); } const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`, head = { 'content-type': type, etag: tag, 'cache-control': /\.(webp|woff2)$/.test(p) ? 'public, max-age=300' : 'no-cache', 'x-content-type-options': 'nosniff' };
    if (p === '/index.html') { const FAR = far(); const s = fs.readFileSync(file, 'utf8').replace('<head>', '<head><meta name="bloody-feather-server" content="1">' + (/^https?:\/\/[\w.:/-]+$/.test(FAR) ? `<meta name="bloody-feather-online" content="${FAR}">` : '') + '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\'%3E%3Crect width=\'24\' height=\'24\' rx=\'4\' fill=\'%230b0d10\'/%3E%3Cpath d=\'M21.200 1.800C12.400 2.200 6.200 7 5.100 14.700L2.200 21.600l1.500.7 2.500-5.600c1.700.2 3.300 0 4.800-.5l-1-1.500 3 .7c1.300-.7 2.400-1.600 3.300-2.700l-1.700-1.100 2.700-.3C19.600 8.700 20.900 5.500 21.200 1.800zM6.900 15.100C8.600 10.600 12 7 16.900 4.600 13 8 9.900 11.400 8 15.300z\' fill=\'%23e9ebee\'/%3E%3Cpath d=\'M5.100 14.700C5.700 10.500 7.800 7.200 11 5c-1.700 3.400-1.200 5.600-2.600 7.500-.8 1.100-.4 2.600-2.200 4.200l-2.500 5.600-1.500-.7z\' fill=\'%23c8141f\'/%3E%3Cpath d=\'M15.500 16.200c1.200 1.900 1.900 3 1.900 4a1.900 1.900 0 0 1-3.800 0c0-1 .7-2.100 1.900-4z\' fill=\'%23c8141f\'/%3E%3C/svg%3E">'); res.writeHead(200, head); return res.end(req.method === 'HEAD' ? '' : s); }
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); } head['content-length'] = st.size; res.writeHead(200, head); if (req.method === 'HEAD') return res.end(); fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
});

// --------------------------------------------------------------------------------------------------------------- players
const { people, Player } = hub(ACC);
/** A WebSocket, by hand. */
class Wire {
  constructor(s) { this.s = s; this.buf = Buffer.alloc(0); this.parts = []; this.size = 0; this.seen = Date.now(); s.setNoDelay(true); s.on('data', d => this.data(d)); s.on('close', () => this.end()); s.on('error', () => this.end()); this.p = new Player(this); }
  frame(op, b) { if (this.s.destroyed || this.s.writableLength > 1e6) return; const l = b.length, h = l < 126 ? Buffer.from([0x80 | op, l]) : l < 65536 ? Buffer.from([0x80 | op, 126, l >> 8, l & 255]) : (() => { const q = Buffer.alloc(10); q[0] = 0x80 | op; q[1] = 127; q.writeBigUInt64BE(BigInt(l), 2); return q; })(); this.s.write(h); this.s.write(b); }
  send(t) { this.frame(1, Buffer.from(t)); }
  data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d; for (;;) {
      const b = this.buf; if (b.length < 2) return; const fin = b[0] & 128, op = b[0] & 15, masked = b[1] & 128; let l = b[1] & 127, o = 2; if (l === 126) { if (b.length < 4) return; l = b.readUInt16BE(2); o = 4; } else if (l === 127) return this.bye(1009); if (!masked) return this.bye(1002); if (l > MAXMSG) return this.bye(1009); if (b.length < o + 4 + l) return;
      const m = b.subarray(o, o + 4), p = Buffer.from(b.subarray(o + 4, o + 4 + l)); for (let i = 0; i < l; i++) p[i] ^= m[i & 3]; this.buf = b.subarray(o + 4 + l); this.seen = Date.now(); if (op === 8) return this.bye(1000); if (op === 9) { this.frame(10, p); continue; } if (op === 10) continue; if (op !== 1 && op !== 0) return this.bye(1003);
      this.parts.push(p); this.size += l; if (this.size > MAXMSG) return this.bye(1009); if (!fin) continue; const s = Buffer.concat(this.parts).toString(); this.parts = []; this.size = 0; this.p.said(s);
    }
  }
  bye(code) { const b = Buffer.alloc(2); b.writeUInt16BE(code); this.frame(8, b); this.s.end(); this.end(); }
  end() { if (this.p) this.p.end(); this.s.destroy(); }
}
server.on('upgrade', (req, s) => {
  const no = c => { s.end(`HTTP/1.1 ${c}\r\nConnection: close\r\n\r\n`); }; const key = req.headers['sec-websocket-key'], from = req.headers.origin; if (new URL(req.url, 'http://x').pathname !== '/ws' || !key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') return no('400 Bad Request'); let same = !from; try { same = same || LOCAL.test(from) || new URL(from).host === (req.headers['x-forwarded-host'] || req.headers.host); } catch { same = false; } if (!same) return no('403 Forbidden'); if (people.size >= MAXPLAYERS) return no('503 Service Unavailable');
  s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n'); new Wire(s);
});
setInterval(() => { const now = Date.now(); for (const p of people) { const w = p.wire; if (now - w.seen > LIVE) w.end(); else w.frame(9, Buffer.alloc(0)); } }, 15e3).unref();
const browser = url => { if (!OPENIT) return; const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; try { spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* the address is on screen anyway */ } };
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') { console.error(e.message); process.exit(1); }
  if (APP) { PORT = PORT < FIRST + 30 ? PORT + 1 : 0; server.listen(PORT, '127.0.0.1'); return; } const url = `http://localhost:${PORT}`, ours = await fetch(url, { signal: AbortSignal.timeout(2500) }).then(r => r.text()).then(t => t.includes('bloody-feather-server')).catch(() => false);
  if (ours) { console.log(`Bloody Feather is already running at ${url}`); browser(url); setTimeout(() => process.exit(0), 600); return; }
  if (!OPENIT || PORT >= FIRST + 9) { console.error(`Port ${PORT} is used by another program. Try: PORT=${PORT + 1} node server.mjs`); process.exit(1); }
  console.log(`Port ${PORT} is used by another program, so I am trying ${PORT + 1}. Your progress is kept per address, so close that program if your save seems to be missing.`); PORT++; server.listen(PORT);
});
server.on('listening', () => { if (APP) { process.emit('bloody-feather', server.address().port); return; } const nets = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address); console.log(`Bloody Feather is running.\n  On this computer:  http://localhost:${PORT}\n${nets.map(a => `  On your network:   http://${a}:${PORT}\n`).join('')}Keep this window open while you play. Press Ctrl+C to stop.`); browser(`http://localhost:${PORT}`); });
if (APP) { // the desktop version opens first and updates behind the menu; a new server.mjs counts from its next start
  server.listen(PORT, '127.0.0.1'); setTimeout(() => update(HERE, console.log), 4000).unref(); setInterval(() => update(HERE, console.log), 18e5).unref();
} else {
  // take in a newer version first, then look again now and then; open pages notice it and restart themselves (see update.json)
  const got = await update(HERE, console.log); if (got.restart) { console.log('Restarting with the new version.'); process.exit(42); } server.listen(PORT);
  setInterval(async () => { const g = await update(HERE, console.log); if (g.restart && !people.size) process.exit(42); }, 18e5).unref();
}
