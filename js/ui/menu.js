// The main menu over the live arena, the pages and windows that open on top of it, small messages, and the level-up card.
import { h, set, css, cls, pic, fill } from './dom.js';
import { art, sym, logoMark, isArt } from './icons.js';
import { SCREENS } from './screens.js';
import { VERSION } from '../data/updates.js';
import { rewardWords, pieces } from '../meta/profile.js';
import { BUNDLES, PASS, SEASON, xpFor } from '../data/rewards.js';
import { lookOf } from '../data/chickens.js';
import { ABILITIES } from '../data/abilities.js';
import { MODES } from '../data/modes.js';
import { MAPS } from '../world/env.js';
import { titleTag } from './tags.js';
import { Party } from './party.js';
import { packWear } from '../net/codec.js';
import { crest, stepWords, rankMap } from './ranked.js';
import { rankOf } from '../data/ranks.js';
import { fmt, mmss } from '../util.js';

const TIPS = ['Slide, then jump: you keep all of your speed.', 'Headshots pay an extra 50 coins.', 'Keep the kill streak going for up to 5 times the coins.', 'Walk over dropped coins before they vanish.', 'You run faster with a blade in your hands.', 'Frags bounce once. Bank them around corners.', 'New items reach the shop every midnight.', 'Lethals refill every time you spawn. Throw them.', 'Click the name of a set to see everything in it.', 'Shop chickens never come out of a crate, and crate chickens are never sold.', 'There is a free spin every 30 minutes.', 'Shooting ends your spawn protection early.', 'Taunt over somebody you just dropped.', 'Take the gun of whoever you just killed. It keeps its finish.', 'In Aerial Assault, bail out before the airframe goes. The blast does not care that you are in it.', 'Every key can be changed under Settings, Keys.', 'Reach a level, then collect that battle pass tier.', 'Bots wear gear you can earn. See something you like? Look for it in the locker.'];
const NAV = [['play', 'PLAY'], ['ranked', 'RANKED'], ['loadout', 'LOADOUT'], ['locker', 'LOCKER'], ['pass', 'BATTLE PASS'], ['cases', 'CRATES'], ['shop', 'SHOP'], ['feats', 'ACHIEVEMENTS'], ['leaders', 'LEADERS']];
const thumb = id => new URL('../../assets/maps/' + id + '.thumb.webp', import.meta.url).href, FOUND = new Map();
/** 950, 12,400, 125K, 3.4M: the exact number is in the tooltip and in the shop. */
const short = n => { const cut = (v, u) => (v < 100 ? Math.floor(v * 10) / 10 : Math.floor(v)) + u; return n < 1e5 ? fmt(n) : n < 1e6 ? cut(n / 1e3, 'K') : n < 1e9 ? cut(n / 1e6, 'M') : cut(n / 1e9, 'B'); };
export const shot = id => `url("${FOUND.get(id) || thumb(id)}")`;
/** Load every map picture ahead of time, and try again when one does not come through. */
export async function shots(ids) { let late = 0; for (const id of ids) for (let go = 0; go < 6; go++) { const im = new Image(), u = thumb(id) + (go ? '?r=' + go : ''); im.src = u; try { await im.decode(); if (go) { FOUND.set(id, u); late++; } FOUND.set('im' + id, im); break; } catch { await new Promise(r => setTimeout(r, 700 * (go + 1))); } } return late; }
/** The picture for any reward: a render for finishes, chickens and guns, a drawing for everything else. */
export function face(x, r, w = 200, hh = 110, o = {}) {
  if (r.title) return h('div.tpic', titleTag(r.title)); if (r.fin) return pic(x.preview, { gun: 'swatch', skin: r.fin, w, h: hh, yaw: .42, pitch: .16, roll: .12 }); if (r.skin) return pic(x.preview, { gun: r.skin[0], skin: r.skin[1], w, h: hh, yaw: .12, ...o }); if (r.gun) return pic(x.preview, { gun: r.gun, w, h: hh, yaw: .12, ...o }); if (r.bird) return pic(x.preview, birdSpec(x, r.bird, hh * .92 | 0, hh)); if (r.lethal) return pic(x.preview, { lethal: r.lethal, w, h: hh }); if (r.ability) return h('i.pic', { html: sym(ABILITIES[r.ability].icon), style: { color: rewardWords(r)[2] } }); return h('i.pic', { html: art(rewardWords(r)[1]) });
}
/** Head and shoulders of a chicken, for tiles. */
export const birdSpec = (x, id, w = 180, hh = 220) => ({ body: lookOf(id), hold: 'warden', w, h: hh, view: .42, py: .05, fit: 1 });

