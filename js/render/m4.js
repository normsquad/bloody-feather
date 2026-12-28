// Tiny column-major 4x4 helpers that work inside one big Float32Array, so posing a character makes no garbage.
/** Position plus rotation in Y-X-Z order (yaw, then pitch, then roll), optional scale. */
export function trs(o, i, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  o[i] = (c * e + d * b * f) * sx; o[i + 1] = a * f * sx; o[i + 2] = (c * b * f - d * e) * sx; o[i + 3] = 0;
  o[i + 4] = (d * b * e - c * f) * sy; o[i + 5] = a * e * sy; o[i + 6] = (d * f + c * b * e) * sy; o[i + 7] = 0;
  o[i + 8] = d * a * sz; o[i + 9] = -b * sz; o[i + 10] = c * a * sz; o[i + 11] = 0; o[i + 12] = px; o[i + 13] = py; o[i + 14] = pz; o[i + 15] = 1; return o;
}
const T = new Float32Array(16);
/** o = a * b. Safe when o overlaps a or b. */
export function mul(o, i, a, j, b, k) {
  for (let c = 0; c < 4; c++) { const x = b[k + c * 4], y = b[k + c * 4 + 1], z = b[k + c * 4 + 2], w = b[k + c * 4 + 3]; for (let r = 0; r < 4; r++) T[c * 4 + r] = a[j + r] * x + a[j + 4 + r] * y + a[j + 8 + r] * z + a[j + 12 + r] * w; }
  for (let n = 0; n < 16; n++) o[i + n] = T[n]; return o;
}
const L = new Float32Array(16);
/** o = a * TRS(...): hang a child joint on a parent. */
export function child(o, i, a, j, px, py, pz, rx, ry, rz, sx, sy, sz) { trs(L, 0, px, py, pz, rx, ry, rz, sx, sy, sz); return mul(o, i, a, j, L, 0); }
/** Transform a point. */
export function pt(a, j, x, y, z, o) { o.x = a[j] * x + a[j + 4] * y + a[j + 8] * z + a[j + 12]; o.y = a[j + 1] * x + a[j + 5] * y + a[j + 9] * z + a[j + 13]; o.z = a[j + 2] * x + a[j + 6] * y + a[j + 10] * z + a[j + 14]; return o; }
export function dir(a, j, x, y, z, o) { o.x = a[j] * x + a[j + 4] * y + a[j + 8] * z; o.y = a[j + 1] * x + a[j + 5] * y + a[j + 9] * z; o.z = a[j + 2] * x + a[j + 6] * y + a[j + 10] * z; return o; }
/** A limb hanging from p towards q (its own -y axis), with its front facing f as far as possible. len stretches it. */
export function limb(o, i, p, q, fx, fy, fz, len) {
  let yx = p.x - q.x, yy = p.y - q.y, yz = p.z - q.z; const l = Math.hypot(yx, yy, yz) || 1e-6; yx /= l; yy /= l; yz /= l; let zx = -fx, zy = -fy, zz = -fz; const d = zx * yx + zy * yy + zz * yz; zx -= yx * d; zy -= yy * d; zz -= yz * d; let m = Math.hypot(zx, zy, zz);
  if (m < 1e-4) { zx = 1 - yx * yx; zy = -yx * yy; zz = -yx * yz; m = Math.hypot(zx, zy, zz) || 1; } zx /= m; zy /= m; zz /= m; const s = len ? l / len : 1; o[i] = yy * zz - yz * zy; o[i + 1] = yz * zx - yx * zz; o[i + 2] = yx * zy - yy * zx; o[i + 3] = 0; o[i + 4] = yx * s; o[i + 5] = yy * s; o[i + 6] = yz * s; o[i + 7] = 0; o[i + 8] = zx; o[i + 9] = zy; o[i + 10] = zz; o[i + 11] = 0; o[i + 12] = p.x; o[i + 13] = p.y; o[i + 14] = p.z; o[i + 15] = 1; return o;
}
/** Two-bone reach: where the elbow goes so an arm of l1 + l2 from s reaches t, bending towards the pole direction. */
export function elbow(s, t, l1, l2, px, py, pz, o) {
  let dx = t.x - s.x, dy = t.y - s.y, dz = t.z - s.z; const d = Math.hypot(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d; if (d >= l1 + l2 - 1e-3) { const k = l1 / (l1 + l2) * d; o.x = s.x + dx * k; o.y = s.y + dy * k; o.z = s.z + dz * k; return o; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), q = px * dx + py * dy + pz * dz; px -= dx * q; py -= dy * q; pz -= dz * q; const m = Math.hypot(px, py, pz) || 1; o.x = s.x + dx * a + px / m * h; o.y = s.y + dy * a + py / m * h; o.z = s.z + dz * a + pz / m * h; return o;
}
export function invRigid(o, i, a, j) { // inverse of a rotation + translation
  const r = [a[j], a[j + 1], a[j + 2], a[j + 4], a[j + 5], a[j + 6], a[j + 8], a[j + 9], a[j + 10]], x = a[j + 12], y = a[j + 13], z = a[j + 14]; o[i] = r[0]; o[i + 1] = r[3]; o[i + 2] = r[6]; o[i + 3] = 0; o[i + 4] = r[1]; o[i + 5] = r[4]; o[i + 6] = r[7]; o[i + 7] = 0; o[i + 8] = r[2]; o[i + 9] = r[5]; o[i + 10] = r[8]; o[i + 11] = 0; o[i + 12] = -(r[0] * x + r[1] * y + r[2] * z); o[i + 13] = -(r[3] * x + r[4] * y + r[5] * z); o[i + 14] = -(r[6] * x + r[7] * y + r[8] * z); o[i + 15] = 1; return o;
}
