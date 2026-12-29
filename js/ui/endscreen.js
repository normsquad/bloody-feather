// The full-screen pages after a match: how it ended, who stood out, your own numbers and what you earned.
import { titleTag, badgeTag } from './tags.js';
import { h, btn, set, pic, fill } from './dom.js';
import { art, sym } from './icons.js';
import { face, shot } from './menu.js';
import { rankLine } from './ranked.js';
import { rewardWords, pieces } from '../meta/profile.js';
import { PASS, xpFor } from '../data/rewards.js';
import { WEAPONS } from '../data/weapons.js';
import { SKINS } from '../data/skins.js';
import { fmt, mmss } from '../util.js';

const ease = k => 1 - (1 - k) ** 3, symb = k => h('i.sy', { html: sym(k) }), kills = n => `${fmt(n)} kill${n === 1 ? '' : 's'}`;
/** Did we come here with friends? Then the next match starts from the lobby. */
const lob = x => !!(x.acct && x.acct.lobby);
export const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');

/** Numbers that run up from zero, and an experience bar that fills through every level gained. */
class Counter {
  constructor(snd) { this.L = []; this.t = 0; this.snd = snd; this.tk = 0; }
  num(el, to, at, sec, f = fmt) { el.textContent = f(0); this.L.push(k => set(el, f(Math.round(to * k))), at, sec); return el; }
  tick(dt) { this.t += dt; let run = 0; for (let i = 0; i < this.L.length; i += 3) { const k = Math.max(0, Math.min(1, (this.t - this.L[i + 1]) / this.L[i + 2])); if (this.L[i]._k !== k) { this.L[i]._k = k; this.L[i](ease(k)); if (k > 0 && k < 1) run = 1; } } if (run && (this.tk -= dt) <= 0) { this.tk = .055; this.snd('tick', { v: .14, r: 1.25 }); } }
}
const tile = (ic, name, value, best, f) => { const b = h('b', '0'); return { v: b, n: value, f, el: h('div.et', { class: best ? 'best' : '' }, symb(ic), b, h('span', name), best ? h('u', 'NEW BEST') : null) }; };
/** Level, bar and the battle pass tier that comes next. */
function progress(m, x, C, r) {
  const P = x.prof, d = P.d, lv = h('b.elv'), wd = h('span'), num = h('small'), bar = h('i'), up = h('em.eup', { hidden: true }), z0 = r.lv0 || d.lv, x0 = r.lv0 ? r.xp0 : Math.max(0, d.xp - r.xp); let tot = -x0, l = z0; while (l < d.lv) tot += xpFor(l++); tot += d.xp; tot = Math.max(0, tot); let was = z0;
  const show = k => { let v = x0 + tot * k, q = z0; while (v >= xpFor(q)) { v -= xpFor(q); q++; } set(lv, String(q)); set(wd, `+${fmt(Math.round(tot * k))} XP`); set(num, `${fmt(Math.round(v))} / ${fmt(xpFor(q))}`); bar.style.width = v / xpFor(q) * 100 + '%'; if (q > z0) { up.hidden = false; set(up, q - z0 > 1 ? `${q - z0} LEVELS UP` : 'LEVEL UP'); } if (q > was) { was = q; m.snd('assist', { v: .6 }); } }; show(0); C.L.push(show, 1.5, 1.6);
  const n = Math.min(PASS.length - 1, P.tiers), R = pieces(PASS[n])[0], [w, , c] = rewardWords(R); return [h('div.exp', lv, h('div', wd, num, h('div.bar', bar)), up), h('div.enext', { style: { '--r': c } }, h('div.enp', face(x, R, 200, 92)), h('span', h('small', P.tiers >= PASS.length ? 'Battle pass complete' : `Next battle pass tier, level ${n + 1}`), h('b', w)))];
}
const coinRow = (C, a, n, at, c = '') => { const b = h('b', '0'); C.num(b, n, at, 1.1); return h('div.ecr', { class: c }, h('span', a), b, h('i', { html: art('coin') })); };
/** The grey stand: whoever stood out, large. */
const stand = (x, top, who, line, tag) => { const cv = h('canvas'); x.preview.watch(cv, { body: who.look, hold: who.gun, mods: who.mods, holdSkin: who.skin, spin: false, drag: false, yaw: .4, fit: 1 }); const w = WEAPONS[who.gun], s = SKINS[who.skin]; return h('div.estand', h('div.est', symb(tag), h('span', top)), h('div.esf'), cv, h('div.esn', h('b', who.tag && who.tag[1] ? badgeTag(who.tag[1]) : null, who.name), who.tag && who.tag[0] ? titleTag(who.tag[0]) : null, h('span', line), w ? h('small', s && who.skin !== 'stock' ? `${s.name} ${w.name}` : w.name) : null)); };
const board = (x, r) => { const T = r.teams, row = (q, i) => h('div.eb', { class: (q.me ? 'me ' : '') + (q.mvp ? 'mvp' : '') }, h('b', String(i + 1)), pic(x.preview, { head: q.look, w: 72, h: 72 }), h('span', q.tag && q.tag[1] ? badgeTag(q.tag[1]) : null, q.name, q.mvp ? h('i', { html: sym('crown') }) : null, q.crew && q.foe ? h('small', q.crew) : null), h('em', String(q.kills)), h('em', String(q.deaths)), h('em', String(q.assists)), h('em', fmt(Math.round(q.dealt)))), head = t => h('div.eb.hd', h('b', '#'), h('i'), h('span', t), h('em', 'K'), h('em', 'D'), h('em', 'A'), h('em', 'DMG')); return h('div.eboard', { class: T ? 'two' : '' }, ...(T ? [0, 1].map(t => h('div', { class: 't' + t }, head(t ? r.foes || r.names[1] : r.names[0]), ...r.rows.filter(q => !!q.foe === !!t).slice(0, 16).map(row))) : [h('div', head('Player'), ...r.rows.slice(0, 16).map(row))])); };