export class Menu {
  /** x: { prof, snd, preview, ses(), input, net(), act } */
  constructor(root, wins, x) { this.root = root; this.wins = wins; this.x = x; x.menu = this; this.win = null; this.bi = 0; this.tip = Math.floor(Math.random() * TIPS.length); this.lvq = []; this._build(); x.prof.on(() => { this.dirty = true; }); }
  snd(k, o) { this.x.snd.play(k, { ui: 1, v: .5, ...o }); }

  /** The sound of winning something; lv is how rare it is, 0 to 4. The music steps back for a moment. */
  win1(lv) { this.snd('got' + lv, { v: [1.2, 1, .9, .85, .8][lv] }); this.x.snd.hush(1.2 + lv * .6); }

  // ----------------------------------------------------------------------------------------------------------- main menu
  _build() {
    const x = this.x, E = this.e = {}, go = n => () => this.go(n), cur = (k, ic, w, o) => { const n = h('b', '0'); E['c_' + k] = n; return h('button.cur', { type: 'button', 'aria-label': w, title: w, onclick: () => this.open(o[0], o[1]) }, h('i', { html: art(ic) }), n); };
    this.bar = h('header#bar', h('button.logo', { type: 'button', 'aria-label': 'Bloody Feather, main menu', onclick: () => { if (this.win && !this.win.locked) this.close(); } }, h('i', { html: logoMark() }), h('b', 'BLOODY'), h('b.f', 'FEATHER')),
      E.nav = h('nav', ...NAV.map(([k, t]) => { const b = h('button', { type: 'button', onclick: go(k) }, t); E['n_' + k] = b; return b; })), h('div.purse', cur('gems', 'gem', 'Diamonds', ['shop', { tab: 'gems' }]), cur('coins', 'coin', 'Coins', ['shop', { tab: 'daily' }]), cur('spins', 'spin', 'Rolls', ['loadout', { slot: 'l0' }])), E.fr = h('button.sq.frb', { type: 'button', 'aria-label': 'Friends and account', title: 'Friends and account', onclick: go('friends') }, h('i', { html: sym('people') }), E.frn = h('b.badge', { hidden: true })), h('button.sq', { type: 'button', 'aria-label': 'Settings', html: sym('gear'), onclick: go('settings') }));
    document.body.append(this.bar); this.side = h('div#side'); document.body.append(this.side);
    const tile = (k, ic, t, f) => { const s = h('small'), b = h('button.gt', { type: 'button', onclick: f }, h('i', { html: isArt(ic) ? art(ic) : sym(ic) }), h('span', h('b', t), s)); b.s = s; E[k] = b; return b; };
    this.root.append(
      h('section.match', E.shot = h('button.shot', { type: 'button', 'aria-label': 'Change mode or map', onclick: go('play') }, h('small', 'Next match'), E.mode = h('h1'), E.map = h('b'), E.place = h('span'), h('em', 'CHANGE MODE OR MAP')),
        E.spawn = h('button.deploy', { type: 'button', onclick: () => x.act.spawn() }, h('b', 'DEPLOY'), E.press = h('kbd', 'SPACE')), E.say = h('p.say', { hidden: true }), E.rk = h('button.rkc', { type: 'button', onclick: () => this.open('ranked') }), h('div.live', E.dot = h('i'), E.lw = h('span')), h('button.lnk', { type: 'button', onclick: () => { this.snd('ui'); x.act.spectate(); } }, h('i', { html: sym('spectate') }), 'Watch the bots fight'), E.bun = h('button.offer', { type: 'button', onclick: () => this.open('bundle', { id: BUNDLES[this.bi].id }) })),
      E.hero = h('canvas.hero', { role: 'img', 'aria-label': 'Your chicken' }), (this.party = new Party(this, x, E.hero)).el,
      E.card = h('button.card', { type: 'button', 'aria-label': 'Your profile', onclick: () => this.open('profile') }, E.lv = h('b.lvn'), h('div', E.nm = h('strong'), h('div.bar', E.xp = h('i')), E.xpt = h('small'))),
      h('section.right', h('h2', 'Challenges', E.claim = h('button.lnk.red', { type: 'button', onclick: () => this._claimAll() }, 'COLLECT ALL')), E.qs = h('div.ql'), h('h2', 'Rewards'), h('div.gts', tile('rew', 'rewards', 'Daily reward', () => this.open('daily')), tile('spin', 'spin', 'Free spin', () => this.open('spin')), tile('gift', 'gift', 'Playtime gift', () => this._gift()))),
      E.pass = h('button.passbar', { type: 'button', onclick: go('pass') }, h('span', h('small', `Season ${SEASON.n}`), h('b', SEASON.name)), E.pt = h('em'), h('div.next', E.pn = h('div.pn'), E.ptx = h('span')), E.pr = h('u')),
      E.tip = h('p.tip'), h('button.lnk.ver', { type: 'button', onclick: () => this.open('updates') }, `What's new in ${VERSION}`), window.desktop ? h('button.lnk.quit', { type: 'button', onclick: () => { x.prof.save(); window.desktop.quit(); } }, 'Quit game') : h('i', { hidden: true }));
    E.bar = this.bar; this._bundle(); this.refresh();
  }
  /** Open a page from the top bar, or close it when it is already open. */
  go(n) { if (this.win && this.win.locked) return; if (this.win && this.win.name === n) { this.close(); return; } this.open(n); }
  _bundle(d = 0) { const own = this.x.prof.d.bought, L = BUNDLES.some(b => !own[b.id]) ? BUNDLES.filter(b => !own[b.id]) : BUNDLES, n = L.length, b = L[this.bi = (this.bi + d + n) % n], g = b.items.find(q => q.skin), f = b.items.find(q => q.fin); this.e.bun.style.setProperty('--a', b.accent); fill(this.e.bun, h('span', h('small', 'Featured bundle'), h('b', b.name), h('em', fmt(b.gems), h('i', { html: art('gem') }), h('s', fmt(b.old)))), pic(this.x.preview, g ? { gun: g.skin[0], skin: g.skin[1], w: 320, h: 140, yaw: .1 } : { gun: 'swatch', skin: f.fin, w: 320, h: 140, yaw: .42, pitch: .16, roll: .12 })); }
  _quests() {
    const P = this.x.prof, E = this.e; fill(E.qs, ...P.d.quests.map((q, i) => { const Q = P.quest(q), [w, ic] = rewardWords(Q.give), ok = q.p >= Q.n; return h('button.q', { type: 'button', class: ok ? 'ok' : '', disabled: !ok, onclick: () => this._claim(i) }, h('div', h('span', Q.text), h('div.bar', h('i', { style: { width: Math.min(100, q.p / Q.n * 100) + '%' } }))), h('div.rw', h('i', { html: art(ic) }), h('b', ok ? 'COLLECT' : `${fmt(q.p)}/${fmt(Q.n)}`), h('small', w))); }));
  }
  _claim(i) { const g = this.x.prof.claimQuest(i); if (!g) return; this.celebrate(g, 'Challenge complete'); this.refresh(); }
  _claimAll() { const P = this.x.prof, all = []; for (let i = 0; i < 3; i++) { const g = P.claimQuest(i); if (g) all.push(...g); } if (all.length) this.celebrate(all, 'Challenges complete'); this.refresh(); }
  _gift() { const P = this.x.prof, l = P.giftLeft(); if (l === 0) { const g = P.claimGift(); this.celebrate(g, 'Playtime gift'); } else { this.snd('no'); this.toast(l < 0 ? 'All gifts opened for today' : 'Next gift in ' + mmss(l), null, 'gift', l < 0 ? 'They come back at midnight.' : 'Keep playing to open it.'); } }
  /** Your chicken with your primary weapon, turning when you drag it. */
  hero() { const d = this.x.prof.d, g = d.load.guns[0]; this.x.preview.watch(this.e.hero, { body: d.look, hold: g, mods: this.x.prof.modsOf(g), holdSkin: d.eq[g] || 'stock', num: 7, spin: false, yaw: this.hy ?? .5, dist: 4.6, cy: .98 }); }
  /** Redraw everything that depends on the profile. */
  refresh() {
    this.dirty = false; const P = this.x.prof, d = P.d, E = this.e, A = this.x.acct, L = A && A.lobby; if (A) A.wear(packWear(d, P.loadout(), P.tag(true), rankOf(d.rp).i)); for (const k of ['gems', 'coins', 'spins']) { set(E['c_' + k], short(d[k])); E['c_' + k].parentNode.title = `${{ gems: 'Diamonds', coins: 'Coins', spins: 'Rolls' }[k]}: ${fmt(d[k])}`; } this.fit(); set(E.lv, String(d.lv)); css(E.xp, 'width', d.xp / xpFor(d.lv) * 100 + '%'); set(E.xpt, `${fmt(d.xp)} / ${fmt(xpFor(d.lv))} XP`); set(E.nm, d.name); this._quests(); cls(E.claim, 'on', P.questsReady() > 1);
    const rk = L ? L.rk && { mode: L.mode, map: rankMap(L.mode) } : this.x.ranked, M = MODES[rk ? rk.mode : L ? L.mode : d.set.mode] || MODES.tdm, air = M.air, W = MAPS[M.map || (rk ? rk.map : L ? L.map : d.set.map)] || MAPS.canal, q = rankOf(d.rp); set(E.shot.firstChild, rk ? 'Next match, ranked' : 'Next match'); if (E.rk._k !== d.rp) { E.rk._k = d.rp; fill(E.rk, crest(q.i), h('span', h('small', 'Ranked'), h('b', { style: { color: q.R.c[0] } }, q.name), h('div.bar', h('i', { style: { width: Math.min(100, q.p) + '%', background: q.R.c[0] } }))), h('em', stepWords(d.rp))); } set(E.mode, M.name); set(E.map, W.name); set(E.place, air ? '51 jets, and trenches below' : M.big ? `${W.place}. ${M.size} birds` : W.place); css(E.shot, '--shot', shot(W.id)); set(E.shot.lastChild, L && !A.lead ? 'THE LEADER PICKS THE MATCH' : 'CHANGE MODE OR MAP'); this.hero();
    const pr = P.passReady(), nx = Math.min(PASS.length - 1, P.tiers); set(E.pt, `TIER ${P.tiers} / ${PASS.length}`); set(E.pr, pr ? `${pr} TO COLLECT` : 'VIEW PASS'); cls(E.pass, 'rdy', pr > 0); if (E.pn._i !== nx) { E.pn._i = nx; const r = pieces(PASS[nx])[0]; fill(E.pn, face(this.x, r, 150, 70)); set(E.ptx, P.tiers >= PASS.length ? 'Pass complete' : `Level ${nx + 1}: ${rewardWords(r)[0]}`); }
    const n = Object.values(d.cases).reduce((a, b) => a + b, 0); badge(E.n_cases, n); badge(E.n_pass, pr); badge(E.n_locker, P.fresh()); badge(E.n_feats, P.featsReady()); badge(E.rew, P.dailyReady() ? 1 : 0); if (this.win && this.win.refresh) this.win.refresh();
  }
  /** Shrink the top bar step by step until every tab is clear of the numbers beside it. */
  fit() { const n = this.e.nav, B = this.bar; if (!n || !B.offsetParent && !B.offsetWidth) return; const k = innerWidth + '|' + ['gems', 'coins', 'spins'].map(q => this.e['c_' + q].textContent.length); if (k === this._fk) return; this._fk = k; for (let i = 0; i < 5; i++) { B.dataset.fit = i; if (n.scrollWidth <= n.clientWidth + 1) break; } }
  /** Clocks and the status line. */
  tick(dt, shown) {
    if ((this.ft = (this.ft || 0) - dt) < 0) { this.ft = 1.5; const N = this.x.prof.featNews(); if (N.length > 3) this.toast(`${N.length} achievements unlocked`, null, 'trophy', 'Collect the rewards on the achievements page.'); else for (const f of N) this.toast('Achievement unlocked', f.give, 'trophy', f.name); if (N.length) this.snd('quest', { v: .8 }); }
    if (this.dirty) this.refresh(); this._rain(dt); this._lvl(dt); if (this.win && this.win.tick) this.win.tick(dt); if (!shown) return; const E = this.e, x = this.x, P = x.prof; this.t1 = (this.t1 || 0) - dt; if (this.t1 < 0) {
      this.t1 = .25; this.fit(); this.party.tick(); this.party.button(); const w = P.wheelLeft(), g = P.giftLeft(), s = x.ses(), n = x.net(); set(E.spin.s, w > 0 ? 'Ready in ' + mmss(w) : 'Ready now'); cls(E.spin, 'rdy', w <= 0); set(E.gift.s, g < 0 ? 'Back tomorrow' : g === 0 ? 'Ready now' : 'Opens in ' + mmss(g)); cls(E.gift, 'rdy', g === 0); set(E.rew.s, P.dailyReady() ? 'Ready now' : 'Collected today'); cls(E.rew, 'rdy', P.dailyReady());
      { const L = x.acct && x.acct.lobby, k = L ? L.m.length - 1 : 0; set(E.lw, L ? k ? `In a lobby with ${k} friend${k > 1 ? 's' : ''}` : 'Your lobby is open. Invite somebody' : n.words); } css(E.dot, 'background', n.online || x.acct && x.acct.lobby ? '#59c36a' : '#b98a2f'); set(E.press, x.input.dev === 'pad' ? (x.input.xb ? 'Y' : '△') : x.input.dev === 'touch' ? 'TAP' : 'SPACE'); void s; }
    this.tt = (this.tt ?? 9) + dt; if (this.tt > 9) { this.tt = 0; this.tip = (this.tip + 1) % TIPS.length; set(E.tip, TIPS[this.tip]); this._bundle(1); }
  }

