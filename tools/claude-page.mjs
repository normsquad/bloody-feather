// Collects the files for the version that lives on a Claude page:   node tools/claude-page.mjs <empty folder>
// The only difference from the self-hosted game is three.js, which comes from a public library host there.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.argv[2]; if (!OUT) { console.error('Give the folder to write to.'); process.exit(1); }
const walk = d => fs.readdirSync(path.join(HERE, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const files = ['index.html', ...walk('css'), ...walk('js'), ...walk('assets').filter(f => !f.endsWith('.woff2'))], names = new Set();
for (const f of files) { const to = path.join(OUT, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(HERE, f), to); if (f.endsWith('.js')) for (const m of fs.readFileSync(to, 'utf8').matchAll(/\bTHREE\.([A-Za-z0-9_]+)/g)) names.add(m[1]); }
fs.mkdirSync(path.join(OUT, 'vendor'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'vendor/three.module.min.js'), `// three.js r170 (MIT licence) from a public library host, with a second host in case the first does not answer.
const get = host => import(host + 'three@0.170.0/build/three.module.min.js'), late = ms => new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms));
const T = await Promise.race([get('https://cdn.jsdelivr.net/npm/'), late(12000)]).catch(() => get('https://unpkg.com/'));
export const {
  ${[...names].sort().join(', ')}
} = T;
`);
console.log(files.length + 1, 'files,', names.size, 'names from three.js');
