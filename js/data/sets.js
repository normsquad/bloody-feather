// Sets: every chicken, finish, weapon, lethal and ability belongs to exactly one. Click a set's name anywhere to see all of it.
import { CHICKENS, CHICKEN_IDS } from './chickens.js';
import { SKINS, SKIN_IDS } from './skins.js';
import { WEAPONS, GUN_IDS } from './weapons.js';
import { LETHALS, LETHAL_IDS } from './lethals.js';
import { ABILITIES, ABILITY_IDS } from './abilities.js';

// name: [colour, words, finishes, weapons, lethals, abilities]. Which chickens belong is written on the chickens themselves.
const T = {
  'Standard Issue':  ['#8f9aa5', 'What everybody gets on the first day.', 'stock tally', 'warden striker knife sentinel', 'frag', 'gust uplift tonic supply'],
  'Homeland Guard':  ['#7d8f56', 'Farm birds with rifles, and no plans to move.', 'bark hazard', 'mauler twinbore skillet', 'molotov', 'barrier'],
  'Dead of Night':   ['#5a6a9a', 'Lights out. Voices down.', 'tiger carbon', 'hush whisper swift', 'knives', 'ghost blink'],
  'First In':        ['#d05a5a', 'They run towards the noise.', 'flat', 'raptor', 'semtex', 'medic'],
  'Scorched Earth':  ['#e0762a', 'Leave nothing that will not burn.', 'magma ash flare thermal', 'basilisk harrier', 'thermite phosphor', 'fireline'],
  'Whiteout':        ['#8fd0ea', 'Somewhere past the last road sign.', 'glacier aurora', 'osprey', 'cryo', 'stasis'],
  'Hold the Line':   ['#a08a5a', 'Big shields. Bigger shoulders.', 'marble', 'bulwark breacher anvil', 'claymore', 'plate sentry'],
  'Fallout':         ['#a8c23a', 'Do not lick anything.', 'toxic hex', 'thresher', 'gas', 'smoke'],
  'High Command':    ['#e0b04a', 'They give the orders and keep the gold.', 'gold throne', 'judge baron', '', 'mortar'],
  'Hard Steel':      ['#b8c4d0', 'Polished, wired and slightly overheated.', 'mercury gears circuit', 'cyclone', 'seeker', 'surge'],
  'Last Rites':      ['#9a8fae', 'Say something nice. Quickly.', 'bone soul glass', 'axe obelisk', '', 'stand crows'],
  'First Blood':     ['#c8141f', 'Season one. Earned a level at a time.', 'gore plume eclipse', 'hornet', 'egg', 'leech'],
  'Over the Top':    ['#8a7a5a', 'One whistle, then everybody climbs.', 'wire print topo', 'longbow', 'betty cluster', ''],
  'High Tide':       ['#3a8fa8', 'Salt, rope, and things that wash up.', 'rust tide', 'stubby ratcatcher', '', 'grapple'],
  'Off Grid':        ['#5f7a3f', 'You walked past three of them already.', 'snake', 'falconer ravager', '', 'recon'],
  'Demolition':      ['#d8a02a', 'Measure once. Blow up twice.', '', 'thumper', 'c4 dynamite', 'orb shock'],
  'Sky Burial':      ['#7a8fb0', 'What goes up comes down fighting.', 'radar', 'kestrel', '', 'glide dive'],
  'Tempest':         ['#5a8aff', 'The forecast is you.', 'storm rain', 'shrike', 'coil', 'emp'],
  'Way of the Beak': ['#c84a5a', 'Bow first.', 'sakura koi ink jade zen cranes', 'katana', '', ''],
  'Deep Water':      ['#2a7aa8', 'Older than the harbour. Hungrier too.', 'abyss scales', 'viper', '', 'yank'],
  'High Noon':       ['#c8853a', 'This town has one well and two of you.', 'oil', 'frontier pocket', '', ''],
  'Loud and Wrong':  ['#e04a9a', 'Turn it up until something breaks.', 'comic siren lamp', 'magpie', 'impact', 'dazzle'],
  'Bad Harvest':     ['#b8923a', 'The field is watching back.', 'hive', 'machete', 'hornets', 'thorns'],
  'Main Event':      ['#a85aff', 'Lights, camera, casualties.', 'neon prism holo static pixel', 'twins', '', ''],
  'Longhouse':       ['#8a5a3a', 'Row here. Fight here. Eat here.', 'tartan', 'sledge', 'tomahawk', ''],
  'Buried King':     ['#d0a85a', 'Do not read the inscription aloud.', 'scarab', '', '', 'rewind'],
  'The Menu':       ['#d08a30', 'Read it carefully. You are on it.', 'crispy peel', 'rooks', '', ''],
  'Sweet Tooth':    ['#ff6ab0', 'Bad for you in every possible way.', 'gummy swirl', '', '', ''],
  'Judgement Day':  ['#ffe9a8', 'One of them is going up. One is not.', 'choir maw', '', '', ''],
  'First Contact':  ['#8affc8', 'They came a long way and they are not impressed.', 'zerog', '', '', ''],
  'Lost Signal':    ['#a8b0b8', 'Please stand by.', 'downlink stare', 'jackdaw', '', ''],
  'Stone and Glass':['#9ad0c0', 'Dug up, cut, polished and armed.', '', '', '', ''],
  'Farm Life':      ['#c8b070', 'Up before the sun. Down before lunch.', 'turf', '', '', ''],
  'Day Job':        ['#d0a878', 'Nine to five, then the other thing.', '', '', '', ''],
  'Beach Day':      ['#3ac8d8', 'Sun, sand and suppressing fire.', 'soap reef', '', '', ''],
  'Ranked':         ['#ffd060', 'Never sold, never dropped. Only climbed to.', 'rb1 rb2 rb3 rs1 rs2 rs3 rg1 rg2 rg3 rp1 rp2 rp3 rd1 rd2 rd3 ro1 ro2 ro3 rw1 rw2 rw3 ra1 ra2 ra3', '', '', ''],
  'Gem Vault':      ['#ff4ad0', 'One bundle each, once each. Never seen again.', 'ruby geode amber diamond runes blocks opal', '', '', ''],
  'Lost Contact':    ['#7a5cff', 'The last message was mostly screaming.', 'nebula nova horizon glitch dna', '', 'vortex', ''],
};
const w = s => s ? s.split(' ') : [];
export const SETS = Object.fromEntries(Object.entries(T).map(([name, [c, desc, s, g, l, a]]) => [name, { name, c, desc, birds: CHICKEN_IDS.filter(b => CHICKENS[b].set === name), skins: w(s), guns: w(g), lethals: w(l), abils: w(a) }]));
const at = { birds: CHICKENS, skins: SKINS, guns: WEAPONS, lethals: LETHALS, abils: ABILITIES };
for (const S of Object.values(SETS)) for (const k in at) for (const id of S[k]) at[k][id].set = S.name;
/** Everything that is missing from the table, or in it twice. Used by the tests. */
export const loose = () => { const o = []; for (const [k, all] of [['birds', CHICKEN_IDS], ['skins', SKIN_IDS], ['guns', GUN_IDS], ['lethals', LETHAL_IDS], ['abils', ABILITY_IDS]]) for (const id of all) { const n = Object.values(SETS).filter(S => S[k].includes(id)).length; if (n !== 1) o.push(`${k}:${id} x${n}`); } return o; };
/** How much of a set somebody owns: [owned, all]. A finish counts once it is on any weapon. */
export function setCount(P, name) { const S = SETS[name], d = P.d, any = s => s === 'stock' || d.fin.includes(s) || Object.values(d.skins).some(l => l.includes(s)); let n = 0, all = 0; for (const [L, ok] of [[S.birds, b => d.birds.includes(b)], [S.skins, any], [S.guns, g => d.guns.includes(g)], [S.lethals, l => d.leths.includes(l)], [S.abils, a => d.abil.includes(a)]]) { all += L.length; n += L.filter(ok).length; } return [n, all]; }
