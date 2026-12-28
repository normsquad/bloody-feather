// First-person movement: sprint, slide, slide-hop, air control, dash, grapple and step climbing.
// The same code moves the player and the bots. Runs at a fixed 60 steps a second.
import { clamp, damp, wrapPi } from '../util.js';

export const MV = { R: 0.38, H: 1.8, HS: 1.02, EYE: 1.62, EYES: 0.86, WALK: 7.2, RUN: 8.8, ADS: 5.4, SLIDE: 13.2, CAP: 21, G: 22, JUMP: 7.95, STEP: 0.44, SLIDE_MAX: 1.35, SLIDE_CD: 0.42 };
const C = {};

/** Movement fields every actor starts with. */
export const moveState = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: true, coy: 0, buf: 0, sliding: false, slideT: 0, slideCd: 0, sprint: false, h: MV.H, eye: MV.EYE, step: 0, mat: 0, jumps: 0, dashT: 0, hook: null, land: 0, dist: 0, wet: false, airT: 0 });

function push(a, W) { // move out of anything solid and drop the speed that runs into it
  let hit = 0;
  for (let i = 0; i < 6; i++) {
    if (!W.bvh.capsule(a.x, a.y, a.z, MV.R, a.h, C) || C.pen < 1e-4) break;
    a.x += C.nx * C.pen; a.y += C.ny * C.pen; a.z += C.nz * C.pen; const vn = a.vx * C.nx + a.vy * C.ny + a.vz * C.nz;
    if (C.ny > 0.62) { hit |= 1; a.mat = C.mat; if (a.vy < 0) a.vy = 0; } else { hit |= C.ny < -0.5 ? 4 : 2; if (vn < 0) { a.vx -= C.nx * vn; a.vy -= C.ny * vn; a.vz -= C.nz * vn; } }
  }
  return hit;
}
/** Standing in water? Remembers how high its surface is. */
function wading(P, a) { for (const p of P) if (a.x > p.x0 && a.x < p.x1 && a.z > p.z0 && a.z < p.z1 && a.y < p.y - 0.12 && a.y > p.y - 4) { a.wy = p.y; return true; } return false; }
const clear = (W, x, y, z, h) => !W.bvh.capsule(x, y, z, MV.R - 0.03, h, C) || C.pen < 0.01;

/**
 * Advance one actor. inp: { mx (right), mz (forward), jump, slide, slideP (just pressed), sprint, ads }.
 * mod: { speed, slide, jumps } from passives and effects. Writes what happened into ev as short strings.
 */
