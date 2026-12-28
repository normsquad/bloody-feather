// Builds an arena by name: geometry, collision triangles, spawn points, lamps and menu camera flights.
import { Builder } from '../builder.js';
import * as canal from './canal.js';
import * as dust from './dust.js';
import * as foundry from './foundry.js';
import * as house from './house.js';
import * as frost from './frost.js';
import * as war from './war.js';
import * as city from './city.js';
import * as rig from './rig.js';
import * as farm from './farm.js';
import * as sea from './sea.js';
import * as jungle from './jungle.js';
import * as sakura from './sakura.js';
import * as sub from './sub.js';
import * as station from './station.js';
import * as resort from './resort.js';
import * as stadium from './stadium.js';
import * as kitchen from './kitchen.js';
import * as volcano from './volcano.js';
import * as train from './train.js';
import * as desert from './desert.js';
const DEFS = { canal, dust, foundry, house, frost, war, city, rig, farm, sea, jungle, sakura, sub, station, resort, stadium, kitchen, volcano, train, desert };

export function buildMap(id, atlas = 0) {
  const D = DEFS[id] || DEFS.canal, M = new Builder(), out = { spawns: [[], []], ffa: [], flags: [], pads: [], lamps: [], shafts: [], shots: D.shots };
  D.build(M, out); M.finish(atlas);
  return { id, M, ...out, tris: new Float32Array(M.tris), triMat: new Uint8Array(M.triMat) };
}

/** On the open sea the map is one ship and some rocks: this cuts the triangles into the two. */
export function split(map) { const n = map.triMat.length, a = [], b = [], am = [], bm = [], T = map.tris; for (let i = 0; i < n; i++) { const o = i * 9, ship = Math.hypot(T[o], T[o + 2]) < 30; for (let k = 0; k < 9; k++) (ship ? a : b).push(T[o + k]); (ship ? am : bm).push(map.triMat[i]); } return { ship: { tris: new Float32Array(a), mat: new Uint8Array(am) }, rocks: { tris: new Float32Array(b), mat: new Uint8Array(bm) } }; }
/** Put every spawn point and flag down on the real ground (snow and mud are not flat), and turn people away from walls. */
export function settle(map, bvh) {
  for (const p of [...map.spawns[0], ...map.spawns[1], ...map.ffa, ...map.flags]) { const h = bvh.ray(p.x, p.y + 1.1, p.z, 0, -1, 0, 2.6); if (h && h.ny > .6) p.y = h.y + .02; if (p.yaw === undefined) continue; const see = y => { const q = bvh.ray(p.x, p.y + 1.35, p.z, -Math.sin(y), 0, -Math.cos(y), 30); return q ? q.d : 30; }; if (see(p.yaw) > 9) continue; let b = p.yaw, bs = -1; for (let i = 0; i < 24; i++) { const y = p.yaw + i / 24 * Math.PI * 2, d = see(y) + Math.cos(y - p.yaw) * 3; if (d > bs) { bs = d; b = y; } } p.yaw = b; }
  return map;
}
