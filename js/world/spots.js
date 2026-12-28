// Places in an arena that change how you move or how well you can be seen: water you wade through and bushes you hide in.
/** The water at a point, if its surface is at or above y (within reach). */
export function poolAt(W, x, z, y = -1e9) { const P = W.pools; if (P) for (const p of P) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && y < p.y + .1 && y > p.y - 9) return p; return null; }
/** Where a line first dips under water, or null. */
export function dips(W, ax, ay, az, bx, by, bz) { const P = W.pools; if (!P || by >= ay) return null; for (const p of P) { if (ay <= p.y || by >= p.y) continue; const k = (ay - p.y) / (ay - by), x = ax + (bx - ax) * k, z = az + (bz - az) * k; if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return { x, y: p.y, z, k }; } return null; }
/** The bush this bird stands in, if any. */
export function bushOf(W, a) { const H = W.hide; if (H) for (const b of H) { const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz < b.r * b.r && a.y > b.y - .7 && a.y < b.y + b.h - .9) return b; } return null; }
/** Leaves between two points? A bush you are standing in yourself does not count: you can look out of it. */
export function veiled(W, ax, ay, az, bx, by, bz) {
  const H = W.hide; if (!H) return false; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6; for (const b of H) { const ex = b.x - ax, ez = b.z - az, r = b.r * .8; if (ex * ex + ez * ez < b.r * b.r) continue; const t = (ex * dx + ez * dz) / l2; if (t <= 0 || t >= 1) continue; const px = ax + dx * t - b.x, pz = az + dz * t - b.z; if (px * px + pz * pz > r * r) continue; const y = ay + (by - ay) * t; if (y > b.y - .3 && y < b.y + b.h * .9) return true; } return false;
}
