// The mod bench: what can be fitted to a gun, what it costs and what it changes. The 3D parts are in tools/models/mods.mjs.
// A gun's fittings travel as a short key with one character for each slot ('0' is the factory part), and '' is a gun as it was made.
import { WEAPONS, GUN_IDS } from './weapons.js';

export const MOD_SLOTS = [['sight', 'Sight'], ['barrel', 'Barrel'], ['mag', 'Magazine'], ['grip', 'Grip'], ['laser', 'Laser'], ['charm', 'Charm']];
const FACTORY = { sight: 'Factory sight', barrel: 'Factory barrel', mag: 'Factory magazine', grip: 'No grip', laser: 'Nothing', charm: 'No charm' };
export const factory = s => FACTORY[s];
// up / down: what a player should know; set: changes to the numbers (factors, unless a line in tune() says otherwise)
export const MODS = {
  dot: { slot: 'sight', name: 'Micro Dot', price: 6000, up: ['Aims 14% faster'], desc: 'A tiny window with one red dot. Nothing in the way.', set: { ads: .86 } },
  holo: { slot: 'sight', name: 'Holo Sight', price: 9000, up: ['A little more zoom', 'Tighter when aimed'], desc: 'A wide window and a green ring to put chickens in.', set: { ads: .96, zoom: 1.12, aim: .9 } },
  hawk: { slot: 'sight', name: 'Hawk 2.5x', price: 14000, up: ['2.5x zoom', 'Much tighter when aimed'], down: ['Aims 12% slower'], desc: 'A stubby scope you look straight through.', set: { ads: 1.12, z: 2.5, aim: .7 } },
  talon: { slot: 'sight', name: 'Talon 4x', price: 22000, up: ['4x sniper scope', 'Nearly perfect when aimed'], down: ['Aims 30% slower'], desc: 'Turns any rifle into a hunting rifle.', set: { ads: 1.3, z: 4, aim: .35, scope: 1 } },
  eyrie: { slot: 'sight', name: 'Eyrie 6x', price: 35000, up: ['6x sniper scope', 'Perfect when aimed'], down: ['Aims 35% slower'], desc: 'See what they had for breakfast, from the next farm.', set: { ads: 1.35, z: 6, aim: .15, scope: 1 } },
  can: { slot: 'barrel', name: 'Quiet Can', price: 18000, up: ['Bots do not hear your shots', 'A bit less recoil'], down: ['10% less range'], desc: 'Keeps the noise in the family.', set: { quiet: 1, reach: .9, kick: [.94, .94] } },
  comp: { slot: 'barrel', name: 'Compensator', price: 9000, up: ['24% less recoil'], desc: 'Vents the gas upwards, so the barrel stays down.', set: { kick: [.76, .8] } },
  long: { slot: 'barrel', name: 'Long Barrel', price: 12000, up: ['20% more range', 'Tighter when aimed'], down: ['Aims 8% slower', 'A little heavier'], desc: 'Eighteen more centimetres of good manners.', set: { reach: 1.2, aim: .8, ads: 1.08, move: -.01 } },
  choke: { slot: 'barrel', name: 'Tight Choke', price: 8000, up: ['28% tighter pellets', '10% more range'], desc: 'For shotguns. Keeps the pellets together.', set: { hip: .72, aim: .72, reach: 1.1 } },
  ext: { slot: 'mag', name: 'Long Magazine', price: 10000, up: ['40% more rounds'], down: ['Reloads 10% slower'], desc: 'The same magazine, only more of it.', set: { mag: 1.4, reload: 1.1 } },
  quick: { slot: 'mag', name: 'Quick Magazine', price: 8000, up: ['Reloads 26% faster'], desc: 'Two magazines taped together, or a loop to pull on.', set: { reload: .74 } },
  drum: { slot: 'mag', name: 'Drum', price: 28000, up: ['Twice the rounds'], down: ['Reloads 30% slower', 'Heavier'], desc: 'Subtle as a marching band.', set: { mag: 2, reload: 1.3, ads: 1.12, move: -.03 } },
  vert: { slot: 'grip', name: 'Straight Grip', price: 6000, up: ['16% less climb'], desc: 'Something to hold on to.', set: { kick: [.84, .95] } },
  angle: { slot: 'grip', name: 'Slanted Grip', price: 7000, up: ['Aims 14% faster', 'Tighter from the hip'], desc: 'Snaps up to the eye.', set: { ads: .86, hip: .9 } },
  pod: { slot: 'grip', name: 'Bipod', price: 9000, up: ['32% less recoil'], down: ['Aims 15% slower', 'Heavier'], desc: 'Two more legs than you have.', set: { kick: [.68, .7], aim: .85, ads: 1.15, move: -.03 } },
  laser: { slot: 'laser', name: 'Red Laser', price: 8000, up: ['34% tighter from the hip'], desc: 'The dot goes where the bullets go.', set: { hip: .66 }, beam: [1, .06, .03] },
  green: { slot: 'laser', name: 'Green Laser', price: 12000, up: ['20% tighter from the hip', 'Aims 7% faster'], desc: 'Easier to see, harder to argue with.', set: { hip: .8, ads: .93 }, beam: [.1, 1, .25] },
  light: { slot: 'laser', name: 'Torch', price: 5000, up: ['15% tighter from the hip', 'A bit quicker on your feet'], desc: 'Bright, small and always pointing at trouble.', set: { hip: .85, move: .02 } },
  egg: { slot: 'charm', name: 'Lucky Egg', price: 3000, desc: 'Laid on a Friday the thirteenth. Swings as you run.', set: {} },
  dice: { slot: 'charm', name: 'Loaded Dice', price: 5000, desc: 'They always come up sixes. Swings as you run.', set: {} },
  quill: { slot: 'charm', name: 'Red Feather', price: 8000, desc: 'From somebody who does not need it any more.', set: {} },
  bone: { slot: 'charm', name: 'Tiny Skull', price: 12000, desc: 'Nobody you know. Probably.', set: {} },
};
export const MOD_IDS = Object.keys(MODS);
for (const id of MOD_IDS) MODS[id].id = id;
const LIST = MOD_SLOTS.map(([s]) => MOD_IDS.filter(i => MODS[i].slot === s));

