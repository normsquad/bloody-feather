// Player titles: one describing word under your name with its own moving texture. from: where it comes from. The looks are in css/titles.css, matched by id.
const T = (from, r, L) => L.map(([id, name, desc, price]) => [id, { id, name, desc, rarity: r, from, price: price || 0 }]);
export const TITLES = Object.fromEntries([
  ...T('start', 'common', [['fresh', 'Rookie', 'Everybody hatches as one.']]),
  ...T('crate', 'common', [['meat', 'Raw', 'Marbled, chilled and new here.'], ['paper', 'Fragile', 'Folds under pressure. Then cuts you.'], ['rusty', 'Rusty', 'Held together by the rust.'], ['night', 'Nocturnal', 'The sign has been broken since March.'], ['screw', 'Unhinged', 'You can hear it rattle.'], ['chalk', 'Wanted', 'Drawn slightly before the event.'], ['mud', 'Filthy', 'Face down is still a direction.'], ['noise', 'Glitchy', 'Say again? Say again?']]),
  ...T('crate', 'rare', [['frost', 'Frozen', 'It spreads while you read it.'], ['drip', 'Toxic', 'Do not touch the letters.'], ['fried', 'Fried', 'Still bubbling round the edges.'], ['tide', 'Drowned', 'In, out, and in again.'], ['battery', 'Exhausted', 'Four percent. Always four percent.'], ['camo', 'Hidden', 'The word is there. Keep looking.'], ['rgb', 'Corrupted', 'Please do not adjust your chicken.'], ['sand', 'Explorer', 'Been everywhere. Has sand from all of it.']]),
  ...T('crate', 'epic', [['spark', 'Electric', 'Something in the wall is on fire.'], ['floor', 'Groovy', 'Every tile is a trap.'], ['moon', 'Savage', 'Worse when the moon is full.'], ['ghost', 'Haunted', 'Nobody has sent on this channel for years.'], ['melt', 'Radioactive', 'Everything runs, eventually.'], ['sky', 'Mystical', 'Best seen while lying very still.'], ['scan', 'Specialist', 'Scanned, checked and cleared for the job.'], ['bits', 'Killer', 'Insert another coin.']]),
  ...T('crate', 'legendary', [['storm', 'Thunderous', 'Count the seconds after the flash.'], ['rich', 'Wealthy', 'Older than the crate. Older than crates.'], ['prism', 'Brilliant', 'White light walks in. This walks out.'], ['ember', 'Burning', 'Blow on it. Go on.'], ['ice', 'Ruthless', 'Cold all the way through.']]),
  ...T('crate', 'mythic', [['hole', 'Cosmic', 'It is already behind you.'], ['dragon', 'Draconic', 'One of the scales just moved.'], ['last', 'Terrifying', 'It blinks back.']]),
  ...T('shop', 'rare', [['cash', 'Greedy', 'Keeps the change. Yours.', 20000], ['sugar', 'Sweet', 'Sticky, loud and gone in ten minutes.', 20000]]),
  ...T('shop', 'epic', [['neon', 'Flashy', 'The good kind of bad neighbourhood.', 50000], ['petal', 'Elegant', 'Quiet. Pretty. Extremely dangerous.', 50000], ['rad', 'Hazardous', 'Three point six. Not great.', 50000]]),
  ...T('shop', 'legendary', [['orbit', 'Weightless', 'Ground control has stopped calling.', 120000], ['halo', 'Angelic', 'And happy to mention it.', 120000]]),
  ...T('shop', 'mythic', [['hell', 'Demonic', 'Even the fire looks nervous.', 280000]]),
  ...T('gem', 'rare', [['g_amber', 'Ancient', 'Older than the tree it dripped out of.']]),
  ...T('gem', 'epic', [['g_geode', 'Hypnotic', 'You were going to say something. It is gone now.'], ['g_rune', 'Fabled', 'They will sing about this one. Badly.'], ['g_block', 'Unbeatable', 'New high score. Please enter your initials.']]),
  ...T('gem', 'legendary', [['g_ruby', 'Bloodthirsty', 'It has had some. It would like more.'], ['g_opal', 'Dazzling', 'Best worn around people who are aiming at you.']]),
  ...T('gem', 'mythic', [['g_diamond', 'Flawless', 'Not one scratch. Not one witness.']]),
  ...T('pass', 'rare', [['rat', 'Sneaky', 'Knows every plank by name.'], ['tape', 'Forbidden', 'Do not cross. Do not even look.']]),
  ...T('pass', 'epic', [['poet', 'Poetic', 'Writes between barrages.'], ['iron', 'Relentless', 'Heavy showers from the east.'], ['paint', 'Fearless', 'Put on in the dark, by hand.']]),
  ...T('pass', 'legendary', [['drums', 'Fearsome', 'You feel them before you hear them.'], ['blood', 'Bloody', 'Season one. Somebody had to start it.']]),
  ...T('pass', 'mythic', [['crown', 'Godly', 'One hundred tiers. One perch.']]),
  ...[['rk_bronze', 'Hardened', 'rare', 'Finished Bronze and kept walking.'], ['rk_silver', 'Sharp', 'rare', 'Finished Silver without slipping once.'], ['rk_gold', 'Golden', 'epic', 'Finished Gold. Lays accordingly.'], ['rk_plat', 'Elite', 'epic', 'Finished Platinum. Plays it loud.'], ['rk_diamond', 'Unbreakable', 'legendary', 'Finished Diamond. With the beak.'], ['rk_master', 'Merciless', 'legendary', 'Finished Obsidian. Nobody heard a thing.'], ['rk_war', 'Warlord', 'mythic', 'Finished Warlord. Lobbies go quiet.'], ['rk_apex', 'Immortal', 'mythic', 'There was nothing left to climb.']].flatMap(([a, n, r, d]) => T('rank', r, [[a, n, d]])),
]);
export const TITLE_IDS = Object.keys(TITLES), CRATE_TITLES = TITLE_IDS.filter(k => TITLES[k].from === 'crate'), SHOP_TITLES = TITLE_IDS.filter(k => TITLES[k].from === 'shop');
// how many extra layers of texture a title has
for (const k of 'fresh meat paper chalk mud fried scan sky melt prism neon rat poet blood crown rk_bronze rk_silver rk_gold rk_apex rk_diamond g_amber g_block g_rune'.split(' ')) TITLES[k].x = 1;
for (const k of 'rusty frost sand storm rich hell paint g_geode g_ruby g_opal g_diamond'.split(' ')) TITLES[k].x = 2;
/** What stands next to a bot's name: [title, badge, rank step]. feats: all badge ids. */
export function randomTag(r, feats, step = -1) { const L = TITLE_IDS.filter(k => TITLES[k].from !== 'rank' && TITLES[k].rarity !== 'mythic'); return [r() < .6 ? L[Math.floor(r() * L.length)] : '', r() < .75 ? feats[Math.floor(r() * feats.length)] : '', step]; }
/** Where a title comes from, in words. */
export const titleHow = k => ({ start: 'Yours from the start', crate: 'Title Crate', shop: 'Shop Exclusive', pass: 'Battle pass', rank: 'Ranked reward', gem: 'Gem bundle only' })[TITLES[k].from];
