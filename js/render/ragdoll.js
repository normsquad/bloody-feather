// A dead bird: 16 points joined by rods, moved with position-based physics. Every bone keeps the exact offset it had to its rod
// at the moment of death, so the body goes limp from whatever pose it was in without a jump.
import { mul, invRigid } from './m4.js';
import { LEG, WING, J } from './chicken.js';
import { sat, smooth } from '../util.js';
// points: 0 head 1 neck base 2 chest 3 hips 4 tail 5 hockR 6 footR 7 hockL 8 footL 9 elbowR 10 tipR 11 elbowL 12 tipL 13 sideR 14 sideL 15 beak
const RAD = [.095, .13, .23, .21, .05, .045, .035, .045, .035, .05, .04, .05, .04, .10, .10, .03], MASS = [.8, 1, 3, 3, .4, .5, .4, .5, .4, .4, .3, .4, .3, 1.5, 1.5, .3], N = 16;
const RODS = [[1, 2], [2, 3], [1, 3], [2, 13], [2, 14], [3, 13], [3, 14], [13, 14], [1, 13], [1, 14], [0, 1], [0, 15], [3, 4], [4, 13], [4, 14], [5, 6], [7, 8], [9, 10], [11, 12]];
/** Soft limits: [a, b, shortest] so joints do not fold through the body, and the head cannot tuck inside it. */
const LIMIT = [[0, 2, .42], [15, 1, .30], [5, 2, .50], [7, 2, .50], [6, 3, .44], [8, 3, .44], [5, 7, .22], [6, 8, .16], [10, 2, .42], [12, 2, .42], [9, 3, .40], [11, 3, .40], [6, 2, .60], [8, 2, .60], [9, 14, .50], [11, 13, .50], [10, 3, .36], [12, 3, .36], [0, 13, .40], [0, 14, .40]];
const T = new Float32Array(16), U = new Float32Array(16);
/** Frame at o, y axis along a->b, x axis towards (sx, sy, sz). */
function frame(m, ox, oy, oz, dx, dy, dz, sx, sy, sz) { let l = Math.hypot(dx, dy, dz) || 1e-6; dx /= l; dy /= l; dz /= l; let k = sx * dx + sy * dy + sz * dz; sx -= dx * k; sy -= dy * k; sz -= dz * k; l = Math.hypot(sx, sy, sz); if (l < 1e-4) { sx = 1 - dx * dx; sy = -dx * dy; sz = -dx * dz; l = Math.hypot(sx, sy, sz) || 1; } sx /= l; sy /= l; sz /= l; m[0] = sx; m[1] = sy; m[2] = sz; m[3] = 0; m[4] = dx; m[5] = dy; m[6] = dz; m[7] = 0; m[8] = sy * dz - sz * dy; m[9] = sz * dx - sx * dz; m[10] = sx * dy - sy * dx; m[11] = 0; m[12] = ox; m[13] = oy; m[14] = oz; m[15] = 1; return m; }

