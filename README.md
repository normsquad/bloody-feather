# Bloody Feather

A gritty first-person shooter for the browser in which everybody is an armed chicken. Ten-player matches on eighteen maps, five big battles (Aerial Assault, Naval Warfare, Infection, Conquer and Empire) and a ranked ladder from Bronze to APEX. People and bots play together in all of them.
Three.js draws it. Everything else (rules, bots, sounds, music, guns, finishes, chickens, maps) is in this folder. Nothing needs installing except Node.

## Play on your own computer

**Windows**

1. Right-click the ZIP and choose **Extract All**. (Opening it without extracting does not work.)
2. Open the new `bloody-feather` folder and double-click **start-windows**.
3. The first time, it may ask for Node.js, a free program. It opens the download page. Take the LTS version, install it, then double-click **start-windows** again.
4. The game opens in your browser. Keep the black window open while you play.

If Windows shows "Windows protected your PC", choose **More info**, then **Run anyway**. That appears for any small file that is not signed by a company.

**Mac**

1. Double-click the ZIP to unpack it.
2. Install Node.js (LTS) from https://nodejs.org/en/download
3. Double-click **start-mac.command**. If the Mac refuses, open System Settings, Privacy & Security, scroll down and choose **Open Anyway**.

**Any computer, by hand**

```bash
node server.mjs
```

Run that inside this folder, then open http://localhost:8080

The window also prints an address for other devices on the same Wi-Fi. Everyone who opens it can join the same matches.

## Controls

| Key | Does |
| --- | --- |
| W A S D, mouse | Move and look |
| Left / right mouse button | Fire / aim |
| Shift, C, Space | Sprint, slide, jump |
| R | Reload. Next to a dropped weapon: pick it up |
| 1 2 3, wheel | Change weapon |
| Q E F | Abilities |
| G | Throw or place your lethal |
| V, B, H, Tab | Melee, taunt, inspect, scoreboard |
| Space after dying | Back in at once (not in Duel 1v1) |

In a jet: the mouse steers, W and S set the throttle, Shift is the afterburner, left button fires the cannon, right button launches a missile, E ejects, Space opens the parachute.
On a ship: R takes the helm, a cannon, a powder keg or a rope, whichever you stand next to. At the helm W A S D sail the ship. At a cannon the mouse aims and the left button fires. R again, or Space, leaves either one.
Every key can be changed under Settings, Keys. PlayStation and Xbox controllers work as soon as you connect them and press a button, and their buttons can be changed too. Touch screens work.

## Modes and maps

| Mode | What happens |
| --- | --- |
| Team Deathmatch, Free For All, Capture the Flag, Kill Confirmed, Gun Game, Snipers Only, Duel 1v1 | The normal matches, on any of the eighteen land maps |
| Naval Warfare | Six ships in a storm with ten birds on each. Fire the cannons, board the others, sink them. Lose your ship and you cannot come back |
| Infection | Fifty-one birds hold a fort for five minutes against three zombie chickens whose bite turns you |
| Conquer | 31 a side. Take points A, B, C and D and hold them |
| Empire | A hundred chickens with spears, bows and horses in the desert, an emperor on each side, and three jets. The last army standing wins |
| Aerial Assault | Fifty jets over the trenches, then the last bird standing on the ground |

Every mode except Aerial Assault can be played with friends in a lobby, Ranked too. Bots fill the empty places. Friends in your lobby stand next to you on the main menu, where everybody readies up.

## Match Replay

The screen at the end of every match has MATCH REPLAY. It plays the whole match again, on any mode, including online ones.

| Key | Does |
| --- | --- |
| Space | Play or pause |
| Left, Right | Jump 5 seconds |
| Up, Down | Change the speed, from a quarter to eight times |
| J, L | Rewind, fast forward. Press again to go quicker |
| Q, E | Previous or next player |
| 1, 2, 3 | Follow, first person, free fly (W A S D, E up, Q down, Shift faster) |
| C | Start a clip, and C again to stop and save it as a video |
| H | Hide the controls |
| Esc | Leave |

A replay is kept until the next match starts. Clips are yours to keep.

Maps: Canal Yard, Sandstorm, Blackrock Foundry, Safehouse, Outpost Kilo, No Man's Land, Neon District, Harrow Farm, Halcyon Bravo, Serpent Falls (jungle), Lantern Garden (cherry blossoms), SSN Kraken (submarine), Aquila Station (space), Palm Paradise (resort), Feather Bowl (stadium) and The Big Kitchen. Naval Warfare has its own sea.

You can hide in the bushes: bots lose sight of you there. Windows break. On Aquila Station you jump higher and fall slower.

## Ranked

Bronze, Silver, Gold, Platinum, Diamond, Obsidian, Warlord and APEX, each in three steps: I, II and III. A step is 100 points.

