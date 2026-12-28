// Run this before publishing a new version:   node tools/release.mjs
// It writes files.json: the version from js/data/updates.js and the fingerprint of every file. Players' copies compare it with their own.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { VERSION } from '../js/data/updates.js'; import { hash, fine } from './update.mjs';
await import('./check-loops.mjs');
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), files = {}, TOP = ['index.html', 'server.mjs', 'README.md', 'ONLINE.md', 'js', 'css', 'assets', 'vendor', 'tools', 'cloud'];
const walk = p => { const f = path.join(dir, p); if (fs.statSync(f).isDirectory()) { for (const n of fs.readdirSync(f).sort()) walk(p + '/' + n); } else if (fine(p)) files[p] = hash(fs.readFileSync(f)); else console.warn('left out: ' + p); };
TOP.forEach(walk); fs.writeFileSync(path.join(dir, 'files.json'), JSON.stringify({ version: VERSION, files }, null, 1)); console.log(`Version ${VERSION}, ${Object.keys(files).length} files.`);
