// Turns players, gear and match state into short lists of numbers, and checks everything that comes back from other people.
import { cleanMods } from '../data/mods.js';
import { TITLE_IDS } from '../data/titles.js';
import { FEAT_IDS } from '../data/feats.js';
import { WEAPONS, GUN_IDS, LADDER } from '../data/weapons.js';
import { SKIN_IDS } from '../data/skins.js';
import { ABILITY_IDS, PASSIVE_IDS } from '../data/abilities.js';
import { LETHALS, LETHAL_IDS, OTHER } from '../data/lethals.js';
import { MODE_IDS } from '../data/modes.js';
import { MAP_IDS } from '../world/env.js';
import { cleanLook, LOOK } from '../data/chickens.js';
import { cleanName } from '../meta/profile.js';
import { clamp, wrapPi } from '../util.js';

export const F = { ALIVE: 1, GROUND: 2, SLIDE: 4, SPRINT: 8, ADS: 16, SHIELD: 32, TONIC: 64, GHOST: 128, WET: 256, MENU: 512 };
const cm = v => Math.round(v * 100), mr = v => Math.round(v * 1000), int = (v, a, b, d = a) => { v = Math.round(+v); return Number.isFinite(v) ? clamp(v, a, b) : d; }, num = (v, a, b, d = 0) => { v = +v; return Number.isFinite(v) ? clamp(v, a, b) : d; };
const AB = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', enc = L => L.map(n => { n = Math.max(0, Math.min(3843, (n | 0) + 1)); return AB[Math.floor(n / 62)] + AB[n % 62]; }).join(''), dec = s => (String(s || '').slice(0, 48).match(/[0-9a-zA-Z]{2}/g) || []).map(c => AB.indexOf(c[0]) * 62 + AB.indexOf(c[1]) - 1);
/** A short, stable name for a connection. Everybody works out the same one. */
export function shortId(id) { let a = 2166136261, b = 5381; for (const c of String(id)) { const k = c.charCodeAt(0); a = Math.imul(a ^ k, 16777619); b = Math.imul(b, 33) ^ k; } return 'p' + (a >>> 0).toString(36) + ((b >>> 0) % 1296).toString(36); }

// ---- gear and looks: two characters for each choice
export const packLook = l => enc(cleanLook(l));
export const readLook = s => { const l = dec(s); return cleanLook(l.length ? l : null); };
const BENCH = g => [g[0], g[1], 'longbow', 'striker']; // the last two are what the one-gun modes hand out
const packMods = (g, m) => { const k = BENCH(g).map(i => ((m || {})[i] || '000000').padEnd(6, '0').slice(0, 6)).join(''); return /[^0]/.test(k) ? k : ''; };
export function packLoad(L) { const g = L.guns || [], s = L.skins || {}; return enc([0, 1, 2].map(i => GUN_IDS.indexOf(g[i])).concat([0, 1, 2].map(i => SKIN_IDS.indexOf(s[g[i]] || 'stock')), [0, 1, 2].map(i => ABILITY_IDS.indexOf((L.abil || [])[i])), [0, 1].map(i => PASSIVE_IDS.indexOf((L.pass || [])[i])), [LETHAL_IDS.indexOf(L.leth || 'frag')])) + packMods(g, L.mods); }
export function readLoad(s) {
  const n = dec(s), base = ['warden', 'striker', 'knife'], guns = base.map((d, i) => { const g = GUN_IDS[n[i]]; return g && WEAPONS[g].slot === i ? g : d; }), skins = {}; guns.forEach((g, i) => { skins[g] = SKIN_IDS[n[3 + i]] || 'stock'; }); const uniq = L => L.filter((x, i) => x && L.indexOf(x) === i), mods = {}, mk = String(s || '').slice(24, 48); BENCH(guns).forEach((g, i) => { const k = mods[g] || cleanMods(g, mk.slice(i * 6, i * 6 + 6)); if (k) mods[g] = k; });
  return { guns, skins, mods, abil: uniq([6, 7, 8].map(i => ABILITY_IDS[n[i]])), pass: uniq([9, 10].map(i => PASSIVE_IDS[n[i]])), leth: LETHAL_IDS[n[11]] || 'frag' };
}

