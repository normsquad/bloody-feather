// The pause screen: where you are, how it is going, and the way out.
import { titleTag, badgeTag } from './tags.js';
import { h, fill, set } from './dom.js';
import { art, sym } from './icons.js';
import { shot } from './menu.js';
import { MAPS } from '../world/env.js';
import { ABILITIES } from '../data/abilities.js';
import { LETHALS } from '../data/lethals.js';
import { WEAPONS } from '../data/weapons.js';
import { rewardWords } from '../meta/profile.js';
import { fmt } from '../util.js';

const symb = k => h('i.sy', { html: sym(k) }), mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function pause(m, x) {
  const s = x.ses(), P = x.prof, M = s.sim.mode, air = s.air && s.air.flying, el = h('div.pz'), me = s.me, map = MAPS[s.sim.W.id] || {}, a = s.air, clock = h('b'), score = h('div.pzs');
  const row = (icon, t, sub, on, c = '') => { const b = h('button.pzb', { type: 'button', class: c, onclick: on, onpointerenter: () => m.snd('hover', { v: .5 }) }, symb(icon), h('span', h('b', t), h('small', sub)), h('i.go', { html: sym('right') })); return b; };
  const cv = h('canvas.pzc'), prim = me.guns && me.guns[0] ? me.guns[0] : { id: P.d.load.guns[0], skin: P.d.eq[P.d.load.guns[0]] || 'stock', mods: P.modsOf(P.d.load.guns[0]) }, foe = s.sim.mode.teams;
  const nav = h('nav.pzn', { 'aria-label': 'Pause menu' }, row('right', 'Resume', 'Back into the fight', () => m.close(), 'main'), a ? null : row('rifle', 'Loadout', 'Weapons, abilities, perks and lethal', () => m.open('loadout', { game: 1 })), a ? null : row('bird', 'Locker', 'Chickens and finishes', () => m.open('locker', { game: 1 })), row('gear', 'Settings', 'Controls, video and sound', () => m.open('settings', { game: 1 })), row('exit', 'Leave match', s.stake ? `You lose ${-s.stake} rank points if you go now` : s.alone ? 'You keep what you have earned' : 'The others play on without you', () => { m.snd('back'); m._shut(); x.act.quit(); }, 'bad'));
  const stat = (n, v, c) => h('div', { class: c || '' }, h('b', String(v)), h('span', n)), load = me.load || P.loadout(), kd = me.deaths ? (me.kills / me.deaths).toFixed(1) : String(me.kills), L = s.match || {};
  const stats = h('div.pzt', ...(a ? [stat('Jets shot down', a.jetKills), stat('Kills on foot', me.kills), stat('Still alive', a.left), stat('Best streak', me.best || 0)] : [stat('Kills', me.kills), stat('Deaths', me.deaths), stat('Kills per death', kd), stat('Best streak', me.best || 0), stat('Damage', fmt(Math.round(me.dealt || 0))), stat('Headshots', L.heads || 0)]));
  const kit = a ? null : h('div.pzk', ...(load.abil || []).map(i => h('i', { html: sym(ABILITIES[i].icon), title: ABILITIES[i].name })), load.leth && LETHALS[load.leth] ? h('em', LETHALS[load.leth].name) : null, prim.id && WEAPONS[prim.id] ? h('em', WEAPONS[prim.id].name) : null);
  const quests = h('div.pzq', h('h3', 'Challenges'), ...P.d.quests.map(q => { const Q = P.quest(q), [w, ic] = rewardWords(Q.give), k = Math.min(1, q.p / Q.n); return h('div', { class: k >= 1 ? 'ok' : '' }, h('span', Q.text), h('div.bar', h('i', { style: { width: k * 100 + '%' } })), h('small', h('i', { html: art(ic) }), k >= 1 ? 'Done' : `${fmt(q.p)} / ${fmt(Q.n)}`)); }));
  const top = s.rows ? s.rows().slice(0, 6) : [], board = a || !top.length ? null : h('div.pzr', h('h3', 'Standings'), ...top.map((r, i) => h('div', { class: (r.me ? 'me ' : '') + (r.foe ? 'foe' : '') }, h('b', String(i + 1)), h('span', r.tag && r.tag[1] ? badgeTag(r.tag[1]) : null, r.name), h('em', `${r.kills} / ${r.deaths}`))));
  el.append(h('div.pzbg', { style: { backgroundImage: shot(s.sim.W.id) } }), h('div.pzl', h('div.pzh', h('small', s.alone ? 'Match paused' : 'The match carries on'), h('h1', M.name), h('p', map.name || '', h('i'), clock)), nav), h('div.pzm', cv, h('div.pzw', h('b', P.d.badge ? badgeTag(P.d.badge) : null, P.d.name), P.d.title ? titleTag(P.d.title) : null, h('span', `Level ${P.d.lv}`))), h('div.pzi', score, stats, kit, h('div.pzz', board, quests)));
  x.preview.watch(cv, { body: me.look, hold: prim.id === 'bite' ? null : prim.id, holdSkin: prim.skin || 'stock', mods: prim.mods, num: 7, spin: false, fit: 'spin' });
  const tick = () => { const l = s.sim.left; set(clock, a ? (air ? 'In the air' : 'On the ground') : l > 0 && l < 1e5 ? mmss(l) + ' left' : 'No time limit'); };
  if (foe) { const t = me.team, q = s.sim.score; fill(score, h('div.us', h('span', 'Your team'), h('b', String(q[t]))), h('i', ':'), h('div.them', h('span', s.sim.ships ? 'Best enemy crew' : 'Enemy team'), h('b', String(s.sim.ships ? Math.max(...q.filter((_, i) => i !== t)) : q[1 - t])))); } else if (!a) { const r = s.sim.ranking().indexOf(me) + 1; fill(score, h('div.us', h('span', 'Your place'), h('b', '#' + r)), h('i', 'of'), h('div', h('span', 'Players'), h('b', String(s.sim.list.length)))); } else score.remove();
  tick(); return { el, title: M.name, bare: 1, full: 1, tick };
}
