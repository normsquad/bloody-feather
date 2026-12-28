// Ranked play. Eight ranks with three steps each; a step is 100 points. Points above the last step of APEX keep counting.
export const STEP = 100, ROMAN = ['I', 'II', 'III'];
export const RANKS = [
  { id: 'bronze',   name: 'Bronze',   c: ['#c8783a', '#4a2510', '#ffc890'], bird: 'r_bronze',  fins: ['rb1', 'rb2', 'rb3'], title: 'rk_bronze',  skill: .12 },
  { id: 'silver',   name: 'Silver',   c: ['#aeb8c4', '#333b45', '#ffffff'], bird: 'r_silver',  fins: ['rs1', 'rs2', 'rs3'], title: 'rk_silver',  skill: .26 },
  { id: 'gold',     name: 'Gold',     c: ['#e8b030', '#5a3c08', '#fff0a8'], bird: 'r_gold',    fins: ['rg1', 'rg2', 'rg3'], title: 'rk_gold',    skill: .40 },
  { id: 'platinum', name: 'Platinum', c: ['#5ac8c0', '#0f3a3e', '#d0fffa'], bird: 'r_plat',    fins: ['rp1', 'rp2', 'rp3'], title: 'rk_plat',    skill: .53 },
  { id: 'diamond',  name: 'Diamond',  c: ['#5a92ff', '#142a6a', '#dbe8ff'], bird: 'r_diamond', fins: ['rd1', 'rd2', 'rd3'], title: 'rk_diamond', skill: .66 },
  { id: 'obsidian', name: 'Obsidian', c: ['#9a50f0', '#1c0c30', '#e0b8ff'], bird: 'r_master',  fins: ['ro1', 'ro2', 'ro3'], title: 'rk_master',  skill: .78 },
  { id: 'warlord',  name: 'Warlord',  c: ['#f0342a', '#4a0808', '#ffb09a'], bird: 'r_war',     fins: ['rw1', 'rw2', 'rw3'], title: 'rk_war',     skill: .90 },
  { id: 'apex',     name: 'APEX',     c: ['#ffd060', '#141014', '#fffbe0'], bird: 'r_apex',    fins: ['ra1', 'ra2', 'ra3'], title: 'rk_apex',    skill: 1 },
];
export const TOP = RANKS.length * 3 - 1;
/** Everything about a number of points: { i step 0-23, r rank, t step in the rank, p points inside the step, R, name } */
export function rankOf(rp) { const i = Math.min(TOP, Math.max(0, Math.floor(rp / STEP))), r = Math.floor(i / 3), t = i % 3; return { i, r, t, p: Math.floor(rp - i * STEP), R: RANKS[r], name: `${RANKS[r].name} ${ROMAN[t]}` }; }
/** What reaching the end of a step pays: every step a finish, the last one of a rank also its chicken and title. */
export const rankPrize = i => { const R = RANKS[Math.floor(i / 3)], t = i % 3; return { fin: R.fins[t], ...(t === 2 ? { bird: R.bird, title: R.title } : {}), coins: 5000 + i * 2500 }; };
/** What can be played for rank, and where. The map is the same for everybody and changes every quarter of an hour, so that people of one rank meet. */
export const RANKED = ['tdm', 'ffa', 'ctf', 'snipers', 'gungame'], SHIFT = 15 * 60e3;
export const rankedMap = (mode, maps, now = Date.now()) => maps[(Math.floor(now / SHIFT) * 7 + RANKED.indexOf(mode) * 4) % maps.length];
/** Points for a match. A win is worth about a quarter of a step; the higher the rank, the more a defeat hurts. late: came in after the match was half over. */
export function rankPoints({ teams, won, draw, place, n, kills, deaths, mvp, late }, r) {
  const f = Math.max(-1, Math.min(1, (kills - deaths) / Math.max(6, kills + deaths))) * 7, bad = .45 + .55 * r / 7; let p;
  if (teams) p = won ? 26 + f + (mvp ? 6 : 0) : draw ? 4 + f : -20 + f + (mvp ? 6 : 0); else { const q = (place - 1) / Math.max(1, n - 1); p = place === 1 ? 34 : place === 2 ? 25 : place === 3 ? 18 : 16 - q * 38; p += f * .5; }
  p = p < 0 ? p * bad : p; if (won) p = Math.max(12, p); return Math.round(late ? Math.max(0, p * .5) : p);
}
/** Leaving a ranked match before it is over. */
export const QUIT = r => -Math.round(12 + r * 1.6);
/** A rank emblem: a shield that grows wings and spikes with the rank, with one, two or three pips. */
let drawn = 0;
export function emblem(r, t = 0, pips = 1) {
  const [a, b, c] = RANKS[r].c, id = 'rk' + ++drawn, w = [0, 0, 1, 1, 2, 2, 3, 3][r], sp = [0, 1, 1, 2, 2, 3, 3, 4][r], P = (d, f, o = '') => `<path d="${d}" fill="${f}" ${o}/>`;
  const wing = k => Array.from({ length: w + 1 }, (_, i) => w ? `M${32 + k * 15} ${20 + i * 8}L${32 + k * (31 - i * 3)} ${10 + i * 8}L${32 + k * (27 - i * 3)} ${22 + i * 8}L${32 + k * 15} ${30 + i * 7}Z` : '').join('');
  const spikes = Array.from({ length: sp }, (_, i) => { const x = 32 + (i - (sp - 1) / 2) * 8, h = 6 + (1 - Math.abs(i - (sp - 1) / 2) / 3) * 6; return `M${x - 4} 15L${x} ${14 - h}L${x + 4} 15Z`; }).join('');
  const mark = [ 'M24 34l8-9 8 9-3 3-5-6-5 6Z', 'M23 30l9-7 9 7v4l-9-7-9 7ZM25 38l7-6 7 6v3l-7-6-7 6Z', 'M32 21l4 8 8 1-6 6 2 9-8-5-8 5 2-9-6-6 8-1Z', 'M32 20l5 9 8 4-8 4-5 9-5-9-8-4 8-4Z', 'M24 24h16l6 8-14 16-14-16ZM24 32h16l-8 11Z', 'M32 19l7 12-4 17h-6l-4-17Z', 'M20 24l8 4 4-8 4 8 8-4-3 12h-18ZM24 39h16l-2 6h-12Z', 'M32 17l4 9 10-3-5 9 7 6-10 2-2 9-4-7-4 7-2-9-10-2 7-6-5-9 10 3Z'][r];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}a" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="${c}"/><stop offset=".45" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${b}"/><stop offset="1" stop-color="#07080a"/></linearGradient></defs>${P(wing(-1) + wing(1), `url(#${id}a)`)}${P(spikes, `url(#${id}a)`)}${P('M32 11L51 17V34C51 46 42 53 32 58C22 53 13 46 13 34V17Z', `url(#${id}a)`)}${P('M32 15L47.5 20V34C47.5 44 40 50 32 54C24 50 16.5 44 16.5 34V20Z', `url(#${id}b)`)}${P(mark, `url(#${id}a)`, r === 4 ? 'fill-rule="evenodd"' : '')}${pips ? Array.from({ length: t + 1 }, (_, i) => { const x = 32 + (i - t / 2) * 9; return P(`M${x - 4} 59l4-4 4 4-4 4Z`, c, `stroke="${b}" stroke-width="1"`); }).join('') : ''}</svg>`;
}