  // --------------------------------------------------------------------------------------------------- pages and windows
  /** Show a page (fills the screen below the top bar) or a window. Each screen returns { el, title, page, tabs, foot, refresh, tick, close, after }. */
  open(name, o = {}) {
    const S = SCREENS[name]; if (!S) return; if (this.win) this._shut(); this.snd('open'); const w = S(this, this.x, o); w.name = name; const el = w.el, esc = () => this.close(), pg = !!w.page;
    const fr = pg ? h('div.page', { class: 'f-' + name }, h('div.ph', h('h1', w.title), w.sub ? h('span', w.sub) : null, w.tabs || null, w.head || null), el, h('div.pf', w.locked ? null : h('button.key', { type: 'button', onclick: esc }, h('kbd', this.x.input.dev === 'pad' ? (this.x.input.xb ? 'B' : 'O') : 'ESC'), 'BACK'), ...(w.foot || []))) : h('div.frame', { class: 'f-' + name + ' ' + (w.tone || '') + (w.full ? ' full' : '') }, w.bare ? null : h('div.fh', h('h2', w.title), w.locked ? null : h('button.sq', { type: 'button', 'aria-label': 'Close', html: sym('x'), onclick: esc })), w.tabs || null, el);
    this.win = w; fill(this.wins, h('div.shade', { onclick: () => { if (!w.locked && !pg) this.close(); } }), fr); this.wins.className = 'on' + (pg ? ' paged' : '') + (w.full ? ' whole' : ''); document.body.classList.toggle('whole', !!w.full); this.root.classList.add('under'); document.body.classList.toggle('paged', pg); for (const [k] of NAV) this.e['n_' + k].classList.toggle('on', k === name); if (w.refresh) w.refresh(); el.tabIndex = -1; el.focus({ preventScroll: true }); return w;
  }
  _shut() { const w = this.win; this.win = null; if (w && w.close) w.close(); fill(this.wins); this.wins.className = ''; this.root.classList.remove('under'); document.body.classList.remove('paged', 'whole'); for (const [k] of NAV) this.e['n_' + k].classList.remove('on'); }
  close(quiet) { if (!this.win) return; const w = this.win; if (!quiet) this.snd('back'); this._shut(); if (w.after) w.after(); if (this.x.act.closed) this.x.act.closed(w.name); }

