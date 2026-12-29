// Lethals and the abilities from the Ability Crate: what they do in the match. Three kinds of things live in the simulation:
// orbs are in the air (sim.orbs), gear stands somewhere (sim.gear), zones are areas with a lasting effect (sim.zones).
// Everybody simulates every one of them. Damage is only dealt where `real` is set: on the machine of whoever used it. Effects on a
// person (slowed, blinded, jammed...) are applied by the machine that person belongs to.
import { gunStats } from '../data/mods.js';
import { ABILITIES } from '../data/abilities.js';
import { LETHALS } from '../data/lethals.js';
import { WEAPONS } from '../data/weapons.js';
import { clamp, dirFrom, hypot3, makeRng, wrapPi, TAU } from '../util.js';

const D = { x: 0, y: 0, z: 0 }, C = {}, TIMERS = ['slow', 'blind', 'jam', 'armor', 'thorn', 'leech', 'surge', 'fly', 'stand', 'mark'], r2 = v => Math.round(v * 100) / 100;
/** Fresh effects for somebody who just spawned. */
export const STATUS = { slow: 0, blind: 0, jam: 0, armor: 0, thorn: 0, leech: 0, surge: 0, fly: 0, stand: 0, mark: 0, dive: 0, tossT: 0 };
export function tickStatus(a, dt) { for (const k of TIMERS) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt); }
const seed = id => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const floor = (s, x, y, z, d = 6) => { const h = s.W.bvh.ray(x, y, z, 0, -1, 0, d); return h ? h.y : y - 1; }, sees = (s, ax, ay, az, bx, by, bz) => s.W.bvh.clear(ax, ay, az, bx, by, bz);
/** Enemies of a within r of a point that can be reached from it in a straight line. */
function around(s, a, x, y, z, r, los = true) { const o = []; for (const v of s.actors.values()) { if (!v.alive || !s.foes(a, v)) continue; const d = hypot3(v.x - x, v.y + .9 - y, v.z - z); if (d < r + .4 && (!los || sees(s, x, y + .1, z, v.x, v.y + 1.1, v.z))) o.push([d, v]); } return o.sort((p, q) => p[0] - q[0]); }
const show = (s, x, y, z, r, a, w) => { s.ev.push({ t: 'blast', x, y, z, r, a, w }); s.panes.blast(x, y, z, r * 1.1, s.ev, a); };
const boom = (s, real, x, y, z, r, dmg, a, w) => real ? s.blast(x, y, z, r, dmg, a, w) : show(s, x, y, z, r, a, w);
/** Where somebody is looking: the first surface within `max` metres, or the ground below that point. */
function aimAt(s, a, yaw, pitch, max) { dirFrom(yaw, pitch, D); const ey = a.y + a.eye, h = s.W.bvh.ray(a.x, ey, a.z, D.x, D.y, D.z, max), d = h ? Math.max(0, h.d - .35) : max, x = a.x + D.x * d, y = ey + D.y * d, z = a.z + D.z * d; return [x, h && h.ny > .5 ? h.y : floor(s, x, y + .2, z, 40), z]; }

