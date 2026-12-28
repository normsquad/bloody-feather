// Big battles online: sixty birds, six ships or fifty jets have to fit into one short message. Everything here turns them into
// a handful of characters each, and back.
import { GUN_IDS, WAR } from '../data/weapons.js';
import { SKIN_IDS } from '../data/skins.js';
import { FEAT_IDS } from '../data/feats.js';
import { BOT_NAMES } from '../data/modes.js';
import { randomTag } from '../data/titles.js';
import { wardrobe, botLoadout } from '../game/bots.js';
import { clamp, wrapPi, makeRng, PI } from '../util.js';
import { F } from './codec.js';
import { Pack, Unpack } from './bits.js';

// ---- birds
export const FLAT = 0, HIGH = 7, WIDE = 1150; const LEN = 16, R0 = 200, DOWN = '.', AWAY = ',';
/** Stations on a ship: 1 the helm, 2 to 9 the guns, 10 climbing, 11 on a rope. 12 is a rider on a horse. */
const post = a => a.st ? a.st.k === 'helm' ? 1 : 2 + a.st.i : a.climb ? 10 : a.swing ? 11 : a.mount ? 12 : 0;
/** One bird, now. On a ship it is written down in the ship's own frame, so the waves cannot shake it. */
export function bird(a, shots, rules) {
  if (!a.alive) return a.inMenu ? AWAY : DOWN; const g = a.guns[a.slot] || { id: 'knife' }, S = rules && rules.ships && a.ship >= 0 ? rules.ships[a.ship] : null, high = !S && (a.y > 80 || Math.abs(a.x) > R0 || Math.abs(a.z) > R0), k = S ? S.i + 1 : high ? HIGH : FLAT, p = new Pack(); let { x, y, z } = a, yaw = a.yaw + a.ry;
  if (S) { S.at.in(x, y, z, T); x = T.x; y = T.y; z = T.z; yaw -= S.at.yaw; } const R = S ? 20 : high ? WIDE : R0, lo = S ? -6 : high ? -50 : -24, hi = S ? 24 : high ? 900 : 84;
  const f = (a.hang && a.hang.open ? 1 : 0) | (a.ground ? F.GROUND : 0) | (a.sliding ? F.SLIDE : 0) | (a.sprint ? F.SPRINT : 0) | (a.ads > .5 ? F.ADS : 0) | (a.shield > 0 ? F.SHIELD : 0) | (a.tonic > 0 ? F.TONIC : 0) | (a.ghost > 0 ? F.GHOST : 0) | (a.wet || a.swim ? F.WET : 0);
  p.put(k, 3).num(x, -R, R, 14).num(y, lo, hi, 13).num(z, -R, R, 14).ang(yaw, 10).num(clamp(a.pitch + a.rp, -1.55, 1.55), -1.56, 1.56, 8).put(f, 9).put(g.id === 'bite' ? 63 : WAR.includes(g.id) ? 60 + WAR.indexOf(g.id) : GUN_IDS.indexOf(g.id), 6).put(Math.max(0, SKIN_IDS.indexOf(g.skin || 'stock')), 8).put(Math.max(1, Math.ceil(a.hp / a.max * 31)), 5).put(shots % 4, 2).put(post(a), 4); return p.end();
}
const T = { x: 0, y: 0, z: 0 };
/** Read birds one after the other. ids says whose they are. */
export function birds(s, ids, t) {
  const L = [], u = new Unpack(s); for (const id of ids) { const c = u.s[u.i]; if (c === undefined) break; if (c === DOWN || c === AWAY) { u.i++; L.push({ id, t, f: c === AWAY ? F.MENU : 0 }); continue; } if (u.i + LEN > u.s.length) break; const k = u.get(3), S = k > 0 && k < 7, high = k === HIGH, R = S ? 20 : high ? WIDE : R0, x = u.num(-R, R, 14), y = u.num(S ? -6 : high ? -50 : -24, S ? 24 : high ? 900 : 84, 13), z = u.num(-R, R, 14), yaw = u.ang(10), pitch = u.num(-1.56, 1.56, 8), f = u.get(9), g = u.get(6), sk = u.get(8), h = u.get(5), n = u.get(2), st = u.get(4); u.skip();
    L.push({ id, t, f: f | F.ALIVE, k, x, y, z, yaw, pitch, chute: f & 1, gun: g === 63 ? 'bite' : g > 59 ? WAR[g - 60] : GUN_IDS[g] || 'knife', skin: SKIN_IDS[sk] || 'stock', q: h / 31, n, st, big: 1 }); }
  return L;
}