/** Six hulls: whose they were and what is left of them. */
const hulls = L => h('div.ehulls', ...L.map(q => h('div.ehl', { class: (q.on ? '' : 'out ') + (q.me ? 'me' : ''), style: { '--c': q.tint } }, symb('ship'), h('span', h('b', q.name), h('small', q.on ? `Hull ${Math.max(1, Math.round(q.k * 100))}%, crew ${q.crew}` : q.crew ? `Sunk, ${q.crew} in the water` : 'Sunk with all hands')), h('i.ehb', h('i', { style: { width: q.k * 100 + '%' } })))));

/** The whole match again, from wherever you like. */
const prize = (m, r) => r.rank && r.rank.got.length ? () => m.celebrate(r.rank.got, r.rank.b.r > r.rank.a.r ? `${r.rank.a.R.name} complete` : 'Rank reward') : null;
const again2 = (m, x, r) => r.tape && r.tape.long > 5 ? btn('MATCH REPLAY', '', () => { m._shut(); m.snd('open'); x.act.replay(r.tape, prize(m, r)); }) : null;

/** Every mode except Aerial Assault. */
export function result(m, x, r) {
  const C = new Counter((k, o) => m.snd(k, o)), nb = r.best || {}, kd = r.kills / Math.max(1, r.deaths), title = r.title || (r.draw ? 'DRAW' : r.won ? 'VICTORY' : r.teams ? 'DEFEAT' : `${ord(r.place)} PLACE`), tone = r.won ? 'win1' : r.draw ? 'draw1' : r.place <= 3 && !r.teams ? 'win1' : 'lose1'; let left = r.time, full = r.time, view = 0;
  const T = [tile('target', 'Kills', r.kills, nb.kills), tile('skull', 'Deaths', r.deaths), tile('people', 'Assists', r.assists), tile('scope', 'K/D', kd * 100, 0, v => (v / 100).toFixed(2)), tile('fire', 'Damage', r.dealt), r.extra ? tile(...r.extra) : r.caps !== null && r.caps !== undefined ? tile('flag', r.capName || 'Captures', r.caps) : tile('flame', 'Best streak', r.run, nb.streak), tile('head', 'Headshots', r.heads || 0), r.extra || r.caps !== null && r.caps !== undefined ? tile('flame', 'Best streak', r.run, nb.streak) : tile('solo', 'Placed', r.place, 0, v => '#' + Math.max(1, v))]; T.forEach((t, i) => C.num(t.v, t.n, .35 + i * .09, .9, t.f));
  const out = h('small'), bar = h('i'), tot = h('b', '0'), sum = r.coins + (r.hasVip ? r.vip : 0); C.num(tot, sum, 1.0, 1.5); const s = r.score2, mv = r.mvp;
  const main = h('div.emain', h('section.ecol', h('h3', 'Your match'), h('div.ets', ...T.map(t => t.el)), r.lines ? h('div.elines', ...r.lines.map(([a, b]) => h('div', h('span', a), h('b', b)))) : null), stand(x, 'Most valuable', mv, mv.me ? `That is you. ${mv.line || kills(mv.kills)}` : `${mv.line || kills(mv.kills)}${mv.bot ? ', bot' : ''}`, 'crown'), h('section.ecol', h('h3', 'Earned'), h('div.ecoins', coinRow(C, 'Match', r.coins, .7), coinRow(C, 'VIP bonus', r.hasVip ? r.vip : 0, .9, r.hasVip ? '' : 'off'), h('div.ecr.tot', h('span', 'Total'), tot, h('i', { html: art('coin') }))), r.rank ? rankLine(r.rank, C, (k, q) => m.snd(k, q)) : null, ...progress(m, x, C, r))), tab = h('div.emain.eb1', { hidden: true });
  const sb = btn('SCOREBOARD', '', () => { view = !view; if (view && !tab.firstChild) tab.append(board(x, r)); main.hidden = !!view; tab.hidden = !view; sb.firstChild.textContent = view ? 'SUMMARY' : 'SCOREBOARD'; left = Math.max(left, 8); full = Math.max(full, left); m.snd('ui'); });
  const el = h('div.end', { class: tone + (r.ships ? ' hulled' : ''), style: { '--shot': shot(r.mapId || 'canal') } }, h('div.ebg'), h('div.eghost', title), h('header', h('div.eti', h('small', r.mode, h('i'), r.map), h('h1', title), h('p', r.why || '')), s ? h('div.esc', h('div.a', h('small', r.names[0]), h('b', String(s[0]))), h('i'), h('div.b', h('b', String(s[1])), h('small', r.names[1]))) : h('div.esc.one', h('div.a', h('small', `of ${r.rows.length}`), h('b', '#' + r.place)))), r.ships ? hulls(r.ships) : null, main, tab, h('footer', h('div.ecd', out, h('div.bar', bar)), sb, again2(m, x, r), lob(x) ? null : btn('PLAY AGAIN', '', () => { m._shut(); x.act.again(); }), btn([lob(x) ? 'BACK TO THE LOBBY' : 'CONTINUE', h('kbd', x.input.dev === 'pad' ? (x.input.xb ? 'A' : '✕') : 'SPACE')], 'red', () => m.close())));
  return { el, title, bare: 1, full: 1, tone, enter: () => m.close(), tick(dt) { C.tick(dt); left -= dt; bar.style.width = Math.max(0, left / full) * 100 + '%'; set(out, 'Back to the menu in ' + Math.max(0, Math.ceil(left))); if (left <= 0) m.close(); }, after: () => { x.act.quit(true); const p = prize(m, r); if (p) p(); } };
}

