// The small things next to a name: a title with its moving texture and the badge of an achievement.
import { h } from './dom.js';
import { sym } from './icons.js';
import { TITLES } from '../data/titles.js';
import { FEATS } from '../data/feats.js';

/** A title as an element. big = 1 for shop cards and reveals. */
export const titleTag = (id, c = '') => { const T = TITLES[id]; return T ? h(`span.tt.t_${id}.x${T.x || 0}`, { class: c, 'data-t': T.name }, T.name) : null; };
// Badges that share a sign differ in colour, ground pattern and the number of pips, so no two are alike.
const HUE = [[214, 40, 48], [232, 140, 30], [70, 150, 80], [48, 120, 200], [130, 80, 200], [30, 160, 160], [200, 70, 140], [150, 120, 60], [90, 104, 120]], nth = {}, B = {};
for (const f of FEATS) { const n = nth[f.icon] = (nth[f.icon] ?? -1) + 1; let s = 0; for (const c of f.icon) s = s * 31 + c.charCodeAt(0) >>> 0; B[f.id] = { icon: f.icon, n, c: HUE[(s + n * 2) % HUE.length], name: f.name }; }
const GROUND = [c => '', c => `<path d="M0 32L32 0V32Z" fill="${c}"/>`, c => `<path d="M0 22h32v10H0z" fill="${c}"/>`, c => `<circle cx="16" cy="16" r="13" fill="${c}"/>`, c => `<path d="M16 0l16 16-16 16L0 16z" fill="${c}"/>`, c => `<path d="M0 0h16v16H0zM16 16h16v16H16z" fill="${c}"/>`];
/** The square badge of an achievement, as markup. */
export function badgeSvg(id) {
  const b = B[id]; if (!b) return ''; const [r, g, u] = b.c, m = k => `rgb(${[r, g, u].map(v => Math.min(255, v * k | 0)).join()})`, pips = b.n ? Array.from({ length: Math.min(4, b.n) }, (_, i) => `<path d="M${16 + (i - (Math.min(4, b.n) - 1) / 2) * 6 - 2} 27h4v3h-4z" fill="#fff"/>`).join('') : '';
  return `<svg viewBox="0 0 32 32" role="img" aria-label="${b.name.replace(/"/g, '')}"><path d="M0 0h32v32H0z" fill="${m(.62)}"/>${GROUND[(b.n + (b.icon.length % 3)) % GROUND.length](m(1))}<path d="M1 1h30v30H1z" fill="none" stroke="${m(1.7)}" stroke-width="2"/>${sym(b.icon).replace('<svg', `<svg x="${b.n ? 6.5 : 5}" y="${b.n ? 4.5 : 5}" width="${b.n ? 19 : 22}" height="${b.n ? 19 : 22}" style="color:#fff"`)}${pips}</svg>`;
}
export const badgeTag = (id, c = '') => B[id] ? h('i.bdg', { class: c, html: badgeSvg(id), title: B[id].name }) : null;
export const badgeName = id => B[id] ? B[id].name : '';
