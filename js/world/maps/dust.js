// "Sandstorm": a walled desert town. Written as one half and turned 180 degrees for the other team.
import { kit } from './kit.js';
import { U } from '../env.js';
import { makeRng, PI } from '../../util.js';

const C = { yellow: '#a38a4e', gold: '#8c7440', orange: '#94653a', cream: '#b59d78', sand: '#a88d62', white: '#b8a98c', stone: '#94815f', charcoal: '#2f2c29', steel: '#6f6b63', dark: '#3a352f', mint: '#6f7a63', teal: '#4a6a68', wood: '#6b4e31', plank: '#7b5f3d', leaf: '#5b6236', soil: '#4a3a28', blue: '#3f5a72', red: '#7d3a2c', violet: '#5e5650', navy: '#38404a' };
export const shots = [[[-40, 7.6, 26], [-22, 6.4, 25], [0, 1.4, 0], [6, 1.4, -6]], [[0, 2.2, -27], [0, 3.4, -10], [0, 1.6, 6], [-4, 1.6, 12]], [[30, 5.4, -4], [12, 4.2, -1], [-12, 1.6, 2], [-20, 1.6, 0]], [[-29, 2.2, -21], [-10, 2.6, -24], [16, 1.5, -20], [16, 1.5, -20]]];

