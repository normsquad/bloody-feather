// Bakes ambient occlusion into every model and writes them into one compact file.
import { BVH } from '../../js/world/bvh.js';
import { makeRng } from '../../js/util.js';

const RAYS = 40, DIRS = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, a = i * 2.39996323, s = Math.sqrt(u); return [Math.cos(a) * s, Math.sin(a) * s, Math.sqrt(1 - u)]; });
export function occlusion(k, reach = 0.09) {
  const all = [...k.i.lo, ...k.i.hi], t = new Float32Array(all.length * 3); all.forEach((v, i) => t.set(k.v[v].p, i * 3)); const bvh = new BVH(t, new Uint8Array(all.length / 3)), rng = makeRng(3), cache = new Map();
  for (const v of k.v) {
    const key = v.p.map(x => x.toFixed(4)).join() + v.n.map(x => x.toFixed(2)).join(); let ao = cache.get(key);
    if (ao === undefined) { const n = v.n, h = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a = [n[1] * h[2] - n[2] * h[1], n[2] * h[0] - n[0] * h[2], n[0] * h[1] - n[1] * h[0]], l = Math.hypot(...a); a[0] /= l; a[1] /= l; a[2] /= l; const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], q = rng() * 6.283, c = Math.cos(q), s = Math.sin(q); let sum = 0;
      for (const d of DIRS) { const x = d[0] * c - d[1] * s, y = d[0] * s + d[1] * c, r = [0, 1, 2].map(i => a[i] * x + b[i] * y + n[i] * d[2]), o = v.p.map((p, i) => p + n[i] * 0.0006), hit = bvh.ray(...o, ...r, reach); sum += hit ? Math.min(1, hit.d / reach) ** 0.7 * 0.9 : 1; } ao = sum / RAYS; cache.set(key, ao); }
    v.ao = ao;
  }
}
/** models: [{ name, kit }]. Layout: u32 header length, JSON header, then vertex and index data. */
export function pack(models) {
  const head = [], bufs = []; let off = 0; const add = b => { const o = off; bufs.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return o; };
  for (const { name, kit: k } of models) {
    const map = new Map(), V = [], re = {}; for (const part of ['lo', 'hi', 'glass']) re[part] = k.i[part].map(i => { const v = k.v[i], key = [...v.p.map(x => Math.round(x * 2e4)), ...v.n.map(x => Math.round(x * 60)), v.z, v.g, v.w].join(); let j = map.get(key); if (j === undefined) { j = V.length; V.push(v); map.set(key, j); } return j; });
    let m = 0; for (const v of V) for (const x of v.p) m = Math.max(m, Math.abs(x)); const s = m / 32767, vb = Buffer.alloc(V.length * 16); V.forEach((v, i) => { for (let q = 0; q < 3; q++) { vb.writeInt16LE(Math.round(v.p[q] / s), i * 16 + q * 2); vb.writeInt8(Math.max(-127, Math.min(127, Math.round(v.n[q] * 127))), i * 16 + 8 + q); } vb.writeUInt8(v.z, i * 16 + 12); vb.writeUInt8(v.g, i * 16 + 13); vb.writeUInt8(Math.round(v.w * 255), i * 16 + 14); vb.writeUInt8(Math.round((v.ao ?? 1) * 255), i * 16 + 15); });
    const idx = [...re.lo, ...re.hi, ...re.glass], big = V.length > 65535, ib = Buffer.alloc(idx.length * (big ? 4 : 2)); idx.forEach((v, i) => big ? ib.writeUInt32LE(v, i * 4) : ib.writeUInt16LE(v, i * 2));
    head.push({ name, nv: V.length, s, vo: add(vb), io: add(ib), big, lo: re.lo.length, hi: re.hi.length, glass: re.glass.length, meta: k.meta });
  }
  const h = Buffer.from(JSON.stringify(head)), hp = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]), n = Buffer.alloc(4); n.writeUInt32LE(hp.length); return Buffer.concat([n, hp, ...bufs]);
}
