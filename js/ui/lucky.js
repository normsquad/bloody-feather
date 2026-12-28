// Opening crates, rolling for perks and the free spin wheel. The result is decided first (js/meta/profile.js); this only shows it.
import { h, btn, fill } from './dom.js';
import { art, sym, isArt } from './icons.js';
import { WEAPONS } from '../data/weapons.js';
import { SKINS, CASES } from '../data/skins.js';
import { CHICKENS, lookOf } from '../data/chickens.js';
import { ABILITIES, PASSIVES, PASSIVE_IDS, RARITY } from '../data/abilities.js';
import { LETHALS, LETHAL_IDS } from '../data/lethals.js';
import { WHEEL } from '../data/rewards.js';
import { RAR, rewardWords } from '../meta/profile.js';
import { fmt, lerp, sat } from '../util.js';
import { TITLES } from '../data/titles.js';
import { titleTag } from './tags.js';

const run = f => { let t0 = 0; const go = t => { if (!t0) t0 = t; if (f((t - t0) / 1000) !== false) requestAnimationFrame(go); }; requestAnimationFrame(go); };
function stage(m, x, c, d) { const el = h('div.lucky', { role: 'dialog', 'aria-modal': 'true', style: { '--c': c, '--d': d } }, h('div.beam')); x.top.append(el); m.lucky = el; return el; }
const shut = (m, el) => { m.lucky = null; el.classList.add('out'); setTimeout(() => el.remove(), 220); m.refresh(); };
const what = q => q.title ? TITLES[q.title] : q.bird ? CHICKENS[q.bird] : q.ability ? ABILITIES[q.ability] : q.lethal ? LETHALS[q.lethal] : SKINS[q.skin[1]], lethPic = l => ({ lethal: l, w: 200, h: 120, zoom: .95 });
const birdPic = b => ({ body: lookOf(b), hold: 'warden', w: 200, h: 200, view: .42, py: .05, fit: 1 });

/** Have the reel's pictures ready before anything spins. */
export function readyReel(x) { for (const g in WEAPONS) if (g !== 'bite' && !WEAPONS[g].hidden) x.preview.put(h('canvas'), { gun: g, white: 1, w: 200, h: 84 }); for (const b in CHICKENS) if (CHICKENS[b].crate) x.preview.put(h('canvas'), birdPic(b)); for (const l of LETHAL_IDS) x.preview.put(h('canvas'), lethPic(l)); }
export function openCase(m, x, id) {
  if (m.lucky) return; const P = x.prof, C = CASES[id], r = P.openCase(id); if (!r) { m.snd('no'); return; } const el = stage(m, x, C.c[0], C.c[1]), box = h('div.lcase', { html: art(id) }), reel = h('div.reel'), vp = h('div.rvp', { class: { bird: 'bd', ability: 'sq2', lethal: 'sq2', title: 'tl' }[C.kind] || '' }, reel, h('div.needle')), S = what(r); let quick = false; if (r.skin) x.view.warm([r.skin[1]]);
  reel.append(...r.reel.map(q => { const D = what(q); return h('div.rc', { style: { '--r': RARITY[D.rarity].color } }, q.title ? h('div.tpic', titleTag(q.title)) : q.bird ? x.preview.put(h('canvas'), birdPic(q.bird)) : q.lethal ? x.preview.put(h('canvas'), lethPic(q.lethal)) : q.ability ? h('i.big', { html: sym(D.icon) }) : x.preview.put(h('canvas'), { gun: q.skin[0], white: 1, w: 200, h: 84 }), q.title ? null : h('b', D.name), !q.skin ? null : h('span', WEAPONS[q.skin[0]].name)); })); vp.style.visibility = 'hidden'; el.append(h('h2', C.name), box, vp, h('span.tap', 'Click to skip')); el.addEventListener('click', () => { quick = true; }); m.snd('open'); m.snd('riser', { v: .35 });
  const stop = (Math.random() - .5) * .78; let last = -1, at = 0, phase = 0, w = 0; run(t => {
    if (!el.isConnected) return false; if (phase === 0) { const k = sat(t / .9); box.style.transform = `translateY(${(1 - Math.min(1, k * 2.2)) ** 2 * -60}vh) translateX(${Math.sin(t * 60) * .5 * k * (k > .5 ? 1 : 0)}rem)`; if (t > .95 || quick) { phase = 1; at = t; box.classList.add('pop'); vp.style.visibility = ''; w = reel.firstChild.getBoundingClientRect().width; m.snd('breakw', { v: .5 }); } return true; }
    const d = quick ? .5 : 5.4, k = sat((t - at) / d), e = 1 - (1 - k) ** 4, pos = lerp(2, r.at + .5 + stop, e); reel.style.transform = `translateX(${-pos * w}px)`; const i = Math.floor(pos); if (i !== last) { last = i; m.snd('tick', { v: .32, r: .9 + k * .35 }); } if (k < 1) return true; reel.children[r.at].classList.add('win'); setTimeout(() => reveal(), quick ? 120 : 520); return false; });
  const reveal = () => {
    if (!el.isConnected) return; const lv = RAR.indexOf(S.rarity), cv = h('canvas.big'), prim = P.d.load.guns[0]; el.style.setProperty('--c', RARITY[S.rarity].color); el.className = 'lucky shown r' + lv; m.win1(lv); if (lv >= 3) m.rain(14 + lv * 8); if (r.lethal) x.preview.watch(cv, { lethal: r.lethal, pop: 1, spin: true, zoom: .8 }); else if (r.ability || r.title) void 0; else if (r.bird) x.preview.watch(cv, { body: lookOf(r.bird), hold: prim, holdSkin: P.d.eq[prim] || 'stock', num: 7, spin: false, fit: 'spin' }); else x.preview.watch(cv, { gun: r.skin[0], skin: r.skin[1], pop: 1, yaw: -.5 });
    const own = !r.skin || P.owns('gun', r.skin[0]), on = r.title ? P.d.title === r.title : r.bird ? P.bird === r.bird : r.lethal ? P.d.load.leth === r.lethal : r.ability ? P.d.load.abil.includes(r.ability) : P.d.eq[r.skin[0]] === r.skin[1], left = P.d.cases[id], more = left > 0 || P.can(C.cost), cost = C.cost.coins || C.cost.gems;
    fill(el, h('div.beam'), h('small.rn', RARITY[S.rarity].name + (r.bird ? ' chicken' : r.ability ? ' ability' : r.title ? ' title' : r.lethal ? ' lethal' : ' finish')), r.title ? h('div.tbig.pop2', titleTag(r.title)) : r.ability ? h('i.big.pop2', { html: sym(S.icon) }) : cv, r.title ? null : h('h2', S.name), h('p', (r.bird ? S.set : r.skin ? WEAPONS[r.skin[0]].name : S.desc.replace(/\.$/, '')) + (r.dupe ? `. Already yours: ${fmt(r.dupe)} coins instead` : '')), h('div.row', own && !on ? btn(r.ability ? 'EQUIP IN SLOT 3' : 'EQUIP', '', () => { r.title ? P.wearTitle(r.title) : r.bird ? P.wear(r.bird) : r.ability ? P.equipAbility(2, r.ability) : r.lethal ? P.equipLethal(r.lethal) : P.equipSkin(...r.skin); m.snd('equip', { v: .6 }); shut(m, el); }) : null, more ? btn(left > 0 ? `OPEN ANOTHER (${left} LEFT)` : ['OPEN ANOTHER ', h('i.pi', { html: art(C.cost.coins ? 'coin' : 'gem') }), fmt(cost)], '', () => { el.remove(); m.lucky = null; openCase(m, x, id); }) : null, btn('DONE', 'red', () => { m.snd('back'); shut(m, el); })));
  };
}

