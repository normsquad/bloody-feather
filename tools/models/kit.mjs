// A tiny modelling toolkit. Shapes are drawn as side profiles in centimetres: f = forward, y = up, x = to the right.
// Every edge gets a chamfer whose normals blend between its two faces, which reads as a smooth machined edge.
import { ShapeUtils, Vector2, Matrix4, Vector3, Euler } from '../../vendor/three.module.min.js';

export const Z = { BODY: 0, POLY: 1, STEEL: 2, CHROME: 3, WOOD: 4, RUBBER: 5, BRASS: 6, LENS: 7, RED: 8, GREEN: 9, PAINT: 10, WRAP: 11, HOLE: 12, GOLD: 13 };
const S = 0.01, sub = (a, b) => [a[0] - b[0], a[1] - b[1]], nrm2 = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Expand [a, b, radius] corners into arcs. */
export function path(pts, seg = 4) {
  const out = [], n = pts.length; pts.forEach((p, i) => {
    const r = p[2] || 0; if (!r) { out.push([p[0], p[1]]); return; } const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = nrm2(sub(a, p)), v = nrm2(sub(b, p)), dot = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])), th = Math.acos(dot) / 2; if (th > 1.55) { out.push([p[0], p[1]]); return; }
    let d = r / Math.tan(th); d = Math.min(d, Math.hypot(...sub(a, p)) * 0.49, Math.hypot(...sub(b, p)) * 0.49); const R = d * Math.tan(th), bis = nrm2([u[0] + v[0], u[1] + v[1]]), c = [p[0] + bis[0] * R / Math.sin(th), p[1] + bis[1] * R / Math.sin(th)], s = [p[0] + u[0] * d, p[1] + u[1] * d], e = [p[0] + v[0] * d, p[1] + v[1] * d]; let a0 = Math.atan2(s[1] - c[1], s[0] - c[0]), a1 = Math.atan2(e[1] - c[1], e[0] - c[0]); while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
    for (let k = 0; k <= seg; k++) { const t = a0 + (a1 - a0) * k / seg; out.push([c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R]); }
  }); return out;
}
export const circle = (cx, cy, r, n = 16, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const rect = (a, b, c, d, r = 0) => [[a, b, r], [c, b, r], [c, d, r], [a, d, r]];

export class Kit {
  constructor() { this.v = []; this.i = { lo: [], hi: [], glass: [] }; this.z = Z.BODY; this.g = 0; this.f = 0; this.lod = 'lo'; this.m = [new Matrix4()]; this.meta = {}; }
  /** Set material zone, moving-part group and detail level for what follows. */
  as(z, g = this.g, lod = this.lod) { this.z = z; this.g = g; this.lod = lod; return this; }
  /** Parts of the factory sight: they carry a mark (8 on top of the group) and come off when another sight goes on. */
  sight(fn) { const f = this.f; this.f = 8; fn(); this.f = f; return this; }
  hi(fn) { const l = this.lod; this.lod = 'hi'; fn(); this.lod = l; return this; }
  /** Nest a transform: move in centimetres (x right, y up, f forward), rotate in degrees. */
  at(x, y, f, rx, ry, rz, fn) { const m = new Matrix4().makeRotationFromEuler(new Euler(rx * Math.PI / 180, ry * Math.PI / 180, rz * Math.PI / 180, 'YXZ')).setPosition(x * S, y * S, -f * S); this.m.push(this.m[this.m.length - 1].clone().multiply(m)); fn(); this.m.pop(); return this; }
  _v(p, n, wear = 0) { const M = this.m[this.m.length - 1], a = new Vector3(p[0] * S, p[1] * S, -p[2] * S).applyMatrix4(M), b = new Vector3(n[0], n[1], -n[2]).transformDirection(M); this.v.push({ p: [a.x, a.y, a.z], n: [b.x, b.y, b.z], z: this.z, g: this.g | this.f, w: wear }); return this.v.length - 1; }
  _t(a, b, c) { // wind each triangle to agree with its normals
    const A = this.v[a].p, B = this.v[b].p, C = this.v[c].p, u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...n) < 1e-13) return; const q = [0, 1, 2].map(k => this.v[a].n[k] + this.v[b].n[k] + this.v[c].n[k]), I = this.i[this.lod]; n[0] * q[0] + n[1] * q[1] + n[2] * q[2] >= 0 ? I.push(a, b, c) : I.push(a, c, b);
  }
  _q(a, b, c, d) { this._t(a, b, c); this._t(a, c, d); }

  /**
   * Extrude a profile between two offsets. ax 'x': profile is [f, y]; 'f': profile is [x, y]; 'y': profile is [x, f].
   * o: b chamfer, holes, smooth (degrees below which corners shade smoothly), taper (scale of the far end).
   */
  ext(pts, a0, a1, o = {}) {
    const ax = o.ax || 'x', b = Math.min(o.b ?? 0.12, Math.abs(a1 - a0) * 0.45), sm = Math.cos((o.smooth ?? 34) * Math.PI / 180), lo = Math.min(a0, a1), hi = Math.max(a0, a1), mk = (q, t) => ax === 'x' ? [t, q[1], q[0]] : ax === 'f' ? [q[0], q[1], t] : [q[0], t, q[1]], mn = (q, t) => ax === 'x' ? [t, q[1], q[0]] : ax === 'f' ? [q[0], q[1], t] : [q[0], t, q[1]];
    const loops = [pts, ...(o.holes || [])].map((p, i) => { p = path(p, o.seg || 4).filter((q, k, L) => Math.hypot(...sub(q, L[(k + 1) % L.length])) > 1e-4); if (area(p) < 0 !== i > 0) p.reverse(); return p; });
    const inset = loops.map(p => p.map((q, k) => { const a = p[(k + p.length - 1) % p.length], c = p[(k + 1) % p.length], u = nrm2(sub(q, a)), v = nrm2(sub(c, q)), n0 = [u[1], -u[0]], n1 = [v[1], -v[0]], d = 1 + n0[0] * n1[0] + n0[1] * n1[1], s = Math.min(1 / Math.max(d, 0.25), 2.2); return { q: [q[0] - (n0[0] + n1[0]) * b * s, q[1] - (n0[1] + n1[1]) * b * s], n0, n1, soft: n0[0] * n1[0] + n0[1] * n1[1] > sm }; }));
    const tri = ShapeUtils.triangulateShape(inset[0].map(k => new Vector2(...k.q)), inset.slice(1).map(l => l.map(k => new Vector2(...k.q)))), flat = inset.flat();
    for (const [t, s] of [[hi, 1], [lo, -1]]) { if (o.open && (o.open === s || o.open === 2)) continue; const id = flat.map(k => this._v(mk(k.q, t), mn([0, 0], s))); for (const [x, y, z] of tri) this._t(id[x], id[y], id[z]); }
    loops.forEach((p, li) => { const I = inset[li], n = p.length; for (let k = 0; k < n; k++) {
      const j = (k + 1) % n, A = I[k], B = I[j], na = A.soft ? nrm2([A.n0[0] + A.n1[0], A.n0[1] + A.n1[1]]) : A.n1, nb = B.soft ? nrm2([B.n0[0] + B.n1[0], B.n0[1] + B.n1[1]]) : B.n0;
      this._q(this._v(mk(p[k], lo + b), mn(na, 0)), this._v(mk(p[j], lo + b), mn(nb, 0)), this._v(mk(p[j], hi - b), mn(nb, 0)), this._v(mk(p[k], hi - b), mn(na, 0)));
      if (b > 0.004) for (const [t, s] of [[hi, 1], [lo, -1]]) this._q(this._v(mk(A.q, t), mn([0, 0], s), 1), this._v(mk(B.q, t), mn([0, 0], s), 1), this._v(mk(p[j], t - s * b), mn(nb, 0), 1), this._v(mk(p[k], t - s * b), mn(na, 0), 1));
    } }); return this;
  }
  /** Chamfered box from its centre and full size. */
  box(x, y, f, sx, sy, sf, b = 0.12) { return this.ext(rect(f - sf / 2, y - sy / 2, f + sf / 2, y + sy / 2, 0), x - sx / 2, x + sx / 2, { b: Math.min(b, sx * 0.3, sy * 0.3, sf * 0.3), smooth: 10 }); }
  /** Box with rounded side corners. */
  rbox(x, y, f, sx, sy, sf, r, b = 0.12) { return this.ext(rect(f - sf / 2, y - sy / 2, f + sf / 2, y + sy / 2, r), x - sx / 2, x + sx / 2, { b }); }
  /** Spin a [f, radius] profile around an axis running forward through (x, y). */
  lathe(x, y, prof, seg = 20, o = {}) {
    const sm = Math.cos((o.smooth ?? 40) * Math.PI / 180), off = o.turn || 0, ax = o.ax || 'f', P = prof.map(p => p.slice()), pt = (f, r, a) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return ax === 'f' ? [x + c, y + s, f] : ax === 'x' ? [f, x + c, y + s] : [x + c, f, y + s]; }, nv = (nf, nr, a) => { const c = Math.cos(a) * nr, s = Math.sin(a) * nr; return ax === 'f' ? [c, s, nf] : ax === 'x' ? [nf, c, s] : [c, nf, s]; }; // ax 'x': x,y are (y, f); ax 'y': x,y are (x, f)
    const dir = (P[P.length - 1][0] - P[0][0]) >= 0 ? 1 : -1, sn = P.slice(0, -1).map((p, i) => { const d = nrm2(sub(P[i + 1], p)); return [-d[1] * dir, d[0] * dir]; }); if (o.inside) sn.forEach(n => { n[0] *= -1; n[1] *= -1; });
    for (let i = 0; i < P.length - 1; i++) { const n = sn[i], a = i > 0 && sn[i - 1][0] * n[0] + sn[i - 1][1] * n[1] > sm ? nrm2([n[0] + sn[i - 1][0], n[1] + sn[i - 1][1]]) : n, b = i < sn.length - 1 && sn[i + 1][0] * n[0] + sn[i + 1][1] * n[1] > sm ? nrm2([n[0] + sn[i + 1][0], n[1] + sn[i + 1][1]]) : n, short = Math.hypot(...sub(P[i + 1], P[i])) < 0.2 ? 0.8 : 0;
      const flat = o.flat, R0 = [], R1 = []; for (let k = 0; k <= seg; k++) { const t = off + k / seg * Math.PI * 2; if (!flat) { R0.push(this._v(pt(P[i][0], P[i][1], t), nv(a[0], a[1], t), short)); R1.push(this._v(pt(P[i + 1][0], P[i + 1][1], t), nv(b[0], b[1], t), short)); } }
      for (let k = 0; k < seg; k++) { if (!flat) this._q(R0[k], R0[k + 1], R1[k + 1], R1[k]); else { const t0 = off + k / seg * Math.PI * 2, t1 = off + (k + 1) / seg * Math.PI * 2, tm = (t0 + t1) / 2; this._q(this._v(pt(P[i][0], P[i][1], t0), nv(n[0], n[1], tm), short), this._v(pt(P[i][0], P[i][1], t1), nv(n[0], n[1], tm), short), this._v(pt(P[i + 1][0], P[i + 1][1], t1), nv(n[0], n[1], tm), short), this._v(pt(P[i + 1][0], P[i + 1][1], t0), nv(n[0], n[1], tm), short)); } } }
    return this;
  }
  /** Solid rod with chamfered ends along f (or x / y with ax). */
  rod(x, y, f0, f1, r, seg = 16, o = {}) { const c = Math.min(o.c ?? 0.08, r * 0.4); return this.lathe(x, y, [[f0, 0], [f0, r - c], [f0 + c, r], [f1 - c, r], [f1, r - c], [f1, 0]], seg, o); }
  /** Open tube with visible wall thickness. */
  tube(x, y, f0, f1, r, ri, seg = 18, o = {}) { const c = 0.06; return this.lathe(x, y, [[f0, ri], [f0, r - c], [f0 + c, r], [f1 - c, r], [f1, r - c], [f1, ri]], seg, o).lathe(x, y, [[f0, ri], [f1, ri]], seg, { ...o, inside: 1 }); }
  /** Accessory rail: a base strip with cross slots. */
  rail(f0, f1, y, w = 2.1, h = 0.85, x = 0, rz = 0) { return this.at(x, y, 0, 0, 0, rz, () => { this.ext([[-w * 0.36, 0], [w * 0.36, 0], [w * 0.36, h * 0.42], [-w * 0.36, h * 0.42]], f0, f1, { ax: 'f', b: 0.03 }); const n = Math.floor((f1 - f0) / 1.0), p = [[-w * 0.36, h * 0.38], [-w / 2, h * 0.62], [-w / 2, h * 0.72], [-w * 0.36, h], [w * 0.36, h], [w / 2, h * 0.72], [w / 2, h * 0.62], [w * 0.36, h * 0.38]]; for (let i = 0; i < n; i++) this.ext(p, f0 + i + 0.12, f0 + i + 0.66, { ax: 'f', b: 0.05, smooth: 5 }); }); }
  /** Round pin or screw head standing off a side wall (s = +1 right, -1 left). */
  pin(s, x, y, f, r = 0.28, slot = 0) { this.lathe(y, f, s > 0 ? [[x - 0.1, r], [x + 0.05, r], [x + 0.09, r - 0.05], [x + 0.09, 0]] : [[-x + 0.1, r], [-x - 0.05, r], [-x - 0.09, r - 0.05], [-x - 0.09, 0]], 12, { ax: 'x' }); if (slot) { const z = this.z; this.z = Z.HOLE; slot === 6 ? this.lathe(y, f, s > 0 ? [[x + 0.095, r * 0.5], [x + 0.1, 0]] : [[-x - 0.095, r * 0.5], [-x - 0.1, 0]], 6, { ax: 'x' }) : this.box(s * (x + 0.085), y, f, 0.03, 0.07, r * 1.7, 0); this.z = z; } return this; }
  pins(x, list, r = 0.28, slot = 0) { for (const [f, y] of list) { this.pin(1, x, y, f, r, slot); this.pin(-1, x, y, f, r, slot); } return this; }
  /** Row of raised ribs on both sides of a part. */
  ribs(x, y0, y1, f0, f1, n, d = 0.12, lean = 0) { const w = (f1 - f0) / n; for (let i = 0; i < n; i++) { const f = f0 + (i + 0.5) * w; for (const s of [-1, 1]) this.ext([[f - w * 0.27, y0], [f + w * 0.27, y0], [f + w * 0.27 + lean, y1], [f - w * 0.27 + lean, y1]], s * x, s * (x + d), { b: d * 0.6 }); } return this; }
}
