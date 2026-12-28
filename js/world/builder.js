// Turns simple shapes (boxes, ramps, cylinders) into render surfaces, lightmap charts and collision.
import { hexLin, PI, TAU } from '../util.js';

/** Surface types: texture-array layer, metres per texture repeat, metalness, and the sound/impact family. */
export const SURF = {
  panel:    { id: 0,  s: 2,   metal: 0,   kind: 'stone' },   // painted block with moulded grid lines
  concrete: { id: 1,  s: 4,   metal: 0,   kind: 'stone' },
  paver:    { id: 2,  s: 3,   metal: 0,   kind: 'stone' },
  corr:     { id: 3,  s: 1.6, metal: 0.25, kind: 'metal' },  // corrugated container steel
  plate:    { id: 4,  s: 1.5, metal: 0.6, kind: 'metal' },   // tread plate
  wood:     { id: 5,  s: 2,   metal: 0,   kind: 'wood' },
  brick:    { id: 6,  s: 2,   metal: 0,   kind: 'stone' },
  tile:     { id: 7,  s: 1.6, metal: 0,   kind: 'stone' },   // glazed canal tile
  plaster:  { id: 8,  s: 5,   metal: 0,   kind: 'stone' },
  leaf:     { id: 9,  s: 1.4, metal: 0,   kind: 'leaf' },
  asphalt:  { id: 10, s: 4,   metal: 0,   kind: 'stone' },
  fabric:   { id: 11, s: 0.8, metal: 0,   kind: 'leaf' },
  window:   { id: 12, s: 3,   metal: 0,   kind: 'glass' },
  metal:    { id: 13, s: 2,   metal: 0.35, kind: 'metal' },  // smooth painted metal
  crate:    { id: 14, s: 1,   metal: 0,   kind: 'wood' },
  sandbag:  { id: 15, s: 1,   metal: 0,   kind: 'leaf' },
  dirt:     { id: 16, s: 4,   metal: 0,   kind: 'leaf' },    // earth, sand and mud, tinted by colour
  block:    { id: 17, s: 2.4, metal: 0,   kind: 'stone' },   // rough stone blocks
  snow:     { id: 18, s: 4,   metal: 0,   kind: 'leaf' },
  rock:     { id: 19, s: 3,   metal: 0,   kind: 'stone' },
  bark:     { id: 20, s: 1.2, metal: 0,   kind: 'wood' },
  steel:    { id: 21, s: 1.6, metal: 0.8, kind: 'metal' },   // brushed stainless
};
export const KINDS = ['stone', 'metal', 'wood', 'leaf', 'glass', 'water'];
/** Collision-only surfaces that stop players but let bullets and sight lines through (railings). */
export const CLIP = 255;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], neg = a => [-a[0], -a[1], -a[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Rotation from Euler angles (applied Z, then X, then Y), as three column vectors. */
function basis(ry = 0, rx = 0, rz = 0) {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  const r = v => { let [x, y, z] = v;[x, y] = [x * cz - y * sz, x * sz + y * cz];[y, z] = [y * cx - z * sx, y * sx + z * cx];[x, z] = [x * cy + z * sy, -x * sy + z * cy]; return [x, y, z]; };
  return [r([1, 0, 0]), r([0, 1, 0]), r([0, 0, 1])];
}

export class Builder {
  constructor() { this.charts = []; this.solids = []; this.tris = []; this.triMat = []; this.frames = [{ m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] }]; this.side = 0; this.decals = []; }
  get f() { return this.frames[this.frames.length - 1]; }
  pt(p) { const { m, t } = this.f; return [m[0][0] * p[0] + m[1][0] * p[1] + m[2][0] * p[2] + t[0], m[0][1] * p[0] + m[1][1] * p[1] + m[2][1] * p[2] + t[1], m[0][2] * p[0] + m[1][2] * p[1] + m[2][2] * p[2] + t[2]]; }
  vec(p) { const { m } = this.f; return [m[0][0] * p[0] + m[1][0] * p[1] + m[2][0] * p[2], m[0][1] * p[0] + m[1][1] * p[1] + m[2][1] * p[2], m[0][2] * p[0] + m[1][2] * p[1] + m[2][2] * p[2]]; }
  /** Run fn inside a moved and rotated local frame. */
  at(x, y, z, ry, fn) {
    const B = basis(ry);
    this.frames.push({ m: B.map(v => this.vec(v)), t: this.pt([x, y, z]) }); fn(); this.frames.pop();
  }
  /** Run fn for the west half, then again turned 180 degrees for the east half. */
  both(fn) {
    this.side = 0; fn(0);
    this.side = 1; this.frames.push({ m: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], t: [0, 0, 0] }); fn(1); this.frames.pop(); this.side = 0;
  }

  _solid(tris, mat) { for (const t of tris) { for (const p of t) this.tris.push(p[0], p[1], p[2]); this.triMat.push(mat); } }
  _chart(c) { this.charts.push(c); return c; }

  /**
   * Oriented box. opts: m surface, c colour, solid, hollow (collides, but does not hide faces inside it), faces (string of x X y Y z Z to keep), fit (stretch texture per face),
   * edge (bevelled edge highlight), lm (lightmap texels per metre), e (emissive colour), group.
   */
  obox(c, h, o = {}) {
    const B = basis(o.ry, o.rx, o.rz).map(v => this.vec(v)), C = this.pt(c), S = SURF[o.m || 'panel'];
    const axisAligned = B.every(v => v.some(k => Math.abs(k) > 0.9999));
    const corner = (i, j, k) => add(C, add(add(mul(B[0], h[0] * i), mul(B[1], h[1] * j)), mul(B[2], h[2] * k)));
    if (o.solid !== false) {
      const mat = o.clip ? CLIP : KINDS.indexOf(S.kind), P = [corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1), corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)];
      const q = (a, b, c2, d) => [[P[a], P[b], P[c2]], [P[a], P[c2], P[d]]];
      this._solid([...q(4, 5, 6, 7), ...q(1, 0, 3, 2), ...q(5, 1, 2, 6), ...q(0, 4, 7, 3), ...q(7, 6, 2, 3), ...q(0, 1, 5, 4)], mat);
      if (axisAligned && !o.clip && !o.hollow) {
        const a = corner(-1, -1, -1), b = corner(1, 1, 1);
        this.solids.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])]);
      }
    }
    if (o.clip) return;
    const keep = o.faces ?? 'xXyYzZ';
    // each face: normal axis+sign, horizontal axis, vertical axis
    const F = [['X', 0, 1, 2, -1, 1, 1], ['x', 0, -1, 2, 1, 1, 1], ['Y', 1, 1, 0, 1, 2, -1], ['y', 1, -1, 0, 1, 2, 1], ['Z', 2, 1, 0, 1, 1, 1], ['z', 2, -1, 0, -1, 1, 1]];
    for (const [key, na, ns, ua, us, va, vs] of F) {
      if (!keep.includes(key)) continue;
      const n = mul(B[na], ns), t = mul(B[ua], us), b = mul(B[va], vs), w = h[ua] * 2, hh = h[va] * 2;
      const org = add(add(add(C, mul(n, h[na])), mul(t, -h[ua])), mul(b, -h[va]));
      this._chart({ org, t, b, n, w, h: hh, S, aa: axisAligned, poly: [[0, 0], [1, 0], [1, 1], [0, 1]], ...this._look(o) });
    }
  }
  _look(o) {
    return { col: Array.isArray(o.c) ? o.c : hexLin(o.c || '#ffffff'), fit: o.fit || 0, edge: o.edge === undefined ? 1 : o.edge, dens: o.lm ?? 5, emi: o.e ? hexLin(o.e).map(v => v * (o.ei || 4)) : null, group: o.group || 'solid', rough: o.rough ?? 1, sss: o.sss || 0 };
  }
  /** Axis-aligned box from two corners. */
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    this.obox([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2], o);
  }
  /** Solid wedge filling the box, rising towards dir ('+x', '-x', '+z', '-z'). */
  ramp(x0, y0, z0, x1, y1, z1, dir, o = {}) {
    const S = SURF[o.m || 'panel'], L = this._look(o), P = (x, y, z) => this.pt([x, y, z]);
    // local frame: a = start of the slope (low), b = end (high); l/r = sides
    const isX = dir[1] === 'x', up = dir[0] === '+', lo = isX ? (up ? x0 : x1) : (up ? z0 : z1), hi = isX ? (up ? x1 : x0) : (up ? z1 : z0);
    const s0 = isX ? z0 : x0, s1 = isX ? z1 : x1, mk = (u, y, v) => isX ? P(u, y, v) : P(v, y, u);
    const A0 = mk(lo, y0, s0), A1 = mk(lo, y0, s1), B0 = mk(hi, y1, s0), B1 = mk(hi, y1, s1), C0 = mk(hi, y0, s0), C1 = mk(hi, y0, s1);
    const center = mul(add(add(A0, A1), add(add(B0, B1), add(C0, C1))), 1 / 6);
    const face = (org, tv, bv, poly) => {
      let w = len(tv), h = len(bv), t = nrm(tv), b = nrm(bv), n = crs(t, b);
      if (dot(n, add(org, mul(center, -1))) < 0) { org = add(org, tv); t = neg(t); n = neg(n); poly = poly.map(p => [1 - p[0], p[1]]).reverse(); }
      this._chart({ org, t, b, n, w, h, S, poly, ...L });
    };
    face(A0, add(A1, neg(A0)), add(B0, neg(A0)), [[0, 0], [1, 0], [1, 1], [0, 1]]);       // slope
    face(C0, add(C1, neg(C0)), add(B0, neg(C0)), [[0, 0], [1, 0], [1, 1], [0, 1]]);       // back
    face(A0, add(C0, neg(A0)), add(B0, neg(C0)), [[0, 0], [1, 0], [1, 1]]);               // sides
    face(A1, add(C1, neg(A1)), add(B1, neg(C1)), [[0, 0], [1, 0], [1, 1]]);
    if (o.solid !== false) {
      const T = [], tri = (a, b, c) => { const n = crs(add(b, neg(a)), add(c, neg(a))); T.push(dot(n, add(a, neg(center))) < 0 ? [a, c, b] : [a, b, c]); };
      tri(A0, A1, B1); tri(A0, B1, B0); tri(C0, C1, B1); tri(C0, B1, B0); tri(A0, C0, B0); tri(A1, C1, B1); tri(A0, A1, C1); tri(A0, C1, C0);
      this._solid(T, KINDS.indexOf(S.kind));
    }
  }
  /** Cylinder. axis 'y' stands up from y0; 'x' / 'z' run from the given start point. */
  cyl(x, y, z, r, l, o = {}) {
    const S = SURF[o.m || 'metal'], L = this._look(o), seg = o.seg || 16, ax = o.axis || 'y', r2 = o.r2 ?? r;
    const A = ax === 'y' ? [0, 1, 0] : ax === 'x' ? [1, 0, 0] : [0, 0, 1], U = ax === 'x' ? [0, 0, 1] : [1, 0, 0], W = crs(A, U);
    const a = this.vec(A), u = this.vec(U), w = this.vec(W), C = this.pt([x, y, z]), off = (o.turn || 0) * PI / seg;
    const ring = (i, t) => { const th = off + i / seg * TAU, rr = r + (r2 - r) * t, d = add(mul(u, Math.cos(th)), mul(w, Math.sin(th))); return { p: add(add(C, mul(a, l * t)), mul(d, rr)), n: d }; };
    const flat = o.flat || seg <= 8;
    if (flat) for (let i = 0; i < seg; i++) {
      const p0 = ring(i, 0), p1 = ring(i + 1, 0), q0 = ring(i, 1); const tv = add(p0.p, neg(p1.p)), bv = add(q0.p, neg(p0.p));
      this._chart({ org: p1.p, t: nrm(tv), b: nrm(bv), n: nrm(crs(nrm(tv), nrm(bv))), w: len(tv), h: len(bv), S, poly: r === r2 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [0.5 + r2 / r / 2, 1], [0.5 - r2 / r / 2, 1]], ...L });
    } else this._chart({ cyl: ring, seg, w: TAU * Math.max(r, r2), h: l, axis: a, S, ...L });
    const cap = (t, s) => { if (o.caps === false) return; const poly = []; for (let i = 0; i < seg; i++) { const th = off + i / seg * TAU * s; poly.push([0.5 + Math.cos(th) * 0.5, 0.5 + Math.sin(th) * 0.5]); }
      const rr = t ? r2 : r; if (rr < 0.01) return; const n = mul(a, t ? 1 : -1), tt = u, bb = crs(n, tt), org = add(add(add(C, mul(a, l * t)), mul(tt, -rr)), mul(bb, -rr));
      this._chart({ org, t: tt, b: bb, n, w: rr * 2, h: rr * 2, S, poly: poly.map(p => p), round: 1, ...L }); };
    cap(1, 1); if (o.bottom || ax !== 'y') cap(0, 1);
    if (o.solid !== false) {
      const T = [], n = Math.min(seg, 10), rg = (i, t) => { const th = off + i / n * TAU, rr = (r + (r2 - r) * t); return add(add(C, mul(a, l * t)), add(mul(u, Math.cos(th) * rr), mul(w, Math.sin(th) * rr))); }, c0 = C, c1 = add(C, mul(a, l));
      const mid = add(C, mul(a, l / 2)), tri = (p, q, s) => { const m = crs(add(q, neg(p)), add(s, neg(p))); T.push(dot(m, add(p, neg(mid))) < 0 ? [p, s, q] : [p, q, s]); };
      for (let i = 0; i < n; i++) { tri(rg(i, 0), rg(i + 1, 0), rg(i + 1, 1)); tri(rg(i, 0), rg(i + 1, 1), rg(i, 1)); tri(c1, rg(i, 1), rg(i + 1, 1)); tri(c0, rg(i, 0), rg(i + 1, 0)); }
      this._solid(T, KINDS.indexOf(S.kind));
    }
  }
  /** Free polygon (planar), both sides drawn when double is set. */
  poly(pts, o = {}) {
    const P = pts.map(p => this.pt(p)), t0 = nrm(add(P[1], neg(P[0]))); let n = nrm(crs(t0, add(P[2], neg(P[0])))); const S = SURF[o.m || 'fabric'];
    const mk = (n, t) => { const b = crs(n, t); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of P) { const a = dot(p, t), c = dot(p, b); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, c); b1 = Math.max(b1, c); }
      const w = a1 - a0, h = b1 - b0, d = dot(P[0], n), org = add(add(mul(t, a0), mul(b, b0)), mul(n, d)); let poly = P.map(p => [(dot(p, t) - a0) / w, (dot(p, b) - b0) / h]);
      this._chart({ org, t, b, n, w, h, S, poly, ...this._look(o) }); };
    mk(n, t0); if (o.double) { n = neg(n); P.reverse(); mk(n, neg(t0)); }
  }
  /** Flat picture from the decal atlas, facing along n, with `up` as its top. */
  decal(name, c, n, w, h, o = {}) {
    const N = nrm(this.vec(n)), up = nrm(this.vec(o.up || (Math.abs(n[1]) > 0.5 ? [0, 0, -1] : [0, 1, 0]))); let t = nrm(crs(up, N)), b = crs(N, t);
    if (o.rot) { const c1 = Math.cos(o.rot), s1 = Math.sin(o.rot), t2 = add(mul(t, c1), mul(b, s1)); b = add(mul(b, c1), mul(t, -s1)); t = t2; }
    const C = add(this.pt(c), mul(N, o.lift ?? 0.006)), org = add(add(C, mul(t, -w / 2)), mul(b, -h / 2));
    this._chart({ org, t, b, n: N, w, h, S: SURF.metal, poly: [[0, 0], [1, 0], [1, 1], [0, 1]], ...this._look({ ...o, edge: 0, lm: o.lm ?? 3, group: 'decal' }), emi: o.emi ? [o.emi, o.emi, o.emi] : null, decal: name });
  }

  /** Rolling ground: one smooth sheet from (x0, z0), nx by nz cells of `step` metres, height h(x, z), colour col(x, z, y, slope). */
  field(x0, z0, nx, nz, step, h, col, o = {}) {
    const S = SURF[o.m || 'dirt'], H = new Float32Array((nx + 1) * (nz + 1)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * (nx + 1) + i] = h(x0 + i * step, z0 + j * step);
    const at = (i, j) => H[Math.max(0, Math.min(nz, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))], N = (i, j) => nrm([at(i - 1, j) - at(i + 1, j), 2 * step, at(i, j - 1) - at(i, j + 1)]);
    const c = { grid: { x0, z0, nx, nz, step, at, N }, w: nx * step, h: nz * step, n: [0, 1, 0], t: [1, 0, 0], b: [0, 0, 1], S, aa: false, ...this._look({ edge: 0, ...o }), colAt: (i, j) => col(x0 + i * step, z0 + j * step, at(i, j), N(i, j)[1]) }; this._chart(c);
    if (o.solid !== false) { const T = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = (a, b) => [x0 + (i + a) * step, at(i + a, j + b), z0 + (j + b) * step]; T.push([p(0, 0), p(0, 1), p(1, 1)], [p(0, 0), p(1, 1), p(1, 0)]); } this._solid(T, KINDS.indexOf(S.kind)); } return c;
  }

  /** A smooth curved sheet: f(u, v) gives a point for u and v from 0 to 1, drawn as nu by nv pieces. It faces du x dv; `flip` turns it round, `double` shows both sides. */
  sheet(f, nu, nv, o = {}) {
    const S = SURF[o.m || 'wood'], L = this._look({ edge: 0, ...o }), fr = this.f, F = (u, v) => { const { m, t } = fr, p = f(u, v); return [m[0][0] * p[0] + m[1][0] * p[1] + m[2][0] * p[2] + t[0], m[0][1] * p[0] + m[1][1] * p[1] + m[2][1] * p[2] + t[1], m[0][2] * p[0] + m[1][2] * p[1] + m[2][2] * p[2] + t[2]]; } /* the frame of now: points are asked for again later */, e = 2e-3, mk = flip => {
      const T0 = (u, v) => add(F(Math.min(1, u + e), v), neg(F(Math.max(0, u - e), v))), T = (u, v) => { for (let k = 0; k < 6; k++) { const t = T0(u, v + (.5 - v) * k * .012); if (len(t) > 1e-6) return t; } return [1, 0, 0]; }, N = (u, v) => { let n = [0, 0, 0]; for (let k = 0; k < 6 && len(n) < .5; k++) { const d = k * .012, a = u + (.5 - u) * d, b = v + (.5 - v) * d; n = nrm(crs(T0(a, b), add(F(a, Math.min(1, b + e)), neg(F(a, Math.max(0, b - e)))))); } /* where a sheet closes to a point its direction is taken a little further in */ if (len(n) < .5) n = [0, 1, 0]; return flip ? neg(n) : n; }; let w = 0, h = 0; for (let k = 0; k < 8; k++) { w += len(add(F((k + 1) / 8, .5), neg(F(k / 8, .5)))); h += len(add(F(.5, (k + 1) / 8), neg(F(.5, k / 8)))); }
      this._chart({ sheet: { F, N, T, nu, nv, flip }, w, h, n: N(.5, .5), S, aa: false, ...L });
      if (o.solid) { const T = [], q = (i, j) => F(i / nu, j / nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = q(i, j), b = q(i + 1, j), c = q(i + 1, j + 1), d = q(i, j + 1); flip ? T.push([a, c, b], [a, d, c]) : T.push([a, b, c], [a, c, d]); } this._solid(T, KINDS.indexOf(S.kind)); } };
    mk(!!o.flip); if (o.double) mk(!o.flip);
  }

  // ---------------------------------------------------------------- output
  /** Drop faces buried inside other boxes, then pack every chart into one lightmap atlas. */
  finish(atlas = 1024) {
    const inside = p => { for (const s of this.solids) if (p[0] > s[0] && p[0] < s[3] && p[1] > s[1] && p[1] < s[4] && p[2] > s[2] && p[2] < s[5]) return true; return false; };
    const list = this.charts.filter(c => {
      if (!c.aa || c.group !== 'solid') return true;
      const N = 6; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const p = this.sample(c, 0.02 + 0.96 * i / N, 0.02 + 0.96 * j / N, 0.012); if (!inside(p.p)) return true; }
      return false;
    });
    // Texel counts are nudged down by a hair so every browser rounds them the same way.
    const cells = (l, d) => Math.max(2, Math.ceil(l * d - 0.02) + 1);
    for (const c of list) { c.pad = c.dens ? 1 : 0; c.nw = c.dens ? cells(c.w, c.dens) : 1; c.nh = c.dens ? cells(c.h, c.dens) : 1; }
    // skyline packing: keep the top outline of what is already placed and drop each chart into the lowest gap
    const order = list.slice().sort((a, b) => b.nh - a.nh || b.nw - a.nw); let sky = [{ x: 0, y: 0, w: atlas }], used = 0;
    for (const c of order) {
      const w = c.nw + 2 * c.pad, h = c.nh + 2 * c.pad; let best = -1, by = 1e9, bx = 0;
      for (let i = 0; i < sky.length; i++) {
        if (sky[i].x + w > atlas) break;
        let y = 0, left = w; for (let j = i; left > 0; j++) { y = Math.max(y, sky[j].y); left -= sky[j].w; if (y >= by) break; }
        if (y < by) { by = y; best = i; bx = sky[i].x; }
      }
      c.ax = bx + c.pad; c.ay = by + c.pad; used = Math.max(used, by + h);
      const next = []; for (const s of sky) { const e = s.x + s.w; if (e <= bx || s.x >= bx + w) { next.push(s); continue; } if (s.x < bx) next.push({ x: s.x, y: s.y, w: bx - s.x }); if (e > bx + w) next.push({ x: bx + w, y: s.y, w: e - bx - w }); }
      next.push({ x: bx, y: by + h, w }); next.sort((a, b) => a.x - b.x);
      sky = []; for (const s of next) { const l = sky[sky.length - 1]; if (l && l.y === s.y) l.w += s.w; else sky.push(s); }
    }
    this.atlas = atlas; this.atlasH = Math.ceil(used / 4) * 4;
    this.list = list; return list;
  }
  /** World position and normal at chart coordinates s,t (0..1). */
  sample(c, s, t, lift = 0) {
    if (c.cyl) { const i = s * c.seg, a = c.cyl(i, t); return { p: add(a.p, mul(a.n, lift)), n: a.n }; }
    if (c.grid) { const g = c.grid, u = Math.min(g.nx - 1e-4, s * g.nx), v = Math.min(g.nz - 1e-4, t * g.nz), i = u | 0, j = v | 0, a = u - i, b = v - j, y = a > b ? g.at(i, j) + (g.at(i + 1, j) - g.at(i, j)) * a + (g.at(i + 1, j + 1) - g.at(i + 1, j)) * b : g.at(i, j) + (g.at(i, j + 1) - g.at(i, j)) * b + (g.at(i + 1, j + 1) - g.at(i, j + 1)) * a, m = nrm(add(add(mul(g.N(i, j), (1 - a) * (1 - b)), mul(g.N(i + 1, j), a * (1 - b))), add(mul(g.N(i, j + 1), (1 - a) * b), mul(g.N(i + 1, j + 1), a * b)))); return { p: add([g.x0 + u * g.step, y, g.z0 + v * g.step], mul(m, lift * 3)), n: m }; }
    if (c.sheet) { const n = c.sheet.N(s, t); return { p: add(c.sheet.F(s, t), mul(n, lift)), n }; }
    if (c.poly.length === 3 || c.round) { // pull points outside the shape back onto it
      if (c.round) { const dx = s - 0.5, dy = t - 0.5, d = Math.hypot(dx, dy); if (d > 0.48) { s = 0.5 + dx / d * 0.48; t = 0.5 + dy / d * 0.48; } }
      else [s, t] = clampTri(s, t, c.poly);
    }
    return { p: add(add(add(c.org, mul(c.t, s * c.w)), mul(c.b, t * c.h)), mul(c.n, lift)), n: c.n };
  }
  /** Interleaved-ready arrays for one group ('solid', 'glass', 'decal', 'leaf'). */
  geometry(group, decalRect) {
    const pos = [], nor = [], tan = [], uv = [], lm = [], col = [], misc = [], edge = [], idx = [], A = this.atlas;
    const push = (p, n, t, u, v, s, tt, c) => {
      pos.push(...p); nor.push(...n); tan.push(...t); uv.push(u, v);
      lm.push((c.ax + 0.5 + s * (c.nw - 1)) / A, (c.ay + 0.5 + tt * (c.nh - 1)) / this.atlasH);
      const e = c.emi; col.push(...(e ? e : c.col)); misc.push(c.S.id, c.S.metal, e ? 1 : 0, c.sss || 0);
      if (c.edge) edge.push(s * c.w, tt * c.h, c.w, c.h); else edge.push(1e3, 1e3, 2e3, 2e3);
    };
    for (const c of this.list) {
      if (c.group !== group) continue;
      const base = pos.length / 3, sc = c.S.s;
      if (c.cyl) {
        for (let i = 0; i <= c.seg; i++) for (let j = 0; j < 2; j++) { const a = c.cyl(i, j), s = i / c.seg; push(a.p, a.n, nrm(crs(c.axis, a.n)), s * c.w / sc, j * c.h / sc, s, j, { ...c, edge: 0 }); }
        for (let i = 0; i < c.seg; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
        // make sure the side faces outwards
        const k = idx.length - c.seg * 6, P = i => pos.slice(idx[k + i] * 3, idx[k + i] * 3 + 3), fn = crs(add(P(1), neg(P(0))), add(P(2), neg(P(0)))), n0 = nor.slice(base * 3, base * 3 + 3);
        if (dot(fn, n0) < 0) for (let i = k; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
        continue;
      }
      if (c.grid) { const g = c.grid; for (let j = 0; j <= g.nz; j++) for (let i = 0; i <= g.nx; i++) { const n = g.N(i, j), x = g.x0 + i * g.step, z = g.z0 + j * g.step, t = nrm([n[1], -n[0], 0]); push([x, g.at(i, j), z], n, t, x / sc, z / sc, i / g.nx, j / g.nz, { ...c, col: c.colAt(i, j) }); } for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) { const a = base + j * (g.nx + 1) + i, b = a + g.nx + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); } continue; }
      if (c.sheet) { const { F, N, T, nu, nv, flip } = c.sheet; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; push(F(u, v), N(u, v), nrm(T(u, v)), u * c.w / sc, v * c.h / sc, u, v, { ...c, edge: 0 }); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; flip ? idx.push(a, b + 1, a + 1, a, b, b + 1) : idx.push(a, a + 1, b + 1, a, b + 1, b); } continue; }
      const r = c.decal && decalRect ? decalRect(c.decal) : null;
      const u0 = dot(c.org, c.t), v0 = dot(c.org, c.b);
      for (const [s, t] of c.poly) {
        const p = add(add(c.org, mul(c.t, s * c.w)), mul(c.b, t * c.h)); let u, v;
        if (r) { u = r[0] + (r[2] - r[0]) * s; v = r[1] + (r[3] - r[1]) * t; }
        else if (c.fit) { u = s * c.fit; v = t * c.fit; }
        else { u = (u0 + s * c.w) / sc; v = (v0 + t * c.h) / sc; }
        push(p, c.n, c.t, u, v, s, t, c);
      }
      const N = c.poly.length, P = i => pos.slice((base + i) * 3, (base + i) * 3 + 3), flip = dot(crs(add(P(1), neg(P(0))), add(P(2), neg(P(0)))), c.n) < 0;
      for (let i = 1; i < N - 1; i++) flip ? idx.push(base, base + i + 1, base + i) : idx.push(base, base + i, base + i + 1);
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), tan: new Float32Array(tan), uv: new Float32Array(uv), lm: new Float32Array(lm), col: new Float32Array(col), misc: new Float32Array(misc), edge: new Float32Array(edge), idx: new Uint32Array(idx) };
  }
}

function clampTri(s, t, P) {
  const inside = (a, b) => { let ok = true, sgn = 0; for (let i = 0; i < 3; i++) { const p = P[i], q = P[(i + 1) % 3], c = (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]); if (Math.abs(c) < 1e-9) continue; if (!sgn) sgn = Math.sign(c); else if (Math.sign(c) !== sgn) ok = false; } return ok; };
  if (inside(s, t)) return [s, t];
  let best = 1e9, r = [s, t];
  for (let i = 0; i < 3; i++) { const p = P[i], q = P[(i + 1) % 3], dx = q[0] - p[0], dy = q[1] - p[1], k = Math.max(0, Math.min(1, ((s - p[0]) * dx + (t - p[1]) * dy) / (dx * dx + dy * dy))), x = p[0] + dx * k, y = p[1] + dy * k, d = (x - s) ** 2 + (y - t) ** 2; if (d < best) { best = d; r = [x, y]; } }
  const cx = (P[0][0] + P[1][0] + P[2][0]) / 3, cy = (P[0][1] + P[1][1] + P[2][1]) / 3;
  return [r[0] + (cx - r[0]) * 0.04, r[1] + (cy - r[1]) * 0.04];
}