// --------------------------------------------------------------------------------------------------------------- areas
export function zone(s, k, a, x, y, z, o) { const q = { id: a.id + ':z' + s.time.toFixed(2) + (s.zn = (s.zn || 0) + 1), k, a, x, y, z, t: 0, tick: 0, r: 3, dur: 5, dps: 0, w: k, real: false, on: null, ...o }; s.zones.push(q); s.ev.push({ t: 'zone', z: q }); return q; }
const inside = (z, v, pad = .3) => Math.hypot(v.x - z.x, v.z - z.z) < z.r + pad && v.y - z.y < 2.6 && v.y - z.y > -1.7;
/** Can two points see each other, as far as smoke is concerned? */
export function smoky(s, ax, ay, az, bx, by, bz) { for (const z of s.zones) { if (z.k !== 'smoke' && z.k !== 'gas' || z.t < .5) continue; const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz || 1, u = clamp(((z.x - ax) * dx + (z.y + 1.4 - ay) * dy + (z.z - az) * dz) / l, 0, 1), q = hypot3(ax + dx * u - z.x, (ay + dy * u - z.y - 1.4) * 1.3, az + dz * u - z.z); if (q < z.r * .82) return true; } return false; }
/** Something nearby that a sensible bird would run from. */
export function danger(s, a) {
  for (const z of s.zones) if (z.a !== a && s.foes(z.a, a) && (z.dps > 0 || z.k === 'pull' || z.k === 'mortar') && Math.hypot(a.x - z.x, a.z - z.z) < z.r + (z.k === 'mortar' ? 2 : .8) && Math.abs(a.y - z.y) < 3) return z;
  for (const o of s.orbs) { const P = LETHALS[o.k]; if (P && P.r && !o.home && s.foes(o.a, a) && o.t > .5 && hypot3(o.x - a.x, o.y - a.y, o.z - a.z) < P.r * .8) return o; } return null;
}
function stepZones(s, dt) {
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i]; z.t += dt; if (z.on) { if (z.on.alive) { z.x = z.on.x; z.y = z.on.y; z.z = z.on.z; } else z.on = null; }
    if (z.dps) { z.tick -= dt; if (z.tick <= 0) { z.tick += .4; if (z.real) for (const v of s.list) if (v.alive && s.foes(z.a, v) && !(v.shield > 0) && inside(z, v) && (z.on === v || sees(s, z.x, z.y + .7, z.z, v.x, v.y + .9, v.z))) s.hurt(v, z.dps * .4, z.a, { w: z.w, head: false, crit: false, dot: true, x: v.x, y: v.y + 1, z: v.z }); } }
    if (z.k === 'gas' || z.k === 'stasis') for (const v of s.actors.values()) if (v.mine && v.alive && s.foes(z.a, v) && inside(z, v)) v.slow = Math.max(v.slow, .25);
    if (z.k === 'heal') for (const v of s.actors.values()) if (v.mine && v.alive && !s.foes(z.a, v) && inside(z, v)) v.hp = Math.min(v.max, v.hp + 28 * dt);
    if (z.k === 'pull') for (const v of s.actors.values()) if (v.mine && v.alive && s.foes(z.a, v)) { const dx = z.x - v.x, dy = z.y + .4 - v.y, dz = z.z - v.z, d = hypot3(dx, dy, dz); if (d > z.r || d < .5) continue; const f = 46 * dt * (1.25 - d / z.r); v.vx += dx / d * f; v.vz += dz / d * f; v.vy += (dy / d * .6 + .35) * f; v.ground = false; v.dashT = Math.max(v.dashT, .05); }
    if (z.k === 'mortar') { while (z.n < 7 && z.t > 1.1 + z.n * .26) { const r = makeRng(seed(z.id2) + z.n * 77), an = r() * TAU, q = Math.sqrt(r()) * z.r * (z.n ? 1 : .15), x = z.x + Math.cos(an) * q, zz = z.z + Math.sin(an) * q, h = s.W.bvh.ray(x, z.y + 30, zz, 0, -1, 0, 44); z.n++; boom(s, z.real, x, h ? h.y + .1 : z.y, zz, 4.2, 105, z.a, 'mortar'); } }
    if (z.t >= z.dur) { s.zones.splice(i, 1); s.ev.push({ t: 'zoneEnd', z }); if (z.k === 'pull') boom(s, z.real, z.x, z.y + .5, z.z, 6, LETHALS.vortex.dmg, z.a, 'vortex'); }
  }
}