// ---- who a player is
// title, badge and rank step next to a name
const packTag = t => t ? [TITLE_IDS.indexOf(t[0]), FEAT_IDS.indexOf(t[1]), t[2] ?? -1] : 0, readTag = t => Array.isArray(t) ? [TITLE_IDS[num(t[0], -1, 999, -1)] || '', FEAT_IDS[num(t[1], -1, 999, -1)] || '', Math.floor(num(t[2], -1, 23, -1))] : ['', '', -1];
export const packWho = (d, load, j, away, wait, tag) => ({ x: packTag(tag), n: cleanName(d.name) || 'Player', l: packLook(d.look), g: packLoad(load), v: d.lv, j, a: away ? 1 : 0, w: wait ? 1 : 0 });
/** The same for the lobby on the main menu, where nobody is in a match yet. */
export const packWear = (d, load, tag, r) => ({ l: packLook(d.look), g: packLoad(load), x: packTag(tag), v: d.lv, r });
export const readWear = (w, name) => ({ name, look: readLook(w && w.l), load: readLoad(w && w.g), tag: readTag(w && w.x), lv: int(w && w.v, 1, 9999, 1), r: int(w && w.r, 0, 99, 0) });
export function readWho(o) { if (!o || typeof o !== 'object') return null; return { name: cleanName(o.n) || 'Player', look: readLook(o.l), load: readLoad(o.g), tag: readTag(o.x), key: `${o.n}|${o.l}|${o.g}|${o.x}`, lv: int(o.v, 1, 9999, 1), j: num(o.j, 0, 9e15, 9e15), away: !!o.a, wait: !!o.w }; }

// ---- one player at one moment. People and bots who are not on the field only send two numbers.
export function row(a, id, shots) {
  if (!a.alive) return [id, a.inMenu ? F.MENU : 0]; const g = a.guns[a.slot] || { id: 'knife' };
  const f = F.ALIVE | (a.ground ? F.GROUND : 0) | (a.sliding ? F.SLIDE : 0) | (a.sprint ? F.SPRINT : 0) | (a.ads > .5 ? F.ADS : 0) | (a.shield > 0 ? F.SHIELD : 0) | (a.tonic > 0 ? F.TONIC : 0) | (a.ghost > 0 ? F.GHOST : 0) | (a.wet ? F.WET : 0);
  return [id, f, cm(a.x), cm(a.y), cm(a.z), mr(wrapPi(a.yaw + a.ry)), mr(clamp(a.pitch + a.rp, -1.55, 1.55)), GUN_IDS.indexOf(g.id), Math.max(0, SKIN_IDS.indexOf(g.skin || 'stock')), Math.ceil(a.hp), shots % 1000];
}
export function readRow(r, t) {
  if (!Array.isArray(r) || r.length < 2) return null; const f = int(r[1], 0, 1023, 0); if (!(f & F.ALIVE)) return { id: r[0], t, f }; if (r.length < 11) return null;
  return { id: r[0], t, f, x: num(r[2], -9000, 9000) / 100, y: num(r[3], -1500, 6000) / 100, z: num(r[4], -9000, 9000) / 100, yaw: wrapPi(num(r[5], -3200, 3200) / 1000), pitch: num(r[6], -1560, 1560) / 1000, gun: GUN_IDS[int(r[7], 0, GUN_IDS.length - 1)], skin: SKIN_IDS[int(r[8], 0, SKIN_IDS.length - 1)], hp: int(r[9], 1, 240, 200), n: int(r[10], 0, 999, 0) };
}

// ---- bots on the host's team sheet
export const packBots = (v, L) => [v, ...L.map(a => [a.id, a.name, a.team, packLook(a.look), packLoad(a.load), packTag(a.tag)])];
export function readBots(b) { if (!Array.isArray(b)) return null; const o = { v: num(b[0], 0, 1e9), list: [] }; for (const r of b.slice(1, 13)) if (Array.isArray(r) && /^b\d{1,5}$/.test(r[0])) o.list.push({ id: r[0], name: cleanName(r[1]) || 'Bot', team: r[2] ? 1 : 0, look: r[3], load: r[4], tag: r[5] }); return o; }
export const tagOf = readTag;

