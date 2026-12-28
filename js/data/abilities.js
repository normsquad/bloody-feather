// Active abilities (three equipped) and passives called perks in the game (two slots, won with rolls).
// The first nine are bought with coins. Those with a rarity only come out of the Ability Crate.
export const ABILITIES = {
  gust:    { name: 'Combat Dash', cd: 7, icon: 'gust', price: 0, desc: 'Lunge hard in the direction you are moving.' },
  uplift:  { name: 'Jump Pack', cd: 8, icon: 'uplift', price: 0, desc: 'A single burst of thrust throws you onto rooftops.' },
  tonic:   { name: 'Stim Shot', cd: 18, icon: 'tonic', dur: 5, price: 0, desc: 'Heal 80 and move and shoot 25% faster for 5 seconds.' },
  grapple: { name: 'Grapple Hook', cd: 9, icon: 'grapple', price: 20000, desc: 'Hook a surface up to 34 m away and haul yourself in.' },
  barrier: { name: 'Deployable Shield', cd: 16, icon: 'barrier', dur: 7, price: 30000, desc: 'Plant a ballistic shield that absorbs 260 damage.' },
  rewind:  { name: 'Recall', cd: 18, icon: 'rewind', price: 45000, desc: 'Fall back to where you stood 4 seconds ago, with that health.' },
  orb:     { name: 'Satchel Charge', cd: 12, icon: 'orb', price: 25000, desc: 'Toss a charge that bounces once, then blasts for up to 125.' },
  ghost:   { name: 'Active Camo', cd: 20, icon: 'ghost', dur: 4, price: 60000, desc: 'Fade almost out of sight for 4 seconds. Shooting ends it.' },
  shock:   { name: 'Concussion Charge', cd: 14, icon: 'shock', price: 35000, desc: 'A blast wave that hurts and throws back enemies around you.' },
  // ---- from the Ability Crate
  recon:    { name: 'Recon Pulse', cd: 20, icon: 'recon', dur: 6, rarity: 'common', desc: 'Marks every enemy within 45 m on your screen and radar for 6 seconds.' },
  smoke:    { name: 'Smoke Screen', cd: 18, icon: 'smoke', dur: 11, rarity: 'common', desc: 'A wall of smoke where you are looking. Nobody sees through it, bots included.' },
  plate:    { name: 'Steel Plumage', cd: 20, icon: 'plate', dur: 5, rarity: 'common', desc: 'Take half damage for 5 seconds.' },
  supply:   { name: 'Resupply', cd: 26, icon: 'supply', rarity: 'common', desc: 'Full magazines, full pockets and one more lethal.' },
  blink:    { name: 'Blink', cd: 10, icon: 'blink', rarity: 'rare', desc: 'Jump 12 metres in the direction you look, without crossing the space between.' },
  medic:    { name: 'Field Hospital', cd: 24, icon: 'medic', dur: 9, rarity: 'rare', desc: 'A ring on the ground that heals you and your team for 9 seconds.' },
  surge:    { name: 'Overdrive', cd: 22, icon: 'surge', dur: 6, rarity: 'rare', desc: 'Shoot 35% faster and reload in half the time for 6 seconds.' },
  thorns:   { name: 'Barbed Wire', cd: 20, icon: 'thorns', dur: 7, rarity: 'rare', desc: 'For 7 seconds, half of what hits you also hits whoever fired it.' },
  dazzle:   { name: 'Blinding Light', cd: 20, icon: 'dazzle', dur: 2.6, rarity: 'rare', desc: 'A flash that blinds every enemy who is looking your way.' },
  stasis:   { name: 'Dead Zone', cd: 22, icon: 'stasis', dur: 8, rarity: 'rare', desc: 'A field where you are looking. Enemies inside move at half speed.' },
  dive:     { name: 'Talon Dive', cd: 14, icon: 'dive', rarity: 'epic', desc: 'Leap up, then slam down with a blast that throws everybody off their feet.' },
  leech:    { name: 'Blood Rage', cd: 24, icon: 'leech', dur: 7, rarity: 'epic', desc: 'For 7 seconds, half the damage you deal comes back as health.' },
  glide:    { name: 'Wing Beat', cd: 20, icon: 'glide', dur: 3.6, rarity: 'epic', desc: 'Actually fly. Steer with your view for almost 4 seconds.' },
  yank:     { name: 'Meat Hook', cd: 14, icon: 'yank', rarity: 'epic', desc: 'Hook the enemy under your crosshair and drag them to you.' },
  emp:      { name: 'EMP Burst', cd: 28, icon: 'emp', dur: 6, rarity: 'epic', desc: 'Kills shields, mines and turrets nearby and jams enemy abilities for 6 seconds.' },
  fireline: { name: 'Scorched Line', cd: 20, icon: 'fireline', dur: 6, rarity: 'epic', desc: 'Sets a 14 metre line on fire, straight ahead of you.' },
  sentry:   { name: 'Sentry Gun', cd: 38, icon: 'sentry', dur: 16, rarity: 'legendary', desc: 'A turret that shoots at anything it sees for 16 seconds, or until it is destroyed.' },
  mortar:   { name: 'Mortar Strike', cd: 40, icon: 'mortar', rarity: 'legendary', desc: 'Seven shells land where you are looking, up to 70 metres away.' },
  stand:    { name: 'Last Stand', cd: 42, icon: 'stand', dur: 4.5, rarity: 'legendary', desc: 'For 4.5 seconds, nothing can take your last point of health.' },
  crows:    { name: 'Murder of Crows', cd: 36, icon: 'crows', rarity: 'mythic', desc: 'Six crows leave your wing and hunt whoever is closest.' },
};
export const ABILITY_IDS = Object.keys(ABILITIES); // the order is part of the save format: add new ones at the end
for (const id of ABILITY_IDS) ABILITIES[id].id = id;