export function spinPassive(m, x, paid) {
  if (m.lucky) return; const r = x.prof.spinPassive(paid); if (!r) { m.snd('no'); return; } const W = PASSIVES[r.id], el = stage(m, x, '#6b6f78', '#1b1d22'), ic = h('div.pspin'), nm = h('h2', '...'); el.append(ic, nm); let next = 0, quick = false, last = ''; el.addEventListener('click', () => { quick = true; }, { once: true }); m.snd('riser', { v: .3 });
  run(t => { if (!el.isConnected) return false; const d = quick ? Math.min(t, .1) : 2.2; if (t < d) { if (t >= next) { next = t + .05 + (t / 2.2) ** 3 * .30; let q; do q = PASSIVE_IDS[Math.floor(Math.random() * PASSIVE_IDS.length)]; while (q === last); last = q; ic.innerHTML = sym(PASSIVES[q].icon); ic.style.color = RARITY[PASSIVES[q].rarity].color; nm.textContent = PASSIVES[q].name; m.snd('tick', { v: .3 }); } return true; }
    const lv = RAR.indexOf(W.rarity), c = RARITY[W.rarity].color; ic.innerHTML = sym(W.icon); ic.style.color = c; ic.classList.add('hit'); nm.textContent = W.name; el.style.setProperty('--c', c); el.classList.add('shown', 'r' + lv); m.win1(lv); el.append(h('small.rn', RARITY[W.rarity].name + ' perk'), h('p', r.dupe ? `Already yours: ${fmt(r.dupe)} coins instead` : W.desc), h('div.row', x.prof.d.spins > 0 ? btn(`ROLL AGAIN (${x.prof.d.spins})`, '', () => { el.remove(); m.lucky = null; spinPassive(m, x, false); }) : null, btn('DONE', 'red', () => { m.snd('back'); shut(m, el); }))); return false; });
}

