// Everything a player keeps between visits: money, level, weapons, skins, quests, rewards, stats and settings.
// Pure rules, no page code, so it can be tested on its own. Whoever creates it supplies a place to save to.
import { MODS, MOD_IDS, fits, keyOf, modsOf, refit } from '../data/mods.js';
import { rude } from '../data/names.js';
import { WEAPONS, GUN_IDS } from '../data/weapons.js';
import { ABILITIES, ABILITY_IDS, PASSIVES, RARITY, passiveOdds } from '../data/abilities.js';
import { SKINS, SKIN_IDS, LOOT_SKINS, SHOP_SKINS, isFin, CASES, DUPE } from '../data/skins.js';
import { LETHALS, LETHAL_IDS, lethalOdds } from '../data/lethals.js';
import { FEATS } from '../data/feats.js';
import { PADKEYS } from '../data/pad.js';
import { DAILY, WHEEL, QUESTS, BUNDLES, CODES, GIFTS, PASS, xpFor, levelGift } from '../data/rewards.js';
import { DEFAULT_LOOK, cleanLook, CHICKENS, CHICKEN_IDS, CRATE_CHICKENS, SHOP_CHICKENS, lookOf, skinOf, stylesOf } from '../data/chickens.js';
import { TITLES, TITLE_IDS, CRATE_TITLES, SHOP_TITLES } from '../data/titles.js';
import { TOP, STEP, rankOf, rankPrize } from '../data/ranks.js';
import { MAP_IDS } from '../world/env.js';
import { MODES, BOT_LEVELS } from '../data/modes.js';
import { fmt, makeRng, pickWeighted } from '../util.js';

export const SPIN_EVERY = 30 * 60e3, VIP_COST = 2500, TRADE_N = 5, PASSIVE_COST = 250, RAR = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const SETTINGS = { quality: 'auto', cap: 'auto', fov: 78, sens: 1, adsSens: .75, invert: false, master: .8, sfx: 1, music: .5, ui: .8, cross: '#ffffff', crossSize: 1, crossDot: true, nums: true, bob: 1, shake: 1, lines: 1, autoSprint: false, toggleAds: false, bots: 'normal', mode: 'tdm', map: 'canal', radar: true, fps: false, chase: false, padSens: 1, padDead: .1, padAssist: true, pad: {}, rumble: 1, keys: {} };
const CRATE_T = Object.fromEntries(CRATE_TITLES.map(k => [k, TITLES[k]]));
const CTL = 2; // raised when the default keys change, so old saves pick up the new ones
const FREE = GUN_IDS.filter(id => !WEAPONS[id].price), fresh = () => ({ roster: 3,
  v: 1, t: 0, name: '', look: DEFAULT_LOOK.slice(), sty: {}, fin: [], titles: ['fresh'], title: '', badge: '', rp: 0, rpt: 0, rg: [], coins: 0, gems: 0, spins: 1, xp: 0, lv: 1, vip: 0, guns: FREE.slice(), abil: ABILITY_IDS.filter(id => ABILITIES[id].price === 0), leths: ['frag'], used: [], won: [], ach: {}, achd: [], achc: [], pass: ['greased'], skins: {}, eq: {}, birds: ['recruit'], mods: [], fit: {}, tier: [], dev: 0, ctl: CTL, load: { guns: ['warden', 'striker', 'knife'], abil: ['gust', 'uplift', 'tonic'], pass: ['greased', null], leth: 'frag' }, cases: { silver: 0, gold: 0, diamond: 0, chicken: 0, ability: 0, lethal: 0, title: 0 },
  quests: [{ id: 'shotty', p: 0 }, { id: 'emote', p: 0 }, { id: 'slide', p: 0 }], qnext: 3, daily: { n: 0, day: '' }, wheel: 0, gifts: { day: '', sec: 0, got: 0 }, codes: [], bought: {}, streak: 0, stats: { kills: 0, deaths: 0, assists: 0, heads: 0, dmg: 0, matches: 0, wins: 0, streak: 0, best: 0, mvp: 0, time: 0, coins: 0, caps: 0, jets: 0, points: 0, sunk: 0, bites: 0, ranked: 0, rwins: 0 }, seen: {}, set: { ...SETTINGS } });