export function step(a, inp, dt, W, mod, ev) {
  const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw); let wx = cy * inp.mx - sy * inp.mz, wz = -sy * inp.mx - cy * inp.mz; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
  const moving = wl > 0.08; a.slideCd = Math.max(0, a.slideCd - dt); a.buf = inp.jump ? 0.13 : Math.max(0, a.buf - dt); a.dashT = Math.max(0, a.dashT - dt); a.land = Math.max(0, a.land - dt);
  a.sprint = !!(inp.sprint && inp.mz > 0.35 && !inp.ads && moving); a.wet = !!W.pools && wading(W.pools, a);
  let sp = Math.hypot(a.vx, a.vz); const top = (inp.ads ? MV.ADS : a.sprint ? MV.RUN : MV.WALK) * mod.speed * (a.wet ? 0.84 : 1);

  // ---- slide
  if (a.sliding) {
    a.slideT += dt; if (!inp.slide || sp < 4.4 || a.slideT > MV.SLIDE_MAX * mod.slide || !a.ground && a.coy <= 0) { if (clear(W, a.x, a.y + 0.02, a.z, MV.H)) { a.sliding = false; a.slideCd = MV.SLIDE_CD; ev.push('slideEnd'); } }
  } else if (inp.slideP || inp.slide && a.land > 0.1) {
    if (a.ground && a.slideCd <= 0 && (moving || sp > 3)) {
      const dx = moving ? wx : a.vx / sp, dz = moving ? wz : a.vz / sp, d = Math.hypot(dx, dz) || 1, v = clamp(Math.max(MV.SLIDE * Math.sqrt(mod.speed), sp + 1.4), 0, 15.5); a.vx = dx / d * v; a.vz = dz / d * v; sp = v; a.sliding = true; a.slideT = 0; ev.push('slide');
    }
  }
  const want = a.sliding ? MV.HS : MV.H; if (want < a.h || clear(W, a.x, a.y + 0.02, a.z, want)) a.h = want;

  // ---- horizontal speed
  if (a.hook) {
    const h = a.hook, dx = h.x - a.x, dy = h.y - (a.y + 1.2), dz = h.z - a.z, d = Math.hypot(dx, dy, dz); h.t += dt;
    if (d < 1.9 || h.t > 1.7 || a.buf > 0 && h.t > 0.12) { a.hook = null; a.vy = Math.max(a.vy, 5.4); a.buf = 0; ev.push('unhook'); }
    else { const k = 1 - Math.exp(-7 * dt), v = 21.5; a.vx += (dx / d * v + wx * 3 - a.vx) * k; a.vy += (dy / d * v + 1.5 - a.vy) * k; a.vz += (dz / d * v + wz * 3 - a.vz) * k; a.ground = false; }
  } else if (a.ground && a.dashT <= 0) {
    if (a.sliding) { const f = (1.5 + a.slideT * 4.6) * dt / mod.slide, k = Math.max(0, sp - f) / (sp || 1); a.vx *= k; a.vz *= k; if (moving) { const c = Math.atan2(a.vx, a.vz), n = c + clamp(wrapPi(Math.atan2(wx, wz) - c), -1.9 * dt, 1.9 * dt), v = Math.hypot(a.vx, a.vz); a.vx = Math.sin(n) * v; a.vz = Math.cos(n) * v; } }
    else { const over = sp > top + 0.4, ax = wx * top - a.vx, az = wz * top - a.vz, d = Math.hypot(ax, az), m = (over ? 26 : moving ? 78 : 62) * dt; if (d <= m) { a.vx += ax; a.vz += az; } else { a.vx += ax / d * m; a.vz += az / d * m; } }
  } else if (moving && a.dashT <= 0) { // in the air: steer freely, but never lose speed by steering
    const cur = a.vx * wx + a.vz * wz, add = Math.min(Math.max(0, Math.max(top, 0) - cur), (W.grav < 1 ? 20 : 34) * dt); a.vx += wx * add; a.vz += wz * add; const n = Math.hypot(a.vx, a.vz), lim = Math.max(sp, top); if (n > lim) { a.vx *= lim / n; a.vz *= lim / n; } if (sp > top) { const k = 1 - 0.22 * dt; a.vx *= k; a.vz *= k; }
  }

  // ---- jump
  a.coy = a.ground ? 0.11 : a.coy - dt; if (a.ground) a.jumps = 0;
  if (a.buf > 0 && !a.hook) {
    if (a.coy > 0) { a.vy = MV.JUMP; if (a.sliding) { a.vx *= 1.03; a.vz *= 1.03; a.sliding = false; a.slideCd = 0.30; ev.push('slideEnd'); } a.ground = false; a.coy = 0; a.buf = 0; ev.push('jump'); }
    else if (a.jumps < mod.jumps && a.vy < 6) { a.jumps++; a.vy = MV.JUMP * 0.96; a.buf = 0; ev.push('jump2'); }
  }
  if (!a.ground && !a.hook) a.vy = Math.max(-34, a.vy - MV.G * (W.grav || 1) * dt * (a.dashT > 0 ? 0.25 : 1));
  sp = Math.hypot(a.vx, a.vz); if (sp > MV.CAP) { a.vx *= MV.CAP / sp; a.vz *= MV.CAP / sp; }

  // ---- integrate in short hops so nothing is ever skipped
  const was = a.ground, fall = a.vy, d = Math.hypot(a.vx, a.vy, a.vz) * dt, n = Math.max(1, Math.ceil(d / 0.17)), h = dt / n; let hit = 0;
  for (let i = 0; i < n; i++) {
    const px = a.x, py = a.y, pz = a.z, vx = a.vx, vz = a.vz; a.x += a.vx * h; a.z += a.vz * h; if (!a.ground) a.y += a.vy * h;
    const r = push(a, W); hit |= r;
    if (r & 2 && (was || a.coy > 0) && Math.hypot(vx, vz) > 0.5) { // walked into something low: climb it
      const l = Math.hypot(vx, vz), fx = px + vx * h + vx / l * 0.10, fz = pz + vz * h + vz / l * 0.10;
      if (clear(W, px, py + MV.STEP, pz, a.h) && clear(W, fx, py + MV.STEP, fz, a.h)) { const q = W.bvh.ray(fx, py + MV.STEP + 0.3, fz, 0, -1, 0, MV.STEP + 0.32); if (q && q.ny > 0.7 && q.y > py + 0.03 && q.y - py <= MV.STEP + 0.01) { a.step -= q.y - py; a.x = px + vx * h; a.z = pz + vz * h; a.y = q.y + 0.002; a.vx = vx; a.vz = vz; a.ground = true; if (a.vy < 0) a.vy = 0; push(a, W); hit = 1; } }
    }
    if (a.ground && was) { // hug the floor on ramps and stairs
      const q = W.bvh.ray(a.x, a.y + 0.5, a.z, 0, -1, 0, 0.5 + 0.34); if (q && q.ny > 0.68) { const slope = q.y - a.y; if (a.sliding) { const k = clamp(-slope / Math.max(0.02, Math.hypot(a.vx, a.vz) * h), -0.6, 0.6) * 17 * h, v = Math.hypot(a.vx, a.vz) || 1; a.vx += a.vx / v * k; a.vz += a.vz / v * k; if (k > 0) a.slideT -= h * 0.7; } a.y = q.y; a.mat = q.mat; hit |= 1; }
    }
  }
  const on = (hit & 1) > 0 && a.vy <= 0.01; if (on && !was) { a.land = 0.2; a.ground = true; if (a.airT > 0.12 || fall < -4) ev.push(fall < -9 ? 'landHard' : 'land'); } else if (!on && was && a.vy <= 0.01) { a.ground = false; a.vy = 0; } else a.ground = on; if (a.ground) { a.vy = 0; a.airT = 0; } else a.airT += dt;
  a.eye = damp(a.eye, a.sliding ? MV.EYES : MV.EYE, 15, dt); a.step = damp(a.step, 0, 14, dt); if (a.ground && !a.sliding) a.dist += Math.hypot(a.vx, a.vz) * dt;
  const b = W.bounds; if (a.x < -b.x) a.x = -b.x; else if (a.x > b.x) a.x = b.x; if (a.z < -b.z) a.z = -b.z; else if (a.z > b.z) a.z = b.z;
}
