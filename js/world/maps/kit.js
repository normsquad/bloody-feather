// Building blocks shared by the arenas: walls with openings, rails, crates, containers, vehicles, plants, lamps.
import { U } from '../env.js';
import { PI } from '../../util.js';

/** Helpers bound to one map being built. C: its colours, out: the lists of spawns, lamps and so on. */
export function kit(M, rng, C, out) {
  const P = (x, y, z) => { const p = M.pt([x, y, z]); return { x: p[0], y: p[1], z: p[2] }; };
  // ------------------------------------------------------------------ helpers
  /** Wall running along x ('x') or z ('z') from a0 to a1, between c0 and c1, with rectangular openings [a, b, bottom, top]. */
  const wall = (ax, a0, a1, c0, c1, y0, y1, open, o) => {
    if (out.glazed && Math.abs(c1 - c0) < .7) for (const [a, b, l, h] of open) if (l - y0 > .55 && h < y1 - .02 && b - a < 5.2 && h - l < 2.6) { const n = Math.max(1, Math.round((b - a) / 2.3)), d = (b - a) / n; for (let i = 0; i < n; i++) glass(ax, (c0 + c1) / 2, a + d * i + (i ? .03 : .02), a + d * (i + 1) - .03, l, h); } // windows in the old maps
    const cuts = [a0, a1]; for (const w of open) cuts.push(w[0], w[1]);
    const s = [...new Set(cuts)].sort((a, b) => a - b).filter(v => v >= a0 && v <= a1);
    for (let i = 0; i < s.length - 1; i++) {
      const mid = (s[i] + s[i + 1]) / 2, hs = open.filter(w => w[0] < mid && w[1] > mid).sort((a, b) => a[2] - b[2]); let y = y0;
      const put = (b, t) => { if (t - b > 0.01) ax === 'x' ? M.box(s[i], b, c0, s[i + 1], t, c1, { edge: 0, ...o }) : M.box(c0, b, s[i], c1, t, s[i + 1], { edge: 0, ...o }); };
      for (const w of hs) { put(y, w[2]); y = Math.max(y, w[3]); } put(y, y1);
    }
  };
  /** Trim around a door or window in a wall. */
  const frame = (ax, a0, a1, c0, c1, y0, y1, c, o = {}) => {
    const t = o.t || 0.16, k = o.out || 0.07, f = { m: 'metal', c, solid: false, lm: 4 }, sill = o.sill !== false && y0 > 0.1;
    const b = (p0, q0, p1, q1) => ax === 'x' ? M.box(p0, q0, c0 - k, p1, q1, c1 + k, f) : M.box(c0 - k, q0, p0, c1 + k, q1, p1, f);
    b(a0 - t, y0 - (sill ? t : 0), a0, y1 + t); b(a1, y0 - (sill ? t : 0), a1 + t, y1 + t); b(a0, y1, a1, y1 + t); if (sill) b(a0, y0 - t, a1, y0);
  };
  const rail = (x0, z0, x1, z1, y, c = C.dark) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.5)), f = { m: 'metal', c, solid: false, lm: 0, edge: 0 }, along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; M.box(x - 0.035, y, z - 0.035, x + 0.035, y + 0.98, z + 0.035, f); }
    for (const [h, r] of [[0.98, 0.045], [0.66, 0.022], [0.34, 0.022]]) along ? M.box(x0, y + h - r, z0 - r, x1, y + h + r, z0 + r, f) : M.box(x0 - r, y + h - r, z0, x0 + r, y + h + r, z1, f);
    along ? M.box(x0, y, z0 - 0.04, x1, y + 1, z0 + 0.04, { clip: 1 }) : M.box(x0 - 0.04, y, z0, x0 + 0.04, y + 1, z1, { clip: 1 });
  };
  const crate = (x, y, z, s, ry = 0, c = C.plank) => {
    M.at(x, y, z, ry, () => {
      M.box(-s / 2, 0, -s / 2, s / 2, s, s / 2, { m: 'crate', c, fit: 1, lm: 5 });
      const e = s / 2, k = 0.035, f = { m: 'metal', c: C.dark, solid: false, lm: 0 };
      for (const [a, b] of [[-e, -e], [e, -e], [-e, e], [e, e]]) for (const h of [0, s - 0.16]) M.box(a - k, h + 0.01, b - k, a + k, h + 0.16 + k, b + k, f);
    });
  };
  const barrel = (x, y, z, c) => {
    M.cyl(x, y, z, 0.31, 0.94, { m: 'metal', c, seg: 14, lm: 5, edge: 0 });
    for (const h of [0.02, 0.3, 0.6, 0.88]) M.cyl(x, y + h, z, 0.33, 0.045, { m: 'metal', c, seg: 14, lm: 0, edge: 0, solid: false });
    M.cyl(x + 0.13, y + 0.94, z, 0.045, 0.02, { m: 'metal', c: C.steel, seg: 8, lm: 0, solid: false });
  };
  const pallet = (x, y, z, ry = 0) => M.at(x, y, z, ry, () => {
    const f = { m: 'wood', c: C.wood, solid: false, lm: 3 };
    for (let i = 0; i < 5; i++) M.box(-0.6 + i * 0.25, 0.11, -0.5, -0.4 + i * 0.25, 0.14, 0.5, f);
    for (const k of [-0.5, -0.06, 0.38]) M.box(-0.6, 0, k, 0.6, 0.11, k + 0.12, f);
    M.box(-0.6, 0, -0.5, 0.6, 0.14, 0.5, { clip: 1 });
  });
  /** Shipping container between two corners; doors: '+x' '-x' '+z' '-z'. */
  const container = (x0, z0, x1, z1, y, c, doors, tag) => {
    const h = U, k = 0.07, w = 0.15, f = { m: 'metal', c, solid: false, lm: 3 };
    M.box(x0, y, z0, x1, y + h, z1, { m: 'corr', c, edge: 0, lm: 5, faces: 'xXzZ', solid: false });
    M.box(x0 - k, y, z0 - k, x1 + k, y + h, z1 + k, { m: 'metal', c, faces: 'Yy', edge: 0, lm: 5, hollow: 1 });     // walkable lid + collision
    for (const x of [x0 - k, x1 + k - w]) for (const z of [z0 - k, z1 + k - w]) M.box(x, y, z, x + w, y + h, z + w, f);
    for (const yy of [y, y + h - w]) { M.box(x0, yy, z0 - k, x1, yy + w, z0, f); M.box(x0, yy, z1, x1, yy + w, z1 + k, f); M.box(x0 - k, yy, z0, x0, yy + w, z1, f); M.box(x1, yy, z0, x1 + k, yy + w, z1, f); }
    const long = x1 - x0 > z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (tag) { if (long) { M.decal(tag, [cx, y + h * 0.56, z1 + 0.03], [0, 0, 1], 3, 1.1); M.decal(tag, [cx, y + h * 0.56, z0 - 0.03], [0, 0, -1], 3, 1.1); } else { M.decal(tag, [x1 + 0.03, y + h * 0.56, cz], [1, 0, 0], 3, 1.1); M.decal(tag, [x0 - 0.03, y + h * 0.56, cz], [-1, 0, 0], 3, 1.1); } }
    if (doors) {
      const g = { m: 'metal', c: C.steel, solid: false, lm: 0, seg: 6 };
      for (const q of [-0.32, -0.12, 0.12, 0.32]) {
        if (doors[1] === 'x') { const x = doors[0] === '+' ? x1 + k : x0 - k; M.cyl(x, y + 0.15, cz + q * (z1 - z0), 0.028, h - 0.3, g); }
        else { const z = doors[0] === '+' ? z1 + k : z0 - k; M.cyl(cx + q * (x1 - x0), y + 0.15, z, 0.028, h - 0.3, g); }
      }
    }
  };
  const planter = (x0, z0, x1, z1, h, hedge, c = C.white) => {
    const t = 0.16, f = { m: 'plaster', c, lm: 5 };
    M.box(x0, 0, z0, x1, h, z0 + t, f); M.box(x0, 0, z1 - t, x1, h, z1, f); M.box(x0, 0, z0 + t, x0 + t, h, z1 - t, f); M.box(x1 - t, 0, z0 + t, x1, h, z1 - t, f);
    M.box(x0 + t, 0, z0 + t, x1 - t, h - 0.08, z1 - t, { m: 'asphalt', c: C.soil, faces: 'Y', edge: 0 });
    if (hedge) {
      const L = Math.max(x1 - x0, z1 - z0) - 2 * t, n = Math.max(1, Math.round(L / 0.95)), lx = x1 - x0 > z1 - z0;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, cx = lx ? x0 + t + L * u : (x0 + x1) / 2, cz = lx ? (z0 + z1) / 2 : z0 + t + L * u, w = (lx ? z1 - z0 : x1 - x0) / 2 - t * 0.9;
        const hx = lx ? L / n / 2 + 0.03 : w, hz = lx ? w : L / n / 2 + 0.03, hh = hedge / 2 * rng.range(0.92, 1.1);
        M.obox([cx, h - 0.1 + hh, cz], [hx * 0.98, hh, hz], { m: 'leaf', c: rng() < 0.5 ? '#4f6636' : '#43582f', ry: rng.range(-0.04, 0.04), lm: 4, sss: 1, group: 'solid' });
      }
    }
  };
  const tree = (x, y, z, h, s = 1) => {
    M.cyl(x, y, z, 0.17 * s, h, { m: 'bark', c: '#4d3d2e', seg: 7, r2: 0.12 * s, lm: 4, edge: 0 });
    const blob = (dx, dy, dz, r, c) => M.obox([x + dx, y + h + dy, z + dz], [r, r * 0.86, r], { m: 'leaf', c, ry: rng.range(0, 1.5), rx: rng.range(-0.12, 0.12), rz: rng.range(-0.12, 0.12), lm: 3, solid: false, sss: 1, edge: 0 });
    blob(0, 0.5 * s, 0, 1.05 * s, '#46592f'); blob(0.75 * s, 0.05, 0.35 * s, 0.66 * s, '#556838'); blob(-0.7 * s, 0.15, -0.3 * s, 0.7 * s, '#3c4d29'); blob(0.1, 1.35 * s, -0.1, 0.62 * s, '#5d6f3f'); blob(-0.2, 0.1, 0.8 * s, 0.55 * s, '#4d6034');
  };
  const awning = (x0, x1, y, z, d, n, c1, c2 = C.white) => { // hangs off a wall that faces +z
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w, b = a + w, c = i % 2 ? c2 : c1;
      M.poly([[a, y, z], [a, y - d * 0.42, z + d], [b, y - d * 0.42, z + d], [b, y, z]], { m: 'fabric', c, double: 1, sss: 0.7, lm: 4 });
      M.poly([[a, y - d * 0.42, z + d], [a, y - d * 0.42 - 0.28, z + d], [b, y - d * 0.42 - 0.28, z + d], [b, y - d * 0.42, z + d]], { m: 'fabric', c, double: 1, sss: 0.7, lm: 4 });
    }
    for (const x of [x0 + 0.05, x1 - 0.05]) M.cyl(x, y - d * 0.42, z + 0.02, 0.025, d, { axis: 'z', m: 'metal', c: C.dark, solid: false, lm: 0, seg: 6 });
  };
  const bunting = (a, b, sag, n) => {
    const cols = [C.yellow, C.red, C.blue, C.white, C.mint, C.orange], q = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) { const p = q(i / n), r = q((i + 1) / n), g = 0.16, m = [p[0] + (r[0] - p[0]) * g, p[1] + (r[1] - p[1]) * g, p[2] + (r[2] - p[2]) * g], k = [p[0] + (r[0] - p[0]) * (1 - g), p[1] + (r[1] - p[1]) * (1 - g), p[2] + (r[2] - p[2]) * (1 - g)];
      M.poly([m, [(m[0] + k[0]) / 2, Math.min(m[1], k[1]) - 0.42, (m[2] + k[2]) / 2], k], { m: 'fabric', c: cols[i % 6], double: 1, sss: 1, lm: 2 });
      M.poly([p, [p[0], p[1] - 0.025, p[2]], [r[0], r[1] - 0.025, r[2]], r], { m: 'fabric', c: '#222222', double: 1, lm: 0 }); }
  };
  const ac = (x, y, z, n) => { // wall unit facing n (0,±1 on z) or (±1,0 on x)
    M.at(x, y, z, Math.atan2(n[0], n[1]), () => { M.box(-0.5, 0, 0, 0.5, 0.72, 0.42, { m: 'metal', c: C.white, solid: false, lm: 4 }); M.cyl(0.12, 0.36, 0.42, 0.27, 0.03, { axis: 'z', m: 'plate', c: C.dark, solid: false, lm: 4, seg: 14, edge: 0 }); M.box(-0.42, 0.12, 0.42, -0.22, 0.6, 0.44, { m: 'plate', c: C.steel, solid: false, lm: 0 }); });
  };
  const lamp = (x, y, z, e = '#ffd9a0', ei = 7) => {
    M.cyl(x, y, z, 0.42, 0.24, { r2: 0.14, m: 'metal', c: C.charcoal, seg: 12, solid: false, lm: 4, edge: 0, bottom: 0 });
    M.cyl(x, y - 0.03, z, 0.3, 0.04, { m: 'metal', e, ei, seg: 12, solid: false, lm: 0, edge: 0, bottom: 1 }); M.cyl(x, y + 0.24, z, 0.018, (y > 4 ? 7 : 2.62) - y - 0.24, { m: 'metal', c: C.dark, seg: 5, solid: false, lm: 0, caps: false }); out.lamps.push({ ...P(x, y - 0.1, z), c: e });
  };
  const post = (x, z, h, c, w = 0.13) => M.box(x - w, 0, z - w, x + w, h, z + w, { m: 'metal', c, lm: 4 });
  const van = (x, z, ry, c) => M.at(x, 0, z, ry, () => {
    const b = { m: 'metal', c, solid: false, lm: 5 }, k = { m: 'metal', c: '#23252d', solid: false, lm: 4 }, gl = { m: 'window', c: '#2b3a4a', solid: false, lm: 3, fit: 1, edge: 0 };
    M.box(-2.35, 0.42, -0.95, 2.35, 1.25, 0.95, b);                                    // lower body
    M.box(-2.3, 1.25, -0.92, 0.95, 2.18, 0.92, b);                                     // cargo + roof
    M.ramp(0.95, 1.25, -0.9, 1.62, 2.16, 0.9, '-x', { ...gl, c: '#243444' });          // windscreen
    M.box(-2.36, 0.3, -0.97, 2.42, 0.5, 0.97, k);                                      // skirt
    M.box(2.35, 0.42, -0.9, 2.46, 0.72, 0.9, k); M.box(-2.46, 0.42, -0.9, -2.35, 0.7, 0.9, k);
    for (const s of [-1, 1]) {
      M.box(-0.05, 1.32, s * 0.925 - 0.01, 0.88, 1.98, s * 0.925 + 0.01, gl); M.box(-2.0, 1.32, s * 0.925 - 0.01, -0.3, 1.98, s * 0.925 + 0.01, gl);
      M.box(2.36, 0.82, s * 0.68 - 0.16, 2.4, 1.02, s * 0.68 + 0.16, { m: 'metal', e: '#fff2cf', ei: 1.6, solid: false, lm: 0 }); M.box(-2.4, 0.8, s * 0.78 - 0.1, -2.36, 1.1, s * 0.78 + 0.1, { m: 'metal', e: '#ff2a1c', ei: 1.4, solid: false, lm: 0 });
      M.box(-2.36, 1.02, s * 0.96 - 0.005, 2.36, 1.12, s * 0.96 + 0.005, { m: 'metal', c: C.white, solid: false, lm: 0, edge: 0 });
      for (const wx of [-1.5, 1.45]) {
        M.cyl(wx, 0.38, s > 0 ? 0.74 : -0.98, 0.38, 0.24, { axis: 'z', m: 'asphalt', c: '#1c1c20', seg: 18, solid: false, lm: 4, edge: 0 });
        M.cyl(wx, 0.38, s > 0 ? 0.975 : -0.995, 0.21, 0.02, { axis: 'z', m: 'metal', c: '#c8ccd4', seg: 12, solid: false, lm: 0, edge: 0 });
      }
    }
    M.box(-1.9, 2.18, -0.6, 0.4, 2.26, -0.5, k); M.box(-1.9, 2.18, 0.5, 0.4, 2.26, 0.6, k);
    M.box(-2.4, 0, -0.96, 2.42, 1.27, 0.96, { m: 'metal', faces: '', hollow: 1 }); M.box(-2.3, 1.27, -0.92, 1.2, 2.18, 0.92, { m: 'metal', faces: '', hollow: 1 });
  });
  const lowWall = (x0, z0, x1, z1, h, c, o = {}) => { M.box(x0, 0, z0, x1, h, z1, { m: 'panel', c, ...o }); M.box(x0 - 0.05, h, z0 - 0.05, x1 + 0.05, h + 0.09, z1 + 0.05, { m: 'plaster', c: C.white, lm: 4 }); };
  const windows = (ax, a, y, c, nrm, w = 1.7, h = 1.5) => { // recessed-looking window with a frame, on a perimeter wall
    const o = { m: 'window', c: '#6f93a8', solid: false, lm: 2, fit: 1, edge: 0 }, k = 0.05 * nrm, q = [c, c + k].sort((p, r) => p - r);
    ax === 'x' ? M.box(a - w / 2, y, q[0], a + w / 2, y + h, q[1], o) : M.box(q[0], y, a - w / 2, q[1], y + h, a + w / 2, o);
    frame(ax, a - w / 2, a + w / 2, q[0], q[1], y, y + h, C.white, { t: 0.11, out: 0.04 });
  };

  /** Slack power line between two points. */
  const cable = (a, b, sag, n = 10, c = '#17181b') => { const q = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < n; i++) { const p = q(i / n), r = q((i + 1) / n); M.poly([p, [p[0], p[1] - 0.035, p[2]], [r[0], r[1] - 0.035, r[2]], r], { m: 'fabric', c, double: 1, lm: 0 }); } };
  /** Wall of stacked sandbags from (x0,z0) to (x1,z1), h high. */
  const bags = (x0, z0, x1, z1, h, c = '#8a7a5c') => {
    const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), rows = Math.max(1, Math.round(h / 0.21)), n = Math.max(1, Math.round(L / 0.56));
    M.at((x0 + x1) / 2, 0, (z0 + z1) / 2, ry, () => { const y0 = kitY; M.box(-L / 2, y0, -0.24, L / 2, y0 + rows * 0.21 - 0.03, 0.24, { m: 'sandbag', faces: '', solid: true, hollow: 1 });
      for (let r = 0; r < rows; r++) { const o = r % 2 ? 0.28 : 0; for (let i = 0; i < n + (o ? -1 : 0); i++) M.obox([-L / 2 + (i + 0.5) * L / n + o, y0 + 0.105 + r * 0.21, rng.range(-0.02, 0.02)], [L / n / 2 - 0.004, 0.106, 0.27 - r * 0.014 + rng.range(-0.015, 0.015)], { m: 'sandbag', c: shadeC(c, rng.range(0.82, 1.12)), fit: 1, ry: rng.range(-0.05, 0.05), rz: rng.range(-0.035, 0.035), solid: false, lm: 4, edge: 2 }); } });
  };
  let kitY = 0; const atY = (y, fn) => { const k = kitY; kitY = y; fn(); kitY = k; };
  const shadeC = (h, k) => { const n = parseInt(h.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0'); return '#' + f(n >> 16 & 255) + f(n >> 8 & 255) + f(n & 255); };
  /** Rough boulder made of a few turned blocks. */
  const rock = (x, y, z, r, c = '#77736b') => { for (let i = 0; i < 3; i++) M.obox([x + rng.range(-.3, .3) * r, y + r * rng.range(.15, .45), z + rng.range(-.3, .3) * r], [r * rng.range(.55, .9), r * rng.range(.4, .7), r * rng.range(.55, .9)], { m: 'rock', c: shadeC(c, rng.range(.85, 1.1)), ry: rng.range(0, 3), rx: rng.range(-.35, .35), rz: rng.range(-.35, .35), lm: 4, edge: 0 }); };
  /** Concrete highway barrier along x or z. */
  const barrier = (x, z, ry = 0, c = '#8d8a84', L = 2.6) => M.at(x, 0, z, ry, () => { M.box(-L / 2, 0, -.34, L / 2, .24, .34, { m: 'concrete', c, lm: 4 }); M.ramp(-L / 2, .24, -.34, L / 2, .5, -.12, '+z', { m: 'concrete', c, lm: 4, solid: false }); M.ramp(-L / 2, .24, .12, L / 2, .5, .34, '-z', { m: 'concrete', c, lm: 4, solid: false }); M.box(-L / 2, .24, -.13, L / 2, 1.02, .13, { m: 'concrete', c, lm: 4 }); });
  /** Coil of razor wire (stops players, not bullets). */
  const wire = (x0, z0, x1, z1, y = 0, r = .42) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / .34), ry = Math.atan2(-(z1 - z0), x1 - x0); M.at((x0 + x1) / 2, y, (z0 + z1) / 2, ry, () => { const f = { m: 'metal', c: '#5e5a55', solid: false, lm: 0, edge: 0 }; for (let i = 0; i <= n; i++) { const x = -L / 2 + i * L / n; for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + i, b = (k + 1) / 6 * PI * 2 + i, e = L / n / 6; M.poly([[x + k * e, r + Math.sin(a) * r, Math.cos(a) * r], [x + k * e, r + Math.sin(a) * r + .022, Math.cos(a) * r], [x + (k + 1) * e, r + Math.sin(b) * r + .022, Math.cos(b) * r], [x + (k + 1) * e, r + Math.sin(b) * r, Math.cos(b) * r]], { ...f, double: 1 }); } } for (const x of [-L / 2, 0, L / 2]) M.box(x - .04, 0, -.04, x + .04, r * 2 + .3, .04, { m: 'wood', c: '#4a3a29', solid: false, lm: 3 }); M.box(-L / 2, 0, -.2, L / 2, r * 2, .2, { clip: 1 }); }); };
  /** Straight stairs with real steps drawn over a smooth ramp, so nobody trips. dir is the way up. */
  const stairs = (x0, y0, z0, x1, y1, z1, dir, o = {}) => { const n = Math.round((y1 - y0) / .2), X = dir[1] === 'x', up = dir[0] === '+'; M.ramp(x0, y0, z0, x1, y1, z1, dir, { ...o, solid: true, m: o.m || 'concrete' }); void n; void X; void up; for (let i = 0; i < n; i++) { const a = (i + .15) / n, b = (i + 1) / n, h = y0 + (y1 - y0) * (i + 1) / n - .012, q = u => X ? x0 + (x1 - x0) * (up ? u : 1 - u) : z0 + (z1 - z0) * (up ? u : 1 - u), s = [q(a), q(b)].sort((p, r) => p - r); const g = { ...o, solid: false, lm: 4, edge: 1 }; X ? M.box(s[0], h - .10, z0 + .01, s[1], h, z1 - .01, g) : M.box(x0 + .01, h - .10, s[0], x1 - .01, h, s[1], g); } };
  /** Box room seen as walls with openings: open = { n, s, w, e: [[from, to, bottom, top], ...] }. */
  const room = (x0, z0, x1, z1, y0, y1, t, open, o) => { wall('x', x0, x1, z0, z0 + t, y0, y1, open.n || [], o); wall('x', x0, x1, z1 - t, z1, y0, y1, open.s || [], o); wall('z', z0 + t, z1 - t, x0, x0 + t, y0, y1, open.w || [], o); wall('z', z0 + t, z1 - t, x1 - t, x1, y0, y1, open.e || [], o); };
  /** Steel barrel on its side, tyres, and other yard junk. */
  const tyre = (x, y, z, ry = 0, lie = true) => M.at(x, y, z, ry, () => { lie ? M.cyl(0, 0, 0, .42, .24, { m: 'asphalt', c: '#26262a', seg: 14, lm: 3, edge: 0 }) : M.cyl(0, .42, -.12, .42, .24, { axis: 'z', m: 'asphalt', c: '#26262a', seg: 14, lm: 3, edge: 0 }); });
  /** Burnt-out car body. */
  const wreck = (x, z, ry, c = '#5b3b2c') => M.at(x, 0, z, ry, () => { const b = { m: 'metal', c, lm: 4, rough: 1.4 }; M.box(-2.1, .32, -.86, 2.1, .88, .86, b); M.box(-1.0, .88, -.74, .95, 1.40, .74, { ...b, c: shadeC(c, .7) }); for (const s of [-1, 1]) { M.box(-.92, .94, s * .745 - .01, .86, 1.32, s * .745 + .01, { m: 'metal', c: '#101113', solid: false, lm: 2 }); for (const q of [-1.35, 1.35]) M.cyl(q, .33, s > 0 ? .66 : -.88, .33, .22, { axis: 'z', m: 'asphalt', c: '#1a1a1c', seg: 14, solid: false, lm: 3, edge: 0 }); } M.box(-1.02, .95, -.62, -.99, 1.34, .62, { m: 'metal', c: '#101113', solid: false, lm: 2 }); M.box(.94, .95, -.62, .97, 1.34, .62, { m: 'metal', c: '#101113', solid: false, lm: 2 }); });
  /** Bare or snowy tree. */
  const deadTree = (x, y, z, h, c = '#3a322a') => { M.cyl(x, y, z, .17, h * .62, { r2: .11, m: 'bark', c, seg: 7, lm: 3, edge: 0 }); for (let i = 0; i < 6; i++) { const a = rng.range(0, 6.28), k = rng.range(.35, .95) * h * .62, L = rng.range(.6, 1.3), up = rng.range(.4, 1.1); M.at(x, y + k, z, a, () => M.obox([L / 2, up / 2, 0], [Math.hypot(L, up) / 2, .035, .035], { m: 'bark', c, rz: Math.atan2(up, L), solid: false, lm: 2, edge: 0 })); } };
  const pine = (x, y, z, h, snow = 0) => { M.cyl(x, y, z, .16, h * .3, { m: 'bark', c: '#3d3227', seg: 6, lm: 3, edge: 0 }); for (let i = 0; i < 5; i++) { const t = i / 5; M.cyl(x, y + h * (.18 + t * .72), z, (1 - t) * h * .24 + .15, h * .26, { r2: .02, m: 'leaf', c: snow ? ['#98a5a3', '#b9c4c6', '#c9d3d6'][i % 3] : shadeC('#33452c', .85 + t * .3), seg: 9, solid: false, lm: 3, edge: 0, sss: .4, bottom: 1 }); } };
  /** Bare lamp: shade, glowing disc and a light for the baker. k is its power. */
  const light = (x, y, z, e = '#ffd9a0', k = 9, cord = 0, r = .24) => { M.cyl(x, y, z, r * 1.35, .16, { r2: r * .5, m: 'metal', c: '#22252a', seg: 12, solid: false, lm: 3, edge: 0 }); M.cyl(x, y - .03, z, r, .035, { m: 'metal', e, ei: 7, seg: 12, solid: false, lm: 0, edge: 0, bottom: 1 }); if (cord) M.cyl(x, y + .16, z, .014, cord, { m: 'metal', c: '#15161a', seg: 5, solid: false, lm: 0, caps: false }); out.lamps.push({ ...P(x, y - .1, z), c: e, k }); };
  /** Fluorescent tube under a ceiling, along x or z. */
  const tube = (x, y, z, L = 1.4, ax = 'x', e = '#dfeaff', k = 7) => { const a = ax === 'x' ? [L / 2, .09] : [.09, L / 2]; M.box(x - a[0], y - .06, z - a[1], x + a[0], y, z + a[1], { m: 'metal', c: '#3a3e45', solid: false, lm: 2, edge: 0 }); M.box(x - a[0] * .96, y - .10, z - a[1] * .7, x + a[0] * .96, y - .055, z + a[1] * .7, { m: 'metal', e, ei: 6, solid: false, lm: 0, edge: 0 }); out.lamps.push({ ...P(x, y - .14, z), c: e, k }); };
  /** Fill the corners of a rectangular opening so its top becomes a round arch. */
  const arch = (ax, a0, a1, c0, c1, y0, y1, o) => { const m = (a0 + a1) / 2, w = (a1 - a0) / 2, h = y1 - y0, n = 6, q = (a, y, c) => ax === 'x' ? [a, y, c] : [c, y, a], g = { edge: 0, lm: 3, ...o }; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const p = t => { const u = t / n * PI / 2; return [m + s * w * Math.cos(u), y0 + h * Math.sin(u)]; }, a = p(i), b = p(i + 1), k = [m + s * w, y1]; for (const c of [c0, c1]) { const T = [q(...k, c), q(...a, c), q(...b, c)]; M.poly((c === c1) === (s > 0) === (ax === 'x') ? T.reverse() : T, g); } const U1 = [q(...a, c0), q(...a, c1), q(...b, c1), q(...b, c0)]; M.poly((s > 0) === (ax === 'x') ? U1.reverse() : U1, g); } };
  const palm = (x, z, h, y = 0) => { let px = x, pz = z; const lx = rng.range(-.1, .1), lz = rng.range(-.1, .1), n = 6; for (let i = 0; i < n; i++) { M.cyl(px, y + i * h / n, pz, .17 - i * .012, h / n + .03, { r2: .14 - i * .012, m: 'bark', c: '#6d5a42', seg: 8, lm: 3, edge: 0, solid: i < 2 }); px += lx * h / n; pz += lz * h / n; } const top = y + h; for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + rng.range(-.2, .2), L = rng.range(1.7, 2.4), dr = rng.range(.4, 1.3), c = shadeC('#5f6b36', rng.range(.75, 1.15)); let p0 = [px, top, pz], w0 = .06; for (let k = 1; k <= 4; k++) { const t = k / 4, r = L * t, yy = top + .55 * Math.sin(t * 2.2) - dr * t * t * 1.3, p1 = [px + Math.cos(a) * r, yy, pz + Math.sin(a) * r], w1 = [.24, .30, .22, .02][k - 1], sx = -Math.sin(a), sz = Math.cos(a); for (const s of [-1, 1]) M.poly([[p0[0], p0[1], p0[2]], [p0[0] + sx * w0 * s, p0[1] - w0 * .5, p0[2] + sz * w0 * s], [p1[0] + sx * w1 * s, p1[1] - w1 * .5, p1[2] + sz * w1 * s], [p1[0], p1[1], p1[2]]], { m: 'leaf', c, double: 1, lm: 1, sss: .8, edge: 0 }); p0 = p1; w0 = w1; } } };
  const rubble = (x, y, z, r, n, c = '#8b8478', m = 'concrete') => { for (let i = 0; i < n; i++) { const a = rng.range(0, 6.28), d = r * Math.sqrt(rng()), s = rng.range(.08, .30) * (1.25 - d / r * .5); M.obox([x + Math.cos(a) * d, y + s * .4, z + Math.sin(a) * d], [s, s * rng.range(.4, .8), s * rng.range(.6, 1)], { m, c: shadeC(c, rng.range(.75, 1.1)), ry: rng.range(0, 3), rx: rng.range(-.4, .4), rz: rng.range(-.4, .4), solid: false, lm: 2, edge: 0 }); } };
  /** Furniture. */
  const table = (x, y, z, w, d, h = .74, c = '#5d4630') => { M.box(x - w / 2, y + h - .05, z - d / 2, x + w / 2, y + h, z + d / 2, { m: 'wood', c, lm: 5, solid: false }); for (const a of [-1, 1]) for (const b of [-1, 1]) M.box(x + a * (w / 2 - .06) - .035, y, z + b * (d / 2 - .06) - .035, x + a * (w / 2 - .06) + .035, y + h - .05, z + b * (d / 2 - .06) + .035, { m: 'wood', c, lm: 2, solid: false, edge: 0 }); M.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, { m: 'wood', faces: '', hollow: 1 }); };
  const chair = (x, y, z, ry, c = '#4a3826') => M.at(x, y, z, ry, () => { const f = { m: 'wood', c, lm: 2, solid: false, edge: 0 }; M.box(-.22, .42, -.22, .22, .47, .22, f); for (const a of [-.2, .2]) for (const b of [-.2, .2]) M.box(a - .02, 0, b - .02, a + .02, b < 0 ? .95 : .42, b + .02, f); M.box(-.22, .62, -.225, .22, .93, -.19, f); });
  const sofa = (x, y, z, ry, w = 2, c = '#4a4f4a') => M.at(x, y, z, ry, () => { const f = { m: 'fabric', c, lm: 4 }; M.box(-w / 2, .06, -.42, w / 2, .44, .42, f); M.box(-w / 2, .44, -.42, w / 2, .86, -.18, f); for (const s of [-1, 1]) M.box(s > 0 ? w / 2 - .18 : -w / 2, .44, -.18, s > 0 ? w / 2 : -w / 2 + .18, .62, .42, f); });
  const bed = (x, y, z, ry, c = '#6a6f78', w = 1.5) => M.at(x, y, z, ry, () => { M.box(-w / 2, 0, -1, w / 2, .3, 1, { m: 'wood', c: '#4b3827', lm: 4 }); M.box(-w / 2 + .03, .3, -.97, w / 2 - .03, .52, .97, { m: 'fabric', c: '#b5b0a4', lm: 4 }); M.box(-w / 2 + .01, .5, -.4, w / 2 - .01, .56, .99, { m: 'fabric', c, lm: 4, solid: false }); M.box(-w / 2, 0, -1.08, w / 2, 1.0, -1, { m: 'wood', c: '#4b3827', lm: 4 }); for (const s of [-1, 1]) M.obox([s * w * .24, .58, -.72], [w * .2, .07, .2], { m: 'fabric', c: '#c8c4b8', solid: false, lm: 3 }); });
  /** Shelf or cupboard full of odds and ends, open towards +z. */
  const shelf = (x, y, z, ry, w = 1.6, h = 2, c = '#54412e', n = 4) => M.at(x, y, z, ry, () => { const f = { m: 'wood', c, lm: 3, solid: false }; M.box(-w / 2, 0, -.2, w / 2, h, -.16, f); for (const s of [-1, 1]) M.box(s > 0 ? w / 2 - .04 : -w / 2, 0, -.2, s > 0 ? w / 2 : -w / 2 + .04, h, .2, f); for (let i = 0; i <= n; i++) { const yy = i * (h - .04) / n; M.box(-w / 2, yy, -.2, w / 2, yy + .04, .2, f); if (i < n) for (let k = -w / 2 + .14; k < w / 2 - .14; k += rng.range(.13, .3)) if (rng() < .75) { const q = rng.range(.04, .09), t = rng.range(.12, .34); M.box(k - q, yy + .04, -.1, k + q, yy + .04 + Math.min(t, h / n - .08), .1, { m: 'panel', c: rng.pick(['#6d3b30', '#39474f', '#7b7058', '#4a4f3c', '#8a8578', '#2f3238']), solid: false, lm: 1, edge: 0 }); } } M.box(-w / 2, 0, -.2, w / 2, h, .2, { m: 'wood', faces: '', hollow: 1 }); });
  /** Straight pipe with flanges, along 'x', 'y' or 'z'. */
  const pipe = (x, y, z, L, r, ax, c = '#6a6d70', solid = false) => { M.cyl(x, y, z, r, L, { axis: ax, m: 'metal', c, seg: 12, lm: 3, edge: 0, solid }); const n = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= n; i++) { const t = i * (L - .08) / n, q = [x + (ax === 'x' ? t : 0), y + (ax === 'y' ? t : 0), z + (ax === 'z' ? t : 0)]; M.cyl(...q, r * 1.28, .08, { axis: ax, m: 'metal', c: shadeC(c, .75), seg: 12, lm: 0, edge: 0, solid: false }); } };
  /** Steel roof truss from x0 to x1 at height y. */
  const truss = (x0, x1, z, y, h = .9, c = '#3b3f45') => { const f = { m: 'metal', c, solid: false, lm: 1, edge: 0 }, n = Math.round((x1 - x0) / 1.6), d = (x1 - x0) / n; for (const yy of [y, y + h]) M.box(x0, yy - .06, z - .06, x1, yy + .06, z + .06, f); for (let i = 0; i < n; i++) M.obox([x0 + (i + .5) * d, y + h / 2, z], [Math.hypot(d, h) / 2, .035, .035], { ...f, rz: Math.atan2(h, d) * (i % 2 ? -1 : 1) }); };
  /** Wound steel coil lying on its side. */
  const coil = (x, z, r = .75, w = 1.1, ry = 0, c = '#6f747b') => M.at(x, 0, z, ry, () => { M.cyl(0, r, -w / 2, r, w, { axis: 'z', m: 'metal', c, seg: 22, lm: 4, edge: 0 }); for (const s of [-1, 1]) { M.cyl(0, r, s > 0 ? w / 2 : -w / 2 - .012, r * .36, .012, { axis: 'z', m: 'metal', c: '#111214', seg: 16, solid: false, lm: 0, edge: 0 }); M.cyl(0, r, s > 0 ? w / 2 : -w / 2 - .006, r * .78, .006, { axis: 'z', m: 'metal', c: shadeC(c, .78), seg: 22, solid: false, lm: 1, edge: 0 }); } M.box(-r * .8, 0, -w * .4, r * .8, .14, w * .4, { m: 'wood', c: '#4b3a28', lm: 2, solid: false }); });
  /** Knocked-out battle tank. */
  const armour = (x, z, ry, y = 0, c = '#4a4c3c') => M.at(x, y, z, ry, () => { const b = { m: 'metal', c, lm: 4, rough: 1.3 }, d = { m: 'metal', c: '#25261f', lm: 3, solid: false }; M.box(-3.1, .62, -1.05, 2.9, 1.30, 1.05, b); M.ramp(2.4, .62, -1.05, 3.5, 1.30, 1.05, '-x', b); for (const s of [-1, 1]) { const z0 = s > 0 ? 1.05 : -1.75, z1 = z0 + .7; M.box(-3.2, .28, z0, 3.1, 1.12, z1, { ...b, c: '#33342b' }); M.box(-3.3, 1.12, z0 - .02, 3.2, 1.2, z1 + .02, b); for (let i = 0; i < 7; i++) M.cyl(-2.7 + i * .9, .40, s > 0 ? z1 - .02 : z0 - .10, .38, .12, { axis: 'z', m: 'metal', c: '#2c2d25', seg: 14, lm: 2, solid: false, edge: 0 }); for (let i = 0; i < 22; i++) M.box(-3.2 + i * .29, .0, z0, -3.0 + i * .29, .07, z1, d); M.box(-3.2, 0, z0, 3.1, .3, z1, { ...b, c: '#26271f', faces: 'xX' }); } M.at(-.3, 1.30, 0, .35, () => { M.box(-1.3, 0, -.95, 1.0, .62, .95, b); M.ramp(1.0, 0, -.8, 1.55, .62, .8, '-x', b); M.cyl(1.4, .34, 0, .10, 3.4, { axis: 'x', m: 'metal', c, seg: 12, lm: 2, edge: 0 }); M.cyl(4.6, .34, 0, .15, .35, { axis: 'x', m: 'metal', c: '#2c2d25', seg: 12, lm: 1, solid: false, edge: 0 }); M.cyl(-.5, .62, .35, .34, .12, { m: 'metal', c: '#1c1d17', seg: 14, lm: 2, edge: 0 }); }); });
  /** Tail and wing of a crashed jet stuck in the ground. */
  const jetWreck = (x, y, z, ry, c = '#5d6266') => M.at(x, y, z, ry, () => { const b = { m: 'metal', c, lm: 3, edge: 0, rough: 1.3 }; for (let i = 0; i < 5; i++) M.obox([-2.6 + i * 1.3, .55 + i * .16, 0], [.72, .62 - i * .05, .74 - i * .07], { ...b, rz: .12, c: shadeC(c, 1 - (i % 2) * .12) }); M.obox([2.7, 1.9, 0], [.85, .95, .07], { ...b, rz: -.3 }); M.obox([2.6, 1.15, 1.2], [.65, .06, 1.0], { ...b, rz: .12, ry: -.35 }); M.obox([2.6, 1.15, -1.2], [.65, .06, 1.0], { ...b, rz: .12, ry: .35 }); M.obox([-1.2, .35, 2.3], [1.0, .07, 1.8], { ...b, ry: -.4, rx: .22 }); M.obox([-3.6, .3, -1.6], [.9, .06, 1.5], { ...b, ry: .9, rx: -.12 }); M.cyl(3.3, 1.0, 0, .42, .5, { axis: 'x', m: 'metal', c: '#17181a', seg: 14, solid: false, lm: 1, edge: 0 }); });

  /** Saloon car, nose towards +x. o: lights on, sign ('taxi'), band (second colour on the doors). */
  const car = (x, z, ry, c, o = {}) => M.at(x, o.y || 0, z, ry, () => { const b = { m: 'metal', c, solid: false, lm: 5 }, k = { m: 'metal', c: '#1b1c20', solid: false, lm: 3 }, gl = { m: 'window', c: '#1c2733', solid: false, lm: 3, fit: 1, edge: 0 }, on = o.lights;
    M.box(-2.18, .34, -.86, 2.18, .84, .86, b); M.box(-2.12, .84, -.82, -1.42, .93, .82, b); M.ramp(.98, .84, -.82, 2.12, .97, .82, '-x', b); M.box(-1.05, 1.36, -.66, .42, 1.42, .66, b);
    M.ramp(-1.62, .86, -.72, -1.05, 1.38, .72, '+x', gl); M.ramp(.42, .86, -.72, 1.14, 1.38, .72, '-x', gl); M.box(-1.05, .84, -.72, .42, 1.37, .72, gl); for (const s of [-1, 1]) for (const q of [-1.05, -.34, .40]) M.box(q - .035, .84, s * .725 - .012, q + .035, 1.38, s * .725 + .012, b);
    M.box(-2.24, .28, -.88, 2.24, .42, .88, k); for (const s of [-1, 1]) { M.box(2.17, .60, s * .62 - .17, 2.20, .74, s * .62 + .17, { m: 'metal', ...(on ? { e: '#fff0cc', ei: 5 } : { c: '#c9ccd0' }), solid: false, lm: 0, edge: 0 }); M.box(-2.21, .62, s * .64 - .17, -2.17, .76, s * .64 + .17, { m: 'metal', ...(on ? { e: '#ff1c12', ei: 2.6 } : { c: '#5c1410' }), solid: false, lm: 0, edge: 0 }); if (o.band) M.box(-1.4, .46, s * .865 - .006, 1.2, .70, s * .865 + .006, { m: 'metal', c: o.band, solid: false, lm: 3, edge: 0 }); for (const q of [-1.34, 1.36]) { M.cyl(q, .33, s > 0 ? .68 : -.90, .33, .22, { axis: 'z', m: 'asphalt', c: '#17171a', seg: 18, solid: false, lm: 3, edge: 0 }); M.cyl(q, .33, s > 0 ? .895 : -.915, .19, .02, { axis: 'z', m: 'metal', c: '#a9adb4', seg: 10, solid: false, lm: 0, edge: 0 }); } }
    if (o.sign) { M.box(-.52, 1.42, -.22, -.14, 1.60, .22, { m: 'metal', c: '#1b1c20', solid: false, lm: 1, edge: 0 }); for (const s of [-1, 1]) M.decal(o.sign, [-.33 + s * .195, 1.51, 0], [s, 0, 0], .42, .16, { emi: 2.6 }); } if (o.bar) { M.box(-.40, 1.42, -.60, -.24, 1.53, -.02, { m: 'metal', e: '#2a5cff', ei: 7, solid: false, lm: 0, edge: 0 }); M.box(-.40, 1.42, .02, -.24, 1.53, .60, { m: 'metal', e: '#ff2418', ei: 7, solid: false, lm: 0, edge: 0 }); }
    M.box(-2.24, 0, -.88, 2.24, .92, .88, { m: 'metal', faces: '', hollow: 1 }); M.box(-1.5, .92, -.72, 1.0, 1.42, .72, { m: 'metal', faces: '', hollow: 1 }); });
  /** Wheeled bin the size of a car boot. */
  const dumpster = (x, z, ry, c = '#2f4a3c', y = 0) => M.at(x, y, z, ry, () => { const b = { m: 'corr', c, lm: 4 }; M.box(-.95, .16, -.58, .95, 1.18, .58, b); M.ramp(-.98, 1.18, -.60, .98, 1.40, .60, '-z', { m: 'metal', c: shadeC(c, .7), lm: 3 }); for (const a of [-.8, .8]) for (const q of [-.45, .45]) M.cyl(a, .08, q, .08, .06, { axis: 'z', m: 'metal', c: '#17181a', seg: 8, solid: false, lm: 0, edge: 0 }); for (const s of [-1, 1]) M.box(s * .98 - .04, .7, -.4, s * .98 + .04, .8, .4, { m: 'metal', c: '#23252a', solid: false, lm: 1, edge: 0 }); });
  /** Street lamp with an arm reaching dx to the side. */
  const streetlight = (x, z, dx = 1.6, dz = 0, h = 5.6, e = '#ffc98c', k = 26, y = 0) => { M.cyl(x, y, z, .09, h, { r2: .06, m: 'metal', c: '#2a2d32', seg: 8, lm: 2, edge: 0 }); M.cyl(x, y, z, .16, .5, { m: 'metal', c: '#24262b', seg: 8, lm: 2, edge: 0, solid: false }); const L = Math.hypot(dx, dz); M.at(x, y + h, z, Math.atan2(-dz, dx), () => { M.box(0, -.06, -.04, L, .02, .04, { m: 'metal', c: '#2a2d32', solid: false, lm: 1, edge: 0 }); M.box(L - .5, -.12, -.14, L + .12, -.02, .14, { m: 'metal', c: '#24262b', solid: false, lm: 1, edge: 0 }); M.box(L - .42, -.15, -.10, L + .06, -.115, .10, { m: 'metal', e, ei: 9, solid: false, lm: 0, edge: 0 }); }); out.lamps.push({ ...P(x + dx, y + h - .24, z + dz), c: e, k }); };
  /** Tall building nobody can enter: a mass with lit and dark windows on the chosen sides ('n' -z, 's' +z, 'w' -x, 'e' +x). */
  const tower = (x0, z0, x1, z1, y0, y1, sides, o = {}) => { const m = o.m || 'concrete', c = o.c || '#5b5a60', lit = o.lit ?? .3, fh = o.fh || 3.1, gap = o.gap || 2.3, w = o.w || 1.3, wh = o.wh || 1.6, tones = o.tones || ['#ffd796', '#ffe3b8', '#cfe0ff', '#ffc27a']; M.box(x0, y0, z0, x1, y1, z1, { m, c, edge: 0, lm: o.lm ?? 1, solid: o.solid !== false });
    if (o.band) for (let y = y0 + fh; y < y1 - .5; y += fh) M.box(x0 - .08, y - .16, z0 - .08, x1 + .08, y + .02, z1 + .08, { m: 'concrete', c: shadeC(c, .75), solid: false, lm: 1, edge: 0, faces: 'xXzZyY' });
    for (const s of sides) { const X = s === 'n' || s === 's', a0 = X ? x0 : z0, a1 = X ? x1 : z1, n = Math.max(1, Math.floor((a1 - a0 - .6) / gap)), d = (a1 - a0) / n; for (let y = y0 + (o.first ?? .9); y + wh < y1 - .3; y += fh) for (let i = 0; i < n; i++) { const a = a0 + (i + .5) * d, on = rng() < lit, k = .04, g = on ? { m: 'metal', e: rng.pick(tones), ei: rng.range(.5, 1.7), lm: 0 } : { m: 'window', c: rng.pick(['#1d2632', '#141b25', '#263140']), fit: 1, lm: 1 }, q = { solid: false, edge: 0, ...g }; if (s === 'n') M.box(a - w / 2, y, z0 - k, a + w / 2, y + wh, z0, { ...q, faces: 'z' }); else if (s === 's') M.box(a - w / 2, y, z1, a + w / 2, y + wh, z1 + k, { ...q, faces: 'Z' }); else if (s === 'w') M.box(x0 - k, y, a - w / 2, x0, y + wh, a + w / 2, { ...q, faces: 'x' }); else M.box(x1, y, a - w / 2, x1 + k, y + wh, a + w / 2, { ...q, faces: 'X' }); } } };
  /** Glowing sign on a dark backing, with a lamp in front of it. n: the way it faces. */
  const neon = (name, x, y, z, n, w, h, col, k = 5, emi = 3.2, back = '#121216') => { M.at(x, y, z, Math.atan2(n[0], n[2]), () => { if (back) M.box(-w / 2 - .06, -h / 2 - .05, -.10, w / 2 + .06, h / 2 + .05, -.02, { m: 'metal', c: back, solid: false, lm: 2, edge: 0 }); M.decal(name, [0, 0, -.01], [0, 0, 1], w, h, { emi, lift: .004 }); }); if (k) out.lamps.push({ ...P(x + n[0] * .8, y, z + n[2] * .8), c: col, k }); };

  /** Pane of glass in a wall along ax at c. It shatters unless hard; hard panes also stop birds. */
  const glass = (ax, c, a0, a1, y0, y1, o = {}) => { const p = ax === 'x' ? [P(a0, 0, c), P(a1, 0, c)] : [P(c, 0, a0), P(c, 0, a1)], X = Math.abs(p[0].x - p[1].x) > Math.abs(p[0].z - p[1].z), u = X ? [p[0].x, p[1].x] : [p[0].z, p[1].z], h = P(0, y0, 0).y - y0; (out.panes = out.panes || []).push({ ax: X ? 'x' : 'z', c: X ? p[0].z : p[0].x, a0: Math.min(...u), a1: Math.max(...u), y0: y0 + h, y1: y1 + h, ...o }); if (o.hard) ax === 'x' ? M.box(a0, y0, c - .05, a1, y1, c + .05, { m: 'metal', faces: '', hollow: 1 }) : M.box(c - .05, y0, a0, c + .05, y1, a1, { m: 'metal', faces: '', hollow: 1 }); };
  return { glass, car, dumpster, streetlight, tower, neon, P, wall, frame, rail, crate, barrel, pallet, container, planter, tree, awning, bunting, ac, lamp, post, van, lowWall, windows, cable, bags, atY, shadeC, rock, barrier, wire, stairs, room, tyre, wreck, deadTree, pine, light, tube, arch, palm, rubble, table, chair, sofa, bed, shelf, pipe, truss, coil, armour, jetWreck };
}