export const dayOf = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const untilMidnight = (t = Date.now()) => { const d = new Date(t); return (new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d) / 1000; };
const shown = new Map();
/** A name as others may see it. One with bad words in it comes out empty. */
export function cleanName(s) { s = String(s || '').slice(0, 64); let n = shown.get(s); if (n !== undefined) return n; n = s.normalize('NFKC').replace(/[^\p{L}\p{N}_\-. ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16); if (rude(n)) n = ''; if (shown.size > 500) shown.clear(); shown.set(s, n); return n; }
/** Take a reward apart into single things. */
export const pieces = r => [r.skin && { skin: r.skin }, r.fin && { fin: r.fin }, r.title && { title: r.title }, r.bird && { bird: r.bird }, r.gun && { gun: r.gun }, r.ability && { ability: r.ability }, r.lethal && { lethal: r.lethal }, r.case && { case: r.case, n: r.n || 1 }, r.gems && { gems: r.gems }, r.spins && { spins: r.spins }, r.coins && { coins: r.coins }, r.xp && { xp: r.xp }].filter(Boolean).map(q => ({ ...q, ...(r.dupe ? { dupe: r.dupe } : {}), ...(r.fresh ? { fresh: 1 } : {}) }));
/** Words for a reward: ['5,000 Coins', icon, colour, rarity]. */
export function rewardWords(r) {
  if (r.fin) { const S = SKINS[r.fin]; return [S.name, 'cloth', RARITY[S.rarity].color, S.rarity]; } if (r.title) { const S = TITLES[r.title]; return [S.name, 'tag', RARITY[S.rarity].color, S.rarity]; }
  if (r.skin) { const S = SKINS[r.skin[1]]; return [`${S.name} ${WEAPONS[r.skin[0]].name}`, 'cloth', RARITY[S.rarity].color, S.rarity]; } if (r.bird) { const B = CHICKENS[r.bird]; return [B.name, 'bird', RARITY[B.rarity].color, B.rarity]; } if (r.gun) return [WEAPONS[r.gun].name, 'pistol', '#a9b4c0', 'common'];
  if (r.ability) { const A = ABILITIES[r.ability]; return [A.name, A.icon, RARITY[A.rarity || 'common'].color, A.rarity || 'common']; } if (r.lethal) { const A = LETHALS[r.lethal]; return [A.name, 'lethal', RARITY[A.rarity].color, A.rarity]; }
  if (r.case) { const n = r.n || 1, C = CASES[r.case]; return [(n > 1 ? n + ' x ' : '') + C.name, r.case, C.c[0], { silver: 'common', gold: 'legendary', diamond: 'epic', chicken: 'mythic', ability: 'rare', lethal: 'rare', title: 'epic' }[r.case]]; } if (r.gems) return [`${fmt(r.gems)} Diamonds`, 'gem', '#7fc4e8', 'rare']; if (r.spins) return [`${r.spins} ${r.spins > 1 ? 'Rolls' : 'Roll'}`, 'spin', '#a56be0', 'epic'];
  if (r.coins) return [`${fmt(r.coins)} Coins`, 'coin', '#e0b04a', r.coins >= 30000 ? 'legendary' : 'common']; if (r.xp) return [`${fmt(r.xp)} XP`, 'xp', '#d3d8de', 'common']; return ['', 'target', '#fff', 'common'];
}
// One code is kept as a slow, salted fingerprint only, so that reading this file does not give it away.
const MARK = { s: 'e547b9fa4a11728e93e660d536fe9140', h: '8312603b1971df7dc9c9181d8770b458d1291e4ab6ce50f79752eb7db0cc2f40', n: 4000000 };
const hex = b => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join(''), unhex = t => new Uint8Array(t.match(/../g).map(v => parseInt(v, 16)));
async function marked(c) { const q = globalThis.crypto && crypto.subtle; if (!q) return false; const k = await q.importKey('raw', new TextEncoder().encode(c), 'PBKDF2', false, ['deriveBits']); return hex(await q.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(MARK.s), iterations: MARK.n }, k, 256)) === MARK.h; }

/** Saves from before the second roster: birds that were replaced become the new ones, the country bird is paid back, and the look follows. */
const SWAP = { paper: 'cartoon', mercury: 'wood', buff: 'parrot' }, GONE = 48;
function moved(s) {
  const o = { ...s, roster: 2 }, L = Array.isArray(s.birds) ? s.birds : []; if (L.includes('country')) o.coins = (+s.coins || 0) + 40000; o.birds = Array.isArray(s.birds) ? [...new Set(L.filter(b => b !== 'country').map(b => SWAP[b] || b))] : s.birds;
  if (Array.isArray(s.look)) { const n = +s.look[0] | 0; o.look = n === GONE ? [0, 0] : [n > GONE ? n - 1 : n, s.look[1] | 0]; } return o;
}

export class Profile {
  constructor(o = {}) { this.now = o.now || (() => Date.now()); this.rnd = o.rnd || Math.random; this.store = o.store || null; this.fns = new Set(); this.d = fresh(); this.dirty = false; this.isNew = true; this.boost = 1; }
  on(f) { this.fns.add(f); return () => this.fns.delete(f); }
  touch(k) { this.dirty = true; this.d.t = this.now(); for (const f of this.fns) f(k); }

