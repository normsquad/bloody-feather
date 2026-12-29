// The mod bench: a gun on the table, its six places for parts, and everything that fits there.
import { h, btn, set, pic, fill } from './dom.js';
import { art, sym } from './icons.js';
import { buy } from './shop.js';
import { WEAPONS, statBars } from '../data/weapons.js';
import { MODS, MOD_SLOTS, MOD_IDS, factory, modsOf, refit, partsFor, benchable, tune } from '../data/mods.js';
import { fmt } from '../util.js';
const price = c => [h('i.pi', { html: art('coin') }), fmt(c)], VIEW = { sight: [.7, .22], barrel: [.45, .16], grip: [.55, .12], laser: [.7, .2], charm: [.6, .1] };
/** A part on its own. Magazines are shown on the gun, because they are made from the one it has. */
const partPic = (x, g, id, w = 220, hh = 96) => MODS[id].slot === 'mag' ? pic(x.preview, { gun: g, skin: 'stock', mods: refit(g, '', 'mag', id), focus: 'mag', yaw: .35, pitch: .06, w, h: hh }) : pic(x.preview, { gun: 'x:' + id, part: 1, skin: 'stock', yaw: VIEW[MODS[id].slot][0], pitch: VIEW[MODS[id].slot][1], zoom: MODS[id].slot === 'charm' ? .8 : .92, w, h: hh });

export function bench(m, x, o) {
  const P = x.prof, el = h('div.pb', { class: 'w-bench' }), left = h('div.slots2'), view = h('div.lview'), list = h('div.lst'), cv = h('canvas.big'); el.append(left, view, list);
  const guns = () => P.d.guns.filter(benchable), carried = () => P.d.load.guns.filter(benchable); let g = benchable(o.gun) && P.owns('gun', o.gun) ? o.gun : carried()[0] || guns()[0], slot = o.slot2 || 'sight', tryOn = null, was = '';
  const self = { el, title: 'Mod bench', page: 1, foot: [h('button.key', { type: 'button', onclick: () => m.open('loadout', { slot: 'g' + WEAPONS[g].slot, sel: g, game: o.game }) }, h('i.sy', { html: sym('rifle') }), 'LOADOUT')], after: o.game ? () => m.open('pause') : null, refresh() {
    const skin = P.d.eq[g] || 'stock', key = P.modsOf(g), on = modsOf(g, key), has = s => on.find(i => MODS[i].slot === s), S = MOD_SLOTS.filter(([s]) => partsFor(g, s).length); if (!S.some(q => q[0] === slot)) slot = S[0][0];
    const cur = has(slot) || null, sel = tryOn === null ? cur : tryOn || null, shown = refit(g, key, slot, sel), pick = id => { tryOn = id || ''; m.snd('ui'); self.refresh(); }, swap = id => { g = id; tryOn = null; m.snd('ui'); self.refresh(); };
    // ---- the gun and its places
    const tile = id => h('button.s2', { type: 'button', class: id === g ? 'on' : '', onclick: () => swap(id) }, h('small', WEAPONS[id].cls), pic(x.preview, { gun: id, skin: P.d.eq[id] || 'stock', w: 260, h: 100, ...(P.modsOf(id) ? { mods: P.modsOf(id) } : {}) }), h('b', WEAPONS[id].name)), G = carried(); if (!G.includes(g)) G.push(g);
    fill(left, h('h3', 'Weapon'), ...G.map(tile), h('h3', 'Parts'), ...S.map(([s, n]) => { const id = has(s); return h('button.s2', { type: 'button', class: (s === slot ? 'on ' : '') + 'prt', onclick: () => { slot = s; tryOn = null; m.snd('ui'); self.refresh(); } }, h('small', n), id ? partPic(x, g, id, 180, 84) : h('i.nil', '+'), h('b', id ? MODS[id].name : factory(s))); }));
    // ---- the gun as it would be
    const L = guns(), i = L.indexOf(g), step = d => swap(L[(i + d + L.length) % L.length]), M = sel && MODS[sel], own = !sel || P.owns('mod', sel), A = h('div.row'), a = statBars(g), b = statBars(g, tune(g, shown)), W = tune(g, shown), w0 = WEAPONS[g];
    x.preview.watch(cv, { gun: g, lethal: null, skin, mods: shown, spin: true, zoom: .96 });
    if (!own) A.append(btn(price(M.price), 'red', () => buy(m, x, P.buyMod(sel, g), () => { tryOn = null; m.toast(M.name, null, 'rifle', 'Bought and fitted. It goes on every gun that takes it.'); self.refresh(); }))); else if (sel === cur) { A.append(btn('FITTED', '', () => {}, { disabled: true })); if (sel) A.append(btn('TAKE OFF', '', () => { P.fitMod(g, slot, null); tryOn = null; m.snd('back'); self.refresh(); })); } else A.append(btn('FIT', 'red', () => { P.fitMod(g, slot, sel); tryOn = null; m.snd('equip', { v: .6 }); self.refresh(); }));
    const bar = n => { const p = a[n], q = b[n], d = q - p; return h('div.st', h('span', n), h('div.sb', h('i', { style: { width: Math.min(p, q) * 100 + '%' } }), Math.abs(d) > .004 ? h('i.df', { class: d > 0 ? 'up' : 'dn', style: { left: Math.min(p, q) * 100 + '%', width: Math.abs(d) * 100 + '%' } }) : null)); };
    fill(view, cv, h('div.gsel', h('button.arr', { type: 'button', 'aria-label': 'Previous weapon', onclick: () => step(-1) }, '‹'), h('h2', w0.name), h('button.arr', { type: 'button', 'aria-label': 'Next weapon', onclick: () => step(1) }, '›'), h('small', `${i + 1} of ${L.length}`)),
      h('div.bnc', h('div.stats', ...Object.keys(a).map(bar), h('p.ds', `${W.mag} rounds, ${W.reserve} spare${W.scope && !w0.scope ? ', sniper scope' : ''}${W.quiet && !w0.quiet ? ', silenced' : ''}`)),
        h('div.pinf', h('small.cl', MOD_SLOTS.find(q => q[0] === slot)[1]), h('h3', M ? M.name : factory(slot)), h('p.ds', M ? M.desc : 'The way it left the factory.'), M && M.up ? h('ul.ud', ...M.up.map(t => h('li.up', t)), ...(M.down || []).map(t => h('li.dn', t))) : M ? h('p.ds', 'Only for show.') : null, A)));
    // ---- everything that fits here
    const row = id => { const q = id && MODS[id], ow = !id || P.owns('mod', id); return h('button.li', { type: 'button', class: ((sel || null) === id ? 'on ' : '') + (ow ? '' : 'nob'), onclick: () => pick(id) }, id ? partPic(x, g, id) : slot === 'mag' ? pic(x.preview, { gun: g, skin: 'stock', focus: 'mag', part: 1, yaw: .35, pitch: .06, w: 220, h: 96 }) : pic(x.preview, { gun: g, skin, w: 220, h: 96, part: 1 }), h('span', h('b', id ? q.name : factory(slot)), h('small', cur === id ? 'Fitted' : ow ? 'Owned' : (q.up || ['Only for show'])[0]), ow ? null : h('small.pc', ...price(q.price)))); };
    const st = list.scrollTop, parts = partsFor(g, slot); fill(list, h('h3', MOD_SLOTS.find(q => q[0] === slot)[1]), row(null), ...parts.map(row), h('p.note', `${P.d.mods.length} of ${MOD_IDS.length} parts are yours. Buy a part once and use it on every gun it fits.`)); if (was === slot) list.scrollTop = st; was = slot;
  } }; return self;
}