export class Ragdoll {
  constructor(c, kx, ky, kz, vx, vy, vz, hy) {
    this.c = c; const b = c.bones, p = this.p = new Float32Array(N * 3), at = (i, bone, x, y, z) => { const o = bone * 16; for (let r = 0; r < 3; r++) p[i * 3 + r] = b[o + r] * x + b[o + 4 + r] * y + b[o + 8 + r] * z + b[o + 12 + r]; };
    at(0, 0, 0, 1.63, -.10); at(1, 15, ...J[15]); at(2, 1, 0, 1.0, -.08); at(3, 2, 0, .86, .16); at(4, 17, 0, 1.12, .60); at(5, 10, 0, 0, 0); at(6, 11, 0, 0, 0); at(7, 13, 0, 0, 0); at(8, 14, 0, 0, 0); at(9, 4, 0, 0, 0); at(10, 5, 0, -.10, 0); at(11, 7, 0, 0, 0); at(12, 8, 0, -.10, 0); at(13, 1, .22, .98, -.02); at(14, 1, -.22, .98, -.02); at(15, 0, 0, 1.60, -.30);
    this.q = p.slice(); this.t = 0; this.acc = 0; this.still = 0; this.sleep = false; this.hit = 0; this.len = RODS.map(([i, j]) => this._d(i, j)); this.thr = 0; const y0 = c.y || 0, dt = 1 / 60; this.inv = MASS.map(m => 1 / m);
    // the push lands hardest near the height the shot hit, so headshots flip and leg shots fold
    for (let i = 0; i < N; i++) { const h = p[i * 3 + 1] - y0, k = Math.exp(-((h - hy) ** 2) / .22), r = () => (Math.random() - .5) * .8, v = [vx * .9 + kx * (.45 + k * 1.1) + r(), vy * .6 + ky * (.5 + k * .8) + Math.random() * .5, vz * .9 + kz * (.45 + k * 1.1) + r()]; for (let a = 0; a < 3; a++) this.q[i * 3 + a] -= v[a] * dt; }
    const kh = Math.hypot(kx, kz) || 1, sd = Math.random() < .5 ? -1 : 1; this.tx = kx / kh * .75 - kz / kh * sd * .8; this.tz = kz / kh * .75 + kx / kh * sd * .8; this.rel = []; this.l0 = {}; const rec = (bone, f) => { invRigid(U, 0, f, 0); const l = new Float32Array(16); mul(l, 0, U, 0, b, bone * 16); this.rel[bone] = l; }; this._frames(rec); // offsets of each bone to its rod
  }
  _d(i, j) { const p = this.p; return Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]); }
  _seg(i, j, s) { const p = this.p; return frame(T, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], p[j * 3] - p[i * 3], p[j * 3 + 1] - p[i * 3 + 1], p[j * 3 + 2] - p[i * 3 + 2], s[0], s[1], s[2]); }
  _frames(put) {
    const p = this.p, b = this.c.bones, s = [p[39] - p[42], p[40] - p[43], p[41] - p[44]]; put(2, this._seg(3, 2, s)); put(1, this._seg(2, 1, s)); put(15, this._seg(1, 0, s)); put(16, this._seg(1, 0, s)); put(0, this._seg(0, 15, s)); put(17, this._seg(3, 4, s));
    const from = (bone, x, y, z, j, k) => { const o = bone * 16, X = b[o] * x + b[o + 4] * y + b[o + 8] * z + b[o + 12], Y = b[o + 1] * x + b[o + 5] * y + b[o + 9] * z + b[o + 13], Z = b[o + 2] * x + b[o + 6] * y + b[o + 10] * z + b[o + 14]; const dx = p[j * 3] - X, dy = p[j * 3 + 1] - Y, dz = p[j * 3 + 2] - Z, l = Math.hypot(dx, dy, dz), f = frame(T, X, Y, Z, dx, dy, dz, ...s); if (this.l0[k] === undefined) this.l0[k] = l; else { const q = Math.max(.7, Math.min(1.4, l / this.l0[k])); f[4] *= q; f[5] *= q; f[6] *= q; } /* stretch to meet the next joint */ put(k, f); };
    from(2, LEG.x, LEG.y, LEG.z, 5, 9); from(2, -LEG.x, LEG.y, LEG.z, 7, 12); put(10, this._seg(5, 6, s)); put(11, this._seg(5, 6, s)); put(13, this._seg(7, 8, s)); put(14, this._seg(7, 8, s)); from(1, WING.x, WING.y, WING.z, 9, 3); from(1, -WING.x, WING.y, WING.z, 11, 6); put(4, this._seg(9, 10, s)); put(5, this._seg(9, 10, s)); put(7, this._seg(11, 12, s)); put(8, this._seg(11, 12, s));
  }
  _sub(W) {
    const p = this.p, q = this.q, dt = 1 / 60, g = 15.5 * (W && W.grav || 1) * dt * dt, bvh = W && W.bvh; let mv = 0;
    for (let i = 0; i < N; i++) { const o = i * 3; let vx = p[o] - q[o], vy = p[o + 1] - q[o + 1], vz = p[o + 2] - q[o + 2]; const l = Math.hypot(vx, vy, vz), k = l > .5 ? .5 / l : .992; vx *= k; vy *= k; vz *= k; q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; p[o] += vx; p[o + 1] += vy - g; p[o + 2] += vz; }
    // a limp body does not stay sitting up: tip it over until it lies down
    const up = (p[4] - p[10]) * 2.2; if (this.t < 1.6 && up > .15) for (const i of [0, 1, 2, 13, 14]) { p[i * 3] += this.tx * .0021; p[i * 3 + 2] += this.tz * .0021; }
    // shoulders and hip joints are fixed places on the body: rods from the elbow and hock towards them
    const b = this.c.bones; for (let it = 0; it < 5; it++) {
      for (let r = 0; r < RODS.length; r++) { const [i, j] = RODS[r]; this._pull(i, j, this.len[r], 1); } for (const [i, j, m] of LIMIT) { const d = this._d(i, j); if (d < m) this._pull(i, j, m, .5); } this._tie(9, 2, 13, .22, .38, .40); this._tie(11, 2, 14, .22, .38, .40); this._tie(5, 3, 13, .40, .66, .38); this._tie(7, 3, 14, .40, .66, .38);
    } void b;
    if (bvh) for (let i = 0; i < N; i++) { const o = i * 3, r = RAD[i]; let dx = p[o] - q[o], dy = p[o + 1] - q[o + 1], dz = p[o + 2] - q[o + 2], l = Math.hypot(dx, dy, dz); if (l > .012) { const h = bvh.ray(q[o], q[o + 1], q[o + 2], dx / l, dy / l, dz / l, l + r); if (h) { const vn = dx * h.nx + dy * h.ny + dz * h.nz; if (vn < 0) { const back = Math.max(0, l + r - h.d) * -(vn / l); p[o] += h.nx * back; p[o + 1] += h.ny * back; p[o + 2] += h.nz * back; const spd = -vn * 60; if (spd > 2.2 && i < 4) this.hit = Math.max(this.hit, spd); this._rub(o, h.nx, h.ny, h.nz, h.ny > .5 ? .42 : .15); } } }
      const f = bvh.ray(p[o], p[o + 1] + .25, p[o + 2], 0, -1, 0, r + .25); if (f && f.ny > .3) { const y = p[o + 1] + .25 - f.d + r; if (p[o + 1] < y) { p[o + 1] = y; this._rub(o, f.nx, f.ny, f.nz, .38); this.touch = 1; } } mv = Math.max(mv, Math.abs(p[o] - q[o]) + Math.abs(p[o + 1] - q[o + 1]) + Math.abs(p[o + 2] - q[o + 2])); }
    if (mv < .0045 || this.t > 2.4 && mv < .010) { if (++this.still > 14) this.sleep = true; } else this.still = 0;
  }
  _pull(i, j, d, k) { const p = this.p, a = i * 3, b = j * 3; let x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2]; const l = Math.hypot(x, y, z) || 1e-6, wa = this.inv[i], wb = this.inv[j], f = (l - d) / l / (wa + wb) * k; x *= f; y *= f; z *= f; p[a] += x * wa; p[a + 1] += y * wa; p[a + 2] += z * wa; p[b] -= x * wb; p[b + 1] -= y * wb; p[b + 2] -= z * wb; }
  _tie(i, a, b, lo, hi, m) { const d = this._d(i, b); if (d > hi) this._pull(i, b, hi, .8); else if (d < lo) this._pull(i, b, lo, .4); const e = this._d(i, a); if (e < m) this._pull(i, a, m, .6); else if (e > m + .16) this._pull(i, a, m + .16, .8); }
  _rub(o, nx, ny, nz, k) { const p = this.p, q = this.q, x = p[o] - q[o], y = p[o + 1] - q[o + 1], z = p[o + 2] - q[o + 2], n = x * nx + y * ny + z * nz; q[o] += (x - nx * n) * k + nx * n * .85; q[o + 1] += (y - ny * n) * k + ny * n * .85; q[o + 2] += (z - nz * n) * k + nz * n * .85; }
  /** Move the whole body along with whatever it lies on. f(x, y, z) returns the new place of a point. */
  carry(f) { for (const L of [this.p, this.q]) for (let i = 0; i < L.length; i += 3) { const o = f(L[i], L[i + 1], L[i + 2]); L[i] = o.x; L[i + 1] = o.y; L[i + 2] = o.z; } this.x = this.p[6]; this.y = this.p[7]; this.z = this.p[8]; if (this.sleep) { const b = this.c.bones; this._frames((k, g) => { mul(b, k * 16, g, 0, this.rel[k], 0); }); } }
  /** Advance; false once the body has faded away. hold: how long it lies there. */
  step(dt, W, hold = 9) {
    this.t += dt; if (!this.sleep) { this.acc = Math.min(this.acc + dt, .05); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this._sub(W); } const b = this.c.bones; this._frames((k, f) => { mul(b, k * 16, f, 0, this.rel[k], 0); }); }
    const u = this.c.mat.uniforms; u.uFade.value = 1 - smooth(sat((this.t - hold) / 1.2)); u.uBlood.value = Math.min(1, this.t * 1.4); this.x = this.p[6]; this.y = this.p[7]; this.z = this.p[8]; return this.t < hold + 1.25;
  }
}