  // ---------------------------------------------------------------------------------------------- loading and saving
  /** Accept saved data, dropping anything that does not make sense. */
  load(s) {
    if (s && typeof s === 'object' && s.v === 1 && (s.roster | 0) < 2) s = moved(s); if (s && typeof s === 'object' && s.v === 1 && (s.roster | 0) < 3 && Array.isArray(s.birds)) s = { ...s, roster: 3, birds: [...new Set(s.birds.map(b => b === 'pixel' ? 'dragon' : b))] };
    if (!s || typeof s !== 'object' || s.v !== 1) return false; const d = fresh(), num = (v, a, b, z) => Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.floor(+v))) : z, ids = (l, ok, z) => { const o = Array.isArray(l) ? [...new Set(l.filter(x => ok(x)))] : []; for (const q of z) if (!o.includes(q)) o.push(q); return o; };
    d.t = num(s.t, 0, 9e15, 0); d.name = cleanName(s.name); d.birds = ids(s.birds, x => CHICKENS[x], ['recruit']); d.look = Array.isArray(s.birds) ? cleanLook(s.look) : DEFAULT_LOOK.slice(); if (!d.birds.includes(skinOf(d.look))) d.look = lookOf('recruit'); for (const b in s.sty || {}) { const S = stylesOf(b), n = num(s.sty[b], 0, 999, 0); if (S && n < S.list.length) d.sty[b] = n; } if (stylesOf(skinOf(d.look))) d.sty[skinOf(d.look)] = d.look[1]; d.fin = ids(s.fin, isFin, []); for (const l of Object.values(s.skins || {})) if (Array.isArray(l)) for (const x of l) if (isFin(x) && !d.fin.includes(x)) d.fin.push(x); d.rp = num(s.rp, 0, 1e6, 0); d.rpt = Math.max(d.rp, num(s.rpt, 0, 1e6, 0)); d.rg = ids(s.rg, x => Number.isInteger(x) && x >= 0 && x <= TOP, []); d.titles = ids(s.titles, x => TITLES[x], ['fresh']); d.tier = (Array.isArray(s.tier) ? s.tier : []).filter((x, i, a) => Number.isInteger(x) && x >= 0 && x < PASS.length && a.indexOf(x) === i); for (const i of d.tier) if (PASS[i].title && !d.titles.includes(PASS[i].title)) d.titles.push(PASS[i].title); d.title = d.titles.includes(s.title) ? s.title : ''; d.dev = s.dev ? 1 : 0; for (const k of ['coins', 'gems', 'spins']) d[k] = num(s[k], 0, 1e12, 0); d.lv = num(s.lv, 1, 9999, 1); d.xp = num(s.xp, 0, 1e9, 0); d.vip = s.vip ? 1 : 0; d.guns = ids(s.guns, x => WEAPONS[x], FREE); d.abil = ids(s.abil, x => ABILITIES[x], d.abil); d.pass = ids(s.pass, x => PASSIVES[x], ['greased']); d.leths = ids(s.leths, x => LETHALS[x], ['frag']); d.used = ids(s.used, x => typeof x === 'string' && x.length < 16, []).slice(0, 120); d.won = ids(s.won, x => MAP_IDS.includes(x), []); for (const f of FEATS) { const n = num((s.ach || {})[f.id], 0, 1e9, 0); if (n) d.ach[f.id] = n; } const fid = x => FEATS.some(f => f.id === x); d.achd = ids(s.achd, fid, []); d.achc = ids(s.achc, fid, []); d.badge = d.achd.includes(s.badge) || d.achc.includes(s.badge) ? s.badge : '';
    for (const g of GUN_IDS) { const l = ids((s.skins || {})[g], x => SKINS[x] && x !== 'stock' && !isFin(x), []); if (l.length) d.skins[g] = l; const e = (s.eq || {})[g]; if (e && (l.includes(e) || d.fin.includes(e))) d.eq[g] = e; }
    d.mods = ids(s.mods, x => MODS[x], []); for (const g of GUN_IDS) { const k = keyOf(modsOf(g, typeof (s.fit || {})[g] === 'string' ? s.fit[g] : '').filter(q => d.mods.includes(q))); if (k) d.fit[g] = k; }
    const L = s.load || {}; d.load.guns = [0, 1, 2].map(i => { const g = (L.guns || [])[i]; return WEAPONS[g] && WEAPONS[g].slot === i && d.guns.includes(g) ? g : d.load.guns[i]; }); const ab = (Array.isArray(L.abil) ? L.abil : []).filter((x, i, a) => d.abil.includes(x) && a.indexOf(x) === i).slice(0, 3); for (const x of d.abil) if (ab.length < 3 && !ab.includes(x)) ab.push(x); d.load.abil = ab; d.load.pass = [0, 1].map(i => { const x = (L.pass || [])[i]; return d.pass.includes(x) ? x : null; }); if (d.load.pass[0] === d.load.pass[1]) d.load.pass[1] = null; if (d.leths.includes(L.leth)) d.load.leth = L.leth;
    for (const k in d.cases) d.cases[k] = num((s.cases || {})[k], 0, 99999, 0); const q = (Array.isArray(s.quests) ? s.quests : []).filter(x => x && QUESTS.some(y => y.id === x.id)).slice(0, 3).map(x => ({ id: x.id, p: num(x.p, 0, 1e9, 0) })); if (q.length === 3 && new Set(q.map(x => x.id)).size === 3) d.quests = q; d.qnext = num(s.qnext, 0, 1e6, 3);
    const dl = s.daily || {}, g = s.gifts || {}; d.daily = { n: num(dl.n, 0, 1e6, 0), day: String(dl.day || '').slice(0, 12) }; d.wheel = num(s.wheel, 0, 9e15, 0); d.gifts = { day: String(g.day || '').slice(0, 12), sec: num(g.sec, 0, 1e6, 0), got: num(g.got, 0, GIFTS.length, 0) }; d.codes = (Array.isArray(s.codes) ? s.codes : []).filter(c => CODES[c]); d.bought = { ...(s.bought || {}) }; d.streak = num(s.streak, 0, 1e6, 0); for (const k in d.stats) d.stats[k] = num((s.stats || {})[k], 0, 1e12, 0); d.seen = { ...(s.seen || {}) };
    const S = { ...(s.set || {}) }; if (s.ctl !== CTL) { delete S.keys; delete S.autoSprint; } for (const k in SETTINGS) if (typeof S[k] === typeof SETTINGS[k]) d.set[k] = S[k]; if (!BOT_LEVELS[d.set.bots]) d.set.bots = 'normal'; if (!MODES[d.set.mode]) d.set.mode = 'tdm'; if (!MAP_IDS.includes(d.set.map)) d.set.map = 'canal'; d.set.pad = Object.fromEntries(Object.entries(d.set.pad || {}).filter(([k, v]) => k in PADKEYS && Number.isInteger(v) && v >= 0 && v < 18)); d.set.keys = Object.fromEntries(Object.entries(d.set.keys || {}).filter(([k, v]) => typeof v === 'string' && /^\w{1,20}$/.test(k + v.slice(0, 1)))); for (const [k, a, b] of [['fov', 60, 110], ['sens', .05, 5], ['adsSens', .1, 2], ['padSens', .2, 3], ['padDead', .02, .4], ['master', 0, 1], ['sfx', 0, 1], ['music', 0, 1], ['ui', 0, 1], ['crossSize', .5, 2], ['bob', 0, 1], ['shake', 0, 1], ['lines', 0, 1]]) d.set[k] = Math.min(b, Math.max(a, d.set[k])); if (!/^#[0-9a-f]{6}$/i.test(d.set.cross)) d.set.cross = '#ffffff';
    this.d = d; this.isNew = false; this.touch('load'); this.dirty = false; return true;
  }
  async open() { if (!this.store) return; try { const s = await this.store.load(); if (s) this.load(s); } catch { /* start fresh */ } }
  save() { if (!this.store || !this.dirty) return; this.dirty = false; try { const p = this.store.save(this.d); if (p && p.catch) p.catch(() => { this.dirty = true; }); } catch { this.dirty = true; } }

  // ---------------------------------------------------------------------------------------------------------- money
  can(c) { return this.d.coins >= (c.coins || 0) && this.d.gems >= (c.gems || 0); }
  pay(c) { if (!this.can(c)) return false; this.d.coins -= c.coins || 0; this.d.gems -= c.gems || 0; this.touch('money'); return true; }
  /** Hand over a reward. Returns what was actually received, piece by piece (something you already own turns into coins). */
  give(r) {
    const d = this.d, out = []; for (const q of pieces(r)) {
      if (q.coins) { d.coins += q.coins; d.stats.coins += q.coins; } else if (q.gems) d.gems += q.gems; else if (q.spins) d.spins += q.spins; else if (q.case) d.cases[q.case] += q.n;
      else if (q.fin) { if (d.fin.includes(q.fin)) d.coins += q.dupe = DUPE[SKINS[q.fin].rarity]; else { d.fin.push(q.fin); d.seen['f_' + q.fin] = 0; q.fresh = 1; } }
      else if (q.title) { if (d.titles.includes(q.title)) d.coins += q.dupe = Math.round(DUPE[TITLES[q.title].rarity] / 2); else { d.titles.push(q.title); q.fresh = 1; if (!d.title) d.title = q.title; } }
      else if (q.gun) { if (!d.guns.includes(q.gun)) d.guns.push(q.gun); }
      else if (q.skin) { const [g, s] = q.skin, own = d.skins[g] || (d.skins[g] = []); if (own.includes(s)) d.coins += q.dupe = DUPE[SKINS[s].rarity]; else { own.push(s); d.seen[g + s] = 0; q.fresh = 1; } }
      else if (q.bird) { if (d.birds.includes(q.bird)) d.coins += q.dupe = DUPE[CHICKENS[q.bird].rarity]; else { d.birds.push(q.bird); d.seen['b_' + q.bird] = 0; q.fresh = 1; } }
      else if (q.ability) { if (d.abil.includes(q.ability)) d.coins += q.dupe = DUPE[ABILITIES[q.ability].rarity || 'common']; else { d.abil.push(q.ability); q.fresh = 1; } } else if (q.lethal) { if (d.leths.includes(q.lethal)) d.coins += q.dupe = DUPE[LETHALS[q.lethal].rarity]; else { d.leths.push(q.lethal); q.fresh = 1; } } out.push(q); }
    this.touch('money'); return out;
  }
  coins(n) { this.d.coins += n; this.d.stats.coins += n; this.touch('money'); }
  /** Experience. Returns the list of levels gained with their gifts. */
  addXp(n) { const d = this.d, up = []; d.xp += n; while (d.xp >= xpFor(d.lv)) { d.xp -= xpFor(d.lv); d.lv++; const g = levelGift(d.lv); this.give(g); up.push({ lv: d.lv, give: g }); } this.touch('xp'); return up; }

  // -------------------------------------------------------------------------------------------------- owning and wearing
  owns(kind, id, skin) { const d = this.d; return kind === 'gun' ? d.guns.includes(id) : kind === 'ability' ? d.abil.includes(id) : kind === 'passive' ? d.pass.includes(id) : kind === 'bird' ? d.birds.includes(id) : kind === 'lethal' ? d.leths.includes(id) : kind === 'mod' ? d.mods.includes(id) : kind === 'skin' ? skin === 'stock' || d.fin.includes(skin) || (d.skins[id] || []).includes(skin) : kind === 'fin' ? d.fin.includes(id) : kind === 'title' ? d.titles.includes(id) : false; }
  buyGun(id) { const w = WEAPONS[id]; if (!w || this.owns('gun', id) || !this.pay({ coins: w.price })) return false; this.d.guns.push(id); this.d.load.guns[w.slot] = id; this.touch('load'); return true; }
  /** Parts from the mod bench: bought once, and they go on every gun that takes them. */
  buyMod(id, g) { const M = MODS[id]; if (!M || this.owns('mod', id) || !this.pay({ coins: M.price })) return false; this.d.mods.push(id); this.fitMod(g, M.slot, id); return true; }
  modsOf(g) { return this.d.fit[g] || ''; }
  fitMod(g, slot, id) { if (id && (!this.owns('mod', id) || !fits(g, id))) return false; const k = refit(g, this.modsOf(g), slot, id); if (k) this.d.fit[g] = k; else delete this.d.fit[g]; this.touch('load'); return true; }
  buyAbility(id) { const a = ABILITIES[id]; if (!a || !a.price || this.owns('ability', id) || !this.pay({ coins: a.price })) return false; this.d.abil.push(id); this.touch('load'); return true; }
  /** A shop finish: bought once, fits every weapon. It goes straight onto the three weapons being carried. */
  buyFin(s) { const k = SKINS[s]; if (!k || !k.shop || this.owns('fin', s) || !this.pay({ coins: k.price })) return null; for (const g of this.d.load.guns) this.d.eq[g] = s; return this.give({ fin: s }); }
  buyTitle(t) { const k = TITLES[t]; if (!k || k.from !== 'shop' || this.owns('title', t) || !this.pay({ coins: k.price })) return null; const g = this.give({ title: t }); this.wearTitle(t); return g; }
  wearTitle(t) { if (t && !this.owns('title', t)) return false; this.d.title = t || ''; this.touch('look'); return true; }
  /** Show an achievement next to your name. Only finished ones. */
  wearBadge(id) { if (id && !this.d.achd.includes(id) && !this.d.achc.includes(id)) return false; this.d.badge = id || ''; this.touch('look'); return true; }
  /** What others see next to the name: title, badge, rank step (only in ranked). */
  tag(ranked) { const d = this.d; return [d.title, d.badge, ranked ? rankOf(d.rp).i : -1]; }
  /** Ranked play: points won or lost. You can drop steps, but never out of a rank you have reached. Whatever a finished step pays is handed over here. */
  rank(p, won, done = true) {
    const d = this.d, from = d.rp, a = rankOf(from); d.rp = Math.max(a.r * 3 * STEP, from + p); d.rpt = Math.max(d.rpt, d.rp); if (done) { d.stats.ranked++; if (won) d.stats.rwins++; } const got = this.rankGifts(); this.progress('ranked', { won }); this.touch('look'); return { from, to: d.rp, p: d.rp - from, a, b: rankOf(d.rp), got };
  }
  /** Every step that is behind us and has not been paid out yet. */
  rankGifts() { const d = this.d, got = []; for (let i = 0; i <= TOP; i++) if (d.rpt >= (i + 1) * STEP && !d.rg.includes(i)) { d.rg.push(i); got.push(...this.give(rankPrize(i))); } return got; }
  /** Put a finish that fits everything on the weapons being carried, or on all of them. */
  equipFin(s, all) { if (!this.owns('fin', s)) return false; for (const g of all ? GUN_IDS : this.d.load.guns) this.d.eq[g] = s; delete this.d.seen['f_' + s]; this.touch('load'); return true; }
  /** Shop chickens and locker chickens are sold; every other one has to be found or earned. */
  buyBird(id) { const c = CHICKENS[id]; if (!c || !c.shop && !c.lock || this.owns('bird', id) || !this.pay({ coins: c.price })) return null; const g = this.give({ bird: id }); this.wear(id); return g; }
  /** The style last picked for a chicken that has several. */
  styleOf(id) { return stylesOf(id) ? this.d.sty[id] || 0 : 0; }
  wear(id, sty) { if (!this.owns('bird', id)) return false; delete this.d.seen['b_' + id]; if (stylesOf(id)) this.d.sty[id] = sty ?? this.styleOf(id); this.d.look = lookOf(id, this.styleOf(id)); this.touch('look'); return true; }
  get bird() { return skinOf(this.d.look); }
  /** Finishes and chickens that have not been looked at yet. */
  fresh() { const d = this.d; return this.allSkins().filter(([g, s]) => d.seen[g + s] === 0).length + d.fin.filter(b => d.seen['f_' + b] === 0).length + d.birds.filter(b => d.seen['b_' + b] === 0).length; }
  /** Somebody has looked at something new: it stops counting on the badge. */
  look(k) { if (this.d.seen[k] !== 0) return; delete this.d.seen[k]; this.touch('seen'); }
  buyVip() { if (this.d.vip || !this.pay({ gems: VIP_COST })) return false; this.d.vip = 1; this.touch('money'); return true; }
  buyBundle(id) { const b = BUNDLES.find(x => x.id === id); if (!b || this.d.bought[id] || !this.pay({ gems: b.gems })) return null; const o = []; for (const i of b.items) o.push(...this.give(i)); this.d.bought[id] = (this.d.bought[id] || 0) + 1; return o; }
  equipGun(id) { const w = WEAPONS[id]; if (!w || !this.owns('gun', id)) return false; this.d.load.guns[w.slot] = id; this.touch('load'); return true; }
  equipSkin(g, s) { if (!this.owns('skin', g, s)) return false; if (s === 'stock') delete this.d.eq[g]; else this.d.eq[g] = s; this.touch('load'); return true; }
  equipAbility(slot, id) { const l = this.d.load.abil; if (!this.owns('ability', id)) return false; const j = l.indexOf(id); if (j >= 0) l[j] = l[slot]; l[slot] = id; this.touch('load'); return true; }
  equipPassive(slot, id) { const l = this.d.load.pass; if (id && !this.owns('passive', id)) return false; const j = id ? l.indexOf(id) : -1; if (j >= 0) l[j] = l[slot]; l[slot] = id || null; this.touch('load'); return true; }
  equipLethal(id) { if (!this.owns('lethal', id)) return false; this.d.load.leth = id; this.touch('load'); return true; }
  /** What the match needs to know. */
  loadout() { const L = this.d.load; return { guns: L.guns.slice(), skins: Object.fromEntries(L.guns.map(g => [g, this.d.eq[g] || 'stock'])), mods: Object.fromEntries([...L.guns, 'longbow', 'striker'].map(g => [g, this.modsOf(g)]).filter(q => q[1])), abil: L.abil.slice(), pass: L.pass.filter(Boolean), leth: L.leth }; }

  // -------------------------------------------------------------------------------------------------------- lucky things
  /** Choose a skin and a weapon for a case. */
  _roll(odds) { const r = pickWeighted(RAR.map(k => ({ k, w: odds[k] || 0 })), this.rnd()).k, L = LOOT_SKINS.filter(s => SKINS[s].rarity === r), s = L[Math.floor(this.rnd() * L.length)], g = GUN_IDS[Math.floor(this.rnd() * GUN_IDS.length)]; return [g, s]; }
  _bird(odds) { const r = pickWeighted(RAR.map(k => ({ k, w: odds[k] || 0 })), this.rnd()).k, L = CRATE_CHICKENS.filter(b => CHICKENS[b].rarity === r); return L[Math.floor(this.rnd() * L.length)]; }
  /** One thing from a list of definitions, by rarity. */
  _pick(odds, defs) { const r = pickWeighted(RAR.map(k => ({ k, w: odds[k] || 0 })), this.rnd()).k, L = Object.keys(defs).filter(k => defs[k].rarity === r); return L[Math.floor(this.rnd() * L.length)]; }
  /** Open a crate. The result is settled here; reel is what the animation shows, with the prize at position `at`. */
  openCase(id) { const c = CASES[id], d = this.d; if (d.cases[id] > 0) d.cases[id]--; else if (!this.pay(c.cost)) return null; const one = { bird: () => ({ bird: this._bird(c.odds) }), skin: () => ({ skin: this._roll(c.odds) }), ability: () => ({ ability: this._pick(c.odds, ABILITIES) }), lethal: () => ({ lethal: this._pick(c.odds, LETHALS) }), title: () => ({ title: this._pick(c.odds, CRATE_T) }) }[c.kind], win = one(), reel = Array.from({ length: 48 }, (_, i) => i === 42 ? win : one()), got = this.give(win)[0]; this.progress('crate'); this.touch('case'); return { reel, at: 42, ...got }; }
  spinPassive(paid) { const d = this.d; if (paid ? !this.pay({ gems: PASSIVE_COST }) : d.spins < 1) return null; if (!paid) d.spins--; const p = pickWeighted(passiveOdds(), this.rnd()).id, own = d.pass.includes(p); let c = 0; if (own) { c = Math.round(DUPE[PASSIVES[p].rarity] / 2); this.coins(c); } else { d.pass.push(p); const e = d.load.pass.indexOf(null); if (e >= 0) d.load.pass[e] = p; } this.touch('load'); return { id: p, dupe: c }; }
  spinLethal(paid) { const d = this.d; if (paid ? !this.pay({ gems: PASSIVE_COST }) : d.spins < 1) return null; if (!paid) d.spins--; const p = pickWeighted(lethalOdds(), this.rnd()).id, own = d.leths.includes(p); let c = 0; if (own) { c = Math.round(DUPE[LETHALS[p].rarity] / 2); this.coins(c); } else d.leths.push(p); this.touch('load'); return { id: p, dupe: c }; }
  wheelLeft() { return Math.max(0, (this.d.wheel + SPIN_EVERY - this.now()) / 1000); }
  spinWheel() { if (this.wheelLeft() > 0) return null; const w = pickWeighted(WHEEL, this.rnd()), i = WHEEL.indexOf(w); this.d.wheel = this.now(); this.progress('wheel'); return { i, got: this.give(w)[0] }; }
  /** Five skins of one rarity become one of the next. */
  tradeUp(list) { const d = this.d; if (list.length !== TRADE_N || new Set(list.map(l => l.join())).size !== TRADE_N) return null; const r = SKINS[list[0][1]].rarity, i = RAR.indexOf(r); if (i < 0 || i >= RAR.length - 1 || !list.every(([g, s]) => SKINS[s].rarity === r && this.owns('skin', g, s) && this.loose(s))) return null; for (const [g, s] of list) this.lose(g, s); const L = LOOT_SKINS.filter(s => SKINS[s].rarity === RAR[i + 1]), skin = [GUN_IDS[Math.floor(this.rnd() * GUN_IDS.length)], L[Math.floor(this.rnd() * L.length)]]; const got = this.give({ skin })[0]; this.progress('trade'); void d; return got; }
  /** Battle pass finishes stay with whoever earned them. */
  loose(s) { return s !== 'stock' && !SKINS[s].pass && !isFin(s); }
  lose(g, s) { const d = this.d; d.skins[g] = (d.skins[g] || []).filter(x => x !== s); if (!d.skins[g].length) delete d.skins[g]; if (d.eq[g] === s) delete d.eq[g]; this.touch('load'); }
  allSkins() { const o = []; for (const g of GUN_IDS) for (const s of this.d.skins[g] || []) o.push([g, s]); return o.sort((a, b) => RAR.indexOf(SKINS[b[1]].rarity) - RAR.indexOf(SKINS[a[1]].rarity)); }

  // ------------------------------------------------------------------------------------------------------------- rewards
  dailyReady() { return this.d.daily.day !== dayOf(this.now()); }
  /** Which of the seven days is next, or was just taken. */
  dailyIndex() { return this.dailyReady() ? this.d.daily.n % 7 : (this.d.daily.n - 1) % 7; }
  claimDaily() { if (!this.dailyReady()) return null; const r = DAILY[this.d.daily.n % 7]; this.d.daily = { n: this.d.daily.n + 1, day: dayOf(this.now()) }; return this.give(r); }
  async redeem(code) { const c = String(code || '').toUpperCase().replace(/\s/g, ''); if (!c) return { err: 'Type a code first' }; if (!Object.hasOwn(CODES, c)) { if (await marked(c)) { this.d.dev = 1; this.touch('dev'); return { dev: 1 }; } return { err: 'That code does not work' }; } if (this.d.codes.includes(c)) return { err: 'You already used that code' }; this.d.codes.push(c); return { got: this.give(CODES[c]) }; }

  // ------------------------------------------------------------------------------------------------------------ battle pass
  /** How many tiers this player has reached. */
  get tiers() { return Math.min(PASS.length, this.d.lv); }
  tierState(i) { return this.d.tier.includes(i) ? 'got' : i < this.tiers ? 'ready' : 'lock'; }
  passReady() { let n = 0; for (let i = 0; i < this.tiers; i++) if (!this.d.tier.includes(i)) n++; return n; }
  claimTier(i) { if (this.tierState(i) !== 'ready') return null; this.d.tier.push(i); const r = PASS[i]; if (r.skin && !this.d.guns.includes(r.skin[0])) this.d.guns.push(r.skin[0]); return this.give(r); }
  claimTiers() { const o = []; for (let i = 0; i < this.tiers; i++) { const g = this.claimTier(i); if (g) o.push(...g); } return o; }

  // -------------------------------------------------------------------------------------------------------- developer tools
  /** Only does anything once the tools are unlocked on this account. */
  tool(k, v) {
    const d = this.d; if (!d.dev) return false; const n = Math.max(0, Math.min(1e12, Math.floor(+v) || 0));
    if (k === 'coins' || k === 'gems' || k === 'spins') d[k] = n; else if (k === 'level') { d.lv = Math.max(1, Math.min(9999, n)); d.xp = 0; } else if (k === 'guns') d.guns = GUN_IDS.slice(); else if (k === 'abil') d.abil = ABILITY_IDS.slice(); else if (k === 'perks') d.pass = Object.keys(PASSIVES); else if (k === 'birds') d.birds = CHICKEN_IDS.slice(); else if (k === 'leths') d.leths = LETHAL_IDS.slice(); else if (k === 'mods') d.mods = MOD_IDS.slice();
    else if (k === 'skins') for (const g of GUN_IDS) d.skins[g] = SKIN_IDS.filter(s => s !== 'stock' && !isFin(s)); else if (k === 'fins') d.fin = SKIN_IDS.filter(isFin); else if (k === 'titles') d.titles = TITLE_IDS.slice(); else if (k === 'feats') d.achd = FEATS.map(f => f.id); else if (k === 'rp') { d.rp = Math.min(1e6, n); d.rpt = Math.max(d.rpt, d.rp); this.rankGifts(); } else if (k === 'cases') for (const c in d.cases) d.cases[c] += 10; else if (k === 'pass') { d.lv = Math.max(d.lv, PASS.length); d.xp = 0; } else if (k === 'timers') { d.wheel = 0; d.daily.day = ''; } else if (k === 'off') d.dev = 0; else return false; this.touch('load'); return true;
  }
  _day() { const g = this.d.gifts, t = dayOf(this.now()); if (g.day !== t) { g.day = t; g.sec = 0; g.got = 0; } return g; }
  played(sec) { const g = this._day(); g.sec += sec; this.d.stats.time += sec; this.dirty = true; }
  /** Seconds until the next playtime gift: 0 when it can be opened, -1 when today's are finished. */
  giftLeft() { const g = this._day(); return g.got >= GIFTS.length ? -1 : Math.max(0, GIFTS[g.got].min * 60 - g.sec); }
  claimGift() { if (this.giftLeft() !== 0) return null; const g = this.d.gifts; return this.give(GIFTS[g.got++].give); }

  // -------------------------------------------------------------------------------------------------------------- quests
  quest(q) { return QUESTS.find(x => x.id === q.id); }
  /** Something happened; returns quests that were completed by it. */
  progress(on, data = {}, n = 1) {
    const ok = Q => Q.on === on && (!Q.if || Object.entries(Q.if).every(([k, v]) => data[k] === v || v === 1 && data[k] === true)); for (const f of FEATS) if (!f.val && ok(f)) { this.d.ach[f.id] = Math.min(f.n, (this.d.ach[f.id] || 0) + n); this.dirty = true; } const done = []; for (const q of this.d.quests) { const Q = this.quest(q); if (!Q || q.p >= Q.n || !ok(Q)) continue; q.p = Math.min(Q.n, q.p + n); this.dirty = true; if (q.p >= Q.n) done.push(Q); } if (done.length) this.touch('quest'); return done; }
  questsReady() { return this.d.quests.filter(q => q.p >= this.quest(q).n).length; }
  claimQuest(i) { const q = this.d.quests[i], Q = q && this.quest(q); if (!Q || q.p < Q.n) return null; const has = new Set(this.d.quests.map(x => x.id)); let n = this.d.qnext, k = 0; while (has.has(QUESTS[n % QUESTS.length].id) && k++ < QUESTS.length) n++; this.d.quests[i] = { id: QUESTS[n % QUESTS.length].id, p: 0 }; this.d.qnext = n + 1; const o = this.give(Q.give); this.progress('questdone'); this.touch('quest'); return o; }

  // -------------------------------------------------------------------------------------------------------- achievements
  featAt(f) { return Math.min(f.n, f.val ? f.val(this) : this.d.ach[f.id] || 0); }
  /** 'got' collected, 'ready' waiting to be collected, or 'open'. */
  featState(f) { return this.d.achc.includes(f.id) ? 'got' : this.d.achd.includes(f.id) || this.featAt(f) >= f.n ? 'ready' : 'open'; }
  /** Everything that was finished since the last time somebody asked. */
  featNews() { const o = []; for (const f of FEATS) if (!this.d.achd.includes(f.id) && this.featAt(f) >= f.n) { this.d.achd.push(f.id); this.dirty = true; o.push(f); } if (o.length) this.touch('feat'); return o; }
  featsReady() { return this.d.achd.filter(id => !this.d.achc.includes(id)).length; }
  claimFeat(id) { const f = FEATS.find(q => q.id === id); if (!f || this.featState(f) !== 'ready') return null; if (!this.d.achd.includes(id)) this.d.achd.push(id); this.d.achc.push(id); const g = this.give(f.give); this.touch('feat'); return g; }
  /** A kill with this weapon, lethal ('_id') or ability; and a map somebody won on. */
  mark(k, id) { const l = this.d[k]; if (!l.includes(id) && l.length < 200) { l.push(id); this.dirty = true; } }

  // ------------------------------------------------------------------------------------------------------ shop and matches
  /** What the shop shows today, the same for everybody: two featured items and six daily ones. All of it is sold nowhere else. */
  shopToday() {
    const t = this.now(), day = Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / 864e5); let r = makeRng((day >> 1) * 7919 + 13); const used = [], rank = i => RAR.indexOf((i.bird ? CHICKENS[i.bird] : i.title ? TITLES[i.title] : SKINS[i.fin]).rarity), bird = lo => { const L = SHOP_CHICKENS.filter(b => !used.includes(b) && RAR.indexOf(CHICKENS[b].rarity) >= lo), b = r.pick(L); used.push(b); return { bird: b }; }, skin = lo => { const A = SHOP_SKINS.filter(s => RAR.indexOf(SKINS[s].rarity) >= lo), L = A.filter(s => !used.includes(s)), s = r.pick(L.length ? L : A); used.push(s); return { fin: s }; }, title = () => ({ title: r.pick(SHOP_TITLES) });
    const feat = [bird(3), skin(3)]; r = makeRng(day * 104729 + 5); const daily = [bird(1), skin(1), skin(0), bird(1), bird(0), title()].sort((a, b) => rank(b) - rank(a)); return { feat, daily, left: untilMidnight(t) + (day & 1 ? 0 : 86400) };
  }
  /** Book a finished match. m: { won, draw, kills, deaths, assists, dealt, best, mvp, caps } */
  matchDone(m) { const d = this.d, s = d.stats; s.matches++; s.kills += m.kills; s.deaths += m.deaths; s.assists += m.assists; s.dmg += m.dealt; s.best = Math.max(s.best, m.kills); s.streak = Math.max(s.streak, m.best); s.caps += m.caps || 0; if (m.mvp) s.mvp++; if (m.won) { s.wins++; d.streak++; } else if (!m.draw) d.streak = 0; this.touch('stats'); }
}
export { MODES };
