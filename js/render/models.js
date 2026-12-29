// Reads assets/models.json (decoded by js/stage.js) and hands out weapon geometry.
import { THREE } from './shared.js';
import { ARMS, forge } from './arms.js';
import { fit } from './bench.js';
const MODELS = {};
export function parseModels(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  for (const m of head) {
    // parts of the factory sight carry an 8 on top of their group: remember which, and clear it
    let fac = null; { const b = new Uint8Array(buf, base + m.vo, m.nv * 16); for (let i = 0, o = 13; i < m.nv; i++, o += 16) if (b[o] & 8) { (fac || (fac = new Uint8Array(m.nv)))[i] = 1; b[o] &= 7; } }
    const mk = () => { const g = new THREE.BufferGeometry(), a = new THREE.InterleavedBuffer(new Int16Array(buf, base + m.vo, m.nv * 8), 8); g.setAttribute('position', new THREE.InterleavedBufferAttribute(a, 3, 0, true)); const b = new THREE.InterleavedBuffer(new Int8Array(buf, base + m.vo, m.nv * 16), 16); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 8, true)); const c = new THREE.InterleavedBuffer(new Uint8Array(buf, base + m.vo, m.nv * 16), 16); g.setAttribute('info', new THREE.InterleavedBufferAttribute(c, 4, 12, false)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); return g; };
    const idx = new THREE.BufferAttribute(m.big ? new Uint32Array(buf, base + m.io, m.lo + m.hi + m.glass) : new Uint16Array(buf, base + m.io, m.lo + m.hi + m.glass), 1), cm = v => v && [v[0] / 100, v[1] / 100, -v[2] / 100, ...v.slice(3)];
    const full = mk(), low = mk(), glass = mk(); for (const g of [full, low, glass]) g.setIndex(idx); full.setDrawRange(0, m.lo + m.hi); low.setDrawRange(0, m.lo); glass.setDrawRange(m.lo + m.hi, m.glass);
    const o = { ...m.meta }; for (const k of ['muzzle', 'eject', 'sight', 'grip', 'fore', 'mag', 'handle', 'cyl', 'hammer', 'shell', 'tip', 'hinge', 'lever', 'spin', 'toggle']) if (o[k]) o[k] = cm(o[k]); MODELS[m.name] = { name: m.name, size: m.s * 32767, full, low, glass: m.glass ? glass : null, meta: o, fac };
  }
  return MODELS;
}
/** Weapons that come in pairs are laid out here from one gun: [its name, then x, y, forward and tilt of each of the two], centimetres and degrees. */
const PAIRS = { twins: ['jacky', [3.6, -4.6, 6, 9], [-3.6, 6.4, -8, -7]], rooks: ['rook', [2.6, -3.6, 5, 10], [-2.6, 5.2, -6, -8]] };
function pair(name) {
  const [id, ...P] = PAIRS[name], m = MODELS[id]; if (!m) return; const pa = m.full.attributes.position, na = m.full.attributes.normal, ia = m.full.attributes.info, n = pa.count, size = m.size * 1.5, pos = new Int16Array(n * 6), nor = new Int8Array(n * 6), inf = new Uint8Array(n * 8), I = m.full.index.array, lo = m.low.drawRange.count, hi = m.full.drawRange.count, idx = [];
  P.forEach(([x, y, f, r], k) => { const c = Math.cos(r * Math.PI / 180), s = Math.sin(r * Math.PI / 180); for (let i = 0; i < n; i++) { const o = (k * n + i), py = pa.getY(i) * m.size, pz = pa.getZ(i) * m.size, v = [pa.getX(i) * m.size + x * .01, py * c - pz * s + y * .01, py * s + pz * c - f * .01], ny = na.getY(i), nz = na.getZ(i); for (let j = 0; j < 3; j++) pos[o * 3 + j] = Math.round(v[j] / size * 32767); nor[o * 3] = Math.round(na.getX(i) * 127); nor[o * 3 + 1] = Math.round((ny * c - nz * s) * 127); nor[o * 3 + 2] = Math.round((ny * s + nz * c) * 127); for (let j = 0; j < 4; j++) inf[o * 4 + j] = ia.getComponent(i, j); } });
  for (const [a, b] of [[0, lo], [lo, hi]]) for (let k = 0; k < 2; k++) for (let i = a; i < b; i++) idx.push(I[i] + k * n); const g = () => { const q = new THREE.BufferGeometry(); q.setAttribute('position', P3); q.setAttribute('normal', N3); q.setAttribute('info', F4); q.setIndex(X); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); return q; }, P3 = new THREE.BufferAttribute(pos, 3, true), N3 = new THREE.BufferAttribute(nor, 3, true), F4 = new THREE.BufferAttribute(inf, 4, false), X = new THREE.BufferAttribute(n * 2 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1), full = g(), low = g(); full.setDrawRange(0, hi * 2); low.setDrawRange(0, lo * 2);
  return MODELS[name] = { name, size, full, low, glass: null, meta: { ...m.meta, len: (m.meta.len || 40) * 1.4 } };
}
const plain = n => MODELS[n] || (PAIRS[n] ? pair(n) : ARMS.includes(n) ? MODELS[n] = forge(n) : undefined);
/** A gun with its parts from the mod bench on (mods: a key from js/data/mods.js). The most recent builds are kept. */
const BUILT = new Map();
export function model(n, mods = '') {
  const M = plain(n); if (!mods || !M || !M.meta.rail) return M; const k = n + ':' + mods; let o = BUILT.get(k); if (o) { BUILT.delete(k); BUILT.set(k, o); return o; }
  o = fit(M, MODELS, mods); BUILT.set(k, o); if (BUILT.size > 140) { const [a, q] = BUILT.entries().next().value; BUILT.delete(a); for (const g of [q.full, q.low, q.glass]) if (g) g.dispose(); } return o;
}
