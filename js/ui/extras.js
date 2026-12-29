// Smaller in-match panels: scoreboard, taunt wheel, spectator bar, frame counter, and moving around menus with a gamepad.
import { h, btn, set, fill } from './dom.js';
import { sym } from './icons.js';
import { EMOTES } from '../render/character.js';
import { DEFAULT_LOOK } from '../data/chickens.js';
import { fmt, mmss } from '../util.js';
export class Extras {
  constructor(x) {
    this.x = x; this.bd = h('div.board'); this.em = h('div.emw', h('p', 'TAUNT')); this.sp = h('div.specb', h('button.arr', { type: 'button', 'aria-label': 'Previous player', html: sym('left'), onclick: () => x.ses().spectate(-1) }), h('span', h('small', 'Watching'), this.sn = h('b')), h('button.arr', { type: 'button', 'aria-label': 'Next player', html: sym('right'), onclick: () => x.ses().spectate(1) }), btn('EXIT', 'red sm', () => x.act.quit())); this.fp = h('div.fps', { hidden: true }); document.body.append(this.bd, this.em, this.sp, this.fp);
    this.bt = EMOTES.map((n, i) => { const a = i / EMOTES.length * Math.PI * 2 - Math.PI / 2, b = h('button', { type: 'button', style: { transform: `translate(${Math.cos(a) * 9.6}rem,${Math.sin(a) * 9.6}rem)` }, onclick: () => { this.pickd = i; this.wheel(false); } }, n); this.em.append(b); return b; });
  }
  hide() { this.board(false); if (this.wheelOn) { this.pickd = -1; this.wheel(false, true); } }
  board(on) { if (on && this.x.ses().air) return; this.on = on; this.bd.classList.toggle('on', on); this.t = 0; if (on) this._draw(); }
  _draw() {
    const s = this.x.ses().sim, me = this.x.ses().me, t = me ? me.team : 0, rk = s.ranking(), M = s.mode, flag = !!M.flags, G = M.ladder ? ['Gun', a => a.rung + 1] : flag || M.tags ? [flag ? 'Caps' : 'Tags', a => a.caps] : ['A', a => a.assists], row = a => h('div.brow', { class: (a === me ? 'you ' : '') + (a.alive ? '' : 'dn') }, this.x.preview.put(h('canvas'), { head: Array.isArray(a.look) ? a.look : DEFAULT_LOOK, w: 88, h: 88 }), h('span', a.name, h('small', s.ships && a.team !== t ? s.ships[a.team].name.toUpperCase() : a.kind === 'bot' || a.bot ? 'BOT' : a.inMenu ? 'IN MENU' : '')), h('b', String(a.kills)), h('b', String(a.deaths)), h('b', String(G[1](a))), h('b', fmt(a.dealt))), hd = t => h('div.brow.hd2', h('i'), h('span', t), h('b', 'K'), h('b', 'D'), h('b', G[0]), h('b', 'DMG'));
    fill(this.bd, h('div.bh', h('h3', M.name), h('span', s.W.env ? s.W.env.name : ''), h('b', s.rules && s.rules.tally ? s.rules.tally(me) : M.teams ? `${s.score[t]} : ${s.score[1 - t]}` : `First to ${M.goal}`), h('em', mmss(s.left))), M.teams ? h('div.bcols', h('div', hd(s.ships ? `The ${s.ships[t].name}` : 'Your squad'), ...rk.filter(a => a.team === t).map(row)), h('div.red', hd(s.ships ? 'Enemy crews' : 'Enemy'), ...rk.filter(a => a.team !== t).slice(0, s.ships ? 14 : 99).map(row))) : h('div.bcols.one', h('div', hd('Player'), ...rk.map(row))));
  }
  /** Hold for the wheel; a quick press repeats the last taunt. on: true while the key is held, 'tap' to open it on a touch screen. */
  wheel(on, off) {
    const I = this.x.input, s = this.x.ses(); if (on) { if (this.wheelOn || !s.me || !s.me.alive || s.mode !== 'play' || s.air && s.air.jet) { if (this.wheelOn && on === 'tap') { this.pickd = -1; this.wheel(false); } return; } this.wheelOn = on; this.wt = performance.now(); this.pickd = -1; this.em.classList.add('on'); if (on !== 'tap') I.radial = { x: 0, y: 0 }; }
    else if (this.wheelOn) { const tap = this.wheelOn === 'tap'; this.wheelOn = false; this.em.classList.remove('on'); I.radial = null; if (this.pickd < 0 && !tap && !off && performance.now() - this.wt < 260) this.pickd = this.last || 0; if (this.pickd >= 0) { this.last = this.pickd; s.emote(this.pickd); } }
  }
  spec(on) { this.sp.classList.toggle('on', on); }
  fps(on) { this.fp.hidden = !on; }
  tick(dt, ms) {
    const s = this.x.ses(); if (this.on && (this.t += dt) > .3) { this.t = 0; this._draw(); } if (s.mode === 'spec' && s.spec) set(this.sn, s.spec.name + (s.spec.st !== undefined ? s.spec.st === 'fly' ? '' : ' (down)' : !s.sim.actors.has(s.spec.id) ? ' (out)' : s.spec.alive ? '' : ' (down)')); if (this.wheelOn && this.wheelOn !== 'tap') { const r = this.x.input.radial; if (r) { const l = Math.hypot(r.x, r.y); if (l > 90) { r.x *= 90 / l; r.y *= 90 / l; } this.pickd = l > 22 ? ((Math.round((Math.atan2(r.y, r.x) + Math.PI / 2) / (Math.PI * 2 / EMOTES.length)) % EMOTES.length) + EMOTES.length) % EMOTES.length : -1; } this.bt.forEach((b, i) => b.classList.toggle('on', i === this.pickd)); }
    if (!this.fp.hidden) { this.f = (this.f || 16) + (ms - (this.f || 16)) * .06; this.ft = (this.ft || 0) + dt; if (this.ft > .25) { this.ft = 0; set(this.fp, Math.round(1000 / this.f) + ' FPS'); } }
  }
  /** Gamepad in menus: move the highlight to the nearest control in that direction. */
  nav(d, m) {
    const s = this.x.ses(); if (s.reel) { if (this.x.rep()) this.x.rep().pad(d); return; } if (s.mode === 'spec') { if (d === 'left' || d === 'prev') s.spectate(-1); if (d === 'right' || d === 'next') s.spectate(1); if (d === 'back') this.x.act.quit(); return; } if (m.celeb) { if (d === 'ok' || d === 'back') m.celeb(); return; } const paged = document.body.classList.contains('paged'), roots = m.lucky ? [m.lucky] : m.win ? paged && !m.win.locked && s.mode === 'menu' ? [m.wins, m.bar] : [m.wins] : [m.root, m.bar]; if (d === 'spawn') { if (!m.win && !m.lucky) this.x.act.spawn(); return; } if (d === 'back') { if (m.lucky) { const b = m.lucky.querySelectorAll('.btn'); if (b.length) b[b.length - 1].click(); } else if (m.win && !m.win.locked) m.close(); return; }
    const L = roots.flatMap(r => [...r.querySelectorAll('button:not(:disabled),input')]).filter(e => e.offsetParent !== null || e.getClientRects().length), c = document.activeElement; if (d === 'ok') { if (L.includes(c)) c.click(); else if (m.lucky) m.lucky.click(); return; } if (!L.length) return; if (!L.includes(c)) { (m.win || m.lucky ? L[0] : m.e.spawn).focus(); return; }
    if (c.type === 'range' && (d === 'left' || d === 'right')) { d === 'right' ? c.stepUp(2) : c.stepDown(2); c.dispatchEvent(new Event('input')); return; } const a = c.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2; let b = null, bs = 1e9; const V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d]; if (!V) { const t = roots[0].querySelector('.tabs'); if (t) { const T = [...t.children], i = T.findIndex(q => q.classList.contains('on')); T[(i + (d === 'next' ? 1 : -1) + T.length) % T.length].click(); } return; }
    for (const e of L) { if (e === c) continue; const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, f = dx * V[0] + dy * V[1], q = Math.abs(dx * V[1]) + Math.abs(dy * V[0]); if (f < 6) continue; const sc = f + q * 2.2; if (sc < bs) { bs = sc; b = e; } } if (b) { b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); m.snd('hover', { v: .4 }); }
  }
}
