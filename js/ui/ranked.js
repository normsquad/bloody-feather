// The ranked page: where you stand, what to play, and everything the road up to APEX pays.
import { h, pic, set, fill } from './dom.js';
import { sym } from './icons.js';
import { birdSpec, shot } from './menu.js';
import { titleTag } from './tags.js';
import { SW } from './shop.js';
import { RANKS, RANKED, ROMAN, STEP, TOP, SHIFT, rankOf, rankedMap, rankPrize, emblem } from '../data/ranks.js';
import { MODES } from '../data/modes.js';
import { MAPS, MAP_IDS } from '../world/env.js';
import { SKINS } from '../data/skins.js';
import { CHICKENS } from '../data/chickens.js';
import { TITLES } from '../data/titles.js';
import { fmt, mmss } from '../util.js';

const PIC = { tdm: 'people', ffa: 'solo', ctf: 'flag', gungame: 'ladder', snipers: 'scope' }, SMALL = MAP_IDS.filter(k => k !== 'sea' && k !== 'war' && k !== 'desert');
/** The arena a ranked mode is played on right now. */
export const rankMap = mode => rankedMap(mode, SMALL);
export const crest = (i, c = '') => h('i.crest', { class: c, html: emblem(Math.floor(i / 3), i % 3) });
/** Points as people read them: what is left of the step, or the total at the very top. */
export const stepWords = rp => { const q = rankOf(rp); return q.i === TOP && q.p >= STEP ? `${fmt(q.p)} points` : `${q.p} / ${STEP}`; };

export function ranked(m, x, o = {}) {
  const P = x.prof, el = h('div.pb.w-rank'), me = h('div.rkme'), pick = h('div.rkm'), left = h('small'), road = h('div.rkroad'), here = h('span'); let mode = o.mode || (x.ranked && x.ranked.mode) || 'tdm', slot = 0, drew = -1; el.append(h('div.rks', me, h('h3', 'Play for rank'), pick, left, here), road);
  const self = { el, title: 'Ranked', page: 1, sub: 'Alone or with your friends, against bots of your own rank', foot: [h('button.deploy.sm', { type: 'button', onclick: () => { const L = x.acct && x.acct.lobby; x.act.ranked(mode); m.close(true); if (!L) x.act.spawn(); } }, h('b', x.acct && x.acct.lobby ? 'PICK FOR THE LOBBY' : 'PLAY RANKED'))],
    tick() { const n = Date.now(), s = Math.floor(n / SHIFT); set(left, `New arenas in ${mmss((SHIFT - n % SHIFT) / 1000)}`); if (s !== slot) { slot = s; self.modes(); } set(here, `The bots play at ${RANKS[rankOf(P.d.rp).r].name} level`); },
    modes() { fill(pick, ...RANKED.map(id => { const M = MODES[id], A = MAPS[rankMap(id)]; return h('button.rkb', { type: 'button', class: mode === id ? 'on' : '', style: { '--shot': shot(A.id) }, onclick: () => { mode = id; m.snd('ui'); self.modes(); } }, h('i.sy', { html: sym(PIC[id]) }), h('span', h('b', M.name), h('small', A.name))); })); },
    refresh() {
      const d = P.d, q = rankOf(d.rp), S = d.stats, top = q.i === TOP && q.p >= STEP; self.modes(); fill(me, crest(q.i, 'xl'), h('div', h('small', top ? 'The very top' : 'Your rank'), h('h2', { style: { color: q.R.c[0] } }, q.name), h('div.bar', h('i', { style: { width: Math.min(100, q.p / STEP * 100) + '%', background: q.R.c[0] } })), h('span', stepWords(d.rp), q.i < TOP ? h('em', `Next: ${rankOf((q.i + 1) * STEP).name}`) : null), h('p', S.ranked ? `${fmt(S.ranked)} ranked match${S.ranked > 1 ? 'es' : ''}, ${fmt(S.rwins)} won` : 'Win matches to climb. You can fall back a step, but never out of a rank you have reached.')));
      if (drew === d.rpt) return; drew = d.rpt; let now = null; fill(road, ...RANKS.map((R, r) => {
        const cur = q.r === r, item = (it, i, nm, rar) => { const got = d.rpt >= (i + 1) * STEP; return h('button.rkt', { type: 'button', class: got ? 'got' : '', style: { '--r': rar }, 'aria-label': nm, title: `${nm}: ${got ? 'yours' : `finish ${R.name} ${ROMAN[i % 3]}`}`, onclick: () => m.open('item', { it, look: 1, back: ['ranked', { mode }] }) }, it.fin ? pic(x.preview, { gun: 'swatch', skin: it.fin, w: 200, h: 112, ...SW, zoom: 1.08 }) : it.bird ? pic(x.preview, birdSpec(x, it.bird, 150, 170)) : titleTag(it.title), h('small', it.fin ? `${R.name} ${ROMAN[i % 3]}` : it.bird ? 'Chicken' : 'Title'), h('i.st', { html: sym(got ? 'check' : 'lock') })); };
        const row = h('section.rkr', { class: (cur ? 'cur ' : '') + (d.rpt >= (r + 1) * 3 * STEP ? 'done' : ''), style: { '--a': R.c[0], '--b': R.c[1] } }, h('div.rkh', h('i.crest', { html: emblem(r, 2, 0) }), h('div', h('b', R.name), h('small', d.rpt >= (r + 1) * 3 * STEP ? 'Complete' : cur ? 'You are here' : `From ${fmt(r * 3 * STEP)} points`))), ...[0, 1, 2].map(t => { const i = r * 3 + t, z = rankPrize(i); return item({ fin: z.fin }, i, SKINS[z.fin].name, R.c[0]); }), item({ bird: R.bird }, r * 3 + 2, CHICKENS[R.bird].name, R.c[0]), item({ title: R.title }, r * 3 + 2, TITLES[R.title].name, R.c[0])); if (cur) now = row; return row;
      })); if (now) requestAnimationFrame(() => { road.scrollTop = now.offsetTop - road.offsetTop - 60; });
    } }; return self;
}
/** The line on the end screen: the badge, how many points, and what they led to. */
export function rankLine(r, C, snd) {
  const L = h('div.bar', h('i')), nm = h('b'), pt = h('em'), ic = h('span.ci'), sm = h('small'); let was = -1; const show = k => { const v = r.from + r.p * k, q = rankOf(v); if (q.i !== was) { if (was >= 0) snd(q.i > was ? 'level' : 'no', { v: .6 }); was = q.i; fill(ic, crest(q.i)); set(nm, q.name); nm.style.color = q.R.c[0]; L.firstChild.style.background = q.R.c[0]; } L.firstChild.style.width = Math.min(100, (v / STEP - q.i) * 100) + '%'; set(sm, q.i === TOP && q.p >= STEP ? `${fmt(Math.round(v))} points` : `${Math.max(0, Math.round(v - q.i * STEP))} / ${STEP}`); }; show(0); C.L.push(show, 1.4, 1.3);
  set(pt, r.p > 0 ? '+' + r.p : r.p < 0 ? '−' + -r.p : '±0'); const w = r.b.r > r.a.r ? `Welcome to ${r.b.R.name}` : r.b.i > r.a.i ? 'Step up' : r.b.i < r.a.i ? 'Down a step' : r.late ? 'You came in late: no points to lose' : 'Rank points'; return h('div.erk', { class: r.p < 0 ? 'dn' : '' }, ic, h('div', h('div', nm, sm), L, h('small', w)), pt);
}
