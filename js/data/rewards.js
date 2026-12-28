// Daily rewards, the lucky wheel, quests, bundles, codes and levels.
export const DAILY = [
  { coins: 5000 }, { spins: 2 }, { gems: 1000 }, { case: 'chicken', n: 1 }, { case: 'diamond', n: 1 }, { coins: 50000 }, { coins: 100000 },
];
/** Lucky wheel: eight wedges; w is the weight, shown to the player as a percentage. */
export const WHEEL = [
  { coins: 2500, w: 26, c: '#3b4650' }, { spins: 1, w: 18, c: '#4a3a5c' }, { gems: 150, w: 16, c: '#27506a' }, { case: 'silver', n: 1, w: 15, c: '#4c545c' },
  { coins: 10000, w: 12, c: '#6a4e1c' }, { gems: 500, w: 7, c: '#1f6484' }, { case: 'gold', n: 1, w: 4.5, c: '#8a6418' }, { case: 'diamond', n: 1, w: 1.5, c: '#8a1a22' },
];
/** Quests: `on` names the event counted; `if` narrows it. Three are active at a time. */
export const QUESTS = [
  { id: 'shotty', text: 'Get 30 shotgun kills', n: 30, on: 'kill', if: { cls: 'Shotgun' }, give: { coins: 40000 } },
  { id: 'emote', text: 'Taunt over an enemy you just dropped', n: 10, on: 'taunt', give: { case: 'silver', n: 1 } },
  { id: 'slide', text: 'Get 20 kills while sliding', n: 20, on: 'kill', if: { sliding: 1 }, give: { gems: 500 } },
  { id: 'heads', text: 'Land 25 headshot kills', n: 25, on: 'kill', if: { head: 1 }, give: { coins: 35000 } },
  { id: 'smg', text: 'Get 30 SMG kills', n: 30, on: 'kill', if: { cls: 'SMG' }, give: { coins: 30000 } },
  { id: 'rifle', text: 'Get 40 assault rifle kills', n: 40, on: 'kill', if: { cls: 'Assault Rifle' }, give: { coins: 35000 } },
  { id: 'pistol', text: 'Get 15 kills with a secondary', n: 15, on: 'kill', if: { slot: 1 }, give: { gems: 300 } },
  { id: 'melee', text: 'Get 10 melee kills', n: 10, on: 'kill', if: { slot: 2 }, give: { case: 'silver', n: 1 } },
  { id: 'snipe', text: 'Get 15 sniper kills', n: 15, on: 'kill', if: { cls: 'Sniper Rifle' }, give: { gems: 400 } },
  { id: 'streak', text: 'Reach a x4 killstreak', n: 3, on: 'streak4', give: { spins: 2 } },
  { id: 'coins', text: 'Pick up 250 dropped coins', n: 250, on: 'pickup', give: { coins: 25000 } },
  { id: 'wins', text: 'Win 3 matches', n: 3, on: 'win', give: { case: 'gold', n: 1 } },
  { id: 'play', text: 'Finish 5 matches', n: 5, on: 'match', give: { coins: 30000 } },
  { id: 'air', text: 'Get 10 kills in mid-air', n: 10, on: 'kill', if: { air: 1 }, give: { gems: 350 } },
  { id: 'ability', text: 'Use abilities 40 times', n: 40, on: 'ability', give: { spins: 1 } },
  { id: 'marks', text: 'Get 20 marksman rifle kills', n: 20, on: 'kill', if: { cls: 'Marksman Rifle' }, give: { gems: 400 } },
  { id: 'jets', text: 'Shoot down 8 jets in Aerial Assault', n: 8, on: 'jet', give: { case: 'chicken', n: 1 } },
  { id: 'lethal', text: 'Get 12 kills with lethals', n: 12, on: 'kill', if: { lethal: 1 }, give: { case: 'lethal', n: 1 } },
  { id: 'abil', text: 'Get 15 kills with abilities', n: 15, on: 'kill', if: { abil: 1 }, give: { case: 'ability', n: 1 } },
  { id: 'points', text: 'Capture 6 points in Conquer', n: 6, on: 'point', give: { coins: 40000 } },
  { id: 'horde', text: 'Finish a round of Infection', n: 1, on: 'match', if: { mode: 'infect' }, give: { gems: 300 } },
  { id: 'cannon', text: 'Land 20 cannon hits in Naval Warfare', n: 20, on: 'cannon', give: { case: 'gold', n: 1 } },
  { id: 'damage', text: 'Deal 10,000 damage', n: 10000, on: 'damage', give: { coins: 30000 } },
];
export const BUNDLES = [
  { id: 'afterdark', name: 'After Dark', c: ['#7a1a6a', '#1a0820'], accent: '#ff5ad2', old: 3200, gems: 1100, value: '3x value', items: [{ bird: 'pulse' }, { fin: 'neon' }, { title: 'neon' }, { spins: 3 }] },
  { id: 'eclipse', name: 'Blood Moon', c: ['#6a1620', '#1c070b'], accent: '#e0344a', old: 2400, gems: 750, value: '3x value', items: [{ skin: ['warden', 'eclipse'] }, { spins: 5 }, { case: 'diamond', n: 1 }] },
  { id: 'rookie', name: 'First Contract', c: ['#27507a', '#0c1a2a'], accent: '#6fb0e8', old: 1200, gems: 400, value: '3x value', items: [{ fin: 'tartan' }, { coins: 25000 }, { spins: 3 }] },
  { id: 'gilded', name: 'High Command', c: ['#7a5818', '#241805'], accent: '#e8b84a', old: 3600, gems: 1400, value: '2x value', items: [{ bird: 'king' }, { skin: ['judge', 'gold'] }, { coins: 80000 }] },
  { id: 'longship', name: 'Longship', c: ['#4a3a2a', '#15100a'], accent: '#d08a4a', old: 1900, gems: 700, value: '2x value', items: [{ bird: 'northman' }, { fin: 'tartan' }, { case: 'lethal', n: 2 }] },
  { id: 'arcade', name: 'Insert Coin', c: ['#1a4a2a', '#08150c'], accent: '#4aff6a', old: 1800, gems: 600, value: '3x value', items: [{ fin: 'pixel' }, { fin: 'comic' }, { case: 'ability', n: 1 }, { coins: 30000 }] },
  { id: 'breaker', name: 'Signal Breaker', c: ['#1c5a44', '#0c1f1a'], accent: '#4fd8a0', old: 2400, gems: 850, value: '3x value', items: [{ skin: ['raptor', 'circuit'] }, { skin: ['striker', 'circuit'] }, { coins: 50000 }, { case: 'gold', n: 2 }] },
];
/** Redeemable once each, in the Rewards window. */
export const CODES = { FEATHER: { gems: 500 }, DUGIN: { coins: 20000 }, CANALYARD: { spins: 3 }, FIRSTDAY: { case: 'gold', n: 1 } };
/** Playtime gifts: minutes played today and what they give. */
export const GIFTS = [{ min: 3, give: { coins: 3000 } }, { min: 8, give: { spins: 1 } }, { min: 15, give: { gems: 150 } }, { min: 25, give: { case: 'silver', n: 1 } }, { min: 40, give: { gems: 400 } }, { min: 60, give: { case: 'gold', n: 1 } }];
export const xpFor = lv => Math.min(5000, 600 + (lv - 1) * 100);      // experience needed to leave a level
/** Every level pays coins; every fifth adds diamonds and every tenth a crate. */
export const levelGift = lv => ({ coins: 3000 + lv * 500, ...(lv % 5 ? {} : { gems: 100 + lv * 5 }), ...(lv % 10 ? {} : { case: 'gold', n: 1 }) });

