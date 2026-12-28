// Rebuilds the files the game loads for each arena: lightmap, light probes and bot navigation.
// Run after changing a file in js/world/maps:   node tools/build-assets.mjs <map|all> [samples] [--nav-only]
// Needs g++ and Python with Pillow for the lightmap.
import { buildMap, settle } from '../js/world/maps/index.js';
import { MAPS, MAP_IDS } from '../js/world/env.js';
import { BVH } from '../js/world/bvh.js';
import { buildNav, packNav, Nav } from '../js/world/nav.js';
import { LM_RANGE, LM_GAMMA, ATLAS } from '../js/world/lightconst.js';
import { hexLin } from '../js/util.js';
import { writeFileSync, readFileSync, mkdtempSync, readdirSync, statSync } from 'fs';
import { execFileSync } from 'child_process';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';
import path from 'path';
import { save, load, sizes } from './b64.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), tmp = mkdtempSync(path.join(tmpdir(), 'bake-')), id = process.argv[2];
if (id === 'all') { for (const k of MAP_IDS) { console.log('== ' + k); console.log(execFileSync(process.execPath, [fileURLToPath(import.meta.url), k, ...process.argv.slice(3)]).toString().trim()); } process.exit(); }
const env = MAPS[id], SUN = env.sun, SUN_E = env.sunE, PROBES = env.probes, map = buildMap(id, ATLAS), bvh = new BVH(map.tris, map.triMat), M = map.M; settle(map, bvh);

{ const t = Date.now(), nav = buildNav(bvh, map.pads, map.spawns[0], env.nav || { x: env.bounds.x - .5, z: env.bounds.z - .5 }, env.navTop, env.navDrop, (map.pools || []).filter(p => p.kind === 'lava')); save('maps/' + id + '.nav', packNav(nav));
  console.log(`nav: ${nav.n} points, ${nav.to.length} links, ${Date.now() - t} ms`);
  void new Nav(load('maps/' + id + '.nav')); }
sizes(); if (process.argv.includes('--nav-only')) process.exit();