export const RARITY = {
  common:    { name: 'Common', color: '#a9b4c0', w: 46 },
  rare:      { name: 'Rare', color: '#4fa3e0', w: 30 },
  epic:      { name: 'Epic', color: '#a56be0', w: 16 },
  legendary: { name: 'Legendary', color: '#e8a13a', w: 6.5 },
  mythic:    { name: 'Mythic', color: '#e0344a', w: 1.5 },
};
export const PASSIVES = {
  greased:  { name: 'Slick Boots', rarity: 'common', icon: 'slide', desc: 'Slides go 25% further.' },
  magnet:   { name: 'Looter', rarity: 'common', icon: 'magnet', desc: 'Pull in coins from three times as far.' },
  scavenge: { name: 'Scavenger', rarity: 'common', icon: 'ammo', desc: 'Kills put half a magazine back in your gun.' },
  quick:    { name: 'Quick Hands', rarity: 'rare', icon: 'hands', desc: 'Reload and swap weapons 30% faster.' },
  regen:    { name: 'Second Wind', rarity: 'rare', icon: 'regen', desc: 'Health comes back sooner and twice as fast.' },
  runner:   { name: 'Lightfoot', rarity: 'rare', icon: 'run', desc: 'Move 8% faster.' },
  tank:     { name: 'Plate Carrier', rarity: 'epic', icon: 'tank', desc: '+40 maximum health.' },
  vampire:  { name: 'Bloodthirst', rarity: 'epic', icon: 'fang', desc: 'Heal for 15% of the damage you deal.' },
  charge:   { name: 'Overclocked', rarity: 'epic', icon: 'clock', desc: 'Abilities recharge 25% faster.' },
  deadeye:  { name: 'Deadeye', rarity: 'legendary', icon: 'eye', desc: 'Double the chance to land a CRIT.' },
  feather:  { name: 'Double Jump', rarity: 'legendary', icon: 'wing', desc: 'Jump a second time in mid-air.' },
  blast:    { name: 'Dead Man\'s Charge', rarity: 'mythic', icon: 'blast', desc: 'Kills explode, hurting enemies nearby.' },
};
export const PASSIVE_IDS = Object.keys(PASSIVES);
for (const id of PASSIVE_IDS) PASSIVES[id].id = id;
/** Weight of one passive in a roll. The chance shown in the menu comes from the same numbers. */
export function passiveOdds() {
  const n = {}; for (const p of Object.values(PASSIVES)) n[p.rarity] = (n[p.rarity] || 0) + 1;
  const list = Object.values(PASSIVES).map(p => ({ id: p.id, w: RARITY[p.rarity].w / n[p.rarity] })), sum = list.reduce((a, b) => a + b.w, 0);
  return list.map(p => ({ ...p, chance: p.w / sum }));
}