// ---- the match, as its host sees it
/** tally: for the big battles, turns everybody's numbers into one short string. */
export function packRound(s, mode, v, t, x, tally, bv) {
  const L = s.list, big = !!tally; return { v, x, ...(big ? { c: bv } : {}), q: t, n: s.round, m: MODE_IDS.indexOf(mode), a: MAP_IDS.indexOf(s.W.id), t: Math.round(s.left * 10), o: s.state === 'over' ? 1 : 0, s: s.score.map(Math.round), w: s.winner && s.state === 'over' ? [s.winner.team, s.winner.who] : 0, e: Math.round(s.endT * 10), f: s.flags.map(f => [f.by || 0, f.away ? 1 : 0, cm(f.x), cm(f.y), cm(f.z)]),
    h: L.filter(a => a.human).map(a => [a.id, a.team]), k: big ? tally(L) : L.map(a => [a.id, a.kills, a.deaths, a.assists, Math.round(a.dealt), a.rung, a.caps]) };
}
export function readRound(o) {
  if (!o || typeof o !== 'object' || !MODE_IDS[o.m] || !MAP_IDS[o.a]) return null; const A = (x, n) => Array.isArray(x) ? x.slice(0, n).filter(Array.isArray) : [], id = x => typeof x === 'string' ? x.slice(0, 16) : null, s = Array.isArray(o.s) ? o.s : [];
  return { v: num(o.v, 0, 1e12), x: id(o.x) || '', q: num(o.q, 0, 1e13), n: int(o.n, 0, 1e6), mode: MODE_IDS[o.m], map: MAP_IDS[o.a], left: num(o.t, 0, 9000) / 10, over: !!o.o, score: (MODE_IDS[o.m] === 'naval' ? [0, 1, 2, 3, 4, 5] : [0, 1]).map(i => int(s[i], 0, 999)), c: num(o.c, 0, 1e12), tally: typeof o.k === 'string' ? o.k.slice(0, 1200) : '', win: Array.isArray(o.w) ? { team: int(o.w[0], -1, 5), who: id(o.w[1]) } : null, end: num(o.e, 0, 600) / 10, flags: A(o.f, 2).map(f => ({ by: id(f[0]), away: !!f[1], x: num(f[2], -9000, 9000) / 100, y: num(f[3], -1500, 6000) / 100, z: num(f[4], -9000, 9000) / 100 })),
    people: A(o.h, 16).map(h => ({ id: id(h[0]), team: int(h[1], 0, 5) })).filter(h => h.id), stats: A(o.k, 24).map(k => ({ id: id(k[0]), kills: int(k[1], 0, 999), deaths: int(k[2], 0, 999), assists: int(k[3], 0, 999), dealt: int(k[4], 0, 1e6), rung: int(k[5], 0, LADDER.length), caps: int(k[6], 0, 99) })) };
}

const how = w => typeof w === 'string' && (Object.hasOwn(WEAPONS, w) || Object.hasOwn(LETHALS, w) || Object.hasOwn(OTHER, w) || w === 'orb' || w === 'shock' || w === 'blast'), AT3 = ['grapple', 'barrier', 'rewind', 'orb', 'blink', 'yank', 'smoke', 'stasis', 'medic', 'mortar', 'fireline', 'sentry'], nums = (m, a, b, max = 200) => m.slice(a, b).length === b - a && m.slice(a, b).every(v => typeof v === 'number' && Math.abs(v) < max);
/** Is this message about something the sender is allowed to decide? owns(id) says whether an actor is theirs. */
export function fair(m, owns, host, big) {
 
  if (!Array.isArray(m) || m.length > 10 || m.some(v => v !== null && typeof v !== 'number' && typeof v !== 'string' || typeof v === 'string' && v.length > 16 || typeof v === 'number' && !Number.isFinite(v))) return false; const [k, a, b] = m;
  switch (k) { case 'v': return host && a === 1 && Number.isInteger(b) && b >= 0; case 'h': return owns(a) && typeof m[3] === 'number' && how(m[5]) && Math.abs(m[6] || 0) + Math.abs(m[7] || 0) + Math.abs(m[8] || 0) < 60; case 'k': return owns(b) && how(m[3]); case 'w': return owns(a) && [2, 3, 4, 5].every(i => typeof m[i] === 'number' && Math.abs(m[i]) < (big ? 1200 : 99)); case 'a': return owns(a) && ABILITY_IDS.includes(b) && m.slice(3).every(v => typeof v === 'number' && Math.abs(v) < 200) && m.length >= (AT3.includes(b) ? 8 : 5);
    case 't': return owns(a) && Object.hasOwn(LETHALS, b) && nums(m, 3, 9) && Number.isInteger(m[9]); case 'g': return owns(a) && (typeof b === 'string' || typeof b === 'number') && [0, 1, 2, 3].includes(m[3]) && nums(m, 4, 7); case 'b': return owns(a) && how(b) && nums(m, 3, 7) && m[6] > 0 && m[6] < 15;
    case 'm': return owns(a) && !!(WEAPONS[b] && WEAPONS[b].melee); case 'r': return owns(a) && (b === 0 || b === 1); case 'e': return owns(a) && Number.isInteger(b) && b >= 0 && b < 12; case 'f': return host && (a === 3 ? typeof b === 'string' && typeof m[3] === 'string' : [0, 1, 2].includes(a) && [0, 1].includes(m[3]));
    // big battles only: work on a gate or a hull, a cannon fired, a hand on the wheel, and everything that flies
    case 'q': return !!big && owns(a) && Number.isInteger(b) && b >= 0 && b < 8 && nums(m, 3, 5, 3000); case 'c': return !!big && owns(a) && Number.isInteger(b) && b >= 0 && b < 48 && nums(m, 3, 9, 400); case 'y': return !!big && owns(a) && Number.isInteger(b) && b >= 0 && b < 6 && nums(m, 3, 5, 2);
    case 'j': return !!big && (a === null || typeof a === 'string') && typeof b === 'string' && nums(m, 3, 4, 200); case 'z': return !!big && (a === null || typeof a === 'string') && typeof b === 'string'; case 'o': return !!big && typeof a === 'string' && (b === null || typeof b === 'string') && nums(m, 3, 9, 1200); } return false;
}
