// Match types. Every arena runs the small ones; the big battles have their own places.
import { LADDER } from './weapons.js';
export const MODES = {
  tdm:    { name: 'Team Deathmatch', short: 'TDM', teams: 1, goal: 60, time: 360, size: 10, desc: 'Two squads of five. First to 60 kills.' },
  ffa:    { name: 'Free For All', short: 'FFA', teams: 0, goal: 30, time: 420, size: 10, desc: 'No squads, no friends. First to 30 kills.' },
  ctf:    { name: 'Capture the Flag', short: 'CTF', teams: 1, goal: 4, time: 600, size: 10, flags: 1, desc: 'Take their flag and bring it home. First to four wins.' },
  confirm:{ name: 'Kill Confirmed', short: 'Confirmed', teams: 1, goal: 45, time: 420, size: 10, tags: 1, desc: 'A kill only counts once you pick up the tag it leaves. Grab your own team\'s tags to deny them. First to 45.' },
  gungame:{ name: 'Gun Game', short: 'Gun Game', teams: 0, goal: LADDER.length, time: 480, size: 10, ladder: 1, desc: `Every kill hands you the next of ${LADDER.length} weapons. The last one is a knife.` },
  snipers:{ name: 'Snipers Only', short: 'Snipers', teams: 1, goal: 35, time: 360, size: 10, only: ['longbow', 'striker', null], desc: 'Bolt-action rifles and steady hands. First to 35.' },
  duel:   { name: 'Duel 1v1', short: 'Duel', teams: 0, goal: 10, time: 300, size: 2, desc: 'One opponent, no early respawns. First to 10.' },
  conquer:{ name: 'Conquer', short: 'Conquer', teams: 1, goal: 4, time: 420, size: 62, big: 1, rules: 'conquer', maps: ['city', 'war', 'farm', 'rig', 'dust', 'frost', 'jungle', 'sakura', 'station', 'resort', 'stadium', 'kitchen', 'volcano', 'train'], desc: 'Thirty-one a side. Take points A, B, C and D and hold them. Whoever owns the most ground at the end wins.' },
  infect: { name: 'Infection', short: 'Infection', teams: 1, goal: 999, time: 300, size: 54, big: 1, rules: 'infect', map: 'farm', desc: 'Fifty-one birds hold a fort against three zombie chickens. A bite turns you. Keep them out for five minutes.' },
  naval:  { name: 'Naval Warfare', short: 'Naval', teams: 1, goal: 999, time: 600, size: 61, big: 1, rules: 'naval', map: 'sea', desc: 'Six ships in a storm, ten birds on each. Fire the cannons, board the others and sink them. Lose your ship and you swim with one life left.' },
  air:    { name: 'Aerial Assault', short: 'Aerial', teams: 0, goal: 999, time: 1500, size: 31, once: 1, air: 1, map: 'war', desc: 'Fifty jets over the trenches. Bail out before yours blows, then be the last bird standing. One life.' },
  empire: { name: 'Empire', short: 'Empire', teams: 1, goal: 999, time: 480, size: 100, big: 1, rules: 'empire', map: 'desert', desc: 'No guns. A hundred birds in the desert with spears, bows and horses, and an emperor on each side. Wait for the horn, charge, and pray when you hear the jets. Kill the whole other army to win.' },
};
export const MODE_IDS = ['tdm', 'air', 'ffa', 'ctf', 'gungame', 'snipers', 'duel', 'conquer', 'infect', 'naval', 'confirm', 'empire'];
for (const id of MODE_IDS) MODES[id].id = id;
/** The order on the PLAY page. */
export const MODE_ROW = ['tdm', 'empire', 'confirm', 'naval', 'conquer', 'infect', 'air', 'ffa', 'ctf', 'gungame', 'snipers', 'duel'], FRESH = new Set(['empire', 'confirm']);
export const BOT_LEVELS = {
  easy:   { name: 'Recruit', react: [0.55, 0.95], aim: 6.2, turn: 5.0, burst: 0.62, dmg: 0.40, lead: 0.3, hear: 14, ability: 0.25 },
  normal: { name: 'Regular', react: [0.34, 0.64], aim: 4.3, turn: 7.5, burst: 0.78, dmg: 0.60, lead: 0.6, hear: 20, ability: 0.5 },
  hard:   { name: 'Hardened', react: [0.20, 0.38], aim: 2.1, turn: 11,  burst: 0.90, dmg: 0.82, lead: 0.85, hear: 28, ability: 0.8 },
  insane: { name: 'Veteran', react: [0.11, 0.22], aim: 1.15, turn: 16, burst: 1.0, dmg: 1.0, lead: 1.0, hear: 40, ability: 1.0 },
};
/** Bots of any skill between the easiest (0) and the hardest (1): ranked play uses one for each rank. */
const KEYS = Object.keys(BOT_LEVELS), at = new Map();
export function botLevel(k) { k = Math.max(0, Math.min(1, k)); if (at.has(k)) return at.get(k); const f = k * (KEYS.length - 1), i = Math.min(KEYS.length - 2, Math.floor(f)), t = f - i, a = BOT_LEVELS[KEYS[i]], b = BOT_LEVELS[KEYS[i + 1]], o = {}, mix = (p, q) => p + (q - p) * t; for (const n in a) o[n] = n === 'name' ? a.name : Array.isArray(a[n]) ? a[n].map((v, j) => mix(v, b[n][j])) : mix(a[n], b[n]); at.set(k, o); return o; }
export const BOT_NAMES = ['Kovacs', 'Graves', 'Harlan_7', 'Reznik', 'Sable', 'Brandt', 'Mako', 'Wraith04', 'Hollis', 'Cutter', 'Mercer', 'Jackdaw', 'Stroud', 'Gunnar', 'Corvin', 'Decker', 'Maddox', 'Riggs', 'Lund', 'Falk', 'Oskar', 'Petrov', 'Crane', 'Bishop', 'Doyle', 'Moreau', 'Stahl', 'Varga', 'Talon', 'Blackwell', 'Haskell', 'Yates', 'Zhukov', 'last_light', 'headhunter', 'coldbore', 'two_tap', 'no_mercy', 'dead_reckon', 'Ashby', 'Thorne', 'Halden', 'Tull', 'Rook', 'Dusk', 'Vance', 'Drago', 'Quill', 'Kestrel9', 'Ivanov', 'Sorrow', 'Hatch', 'Boone', 'Nyland', 'Orlov', 'Pike', 'Renko', 'Sutter', 'Tamsin', 'Ulrich', 'Voss', 'Wilder', 'Yarrow', 'Zeller', 'nine_mil', 'overwatch', 'grey_man', 'roe_red', 'Karga', 'Lenz'];