const spp = +process.argv[3] || 256, W = M.atlas, H = M.atlasH;
const G = M.geometry('solid'), nTri = G.idx.length / 3, tri = new Float32Array(nTri * 15);
for (let i = 0; i < nTri; i++) {
  for (let k = 0; k < 3; k++) { const v = G.idx[i * 3 + k]; tri.set(G.pos.subarray(v * 3, v * 3 + 3), i * 15 + k * 3); }
  const v = G.idx[i * 3], e = G.misc[v * 4 + 2]; tri.set(e ? [0.5, 0.5, 0.5] : Array.from(G.col.subarray(v * 3, v * 3 + 3), c => c * 0.88), i * 15 + 9); tri.set(e ? G.col.subarray(v * 3, v * 3 + 3) : [0, 0, 0], i * 15 + 12);
}
const inside = p => M.solids.some(s => p[0] > s[0] && p[0] < s[3] && p[1] > s[1] && p[1] < s[4] && p[2] > s[2] && p[2] < s[5]);
const tx = new Float32Array(W * H * 6);
for (const c of M.list) for (let j = 0; j < c.nh; j++) for (let i = 0; i < c.nw; i++) {
  let s, t, q;
  if (c.nw === 1) { for (const [a, b] of [[0.5, 0.5], [0.2, 0.8], [0.8, 0.8], [0.2, 0.2], [0.8, 0.2], [0.5, 0.95], [0.5, 0.05]]) { q = M.sample(c, a, b, 0.012); if (!inside(q.p)) break; } }
  else { const ds = Math.min(0.5, 0.03 / c.w), dt = Math.min(0.5, 0.03 / c.h); s = Math.min(1 - ds, Math.max(ds, i / (c.nw - 1))); t = Math.min(1 - dt, Math.max(dt, j / (c.nh - 1))); q = M.sample(c, c.cyl ? i / (c.nw - 1) : s, t, 0.012); }
  tx.set([...q.p, ...q.n], ((c.ay + j) * W + c.ax + i) * 6);
}
const { o, d, n } = PROBES, pr = []; for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) pr.push(o[0] + i * d[0], o[1] + j * d[1], o[2] + k * d[2]);
const lamps = map.lamps.flatMap(l => [l.x, l.y - 0.05, l.z, ...hexLin(l.c).map(v => v * (l.k ?? (l.y > 4 ? 26 : 9)))]);
const parts = [new Uint32Array([nTri, W * H, pr.length / 3, map.lamps.length]), new Float32Array([...SUN, ...SUN_E, ...env.sky.zen, ...env.sky.hor, ...env.sky.gnd, ...env.sky.glow, env.sky.gp, ...env.sky.lit.map((v, i) => v * .45 + env.sky.dark[i] * .55), Math.max(0, Math.min(1, (.70 - (env.sky.cov[0] + env.sky.cov[1]) / 2) / .36)) * env.sky.cov[2]]), tri, tx, new Float32Array(pr), new Float32Array(lamps)];
writeFileSync(tmp + '/in.bin', Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
execFileSync('g++', ['-O3', '-march=native', '-ffast-math', '-std=c++17', '-pthread', path.join(root, 'tools/bake.cpp'), '-o', tmp + '/bake']);
const t0 = Date.now(); console.log(execFileSync(tmp + '/bake', [tmp + '/in.bin', tmp + '/out.bin', String(spp)]).toString().trim(), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
const raw = readFileSync(tmp + '/out.bin'), F = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), lm = F.subarray(0, W * H * 4), po = F.subarray(W * H * 4);

// clean up: smooth noise inside each chart, fill texels buried in walls from their neighbours, then pad the borders
const img = new Float32Array(W * H * 3);
for (const c of M.list) {
  const w = c.nw, h = c.nh, at = (i, j) => ((c.ay + j) * W + c.ax + i), ok = new Uint8Array(w * h), v = new Float32Array(w * h * 3); let any = false;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = at(i, j) * 4; if (lm[a + 3] > 0.45) { ok[j * w + i] = 1; any = true; v.set(lm.subarray(a, a + 3), (j * w + i) * 3); } }
  if (!any) { for (let q = 0; q < w * h; q++) { v.set([0.12, 0.12, 0.13], q * 3); ok[q] = 1; } }
  for (let pass = 0; pass < 200; pass++) { let left = 0; const add = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!ok[j * w + i]) { let s = [0, 0, 0], k = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const a = i + x, b = j + y; if (a >= 0 && b >= 0 && a < w && b < h && ok[b * w + a]) { k++; for (let q = 0; q < 3; q++) s[q] += v[(b * w + a) * 3 + q]; } } if (k) add.push([j * w + i, s.map(e => e / k)]); else left++; } for (const [q, s] of add) { v.set(s, q * 3); ok[q] = 1; } if (!left && !add.length) break; }
  const blur = new Float32Array(v.length);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let q = 0; q < 3; q++) { const c0 = v[(j * w + i) * 3 + q]; let s = 0, k = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const a = i + x, b = j + y; if (a < 0 || b < 0 || a >= w || b >= h) continue; const e = v[(b * w + a) * 3 + q], g = (x ? 1 : 2) * (y ? 1 : 2) * Math.exp(-(((e - c0) / (0.12 + 0.35 * c0)) ** 2)); s += e * g; k += g; } blur[(j * w + i) * 3 + q] = s / k; }
  for (let j = -c.pad; j < h + c.pad; j++) for (let i = -c.pad; i < w + c.pad; i++) { const a = Math.min(w - 1, Math.max(0, i)), b = Math.min(h - 1, Math.max(0, j)); img.set(blur.subarray((b * w + a) * 3, (b * w + a) * 3 + 3), at(i, j) * 3); }
}
let hi = 0; const px = Buffer.alloc(W * H * 3); for (let i = 0; i < px.length; i++) { hi = Math.max(hi, img[i]); px[i] = Math.max(0, Math.min(255, Math.round(Math.pow(img[i] / LM_RANGE, 1 / LM_GAMMA) * 255))); }
writeFileSync(tmp + '/lm.raw', px);
execFileSync('python3', ['-c', `from PIL import Image\nim=Image.frombytes('RGB',(${W},${H}),open('${tmp}/lm.raw','rb').read())\nim.save('${root}/assets/maps/${id}.light.webp',quality=93,method=6)\nim.save('${tmp}/lm.png')`]);

const pn = pr.length / 3, idx = (i, j, k) => (k * n[1] + j) * n[0] + i, valid = q => po[q * 13 + 12] > 0.62, out = new Int8Array(pn * 12); let bad = 0;
const fixed = new Float32Array(po); for (let pass = 0; pass < 6; pass++) for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const q = idx(i, j, k); if (fixed[q * 13 + 12] > 0.62) continue; if (!pass) bad++; const s = new Float32Array(13); let c = 0; for (const [a, b, e] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a, y = j + b, z = k + e; if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) continue; const r = idx(x, y, z); if (fixed[r * 13 + 12] > 0.62) { c++; for (let u = 0; u < 12; u++) s[u] += fixed[r * 13 + u]; } } if (c) { for (let u = 0; u < 12; u++) fixed[q * 13 + u] = s[u] / c; fixed[q * 13 + 12] = 1; } }
void valid; for (let q = 0; q < pn; q++) for (let u = 0; u < 12; u++) { const v = fixed[q * 13 + u]; out[q * 12 + u] = Math.max(-127, Math.min(127, Math.round(Math.sign(v) * Math.sqrt(Math.abs(v) / PROBES.range) * 127))); }
save('maps/' + id + '.probes', out.buffer); sizes();
console.log(`lightmap ${W}x${H}, brightest ${hi.toFixed(2)}, probes ${pn} (${bad} repaired), preview ${tmp}/lm.png`);
