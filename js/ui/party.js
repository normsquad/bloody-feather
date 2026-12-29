// Friends on the main menu: everybody in your lobby stands next to you, says whether they are ready, and the leader starts the match from there.
import { h, fill, set, cls } from './dom.js';
import { sym } from './icons.js';
import { titleTag, badgeTag } from './tags.js';
import { readWear } from '../net/codec.js';
import { MODES } from '../data/modes.js';
import { MAPS } from '../world/env.js';

const symb = k => h('i.sy', { html: sym(k) }), SPOT = ['r1', 'l1', 'r2', 'l2'];
export class Party {
  /** m: the menu, x: what it was given. hero: the picture of your own chicken. */
  constructor(m, x, hero) {
    this.m = m; this.x = x; this.hero = hero; this.sig = ''; this.mates = new Map(); this.el = h('div.party', this.top = h('div.ptt'), this.asks = h('div.pti'), this.pl = h('div.ptn'),
      this.add = ['l', 'r'].map(s => h('button.ptadd.' + s, { type: 'button', title: 'Play with a friend', 'aria-label': 'Invite a friend', onclick: () => this.invite() }, symb('plus'), h('span', 'INVITE'))));
  }
  get A() { return this.x.acct; }
  invite() { this.m.open('friends'); }
  /** Called a few times a second; does something only when there is news. */
  tick() { const A = this.A; if (!A) return; const L = A.lobby, k = [A.v, A.in, A.off, JSON.stringify(L), A.asks.length].join('|'); if (k !== this.sig) { this.sig = k; this.draw(); } }
  draw() {
    const A = this.A, L = A.lobby, m = this.m, me = A.mine, lead = A.lead, root = m.root, others = L ? L.m.filter(q => q.id !== A.me.id) : []; cls(root, 'inlob', !!L); cls(this.el, 'far', A.off === 'none');
    // the birds: whoever is already standing there keeps their place
    const seen = new Set(others.slice(0, 4).map(q => q.id)); for (const [id, c] of this.mates) if (!seen.has(id)) { c.cv.remove(); c.pl.remove(); this.x.preview.stop(c.cv); this.mates.delete(id); }
    for (const q of others.slice(0, 4)) {
      let c = this.mates.get(q.id); if (!c) { const used = new Set([...this.mates.values()].map(k => k.at)), at = SPOT.find(s => !used.has(s)); c = { at, cv: h('canvas.hero.mate.' + at, { 'aria-label': q.name }), pl: h('div.plate.' + at) }; this.mates.set(q.id, c); root.insertBefore(c.cv, this.hero); this.el.append(c.pl); }
      const w = readWear(q.w, q.name), g = w.load.guns[0]; c.cv.style.opacity = q.here ? 1 : .35; this.x.preview.watch(c.cv, { body: w.look, hold: g, holdSkin: w.load.skins[g] || 'stock', mods: w.load.mods && w.load.mods[g], num: 7, spin: false, drag: false, yaw: c.at[0] === 'l' ? .75 : .2, pitch: .06, dist: 4.6, cy: .98, late: c.at.charCodeAt(1) * 1.7 + (c.at[0] === 'l' ? .9 : 0) }); this.plate(c.pl, q, w, L, lead, false);
    }
    fill(this.pl, ...others.slice(4).map(q => h('span.ptx', { class: q.ready || q.id === L.lead ? 'ok' : '' }, q.id === L.lead ? symb('crown') : h('i.dot'), q.name, lead ? h('button', { type: 'button', title: 'Remove from the lobby', 'aria-label': `Remove ${q.name}`, html: sym('x'), onclick: () => A.lb('kick', { id: q.id }) }) : null)));
    if (L && !this.mine) this.el.append(this.mine = h('div.plate.me')); if (this.mine) { this.mine.hidden = !L; if (L) this.plate(this.mine, me, { tag: this.x.prof.tag(L.rk) }, L, lead, true); }
    fill(this.top, L ? h('div.ptb', h('small', 'Lobby'), h('b', { title: 'Friends can join with this code' }, L.code.toUpperCase()), h('span', `${L.m.length} of 10`), h('button.lnk', { type: 'button', onclick: () => this.invite() }, 'Invite'), h('button.lnk', { type: 'button', onclick: () => { m.snd('back'); A.lb('leave'); } }, 'Leave')) : null);
    fill(this.asks, ...(L ? [] : A.asks).slice(-3).map(q => h('div.ptask', h('div', h('b', `${q.from.name} invites you`), h('small', `${q.rk ? 'Ranked ' : ''}${(MODES[q.mode] || MODES.tdm).name}, ${(MAPS[q.map] || MAPS.canal).name}`)), h('button.btn.red.sm', { type: 'button', onclick: () => { m.snd('claim', { v: .4 }); A.join(q); } }, h('span', 'JOIN')), h('button.btn.sm', { type: 'button', onclick: () => { A.asks = A.asks.filter(k => k !== q); A.bump(); } }, h('span', 'NO')))));
    for (const [i, s] of ['l', 'r'].entries()) this.add[i].hidden = !!L && [...this.mates.values()].some(c => c.at === s + '1'); this.button(); m.dirty = true;
  }
  /** Name, title and state of somebody, at their feet. */
  plate(el, q, w, L, lead, mine) {
    const A = this.A, boss = q.id === L.lead, st = !q.here && !mine ? ['Connection lost', 'off'] : boss ? ['Leader', 'ok'] : q.ready ? ['READY', 'ok'] : ['Not ready', ''], known = mine || A.soc.fr.some(f => f.id === q.id) || A.soc.out.some(f => f.id === q.id);
    fill(el, h('b', boss ? symb('crown') : null, w.tag && w.tag[1] ? badgeTag(w.tag[1]) : null, h('span', { title: q.name }, q.name)), w.tag && w.tag[0] ? titleTag(w.tag[0]) : null, h('em', { class: st[1] }, st[0]), lead && !mine ? h('div.pla', h('button', { type: 'button', title: 'Make leader', 'aria-label': `Make ${q.name} the leader`, onclick: () => A.lb('lead', { id: q.id }) }, symb('crown')), h('button', { type: 'button', title: 'Remove from the lobby', 'aria-label': `Remove ${q.name}`, onclick: () => A.lb('kick', { id: q.id }) }, symb('x'))) : null, !known ? h('div.pla', h('button.wide', { type: 'button', onclick: () => A.call('add', { name: q.name }).then(r => { A.take(r); this.m.toast('Friend request sent', null, 'people', q.name); }, e => this.m.toast('Not sent', null, 'people', e.message)) }, 'ADD FRIEND')) : null);
  }
  /** The big red button says what it does right now. */
  button() {
    const A = this.A, L = A && A.lobby, b = this.m.e.spawn, late = L ? A.late.length : 0, n = L ? L.m.filter(q => q.id !== L.lead && q.here).length : 0, my = L && A.mine; let t = 'DEPLOY', s = '', c = ''; if (L) { if (L.on) { t = 'JOIN MATCH'; s = 'Your friends are playing'; } else if (A.lead) { t = 'START'; if (n) s = late ? `${n - late} of ${n} ready` : 'Everybody is ready'; if (late) c = 'wait'; } else if (my && my.ready) { t = 'READY'; s = 'Waiting for the leader. Press again to take it back'; c = 'set'; } else { t = 'READY UP'; s = 'The leader starts the match'; } }
    set(b.firstChild, t); set(this.m.e.say, s); this.m.e.say.hidden = !s; cls(b, 'wait', c === 'wait'); cls(b, 'set', c === 'set');
  }
}