// ---- jets
const JET = 14, FLY = ['fly', 'dying', 'doomed'];
export function jet(j, guns) { if (!j || !FLY.includes(j.st)) return DOWN; return new Pack().num(j.x, -WIDE, WIDE, 15).num(j.y, -50, 900, 13).num(j.z, -WIDE, WIDE, 15).ang(j.yaw, 11).num(j.pitch, -1.32, 1.32, 9).num(clamp(j.roll, -3, 3), -3, 3, 7).put((j.sp - 60) / 2, 7).put(Math.ceil(Math.max(0, j.hp) / 100 * 15), 4).put(FLY.indexOf(j.st), 2).put(guns ? 1 : 0, 1).end(); }
export function jets(s, n) { const L = [], u = new Unpack(s); for (let i = 0; i < n; i++) { const c = u.s[u.i]; if (c === undefined) break; if (c === DOWN) { u.i++; L.push(null); continue; } if (u.i + JET > u.s.length) break; L.push({ x: u.num(-WIDE, WIDE, 15), y: u.num(-50, 900, 13), z: u.num(-WIDE, WIDE, 15), yaw: u.ang(11), pitch: u.num(-1.32, 1.32, 9), roll: u.num(-3, 3, 7), sp: u.get(7) * 2 + 60, hp: u.get(4) / 15 * 100, st: FLY[u.get(2)] || 'fly', gun: u.get(1) }); u.skip(); } return L; }

// ---- who the bots are: everybody works out the same names, looks and guns from one number
const books = new Map();
function book(seed) { let b = books.get(seed); if (!b) { const r = makeRng(seed); b = { names: r.shuffle(BOT_NAMES.slice()), wear: wardrobe(r) }; if (books.size > 3) books.clear(); books.set(seed, b); } return b; }
export const wearOf = seed => book(seed).wear;
export function recruit(seed, n) { const b = book(seed), r = makeRng((seed ^ Math.imul(n + 11, 2654435761)) >>> 0), i = (n - 1) % b.names.length, k = Math.floor((n - 1) / b.names.length); return { name: b.names[i] + (k ? '_' + (k + 1) : ''), look: r.pick(b.wear.looks).slice(), tag: randomTag(r, FEAT_IDS, -1), load: botLoadout(r, b.wear) }; }
/** The host's list of bots: their numbers and their sides. */
export function packCrew(v, seed, L) { const p = new Pack(); for (const a of L) p.put(+a.id.slice(1), 12); let t = ''; for (const a of L) t += a.team; return [v, seed, p.end(), t]; }
export function readCrew(b) { if (!Array.isArray(b) || typeof b[2] !== 'string' || typeof b[3] !== 'string' || !Number.isFinite(b[1])) return null; const o = { v: +b[0] || 0, seed: b[1] >>> 0, list: [] }, u = new Unpack(b[2]), n = Math.min(110, b[3].length, b[2].length >> 1); for (let i = 0; i < n; i++) { const k = u.get(12), t = +b[3][i]; if (k > 0) o.list.push({ id: 'b' + k, n: k, team: t >= 0 && t < 6 ? t : 0 }); } return o; }

// ---- kills, deaths and the rest, for everybody in one list
export function packTally(L) { const p = new Pack(); for (const a of L) p.put(a.kills, 8).put(a.deaths, 6).put(a.assists, 7).put(a.dealt / 20, 10).put(a.caps, 5); return p.end(); }
export function readTally(s, ids) { const u = new Unpack(s), L = []; for (const id of ids) { if (u.i >= u.s.length) break; L.push({ id, kills: u.get(8), deaths: u.get(6), assists: u.get(7), dealt: u.get(10) * 20, caps: u.get(5), rung: 0 }); } return L; }