- The bots play at the level of your rank.
- Winning brings the most points, and playing well adds a few. Losing costs points, but you never drop out of a rank you have reached.
- Leaving through the menu in the middle of a match costs points.
- The arena of each ranked mode changes every 15 minutes.
- Every step pays a weapon finish. Finishing a rank pays its chicken and its title.

## Put it on the internet

Copy the folder to any host that runs Node 18+ and allows WebSockets. The start command is `node server.mjs`. There is no build step.

| Setting | Meaning | Default |
| --- | --- | --- |
| `PORT` | Port to listen on | `8080` |
| `SCORES` | File that keeps the leaderboard | `scores.json` next to the server |
| `MAX_PLAYERS` | Most people connected at once | `200` |

Use an `https` address if you can: some browsers only allow gamepads there.
Some free hosts wipe their disk now and then, which resets the leaderboard. Player progress is kept in each player's browser.

Accounts, friends, lobbies, Google sign-in and mails are explained in `ONLINE.md`.

## Updates

The version and the list of changes are in `js/data/updates.js`. The list opens by itself the first time somebody runs a new version, and from "What's new" in the menu.

To publish a new version: add an entry at the top of that list, run `node tools/release.mjs`, then upload the folder. Open games notice it within two minutes and restart from the menu, never in the middle of a match.

Copies on other people's computers update themselves too, once they know where to look. Put the folder in a public GitHub repository and write its address in `update.json` before you share the ZIP:

```json
{ "from": "https://raw.githubusercontent.com/OWNER/REPO/main/" }
```

The Windows app knows this repository already (`UPDATES` in `desktop/main.cjs`): it opens, looks for a newer version a few seconds later, and restarts from the menu. Copies installed by Steam leave updating to Steam. The repository has to be **public**, because players' copies fetch the files without signing in. Changes to `desktop/` itself need a new download.

Whoever can change that repository can change the game, and the server that runs it, on every one of those computers. Protect the account.

## Desktop version and Steam

See `desktop/STEAM.md`.

## How online play works

- People who pick the same mode and map meet in the same match. A second match opens when the first is full.
- People meet only in a lobby: one player hosts it on the Friends page, invites friends or gives them the code, and starts the match. Everything else is played with bots.
- Each player's browser works out its own movement and hits, and one player's browser runs the bots. If that player leaves, another takes over.
- That keeps it quick and cheap to run, but a determined cheater could send false hits or edit their own save. It is made for friends, not for prizes.
- On the Claude page, visitors need more than view access to play online. View-only visitors play against bots.

## Change things

| To change | Edit |
| --- | --- |
| Damage, fire rate, recoil, prices | `js/data/weapons.js` |
| Abilities and perks | `js/data/abilities.js` |
| Grenades, mines and other lethals | `js/data/lethals.js`, and what they do in `js/game/gear.js` |
| Achievements | `js/data/feats.js` |
| Ranks, points and their rewards | `js/data/ranks.js` |
| Titles | `js/data/titles.js`, and their animation in `css/titles.css` |
| Match length, score to win, bot skill | `js/data/modes.js` |
| Gun mods: what they do and cost | `js/data/mods.js` |
| Names that are refused | `js/data/names.js` |
| What a replay remembers | `js/game/tape.js` |
| Battle pass, daily rewards, wheel, challenges, bundles | `js/data/rewards.js` |
| Finishes and crate odds | `js/data/skins.js`, and their patterns in `js/render/skins.js` and `skins2.js` |
| Stored pictures: surface textures and icons (redraw after changing a chicken, finish, gun or surface) | `node tools/build-pictures.mjs` writes `assets/surf`, `assets/icons` and `js/data/icons.js` |
| Chickens: colours and gear | `js/data/chickens.js` and `js/data/flock.js`, and their shape in `js/render/chicken.js` |
| Running, sliding and jumping | `js/game/movement.js` |
| Aerial Assault | `js/game/air.js` |
| Naval Warfare | `js/game/fleet.js`, and the ships in `js/world/ship.js` |
| Infection and Conquer | `js/game/rules.js` |
| Music | `js/audio` |
| Maps: light, sky, names | `js/world/env.js` |
| Maps: layout | `js/world/maps`, then `node tools/build-assets.mjs <map>` |
| Gun shapes | `tools/models`, then `node tools/build-models.mjs` |

Rebuilding a map's lighting needs `g++` and Python with Pillow.
`node tools/claude-page.mjs <empty folder>` collects the files for the version that lives on a Claude page.

## Credits

[three.js](https://threejs.org) (MIT licence) and the Archivo typeface (SIL Open Font License, see `assets/archivo.LICENSE.txt`).
All guns, characters, finishes, sounds, music and maps were made for this game.
