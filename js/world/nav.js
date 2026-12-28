// Where bots can walk, jump, drop and launch. Built once by tools/build-assets.mjs, stored in assets/nav.json.
export const WALK = 0, JUMP = 1, DROP = 2, PAD = 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function buildNav(bvh, pads, spawns, bounds, top = 6.9, drop = 6, lava = []) {
  const R = 0.36, tmp = {}, nodes = [], col = new Map(), key = (i, j) => i * 1000 + j;
  const free = (x, y, z, lift = 0.24) => !bvh.capsule(x, y + lift, z, R, 1.78 - lift, tmp) || tmp.pen < 0.02;
  const floor = (x, y, z, down = 8) => { const h = bvh.ray(x, y, z, 0, -1, 0, down); return h && h.ny > 0.68 ? h.y : null; };
  const nx = Math.round(bounds.x * 2), nz = Math.round(bounds.z * 2);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const X = -bounds.x + i, Z = -bounds.z + j, here = [];
    let y = top;
    for (let k = 0; k < 10; k++) {
      const h = bvh.ray(X, y, Z, 0, -1, 0, 20); if (!h) break; const fy = h.y; y = fy - 0.05; if (h.ny < 0.68 || lava.some(p => X > p.x0 && X < p.x1 && Z > p.z0 && Z < p.z1 && fy < p.y + .12)) continue;
      for (const [ox, oz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]]) {
        const f = floor(X + ox, fy + 0.6, Z + oz, 1.2); if (f === null || !free(X + ox, f, Z + oz)) continue;
        here.push(nodes.length); nodes.push([X + ox, f, Z + oz]); break;
      }
    }
    if (here.length) col.set(key(i, j), here);
  }
  const edges = nodes.map(() => []);
  const walk = (a, b) => { // continuous floor, no walls, gentle steps
    const n = 4; let prev = a[1];
    for (let k = 1; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, f = floor(x, prev + 0.75, z, 1.5); if (f === null || Math.abs(f - prev) > 0.36 || !free(x, f, z)) return false; prev = f; }
    return Math.abs(prev - b[1]) < 0.1;
  };
  const glide = (a, b, y) => { for (let k = 0; k <= 5; k++) { const t = k / 5; if (!free(a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t, 0.05)) return false; } return true; };
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) for (const a of col.get(key(i, j)) || []) for (const [dx, dz] of DIRS) {
    const A = nodes[a]; let linked = false;
    for (const b of col.get(key(i + dx, j + dz)) || []) {
      const B = nodes[b], dy = B[1] - A[1], d = Math.hypot(B[0] - A[0], B[2] - A[2]);
      if (Math.abs(dy) < 0.9 && walk(A, B)) { edges[a].push([b, WALK, Math.hypot(d, dy)]); linked = true; continue; }
      if (dy > 0.2 && dy <= 1.22 && free(A[0], A[1] + dy, A[2], 0.1) && glide(A, B, B[1] + 0.12)) { edges[a].push([b, JUMP, d + 1.6]); linked = true; continue; }
      if (dy < -0.4 && dy > -drop && glide(A, B, A[1] + 0.1)) { const f = floor(B[0], A[1] + 0.4, B[2], drop + 1); if (f !== null && Math.abs(f - B[1]) < 0.15) { edges[a].push([b, DROP, d + 0.6 - dy * 0.12]); linked = true; } }
    }
    if (!linked && dx * dz === 0) for (const s of [2, 3]) for (const b of col.get(key(i + dx * s, j + dz * s)) || []) { // running jump over a gap
      const B = nodes[b], dy = B[1] - A[1]; if (Math.abs(dy) > 0.6) continue;
      const m = floor((A[0] + B[0]) / 2, A[1] + 0.5, (A[2] + B[2]) / 2, 9); if (m !== null && m > A[1] - 0.7) continue;
      if (glide(A, B, Math.max(A[1], B[1]) + 0.5)) edges[a].push([b, JUMP, s + 2.2]);
    }
  }
  const near = p => { let b = -1, bd = 1e9; nodes.forEach((n, i) => { const d = (n[0] - p.x) ** 2 + ((n[1] - p.y) * 2) ** 2 + (n[2] - p.z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
  for (const p of pads) { // follow the launch arc to where it lands
    let x = p.x, y = p.y + 0.1, z = p.z, vy = p.vy; const dt = 1 / 60;
    for (let k = 0; k < 400; k++) { x += p.vx * dt; y += vy * dt; z += p.vz * dt; vy -= 22 * dt; if (vy < 0) { const h = bvh.ray(x, y + 0.5, z, 0, -1, 0, 0.6); if (h) { y = h.y; break; } } }
    nodes.forEach((n, i) => { if (Math.hypot(n[0] - p.x, n[2] - p.z) < p.r && Math.abs(n[1] - p.y) < 0.3) edges[i].push([near({ x, y, z }), PAD, 3]); });
  }
  // keep only places you can reach from a spawn and also get back from
  const reach = (seeds, adj) => { const seen = new Uint8Array(nodes.length), q = [...seeds]; for (const s of q) seen[s] = 1; while (q.length) { const a = q.pop(); for (const b of adj[a]) if (!seen[b]) { seen[b] = 1; q.push(b); } } return seen; };
  const fwd = edges.map(e => e.map(q => q[0])), rev = nodes.map(() => []); edges.forEach((e, a) => e.forEach(q => rev[q[0]].push(a)));
  const seeds = [near(spawns[0])], F = reach(seeds, fwd), Rv = reach(seeds, rev), map = new Int32Array(nodes.length).fill(-1); let n = 0;
  nodes.forEach((_, i) => { if (F[i] && Rv[i]) map[i] = n++; });
  const pos = new Float32Array(n * 3), start = new Uint32Array(n + 1), to = [], kind = [], cost = []; let k = 0;
  nodes.forEach((p, i) => { if (map[i] < 0) return; pos.set(p, map[i] * 3); start[map[i]] = k; for (const [b, t, c] of edges[i]) if (map[b] >= 0) { to.push(map[b]); kind.push(t); cost.push(c); k++; } }); start[n] = k;
  return { n, pos, start, to: new Uint32Array(to), kind: new Uint8Array(kind), cost: new Float32Array(cost) };
}

export function packNav(v) {
  const e = v.to.length; if (v.n > 65535) throw new Error('too many points'); const buf = new ArrayBuffer(8 + v.n * 6 + (v.n + 1) * 4 + e * 4 + 8), d = new DataView(buf); let o = 0;
  d.setUint32(0, v.n, true); d.setUint32(4, e, true); o = 8;
  for (let i = 0; i < v.n * 3; i++, o += 2) d.setInt16(o, Math.round(v.pos[i] * 100), true);
  for (let i = 0; i <= v.n; i++, o += 4) d.setUint32(o, v.start[i], true);
  for (let i = 0; i < e; i++, o += 2) d.setUint16(o, v.to[i], true);
  for (let i = 0; i < e; i++, o++) d.setUint8(o, v.kind[i]);
  for (let i = 0; i < e; i++, o++) d.setUint8(o, Math.min(255, Math.round(v.cost[i] * 25)));
  return buf;
}

export class Nav {
  constructor(buf) {
    const d = new DataView(buf), n = this.n = d.getUint32(0, true), e = d.getUint32(4, true); let o = 8;
    this.pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++, o += 2) this.pos[i] = d.getInt16(o, true) / 100;
    this.start = new Uint32Array(n + 1); for (let i = 0; i <= n; i++, o += 4) this.start[i] = d.getUint32(o, true);
    this.to = new Uint16Array(e); for (let i = 0; i < e; i++, o += 2) this.to[i] = d.getUint16(o, true);
    this.kind = new Uint8Array(buf.slice(o, o + e)); o += e; this.cost = new Float32Array(e); for (let i = 0; i < e; i++, o++) this.cost[i] = d.getUint8(o) / 25;
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.via = new Uint8Array(n); this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n); this.run = 0;
    this.heap = new Int32Array(n * 8); this.hk = new Float32Array(n * 8);
    this.cells = new Map(); for (let i = 0; i < n; i++) { const k = this.ck(this.pos[i * 3], this.pos[i * 3 + 2]); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(i); }
  }
  ck(x, z) { return Math.floor((x + 96) / 3) * 64 + Math.floor((z + 96) / 3); }
  at(i) { return { x: this.pos[i * 3], y: this.pos[i * 3 + 1], z: this.pos[i * 3 + 2] }; }
  nearest(p) {
    let best = -1, bd = 1e9; const cx = Math.floor((p.x + 96) / 3), cz = Math.floor((p.z + 96) / 3);
    for (let r = 1; r < 5 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const n of this.cells.get((cx + i) * 64 + cz + j) || []) {
      const dy = this.pos[n * 3 + 1] - p.y, d = (this.pos[n * 3] - p.x) ** 2 + (this.pos[n * 3 + 2] - p.z) ** 2 + dy * dy * (dy > 0.5 ? 9 : 2); if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  /** A* route as [{x,y,z,kind}], where kind says how to reach that point. `noise` varies routes between bots. */
  path(from, to, noise = 0, seed = 1) {
    const a = typeof from === 'number' ? from : this.nearest(from), b = typeof to === 'number' ? to : this.nearest(to); if (a < 0 || b < 0) return null;
    const run = ++this.run, P = this.pos, bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], H = this.heap, K = this.hk; let sz = 0;
    const h = i => Math.sqrt((P[i * 3] - bx) ** 2 + (P[i * 3 + 1] - by) ** 2 + (P[i * 3 + 2] - bz) ** 2);
    const push = (i, k) => { if (sz >= H.length) return; let c = sz++; while (c) { const p = (c - 1) >> 1; if (K[p] <= k) break; H[c] = H[p]; K[c] = K[p]; c = p; } H[c] = i; K[c] = k; };
    const pop = () => { const r = H[0], i = H[--sz], k = K[sz]; let c = 0; for (;;) { let q = c * 2 + 1; if (q >= sz) break; if (q + 1 < sz && K[q + 1] < K[q]) q++; if (K[q] >= k) break; H[c] = H[q]; K[c] = K[q]; c = q; } H[c] = i; K[c] = k; return r; };
    this.g[a] = 0; this.from[a] = -1; this.stamp[a] = run; push(a, h(a));
    while (sz) {
      const c = pop(); if (this.closed[c] === run) continue; this.closed[c] = run; if (c === b) break;
      for (let e = this.start[c], E = this.start[c + 1]; e < E; e++) {
        const t = this.to[e]; if (this.closed[t] === run) continue; let w = this.cost[e];
        if (noise) { const q = Math.imul((Math.floor((P[t * 3] + 96) / 6) * 73 + Math.floor((P[t * 3 + 2] + 96) / 6) * 179 + Math.floor(P[t * 3 + 1] / 2 + 5) * 283 + seed) | 0, 2654435761) >>> 0; w *= 1 + noise * (q / 4294967296); }
        const g = this.g[c] + w; if (this.stamp[t] !== run || g < this.g[t]) { this.stamp[t] = run; this.g[t] = g; this.from[t] = c; this.via[t] = this.kind[e]; push(t, g + h(t)); }
      }
    }
    if (this.closed[b] !== run) return null;
    const out = []; for (let i = b; i >= 0; i = this.from[i]) out.push({ x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2], kind: i === a ? WALK : this.via[i] });
    return out.reverse();
  }
}
