// The mod bench: everything that can be fitted to a gun, each in its own frame. js/render/models.js puts them on.
//  sights   stand on y = 0 and look forward; whatever is below 0 is a riser that gets stretched down to the gun
//  barrels  start at the muzzle (f = 0) and widen with the barrel they sit on
//  grips    hang from y = 0
//  lasers   sit on the left: x = 0 is the gun's side, everything else is at x < 0
//  magazines and charms: see each of them
import { Kit, Z, circle, rect } from './kit.mjs';
import { slot, both, oct } from './guns.mjs';
import { glass, rings } from './guns2.mjs';
import { BVH } from '../../js/world/bvh.js';
const { BODY, POLY, STEEL, CHROME, WOOD, RUBBER, BRASS, LENS, RED, GREEN, PAINT, HOLE, GOLD } = Z, GLOW = 14, BONE = 15;
const riser = (k, w, l, f = 0) => k.as(POLY, 0, 'lo').ext(rect(f - l / 2, -1, f + l / 2, .02), -w / 2, w / 2, { b: .1 });
const clamp2 = (k, f, y = .5) => { k.as(STEEL, 0, 'hi').lathe(y, f, [[1.4, .55], [1.95, .55], [2.1, .42], [2.1, 0]], 12, { ax: 'x' }).box(2.12, y, f, .06, .14, .8, 0); };
const ring = (k, x, y, r, w, f, t = .02) => k.ext(circle(x, y, r, 32), f, f + t, { ax: 'f', b: 0, holes: [circle(x, y, r - w, 32)] });
const chain = (k, n = 3) => { k.as(CHROME, 4, 'lo').ext(circle(0, -.1, .34, 14), -.09, .09, { b: .05, holes: [circle(0, -.1, .2, 14)] }); k.as(STEEL, 4, 'lo'); for (let i = 0; i < n; i++) k.at(0, -.55 - i * .42, 0, 0, i % 2 ? 0 : 90, 0, () => k.ext(circle(0, 0, .27, 10), -.05, .05, { b: .03, holes: [circle(0, 0, .16, 10)] })); };
const one = (fn, meta) => () => { const k = new Kit(); fn(k); k.meta = meta; return k; };