  // ------------------------------------------------------------------------------------------------------ small messages
  toast(title, give, ic = 'target', text = '') { const [w, k] = give ? rewardWords(give) : ['', ic], T = this.x.toasts, r = h('div.toast', h('i', { html: art(give ? k : ic) }), h('div', h('b', title), text ? h('span', text) : null, w ? h('span.g', (ic === 'quest' ? 'Collect ' : '+') + w) : null)); T.append(r); while (T.children.length > 3) T.firstChild.remove(); const ms = Math.max(3800, (title.length + text.length) * 62); setTimeout(() => r.classList.add('out'), ms); setTimeout(() => r.remove(), ms + 400); }
  /** The level-up card that slides in at the side of the screen. */
  level(u) { this.lvq.push(u); }
  _lvl(dt) {
    if (this.x.ses().reel || this.win && this.win.full) { if (this.lvc) { this.lvc.remove(); this.lvc = null; this.lvt = 0; } return; } // the page after a match shows it itself; the card comes afterwards
    if (this.lvt > 0) { this.lvt -= dt; if (this.lvt <= 0 && this.lvc) { const c = this.lvc; this.lvc = null; c.classList.add('bye'); setTimeout(() => c.remove(), 450); this.lvt = 0; this.lvw = .35; } return; } if (this.lvw > 0) { this.lvw -= dt; return; } const u = this.lvq.shift(); if (!u) return;
    const r = PASS[u.lv - 1], list = pieces(u.give); this.lvc = h('div.lvup', h('small', 'Level up'), h('b.n', String(u.lv)), h('div.lg', ...list.map(g => h('span', h('i', { html: art(rewardWords(g)[1]) }), '+' + rewardWords(g)[0]))), r ? h('div.lp', face(this.x, pieces(r)[0], 160, 76), h('span', h('small', `Battle pass tier ${u.lv}`), h('b', pieces(r).map(q => rewardWords(q)[0]).join(' + ')))) : null); fill(this.side, this.lvc); this.lvt = 6.2; this.snd('level', { v: .75 }); if (u.give.coins) this.snd('coins', { v: .35, d: .35 });
  }
  /** The big "you got this" screen. */
  celebrate(list, title = 'Received') {
    if (!list || !list.length) return; const L = squash(list), rare = L.some(r => r.skin || r.bird || r.ability || r.lethal), box = h('div.cele', { onclick: () => done() }, h('h2', title), h('div.gets', { class: L.length > 8 ? 'many' : '' }, ...L.map((r, i) => { const [w, , c] = rewardWords(r); return h('div.get', { style: { '--r': c, animationDelay: Math.min(1.2, i * .09) + 's' } }, r.bird ? this.x.preview.put(h('canvas.bd'), birdSpec(this.x, r.bird, 260, 300)) : face(this.x, r, 420, 200, { yaw: .15 }), r.title ? h('b', 'Title') : h('b', w), r.dupe ? h('small', `Already owned: ${fmt(r.dupe)} coins instead`) : null); })), h('span.tap', this.x.input.dev === 'touch' ? 'Tap to continue' : 'Click to continue')); let gone = 0; const done = () => { if (gone) return; gone = 1; this.snd('back'); box.classList.add('out'); this.celeb = null; setTimeout(() => box.remove(), 220); }; this.celeb = done; this.x.top.append(box); this.win1(Math.max(...L.map(r => ['common', 'rare', 'epic', 'legendary', 'mythic'].indexOf(rewardWords(r)[3])), 0)); void rare; if (L.some(l => l.coins)) this.snd('coins', { v: .5, d: .15 });
  }