/** The end of a run in Aerial Assault: where you came in, who got you, and the choice to stay and watch. */
export function placed(m, x, r) {
  if (r.sea) return overboard(m, x, r);
  const C = new Counter((k, o) => m.snd(k, o)), nb = r.best || {}, tone = r.won || r.place <= 3 ? 'win1' : 'lose1', again = btn(['PLAY AGAIN', h('kbd', x.input.dev === 'pad' ? (x.input.xb ? 'A' : '✕') : 'SPACE')], 'red', () => { m._shut(); x.act.restart(); }), big = h('b'), beat = r.total - r.place; C.num(big, r.place, .15, .7, v => String(r.won ? 1 : Math.max(r.place, r.total - Math.round((r.total - r.place) * (r.place ? v / r.place : 1)))));
  const T = [tile('jet', 'Jets shot down', r.jets, nb.jets), tile('target', 'Ground kills', r.kills), tile('fire', 'Damage', r.dealt), tile('uplift', 'Survived', r.time, nb.time, v => mmss(v))]; T.forEach((t, i) => C.num(t.v, t.n, .5 + i * .1, .9, t.f)); const who = r.won || !r.by ? { ...r.me, top: r.won ? 'Last bird standing' : 'You', line: r.won ? `Outlived ${r.total - 1} others` : r.why, tag: r.won ? 'crown' : 'skull' } : { ...r.by, top: 'Taken out by', line: `${r.by.how}${r.by.kills ? `, ${kills(r.by.kills)}` : ''}`, tag: 'skull' };
  const el = h('div.end.air', { class: tone, style: { '--shot': shot('war') } }, h('div.ebg'), h('div.eghost', r.won ? 'VICTORY' : '#' + r.place), h('header', h('div.eti', h('small', 'Aerial Assault', h('i'), 'No Man\'s Land'), r.won ? h('h1', 'VICTORY') : h('h1.epl', h('em', '#'), big, h('span', `of ${r.total}`)), h('p', r.won ? 'Last bird standing.' : (r.why ? r.why + '. ' : '') + (beat > 0 ? `You outlived ${beat} other${beat > 1 ? 's' : ''}.` : 'Everybody else is still out there.')))),
    h('div.eticks', { 'aria-hidden': 'true' }, ...Array.from({ length: r.total }, (_, i) => h('i', { class: i + 1 === r.place ? 'me' : i + 1 > r.place ? 'out' : '', style: { animationDelay: (r.total - i) * .012 + 's' } }))),
    h('div.emain', h('section.ecol', h('h3', 'Your run'), h('div.ets', ...T.map(t => t.el))), stand(x, who.top, who, who.line, who.tag), h('section.ecol', h('h3', 'Earned'), h('div.ecoins', coinRow(C, 'Coins', r.coins, .8, 'tot')), ...progress(m, x, C, r))),
    h('footer', h('div.ecd', h('small', r.won ? 'Nobody is left in the sky or the trenches' : `${r.place - 1 || r.total - 1} still fighting`)), again2(m, x, r), btn('MAIN MENU', '', () => { m._shut(); x.act.quit(true); }), r.won ? null : btn([symb('spectate'), 'SPECTATE MATCH'], 'wht', () => { m._shut(); m.snd('open'); x.act.watch(); }), again));
  return { el, title: 'Aerial Assault', bare: 1, full: 1, locked: 1, tone, enter: () => again.click(), tick(dt) { C.tick(dt); } };
}
/** Naval Warfare, once your ship and your last life are gone. */
function overboard(m, x, r) {
  const C = new Counter((k, o) => m.snd(k, o)), nb = r.best || {}, again = btn(['PLAY AGAIN', h('kbd', x.input.dev === 'pad' ? (x.input.xb ? 'A' : '✕') : 'SPACE')], 'red', () => { m._shut(); x.act.restart(); }), T = [tile('target', 'Kills', r.kills, nb.kills), tile('ship', 'Cannon hits', r.balls), tile('fire', 'Damage to hulls', r.hull), tile('uplift', 'Survived', r.time, 0, v => mmss(v))]; T.forEach((t, i) => C.num(t.v, t.n, .5 + i * .1, .9, t.f));
  const who = r.by ? { ...r.by, top: 'Taken out by', line: `${r.by.how}${r.by.kills ? `, ${kills(r.by.kills)}` : ''}`, tag: 'skull' } : { ...r.me, top: 'You', line: 'The sea took you', tag: 'skull' };
  const el = h('div.end.air.sea', { class: 'lose1', style: { '--shot': shot('sea') } }, h('div.ebg'), h('div.eghost', 'OVERBOARD'), h('header', h('div.eti', h('small', 'Naval Warfare', h('i'), 'Widow\'s Reach'), h('h1', 'SHIP LOST'), h('p', `The ${r.ship} is on the seabed and nobody comes back from there. ${r.crew ? `${r.crew} of your crew ${r.crew > 1 ? 'are' : 'is'} still fighting. They can win this for you.` : 'Your whole crew is gone.'}`))), hulls(r.ships),
    h('div.emain', h('section.ecol', h('h3', 'Your battle'), h('div.ets', ...T.map(t => t.el))), stand(x, who.top, who, who.line, who.tag), h('section.ecol', h('h3', 'Earned'), h('div.ecoins', coinRow(C, 'Coins', r.coins, .8, 'tot')), ...progress(m, x, C, r))),
    h('footer', h('div.ecd', h('small', `${r.afloat} ship${r.afloat === 1 ? '' : 's'} still afloat`)), again2(m, x, r), btn(lob(x) ? 'BACK TO THE LOBBY' : 'MAIN MENU', '', () => { m._shut(); x.act.quit(true); }), btn([symb('spectate'), 'SPECTATE MATCH'], 'wht', () => { m._shut(); m.snd('open'); x.act.watch(); }), lob(x) ? null : again));
  return { el, title: 'Naval Warfare', bare: 1, full: 1, locked: 1, tone: 'lose1', enter: () => { if (!lob(x)) again.click(); }, tick(dt) { C.tick(dt); } };
}
void fill;