// --------------------------------------------------------------------------------------------------------------- in the air
/** Throw, plant, or set off what is in the lethal slot. */
export function toss(s, a) {
  const L = a.leth; if (!L || s.time < a.tossT) return; const P = LETHALS[L.id];
  if (L.id === 'c4') { const out = s.gear.filter(g => g.k === 'c4' && g.a === a); if (out.length) { a.tossT = s.time + .3; s.ev.push({ t: 'click', a }); for (const g of out) remove(s, g, 1); return; } }
  if (L.n <= 0) { a.tossT = s.time + .3; s.ev.push({ t: 'fizzle', a, id: L.id }); return; }
  const n = a.oid = (a.oid || 0) + 1, ey = a.y + a.eye; dirFrom(a.yaw + a.ry, a.pitch + a.rp, D); let x, y, z, vx, vy, vz;
  if (P.how === 'plant') { const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), h = s.W.bvh.ray(a.x, a.y + .7, a.z, -sn, 0, -cs, 1.25), d = h ? Math.max(0, h.d - .3) : .95, f = s.W.bvh.ray(a.x - sn * d, a.y + .8, a.z - cs * d, 0, -1, 0, 3.2); if (!f || !a.ground) { s.ev.push({ t: 'fizzle', a, id: L.id }); a.tossT = s.time + .3; return; } x = a.x - sn * d; y = f.y; z = a.z - cs * d; vx = a.yaw; vy = vz = 0; }
  else { const h = s.W.bvh.ray(a.x, ey, a.z, D.x, D.y, D.z, .7), d = h ? Math.max(0, h.d - .15) : .55; x = a.x + D.x * d; y = ey + D.y * d - .08; z = a.z + D.z * d; const lob = P.how === 'stab' ? .6 : 2.6; vx = D.x * P.v + a.vx * .35; vy = D.y * P.v + lob + Math.max(0, a.vy * .2); vz = D.z * P.v + a.vz * .35; }
  L.n--; a.tossT = s.time + .55; a.next = Math.max(a.next, s.time + .3); if (a.ghost > 0) a.ghost = .01; a.shield = 0; launch(s, a, L.id, x, y, z, vx, vy, vz, n, true); s.net.push(['t', a.id, L.id, r2(x), r2(y), r2(z), r2(vx), r2(vy), r2(vz), n]);
}
/** Put a thrown or planted lethal into the world. */
export function launch(s, a, k, x, y, z, vx, vy, vz, n, real) { const id = a.id + ':' + n; if (LETHALS[k].how === 'plant') place(s, a, k, x, y, z, vx, id, real); else s.orbs.push({ k, a, x, y, z, vx, vy, vz, t: 0, b: 0, real, id, spin: Math.random() * 6 }); s.ev.push({ t: 'toss', a, k }); }
const kid = (s, o, r, i, x) => s.orbs.push({ k: o.k, sub: 1, a: o.a, x: o.x, y: o.y + .25, z: o.z, t: 0, b: 0, real: o.real, id: o.id + '.' + i, spin: r() * 6, ...x });
/** The fuse has run out. */
function pop(s, o) {
  const P = LETHALS[o.k], a = o.a, x = o.x, y = o.y + .12, z = o.z, r = makeRng(seed(o.id)); s.ev.push({ t: 'pop', o });
  if (o.k === 'cluster' && !o.sub) { show(s, x, y, z, 1.8, a, 'cluster'); for (let i = 0; i < P.kids; i++) { const q = (i + r() * .6) / P.kids * TAU, v = 3.4 + r() * 4.2; kid(s, o, r, i, { vx: Math.cos(q) * v, vy: 4.4 + r() * 3.4, vz: Math.sin(q) * v, fuse: .75 + r() * .55 }); } return; }
  if (o.k === 'hornets' && !o.sub) { show(s, x, y, z, 1.6, a, 'hornets'); for (let i = 0; i < P.kids; i++) { const q = i / P.kids * TAU; kid(s, o, r, i, { vx: Math.cos(q) * 6, vy: 5 + r() * 3, vz: Math.sin(q) * 6, home: 1, dmg: P.dmg, w: 'hornets' }); } return; }
  if (P.zone) { const h = s.W.bvh.ray(x, y + .3, z, 0, -1, 0, 5), gy = h ? h.y : o.y; zone(s, P.zone, a, x, P.zone === 'pull' ? y + .8 : gy, z, { r: P.zr, dur: P.dur, dps: P.dps || 0, w: o.k, real: o.real, on: o.on || null }); if (P.zone === 'pull') return; }
  if (P.slow) for (const [, v] of around(s, a, x, y, z, P.r)) if (v.mine) v.slow = Math.max(v.slow, P.slow); if (P.dmg) boom(s, o.real, x, y, z, P.r, P.dmg, a, o.k);
}
/** Crows and hornets: turn towards the closest enemy and fly at them. */
function hunt(s, o, dt) {
  if (o.t > 5) return true; if (!o.on || !o.on.alive || (o.look = (o.look || 0) - dt) < 0) { o.look = .35; const L = around(s, o.a, o.x, o.y, o.z, 42, false), i = L.findIndex(([, v]) => sees(s, o.x, o.y, o.z, v.x, v.y + 1.2, v.z) && !(v.ghost > 0)); o.on = L.length ? L[Math.max(0, i)][1] : null; }
  const sp = 15 + Math.min(6, o.t * 3); if (o.on && o.t > .35) { const v = o.on, dx = v.x - o.x, dy = v.y + 1.2 - o.y, dz = v.z - o.z, d = hypot3(dx, dy, dz) || 1, k = 1 - Math.exp(-6.5 * dt); o.vx += (dx / d * sp - o.vx) * k; o.vy += (dy / d * sp + Math.sin(o.t * 9 + o.spin) * 2 - o.vy) * k; o.vz += (dz / d * sp - o.vz) * k; if (d < .95) { if (o.real) s.hurt(v, o.dmg, o.a, { w: o.w, head: false, crit: false, x: o.x, y: o.y, z: o.z }); s.ev.push({ t: 'peck', o, on: v }); return true; } }
  const v = hypot3(o.vx, o.vy, o.vz) || 1, h = s.W.bvh.ray(o.x, o.y, o.z, o.vx / v, o.vy / v, o.vz / v, v * dt + .3); if (h) { const d = o.vx * h.nx + o.vy * h.ny + o.vz * h.nz; o.vx -= 1.7 * d * h.nx; o.vy -= 1.7 * d * h.ny - 2.2; o.vz -= 1.7 * d * h.nz; } else { o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; } return false;
}
export function stepOrbs(s, dt) {
  for (let i = s.orbs.length - 1; i >= 0; i--) {
    const o = s.orbs[i], P = LETHALS[o.k]; o.t += dt; if (o.home) { if (hunt(s, o, dt)) s.orbs.splice(i, 1); continue; }
    if (o.done) { if (o.t > o.done || o.a.alive && o.a.mine && o.a.leth && o.a.leth.id === o.k && Math.hypot(o.a.x - o.x, o.a.z - o.z) < 1.1 && Math.abs(o.a.y - o.y) < 2.2 && (o.a.leth.n++, s.ev.push({ t: 'ammo', a: o.a }), true)) s.orbs.splice(i, 1); continue; } // a knife in the wall can be taken back
    let bang = false; if (o.on) { const v = o.on; if (v.alive) { const c = Math.cos(v.yaw), q = Math.sin(v.yaw); o.x = v.x + c * o.ox + q * o.oz; o.y = v.y + o.oy; o.z = v.z - q * o.ox + c * o.oz; } else { o.on = null; o.vx = o.vy = o.vz = 0; } }
    else if (!o.still) {
      o.vy -= (P ? P.g : 17) * (s.W.grav || 1) * dt; if (s.panes.left.length) s.panes.cross(o.x, o.y, o.z, o.x + o.vx * dt, o.y + o.vy * dt, o.z + o.vz * dt, .1, s.ev, o.a); const v = hypot3(o.vx, o.vy, o.vz) || 1e-6, h = s.trace(o.x, o.y, o.z, o.vx / v, o.vy / v, o.vz / v, v * dt + .12, o.a); if (h.d < v * dt + .119) {
        const hx = o.x + o.vx / v * h.d, hy = o.y + o.vy / v * h.d, hz = o.z + o.vz / v * h.d, back = (e, f = e) => { const d = o.vx * h.nx + o.vy * h.ny + o.vz * h.nz; o.vx = (o.vx - 2 * d * h.nx) * e; o.vy = (o.vy - 2 * d * h.ny) * f; o.vz = (o.vz - 2 * d * h.nz) * e; if (o.b++ < 5) s.ev.push({ t: 'bounce', o }); }, stay = () => { o.x = hx + h.nx * .05; o.y = hy + h.ny * .05; o.z = hz + h.nz * .05; o.nx = h.nx; o.ny = h.ny; o.nz = h.nz; o.still = 1; s.ev.push({ t: 'stuck', o }); };
        if (!P) { if (h.actor || h.barrier || o.b >= 1) bang = true; else back(.55); }
        else if (P.how === 'boom' && !o.sub) { o.x = hx + h.nx * .1; o.y = hy + h.ny * .1; o.z = hz + h.nz * .1; bang = true; }
        else if (P.how === 'stab') { if (h.actor) { const hd = h.part === 'head'; if (o.real) s.hurt(h.actor, hd ? P.head : P.dmg, o.a, { w: o.k, head: hd, crit: false, x: hx, y: hy, z: hz, kx: o.vx * .08, ky: 1, kz: o.vz * .08 }); s.ev.push({ t: 'stab', o, on: h.actor }); s.orbs.splice(i, 1); continue; } stay(); o.done = o.t + 9; continue; }
        else if (P.how === 'stick' && !(h.actor && !P.fuse)) { if (h.actor) { const q = h.actor, dx = hx - q.x, dz = hz - q.z, c = Math.cos(q.yaw), sn = Math.sin(q.yaw); o.on = q; o.ox = c * dx - sn * dz; o.oy = hy - q.y; o.oz = sn * dx + c * dz; s.ev.push({ t: 'stuck', o }); } else stay(); if (!P.fuse) { s.orbs.splice(i, 1); place(s, o.a, o.k, o.x, o.y, o.z, Math.atan2(o.nx, o.nz), o.id, o.real, [o.nx, o.ny, o.nz]); continue; } o.fuse = Math.max(P.fuse, o.t + (P.zone ? P.fuse : .75)); }
        else if (v < 1.1 && h.ny > .6) { o.vx = o.vy = o.vz = 0; o.y = hy + .06; o.still = 1; } else back(P.e ?? .3, (P.e ?? .3) * .85);
      } else { o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; }
      if (o.y < -40) { s.orbs.splice(i, 1); continue; }
    }
    if (!P) { if (bang || o.t > (o.w ? 4 : 2.2)) { s.orbs.splice(i, 1); boom(s, o.real, o.x, o.y, o.z, o.r || 5.4, o.dmg || 125, o.a, o.w || 'orb'); } continue; }
    if (bang || o.t > (o.fuse ?? P.fuse ?? 6)) { s.orbs.splice(i, 1); pop(s, o); }
  }
}

