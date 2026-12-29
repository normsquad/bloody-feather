// Puts the parts from the mod bench on a gun: one new mesh with the factory sight taken off where needed, the magazine stretched, doubled or
// swapped, and every part where tools/models/mods.mjs found room for it.
import { THREE } from './shared.js';
import { modsOf, MODS } from '../data/mods.js';
import { clamp } from '../util.js';

const PAD = { baron: 1.4, hush: .5 }; // centimetres: how far up the pulling loop sits inside these grips
/** M: the gun, X: name -> part, key: the fittings. Works in centimetres, forward = +f. */
export function fit(M, X, key) {
  const L = modsOf(M.name, key), m = M.meta, meta = { ...m }, has = s => L.find(i => MODS[i].slot === s), PO = [], NO = [], IN = [], tri = { lo: [], hi: [], glass: [] };
  const sight = has('sight'), barrel = has('barrel'), mag = has('mag'), grip = has('grip'), laser = has('laser'), charm = has('charm'), box = m.box, hand = box && box[2][0] < 4 && box[2][0] > -8; // the magazine sits in the grip
  // everything a mesh has, moved by fn and with its groups turned into others
  const add = (o, fn = null, grp = null, keep = null, nf = null) => {
    const a = o.full.attributes, P = a.position, N = a.normal, I = a.info, Q = o.full.index.array, lo = o.low.drawRange.count, hi = o.full.drawRange.count, gl = o.glass ? o.glass.drawRange.count : 0, k = o.size * 100, map = new Int32Array(P.count).fill(-1), p = [0, 0, 0], n = [0, 0, 0];
    const vert = i => { if (map[i] >= 0) return map[i]; p[0] = P.getX(i) * k; p[1] = P.getY(i) * k; p[2] = -P.getZ(i) * k; n[0] = N.getX(i); n[1] = N.getY(i); n[2] = -N.getZ(i); const g = I.getY(i); if (fn) fn(p, g); if (nf) nf(n); const j = PO.length / 3; PO.push(p[0], p[1], -p[2]); NO.push(n[0], n[1], -n[2]); IN.push(I.getX(i), grp === null ? g : grp, I.getZ(i), I.getW(i)); return map[i] = j; };
    for (const [name, s, e] of [['lo', 0, lo], ['hi', lo, hi], ['glass', hi, hi + gl]]) { const T = tri[name]; for (let i = s; i < e; i += 3) { if (keep && !keep(Q[i], I.getY(Q[i]))) continue; T.push(vert(Q[i]), vert(Q[i + 1]), vert(Q[i + 2])); } }
  };
  const drum = mag === 'drum', long = mag === 'ext', recv = box ? box[2][2] : 0, bot = box ? box[0][1] : 0, half = box ? (box[1][1] - bot) / 2 : 1, lean = box ? (box[2][1] - box[2][0]) / half : 0, more = (recv - bot) * .42;
  const stretch = long ? (p, g) => { if (g !== 1) return; const t = clamp((recv - p[1]) / Math.max(1, recv - bot), 0, 1), d = t * more; p[1] -= d; p[2] += lean * d; } : null;
  add(M, stretch, null, (i, g) => !(sight && M.fac && M.fac[i]) && !(drum && !hand && g === 1));
  if (sight) {
    const x = X['x:' + sight], [y, f, gap, g] = m.rail, over = gap + .02, xm = x.meta; add(x, p => { if (p[1] < 0) p[1] *= Math.max(over, .12); p[1] += y + gap; p[2] += f; }, g); meta.sight = [0, (y + gap + xm.eye) / 100, -(f + xm.at) / 100]; meta.relief = xm.relief || (m.len < 40 ? .33 : .25); if (xm.relief && m.len < 40) meta.relief = .2;
  }
  if (barrel) { const x = X['x:' + barrel], [r, g, sh] = m.br, k = clamp((r + .55) / 1.8, .72, 1.6), [mx, my, mz] = m.muzzle; add(x, p => { p[0] = p[0] * k + mx * 100; p[1] = p[1] * k + my * 100; p[2] += -mz * 100 + sh; }, g); meta.muzzle = [mx, my, mz - (x.meta.len + sh) / 100]; meta.len = m.len + x.meta.len + sh; }
  if (mag && box) {
    let n = 0, bx = 0, bf = 0; { const P = M.full.attributes.position, I = M.full.attributes.info, k = M.size * 100; for (let i = 0; i < P.count; i++) if (I.getY(i) === 1 && P.getY(i) * k < bot + 1.6) { n++; bx += P.getX(i) * k; bf += -P.getZ(i) * k; } bx /= n || 1; bf /= n || 1; }
    if (drum) { const x = X['x:drum'], k = hand ? .74 : 1, y = hand ? bot + 1.2 : recv + .5, f = hand ? bf : box[2][0] + lean * 2; add(x, p => { p[0] = p[0] * k + (hand ? bx : 0); p[1] = p[1] * k + y; p[2] = p[2] * k + f; }, 1); }
    else if (mag === 'quick') {
      const taped = !hand && box[1][0] - box[0][0] < 3.6 && recv - bot > 8 && m.len > 50 && M.name !== 'obelisk';
      if (!taped) add(X['x:pad'], p => { p[0] += bx; p[1] += bot - .1 + (PAD[M.name] || 0); p[2] += bf; }, 1);
      else { // the second magazine rides along on the left, a little lower
        const w = box[1][0] - box[0][0] + .15, down = 2.4, y = recv - (recv - bot) * .58, S = [99, -99], P = M.full.attributes.position, I = M.full.attributes.info, Q = M.full.index.array, k = M.size * 100, N = M.low.drawRange.count; add(M, p => { p[0] -= w; p[1] -= down; p[2] -= lean * down * .5; }, null, (i, g) => g === 1);
        for (let i = 0; i < N; i += 3) { if (I.getY(Q[i]) !== 1) continue; for (let e = 0; e < 3; e++) { const a = Q[i + e], b = Q[i + (e + 1) % 3], ya = P.getY(a) * k - y, yb = P.getY(b) * k - y; if (ya * yb > 0) continue; const t = Math.abs(ya - yb) < 1e-6 ? 0 : ya / (ya - yb), f = -(P.getZ(a) + (P.getZ(b) - P.getZ(a)) * t) * k; S[0] = Math.min(S[0], f); S[1] = Math.max(S[1], f); } }
        if (S[1] > S[0]) add(X['x:tape'], p => { p[0] = p[0] * (w * 2 + .3) / 100 + (box[0][0] + box[1][0]) / 2 - w / 2; p[1] = p[1] * 2.6 / 100 + y; p[2] = p[2] * (S[1] - S[0] + 1.1) / 100 + (S[0] + S[1]) / 2; }, 1); }
    }
    if (long || drum) meta.mag = [m.mag[0], m.mag[1] - (hand ? .02 : .01), m.mag[2]];
  }
  if (grip) { const x = X['x:' + grip], at = grip === 'pod' ? m.pod : m.low; if (at) { const [y, f, g] = at; add(x, p => { p[1] += y; p[2] += f; }, g); const h = x.meta.hand; if (h) meta.fore = [0, (y + h[1]) / 100, -(f + h[2]) / 100, h[3]]; } }
  if (laser && m.side) { const x = X['x:' + laser], [sx, sy, sf, g, under] = m.side, turn = under ? p => { const q = p[0]; p[0] = -p[1]; p[1] = q; } : null, k = under ? .82 : 1; add(x, p => { if (turn) turn(p); p[0] = p[0] * k + sx; p[1] = p[1] * k + sy; p[2] = p[2] * k + sf; }, g, null, turn); const l = x.meta.at.slice(); if (turn) turn(l); meta.beam = [(l[0] * k + sx) / 100, (l[1] * k + sy) / 100, -(l[2] * k + sf) / 100]; }
  if (charm && m.hook) { const [x, y, f] = m.hook; add(X['x:' + charm], p => { p[0] += x - .12; p[1] += y; p[2] += f; }, 4); meta.charm = [(x - .12) / 100, y / 100, -f / 100]; }
  // pack it like the models that come from the file
  let far = 0; for (const v of PO) far = Math.max(far, Math.abs(v)); const n = PO.length / 3, pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), idx = [...tri.lo, ...tri.hi, ...tri.glass]; for (let i = 0; i < n * 3; i++) { pos[i] = Math.round(PO[i] / far * 32767); nor[i] = Math.round(clamp(NO[i], -1, 1) * 127); }
  const A = { position: new THREE.BufferAttribute(pos, 3, true), normal: new THREE.BufferAttribute(nor, 3, true), info: new THREE.BufferAttribute(new Uint8Array(IN), 4, false) }, ix = new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1), geo = (s, c) => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); g.setDrawRange(s, c); return g; };
  return { name: M.name, mods: key, size: far / 100, full: geo(0, tri.lo.length + tri.hi.length), low: geo(0, tri.lo.length), glass: tri.glass.length ? geo(tri.lo.length + tri.hi.length, tri.glass.length) : null, meta };
}
