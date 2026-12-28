// Triangle BVH for the static world: rays for bullets and sight lines, capsules for players.
// Plain typed arrays and no dependencies, so the browser, the server and the bake tools share it.

const EPS = 1e-9;

export class BVH {
  /** @param {Float32Array} tris 9 floats per triangle  @param {Uint8Array} mats surface id per triangle */
  constructor(tris, mats) {
    const n = tris.length / 9;
    this.n = n; this.src = tris; this.mats = mats;
    const idx = new Int32Array(n), cen = new Float32Array(n * 3), bb = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      idx[i] = i;
      const o = i * 9;
      for (let a = 0; a < 3; a++) {
        const p = tris[o + a], q = tris[o + 3 + a], r = tris[o + 6 + a];
        const lo = Math.min(p, q, r), hi = Math.max(p, q, r);
        bb[i * 6 + a] = lo; bb[i * 6 + 3 + a] = hi; cen[i * 3 + a] = (lo + hi) / 2;
      }
    }
    const bounds = [], left = [], count = [];
    const build = (s, e) => {
      const id = left.length; left.push(0); count.push(0);
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], cb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = s; i < e; i++) {
        const t = idx[i];
        for (let a = 0; a < 3; a++) {
          if (bb[t * 6 + a] < b[a]) b[a] = bb[t * 6 + a];
          if (bb[t * 6 + 3 + a] > b[a + 3]) b[a + 3] = bb[t * 6 + 3 + a];
          const c = cen[t * 3 + a]; if (c < cb[a]) cb[a] = c; if (c > cb[a + 3]) cb[a + 3] = c;
        }
      }
      for (let a = 0; a < 6; a++) bounds[id * 6 + a] = b[a];
      const m = e - s;
      if (m <= 3) { left[id] = s; count[id] = m; return id; }
      // binned surface-area split
      const B = 12, area = q => { const x = q[3] - q[0], y = q[4] - q[1], z = q[5] - q[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
      let best = 1e30, bAxis = -1, bPos = 0;
      for (let a = 0; a < 3; a++) {
        const lo = cb[a], ex = cb[a + 3] - lo; if (ex < 1e-5) continue;
        const bins = Array.from({ length: B }, () => ({ n: 0, b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }));
        for (let i = s; i < e; i++) {
          const t = idx[i], k = Math.min(B - 1, Math.floor((cen[t * 3 + a] - lo) / ex * B)), q = bins[k];
          q.n++;
          for (let c = 0; c < 3; c++) { if (bb[t * 6 + c] < q.b[c]) q.b[c] = bb[t * 6 + c]; if (bb[t * 6 + 3 + c] > q.b[c + 3]) q.b[c + 3] = bb[t * 6 + 3 + c]; }
        }
        const ra = [], rn = []; let acc = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], cn = 0;
        for (let k = B - 1; k > 0; k--) {
          for (let c = 0; c < 3; c++) { acc[c] = Math.min(acc[c], bins[k].b[c]); acc[c + 3] = Math.max(acc[c + 3], bins[k].b[c + 3]); }
          cn += bins[k].n; ra[k] = area(acc); rn[k] = cn;
        }
        acc = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; cn = 0;
        for (let k = 0; k < B - 1; k++) {
          for (let c = 0; c < 3; c++) { acc[c] = Math.min(acc[c], bins[k].b[c]); acc[c + 3] = Math.max(acc[c + 3], bins[k].b[c + 3]); }
          cn += bins[k].n;
          if (!cn || !rn[k + 1]) continue;
          const cost = cn * area(acc) + rn[k + 1] * ra[k + 1];
          if (cost < best) { best = cost; bAxis = a; bPos = lo + ex * (k + 1) / B; }
        }
      }
      let mid;
      if (bAxis < 0) mid = (s + e) >> 1;
      else {
        let i = s, j = e - 1;
        while (i <= j) { if (cen[idx[i] * 3 + bAxis] < bPos) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; j--; } }
        mid = i; if (mid === s || mid === e) mid = (s + e) >> 1;
      }
      build(s, mid);                       // left child is always id + 1
      left[id] = build(mid, e); count[id] = 0;
      return id;
    };
    build(0, n);
    this.bounds = new Float32Array(bounds); this.link = new Int32Array(left); this.count = new Int32Array(count);
    // triangles reordered for locality, with precomputed normals
    this.t = new Float32Array(n * 9); this.nrm = new Float32Array(n * 3); this.mat = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const s = idx[i] * 9, d = i * 9;
      for (let k = 0; k < 9; k++) this.t[d + k] = tris[s + k];
      const T = this.t, ux = T[d + 3] - T[d], uy = T[d + 4] - T[d + 1], uz = T[d + 5] - T[d + 2], vx = T[d + 6] - T[d], vy = T[d + 7] - T[d + 1], vz = T[d + 8] - T[d + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      this.nrm[i * 3] = nx / l; this.nrm[i * 3 + 1] = ny / l; this.nrm[i * 3 + 2] = nz / l;
      this.mat[i] = mats ? mats[idx[i]] : 0;
    }
    this.stack = new Int32Array(128);
    this.hit = { d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, mat: 0, tri: -1 };
  }

  /** Closest hit along a ray. Returns a shared object (copy what you keep) or null. */
  ray(ox, oy, oz, dx, dy, dz, max = 1e9) {
    const B = this.bounds, T = this.t, st = this.stack;
    const ix = 1 / (Math.abs(dx) < EPS ? EPS : dx), iy = 1 / (Math.abs(dy) < EPS ? EPS : dy), iz = 1 / (Math.abs(dz) < EPS ? EPS : dz);
    let sp = 0, best = max, tri = -1; st[sp++] = 0;
    while (sp) {
      const id = st[--sp], o = id * 6;
      const x1 = (B[o] - ox) * ix, x2 = (B[o + 3] - ox) * ix, y1 = (B[o + 1] - oy) * iy, y2 = (B[o + 4] - oy) * iy, z1 = (B[o + 2] - oz) * iz, z2 = (B[o + 5] - oz) * iz;
      const tn = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)), tf = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
      if (tf < 0 || tn > tf || tn > best) continue;
      const c = this.count[id];
      if (!c) { st[sp++] = this.link[id]; st[sp++] = id + 1; continue; }
      for (let i = this.link[id], e = i + c; i < e; i++) {
        if (this.mat[i] === 255) continue; // player-only collision
        const k = i * 9;
        const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2], e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -EPS && det < EPS) continue;
        const inv = 1 / det, sx = ox - T[k], sy = oy - T[k + 1], sz = oz - T[k + 2], u = (sx * px + sy * py + sz * pz) * inv;
        if (u < -1e-5 || u > 1.00001) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < -1e-5 || u + v > 1.00001) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > 1e-5 && t < best) { best = t; tri = i; }
      }
    }
    if (tri < 0) return null;
    const h = this.hit, N = this.nrm, j = tri * 3; h.d = best; h.tri = tri;
    h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best;
    const s = N[j] * dx + N[j + 1] * dy + N[j + 2] * dz > 0 ? -1 : 1;
    h.nx = N[j] * s; h.ny = N[j + 1] * s; h.nz = N[j + 2] * s; h.mat = this.mat[tri]; h.back = s < 0;
    return h;
  }

  /** True when nothing blocks the straight line between two points. */
  clear(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, B = this.bounds, T = this.t, st = this.stack;
    const ix = 1 / (Math.abs(dx) < EPS ? EPS : dx), iy = 1 / (Math.abs(dy) < EPS ? EPS : dy), iz = 1 / (Math.abs(dz) < EPS ? EPS : dz);
    let sp = 0; st[sp++] = 0;
    while (sp) {
      const id = st[--sp], o = id * 6;
      const x1 = (B[o] - ax) * ix, x2 = (B[o + 3] - ax) * ix, y1 = (B[o + 1] - ay) * iy, y2 = (B[o + 4] - ay) * iy, z1 = (B[o + 2] - az) * iz, z2 = (B[o + 5] - az) * iz;
      const tn = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)), tf = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
      if (tf < 0 || tn > tf || tn > 1) continue;
      const c = this.count[id];
      if (!c) { st[sp++] = this.link[id]; st[sp++] = id + 1; continue; }
      for (let i = this.link[id], e = i + c; i < e; i++) {
        if (this.mat[i] === 255) continue; // player-only collision
        const k = i * 9;
        const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2], e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -EPS && det < EPS) continue;
        const inv = 1 / det, sx = ax - T[k], sy = ay - T[k + 1], sz = az - T[k + 2], u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > 1e-4 && t < 0.9999) return false;
      }
    }
    return true;
  }

  /**
   * Deepest overlap between an upright capsule (feet at x,y,z) and the world.
   * Writes push-out direction and depth into `out`; returns false when clear.
   */
  capsule(x, y, z, r, h, out) {
    const B = this.bounds, st = this.stack, y0 = y + r, y1 = y + Math.max(h - r, r + 1e-3), r2 = r * r;
    const lx = x - r, hx = x + r, ly = y, hy = y + h, lz = z - r, hz = z + r;
    let sp = 0, best = 0, found = false; st[sp++] = 0;
    while (sp) {
      const id = st[--sp], o = id * 6;
      if (B[o] > hx || B[o + 3] < lx || B[o + 1] > hy || B[o + 4] < ly || B[o + 2] > hz || B[o + 5] < lz) continue;
      const c = this.count[id];
      if (!c) { st[sp++] = this.link[id]; st[sp++] = id + 1; continue; }
      for (let i = this.link[id], e = i + c; i < e; i++) {
        const N = this.nrm, nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], k = i * 9, T = this.t;
        // faces only push from their front side
        const side0 = (x - T[k]) * nx + (y0 - T[k + 1]) * ny + (z - T[k + 2]) * nz, side1 = side0 + (y1 - y0) * ny;
        const front = Math.max(side0, side1); if (front < -r || Math.min(side0, side1) > r) continue;
        const d2 = segTri(x, y0, z, y1, T, k);
        if (d2 >= r2) continue;
        const d = Math.sqrt(d2); let px = CP.sx - CP.tx, py = CP.sy - CP.ty, pz = CP.sz - CP.tz, pen;
        if (d < 1e-4 || px * nx + py * ny + pz * nz < 0) { px = nx; py = ny; pz = nz; pen = r + (d < 1e-4 ? Math.max(0, -Math.min(side0, side1)) : d); if (pen > r * 1.6) continue; }
        else { px /= d; py /= d; pz /= d; pen = r - d; }
        if (pen > best) { best = pen; found = true; out.nx = px; out.ny = py; out.nz = pz; out.pen = pen; out.mat = this.mat[i]; out.fy = ny; }
      }
    }
    return found;
  }
}