/** The battle pass: reach a level, collect that tier. Everybody gets the whole track; nothing on it is for sale. */
export const SEASON = { n: 1, name: 'First Blood' };
export const PASS = [
  { skin: ['warden', 'tiger'] }, { coins: 10000 }, { spins: 2, title: 'rat' }, { case: 'silver', n: 2 }, { skin: ['striker', 'print'] }, { gems: 200 }, { coins: 15000 }, { case: 'chicken', n: 1 }, { spins: 3 }, { skin: ['hornet', 'radar'] },
  { coins: 20000 }, { gems: 250 }, { case: 'lethal', n: 1, title: 'tape' }, { coins: 20000 }, { skin: ['mauler', 'oil'] }, { spins: 3 }, { gems: 300 }, { case: 'chicken', n: 1 }, { coins: 30000 }, { skin: ['raptor', 'static'] },
  { case: 'ability', n: 1 }, { gems: 300 }, { coins: 35000 }, { spins: 4, title: 'poet' }, { bird: 'void' }, { coins: 40000 }, { gems: 350 }, { skin: ['judge', 'thermal'] }, { case: 'gold', n: 2 }, { coins: 40000 },
  { skin: ['axe', 'ash'] }, { gems: 400 }, { spins: 5 }, { coins: 50000 }, { skin: ['longbow', 'soul'] }, { case: 'chicken', n: 2 }, { gems: 500 }, { coins: 60000, title: 'iron' }, { case: 'diamond', n: 1 }, { skin: ['osprey', 'hex'] },
  { coins: 70000 }, { gems: 600 }, { spins: 5 }, { case: 'chicken', n: 2 }, { skin: ['katana', 'bone'] }, { coins: 90000 }, { case: 'diamond', n: 2 }, { gems: 1000 }, { skin: ['bulwark', 'gore'] }, { bird: 'bloody', skin: ['obelisk', 'plume'], coins: 150000 },
  { coins: 60000 }, { case: 'lethal', n: 1 }, { gems: 300, title: 'paint' }, { case: 'ability', n: 1 }, { skin: ['kestrel', 'snake'] }, { spins: 4 }, { coins: 60000 }, { case: 'chicken', n: 1 }, { gems: 350 }, { bird: 'scrap' },
  { coins: 70000 }, { case: 'ability', n: 1 }, { spins: 5 }, { case: 'gold', n: 2 }, { skin: ['anvil', 'wire'] }, { gems: 400 }, { case: 'lethal', n: 2 }, { coins: 75000 }, { case: 'diamond', n: 1, title: 'drums' }, { skin: ['swift', 'rain'] },
  { gems: 450 }, { case: 'chicken', n: 2 }, { spins: 5 }, { coins: 80000 }, { bird: 'wasp' }, { case: 'ability', n: 2 }, { gems: 500 }, { coins: 90000 }, { skin: ['falconer', 'ink'] }, { skin: ['cyclone', 'siren'] },
  { case: 'lethal', n: 2 }, { gems: 550 }, { spins: 6, title: 'blood' }, { case: 'diamond', n: 1 }, { skin: ['thresher', 'gears'] }, { coins: 100000 }, { case: 'ability', n: 2 }, { gems: 600 }, { case: 'chicken', n: 3 }, { bird: 'valkyrie' },
  { skin: ['basilisk', 'scarab'] }, { coins: 120000 }, { case: 'diamond', n: 2 }, { skin: ['whisper', 'abyss'] }, { bird: 'dread' }, { gems: 1000 }, { coins: 150000 }, { spins: 10 }, { case: 'diamond', n: 3, title: 'crown' }, { bird: 'emperor', skin: ['katana', 'throne'], coins: 500000 },
];