// ------------------------------------------------------------------------------------------------------- standing somewhere
const HP = { sentry: 190, coil: 70, seeker: 45 };
export function place(s, a, k, x, y, z, yaw, id, real, nrm) { const g = { id, k, a, x, y, z, yaw, t: 0, real, hp: HP[k] || 1, max: HP[k] || 1, nx: nrm ? nrm[0] : 0, ny: nrm ? nrm[1] : 1, nz: nrm ? nrm[2] : 0, next: .6, aim: yaw, tilt: 0 }; const mine = s.gear.filter(q => q.a === a && q.k === k); if (mine.length > 2) remove(s, mine[0], 0); s.gear.push(g); s.ev.push({ t: 'place', g }); return g; }
/** Take something away. code: 0 it is used up, 1 it explodes, 2 the mine jumps, 3 somebody destroyed it. Only its owner decides. */
export function remove(s, g, code, quiet) {
  const P = LETHALS[g.k]; if (code === 2) { g.hop = g.t; s.ev.push({ t: 'hop', g }); } else { const i = s.gear.indexOf(g); if (i < 0) return; s.gear.splice(i, 1); s.ev.push({ t: 'gearEnd', g, code }); if (code === 1) { const up = g.k === 'betty' ? 1.2 : .25, f = g.k === 'claymore' ? .9 : 0; boom(s, g.real, g.x + g.nx * .1 - Math.sin(g.yaw) * f, g.y + up, g.z + g.nz * .1 - Math.cos(g.yaw) * f, P.r, P.dmg, g.a, g.k); } else if (code === 3) show(s, g.x, g.y + .3, g.z, 1.5, g.a, g.k); }
  if (g.real && !quiet) s.net.push(['g', g.a.id, g.id.split(':').pop(), code, r2(g.x), r2(g.y), r2(g.z)]);
}
function stepGear(s, dt) {
  for (const g of s.gear.slice()) {
    g.t += dt; const P = LETHALS[g.k] || ABILITIES[g.k], a = g.a; if (g.real && !s.actors.has(a.id)) { remove(s, g, 0); continue; } if (g.real && g.hp <= 0) { remove(s, g, 3); continue; } if (P.dur && g.t > P.dur) { if (g.real) { remove(s, g, g.k === 'seeker' ? 1 : 0); continue; } if (g.t > P.dur + 2) { s.gear.splice(s.gear.indexOf(g), 1); continue; } }
    if (g.k === 'claymore' || g.k === 'betty') { if (!g.real || g.t < .9) continue; if (g.hop !== undefined) { if (g.t - g.hop > .40) remove(s, g, 1); continue; } const fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw); for (const v of s.actors.values()) { if (!v.alive || !s.foes(a, v)) continue; const dx = v.x - g.x, dz = v.z - g.z, d = Math.hypot(dx, dz); if (d > P.trig || Math.abs(v.y - g.y) > 1.7 || g.k === 'claymore' && d > .5 && (dx * fx + dz * fz) / d < .35 || !sees(s, g.x, g.y + .4, g.z, v.x, v.y + .7, v.z)) continue; remove(s, g, g.k === 'betty' ? 2 : 1); break; } }
    else if (g.k === 'coil') { g.next -= dt; if (g.next <= 0) { g.next = .5; const x = g.x + g.nx * .3, y = g.y + g.ny * .3, z = g.z + g.nz * .3, L = around(s, a, x, y - .1, z, P.r); if (L.length) { const v = L[0][1]; s.ev.push({ t: 'arc', x, y, z, on: v }); if (g.real) s.hurt(v, P.dmg, a, { w: 'coil', head: false, crit: false, x: v.x, y: v.y + 1.1, z: v.z }); } } }
    else if (g.k === 'seeker') { if (g.t < .5) continue; g.next -= dt; if (g.next <= 0) { g.next = .3; const L = around(s, a, g.x, g.y + .3, g.z, 32, false); g.on = L.length ? (L.find(([, v]) => sees(s, g.x, g.y + .4, g.z, v.x, v.y + .8, v.z)) || L[0])[1] : null; } const v = g.on; if (v && v.alive) { const w = Math.atan2(-(v.x - g.x), -(v.z - g.z)); g.yaw += clamp(wrapPi(w + (g.bump > 0 ? g.side * 1.4 : 0) - g.yaw), -5 * dt, 5 * dt); g.bump = (g.bump || 0) - dt; const sp = 8.2 * dt, dx = -Math.sin(g.yaw), dz = -Math.cos(g.yaw), h = s.W.bvh.ray(g.x, g.y + .45, g.z, dx, 0, dz, sp + .35); if (h) { if (!(g.bump > 0)) { g.side = (g.side || 1) * -1; g.bump = .8; } } else { g.x += dx * sp; g.z += dz * sp; const f = s.W.bvh.ray(g.x, g.y + .8, g.z, 0, -1, 0, 4); if (f) g.y += (f.y - g.y) * Math.min(1, 14 * dt); } if (g.real && hypot3(v.x - g.x, v.y - g.y, v.z - g.z) < 1.5) remove(s, g, 1); } }
    else if (g.k === 'sentry') { if (g.t < .9) continue; g.next -= dt; const y = g.y + .95; if ((g.scan = (g.scan || 0) - dt) < 0 || !g.on || !g.on.alive) { g.scan = .25; const L = around(s, a, g.x, y - .1, g.z, 30).filter(([, v]) => !(v.ghost > 0) && !(v.shield > 0) && !smoky(s, g.x, y, g.z, v.x, v.y + 1.1, v.z)); g.on = L.length ? L[0][1] : null; } if (!g.on) { g.aim += Math.sin(g.t * 1.3) * dt * .8; g.tilt *= .95; continue; }
      const v = g.on, dx = v.x - g.x, dz = v.z - g.z, d = Math.hypot(dx, dz), w = Math.atan2(-dx, -dz), e = wrapPi(w - g.aim); g.aim += clamp(e, -6 * dt, 6 * dt); g.tilt += (Math.atan2(v.y + 1.1 - y, d) - g.tilt) * Math.min(1, 9 * dt); if (Math.abs(e) < .12 && g.next <= 0) { g.next = .14; const hit = s.rng() < clamp(1.05 - d * .018, .35, .95); s.ev.push({ t: 'sentryShot', g, on: v, hit }); if (g.real && hit) s.hurt(v, 10, a, { w: 'sentry', head: false, crit: false, x: v.x, y: v.y + 1.1, z: v.z }); } }
  }
}
export function stepAll(s, dt) { stepOrbs(s, dt); if (s.gear.length) stepGear(s, dt); if (s.zones.length) stepZones(s, dt); }
/** Does a bullet of `from` hit something that can be shot to pieces? Changes the shared trace result. */
export function traceGear(s, ox, oy, oz, dx, dy, dz, R, from) { for (const g of s.gear) { if (!from || !s.foes(from, g.a)) continue; const big = g.k === 'sentry', cx = g.x + g.nx * .1 - ox, cy = g.y + (big ? .7 : .12) - oy, cz = g.z + g.nz * .1 - oz, t = cx * dx + cy * dy + cz * dz, r = big ? .5 : .24; if (t < 0 || t > R.d) continue; if (cx * cx + cy * cy + cz * cz - t * t < r * r) { R.d = t; R.gear = g; R.actor = null; R.barrier = null; R.nx = -dx; R.ny = -dy; R.nz = -dz; R.mat = 1; } } }

