// Keeps this folder up to date. update.json says where new versions are published ("from": an https address that holds a copy of this
// folder, such as https://raw.githubusercontent.com/OWNER/REPO/main/). files.json there lists every file with its fingerprint, so only
// what changed is downloaded. Nothing is replaced until every file has arrived and its fingerprint is right.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
export const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const KEEP = new Set(['update.json', 'scores.json', 'start-windows.bat', 'start-mac.command']), num = v => String(v).split('.').map(Number);
export const newer = (a, b) => { const A = num(a), B = num(b); for (let i = 0; i < 3; i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) > (B[i] || 0); return false; };
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** A path from the list is only used when it stays inside this folder. */
export const fine = p => typeof p === 'string' && p.length < 200 && /^[\w][\w./-]*$/.test(p) && !p.split('/').some(s => s === '' || s.startsWith('.')) && !KEEP.has(p) && !p.startsWith('node_modules/') && !p.startsWith('data/');
async function get(url, ms) { const r = await fetch(url, { signal: AbortSignal.timeout(ms), cache: 'no-store' }); if (!r.ok) throw new Error(`${r.status} for ${url}`); return Buffer.from(await r.arrayBuffer()); }

/** Returns { version, restart }: restart when the server itself changed. Never throws. */
export async function update(dir, say = () => {}, wait = 6000) {
  const none = { version: '', restart: false }, from = process.env.BF_UPDATE || (read(path.join(dir, 'update.json')) || {}).from; if (!from || process.env.BF_NO_UPDATE) return none;
  const tmp = path.join(dir, '.update'); try {
    const base = new URL(from.endsWith('/') ? from : from + '/'); if (base.protocol !== 'https:' && base.hostname !== 'localhost') throw new Error('the address must begin with https'); const mine = read(path.join(dir, 'files.json')) || { version: '0.0.0', files: {} };
    const far = JSON.parse(await get(new URL('files.json?t=' + Date.now(), base), wait)); if (!/^\d+\.\d+\.\d+$/.test(far.version) || !newer(far.version, mine.version)) return none; const list = Object.entries(far.files || {}).filter(([p, h]) => fine(p) && /^[0-9a-f]{64}$/.test(h)), need = list.filter(([p, h]) => { try { return hash(fs.readFileSync(path.join(dir, p))) !== h; } catch { return true; } });
    say(`Updating from ${mine.version} to ${far.version}: ${need.length} files`); fs.rmSync(tmp, { recursive: true, force: true }); const Q = need.slice();
    await Promise.all(Array.from({ length: 8 }, async () => { for (let q; (q = Q.shift());) { const [p, h] = q, b = await get(new URL(p, base), 60000); if (hash(b) !== h) throw new Error(`${p} is not complete yet`); const f = path.join(tmp, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); } }));
    for (const [p] of need) { const f = path.join(dir, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(path.join(tmp, p), f); } fs.writeFileSync(path.join(dir, 'files.json'), JSON.stringify(far, null, 1)); fs.rmSync(tmp, { recursive: true, force: true });
    say(`Now on version ${far.version}.`); return { version: far.version, restart: need.some(([p]) => p === 'server.mjs' || p === 'tools/update.mjs') };
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); say(`No update this time (${e.message}).`); return none; }
}
