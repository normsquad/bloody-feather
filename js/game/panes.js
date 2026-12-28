// Breakable windows. Glass stops neither bullets nor sight, so every browser can work out for itself which panes are gone.
export class Panes {
  constructor(list) { this.all = (list || []).map((p, i) => ({ ...p, i, up: !p.hard })); this.left = this.all.filter(p => p.up); }
  /** Break every pane crossed on the way from one point to another. `body` is the size of what flies there. */
  cross(x0, y0, z0, x1, y1, z1, body, ev, a) {
    for (let k = this.left.length - 1; k >= 0; k--) { const p = this.left[k], X = p.ax === 'x', c0 = X ? z0 : x0, c1 = X ? z1 : x1; if ((c0 < p.c) === (c1 < p.c) && Math.abs(c1 - p.c) > body) continue; const t = c1 === c0 ? 0 : Math.max(0, Math.min(1, (p.c - c0) / (c1 - c0))), u = X ? x0 + (x1 - x0) * t : z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t; if (u < p.a0 - body || u > p.a1 + body || y < p.y0 - body || y > p.y1 + body) continue; this._pop(k, X ? u : p.c, y, X ? p.c : u, x1 - x0, z1 - z0, ev, a); }
  }
  /** A bird running through: its whole height counts. */
  bump(a, dt, ev) { if (!this.left.length || Math.abs(a.vx) + Math.abs(a.vz) < 1.5) return; for (let k = this.left.length - 1; k >= 0; k--) { const p = this.left[k], X = p.ax === 'x', c = X ? a.z : a.x; if (Math.abs(c - p.c) > .5) continue; const u = X ? a.x : a.z, v = X ? a.vz : a.vx; if (u < p.a0 - .3 || u > p.a1 + .3 || a.y > p.y1 || a.y + a.h < p.y0 || (p.c - c) * v < -.2 * Math.abs(v) || Math.abs(v) < 1.2) continue; this._pop(k, X ? a.x : p.c, Math.min(p.y1, Math.max(p.y0, a.y + 1)), X ? p.c : a.z, a.vx, a.vz, ev, a); } }
  blast(x, y, z, r, ev, a) { for (let k = this.left.length - 1; k >= 0; k--) { const p = this.left[k], X = p.ax === 'x', u = Math.max(p.a0, Math.min(p.a1, X ? x : z)), v = Math.max(p.y0, Math.min(p.y1, y)), dx = (X ? u : p.c) - x, dz = (X ? p.c : u) - z; if (dx * dx + dz * dz + (v - y) ** 2 < r * r) this._pop(k, X ? u : p.c, v, X ? p.c : u, dx, dz, ev, a); } }
  _pop(k, x, y, z, dx, dz, ev, a) { const p = this.left[k], l = Math.hypot(dx, dz) || 1; this.left.splice(k, 1); p.up = false; ev.push({ t: 'glass', i: p.i, x, y, z, dx: dx / l, dz: dz / l, a, big: (p.a1 - p.a0) * (p.y1 - p.y0) }); }
}