/** The same for lethals, with the real models instead of drawings. */
export function spinLethal(m, x, paid) {
  if (m.lucky) return; const r = x.prof.spinLethal(paid); if (!r) { m.snd('no'); return; } const W = LETHALS[r.id], el = stage(m, x, '#6b6f78', '#1b1d22'), nm = h('h2', '...'), box = h('div.lspin'); el.append(box, nm); let next = 0, quick = false, last = ''; const cv = {}; for (const l of LETHAL_IDS) cv[l] = x.preview.put(h('canvas'), { lethal: l, w: 420, h: 300, zoom: .9 }); el.addEventListener('click', () => { quick = true; }, { once: true }); m.snd('riser', { v: .3 });
  run(t => { if (!el.isConnected) return false; const d = quick ? Math.min(t, .1) : 2.4; if (t < d) { if (t >= next) { next = t + .06 + (t / 2.4) ** 3 * .30; let q; do q = LETHAL_IDS[Math.floor(Math.random() * LETHAL_IDS.length)]; while (q === last); last = q; fill(box, cv[q]); el.style.setProperty('--c', RARITY[LETHALS[q].rarity].color); nm.textContent = LETHALS[q].name; m.snd('tick', { v: .3 }); } return true; }
    const lv = RAR.indexOf(W.rarity), big = h('canvas.big'); fill(box, big); x.preview.watch(big, { lethal: r.id, pop: 1, spin: true, zoom: .85 }); nm.textContent = W.name; el.style.setProperty('--c', RARITY[W.rarity].color); el.classList.add('shown', 'r' + lv); m.win1(lv); if (lv >= 3) m.rain(14 + lv * 8); const P = x.prof; el.append(h('small.rn', RARITY[W.rarity].name + ' lethal'), h('p', r.dupe ? `Already yours: ${fmt(r.dupe)} coins instead` : W.desc), h('div.row', P.d.load.leth !== r.id ? btn('EQUIP', '', () => { P.equipLethal(r.id); m.snd('equip', { v: .6 }); shut(m, el); }) : null, P.d.spins > 0 ? btn(`ROLL AGAIN (${P.d.spins})`, '', () => { el.remove(); m.lucky = null; spinLethal(m, x, false); }) : null, btn('DONE', 'red', () => { m.snd('back'); shut(m, el); }))); return false; });
}

// ---- the free spin wheel
const pics = {}; function image(k, cb) { if (pics[k]) return pics[k]; const im = pics[k] = new Image(); im.onload = () => cb && cb(); im.src = 'data:image/svg+xml,' + encodeURIComponent((isArt(k) ? art(k) : sym(k).replace(/currentColor/g, '#e9ebee')).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"')); return im; }
/** A prize in two short lines: [amount or name, kind]. */
const wheelWords = (w, t) => w.coins ? [fmt(w.coins), 'COINS'] : w.gems ? [fmt(w.gems), 'DIAMONDS'] : w.spins ? [String(w.spins), w.spins > 1 ? 'ROLLS' : 'ROLL'] : [t.replace(/ Crate$/, '').toUpperCase(), 'CRATE'];
export function drawWheel(x, cx, cy, r, rot, cb) {
  const n = WHEEL.length, A = Math.PI * 2 / n, R = r * .95; x.save(); x.translate(cx, cy); x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = '#0b0d10'; x.fill(); x.rotate(rot); WHEEL.forEach((w, i) => {
    const a = i * A - Math.PI / 2 - A / 2; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a, a + A); x.closePath(); const g = x.createRadialGradient(0, 0, R * .15, 0, 0, R); g.addColorStop(0, '#14171b'); g.addColorStop(1, w.c); x.fillStyle = g; x.fill(); x.strokeStyle = '#0b0d10'; x.lineWidth = r * .012; x.stroke();
    x.save(); x.rotate(i * A); const [t, k] = rewardWords(w), im = image(k, cb), s = r * .205; if (im.complete && im.naturalWidth) x.drawImage(im, -s / 2, -R * .955, s, s); x.textAlign = 'center'; x.textBaseline = 'middle';
    // every line is measured against the width the wedge has at that height, so neighbours can never run into each other
    const put = (q, y, px, col, wt) => { const room = 2 * y * R * Math.tan(A / 2) * .80; let z = px * r; x.font = `${wt} ${z}px Archivo, sans-serif`; const wd = x.measureText(q).width; if (wd > room) { z *= room / wd; x.font = `${wt} ${z}px Archivo, sans-serif`; } x.fillStyle = col; x.fillText(q, 0, -y * R); }; const [l1, l2] = wheelWords(w, t); put(l1, .69, .066, '#fff', 800); put(l2, .615, .046, '#ffffffc8', 700); put(w.w + '%', .535, .040, '#ffffff8c', 600); x.restore(); });
  x.beginPath(); x.arc(0, 0, r * .975, 0, 7); x.strokeStyle = '#2a2f36'; x.lineWidth = r * .03; x.stroke(); x.beginPath(); for (let i = 0; i < n; i++) { const a = i * A - Math.PI / 2 - A / 2; x.moveTo(Math.cos(a) * r * .96, Math.sin(a) * r * .96); x.lineTo(Math.cos(a) * r * .99, Math.sin(a) * r * .99); } x.strokeStyle = '#d3202b'; x.lineWidth = r * .02; x.stroke(); x.beginPath(); x.arc(0, 0, r * .13, 0, 7); x.fillStyle = '#0b0d10'; x.fill(); x.lineWidth = r * .012; x.strokeStyle = '#3a4048'; x.stroke(); x.beginPath(); x.arc(0, 0, r * .035, 0, 7); x.fillStyle = '#d3202b'; x.fill(); x.restore();
}