const AR = 'Assault Rifle', MR = 'Marksman Rifle', MG = 'Machine Gun', SN = 'Sniper Rifle', SG = 'Shotgun', XB = 'Crossbow', has = (l, g) => l.split(' ').includes(g);
/** Whether a part goes on a gun at all. */
export function fits(g, id) {
  const w = WEAPONS[g], c = w && w.cls, M = MODS[id]; if (!w || !M || w.melee || w.dual || w.hidden) return false; const box = (w.style === 'mag' || w.style === 'pistol') && !has('ravager cyclone skillet swift anvil', g);
  switch (id) {
    case 'dot': case 'holo': return true; case 'hawk': return w.slot === 0 && c !== 'Launcher'; case 'talon': return [AR, MR, SN, MG, XB].includes(c); case 'eyrie': return [MR, SN].includes(c);
    case 'can': return !has('hush whisper ravager thumper cyclone obelisk twinbore stubby', g); case 'choke': return c === SG; case 'comp': case 'long': return c !== SG && !has('hush whisper ravager thumper cyclone obelisk', g);
    case 'quick': return box; case 'ext': return box && !has('ratcatcher thresher bulwark', g); case 'drum': return box && ([AR, 'SMG', 'Machine Pistol'].includes(c) && !has('ratcatcher shrike', g) || g === 'striker');
    case 'vert': case 'angle': return w.slot === 0 && !has('shrike swift cyclone', g); case 'pod': return c === AR && g !== 'kestrel' || g === 'whisper';
    case 'laser': case 'green': case 'light': return !has('ravager cyclone', g); default: return true;
  }
}
/** The parts in a key, in slot order; anything that does not belong is dropped. */
const memo = new Map();
export function modsOf(g, key) {
  if (!key) return []; const k = g + ':' + key; let L = memo.get(k); if (L) return L; L = String(key).slice(0, 6).split('').map((c, i) => LIST[i][parseInt(c, 36) - 1]).filter(id => id && fits(g, id)); if (memo.size > 3000) memo.clear(); memo.set(k, L); return L;
}
export const keyOf = L => { const k = MOD_SLOTS.map(([s], i) => { const id = L.find(q => MODS[q] && MODS[q].slot === s); return id ? (LIST[i].indexOf(id) + 1).toString(36) : '0'; }).join(''); return /[^0]/.test(k) ? k : ''; };
export const cleanMods = (g, key) => typeof key === 'string' && key ? keyOf(modsOf(g, key)) : '';
/** Put a part on (or take the one in that slot off, with id null). */
export const refit = (g, key, slot, id) => keyOf([...modsOf(g, key).filter(q => MODS[q].slot !== slot), ...(id && fits(g, id) ? [id] : [])]);
export const partsFor = (g, slot) => LIST[MOD_SLOTS.findIndex(q => q[0] === slot)].filter(id => fits(g, id));
export const benchable = g => fits(g, 'dot');

