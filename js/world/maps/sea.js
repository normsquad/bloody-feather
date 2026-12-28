// "Widow's Reach": the open sea in a storm. One warship is built here around the middle of the map; the rules at sea sail six
// of them, and the picture draws them where they are. The rocks further out stand still.
import { kit } from './kit.js';
import { SHIP as S, hw, ROCKS } from '../ship.js';
import { makeRng, PI } from '../../util.js';

const C = { oak: '#4f3826', tar: '#241d18', deck: '#8a6f4e', pale: '#7d6343', rib: '#3a2a1c', gold: '#9c7a34', iron: '#34373a', rope: '#7a684a', sail: '#cfc6b2', dark: '#25211d', steel: '#6d7072', wood: '#5a4330', plank: '#6d553c', copper: '#3d5a4c' };
export const shots = [[[-40, 12, 50], [-20, 9, 30], [0, 4, 0], [0, 4, -6]], [[46, 6, 10], [30, 8, -26], [0, 5, 0], [0, 6, 0]]];

export function build(M, out) {
  const rng = makeRng(91), K = kit(M, rng, C, out), { wall, barrel, P } = K, D = S.DECK, Q = S.QUARTER, F = S.FORE, lerp = (a, b, t) => a + (b - a) * t;
  const oak = { m: 'wood', c: C.oak, lm: 5 }, trim = { m: 'wood', c: C.rib, lm: 2, edge: 0 }, iron = { m: 'metal', c: C.iron, lm: 2, edge: 0, solid: false }, rope = { m: 'fabric', c: C.rope, lm: 0, edge: 0, solid: false };
  const beam = (a, b, r = .03, o = rope) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), hz = Math.hypot(dx, dz); M.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(-dz, dx), () => M.obox([0, 0, 0], [L / 2, r, r], { ...o, rz: Math.atan2(dy, hz) })); };

  // ---- hull: bands from the keel to the rail, each a smooth sheet on either side
  const belly = y => y > -.2 ? 1 + .03 * Math.exp(-(((y - .7) / .8) ** 2)) : 1 - .74 * ((-.2 - y) / 2.4) ** 2;
  const side = (s, z0, z1, y0, y1, inset, o, n = 14, m = 1) => M.sheet((u, v) => { const z = lerp(z0, z1, u), y = lerp(y0, y1, v); return [s * Math.max(.05, hw(z) * belly(y) - inset), y, z]; }, n, m, { ...oak, flip: s < 0 !== o.inner > 0, ...o });
  for (const s of [-1, 1]) {
    side(s, 15, -15.1, -2.6, -.1, 0, { c: C.copper, solid: true, lm: 1 }, 14, 3); side(s, 15, -15.1, -.1, 1.3, 0, { solid: true, lm: 2 }, 16, 2); side(s, 15, -15.1, 1.3, 1.78, 0, { m: 'plaster', c: '#b9b3a6', sss: .05, solid: true, lm: 2 }, 16); side(s, 15, -15.1, 1.78, 2.55, 0, { solid: true, lm: 2 }, 16);
    for (const [y, h] of [[1.22, .1], [1.78, .09]]) M.sheet((u, v) => { const z = lerp(15, -15.1, u); return [s * (hw(z) * belly(y) + .07), y + h * v, z]; }, 16, 1, { ...trim, c: C.gold, flip: s < 0, solid: false, lm: 1 });
  }
  /** A length of bulwark: outside, inside, the cap along the top and the ends of the planks. */
  const bul = (s, z0, z1, y0, y1, floor, ends = 3, n = 1) => {
    side(s, z0, z1, y0, y1, 0, { solid: true, lm: 2 }, n); side(s, z0, z1, floor, y1, .2, { inner: 1, solid: true, c: C.pale, lm: 3 }, n);
    M.sheet((u, v) => { const z = lerp(z0, z1, u), w = hw(z) * belly(y1); return [s * lerp(w - .26, w + .08, v), y1, z]; }, n, 1, { ...trim, flip: s < 0, solid: true, lm: 2, c: C.rib }); for (const [k, z] of [[1, z0], [2, z1]]) if (ends & k) { const w = hw(z); M.box(s * (w - .2), y0, z - .01, s * w, y1, z + .01, { ...trim, solid: false }); }
  };
  for (const s of [-1, 1]) {
    // gun deck: open ports for the guns, planking between them
    const cut = [S.AFT, ...S.guns.slice().reverse().flatMap(z => [z + .55, z - .55]), S.BOW]; for (let i = 0; i < cut.length; i += 2) bul(s, cut[i], cut[i + 1], 2.55, D + S.RAIL, D, 3, cut[i + 1] < -5 ? 4 : 1); side(s, S.AFT, S.BOW, D, 2.55, .2, { inner: 1, solid: true, c: C.pale, lm: 2 }, 6);
    for (const z of S.guns) M.sheet((u, v) => { const q = lerp(z + .55, z - .55, u), w = hw(q); return [s * lerp(w - .22, w + .02, v), 2.55, q]; }, 2, 1, { ...trim, flip: s < 0, solid: true });
    bul(s, 15, S.AFT, 2.55, Q + S.RAIL, Q, 2, 6); bul(s, S.BOW, -15.1, 2.55, F + S.RAIL, F, 1, 8); side(s, 14.85, S.AFT + .1, D, Q - .2, .2, { inner: 1, solid: true, c: C.pale, lm: 3 }, 5);
    // side ladder and the platforms the rigging is tied to
    for (let i = 0; i < 7; i++) M.box(s * 3.98, .1 + i * .36, 4.7, s * 4.14, .18 + i * .36, 5.5, { ...trim, c: C.pale }); for (const [z] of S.masts.slice(0, 2)) { const w = hw(z); M.box(s * (w - .1), D + (z < S.BOW ? 1.6 : .5), z - 1.7, s * (w + .34), D + (z < S.BOW ? 1.7 : .6), z + 1.7, { ...trim, solid: false }); }
  }

  // ---- decks. u runs across, v towards the bow, so the boards face up
  const deck = (z0, z1, y, o = {}, n = 8) => M.sheet((u, v) => { const z = lerp(z0, z1, v), w = hw(z) - .12; return [lerp(-w, w, u), y, z]; }, 1, n, { m: 'wood', c: C.deck, solid: true, lm: 8, ...o });
  deck(14.9, S.BOW, D, {}, 10); deck(15, S.AFT, Q, {}, 6); deck(S.BOW, -15.05, F, {}, 10); deck(14.9, S.AFT + .15, Q - .2, { flip: 1, c: C.pale, lm: 3 }, 4); for (let z = 8.4; z < 14.6; z += 1.5) M.box(-hw(z) + .2, Q - .38, z - .09, hw(z) - .2, Q - .2, z + .09, { ...trim, solid: false });
  M.box(-3.75, Q - .2, S.AFT - .12, 3.75, Q, S.AFT + .02, { ...trim, c: C.gold }); M.box(-hw(S.BOW) + .1, D, S.BOW - .14, hw(S.BOW) - .1, F, S.BOW, { ...oak, c: C.pale, faces: 'Z' }); M.box(-3.7, F - .14, S.BOW - .02, 3.7, F + .02, S.BOW + .1, { ...trim, c: C.gold, solid: false });
  // stem, keel, bowsprit and a figurehead: a bird of prey in gilt wood
  M.box(-.16, -2.7, -15.35, .16, F + 1.1, -14.95, { ...trim, c: C.tar }); M.box(-.2, -3.0, -15, .2, -2.5, 15, { ...trim, c: C.tar, solid: false }); beam([0, F + .5, -13.6], [0, F + 3.3, -21.4], .15, { ...trim, c: C.rib, solid: false });
  M.at(0, F - .2, -15.5, 0, () => { const g = { m: 'metal', c: '#b08a3a', lm: 2, solid: false, edge: 0 }; M.obox([0, 0, 0], [.22, .5, .3], { ...g, rx: -.5 }); M.obox([0, .62, -.42], [.17, .24, .25], { ...g, rx: -.2 }); M.obox([0, .56, -.78], [.07, .08, .2], { ...g, c: '#5a4a2a', rx: .35 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) M.obox([s * (.3 + i * .12), .05 - i * .1, .3 + i * .22], [.05, .34 - i * .05, .5], { ...g, ry: s * -.28, rx: -.6 }); });

  // ---- cabin under the quarterdeck, and the great stern with its lit windows
  wall('x', -3.85, 3.85, S.AFT, S.AFT + .15, D, Q - .2, [[-.78, .78, D, D + 1.98]], { ...oak, c: '#5d4530', lm: 4 }); K.frame('x', -.78, .78, S.AFT, S.AFT + .15, D, D + 1.98, C.gold, { sill: false, t: .1 });
  for (const s of [-1, 1]) { M.box(s * 1.35, D + .85, S.AFT - .03, s * 2.35, D + 1.6, S.AFT, { m: 'metal', e: '#ff9a3c', ei: 1.5, solid: false, lm: 0, edge: 0 }); for (const k of [0, .5, 1]) M.box(s * lerp(1.33, 2.37, k) - .03, D + .8, S.AFT - .06, s * lerp(1.33, 2.37, k) + .03, D + 1.65, S.AFT, trim); for (const y of [D + .82, D + 1.21, D + 1.6]) M.box(s * 1.33, y - .03, S.AFT - .06, s * 2.37, y + .03, S.AFT, { ...trim, solid: false }); }
  M.box(-hw(15), -.4, 14.85, hw(15), Q + S.RAIL, 15.02, { ...oak, c: '#553d29', lm: 4 }); M.box(-hw(15) - .12, Q + S.RAIL, 14.75, hw(15) + .12, Q + S.RAIL + .12, 15.14, { ...trim, c: C.gold }); for (const [y, h] of [[D - .1, .14], [D + 1.72, .14], [1.25, .1]]) M.box(-hw(15) - .06, y, 15, hw(15) + .06, y + h, 15.14, { ...trim, c: C.gold, solid: false });
  for (let i = 0; i < 5; i++) { const x = -2.4 + i * 1.2; M.box(x - .42, D + .45, 15.0, x + .42, D + 1.5, 15.05, { m: 'metal', e: '#ff9a3c', ei: 1.9, solid: false, lm: 0, edge: 0 }); for (const k of [-.42, 0, .42]) M.box(x + k - .03, D + .4, 15, x + k + .03, D + 1.55, 15.1, trim); for (const y of [D + .42, D + .97, D + 1.5]) M.box(x - .45, y - .03, 15, x + .45, y + .03, 15.1, trim); }
  M.decal('jolly', [0, Q + .28, 15.03], [0, 0, 1], 1.5, 1.5); for (const s of [-1, 0, 1]) { M.cyl(s * 2.7, Q + 1.14, 14.95, .05, .5, { ...iron, seg: 6 }); M.box(s * 2.7 - .15, Q + 1.62, 14.8, s * 2.7 + .15, Q + 2.02, 15.1, { m: 'metal', e: '#ffb45a', ei: 5, solid: false, lm: 0, edge: 0 }); M.cyl(s * 2.7, Q + 2.02, 14.95, .24, .2, { ...iron, r2: .03, seg: 6 }); }
  M.box(-1.1, D, 13.6, 1.1, D + .8, 14.6, { m: 'wood', c: '#5f4329', lm: 4 }); M.box(-2.9, D, 14.0, -1.5, D + 1.5, 14.8, { ...oak, c: '#4a3320' }); M.box(-.5, D + .8, 13.8, .3, D + .82, 14.3, { m: 'plaster', c: '#b5a27a', solid: false, lm: 0 }); barrel(2.5, D, 14.2, '#5a4028'); barrel(1.8, D, 14.4, '#4a3524'); out.lamps.push({ x: 0, y: Q - .5, z: 11, c: '#ffb064', k: 5 }, { x: 0, y: D + 1.6, z: 6.4, c: '#ffa850', k: 2.2 }, { x: 0, y: Q + 2.2, z: 14.4, c: '#ffb064', k: 4 }); M.box(-.12, Q - .62, 10.88, .12, Q - .36, 11.12, { m: 'metal', e: '#ffb45a', ei: 5, solid: false, lm: 0, edge: 0 });

  // ---- stairs up to the quarterdeck on both sides and to the forecastle in the middle
  const stair = (x0, x1, za, ya, zb, yb) => { const n = Math.round((yb - ya) / .23), d = (zb - za) / n, dir = zb > za ? '+z' : '-z'; M.ramp(x0, ya, Math.min(za, zb), x1, yb, Math.max(za, zb), dir, { ...oak, c: C.tar, lm: 1, edge: 0 }); for (let i = 0; i < n; i++) { const z = za + d * (i + .5), y = ya + (yb - ya) * (i + .5) / n; M.box(x0 - .02, y - .02, z - Math.abs(d) * .42, x1 + .02, y + .05, z + Math.abs(d) * .42, { m: 'wood', c: C.pale, lm: 2, solid: false, edge: 0 }); } };
  for (const s of [-1, 1]) stair(Math.min(s * 2.6, s * 3.78), Math.max(s * 2.6, s * 3.78), 3.95, D, S.AFT - .1, Q); stair(-.85, .85, -6.25, D, S.BOW + .05, F);
  /** Turned posts and a hand rail: stops feet, lets shots through. */
  const bal = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / .42)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); M.cyl(x, y, z, i % 4 ? .035 : .055, .92, { ...trim, c: C.pale, seg: 6, lm: 0, solid: false }); } const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(z0, z1), d = Math.max(z0, z1); M.box(a - .06, y + .92, c - .06, b + .06, y + 1.0, d + .06, { ...trim, solid: false }); M.box(a - .04, y, c - .04, b + .04, y + 1, d + .04, { clip: 1 }); };
  bal(-2.5, S.AFT + .08, 2.5, S.AFT + .08, Q); for (const s of [-1, 1]) bal(s * .98, S.BOW - .06, s * 3.5, S.BOW - .06, F);

  // ---- helm, masts, spars
  { const [x, y, z] = S.wheel; M.box(x - .16, Q, z - .3, x + .16, y, z - .05, { ...oak, c: C.rib }); M.box(x - .5, Q, z - .5, x + .5, Q + .08, z + .5, { ...trim, solid: false }); M.cyl(x, y, z - .1, .07, .2, { m: 'metal', c: C.iron, lm: 0, solid: false, edge: 0, axis: 'z', seg: 10 }); M.box(.75, Q, 9.2, 1.2, Q + .95, 9.65, { ...oak, c: C.rib }); M.box(.78, Q + .95, 9.23, 1.17, Q + 1.15, 9.62, { m: 'metal', c: C.gold, lm: 1, solid: false }); }
  const cloth = { m: 'fabric', c: C.sail, sss: .6, lm: 4, solid: false, double: 1 }, rag = (z, y0, y1, w0, w1, d, o = {}) => M.sheet((u, v) => { const k = 2 * u - 1, w = lerp(w0, w1, v) * (1 - .05 * Math.sin(PI * v)); return [k * w, lerp(y0 + .55 * (1 - k * k), y1, v), z - .3 - d * Math.sin(PI * (.16 + v * .84)) * (1 - .62 * k * k)]; }, 10, 7, { ...cloth, ...o });
  const spar = (z, y, w) => { M.cyl(-w, y, z - .28, .11, w * 2, { axis: 'x', ...trim, c: C.rib, seg: 8, solid: false, lm: 1 }); for (const s of [-1, 1]) { beam([s * w, y, z - .28], [0, y + 1.9, z], .018); for (let i = 1; i < 5; i++) M.box(s * w * i / 5 - .05, y - .15, z - .42, s * w * i / 5 + .05, y + .13, z - .14, { ...rope }); } };
  S.masts.forEach(([z, top], i) => { const y0 = i === 0 ? F : i === 1 ? D : Q; M.cyl(0, y0, z, .29, top - y0, { ...trim, c: '#5d452e', r2: .13, seg: 12, lm: 2 }); for (const y of [y0 + 1.2, y0 + 2.6, y0 + 4.4]) M.cyl(0, y, z, .31, .14, { ...iron, seg: 12 }); M.cyl(0, y0, z, .48, .2, { ...trim, c: C.tar, seg: 12 }); M.cyl(0, top, z, .16, .14, { ...trim, c: C.gold, seg: 8, solid: false }); });
  { const [f, m, b] = S.masts; rag(m[0], 7.7, 12.3, 5.3, 4.9, 1.5); spar(m[0], 12.45, 5.3); rag(m[0], 12.9, 16.9, 4.7, 3.3, 1.15); spar(m[0], 17.0, 3.6); rag(f[0], 8.3, 12.0, 4.5, 4.1, 1.25); spar(f[0], 12.15, 4.5); rag(f[0], 12.5, 15.3, 3.9, 2.8, .9); spar(f[0], 15.4, 3.1);
    M.decal('jolly', [0, 10.2, m[0] - 1.86], [0, .06, -1], 3.4, 3.4, { lm: 1 }); M.decal('jolly', [0, 10.2, m[0] - 1.72], [0, -.06, 1], 3.4, 3.4, { lm: 1 });
    // the driver on the mizzen, and a jib to the bowsprit
    M.sheet((u, v) => { const z = lerp(b[0] + .25, b[0] + lerp(5.2, 3.0, v), u); return [.75 * Math.sin(PI * u) * (1 - v * .5), lerp(Q + 2.9, lerp(10.6, 13.2, u), v), z]; }, 7, 6, cloth); beam([0, Q + 2.8, b[0]], [0, Q + 2.8, b[0] + 5.5], .1, { ...trim, solid: false }); beam([0, 10.7, b[0]], [0, 13.3, b[0] + 3.2], .08, { ...trim, solid: false });
    M.sheet((u, v) => { const w = (1 - v) * u, y = lerp(F + 2.9 + u * .7, 13.6, v), z = lerp(lerp(-20.4, -12.0, u), f[0] - .35, v); return [.55 * Math.sin(PI * Math.min(1, w * 1.2)), y, z]; }, 6, 7, cloth); beam([0, F + 3.2, -21.2], [0, 13.9, f[0]], .02); beam([0, 15.9, f[0]], [0, 18.0, m[0]], .02); beam([0, 17.4, m[0]], [0, 13.9, b[0]], .02);
    // flag at the top of the main mast
    M.sheet((u, v) => [.16 * Math.sin(u * 6 + .6) * u, 17.75 + v * .85 - u * .2, m[0] + .1 + u * 1.9], 6, 1, { ...cloth, sss: .9, lm: 1 }); }
  // shrouds with their ratlines
  for (const [z, top] of S.masts.slice(0, 2)) for (const s of [-1, 1]) { const w = hw(z) + .28, y0 = D + (z < S.BOW ? 1.7 : .6), yt = top - 4.6, at = (k, v) => [s * lerp(w, .22, v), lerp(y0, yt, v), z + lerp(k * 1.55, k * .12, v)]; for (const k of [-1, -.33, .33, 1]) beam(at(k, 0), at(k, 1), .02); for (let i = 1; i < 14; i++) { const v = i / 16; beam(at(-1, v), at(1, v), .012); } }

  // ---- on deck: the guns' carriages, the powder hatch, capstan, coils, shot
  for (const s of [-1, 1]) for (const z of S.guns) {
    const w = { m: 'wood', c: '#6a2f20', lm: 3, solid: false }, x = v => s * v; for (const k of [-.27, .27]) { M.box(Math.min(x(2.35), x(3.6)), D + .2, z + k - .07, Math.max(x(2.35), x(3.6)), D + .55, z + k + .07, w); M.box(Math.min(x(2.85), x(3.45)), D + .55, z + k - .07, Math.max(x(2.85), x(3.45)), D + .74, z + k + .07, w); for (const q of [2.55, 3.4]) M.cyl(x(q), D + .14, z + k * 1.35 - .05, .14, .1, { axis: 'z', ...trim, c: C.tar, seg: 10, solid: false }); }
    M.box(Math.min(x(2.4), x(3.55)), D + .16, z - .22, Math.max(x(2.4), x(3.55)), D + .28, z + .22, w); M.box(Math.min(x(2.3), x(3.72)), D, z - .42, Math.max(x(2.3), x(3.72)), D + .9, z + .42, { clip: 1 }); beam([x(2.4), D + .4, z + .33], [x(3.8), D + .55, z + .75], .02); beam([x(2.4), D + .4, z - .33], [x(3.8), D + .55, z - .75], .02);
    for (const [a, b, h] of [[0, 0, 0], [.17, 0, 0], [0, .17, 0], [.17, .17, 0], [.085, .085, .12]]) M.cyl(x(3.55 - a), D + h + .01, z + .72 + b, .075, .13, { ...iron, c: '#26282a', seg: 7, lm: 0 });
  }
  { const [x, , z] = S.hatch; M.box(x - .95, D, z - .85, x + .95, D + .3, z + .85, { ...oak, c: C.rib }); for (let i = 0; i < 8; i++) { M.box(x - .8, D + .3, z - .72 + i * .2, x + .8, D + .34, z - .65 + i * .2, { ...trim, c: C.pale, solid: false, lm: 0 }); M.box(x - .78 + i * .215, D + .3, z - .74, x - .71 + i * .215, D + .35, z + .74, { ...trim, c: C.pale, solid: false, lm: 0 }); } M.box(x - .72, D + .301, z - .68, x + .72, D + .31, z + .68, { m: 'metal', c: '#0c0a08', solid: false, lm: 0, edge: 0 }); barrel(x + .62, D + .3, z + .52, '#7a2418'); }
  M.cyl(0, D, -4.55, .42, .7, { ...trim, c: '#6a4c30', r2: .34, seg: 10, lm: 3 }); M.cyl(0, D + .7, -4.55, .46, .16, { ...trim, c: C.gold, seg: 10 }); for (let i = 0; i < 3; i++) beam([Math.cos(i * 1.05) * -1.1, D + .78, -4.55 + Math.sin(i * 1.05) * -1.1], [Math.cos(i * 1.05) * 1.1, D + .78, -4.55 + Math.sin(i * 1.05) * 1.1], .035, { ...trim, solid: false });
  for (const [x, z] of [[-1.15, 5.7], [1.2, 5.9], [.95, -2.35]]) barrel(x, z === 5.9 ? D : D, z, '#5d4329'); K.crate(-1.0, D, -2.5, .85, .2, '#6b5236'); K.crate(1.9, F, -9.7, .8, .3, '#6b5236'); K.crate(-2.1, F, -12.0, .8, -.2, '#6b5236'); K.crate(-2.6, Q, 13.7, .9, .15, '#6b5236'); K.crate(2.4, Q, 11.6, .8, -.3, '#6b5236');
  for (const [x, y, z, r] of [[-2.2, F, -9.5, .34], [1.0, F, -12.8, .3], [2.7, Q, 13.6, .36], [-1.5, Q, 7.7, .3], [3.2, D, -7.6, .3]]) for (let i = 0; i < 3; i++) M.cyl(x, y + i * .075, z, r - i * .03, .075, { ...rope, seg: 12, lm: 1 });
  // where the crew appears: in the cabin, or up on the forecastle when the cabin is full of strangers
  for (const [x, z] of [[-2.4, 8.4], [2.4, 8.4], [-2.2, 10.2], [2.2, 10.2], [-.9, 9.4], [.9, 9.4], [-1.1, 12], [1.1, 12], [-2.4, 12.3], [2.4, 12.3]]) out.spawns[0].push({ ...P(x, D + .02, z), yaw: 0 });
  for (const [x, z] of [[-1.2, -9.4], [1.0, -10.9], [-1.0, -11.6], [.4, -13.0], [2.2, -11.3], [-2.6, -10.7]]) out.spawns[1].push({ ...P(x, F + .02, z), yaw: PI }); for (const [x, z] of [[-1.7, 1], [1.7, 1], [-1.7, -5], [1.7, -5]]) out.ffa.push({ ...P(x, D + .02, z), yaw: 0 });

  // ---- rocks, a lighthouse that still burns, and what is left of the last ship that came this way
  ROCKS.forEach(([x, z, r, h], i) => {
    const q = makeRng(300 + i % 3 * 17), ph = Array.from({ length: 6 }, () => q() * 6.28), st = 1.5, n = Math.ceil(r * 2.7 / st), f = i < 3 ? 1 : -1;
    const H = (X, Z) => { const a = (X - x) * f, b = (Z - z) * f, d = Math.hypot(a, b) / r, rough = Math.sin(a * .62 + ph[0]) * Math.sin(b * .55 + ph[1]) * 1.5 + Math.sin(a * 1.3 + b * .7 + ph[2]) * .75 + Math.sin(b * 1.9 - a * .5 + ph[3]) * .45, cr = Math.max(0, 1 - Math.hypot(a - r * .25 * Math.cos(ph[4]), b - r * .25 * Math.sin(ph[4])) / (r * .7)); return -7 + (h * .62 + 7) * Math.max(0, 1 - d ** 2.2) + h * .55 * cr ** 1.4 + rough * Math.max(0, 1.15 - d) * 1.1; };
    M.field(x - n * st / 2, z - n * st / 2, n, n, st, H, (X, Z, y, s) => { const k = Math.max(0, Math.min(1, (y - 2.2) / 3)), t = .8 + .3 * Math.sin(X * .9) * Math.sin(Z * 1.1), g = s > .86 && y > 3.4 ? 1 : 0; return [lerp(.030, .125, k) * t * (g ? .8 : 1), lerp(.034, .122, k) * t * (g ? 1.05 : 1), lerp(.034, .112, k) * t * (g ? .62 : 1)]; }, { m: 'rock', lm: 2.4 });
    if (i % 3 === 1) { // lighthouse
      const y = H(x, z) - .8, w = { m: 'plaster', c: '#c9c3b4', lm: 2, edge: 0 }; M.cyl(x, y, z, 2.7, 1.6, { m: 'block', c: '#7d7a72', seg: 16, r2: 2.5, lm: 2 }); for (let k = 0; k < 5; k++) M.cyl(x, y + 1.6 + k * 2.4, z, 2.15 - k * .14, 2.4, { ...w, r2: 2.01 - k * .14, c: k % 2 ? '#8c2a20' : '#c9c3b4', seg: 18, caps: k === 4 ? undefined : false }); M.cyl(x, y + 13.6, z, 2.1, .25, { m: 'metal', c: C.iron, seg: 16, lm: 2, edge: 0, bottom: 1 }); M.cyl(x, y + 13.85, z, 1.0, 1.5, { m: 'metal', e: '#ffdf9a', ei: 11, seg: 12, lm: 0, edge: 0 }); for (let k = 0; k < 8; k++) M.cyl(x + Math.cos(k * PI / 4) * 1.25, y + 13.85, z + Math.sin(k * PI / 4) * 1.25, .05, 1.6, { ...iron, seg: 5 }); M.cyl(x, y + 15.4, z, 1.6, 1.2, { m: 'metal', c: '#6a241c', seg: 12, r2: .1, lm: 2, edge: 0, bottom: 1 }); M.box(x - .5, y + 1.2, z + 2.3 * f - .2, x + .5, y + 3.2, z + 2.3 * f + .2, { m: 'wood', c: '#33261a', lm: 2, solid: false });
    } else if (i % 3 === 2) M.at(x + 2.5 * f, H(x + 2.5 * f, z) - 1.2, z, .5 + i, () => { const o = { m: 'wood', c: '#3a2f24', lm: 1, edge: 0, solid: false }; beam([-5.5, .3, 0], [5.5, 1.2, 0], .26, o); for (let k = 0; k < 8; k++) { const a = -4.8 + k * 1.35, w = 2.1 - Math.abs(k - 3.5) * .2; for (const s of [-1, 1]) { if ((k * 7 + (s > 0 ? 3 : 0)) % 5 === 0) continue; beam([a, .5 + k * .1, 0], [a + .1, 1.5 + k * .1, s * w * .8], .12, o); beam([a + .1, 1.5 + k * .1, s * w * .8], [a + .3, 3.4 - (k % 3) * .7, s * w], .1, o); } } beam([1.2, 1, .3], [2.6, 7.6, 1.6], .19, o); });
  });
}
