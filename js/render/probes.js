// Baked light probes: a grid of points that know how much light arrives from each side. Moving things look theirs up.
import { THREE } from './shared.js';
import { clamp } from '../util.js';
export class Probes {
  constructor(buf, grid) { this.grid = grid; this.d = new Int8Array(buf); this.t = new Float32Array(12); this.lut = Float32Array.from({ length: 256 }, (_, i) => { const v = (i << 24) >> 24; return Math.sign(v) * (Math.abs(v) / 127) ** 2 * grid.range; }); }
  static make() { return { value: [new THREE.Vector4(0, .3, 0, 1), new THREE.Vector4(0, .3, 0, 1), new THREE.Vector4(0, .3, 0, 1)] }; }
  /** Fill a uSH uniform for a point; k < 1 eases towards the new light instead of snapping. */
  sample(x, y, z, u, k = 1) {
    const { o, d, n } = this.grid, t = this.t, D = this.d, L = this.lut, fx = clamp((x - o[0]) / d[0], 0, n[0] - 1.001), fy = clamp((y - o[1]) / d[1], 0, n[1] - 1.001), fz = clamp((z - o[2]) / d[2], 0, n[2] - 1.001), i = fx | 0, j = fy | 0, q = fz | 0, a = fx - i, b = fy - j, c = fz - q; t.fill(0);
    for (let m = 0; m < 8; m++) { const w = (m & 1 ? a : 1 - a) * (m & 2 ? b : 1 - b) * (m & 4 ? c : 1 - c); if (w < 1e-4) continue; const p = (((q + (m >> 2)) * n[1] + j + (m >> 1 & 1)) * n[0] + i + (m & 1)) * 12; for (let e = 0; e < 12; e++) t[e] += L[D[p + e] & 255] * w; }
    for (let ch = 0; ch < 3; ch++) { const v = u.value[ch]; v.x += (t[3 + ch] - v.x) * k; v.y += (t[6 + ch] - v.y) * k; v.z += (t[9 + ch] - v.z) * k; v.w += (t[ch] - v.w) * k; }
  }
}
