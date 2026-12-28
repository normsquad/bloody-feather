// Puts the server on Cloudflare and tells the game where it is. Start it with put-online.bat, as often as you like: a new run
// replaces the program and keeps all accounts.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process'; import { createInterface } from 'node:readline/promises'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(os.tmpdir(), `bloody-feather-${process.pid}.txt`), ask = async q => { const r = createInterface({ input: process.stdin, output: process.stdout }), a = await r.question(q); r.close(); return a.trim(); }, stop = s => { console.log('\n' + s); process.exit(1); };
if (+process.versions.node.split('.')[0] < 22) stop('Your Node.js is too old (' + process.version + '). Get the LTS version from https://nodejs.org and start this again.');

console.log(`
This puts the Bloody Feather server on YOUR Cloudflare account. It is free and needs no card.

 1. Your browser opens. Sign in to Cloudflare and press "Allow".
 2. The first time, it asks you to choose a name for your free workers.dev address.
    Do not use your real name: every player's game connects to that address.
`);
// npx comes with Node.js and fetches wrangler, Cloudflare's own program for this
const cmd = process.env.BF_WRANGLER || 'npx --yes wrangler@4', r = spawnSync(cmd + ' deploy', { cwd: HERE, stdio: 'inherit', shell: true, env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: OUT, WRANGLER_SEND_METRICS: 'false' } });
let to = ''; try { for (const l of fs.readFileSync(OUT, 'utf8').split('\n')) { if (!l.trim()) continue; const o = JSON.parse(l); if (o.type === 'deploy') to = (o.targets || []).find(t => /workers\.dev/.test(t)) || (o.targets || [])[0] || to; } fs.rmSync(OUT); } catch { /* it did not get that far */ }
if (r.status !== 0) stop('That did not work. The reason is in the lines above. Nothing was changed in your game.');
if (!to) to = await ask('\nIt is online. Copy the address that ends in workers.dev from the lines above and paste it here: '); if (!/^https?:\/\//.test(to)) to = 'https://' + to; try { to = new URL(to).origin + '/'; } catch { stop('That is not an address.'); }

process.stdout.write(`\nYour server: ${to}\nWaiting until it answers (a new address can take a few minutes) `); let up = false;
for (let i = 0; i < 60 && !up; i++) { up = await fetch(to + 'api/a/info', { method: 'POST', body: '{}', signal: AbortSignal.timeout(8000) }).then(async q => q.ok && 'google' in await q.json()).catch(() => false); if (!up) { process.stdout.write('.'); await new Promise(n => setTimeout(n, 5000)); } }
console.log(up ? ' it works!' : '\nIt does not answer yet. Open the address in your browser in ten minutes; it should say that the server is running.');

// ---- the game
const GAME = 'Bloody Feather-win32-x64', IN = 'resources/app/config.json', find = d => [d, path.join(d, GAME), path.join(d, 'bloody-feather-windows', GAME)].find(q => { try { return fs.existsSync(path.join(q, IN)); } catch { return false; } });
const home = os.homedir(), near = [path.join(HERE, '..', '..'), path.join(HERE, '..', '..', '..'), ...['Downloads', 'Desktop', 'Documents', 'OneDrive/Desktop', 'OneDrive/Documents'].map(d => path.join(home, d))], text = JSON.stringify({ online: to }, null, 2) + '\n'; let dir = null; for (const d of near) if (dir = find(d)) break;
if (dir && /^n/i.test(await ask(`\nI found your game here:\n  ${path.resolve(dir)}\nPress Enter to connect it to your server (or type N for another folder): `))) dir = null;
while (!dir) { const a = (await ask(`\nDrag your game's folder ("${GAME}") into this window and press Enter.\nOr just press Enter to skip: `)).replace(/^["'& ]+|["' ]+$/g, ''); if (!a) break; dir = find(a); if (!dir) console.log('The game is not in that folder.'); }
if (dir) { fs.writeFileSync(path.join(dir, IN), text); console.log(`\nDone. Start the game and open Friends to make your account.\nSend friends this same game folder (as a zip): their copy finds your server by itself.`); }
else { fs.writeFileSync(path.join(HERE, 'config.json'), text); console.log(`\nI wrote cloud/config.json. Copy it into your game's folder "resources\\app" and replace the one there.`); }
console.log('\nLater game updates start with an empty address. Run this again after unpacking one, or keep a copy of config.json.\n');
