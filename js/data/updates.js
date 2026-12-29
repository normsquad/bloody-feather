// The version of the game and what changed in each one, newest first. After a change: add an entry here, then run  node tools/release.mjs
export const UPDATES = [
  { v: '1.7.0', date: '29 December 2026', name: 'Instant Replay', list: [
    ['New', 'Match Replay. When a match ends, press MATCH REPLAY to watch all of it again. Follow anybody, look through their eyes or fly around freely, in slow motion, fast forward or backwards.'],
    ['New', 'Clips. Press C during a replay to start filming and C again to stop. The video is saved on your computer.'],
    ['New', 'Mod Bench, in the loadout. Fit scopes, barrels, magazines, grips and more to your guns, each with a 3D preview. Bots turn up with their own builds.'],
    ['New', 'Your friends stand next to you on the main menu when they join your lobby. Pick the mode and map as always, and everybody readies up right there.'],
    ['New', 'Ranked can be played together with friends in a lobby.'],
    ['New', 'Seven gem bundles with chickens, finishes and titles you can not get anywhere else. Each one can be bought once.'],
    ['New', 'Achievements for finishing sets, and for using the Mod Bench.'],
    ['Better', 'In Conquer, your team leaves birds behind to defend the points you took.'],
    ['Better', 'Capture the Flag is now first to four.'],
    ['Better', 'The number on LOCKER goes down as soon as you click a new item. You do not have to equip it.'],
    ['Better', 'Nobody can take a name that is already used, and rude names are refused.'],
    ['Better', 'You can send three lobby invites every five seconds.'],
    ['Fixed', 'The train in the city is solid. No more walking through it.'],
  ] },
  { v: '1.6.6', date: '28 December 2026', name: 'Early Bird', list: [
    ['Fixed', 'Updates no longer get stuck behind the daily rewards. If you are busy in the menu, a button tells you that an update is ready.'],
    ['Better', 'The newest Windows download updates itself before the game opens.'],
  ] },
  { v: '1.6.5', date: '28 December 2026', name: 'Of Age', list: [
    ['Fixed', 'The "I am 13 or older" box is back where it belongs, so you can make an account.'],
    ['Better', 'What you typed stays there when something in the form was wrong.'],
  ] },
  { v: '1.6.4', date: '28 December 2026', name: 'Birds of a Feather', list: [
    ['New', 'Online play is on. Make an account on the Friends page, add your friends by name, host a lobby and start together.'],
  ] },
  { v: '1.6.3', date: '28 December 2026', name: 'Ready for Friends', list: [
    ['Better', 'Online play can now be switched on by an update, so there is nothing for you to set up.'],
  ] },
  { v: '1.6.2', date: '28 December 2026', name: 'Fresh Feathers', list: [
    ['New', 'The Windows app can update itself. It looks for a new version when it opens and restarts from the menu, never in the middle of a match.'],
  ] },
  { v: '1.6.1', date: '28 December 2026', name: 'Red Sand', list: [
    ['New', 'Empire is far bloodier. Every spear, arrow, hoof and bomb leaves its mark, wounds keep bleeding, and the sand stays red.'],
    ['Better', 'Online matches are for you and your friends only: host a lobby, invite them and start. Everything else, Ranked too, is played against bots.'],
    ['Better', 'Horses whinny only now and then, with a new sound, and their hooves are softer.'],
    ['Fixed', 'Long numbers of diamonds and coins no longer cover the buttons at the top.'],
  ] },
  { v: '1.6.0', date: '28 December 2026', name: 'Empire', list: [
    ['New', 'Empire. A hundred chickens, two armies, one desert: spears, javelins, bows, shields, horses, banners and an emperor on each side. Stand in line, wait for the charge, and hope the jets miss you. The last army standing wins.'],
    ['New', 'Northern Express. Two giant trains at full speed. Fight inside or on the roof, and do not fall off.'],
    ['New', 'Mount Cinder. A crater with a river of lava. When the ground shakes, burning rocks come down, so get under a roof.'],
    ['New', 'Kill Confirmed. A kill counts only when your team picks up the tag.'],
    ['New', 'Flamingo and Eagle chickens.'],
    ['Better', 'Friends are added by name alone. Every name exists only once.'],
    ['Better', 'The online server can run free of charge on Cloudflare, set up with a double click.'],
  ] },
  { v: '1.5.0', date: '28 December 2026', name: 'Flock Together', list: [
    ['New', 'Accounts. Sign in with e-mail or Google, and your progress follows you to other computers. Needs the online server.'],
    ['New', 'Friends. Add people by name and number, see who is online and what they play, or block somebody.'],
    ['New', 'Private lobbies for up to ten. Invite friends, pick the mode and map, play together or against each other. Bots take the free places.'],
    ['Fixed', 'No Man\'s Land has its flags in Capture the Flag.'],
    ['Fixed', 'The stands and the crowd in Feather Bowl are solid. You can stand on them, and they stop bullets.'],
    ['Better', 'Bots share out attack and defence evenly in Capture the Flag, so neither side has it easier.'],
  ] },
  { v: '1.4.1', date: '28 December 2026', name: 'Lights On', list: [
    ['Fixed', 'On Windows the maps, chickens and guns could not be drawn at all, which left everything white and could crash the graphics driver. Two mistakes in the light and plant shaders caused it.'],
    ['Fixed', 'Grass and plants show up on Windows.'],
    ['Better', 'Shaders are built much faster, so the game loads with less work for the processor.'],
  ] },
  { v: '1.4.0', date: '27 December 2026', name: 'Clear Skies', list: [
    ['New', 'Dragon: Ancient Wyrm takes the place of Low Resolution. If you owned that one, the dragon is already in your locker.'],
    ['New', 'The game updates itself, and this window tells you what changed.'],
    ['New', 'Picture check. The game looks at its own picture, and repairs it when the graphics driver draws everything white. You can run it yourself under Settings, Video.'],
    ['Fixed', 'The pictures in the locker no longer flash when you click a chicken.'],
    ['Fixed', 'No more flat picture behind the turning chicken in the shop and in Ranked.'],
  ] },
  { v: '1.3.0', date: '27 December 2026', name: 'Smooth Feathers', list: [
    ['Better', 'A much lighter menu that runs at 60 frames a second.'],
    ['Better', 'Party Animal is a proper chicken with a balloon skin, and most birds lost their eyebrows.'],
    ['Fixed', 'When the browser refuses 3D graphics, the game says exactly why.'],
  ] },
  { v: '1.2.0', date: '26 December 2026', name: 'Fresh Paint', list: [
    ['New', 'Cartoon, Wooden and Parrot chickens, Static Force, and one-word titles.'],
    ['Better', 'Faster loading, and far less work for the processor.'],
    ['Fixed', 'Unlimited reserve ammo in Naval Warfare, and the spectator camera stays on the bird you picked.'],
  ] },
];
export const VERSION = UPDATES[0].v;
/** 1 when a is newer than b. */
export const newer = (a, b) => { const A = String(a).split('.').map(Number), B = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) > (B[i] || 0) ? 1 : 0; return 0; };