export const MODS3D = {
  // -------------------------------------------------------------------------------------------------------------- sights
  dot: one(k => {
    riser(k, 2.2, 4.4); k.as(POLY, 0, 'lo').box(0, .45, 0, 2.7, .9, 4.6, .16).box(0, 1.05, -1.4, 2.2, .7, 1.5, .18); clamp2(k, -.4);
    k.as(BODY, 0, 'lo').ext(oct(0, 2.55, 1.95, .5), .2, 2.1, { ax: 'f', b: .18, holes: [circle(0, 2.55, 1.52, 26)] }); k.as(RUBBER, 0, 'hi').box(1.98, 2.55, 1.15, .1, 1.1, 1, .04).box(-1.98, 2.55, 1.15, .1, 1.1, 1, .04); k.as(RED, 0, 'hi').lathe(0, 1.35, [[-.62, .16], [-.62, 0]], 8); k.as(STEEL, 0, 'hi').pins(1.34, [[-1.4, .5]], .22, 6);
    k.as(LENS, 0, 'glass').ext(circle(0, 2.55, 1.56, 26), 1.3, 1.34, { ax: 'f', b: 0 }); k.as(RED, 0, 'hi').ext(circle(0, 2.55, .062, 12), 1.24, 1.26, { ax: 'f', b: 0 });
  }, { eye: 2.55, at: 1.25 }),
  holo: one(k => {
    riser(k, 2.4, 6.6); k.as(BODY, 0, 'lo').box(0, .6, 0, 3.2, 1.2, 7, .2).ext([[-3.4, 1.1], [-3.2, 2.2, .5], [-1, 2.4, .4], [-.7, 1.1]], -1.4, 1.4, { b: .2 }); clamp2(k, 1.6, .6);
    k.as(POLY, 0, 'lo').ext([[-2.35, .9, .2], [-2.5, 4.7, .8], [2.5, 4.7, .8], [2.35, .9, .2]], -.6, 3.2, { ax: 'f', b: .18, holes: [[[-1.95, 1.4, .3], [-2.05, 4.3, .5], [2.05, 4.3, .5], [1.95, 1.4, .3]].reverse()] }); k.as(STEEL, 0, 'hi').pins(2.42, [[.1, 1.6], [2.5, 1.6], [2.5, 4.1], [.1, 4.1]], .2, 6); k.as(RUBBER, 0, 'hi').lathe(1.5, -3.42, [[.75, .32], [.75, .32]], 4); both(s => k.as(RUBBER, 0, 'hi').lathe(s * .6, 1.6, [[-3.36, .34], [-3.52, .3], [-3.52, 0]], 12));
    k.as(LENS, 0, 'glass').ext([[-2, 1.35, .3], [-2.1, 4.35, .5], [2.1, 4.35, .5], [2, 1.35, .3]], 1.9, 1.95, { ax: 'f', b: 0 }); const y = 2.9; k.as(GREEN, 0, 'hi').ext(circle(0, y, .05, 10), 1.82, 1.84, { ax: 'f', b: 0 }); ring(k, 0, y, .62, .055, 1.82); for (const a of [0, 90, 180, 270]) k.at(0, y, 1.83, 0, 0, a, () => k.box(.8, 0, 0, .3, .055, .02, 0));
  }, { eye: 2.9, at: 1.8 }),
  hawk: one(k => { // two and a half times, looked straight through
    riser(k, 2.4, 6.6); k.as(BODY, 0, 'lo').box(0, .6, .2, 2.6, 1.2, 4.6, .2); clamp2(k, -.8, .4); const y = 3.6; k.as(BODY, 0, 'lo').lathe(0, y, [[-3, 2.2], [1.6, 2.4], [2.2, 2.75], [4.4, 2.8], [4.6, 2.68], [4.6, 2.45]], 32).lathe(0, y, [[4.6, 2.45], [-3, 1.92]], 32, { inside: 1 }); k.as(RUBBER, 0, 'lo').lathe(0, y, [[-3.9, 1.92], [-3.9, 2.3], [-3.6, 2.46], [-2.5, 2.46], [-2.3, 2.22]], 32).lathe(0, y, [[-3, 1.92], [-3.9, 1.92]], 32, { inside: 1 });
    k.as(STEEL, 0, 'lo').lathe(0, 1, [[y + 2, 1], [y + 3.1, 1], [y + 3.3, .85], [y + 3.3, 0]], 16, { ax: 'y' }).lathe(y, 1, [[2, 1], [3.1, 1], [3.3, .85], [3.3, 0]], 16, { ax: 'x' }); k.as(HOLE, 0, 'hi').box(0, y + 3.32, 1, .14, .03, 1.2, 0); k.as(BODY, 0, 'hi').box(-2.2, y, .6, .5, 1.6, 3.4, .15);
    k.as(LENS, 0, 'glass').ext(circle(0, y, 2.4, 28), 3.9, 3.94, { ax: 'f', b: 0 }); k.as(RED, 0, 'hi'); for (const s of [-1, 1]) k.at(0, y, 1, 0, 0, s * 38, () => k.box(0, -.26, 0, .05, .52, .02, 0)); k.box(0, y - .78, 1, .045, .5, .02, 0); for (const s of [-1, 1]) k.box(s * .95, y, 1, .7, .035, .02, 0);
  }, { eye: 3.6, at: 1, relief: .15 }),
  talon: one(k => { const y = 4.1; riser(k, 2.4, 11, 1.6); k.as(STEEL, 0, 'lo').box(0, .3, 1.6, 2.6, .6, 11, .15); rings(k, .4, y, 1.45, [-2.4, 5.6]); glass(k, y, -10, 14, 1.4, 2.35); }, { eye: 4.1, at: -10, scope: 1 }),
  eyrie: one(k => { const y = 4.7; riser(k, 2.4, 13, 2); k.as(STEEL, 0, 'lo').box(0, .3, 2, 2.6, .6, 13, .15); rings(k, .4, y, 1.7, [-2.8, 7]); glass(k, y, -13, 21, 1.65, 2.85); k.as(BODY, 0, 'lo').tube(0, y, 20.6, 26.4, 3, 2.7, 26); k.as(RED, 0, 'hi').lathe(0, y, [[25, 3.02], [25.6, 3.02]], 26); }, { eye: 4.7, at: -13, scope: 1 }),
  // ------------------------------------------------------------------------------------------------------------- barrels
  can: one(k => {
    k.as(BODY, 0, 'lo').lathe(0, 0, [[-4.6, 1.35], [-4.6, 1.8], [-4.2, 1.95], [14.2, 1.95], [14.7, 1.75], [14.7, .55]], 26).lathe(0, 0, [[-4.6, 1.35], [-3, 1.35]], 20, { inside: 1 }); k.as(HOLE, 0, 'hi').lathe(0, 0, [[14.68, .55], [13.6, 0]], 14); k.as(BODY, 0, 'hi'); for (let i = 0; i < 5; i++) k.lathe(0, 0, [[-3.6 + i * .9, 1.95], [-3.45 + i * .9, 2.08], [-3.1 + i * .9, 2.08], [-2.95 + i * .9, 1.95]], 24); k.as(STEEL, 0, 'hi').lathe(0, 0, [[2.2, 1.95], [2.3, 2.02], [2.9, 2.02], [3, 1.95]], 24); k.as(HOLE, 0, 'hi'); for (let i = 0; i < 6; i++) k.at(0, 0, 0, 0, 0, i * 60, () => k.ext(slot(12.6, 13.8, 0, .4), 1.9, 1.97, { b: 0 }));
  }, { len: 14.7, r: 1.95 }),
  comp: one(k => {
    k.as(BODY, 0, 'lo').ext([[-1.5, -1.2, .3], [-1.7, .7, .5], [-.9, 1.6, .4], [.9, 1.6, .4], [1.7, .7, .5], [1.5, -1.2, .3]], -3.4, 6.2, { ax: 'f', b: .2 }); k.as(HOLE, 0, 'hi'); for (let i = 0; i < 3; i++) { k.box(0, 1.6, .2 + i * 2, 1.4, .07, 1.05, 0); both(s => k.at(s * 1.62, .1, .2 + i * 2, 0, 0, s * -6, () => k.box(0, 0, 0, .1, 1, 1.05, 0))); } k.lathe(0, 0, [[6.22, .6], [5.4, 0]], 14); k.as(STEEL, 0, 'hi').pins(1.52, [[-2.4, -.4]], .28, 6); k.as(GOLD, 0, 'hi').lathe(0, 0, [[6.2, .95], [6.26, .9], [6.26, .66], [6.2, .6]], 18);
  }, { len: 6.2, r: 1.6 }),
  long: one(k => {
    k.as(STEEL, 0, 'lo').lathe(0, 0, [[-3.2, 1.2], [-3.2, 1.5], [-2.9, 1.62], [.6, 1.62], [1, 1.35], [1.4, 1.02], [13, .95]], 20); k.as(HOLE, 0, 'hi'); for (let i = 0; i < 6; i++) k.at(0, 0, 0, 0, 0, i * 60, () => k.ext(slot(2.4, 12.2, 0, .32), .96, 1.03, { b: 0 })); k.as(STEEL, 0, 'lo').lathe(0, 0, [[12.8, .6], [12.8, 1.2], [13.2, 1.32], [17.4, 1.32], [17.8, 1.15], [17.8, .5]], 18); k.as(HOLE, 0, 'hi').lathe(0, 0, [[17.78, .5], [17.2, 0]], 12); for (let i = 0; i < 5; i++) k.at(0, 0, 0, 0, 0, i * 72, () => k.ext(slot(14, 17, 0, .5), 1.27, 1.35, { b: 0 })); k.as(BODY, 0, 'hi').lathe(0, 0, [[-1.9, 1.62], [-1.8, 1.72], [-.7, 1.72], [-.6, 1.62]], 20);
  }, { len: 17.8, r: 1.4 }),
  choke: one(k => {
    k.as(BODY, 0, 'lo').lathe(0, 0, [[-4.4, 1.3], [-4.4, 1.65], [-4, 1.8], [3, 1.8], [3.4, 1.62], [5.6, 1.62], [5.6, .95]], 24).lathe(0, 0, [[5.6, .95], [1, .8]], 18, { inside: 1 }); k.as(HOLE, 0, 'hi').lathe(0, 0, [[1.2, .82], [1.2, 0]], 14); for (let i = 0; i < 8; i++) k.at(0, 0, 0, 0, 0, i * 45, () => { k.ext([[4.5, -.3], [5.7, -.45], [5.7, .45], [4.5, .3]], .95, 1.66, { b: 0 }); k.ext(slot(-1.6, 2.2, 0, .5), 1.74, 1.83, { b: 0 }); }); k.as(GOLD, 0, 'hi').lathe(0, 0, [[-2.9, 1.8], [-2.8, 1.87], [-2.4, 1.87], [-2.3, 1.8]], 22);
  }, { len: 5.6, r: 1.8 }),
  // --------------------------------------------------------------------------------------------------------------- grips
  vert: one(k => {
    k.as(POLY, 0, 'lo').box(0, -.35, 0, 3, .9, 5.6, .2).ext([[-1.7, -.6], [1.7, -.6], [1.45, -2.2, 1.5], [1.7, -8.4, .8], [-1.7, -8.4, .8], [-1.45, -2.2, 1.5]], -1.45, 1.45, { b: .55 }); k.as(RUBBER, 0, 'hi'); for (let i = 0; i < 7; i++) k.box(0, -2.4 - i * .8, 0, 3.02, .36, 3.2, .14); k.as(STEEL, 0, 'hi').pins(1.5, [[-1.9, -.35], [1.9, -.35]], .26, 6);
  }, { hand: [0, -3.4, 0, 1] }),
  angle: one(k => {
    k.as(POLY, 0, 'lo').ext([[-5.6, .1, .2], [6.4, .1, .2], [6.2, -.9, .4], [1.5, -1.5, 3], [-3, -5, 1], [-5.2, -5, .9], [-5.6, -3, 1]], -1.4, 1.4, { b: .45, holes: [[[-3.9, -1.3, .4], [-.9, -1.4, .5], [-3.5, -3.6, .5], [-4.2, -3.4, .4]]] }); k.as(RUBBER, 0, 'hi'); for (let i = 0; i < 6; i++) k.at(0, -1.9 - i * .52, 1.2 - i * .72, 38, 0, 0, () => k.box(0, 0, 0, 2.5, .3, .42, .1)); k.as(STEEL, 0, 'hi').pins(1.42, [[4.8, -.4], [-4.6, -.6]], .26, 6);
  }, { hand: [0, -1.4, 0, 0] }),
  pod: one(k => {
    k.as(STEEL, 0, 'lo').box(0, -.5, 0, 2.8, 1.2, 3.4, .25).lathe(-.7, .4, [[-1.9, 0], [-1.9, .6], [1.9, .6], [1.9, 0]], 14, { ax: 'x' }); both(s => k.at(s * 1.35, -.9, .4, -66, -s * 46, 0, () => { k.as(STEEL, 0, 'lo').rod(0, 0, 0, 13, .46, 10); k.as(BODY, 0, 'lo').rod(0, 0, 1.6, 7.4, .72, 12); k.as(RUBBER, 0, 'lo').rod(0, 0, 12.4, 15.2, .78, 10); k.as(HOLE, 0, 'hi'); for (let i = 0; i < 3; i++) k.box(0, .7, 2.9 + i * 1.6, .4, .08, .8, 0); }));
  }, { pod: 1 }),
  // -------------------------------------------------------------------------------------------------------------- lasers
  laser: one(k => {
    k.as(POLY, 0, 'lo').box(-.3, 0, 0, .9, 1.8, 5.4, .15); k.as(BODY, 0, 'lo').box(-1.35, .1, .2, 1.9, 2.3, 6.8, .28); k.as(STEEL, 0, 'lo').lathe(-1.35, .55, [[3.4, .62], [4.1, .62], [4.2, .5], [4.2, .36]], 14); k.as(HOLE, 0, 'hi').lathe(-1.35, .55, [[4.15, .36], [3.9, 0]], 10); k.as(RED, 0, 'hi').lathe(-1.35, .55, [[4.0, .2], [4.02, 0]], 8).box(-2.32, .55, -1.8, .05, .3, .3, 0); k.as(RUBBER, 0, 'hi').box(-2.3, -.1, .6, .12, 1, 2.4, .05); k.as(STEEL, 0, 'hi').pin(-1, 2.3, -.5, 2.6, .26, 6);
  }, { at: [-1.35, .55, 4.2] }),
  green: one(k => {
    k.as(POLY, 0, 'lo').box(-.3, 0, 0, .9, 1.6, 4, .15); k.as(BODY, 0, 'lo').lathe(-1.7, 0, [[-3.4, 0], [-3.4, 1.1], [-3.1, 1.3], [2.8, 1.3], [3, 1.45], [4.8, 1.45], [5, 1.3], [5, .5]], 20); k.as(HOLE, 0, 'hi').lathe(-1.7, 0, [[4.98, .5], [4.6, 0]], 12); k.as(GREEN, 0, 'hi').lathe(-1.7, 0, [[4.8, .26], [4.82, 0]], 10).lathe(-1.7, 0, [[.9, 1.32], [1.2, 1.32]], 20); k.as(STEEL, 0, 'hi').lathe(-1.7, 0, [[-3.4, .6], [-3.8, .55], [-3.8, 0]], 12); for (let i = 0; i < 3; i++) k.lathe(-1.7, 0, [[-2.6 + i * .7, 1.3], [-2.5 + i * .7, 1.42], [-2.2 + i * .7, 1.42], [-2.1 + i * .7, 1.3]], 18);
  }, { at: [-1.7, 0, 5] }),
  light: one(k => {
    k.as(POLY, 0, 'lo').box(-.35, 0, -.6, 1, 1.9, 4.2, .15); k.as(BODY, 0, 'lo').lathe(-2, 0, [[-4.6, 0], [-4.6, 1.1], [-4.3, 1.3], [1.4, 1.3], [2.4, 1.75], [5, 1.85], [5.2, 1.7], [5.2, 1.45]], 22); k.as(CHROME, 0, 'hi').lathe(-2, 0, [[5.15, 1.45], [4.2, .5]], 18, { inside: 1 }); k.as(GLOW, 0, 'lo').lathe(-2, 0, [[4.7, 1.2], [4.72, 0]], 16); k.as(RUBBER, 0, 'hi').lathe(-2, 0, [[-4.6, .8], [-4.95, .7], [-4.95, 0]], 14); for (let i = 0; i < 4; i++) k.at(-2, 0, 0, 0, 0, i * 90 + 45, () => k.box(0, 1.34, -1.8, .7, .16, 3.4, .06));
  }, { at: [-2, 0, 5.2] }),
  // ----------------------------------------------------------------------------------------------- magazines (group 1)
  drum: one(k => { // hangs from the magazine well: the neck runs up to y = 0, the front is +f
    k.as(POLY, 1, 'lo').ext([[-3, .4], [3, .4], [3.4, -4, .4], [-2.6, -4, .4]], -1.25, 1.25, { b: .2 }).lathe(-8, .8, [[-2.9, 0], [-2.9, 5.4], [-2.4, 6], [2.4, 6], [2.9, 5.4], [2.9, 0]], 34, { ax: 'x' }); k.as(POLY, 1, 'hi'); for (let i = 0; i < 12; i++) k.at(0, -8, .8, i * 30, 0, 0, () => k.box(0, 5.75, 0, 5.9, .7, 1, .15)); k.as(STEEL, 1, 'hi').lathe(-8, .8, [[2.9, 2.4], [3.15, 2.2], [3.15, 1.2], [3.3, 1], [3.3, 0]], 22, { ax: 'x' }).lathe(-8, .8, [[-2.9, 2.4], [-3.15, 2.2], [-3.15, 1.2], [-3.3, 1], [-3.3, 0]], 22, { ax: 'x' }); k.as(GOLD, 1, 'hi'); both(s => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.lathe(-8 + Math.cos(a) * 4, .8 + Math.sin(a) * 4, s > 0 ? [[2.92, .34], [2.95, 0]] : [[-2.92, .34], [-2.95, 0]], 8, { ax: 'x' }); } });
  }, { drum: 1 }),
  tape: one(k => { k.as(RUBBER, 1, 'lo').box(0, 0, 0, 100, 100, 100, 4); k.as(PAINT, 1, 'hi').box(0, 22, 0, 101, 14, 101, 1); }, {}),
  pad: one(k => { k.as(RUBBER, 1, 'lo').box(0, -.3, 0, 2.8, .8, 5.6, .2).ext([[-2, -.5], [2, -.5], [1.5, -3.6, 1.2], [-1.5, -3.6, 1.2]], -.5, .5, { b: .2, holes: [[[-1.2, -1.1, .3], [-.9, -2.9, .7], [.9, -2.9, .7], [1.2, -1.1, .3]].reverse()] }); k.as(PAINT, 1, 'hi').box(0, -.3, 0, 2.86, .24, 5.66, .03); }, {}),
  // ------------------------------------------------------------------------------- charms (group 4 swings from the top)
  egg: one(k => { chain(k); k.as(BONE, 4, 'lo').lathe(0, 0, [[-1.5, 0], [-1.62, .3], [-1.95, .72], [-2.5, 1.08], [-3.1, 1.2], [-3.65, 1.06], [-4.05, .66], [-4.2, 0]], 18, { ax: 'y', smooth: 80 }); k.as(GOLD, 4, 'lo').lathe(0, 0, [[-1.5, .5], [-1.62, .62], [-1.8, .55]], 12, { ax: 'y' }); }, {}),
  bone: one(k => { chain(k); k.as(BONE, 4, 'lo').ext([[-1.1, -2.2, .7], [-1.25, -3, .5], [-.7, -3.6, .3], [-.65, -4.3, .25], [.65, -4.3, .25], [.7, -3.6, .3], [1.25, -3, .5], [1.1, -2.2, .7], [.4, -1.7, .6], [-.4, -1.7, .6]].map(([a, b, r]) => [a, b, r]), -.75, .75, { b: .35 }); k.as(HOLE, 4, 'hi'); both(s => { for (const q of [-.48, .48]) k.ext(circle(q, -2.85, .3, 10), s * .72, s * .78, { b: 0 }); k.ext([[-.14, -3.35], [.14, -3.35], [0, -3.1]], s * .72, s * .78, { b: 0 }); for (const q of [-.3, 0, .3]) k.box(s * .75, -4, q, .06, .5, .05, 0); }); }, {}),
  dice: one(k => { chain(k); const die = (x, y, f, r, z) => k.at(x, y, f, r, r * .7, 20, () => { k.as(z, 4, 'lo').box(0, 0, 0, 1.35, 1.35, 1.35, .2); k.as(z === BONE ? HOLE : BONE, 4, 'hi'); both(s => { k.box(s * .68, 0, 0, .03, .28, .28, 0); for (const q of [-.35, .35]) k.box(q, s * .68, q, .26, .03, .26, 0).box(q, -q, s * .68, .26, .26, .03, 0); }); }); die(0, -2.5, -.3, 18, PAINT); die(.3, -3.9, .5, 50, BONE); }, {}),
  quill: one(k => { chain(k); k.as(PAINT, 4, 'lo').ext([[0, -1.4], [.75, -2.1, .8], [.95, -3.4, 1.2], [.35, -4.9, .5], [-.1, -5.3], [-.55, -4.7, .5], [-.8, -3.2, 1.2], [-.5, -2, .8]], -.14, .14, { b: .1 }); k.as(BONE, 4, 'lo').box(0, -3.2, 0, .42, 3.9, .13, .04); k.as(HOLE, 4, 'hi'); both(s => { for (let i = 0; i < 3; i++) k.at(s * .15, -2.6 - i * .75, .42, 40, 0, 0, () => k.box(0, 0, 0, .02, .07, .8, 0)); }); }, {}),
};