export function build(M, out) {
  const rng = makeRng(311), K = kit(M, rng, C, out), { P, wall, frame, crate, barrel, pallet, awning, ac, cable, bags, atY, rock, stairs, tyre, wreck, light, arch, palm, rubble, table, chair, shelf, rail } = K;
  const mud = { m: 'plaster', c: C.cream, lm: 5, edge: 0 }, clay = { m: 'plaster', c: C.sand, lm: 5, edge: 0 }, blk = { m: 'block', c: '#b7a27a', lm: 5, edge: 0 }, floor = { m: 'paver', c: '#8f7a58', edge: 0 };
  M.box(-46, -3, -32, 46, 0, 32, { m: 'dirt', c: '#b0925f', edge: 0, lm: 4 });
  // the square in the middle: a dry stone well and four palms
  M.box(-7.5, 0, -7.5, 7.5, 0.03, 7.5, { m: 'paver', c: '#a48c63', edge: 0, solid: false }); M.cyl(0, 0, 0, 1.55, 0.85, { m: 'block', c: '#a8946e', seg: 16, edge: 0 }); M.cyl(0, 0.85, 0, 1.7, 0.12, { m: 'plaster', c: C.white, seg: 16, edge: 0 }); M.cyl(0, 0.965, 0, 1.25, 0.02, { m: 'dirt', c: '#3a2f22', seg: 16, edge: 0, solid: false });
  for (const s of [-1, 1]) M.box(s * 1.35 - 0.09, 0.9, -0.09, s * 1.35 + 0.09, 2.9, 0.09, { m: 'bark', c: C.wood, lm: 3, solid: false }); M.cyl(-1.7, 2.8, 0, 0.09, 3.4, { axis: 'x', m: 'bark', c: C.wood, seg: 8, solid: false, lm: 3, edge: 0 }); M.cyl(0.05, 1.3, 0, 0.014, 1.5, { m: 'fabric', c: '#8b7a58', seg: 5, solid: false, lm: 0 }); M.cyl(0.05, 1.05, 0, 0.16, 0.28, { m: 'wood', c: C.wood, seg: 10, solid: false, lm: 2, edge: 0 });
  // skyline outside the walls
  for (let i = 0; i < 34; i++) { const a = i / 34 * PI * 2 + rng.range(-0.05, 0.05), r = rng.range(1.35, 1.95), x = Math.cos(a) * 46 * r, z = Math.sin(a) * 34 * r, w = rng.range(4, 9), d = rng.range(4, 9), h = rng.range(5, 12); M.box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, { m: 'plaster', c: K.shadeC(C.sand, rng.range(0.8, 1.1)), solid: false, lm: 1, edge: 0 }); if (rng() < 0.4) M.box(x - w / 4, h, z - d / 4, x + w / 8, h + 1.7, z + d / 5, { m: 'plaster', c: C.cream, solid: false, lm: 1, edge: 0 }); }
  for (const [x, z] of [[-30, -58], [38, 52]]) { M.cyl(x, 0, z, 1.7, 17, { r2: 1.3, m: 'plaster', c: C.white, seg: 14, solid: false, lm: 1, edge: 0 }); M.cyl(x, 17, z, 2.0, 0.5, { m: 'plaster', c: C.cream, seg: 14, solid: false, lm: 1, edge: 0 }); M.cyl(x, 17.5, z, 1.0, 3.2, { m: 'plaster', c: C.white, seg: 14, solid: false, lm: 1, edge: 0 }); M.cyl(x, 20.7, z, 1.2, 2.4, { r2: 0.05, m: 'metal', c: C.teal, seg: 14, solid: false, lm: 1, edge: 0 }); }

  /** Roof beams poking out of a wall. */
  const vigas = (ax, a0, a1, c, dir, y) => { for (let a = a0 + 0.5; a < a1; a += 0.95) ax === 'x' ? M.cyl(a, y, dir > 0 ? c : c - 0.38, 0.075, 0.38, { axis: 'z', m: 'bark', c: C.wood, seg: 7, solid: false, lm: 1, edge: 0 }) : M.cyl(dir > 0 ? c : c - 0.38, y, a, 0.075, 0.38, { axis: 'x', m: 'bark', c: C.wood, seg: 7, solid: false, lm: 1, edge: 0 }); };
  const shutter = (ax, a0, a1, c, dir, y0, y1, col) => { const w = (a1 - a0) / 2 + 0.05, f = { m: 'wood', c: col, solid: false, lm: 3 }, t = 0.05 * dir; for (const s of [-1, 1]) { const e = s < 0 ? a0 - w : a1, q = [c, c + t].sort((p, r) => p - r); ax === 'x' ? M.box(e, y0, q[0], e + w, y1, q[1], f) : M.box(q[0], y0, e, q[1], y1, e + w, f); } };

  M.both(side => {
    const T = side ? { c: C.red, n: 'red' } : { c: C.blue, n: 'blue' };
    // ---- outer walls of the town
    M.box(-46, 0, -32, -44, 7.4, 32, blk); M.box(-46, 0, -32, 0, 6.6, -30, clay); M.box(-46, 0, 30, 0, 7.0, 32, mud);
    for (let z = -28; z <= 28; z += 8) M.box(-44, 0, z - 0.6, -43.4, 7.9, z + 0.6, blk); for (let x = -40; x < 0; x += 8) { M.box(x - 0.5, 0, -30, x + 0.5, 7.0, -29.55, blk); M.box(x - 0.5, 0, 29.55, x + 0.5, 7.4, 30, blk); }
    for (let x = -43; x < 0; x += 1.7) { M.box(x, 6.6, -30.5, x + 0.9, 7.15, -30, { ...clay, solid: false, lm: 2 }); M.box(x, 7.0, 30, x + 0.9, 7.55, 30.5, { ...mud, solid: false, lm: 2 }); }
    // ---- team compound: gatehouse wall with three ways out
    wall('z', -30, 30, -32.8, -32, 0, 4.6, [[-25, -20, 0, 3.8], [-3, 3, 0, 4.0], [17, 20.6, 0, 3.0]], blk);
    arch('z', -25, -20, -32.8, -32, 2.2, 3.8, blk); arch('z', -3, 3, -32.8, -32, 2.2, 4.0, blk); arch('z', 17, 20.6, -32.8, -32, 1.7, 3.0, blk);
    for (let z = -29.4; z < 30; z += 1.6) if (Math.abs(z) > 0) M.box(-32.85, 4.6, z, -31.95, 5.1, z + 0.85, { ...blk, lm: 2 });
    M.decal(T.n, [-31.98, 4.3, 0], [1, 0, 0], 2.8, 0.7); M.decal('siteA', [-31.98, 2.0, -12], [1, 0, 0], 1.6, 1.6);
    M.cyl(-39, 0, 0, 2.4, 0.18, { m: 'block', c: '#a8946e', seg: 18, edge: 0 }); out.flags.push({ ...P(-39, 0.18, 0), team: side });
    crate(-36.2, 0, -14.5, 1.5, 0.1); crate(-36.0, 0, -12.8, 1.2, -0.2); crate(-36.3, 1.5, -14.3, 1.0, 0.4); crate(-37, 0, 12, 1.5, 0.2); barrel(-35, 0, 13.2, T.c); barrel(-35.7, 0, 14.0, C.steel); pallet(-41.5, 0, -8, 0.3); pallet(-41.5, 0.14, -8, 0.36);
    for (const [z, l] of [[-9, 3.2], [9, 3.2]]) awning(-1.6, 1.6, 0, 0, 0, 0, C.white); // placeholder keeps the random sequence stable
    M.at(-44, 0, 22, PI / 2, () => { awning(-2.4, 2.4, 3.0, 0, 2.4, 6, T.c, C.cream); }); M.at(-44, 0, -20, PI / 2, () => { awning(-2.4, 2.4, 3.0, 0, 2.4, 6, C.orange, C.cream); }); table(-42.8, 0, 22, 1.0, 3.2); table(-42.8, 0, -20, 1.0, 3.0);
    palm(-41.6, 27, 5.4); palm(-41.4, -27, 6.0); bags(-36.4, 4.6, -33.6, 4.6, 1.05); bags(-36.4, -4.6, -33.6, -4.6, 1.05);

    // ---- "Long": the open northern street, two-storey house on its south side (house A)
    { const y1 = U, y2 = 5.9, x0 = -28, x1 = -9, z0 = -14, z1 = -5.4, t = 0.42;
      wall('x', x0, x1, z0, z0 + t, 0, y2, [[-24.4, -22.8, 0, 2.3], [-19.6, -18.0, 1.0, 2.15], [-14.6, -13.0, 0, 2.3], [-25, -23.2, y1 + 0.95, y1 + 2.1], [-19.9, -18.1, y1 + 0.95, y1 + 2.1], [-13.6, -11.8, y1 + 0.95, y1 + 2.1]], mud);
      wall('x', x0, x1, z1 - t, z1, 0, y2, [[-26, -24.4, 1.0, 2.15], [-20.4, -18.8, 0, 2.3], [-12.6, -11, 1.0, 2.15], [-24.6, -22.8, y1 + 0.95, y1 + 2.1], [-16.5, -14.5, y1, y1 + 2.3]], mud);
      wall('z', z0 + t, z1 - t, x0, x0 + t, 0, y2, [[-10.8, -9.2, 0, 2.3], [-10.9, -9.1, y1 + 0.95, y1 + 2.1]], clay); wall('z', z0 + t, z1 - t, x1 - t, x1, 0, y2, [[-10.4, -8.8, 0, 2.3], [-11, -9.2, y1 + 0.95, y1 + 2.1]], clay);
      M.box(x0 + t, 0, z0 + t, x1 - t, 0.05, z1 - t, floor);
      wall('z', z0 + t, z1 - t, -21.9, -21.6, 0.05, y1 - 0.25, [[-9.2, -7.4, 0, 2.3]], clay);
      M.box(x0 + t, y1 - 0.25, z0 + t, -18, y1, z1 - t, { m: 'wood', c: '#7c6647', edge: 0 }); M.box(-18, y1 - 0.25, z0 + t, -12.6, y1, -7.6, { m: 'wood', c: '#7c6647', edge: 0 }); M.box(-12.6, y1 - 0.25, z0 + t, x1 - t, y1, z1 - t, { m: 'wood', c: '#7c6647', edge: 0 });
      stairs(-18, 0.05, -7.55, -12.7, y1, z1 - t, '+x', { m: 'plaster', c: C.cream }); rail(-17.9, -7.7, -12.7, -7.7, y1, C.wood); rail(-18.06, -7.6, -18.06, -5.9, y1, C.wood);
      M.box(x0, y2, z0, x1, y2 + 0.25, z1, { ...mud, lm: 3 }); for (const [a, b, c, d] of [[x0, z0, x1, z0 + 0.3], [x0, z1 - 0.3, x1, z1], [x0, z0, x0 + 0.3, z1], [x1 - 0.3, z0, x1, z1]]) M.box(a, y2 + 0.25, b, c, y2 + 0.75, d, { ...mud, lm: 3 });
      vigas('x', x0, x1, z0, -1, y1 - 0.2); vigas('x', x0, x1, z0, -1, y2 - 0.15); vigas('x', x0, x1, z1, 1, y2 - 0.15);
      for (const [a, b] of [[-25, -23.2], [-19.9, -18.1], [-13.6, -11.8]]) { frame('x', a, b, z0, z0 + t, y1 + 0.95, y1 + 2.1, C.wood, { t: 0.1, out: 0.03 }); shutter('x', a, b, z0, -1, y1 + 0.95, y1 + 2.1, rng.pick([C.teal, '#5c6b57', '#6d4b33'])); }
      for (const [a, b] of [[-24.4, -22.8], [-14.6, -13.0]]) frame('x', a, b, z0, z0 + t, 0, 2.3, C.wood, { t: 0.13, out: 0.03 }); frame('x', -20.4, -18.8, z1 - t, z1, 0, 2.3, C.wood, { t: 0.13, out: 0.03 }); frame('z', -10.4, -8.8, x1 - t, x1, 0, 2.3, C.wood, { t: 0.13, out: 0.03 }); frame('z', -10.8, -9.2, x0, x0 + t, 0, 2.3, C.wood, { t: 0.13, out: 0.03 });
      M.box(-17.2, y1 - 0.14, z1, -13.8, y1, z1 + 1.5, { m: 'wood', c: C.wood, edge: 0 }); rail(-17.15, z1 + 1.45, -13.85, z1 + 1.45, y1, C.wood); rail(-17.15, z1 + 0.05, -17.15, z1 + 1.45, y1, C.wood); rail(-13.85, z1 + 0.05, -13.85, z1 + 1.45, y1, C.wood); for (const x of [-17, -14]) M.cyl(x, 0, z1 + 1.35, 0.09, y1 - 0.14, { m: 'bark', c: C.wood, seg: 8, lm: 2, edge: 0 });
      light(-25, y1 - 0.32, -10, '#ffc98a', 7); light(-15, y1 - 0.32, -10.6, '#ffc98a', 7); light(-22, y2 - 0.2, -10, '#ffc98a', 7); light(-12, y2 - 0.2, -11, '#ffc98a', 6);
      table(-25.4, 0.05, -12.2, 1.6, 0.9); chair(-25.6, 0.05, -11.2, 3.3); chair(-24.3, 0.05, -12.3, -1.7); shelf(-27.3, 0.05, -7.4, PI / 2, 1.8, 2.0); crate(-11, 0.05, -12.6, 1.05, 0.2); crate(-10.4, 0.05, -6.9, 0.9, 0.1); table(-20.4, y1, -12.6, 1.9, 0.9); shelf(-9.7, y1, -7, -PI / 2, 1.6, 1.9); bags(-23.0, -13.0, -21.2, -13.0, 0); atY(y1, () => bags(-24.7, -13.2, -23.4, -13.2, 0.63)); crate(-27, y1, -12.6, 1.0, 0.3);
      ac(-27, 4.2, z0, [0, -1]); ac(-9, 3.9, -7, [1, 0]); M.decal('poster1', [-16.4, 1.6, z0], [0, 0, -1], 0.9, 1.25); }
    // cover along Long
    wreck(-20.5, -20.8, 0.5); crate(-27.5, 0, -28.2, 1.6, 0.05); crate(-25.8, 0, -28.4, 1.3, 0.3); crate(-27.4, 1.6, -28.3, 1.0, -0.2); bags(-14.2, -27.2, -10.8, -27.2, 1.05); bags(-10.8, -27.2, -10.8, -24.8, 1.05); barrel(-29.6, 0, -15, C.steel); barrel(-29.0, 0, -15.8, C.red); M.box(-9.5, 0, -19.2, -5.2, 1.25, -18.6, blk); rubble(-9.4, 0, -19.9, 1.3, 12, C.sand, 'block'); tyre(-14, 0, -16.2); tyre(-14.1, 0.24, -16.1); tyre(-13.2, 0, -15.7, 0.4); palm(-31, -28.4, 5.2); rock(-6.2, 0, -28.6, 0.8, '#a18a63');
    cable([-28, 5.6, -14], [-20, 6.4, -30], 0.7); cable([-9, 5.6, -13], [8, 5.2, -23], 1.0); cable([-9.5, 5.4, -6], [-6, 3.6, 8.5], 0.6);

    // ---- mid: market stalls between the compound and the square
    for (const [x, z, ry, c] of [[-26, 1.6, 0, C.red], [-21, 1.9, 0, C.teal], [-15.6, -2.2, PI, C.orange]]) M.at(x, 0, z, ry, () => { for (const s of [-1, 1]) for (const d of [-0.8, 0.9]) M.cyl(s * 1.5, 0, d, 0.05, d < 0 ? 2.5 : 2.1, { m: 'bark', c: C.wood, seg: 6, lm: 1, edge: 0, solid: false }); M.poly([[-1.65, 2.55, -0.95], [-1.65, 2.1, 1.05], [1.65, 2.1, 1.05], [1.65, 2.55, -0.95]], { m: 'fabric', c, double: 1, sss: 0.7, lm: 3 }); table(0, 0, 0, 2.8, 1.2, 0.86); for (let i = 0; i < 5; i++) M.box(-1.25 + i * 0.52, 0.86, -0.4, -0.85 + i * 0.52, 1.04, 0.4, { m: 'wood', c: rng.pick(['#8a6a3a', '#7a4a2c', '#5d6b3a', '#94773f']), solid: false, lm: 1 }); });
    bags(-11, 2.6, -8.6, 2.6, 1.05); crate(-29.6, 0, 4.4, 1.2, 0.2); palm(-6.4, 6.4, 5.8); palm(-6.6, -7.4, 5.0); M.box(-6.2, 0, 2.6, -5.6, 0.5, 5.6, blk); wreck(-5.0, -10.9, -0.2, '#4a4038');

    // ---- "Tunnels": low covered rooms on the south side (house B), walkable roof
    { const h = 3.1, x0 = -28, x1 = -6, z0 = 8.4, z1 = 23, t = 0.42;
      wall('x', x0, x1, z0, z0 + t, 0, h, [[-25.6, -23.8, 0, 2.3], [-18.4, -16.8, 1.05, 2.1], [-11.6, -10, 0, 2.3]], clay); wall('x', x0, x1, z1 - t, z1, 0, h, [[-23, -21.2, 0, 2.3], [-16, -14.4, 1.05, 2.1], [-10, -8.2, 0, 2.3]], mud);
      wall('z', z0 + t, z1 - t, x0, x0 + t, 0, h, [[13.6, 15.4, 0, 2.3]], mud); wall('z', z0 + t, z1 - t, x1 - t, x1, 0, h, [[11, 12.8, 0, 2.3], [17.4, 19, 1.05, 2.1]], mud);
      M.box(x0 + t, 0, z0 + t, x1 - t, 0.05, z1 - t, floor); M.box(x0, h, z0, x1, h + 0.3, z1, { ...clay, lm: 4 });
      wall('x', x0 + t, -19.6, 16.6, 16.95, 0.05, h, [[-24, -22.2, 0, 2.3]], clay); wall('z', z0 + t, 16.95, -19.95, -19.6, 0.05, h, [[13.2, 15, 0, 2.3]], clay); wall('z', 12.4, z1 - t, -13.4, -13.05, 0.05, h, [[17.8, 19.6, 0, 2.3]], clay); wall('x', -13.05, x1 - t, 15.2, 15.55, 0.05, h, [[-9, -7.2, 0, 2.3]], clay);
      for (const [a, b] of [[x0, z0], [x0, z1 - 0.3]]) M.box(a, h + 0.3, b, x1, h + 0.95, b + 0.3, { ...clay, lm: 3 }); M.box(x1 - 0.3, h + 0.3, z0, x1, h + 0.95, z1, { ...clay, lm: 3 });
      stairs(-33 + 1.0, 0, 20.9, x0, h + 0.3, 23, '+x', { m: 'block', c: '#a8946e' }); wall('z', z0, 20.8, x0, x0 + 0.3, h + 0.3, h + 0.95, [], clay);
      vigas('x', x0, x1, z0, -1, h - 0.2); vigas('x', x0, x1, z1, 1, h - 0.2);
      for (const [x, z] of [[-24, 12.5], [-23.5, 19.6], [-16.5, 13], [-16.5, 20], [-9.6, 12], [-9.4, 19.5]]) light(x, h - 0.2, z, '#ffbf7a', 7);
      crate(-26.4, 0.05, 10.2, 1.2, 0.1); crate(-21.3, 0.05, 10.0, 1.0, 0.5); barrel(-26.8, 0.05, 21.6, C.steel); barrel(-26.1, 0.05, 21.9, C.red); shelf(-14.0, 0.05, 21.4, -PI / 2, 1.8, 1.9); table(-16.6, 0.05, 16.4, 1.7, 0.9); chair(-16.2, 0.05, 15.5, 0.2); pallet(-8.3, 0.05, 21.6, 0.2); crate(-8.3, 0.19, 21.6, 0.9, 0.3); shelf(-7.0, 0.05, 9.9, -PI / 2, 1.4, 1.9); bags(-12.2, 10.3, -10.9, 10.3, 0); M.decal('siteB', [-19.58, 2.0, 11], [1, 0, 0], 1.1, 1.1);
      atY(h + 0.3, () => { bags(-20, 15.4, -17.2, 15.4, 1.05); bags(-10.4, 18.4, -10.4, 20.8, 1.05); }); crate(-25, h + 0.3, 12, 1.4, 0.2); crate(-13, h + 0.3, 11.2, 1.2, 0.4); M.cyl(-23.6, h + 0.3, 19.6, 0.85, 1.9, { m: 'metal', c: '#7d7568', seg: 16, edge: 0 }); ac(-12, h + 0.32, 21.8, [0, -1]); table(-22.6, h + 0.3, 11, 1.0, 1.6); }
    // alley behind the tunnels
    crate(-25.6, 0, 28.4, 1.5, 0.1); crate(-24, 0, 28.6, 1.1, 0.4); barrel(-18, 0, 28.8, C.steel); barrel(-17.3, 0, 28.9, C.steel); barrel(-17.7, 0, 28.1, C.orange); bags(-12.6, 26.8, -10, 26.8, 1.05); M.at(-14.6, 0, 30, PI, () => awning(-1.6, 1.6, 2.8, 0, 1.8, 4, C.teal, C.cream)); palm(-4.6, 28, 5.6); cable([-28, 3.4, 23], [-24, 6.6, 30], 0.4); cable([-6, 3.6, 22], [6, 5.4, 26], 0.7); rubble(-4.4, 0, 22.4, 1.6, 14, C.sand, 'block'); M.box(-4.2, 0, 16.4, -3.6, 1.2, 20.4, blk); crate(-3.4, 0, 12.2, 1.3, 0.2);
    // ---- where people appear
    const face = side ? PI / 2 : -PI / 2; for (const z of [-26, -21, -16, -9, 9, 15, 20, 26]) out.spawns[side].push({ ...P(-40.4, 0, z), yaw: face });
    for (const [x, y, z, a] of [[-38, 0, -23, -1.5], [-38, 0, 18, -1.5], [-26, 0, -25, -1.5], [-12, 0, -22, -1.2], [-25, 0.05, -11, -1.5], [-24, U, -8, 0], [-11, U, -12.4, 2.2], [-22, 0, 4, -1.5], [-26, 0.05, 14.4, -1.5], [-16, 0.05, 11, 3], [-9, 0.05, 20, 0.6], [-22, 3.4, 13.8, 0], [-21, 0, 26.6, -1.5], [-2, 0, 25, 0.2]]) out.ffa.push({ ...P(x, y, z), yaw: a + (side ? PI : 0) });
  });
}
