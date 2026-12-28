// Things you throw, stick or plant. One kind is carried at a time, in the slot under the melee weapon; it is won with rolls or
// from the Lethal Crate. how: 'bounce' rolls on until the fuse ends, 'boom' goes off on contact, 'stick' clings to what it hits,
// 'stab' hurts what it hits, 'plant' is set down in front of you.
// n: how many per life. v: throwing speed. g: gravity. fuse: seconds. dmg and r: blast damage at the middle, and its reach.
import { RARITY } from './abilities.js';
export const LETHALS = {
  frag:      { name: 'Frag Grenade', rarity: 'common', n: 2, how: 'bounce', v: 20, g: 17, e: .36, fuse: 2.1, dmg: 175, r: 6.2, desc: 'The classic. Bounces, rolls and goes off after two seconds.' },
  semtex:    { name: 'Semtex', rarity: 'common', n: 1, how: 'stick', v: 21, g: 16, fuse: 1.7, dmg: 215, r: 5.2, desc: 'Sticks to walls, floors and birds, beeps, then blows.' },
  impact:    { name: 'Impact Grenade', rarity: 'common', n: 2, how: 'boom', v: 24, g: 15, dmg: 110, r: 4.2, desc: 'No fuse to wait for. It goes off on the first thing it touches.' },
  knives:    { name: 'Throwing Knives', rarity: 'common', n: 3, how: 'stab', v: 40, g: 9, dmg: 125, head: 210, desc: 'Silent. One to the head is always enough.' },
  molotov:   { name: 'Molotov', rarity: 'common', n: 1, how: 'boom', v: 18, g: 16, zone: 'fire', zr: 3.4, dur: 7, dps: 46, desc: 'Breaks into a pool of fire that burns for seven seconds.' },
  dynamite:  { name: 'Dynamite', rarity: 'rare', n: 1, how: 'bounce', v: 16, g: 17, e: .22, fuse: 3.4, dmg: 250, r: 8.2, desc: 'A long fuse and a very long reach. Do not stand and watch.' },
  thermite:  { name: 'Thermite', rarity: 'rare', n: 1, how: 'stick', v: 20, g: 16, fuse: .45, zone: 'burn', zr: 2.3, dur: 5.5, dps: 78, desc: 'Sticks and burns white hot, even on somebody running.' },
  claymore:  { name: 'Claymore', rarity: 'rare', n: 1, how: 'plant', dmg: 240, r: 5.8, trig: 3.4, desc: 'Plant it facing a doorway. It fires at whoever walks past the front.' },
  c4:        { name: 'C4', rarity: 'rare', n: 1, how: 'stick', v: 13, g: 17, dmg: 240, r: 6.6, desc: 'Throw it, wait, and press the key again to set it off.' },
  betty:     { name: 'Bouncing Betty', rarity: 'rare', n: 1, how: 'plant', dmg: 205, r: 5.6, trig: 2.3, desc: 'Lies flat, then jumps to chest height when somebody comes close.' },
  cluster:   { name: 'Cluster Bomb', rarity: 'rare', n: 1, how: 'bounce', v: 20, g: 17, e: .4, fuse: 1.7, dmg: 95, r: 4.2, kids: 7, desc: 'Splits into seven small charges that scatter across a room.' },
  tomahawk:  { name: 'Tomahawk', rarity: 'rare', n: 1, how: 'stab', v: 32, g: 11, dmg: 265, head: 300, desc: 'One throw, one bird. Lead your target.' },
  gas:       { name: 'Gas Canister', rarity: 'epic', n: 1, how: 'bounce', v: 19, g: 17, e: .35, fuse: 1.3, zone: 'gas', zr: 5, dur: 9, dps: 30, desc: 'A yellow cloud that chokes, slows and hides whoever is in it.' },
  cryo:      { name: 'Cryo Grenade', rarity: 'epic', n: 1, how: 'boom', v: 21, g: 16, dmg: 75, r: 5.8, slow: 3.6, desc: 'Freezes feathers stiff: everybody hit moves at half speed.' },
  coil:      { name: 'Tesla Coil', rarity: 'epic', n: 1, how: 'stick', v: 16, g: 17, dmg: 27, r: 7, dur: 8, desc: 'Sticks to a surface and shocks the nearest enemy twice a second.' },
  seeker:    { name: 'Seeker Mine', rarity: 'epic', n: 1, how: 'plant', dmg: 190, r: 4.8, dur: 14, desc: 'Drops on wheels and hunts down the closest enemy by itself.' },
  phosphor:  { name: 'White Heat', rarity: 'epic', n: 1, how: 'boom', v: 18, g: 16, dmg: 80, r: 6.4, zone: 'fire', zr: 5, dur: 6, dps: 42, desc: 'A burning white cloud that covers a whole courtyard.' },
  vortex:    { name: 'Singularity', rarity: 'legendary', n: 1, how: 'boom', v: 18, g: 14, zone: 'pull', zr: 9, dur: 1.9, dmg: 215, r: 6, desc: 'Drags everybody nearby into one spot, then lets go.' },
  hornets:   { name: 'Hornet Nest', rarity: 'legendary', n: 1, how: 'boom', v: 18, g: 16, dmg: 44, r: 1.4, kids: 7, desc: 'Break it open and seven angry hornets pick their own targets.' },
  egg:       { name: 'Bad Egg', rarity: 'mythic', n: 1, how: 'bounce', v: 15, g: 17, e: .5, fuse: 3, dmg: 380, r: 11.5, desc: 'Nobody knows who laid it. Run.' },
};
export const LETHAL_IDS = Object.keys(LETHALS); // the order is part of the save format: add new ones at the end
for (const id of LETHAL_IDS) LETHALS[id].id = id;
/** Weight of one lethal in a roll. The chance shown in the menu comes from the same numbers. */
export function lethalOdds() {
  const n = {}; for (const p of Object.values(LETHALS)) n[p.rarity] = (n[p.rarity] || 0) + 1; const list = Object.values(LETHALS).map(p => ({ id: p.id, w: RARITY[p.rarity].w / n[p.rarity] })), sum = list.reduce((a, b) => a + b.w, 0); return list.map(p => ({ ...p, chance: p.w / sum }));
}
/** Damage that comes from abilities and not from a weapon or a lethal: what the kill feed calls it, and its icon. */
export const OTHER = { dive: ['Talon Dive', 'dive'], mortar: ['Mortar Strike', 'mortar'], fireline: ['Scorched Line', 'fireline'], sentry: ['Sentry Gun', 'sentry'], crows: ['Murder of Crows', 'crows'], thorns: ['Barbed Wire', 'thorns'], yank: ['Meat Hook', 'yank'], sea: ['The sea', 'skull'], lava: ['Lava', 'fireline'], lavabomb: ['The volcano', 'fireline'], rails: ['Fell off the train', 'skull'], airstrike: ['Air strike', 'jet'], horse: ['Trampled by a horse', 'skull'] };