/** Where things go on a gun, found by feeling along its surface. Centimetres; group numbers say what each spot moves with. */
const F = { ravager: 1, thumper: -1.5, frontier: 10, mauler: 4, warden: 3.5, twinbore: 0, skillet: -5.5, swift: 5, cyclone: 5, stubby: 1.5, judge: 4, pocket: 3, basilisk: -2, striker: -1.6, hush: -2, rook: -2, baron: 7.4, osprey: 1, harrier: 4, thresher: 2 };
/** Barrels that need a word: how thick they are, and how far in front of the gun an attachment starts (pistols: clear of the slide). */
const BR = { striker: [1, 2.8], basilisk: [1.75, 3.2], rook: [1.4, 4.6], judge: [1.1, 2.9], pocket: [.95, 4.2], ratcatcher: [1, 3.8], mauler: [1.25, 0], frontier: [1.45, 0] };
export function mounts(name, k) {
  const m = k.meta; if (!m.sight || !m.muzzle) return; const tri = [], grp = []; for (const L of [k.i.lo]) for (let i = 0; i < L.length; i += 3) { const v = [0, 1, 2].map(j => k.v[L[i + j]]); if (v[0].g & 8) continue; tri.push(...v.flatMap(q => q.p.map(x => x * 100))); grp.push(v[0].g & 7); }
  const B = new BVH(new Float32Array(tri), new Uint8Array(grp)), hit = (x, y, f, dx, dy, df, max = 200) => { const h = B.ray(x, y, -f, dx, dy, -df, max); return h ? { d: h.d, x: h.x, y: h.y, f: -h.z, g: h.mat } : null; };
  const R = v => Math.round(v * 100) / 100, top = (f, w = 2, x = .6) => { let b = null; for (let q = -w; q <= w; q += .5) for (const u of [-x, 0, x]) { const h = hit(u, 60, f + q, 0, -1, 0); if (h && (!b || h.y > b.y)) b = h; } return b; };
  { // sight: on top, and high enough to see past everything in front of it
    const f = F[name] ?? 4, t = top(f, 2.1); let over = -99; for (let q = -11; q < m.muzzle[2] + 4; q += .5) for (const u of [-.35, 0, .35]) { const h = hit(u, 60, q, 0, -1, 0); if (h && h.y > over) over = h.y; } m.rail = [R(t.y), f, R(Math.max(0, over - t.y - 1.5)), t.g];
  }
  { let r = 0; const [, y, f] = m.muzzle; for (let q = .4; q < 4; q += .4) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, h = hit(Math.cos(a) * 20, y + Math.sin(a) * 20, f - q, -Math.cos(a), -Math.sin(a), 0, 20); if (h && 20 - h.d < 3.4) r = Math.max(r, 20 - h.d); } const h = hit(m.muzzle[0], y + 30, f - 1, 0, -1, 0); const o = BR[name]; m.br = [o ? o[0] : R(r), h ? h.g : 0, o ? o[1] : 0]; }
  { const low = f => { let b = null; for (const q of [-1.6, -.8, 0, .8, 1.6]) for (const u of [-.5, 0, .5]) { const h = hit(u, -60, f + q, 0, 1, 0); if (h && (!b || h.y < b.y)) b = h; } return b; }, f = m.fore[2], a = m.fore[3] === 1 || f < 5 ? null : low(f + 1), reach = [5, 6.5, 8, 9.5, 11].map(q => f + q).filter(q => q < m.muzzle[2] - 5), P = reach.map(q => [q, low(q)]).filter(q => q[1]).sort((p, q) => p[1].y - q[1].y || q[0] - p[0])[0], fp = P && P[0], b = f < 5 || !P ? null : P[1]; if (a) m.low = [R(a.y), R(f + 1), a.g]; if (b) m.pod = [R(b.y), R(fp), b.g];
    const pistol = f < 5 || m.len < 34, lf = Math.min(m.muzzle[2] - 4.5, 11); if (pistol) { const c = low(lf); if (c) m.side = [0, R(c.y), R(lf), c.g, 1]; } else { let c = null; for (let q = Math.min(m.muzzle[2] - 9, f + 5); q > 8 && !(c && c.x < -1.35); q -= 1) { c = null; for (let y = m.fore[1] + 1.6; y < m.muzzle[1] + 1.4; y += .4) { const h = hit(-60, y, q, 1, 0, 0), e = [-2, 2].every(w => { const g = hit(-60, y, q + w, 1, 0, 0); return g && h && Math.abs(g.x - h.x) < .5; }); if (h && e && (!c || h.x < c.x - .02)) c = h; } } if (c) m.side = [R(c.x), R(c.y), R(c.f), c.g, 0]; } }
  { const h = !m.slide && hit(-60, 3.4, 1.2, 1, 0, 0, 59.6) || hit(-60, 2.4, 0, 1, 0, 0, 59.6) || hit(-60, 1.7, 0, 1, 0, 0, 59.8); if (h) m.hook = [R(h.x), R(h.y), R(h.f), h.g]; }
  { let a = [99, 99, 99], b = [-99, -99, -99], n = 0; const V = []; for (const q of new Set(k.i.lo)) { const v = k.v[q]; if ((v.g & 7) !== 1) continue; const p = [v.p[0] * 100, v.p[1] * 100, -v.p[2] * 100]; V.push(p); n++; p.forEach((x, i) => { a[i] = Math.min(a[i], x); b[i] = Math.max(b[i], x); }); } if (n) { const my = (a[1] + b[1]) / 2, avg = P => P.length ? P.reduce((s, p) => s + p[2], 0) / P.length : 0, u = avg(V.filter(p => p[1] >= my)), l = avg(V.filter(p => p[1] < my)); const recv = (() => { let y = 99; /* the bottom of the gun around the magazine */ for (const q of [-2, 0, 2]) { let o = -60; for (let i = 0; i < 8; i++) { const h = hit(0, o, u + q, 0, 1, 0); if (!h) break; if (h.g !== 1) { y = Math.min(y, h.y); break; } o = h.y + .02; } } return y === 99 ? b[1] : y; })(); m.box = [a, b].map(q => q.map(R)).concat([[R(u), R(l), R(Math.min(recv, b[1]))]]); } }
}