  // -------------------------------------------------------------------------------------------------- falling feathers
  /** Feathers drift down when something rare turns up. */
  rain(n) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) n = Math.min(n, 5); const L = this.drops || (this.drops = []); for (let i = 0; i < n && L.length < 60; i++) L.push({ x: Math.random(), y: -.08 - Math.random() * .6, v: .10 + Math.random() * .12, a: Math.random() * 6, w: 1.2 + Math.random() * 1.6, s: .6 + Math.random() * .7, k: Math.random() < .3 ? 1 : 0 }); }
  _rain(dt) {
    const L = this.drops, c = this.x.rain; if (!L || !L.length) { if (this.rained) { this.rained = 0; c.getContext('2d').clearRect(0, 0, c.width, c.height); } return; } this.rained = 1; const W = innerWidth, H = innerHeight; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const q = c.getContext('2d'); q.clearRect(0, 0, W, H); const sz = H * .06;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.y += p.v * dt; p.a += p.w * dt; if (p.y > 1.1) { L.splice(i, 1); continue; } const sw = Math.sin(p.a) * .03; q.save(); q.translate((p.x + sw) * W, p.y * H); q.rotate(Math.cos(p.a) * .9 + .6); q.scale(p.s * sz / 24, p.s * sz / 24 * (.55 + .45 * Math.abs(Math.cos(p.a * .7)))); q.fillStyle = p.k ? '#a5121c' : '#dcd8cf'; q.beginPath(); q.moveTo(0, -12); q.quadraticCurveTo(7, -6, 5, 3); q.quadraticCurveTo(3, 9, 0, 11); q.quadraticCurveTo(-4, 8, -5, 2); q.quadraticCurveTo(-6, -7, 0, -12); q.fill(); q.strokeStyle = '#0006'; q.lineWidth = .7; q.beginPath(); q.moveTo(0, -10); q.lineTo(0, 15); q.stroke(); q.restore(); }
  }
}
/** Add up plain currency so that collecting twenty tiers does not show twenty coin tiles. */
function squash(list) { const o = [], sum = {}; for (const r of list) { if (r.skin || r.fin || r.title || r.bird || r.gun || r.ability || r.lethal) { o.push(r); continue; } const k = r.case ? 'case' + r.case : r.coins ? 'coins' : r.gems ? 'gems' : r.spins ? 'spins' : 'xp'; if (!sum[k]) o.push(sum[k] = { ...r }); else if (r.case) sum[k].n += r.n; else sum[k][k] += r[k]; } return o; }
export function badge(el, n) { let b = el.querySelector('.badge'); if (!n) { if (b) b.remove(); return; } if (!b) { b = h('b.badge'); el.append(b); } set(b, String(Math.min(99, n))); }