// ---- closest points between the vertical segment (x, y0..y1, z) and a triangle ----
const CP = { sx: 0, sy: 0, sz: 0, tx: 0, ty: 0, tz: 0 };
let bd = 0;
const tryPt = (sx, sy, sz, tx, ty, tz) => {
  const d = (sx - tx) ** 2 + (sy - ty) ** 2 + (sz - tz) ** 2;
  if (d < bd) { bd = d; CP.sx = sx; CP.sy = sy; CP.sz = sz; CP.tx = tx; CP.ty = ty; CP.tz = tz; }
};
function edge(x, y0, z, y1, ax, ay, az, bx, by, bz) {
  // segment 1: vertical. segment 2: a->b.
  const ex = bx - ax, ey = by - ay, ez = bz - az, L = y1 - y0, e = ex * ex + ey * ey + ez * ez, rx = x - ax, ry = y0 - ay, rz = z - az;
  const f = ex * rx + ey * ry + ez * rz, c = L * ry, b = L * ey, a = L * L, den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  tryPt(x, y0 + L * s, z, ax + ex * t, ay + ey * t, az + ez * t);
}
function inside(px, py, pz, T, k) {
  // is the point (already on the plane) inside triangle k?
  const v0x = T[k + 6] - T[k], v0y = T[k + 7] - T[k + 1], v0z = T[k + 8] - T[k + 2], v1x = T[k + 3] - T[k], v1y = T[k + 4] - T[k + 1], v1z = T[k + 5] - T[k + 2], v2x = px - T[k], v2y = py - T[k + 1], v2z = pz - T[k + 2];
  const d00 = v0x * v0x + v0y * v0y + v0z * v0z, d01 = v0x * v1x + v0y * v1y + v0z * v1z, d02 = v0x * v2x + v0y * v2y + v0z * v2z, d11 = v1x * v1x + v1y * v1y + v1z * v1z, d12 = v1x * v2x + v1y * v2y + v1z * v2z;
  const inv = 1 / (d00 * d11 - d01 * d01 || 1e-12), u = (d11 * d02 - d01 * d12) * inv, v = (d00 * d12 - d01 * d02) * inv;
  return u >= 0 && v >= 0 && u + v <= 1;
}
function segTri(x, y0, z, y1, T, k) {
  bd = 1e30;
  const ax = T[k], ay = T[k + 1], az = T[k + 2], bx = T[k + 3], by = T[k + 4], bz = T[k + 5], cx = T[k + 6], cy = T[k + 7], cz = T[k + 8];
  let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return 1e30; nx /= l; ny /= l; nz /= l;
  const d0 = (x - ax) * nx + (y0 - ay) * ny + (z - az) * nz, d1 = d0 + (y1 - y0) * ny;
  if (d0 * d1 < 0) { const s = d0 / (d0 - d1), py = y0 + (y1 - y0) * s; if (inside(x, py, z, T, k)) { tryPt(x, py, z, x, py, z); return 0; } }
  let px = x - nx * d0, py = y0 - ny * d0, pz = z - nz * d0; if (inside(px, py, pz, T, k)) tryPt(x, y0, z, px, py, pz);
  px = x - nx * d1; py = y1 - ny * d1; pz = z - nz * d1; if (inside(px, py, pz, T, k)) tryPt(x, y1, z, px, py, pz);
  edge(x, y0, z, y1, ax, ay, az, bx, by, bz); edge(x, y0, z, y1, bx, by, bz, cx, cy, cz); edge(x, y0, z, y1, cx, cy, cz, ax, ay, az);
  return bd;
}
