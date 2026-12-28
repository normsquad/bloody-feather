// Measurements of a warship, shared by the arena builder, the rules at sea and the picture. The bow points along -z, y = 0 is the waterline.
export const SHIP = {
  L: 15, B: 4, DECK: 2.2, QUARTER: 4.5, FORE: 3.5, AFT: 7, BOW: -8.4, RAIL: 1.02,
  /** Places of the four guns on each side, along the keel; where the barrel turns; where its gunner stands. */
  guns: [-6.3, -3.3, -.3, 2.4], gunX: 3.15, gunY: 3.0, crewX: 1.62, muzzle: 1.75,
  helm: [0, 4.5, 9.75], wheel: [0, 5.52, 9.06], hatch: [0, 2.5, 2.1], hatchR: 2.1, masts: [[-10.6, 16.4], [-1.8, 18.6], [12.4, 14.4]],
  /** Everything within this box, in the ship's own frame, moves with the ship. */
  box: [4.9, -1.2, 19, -17, 16],
};
/** Half the width of the hull at a place along the keel. */
export const hw = z => z > 6 ? 4 - .75 * ((z - 6) / 9) ** 2 : z > -5 ? 4 : 4 * Math.sqrt(Math.max(.0006, 1 - ((-5 - z) / 10.25) ** 2.25));
/** Rocks on the battlefield: x, z, radius, height. The far half mirrors the near half, so every ship starts with the same water around it. */
export const ROCKS = (() => { const L = []; for (const s of [1, -1]) for (const [a, d, r, h] of [[30, 60, 11, 7.5], [90, 76, 14, 10], [150, 52, 8.5, 6]]) L.push([Math.cos(a * Math.PI / 180) * d * s, Math.sin(a * Math.PI / 180) * d * s, r, h]); return L; })();
/** Half the width of the round battlefield, and the circle the ships start on. */
export const SEA_R = 150, RING = 94;