/** A weapon's numbers with its parts on. The same object comes back every time. */
const tuned = new Map(), r3 = v => Math.round(v * 1000) / 1000;
export function tune(g, key) {
  const w = WEAPONS[g]; if (!key || !w) return w; const k = g + ':' + key; let o = tuned.get(k); if (o) return o; const L = modsOf(g, key); if (!L.length) return w;
  o = { ...w, spread: w.spread.slice(), kick: w.kick.slice(), fall: w.fall.slice(), reload: w.reload.slice(), mod: key, ads: w.ads };
  for (const id of L) { const s = MODS[id].set, M = MODS[id]; if (M.slot === 'sight') { if (w.scope && !s.scope) { o.scope = 0; o.ads *= .84; o.spread[1] = Math.max(o.spread[1], .12); if (!s.z) o.zoom = 1.3; } if (s.scope) o.scope = 1; if (s.z) o.zoom = s.z; }
    o.ads *= s.ads || 1; o.zoom *= s.zoom || 1; o.spread[1] *= s.aim || 1; o.spread[0] *= s.hip || 1; if (s.kick) { o.kick[0] *= s.kick[0]; o.kick[1] *= s.kick[1]; } if (s.reach) { o.fall[0] *= s.reach; o.fall[1] *= s.reach; } if (s.quiet) { o.quiet = 1; o.sound = 'supp'; o.rate = { [SG]: .74, [SN]: .66, [MR]: .78, [MG]: .84 }[w.cls] || (w.rate || 1) * .94; } if (s.mag) o.mag = Math.round(w.mag * s.mag); if (s.reload) o.reload = o.reload.map(v => v * s.reload); o.move += s.move || 0; }
  o.reserve = Math.max(w.reserve, Math.min(400, o.mag * 3)); for (const f of ['ads', 'zoom', 'move']) o[f] = r3(o[f]); for (const f of ['spread', 'kick', 'reload']) o[f] = o[f].map(r3); tuned.set(k, o); return o;
}
/** What a gun in somebody's hands can do right now. */
export const gunStats = g => g ? g.mods ? tune(g.id, g.mods) : WEAPONS[g.id] : WEAPONS.knife;

/** Parts for a bot: some carry a plain gun, some a full bench. */
export function randomMods(r, g) { if (!benchable(g)) return ''; const L = [], n = r(); if (n < .22) return ''; for (const [s] of MOD_SLOTS) { const P = partsFor(g, s); if (P.length && r() < (n > .8 ? .85 : .5)) L.push(r.pick(P)); } return keyOf(L); }
/** Bots of one match share a few builds of each gun, so that nobody has to wait for a hundred different ones. */
export function benches(r, each = 2) { const o = {}; for (const g of GUN_IDS) if (benchable(g)) o[g] = Array.from({ length: each }, () => randomMods(r, g)); return o; }
