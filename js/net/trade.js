// Trading finishes with other people on the page. Both sides put finishes on the table, both press ready on exactly the same
// deal, and after a short countdown they change hands. Changing an offer cancels both sides' ready.
import { h, btn, fill } from '../ui/dom.js';
import { GUN_IDS } from '../data/weapons.js';
import { SKINS, SKIN_IDS } from '../data/skins.js';
const MAX = 6, WAIT = 3, sig = g => (g || []).map(p => p.join('.')).sort().join('_') || '-';
/** What somebody else put on the table, checked. */
const read = x => { if (!x || typeof x !== 'object' || typeof x.to !== 'string') return null; const g = (Array.isArray(x.give) ? x.give : []).slice(0, MAX).filter(p => Array.isArray(p) && GUN_IDS[p[0]] && SKIN_IDS[p[1]] && SKIN_IDS[p[1]] !== 'stock' && !SKINS[SKIN_IDS[p[1]]].pass); return { to: x.to, k: +x.id || 0, g, s: Math.max(0, Math.min(3, x.step | 0)), see: String(x.sees || '').slice(0, 80) }; };
export class Trade {
  constructor(X) { this.X = X; this.my = null; this.t = 0; this.cd = 0; this.told = new Set(); this.key = ''; this.over = 0; this.msg = ''; }
  get net() { return this.X.online; }
  people() { return this.net ? this.net.people().map(p => ({ ...p, x: read(p.x) })) : []; }
  them() { const p = this.my && this.people().find(q => q.id === this.my.to); return p ? { p, x: p.x && p.x.to === this.net.myId ? p.x : null } : null; }
  _put() { const m = this.my; this.net.lobby({ trade: m ? { to: m.to, id: m.k, give: m.g, step: m.s, sees: m.see } : null }); this.key = ''; }
  ask(id) { this.my = { to: id, k: Date.now() % 1e9, g: [], s: 0, see: '' }; this.cd = 0; this.msg = ''; this._put(); }
  leave() { if (this.my && this.my.s !== 2) { this.my = null; this._put(); } this.box = null; }
  toggle(g, s) { const m = this.my; if (!m || m.s >= 2 || SKINS[s].pass) return false; const a = GUN_IDS.indexOf(g), b = SKIN_IDS.indexOf(s), i = m.g.findIndex(p => p[0] === a && p[1] === b); if (i >= 0) m.g.splice(i, 1); else if (m.g.length < MAX) m.g.push([a, b]); else return false; m.s = 0; m.see = ''; this._put(); return true; }
  ready() { const m = this.my, o = this.them(); if (!m || !o || !o.x || m.s >= 2) return; if (!m.g.length && !o.x.g.length) return; if (m.s === 1) { m.s = 0; m.see = ''; } else { m.s = 1; m.see = sig(o.x.g); } this._put(); }
  /** Called all the time, also while the window is closed, so a deal that both sides accepted always finishes. */
  tick(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = .2; const X = this.X, n = this.net; if (!n || !n.info.can) return; const m = this.my;
    if (!m) { for (const p of this.people()) if (p.x && p.x.to === n.myId && p.x.s < 2 && !this.told.has(p.id + p.x.k)) { this.told.add(p.id + p.x.k); if (X.ses().mode === 'menu' && !this.box) { X.snd.play('quest', { v: .6, ui: 1 }); X.toast(p.name + ' wants to trade', null, 'trade', 'Open the locker, then Trade, then Players.'); } } }
    else {
      const o = this.them(); if (m.s >= 3) { if ((this.over -= .2) <= 0) { this.my = null; this._put(); } } else if (!o || this.met && !o.x) { this.my = null; this.met = false; this.msg = 'They left the trade.'; this._put(); X.snd.play('no', { v: .5, ui: 1 }); }
      else if (o.x) { this.met = true; const mine = sig(m.g), theirs = sig(o.x.g); if (m.s === 1 && m.see !== theirs) { m.s = 0; m.see = ''; this.msg = 'Their offer changed. Have another look.'; this._put(); X.snd.play('no', { v: .5, ui: 1 }); } if (m.s === 1 && o.x.s >= 1 && o.x.see === mine) { this.cd += .2; if (this.cd >= WAIT) { m.s = 2; this._put(); } } else if (m.s < 2) this.cd = 0; if (m.s === 2 && o.x.s >= 2 && o.x.see === mine) this._swap(o); }
    }
    if (this.box) this._draw();
  }
  _swap(o) { const P = this.X.prof, m = this.my; for (const [a, b] of m.g) P.lose(GUN_IDS[a], SKIN_IDS[b]); const got = []; for (const [a, b] of o.x.g) got.push(...P.give({ skin: [GUN_IDS[a], SKIN_IDS[b]] })); m.s = 3; this.over = 2; this.met = false; this.cd = 0; this._put(); P.save(); this.msg = 'Trade complete!'; if (got.length && this.X.celebrate) this.X.celebrate(got, 'Trade complete'); else this.X.snd.play('claim', { v: .6, ui: 1 }); }
  view(body, m, x, kit) { this.box = body; this.kit = kit; this.key = ''; this._draw(); }
  _draw() {
    const X = this.X, n = this.net, box = this.box; if (!box || !box.isConnected && this.key) return; const L = n && n.info.can ? this.people() : null, o = this.them(), cd = Math.ceil(WAIT - this.cd), k = JSON.stringify([!!L, L && L.map(p => [p.id, p.name, p.look, p.mode, p.x && p.x.to === n.myId]), this.my, o && o.x, this.msg, this.cd > 0 ? cd : 0, X.prof.allSkins().length]); if (k === this.key) return; this.key = k; const face = p => X.preview.put(h('canvas'), { head: p.look, w: 96, h: 96 }), say = t => h('p.cen', t);
    if (!L) { fill(box, h('div.none', h('b', 'Not connected'), h('p', 'Trading with players works when you are online.'))); return; }
    if (!this.my || !o || this.my.s >= 3) { fill(box, say(this.msg || 'Pick somebody who is on this page right now.'), L.length ? h('div.tlist', ...L.map(p => { const wants = p.x && p.x.to === n.myId; return h('div.lr', { class: wants ? 'me' : '' }, face(p), h('span', p.name), h('small', wants ? 'Wants to trade!' : 'Level ' + p.lv), btn(wants ? 'ACCEPT' : 'TRADE', wants ? 'red sm' : 'sm', () => { X.snd.play('ui', { v: .5, ui: 1 }); this.ask(p.id); this._draw(); })); })) : h('div.none', h('b', 'Nobody else is here yet'), h('p', 'Anybody who has this page open right now shows up in this list.'))); return; }
    const mine = this.my, th = o.x, has = (g, s) => mine.g.some(p => GUN_IDS[p[0]] === g && SKIN_IDS[p[1]] === s), slot = p => { const g = p && GUN_IDS[p[0]], s = p && SKIN_IDS[p[1]]; return h('div.ts', { style: p ? this.kit.rar(SKINS[s].rarity) : {}, onclick: null }, p ? X.preview.put(h('canvas'), { gun: g, skin: s, w: 180, h: 84 }) : null); }, side = (t, g, r) => h('div.tside', { class: r ? 'rdy' : '' }, h('b', t), h('div.six', ...Array.from({ length: MAX }, (_, i) => slot(g[i]))), h('small', r ? 'READY' : 'Choosing...')); const can = th && (mine.g.length || th.g.length), all = X.prof.allSkins().filter(a => X.prof.loose(a[1]));
    const st = box.querySelector('.igrid'), top = st ? st.scrollTop : 0; fill(box, h('div.tduo', side('Your offer', mine.g, mine.s > 0), side(o.p.name, th ? th.g : [], th && th.s > 0)), say(this.cd > 0 && mine.s < 3 ? `Trading in ${Math.max(1, cd)}...` : !th ? `Waiting for ${o.p.name} to accept...` : this.msg || 'Click your finishes to add them. Both of you must press READY.'), h('div.acts2', btn(mine.s ? 'NOT READY' : 'READY', mine.s ? '' : 'red', () => { this.msg = ''; this.ready(); X.snd.play('ui', { v: .5, ui: 1 }); this._draw(); }, { disabled: !can || mine.s >= 2 }), btn('CANCEL', '', () => { this.my = null; this.met = false; this.msg = ''; this._put(); this._draw(); }, { disabled: mine.s >= 2 })),
      h('div.igrid', ...(all.length ? all.map(a => this.kit.skinCard(X, a[0], a[1], { c: has(a[0], a[1]) ? 'on' : '', on: () => { this.msg = ''; X.snd.play(this.toggle(a[0], a[1]) ? 'ui' : 'no', { v: .5, ui: 1 }); this._draw(); } })) : [h('div.none', h('p', 'You have no finishes to offer yet, but you can still receive some.'))]))); const g = box.querySelector('.igrid'); if (g) g.scrollTop = top;
  }
}
