// "Canal Yard": the first arena. The west half is written out once; the east half is the same thing turned 180 degrees,
// so neither team gets a better side. x runs west to east, z runs north to south, y is up. Units are metres.
import { kit } from './kit.js';
import { U, WATER_Y, CANAL_Y } from '../env.js';
import { makeRng, PI } from '../../util.js';

const C = {
  yellow: '#a8904e', gold: '#8c7440', orange: '#8a5a38', cream: '#9c9588', sand: '#8d867a', white: '#b0aea8', stone: '#87837b',
  charcoal: '#2c2e33', steel: '#6d737d', dark: '#33373e', mint: '#66776e', teal: '#3b5660', wood: '#6f5236', plank: '#7d6244',
  leaf: '#4c5c34', soil: '#3a2f26', blue: '#33557f', red: '#8a3430', violet: '#4d5663', navy: '#2b333f', brick: '#7a4a3c', maroon: '#4a2c2a',
};
export const shots = [[[-20, 6.4, 26], [-9, 5.8, 25], [0, 1.2, -8], [4, 1.2, -8]], [[2.0, 1.9, 21], [-1.2, 2.6, 9.5], [0, 2.2, -8], [0, 2.6, -12]], [[40, 6.5, -22], [33, 5.8, -21], [-8, 1.2, 0], [-8, 1.2, 4]], [[29, 6.2, -11], [22, 5.8, -13], [-6, 1.2, 1], [-10, 1.2, 4]], [[-30, 6.2, 10.8], [-23, 5.6, 13.4], [5, 1.2, -1], [9, 1.2, -4]]];
export function build(M, out) {
  out.glazed = 1;
  const rng = makeRng(77), { P, wall, frame, rail, crate, barrel, pallet, container, planter, tree, awning, bunting, ac, lamp, post, van, lowWall, windows, cable } = kit(M, rng, C, out);

  // ------------------------------------------------------------------ shared middle
  M.box(-6, -3, -29, 6, CANAL_Y, 29, { m: 'tile', c: C.mint, edge: 0 });
  // the centre bridge and its monument
  M.box(-4.5, 0.6, -3.2, 4.5, 1, 3.2, { m: 'paver', c: C.sand, edge: 0 });
  for (const z of [-3.2, 3.2]) { M.box(-4.5, 0.5, z - 0.12, 4.5, 0.98, z + 0.12, { m: 'panel', c: C.orange, solid: false }); }
  for (const s of [-1, 1]) for (const [a, b] of [[-4.6, -1.7], [1.7, 4.6]]) { const z = s * 3.08; M.box(a, 1, z - 0.13, b, 1.5, z + 0.13, { m: 'panel', c: C.cream }); M.box(a - 0.04, 1.5, z - 0.17, b + 0.04, 1.58, z + 0.17, { m: 'plaster', c: C.white, lm: 4 }); }
  M.cyl(0, 1, 0, 1.45, 0.28, { m: 'plaster', c: C.white, seg: 8, turn: 1 }); M.cyl(0, 1.28, 0, 1.12, 0.5, { m: 'panel', c: C.violet, seg: 8, turn: 1 });
  M.cyl(0, 1.78, 0, 1.12, 0.6, { r2: 0.62, m: 'panel', c: C.navy, seg: 8, turn: 1 }); M.cyl(0, 2.38, 0, 0.66, 0.1, { m: 'metal', c: C.gold, seg: 8, turn: 1, solid: false });
  M.cyl(0, 2.48, 0, 0.10, 2.2, { m: 'metal', c: C.dark, seg: 8, solid: false, lm: 4, edge: 0 }); M.cyl(0, 4.62, 0, 0.30, 0.16, { r2: 0.10, m: 'metal', c: C.charcoal, seg: 10, solid: false, lm: 4, edge: 0 }); M.cyl(0, 4.58, 0, 0.22, 0.05, { m: 'metal', e: '#ffcf8a', ei: 5, seg: 10, solid: false, lm: 0, edge: 0, bottom: 1 });

  // ------------------------------------------------------------------ one half, twice
  M.both(side => {
    const T = side ? { main: C.brick, deep: C.maroon, trim: C.red, floor: '#8b7f78', soft: '#8a7068', name: 'red', glow: '#c8463a' } : { main: C.violet, deep: C.navy, trim: C.blue, floor: '#81868e', soft: '#707c8c', name: 'blue', glow: '#4a86c8' };
    const flat = { edge: 0 };
    // ---- ground
    M.box(-44, -3, -29, -31, 0, 29, { m: 'concrete', c: T.floor, ...flat });
    M.box(-31, -3, -29, -9, 0, -13, { m: 'concrete', c: C.stone, rough: 0.55, ...flat });
    M.box(-31, -3, -13, -9, 0, 13, { m: 'paver', c: C.cream, ...flat });
    M.box(-31, -3, 13, -9, 0, 29, { m: 'asphalt', c: '#5d5d62', ...flat });
    M.box(-9, -3, -24.5, -6, 0, 24.5, { m: 'paver', c: C.sand, ...flat });
    M.box(-9, -3, -29, -6, 0, -27.5, { m: 'paver', c: C.sand, ...flat }); M.box(-9, -3, 27.5, -6, 0, 29, { m: 'paver', c: C.sand, ...flat });
    for (const [a, b] of [[-27.5, -24.5], [24.5, 27.5]]) { M.box(-9, -3, a, -6, CANAL_Y, b, { m: 'tile', c: C.mint, ...flat }); M.ramp(-9, CANAL_Y, a, -4.6, 0, b, '-x', { m: 'paver', c: C.stone, ...flat }); }
    M.box(-6, -3, -24.5, -5.3, -0.8, 24.5, { m: 'plaster', c: C.white, lm: 6 });
    for (const [a, b] of [[-24.5, -3.4], [3.4, 24.5]]) M.box(-6.32, 0, a, -5.94, 0.07, b, { m: 'metal', c: C.yellow, solid: false, lm: 5 });
    M.ramp(-9, 0, -3.2, -4.5, 1, 3.2, '+x', { m: 'paver', c: C.sand, ...flat });
    for (const z of [-3.2, 3.2]) M.ramp(-9, 0, z - 0.12, -4.5, 0.99, z + 0.12, '+x', { m: 'panel', c: C.orange, solid: false });

    // ---- outer walls
    const PW = { m: 'plaster', c: C.cream, ...flat, lm: 4 };
    M.box(-46, 0, -31, -44, 9.4, 31, PW); M.box(-46, 0, 29, 0, 8.2, 31, { ...PW, c: '#94897a' }); M.box(-46, 0, -31, 0, 8.2, -29, PW);
    const band = { m: 'panel', c: T.main, solid: false, lm: 5, ...flat };
    M.box(-44, 0, -29, -43.92, 1.3, 29, band); M.box(-44, 0, 28.92, -9, 1.3, 29, band); M.box(-9, 0, 28.92, 0, 1.3, 29, { ...band, c: C.teal }); M.box(-9, CANAL_Y, 28.94, 0, 0, 29, { m: 'tile', c: C.white, solid: false, ...flat });
    M.box(-9, CANAL_Y, -29, 0, 1.3, -28.92, { m: 'tile', c: C.teal, solid: false, ...flat });
    M.box(-44.1, 9.4, -31, -43.8, 9.75, 31, { m: 'plaster', c: C.white, lm: 3, solid: false }); M.box(-44, 8.2, 28.8, 0, 8.5, 31, { m: 'plaster', c: C.white, lm: 3, solid: false }); M.box(-44, 8.2, -31, 0, 8.5, -28.8, { m: 'plaster', c: C.white, lm: 3, solid: false });
    for (let z = -26; z <= 26; z += 6.5) if (Math.abs(z) > 5) M.box(-44, 0, z - 0.4, -43.7, 9.4, z + 0.4, { m: 'panel', c: C.sand, solid: false, lm: 4 });
    for (let x = -41; x < 0; x += 6.4) M.box(x - 0.4, x > -10 ? CANAL_Y : 0, 28.7, x + 0.4, 8.2, 29, { m: 'panel', c: C.sand, solid: false, lm: 4 });
    for (const z of [-22.7, -16.2, -9.7, 9.8, 16.3, 22.8]) { windows('z', z, 2.6, -44, 1); windows('z', z, 5.8, -44, 1); }
    for (const x of [-37.8, -31.4, -25, -18.6, -12.2, -5.8]) { windows('x', x, x > -10 ? 3.2 : 4.6, 29, -1); }
    for (const x of [-41.5, -35.5]) { windows('x', x, 2.6, -29, 1); windows('x', x, 5.4, -29, 1); }

    // ---- base: team door, flag stand, cover, front wall
    M.box(-44, 0, -4.2, -43.8, 4.8, 4.2, { m: 'corr', c: T.trim, solid: false, edge: 0 }); frame('z', -4.2, 4.2, -43.85, -43.75, 0, 4.8, C.white, { t: 0.32, out: 0.12 });
    M.decal(T.name, [-43.68, 6.3, 0], [1, 0, 0], 6.4, 1.6, { emi: 3 });
    M.box(-43.95, 5.35, -3.6, -43.74, 7.25, 3.6, { m: 'metal', c: '#17181c', solid: false });
    M.cyl(-38.5, 0, 0, 3.1, 0.2, { m: 'plaster', c: C.white, seg: 24, lm: 5 }); M.cyl(-38.5, 0.2, 0, 2.3, 0.2, { m: 'panel', c: T.trim, seg: 24, lm: 5 });
    M.cyl(-38.5, 0.195, 0, 2.42, 0.03, { m: 'metal', e: T.glow, ei: 2.6, seg: 24, solid: false, lm: 0 });
    out.flags.push({ ...P(-38.5, 0.4, 0), team: side });
    for (const s of [-1, 1]) {
      lowWall(-36.2, s * 8 - 1.8, -35.3, s * 8 + 1.8, 1.15, T.main);
      M.box(-31.6, 0, s > 0 ? 4.6 : -13, -30.8, 4.7, s > 0 ? 13 : -4.6, { m: 'panel', c: T.main, lm: 5 });
      M.box(-31.75, 4.7, s > 0 ? 4.5 : -13.1, -30.65, 4.95, s > 0 ? 13.1 : -4.5, { m: 'plaster', c: C.white, lm: 4 });
      M.box(-31.8, 0, s * 5 - 0.55, -30.6, 5.6, s * 5 + 0.55, { m: 'panel', c: C.orange });
      M.decal('chev', [-30.58, 2.2, s * 9], [1, 0, 0], 4.6, 1.5); planter(-42.8, s * 6.6 - 1.1, -41.8, s * 6.6 + 1.1, 0.45, 0.7);
      crate(-33.2, 0, s * 11.4, 1.25, 0.06); crate(-33.1, 1.25, s * 11.5, 0.9, 0.5);
    }
    M.box(-31.8, 4.5, -5.6, -30.6, 5.6, 5.6, { m: 'panel', c: C.orange }); M.box(-32, 5.6, -5.9, -30.4, 5.85, 5.9, { m: 'plaster', c: C.white, lm: 4 });
    M.decal('canalyard', [-30.58, 5.05, 0], [1, 0, 0], 6.4, 0.8); M.decal(side ? 'toblue' : 'tored', [-31.82, 5.05, 0], [-1, 0, 0], 5.2, 0.7);
    M.ramp(-37.8, 0, 15.2, -30.55, U, 18.2, '+x', { m: 'panel', c: C.yellow }); M.decal('arrowup', [-34.2, 1.47, 16.7], [-0.371, 0.928, 0], 1.5, 2.4, { up: [0.928, 0.371, 0] });
    rail(-37.4, 15.24, -30.6, 15.24, 0); // low guard only near the ground
    barrel(-42.9, 0, 17.4, T.trim); barrel(-42.9, 0, 18.2, C.yellow); barrel(-42.3, 0, 17.8, T.trim); pallet(-42.4, 0, -17.8, 0.3); crate(-42.6, 0, -20.4, 1.15, 0.1);

    // ---- warehouse
    const WL = { m: 'panel', c: T.main, lm: 5 }, WH = { m: 'panel', c: C.cream, lm: 5 };
    wall('x', -30, -9, -13.5, -13, 0, U, [[-24, -20, 0, 2.6]], WL);
    wall('x', -30, -9, -13.5, -13, U, 7, [[-27, -24.4, U, 5.3], [-23, -19, 3.8, 5.4], [-17.6, -15, U, 5.3]], WH);
    wall('z', -29, -13.5, -9.5, -9, 0, U, [[-24.5, -18, 0, 2.6]], WL); wall('z', -29, -13.5, -9.5, -9, U, 7, [[-22.3, -18.7, U, 5.4]], WH);
    wall('z', -29, -13.5, -30, -29.5, 0, U, [[-22, -18, 0, 2.6]], WL); wall('z', -29, -13.5, -30, -29.5, U, 7, [[-26.5, -23.5, 3.8, 5.4], [-17.2, -14.6, 3.8, 5.4]], WH);
    frame('x', -24, -20, -13.5, -13, 0, 2.6, C.yellow); frame('x', -27, -24.4, -13.5, -13, U, 5.3, C.orange, { sill: false }); frame('x', -17.6, -15, -13.5, -13, U, 5.3, C.orange, { sill: false }); frame('x', -23, -19, -13.5, -13, 3.8, 5.4, C.white);
    frame('z', -24.5, -18, -9.5, -9, 0, 2.6, C.yellow); frame('z', -22.3, -18.7, -9.5, -9, U, 5.4, C.orange, { sill: false }); frame('z', -22, -18, -30, -29.5, 0, 2.6, C.yellow); frame('z', -26.5, -23.5, -30, -29.5, 3.8, 5.4, C.white); frame('z', -17.2, -14.6, -30, -29.5, 3.8, 5.4, C.white);
    const RF = { m: 'corr', c: '#777b84', ...flat, lm: 4 };
    M.box(-30.3, 7, -29, -8.7, 7.3, -24, RF); M.box(-30.3, 7, -19, -8.7, 7.3, -12.7, RF);
    for (const [a, b] of [[-30.3, -27], [-24, -21], [-18, -15], [-12, -8.7]]) M.box(a, 7, -24, b, 7.3, -19, RF);
    for (const x of [-27, -21, -15]) {
      const q = { m: 'metal', c: C.dark, solid: false, lm: 0 }; M.box(x - 0.1, 7.3, -24.1, x + 0.1, 7.5, -18.9, q); M.box(x + 2.9, 7.3, -24.1, x + 3.1, 7.5, -18.9, q); M.box(x, 7.3, -24.1, x + 3, 7.5, -23.9, q); M.box(x, 7.3, -19.1, x + 3, 7.5, -18.9, q);
      M.box(x + 1.46, 7.2, -24, x + 1.54, 7.3, -19, q); M.box(x, 7.2, -21.54, x + 3, 7.3, -21.46, q);
      const a = P(x, 7.1, -24), b = P(x + 3, 7.1, -19); out.shafts.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), y: 7.1 });
    }
    for (const x of [-25.5, -19.5, -13.5]) M.box(x - 0.09, 6.6, -28.9, x + 0.09, 7, -13.5, { m: 'metal', c: C.dark, solid: false, lm: 4 });
    M.box(-30.4, 7.3, -13.2, -8.6, 7.7, -12.8, { m: 'plaster', c: C.white, solid: false, lm: 4 }); M.box(-9.2, 7.3, -29, -8.8, 7.7, -13, { m: 'plaster', c: C.white, solid: false, lm: 4 });
    // upper floor
    const MZ = { m: 'wood', c: C.plank, ...flat }, mzEdge = { m: 'metal', c: C.yellow, solid: false, lm: 4 };
    M.box(-29.5, 2.6, -17, -9.5, U, -13.5, MZ); M.box(-13.5, 2.6, -29, -9.5, U, -17, MZ); M.box(-20, 2.6, -29, -13.5, U, -25.5, MZ);
    M.ramp(-28.5, 0, -29, -20, U, -26, '+x', { m: 'wood', c: C.wood, ...flat }); M.box(-28.5, 0, -26.04, -20, 0.02, -25.96, { m: 'metal', c: C.yellow, solid: false, lm: 0 });
    M.box(-29.5, 2.56, -17.08, -13.5, U + 0.02, -17, mzEdge); M.box(-13.58, 2.56, -25.5, -13.5, U + 0.02, -17, mzEdge); M.box(-20, 2.56, -25.5, -13.5, U + 0.02, -25.42, mzEdge);
    rail(-29.4, -17.0, -24, -17.0, U, C.yellow); rail(-21.5, -17.0, -13.6, -17.0, U, C.yellow); rail(-13.5, -25.4, -13.5, -21, U, C.yellow); rail(-19.9, -25.5, -13.6, -25.5, U, C.yellow);
    for (const [x, z] of [[-13.5, -17], [-21.5, -17], [-29.2, -17], [-13.5, -25.5], [-20, -25.5]]) M.box(x - 0.14, 0, z - 0.14, x + 0.14, 2.6, z + 0.14, { m: 'metal', c: C.steel, lm: 4 });
    crate(-24.8, 0, -21.7, 1.3, 0.08); crate(-23.4, 0, -21.6, 1.3, -0.05); crate(-24.1, 1.3, -21.7, 1.1, 0.35); crate(-24.7, 0, -23.1, 1.1, 0.4);
    crate(-17.4, 0, -20.2, 1.4, -0.1); crate(-17.3, 0, -21.8, 1.4, 0.05); crate(-17.4, 1.4, -21.0, 1.0, 0.2); crate(-15.8, 0, -22.2, 1.0, 0.6);
    crate(-27.6, U, -14.6, 1.1, 0.1); crate(-18.9, U, -14.5, 1.1, 0.2); crate(-11.0, U, -26.6, 1.2, 0.12); crate(-11.1, U, -16, 1.0, 0.3);
    barrel(-28.6, 0, -15.3, C.orange); barrel(-28, 0, -14.7, C.teal); barrel(-10.4, 0, -14.4, C.yellow); barrel(-10.3, 0, -15.1, C.orange); barrel(-10.2, 0, -27.8, T.trim);
    pallet(-20.4, 0, -18.4, 0.2); pallet(-20.4, 0.14, -18.4, 0.32); pallet(-12, 0, -21.4, 1.4);
    for (const x of [-25.5, -19.5, -14.6]) lamp(x, 5.3, -21.5); lamp(-26.4, 5.3, -15.2); lamp(-19, 5.3, -15.2); lamp(-11.5, 5.3, -20.5); lamp(-26.2, 2.22, -15.2, '#ffd9a0', 6); lamp(-18.6, 2.22, -15.2, '#ffd9a0', 6); lamp(-11.6, 2.22, -15.4, '#ffd9a0', 6); lamp(-11.5, 2.22, -21.3, '#ffd9a0', 6); lamp(-11.8, 2.22, -26.6, '#ffd9a0', 6);
    M.decal('bay', [-9.53, 1.7, -15.8], [-1, 0, 0], 2.2, 1.1); M.decal('danger', [-20.6, 4.6, -28.97], [0, 0, 1], 2.4, 1.2); M.decal('poster1', [-27.6, 1.75, -13.52], [0, 0, -1], 1.3, 1.8); M.decal('poster2', [-14.5, 1.75, -13.52], [0, 0, -1], 1.3, 1.8);
    for (const y of [5.9, 6.2]) M.cyl(-29.4, y, -28.7, 0.09, 19.8, { axis: 'x', m: 'metal', c: y > 6 ? C.red : C.teal, seg: 8, solid: false, lm: 3, edge: 0 });

    // ---- balcony over the plaza, reached by a long ramp from the canal
    M.box(-28, 2.6, -13, -14, U, -10.4, { m: 'wood', c: C.plank, ...flat }); M.box(-28.05, 2.5, -10.45, -14, U + 0.02, -10.36, mzEdge);
    M.ramp(-14, 0, -13, -7, U, -10.4, '-x', { m: 'panel', c: C.yellow }); M.decal('arrowup', [-9.8, 1.17, -11.7], [0.383, 0.924, 0], 1.4, 2.2, { up: [-0.924, 0.383, 0] });
    rail(-28, -10.45, -22.8, -10.45, U); rail(-20.4, -10.45, -14.2, -10.45, U); rail(-28, -12.9, -28, -10.45, U);
    for (const x of [-27.8, -22.8, -20.4, -14.2]) post(x, -10.7, 2.6, C.dark, 0.1);
    awning(-24.6, -19.4, 2.5, -13, 1.1, 8, T.trim); M.decal('ware', [-21, 6.2, -12.97], [0, 0, 1], 7.5, 0.95); ac(-28.8, 4.4, -13, [0, 1]); ac(-12.4, 3.6, -13, [0, 1]);

    // ---- high bridge over the canal (this half's north side, the other half's south side)
    M.box(-9, 2.66, -22.3, 9, U, -18.7, { m: 'plate', c: '#6f7680', ...flat }); for (const z of [-22.3, -18.7]) M.box(-9, 2.42, z - 0.1, 9, U + 0.03, z + 0.1, { m: 'metal', c: C.orange, solid: false, lm: 5 });
    rail(-9, -22.25, 9, -22.25, U, C.orange); rail(-9, -18.75, -1.7, -18.75, U, C.orange); rail(1.7, -18.75, 9, -18.75, U, C.orange);
    M.box(-0.95, U, -21.4, 0.95, U + 1.15, -19.9, { m: 'panel', c: C.yellow }); M.box(-0.7, CANAL_Y, -22, 0.7, 2.66, -19, { m: 'panel', c: C.cream, lm: 5 }); M.decal('chev', [0, 0.8, -18.98], [0, 0, 1], 1.35, 0.6);
    out.pads.push({ ...P(0, CANAL_Y, -14.6), r: 1.05, vy: 15.4, vx: 0, vz: side ? 6 : -6 });

    // ---- plaza
    lowWall(-24.4, -3.4, -23.2, 1.6, 1.2, T.main); M.box(-17.6, 0, 2.7, -15.2, 2.4, 5.1, { m: 'panel', c: C.yellow }); crate(-14.5, 0, 3.4, 1.1, 0.12);
    M.obox([-26.6, 0.95, -7.1], [1.25, 1.25, 1.25], { m: 'panel', c: T.deep, ry: 0.5, rx: 0.34, rz: 0.22 }); M.obox([-12.4, 0.55, -6.6], [1.1, 0.75, 1.1], { m: 'panel', c: C.orange, ry: -0.45, rz: 0.2 });
    planter(-13.6, 6.6, -9.8, 8.0, 0.5, 0.75); planter(-28.6, 8.6, -25.4, 11.8, 0.5, 0); tree(-27, 0.4, 10.2, 2.7, 1.1); planter(-19.9, -8.4, -17.7, -6.2, 0.5, 0); tree(-18.8, 0.4, -7.3, 2.4, 0.9);
    van(-20.4, 9.3, 0.32, C.orange); M.box(-10.6, 0, -8.8, -10.0, 1.05, -5.4, { m: 'concrete', c: C.white }); M.box(-10.7, 0, -8.9, -9.9, 0.28, -5.3, { m: 'concrete', c: C.white }); M.decal('stripe', [-9.98, 0.68, -7.1], [1, 0, 0], 3.2, 0.36);
    for (const z of [-5.8, 5.8]) { M.box(-19.5, 0, z - 0.6, -18.3, 4.4, z + 0.6, { m: 'panel', c: C.yellow }); M.box(-19.65, 0, z - 0.75, -18.15, 0.35, z + 0.75, { m: 'plaster', c: C.white, lm: 4 }); }
    M.box(-19.6, 4.4, -6.6, -18.2, 5.5, 6.6, { m: 'panel', c: C.yellow }); M.box(-19.7, 5.5, -6.8, -18.1, 5.7, 6.8, { m: 'plaster', c: C.white, lm: 4 }); M.decal('bolts', [-18.18, 4.95, 0], [1, 0, 0], 8.6, 0.82); M.decal('bolts', [-19.62, 4.95, 0], [-1, 0, 0], 8.6, 0.82);
    M.decal('circle', [-14.4, 0.004, 0], [0, 1, 0], 5.4, 5.4, { up: [1, 0, 0] }); M.decal('manhole', [-21.5, 0.004, -5.2], [0, 1, 0], 1.0, 1.0); M.decal('manhole', [-12, 0.004, 10.4], [0, 1, 0], 1.0, 1.0);
    for (const [a, b, s] of [[[-18.9, 5.6, -6.4], [-9.1, 5.9, -13], 0.5], [[-30.8, 5.6, 5], [-19, 5.6, 6.2], 0.6], [[-18.9, 5.6, 6.4], [-9.2, 4.4, 18.6], 0.6]]) cable(a, b, s);
    for (const z of [-10.5, 10.5]) { M.cyl(-7.4, 0, z, 0.07, 3.6, { m: 'metal', c: C.charcoal, seg: 8, lm: 3, edge: 0 }); M.obox([-7.4, 3.75, z], [0.2, 0.2, 0.2], { m: 'metal', e: '#ffe2ad', ei: 2.4, solid: false, lm: 0 }); M.box(-7.66, 3.95, z - 0.26, -7.14, 4.02, z + 0.26, { m: 'metal', c: C.charcoal, solid: false, lm: 3 }); }

    // ---- container yard
    container(-16, 18.75, -9.05, 22.25, 0, C.orange, null, 'volt'); container(-20.2, 13.6, -16.7, 21.6, 0, T.main, '-z', 'kite'); container(-27, 24.7, -20, 28.0, 0, C.teal, '+x', 'mint'); container(-27.9, 24.9, -20.9, 28.2, U, C.yellow, '+x', 'volt'); container(-30.55, 13.5, -27.4, 20.6, 0, C.mint, null, 'kite');
    M.ramp(-16.63, 0, 14.9, -9.9, U, 18.68, '-x', { m: 'panel', c: C.yellow }); M.decal('arrowup', [-12.7, 1.34, 16.8], [0.396, 0.918, 0], 1.6, 2.4, { up: [-0.918, 0.396, 0] });
    M.box(-27.35, U - 0.1, 15.6, -20.25, U + 0.02, 17.2, { m: 'wood', c: C.plank, ...flat }); rail(-27.2, 15.64, -20.4, 15.64, U); rail(-15.8, 22.2, -9.1, 22.2, U); rail(-30.5, 20.5, -27.5, 20.5, U); rail(-30.5, 13.56, -27.5, 13.56, U); rail(-20.1, 21.55, -16.9, 21.55, U);
    crate(-18.7, 0, 26.9, 1.25, 0.05); crate(-18.8, 0, 25.4, 1.15, 0.2); crate(-18.75, 1.15, 25.45, 0.95, 0.5); crate(-12.4, U, 20.4, 1.1, 0.2); crate(-22.4, 0, 14.2, 1.1, 0.3); crate(-24.9, 0, 21.2, 1.3, 0.15); crate(-29.2, U, 17.6, 1.0, 0.5);
    barrel(-23.4, 0, 22.9, C.yellow); barrel(-22.8, 0, 22.5, C.red); barrel(-14.6, 0, 23.1, C.teal); barrel(-13.9, 0, 23, C.orange); barrel(-30, 0, 27.9, C.yellow); pallet(-12, 0, 26.9, 0.15); pallet(-12, 0.14, 26.9, 0.25); pallet(-26.6, 0, 22.6, 0.6);
    M.box(-12.8, 0, 24.3, -12.2, 1.05, 25.9, { m: 'concrete', c: C.white }); M.decal('stripe', [-12.18, 0.68, 25.1], [1, 0, 0], 1.5, 0.36);
    // tower crane looming over the yard
    M.at(-25, 0, 33, 0, () => { const k = { m: 'metal', c: C.yellow, solid: false, lm: 1 }; M.box(-0.7, 0, -0.7, 0.7, 19, 0.7, k); M.box(-1.1, 19, -1.1, 1.1, 21, 1.1, { ...k, c: C.white }); M.box(-9, 21, -0.5, 17, 21.9, 0.5, k); M.box(-9, 19.8, -0.8, -6.5, 21, 0.8, { m: 'concrete', c: C.steel, solid: false, lm: 1 }); M.box(12.9, 13, -0.03, 12.96, 21, 0.03, { ...k, c: C.dark, lm: 0 }); M.box(12.5, 12.2, -0.4, 13.3, 13, 0.4, { ...k, c: C.orange }); });

    // ---- canal clutter
    M.obox([-2.3, -1.15, 9.6], [0.95, 0.95, 0.95], { m: 'panel', c: C.orange, ry: 0.7, rx: 0.3, rz: -0.18 }); M.obox([2.9, -1.0, 6.6], [0.8, 0.95, 0.8], { m: 'panel', c: T.main, ry: 0.25, rz: 0.12 });
    M.cyl(-5.2, -0.95, 22, 0.42, 1.0, { axis: 'x', m: 'concrete', c: C.steel, seg: 14, solid: false, lm: 4, edge: 0 }); M.cyl(4.3, -0.95, 21.4, 0.42, 1.0, { axis: 'x', m: 'concrete', c: C.steel, seg: 14, solid: false, lm: 4, edge: 0 });

    // ---- skyline (scenery only)
    const cols = [C.cream, '#7c756c', '#6a625b', '#8b8983', '#6f5a50', '#666d78', T.soft, '#857d72'];
    const tower = (x0, z0, x1, z1, h, c) => { const o = { m: 'plaster', c, solid: false, lm: 0, edge: 0 }; M.box(x0, 0, z0, x1, h, z1, { ...o, faces: 'xXzZY' }); M.box(x0 - 0.3, h, z0 - 0.3, x1 + 0.3, h + 0.5, z1 + 0.3, { ...o, c: C.white }); };
    let z = -46; while (z < 46) { const w = rng.range(8, 14), h = rng.range(13, 27), d = rng.range(47.5, 50); tower(-d - 14, z, -d, z + w, h, rng.pick(cols)); for (let y = 11; y < h - 2; y += 3.4) for (let q = z + 1.8; q < z + w - 1.4; q += 2.7) M.box(-d, y, q - 0.7, -d + 0.04, y + 1.8, q + 0.7, { m: 'window', c: '#7d9fb4', solid: false, lm: 0, fit: 1, edge: 0, faces: 'X' }); z += w + rng.range(0.4, 2.5); }
    for (const s of [-1, 1]) { let x = -46; while (x < -1) { const w = Math.min(rng.range(8, 13), 0 - x + 4), h = rng.range(12, 25), d = rng.range(33, 36.5); if (!(s > 0 && x > -32 && x < -20)) { tower(x, s > 0 ? d : -d - 12, x + w, s > 0 ? d + 12 : -d, h, rng.pick(cols)); for (let y = 10; y < h - 2; y += 3.4) for (let q = x + 1.8; q < x + w - 1.4; q += 2.7) M.box(q - 0.7, y, s > 0 ? d - 0.04 : -d, q + 0.7, y + 1.8, s > 0 ? d : -d + 0.04, { m: 'window', c: '#7d9fb4', solid: false, lm: 0, fit: 1, edge: 0, faces: s > 0 ? 'z' : 'Z' }); } x += w + rng.range(0.4, 2.2); } }

    // ---- spawns
    const face = side ? PI / 2 : -PI / 2;
    for (const zz of [-23, -18, -13, -10, 10, 13, 19.5, 24]) out.spawns[side].push({ ...P(-41, 0, zz), yaw: face });
    for (const [x, y, zz, a] of [[-39, 0, -24, -1.2], [-39, 0, 23, -1.6], [-27, 0, -24.3, -1.4], [-12, 0, -25.6, 0.6], [-27, U, -15.6, -2.4], [-11.4, U, -23.6, -1.6], [-29, 0, 22.6, -1.2], [-14, 0, 27, -0.2], [-18.4, U, 15, 0], [-10.8, 0, 11.2, 0.3], [-27.4, 0, 3.4, -1.5], [-3.4, CANAL_Y, -20.4, 3.1], [-28.9, U, 15, -1.2]]) out.ffa.push({ ...P(x, y, zz), yaw: a + (side ? PI : 0) });
  });

}