// ---------------------------------------------------------------------------------------------------------- the abilities
/** Returns undefined for an ability this file does not know, false when it cannot be used now, else the numbers others need. */
export function cast(s, a, id, yaw, pitch, real, args, e) {
  const A = ABILITIES[id], W = s.W, ey = a.y + a.eye, self = { plate: 'armor', surge: 'surge', thorns: 'thorn', leech: 'leech', stand: 'stand' }[id]; if (self) { a[self] = A.dur; return []; }
  if (id === 'supply') { if (real) { for (const g of a.guns) if (g && WEAPONS[g.id].mag) { g.mag = gunStats(g).mag; g.res = gunStats(g).reserve; } a.reload = null; if (a.leth && a.leth.n < a.leth.max + 1) a.leth.n++; } return []; }
  if (id === 'blink') {
    e.fx = a.x; e.fy = a.y; e.fz = a.z; if (!real) { [e.x, e.y, e.z] = args; a.warp = true; return []; } dirFrom(yaw, Math.max(pitch, -.6), D); const h = W.bvh.ray(a.x, ey, a.z, D.x, D.y, D.z, 12.4); let d = h ? h.d - .45 : 12; for (; d > .8; d -= .4) { const x = a.x + D.x * d, z = a.z + D.z * d; let y = ey + D.y * d - 1.5; const f = W.bvh.ray(x, y + 1.6, z, 0, -1, 0, 1.75); if (f) y = Math.max(y, f.y + .03); if (Math.abs(x) > W.bounds.x - .4 || Math.abs(z) > W.bounds.z - .4) continue; if (!W.bvh.capsule(x, y, z, .36, a.h, C) || C.pen < .02) { a.x = x; a.y = y; a.z = z; a.vy = 0; a.ground = false; a.hook = null; a.hist.length = 0; e.x = x; e.y = y; e.z = z; return [x, y, z]; } } return false;
  }
  if (id === 'recon') { for (const [, v] of around(s, a, a.x, a.y + .9, a.z, 45, false)) { v.mark = A.dur; v.markBy = a; } return []; }
  if (id === 'dive') { if (real) { dirFrom(yaw, 0, D); a.vx = D.x * 9; a.vz = D.z * 9; a.vy = 12.5; a.ground = false; a.coy = 0; a.sliding = false; a.hook = null; a.dive = .01; } return []; }
  if (id === 'glide') { a.fly = A.dur; if (real) { a.vy = Math.max(a.vy, 8); a.ground = false; a.coy = 0; a.sliding = false; a.hook = null; } return []; }
  if (id === 'yank') {
    if (!real) { const v = args.length ? s.near(args[0], args[1], args[2], a) : null; e.on = v; return []; } dirFrom(yaw, pitch, D); let best = null, bs = .975; for (const [d, v] of around(s, a, a.x, ey, a.z, 26)) { const q = ((v.x - a.x) * D.x + (v.y + 1 - ey) * D.y + (v.z - a.z) * D.z) / (d || 1); if (d > 2 && q > bs && !(v.shield > 0)) { bs = q; best = v; } } if (!best) return false;
    const v = best, dx = a.x - v.x, dz = a.z - v.z, d = Math.hypot(dx, dz) || 1, k = Math.min(26, Math.max(0, d - 1.8) / .72); e.on = v; s.hurt(v, 35, a, { w: 'yank', head: false, crit: false, x: v.x, y: v.y + 1.1, z: v.z, kx: dx / d * k, ky: 5 + clamp((a.y - v.y) * 2, 0, 6), kz: dz / d * k }); return [v.x, v.y, v.z];
  }
  if (id === 'emp') { for (const [, v] of around(s, a, a.x, a.y + .9, a.z, 17, false)) if (v.mine) { v.jam = A.dur; v.hook = null; v.fly = v.armor = v.thorn = v.surge = 0; } for (const b of s.barriers) if (s.foes(a, b.a) && Math.hypot(b.x - a.x, b.z - a.z) < 17) b.hp = 0; for (const g of s.gear) if (g.real && s.foes(a, g.a) && Math.hypot(g.x - a.x, g.z - a.z) < 17) g.hp = 0; return []; }
  if (id === 'dazzle') { dirFrom(yaw, 0, D); const x = a.x + D.x * 2.5, z = a.z + D.z * 2.5; e.x = x; e.y = a.y + 1.5; e.z = z; for (const [d, v] of around(s, a, x, a.y + 1.5, z, 26)) { if (!v.mine) continue; const q = (-(x - v.x) * Math.sin(v.yaw) - (z - v.z) * Math.cos(v.yaw)) / (Math.hypot(x - v.x, z - v.z) || 1); if (q > .25 || d < 3) v.blind = Math.max(v.blind, A.dur * clamp(1.25 - d / 34, .4, 1)); } return []; }
  if (id === 'crows') { dirFrom(yaw, Math.max(.1, pitch), D); const r = makeRng(7); for (let i = 0; i < 6; i++) { const q = (i - 2.5) * .34, c = Math.cos(q), sn = Math.sin(q); s.orbs.push({ k: 'crows', sub: 1, home: 1, a, x: a.x, y: ey, z: a.z, vx: (D.x * c - D.z * sn) * 10, vy: 3.5 + r() * 3, vz: (D.x * sn + D.z * c) * 10, t: -i * .05, b: 0, real, id: a.id + ':c' + i, spin: i, dmg: 48, w: 'crows' }); } return []; }
  // the rest happens at a spot on the ground
  const reach = { smoke: 26, stasis: 24, mortar: 70 }[id]; let p = args && args.length ? args : null; if (!p) { if (reach) p = aimAt(s, a, yaw, pitch, reach); else if (id === 'sentry') { const sn = Math.sin(yaw), cs = Math.cos(yaw), h = W.bvh.ray(a.x, a.y + .8, a.z, -sn, 0, -cs, 1.9), d = h ? h.d - .5 : 1.4; if (d < .4) return false; p = [a.x - sn * d, floor(s, a.x - sn * d, a.y + 1, a.z - cs * d, 4), a.z - cs * d]; } else p = [a.x, floor(s, a.x, a.y + .5, a.z, 12), a.z]; } const [x, y, z] = p; e.x = x; e.y = y; e.z = z;
  if (id === 'smoke') zone(s, 'smoke', a, x, y, z, { r: 5.6, dur: A.dur }); else if (id === 'stasis') zone(s, 'stasis', a, x, y, z, { r: 6, dur: A.dur }); else if (id === 'medic') zone(s, 'heal', a, x, y, z, { r: 4.6, dur: A.dur }); else if (id === 'mortar') zone(s, 'mortar', a, x, y, z, { r: 6.5, dur: 3.2, real, n: 0, id2: a.id + Math.round(x) + ',' + Math.round(z) });
  else if (id === 'fireline') { const sn = Math.sin(yaw), cs = Math.cos(yaw), h = W.bvh.ray(x, y + .9, z, -sn, 0, -cs, 15.5), far = h ? h.d - .4 : 15; let gy = y; for (let d = 2.6; d < far; d += 2.5) { const X = x - sn * d, Z = z - cs * d; gy = floor(s, X, gy + 1.2, Z, 5); zone(s, 'fire', a, X, gy, Z, { r: 1.7, dur: A.dur, dps: 38, w: 'fireline', real }); } }
  else if (id === 'sentry') { for (const g of s.gear.filter(q => q.a === a && q.k === 'sentry')) if (g.real) remove(s, g, 0); place(s, a, 'sentry', x, y, z, yaw, a.id + ':' + (a.oid = (a.oid || 0) + 1), real); if (!real) s.gear[s.gear.length - 1].id = a.id + ':s'; else s.gear[s.gear.length - 1].id = a.id + ':s'; }
  else return undefined; return p;
}
/** Things abilities do to somebody's own movement, just before each step. */
export function moveFx(s, a, i, dt) {
  if (a.dive > 0) { a.dive += dt; if (a.dive > .42) { a.vy = Math.min(a.vy, -30); a.vx *= .96; a.vz *= .96; } if (a.ground && a.dive > .25 || a.dive > 3) { a.dive = 0; s.blast(a.x, a.y + .1, a.z, 5.6, 110, a, 'dive', a); s.net.push(['b', a.id, 'dive', r2(a.x), r2(a.y), r2(a.z), 5.6]); } }
  if (a.fly > 0 && !a.hook) { dirFrom(a.yaw, a.pitch, D); const f = Math.max(0, i.mz), k = 1 - Math.exp(-4 * dt), c = Math.cos(a.yaw), q = Math.sin(a.yaw), top = (s.W.env && s.W.env.navTop || 12) + 5; a.ground = false; a.coy = 0; a.vx += (D.x * 13 * f + c * i.mx * 8 - a.vx) * k; a.vz += (D.z * 13 * f - q * i.mx * 8 - a.vz) * k; a.vy += (Math.min(D.y * 13 * f + 1.6, (top - a.y) * 2) - a.vy) * k + 22 * dt; }
}
