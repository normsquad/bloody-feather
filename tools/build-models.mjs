// Builds assets/models.json from the shapes in tools/models.   node tools/build-models.mjs
import { save, sizes } from './b64.mjs';
import { GUNS as FIRST } from './models/guns.mjs';
import { GUNS2, TONES } from './models/guns2.mjs';
import { GUNS3, TONES3 } from './models/guns3.mjs';
import { MODS3D, mounts } from './models/mods.mjs';
import { occlusion, pack } from './models/pack.mjs';
const FIRST_TONES = { warden: [[.40, .41, .43], [.05, .05, .05]], raptor: [[.42, .43, .46], [.050, .052, .058]], hornet: [[.40, .42, .46], [.052, .054, .060]], mauler: [[.36, .37, .40], [.05, .05, .05]], longbow: [[.52, .54, .42], [.058, .062, .046]], bulwark: [[.44, .45, .42], [.060, .062, .056]], striker: [[.38, .39, .42], [.050, .051, .055]], judge: [[1, 1, 1.02], [.05, .05, .05]] };
const GUNS = { ...FIRST, ...GUNS2, ...GUNS3 }, all = [], t = Date.now();
for (const n in GUNS) { const kit = GUNS[n](); mounts(n, kit); occlusion(kit); kit.meta.tone = TONES[n] || TONES3[n] || FIRST_TONES[n] || [[.5, .51, .54], [.056, .058, .064]]; all.push({ name: n, kit }); console.log(n.padEnd(9), 'verts', kit.v.length, 'tris', kit.i.lo.length / 3, '+', kit.i.hi.length / 3, 'detail'); }
for (const n in MODS3D) { const kit = MODS3D[n](); for (const v of kit.v) v.g &= 7; occlusion(kit); all.push({ name: 'x:' + n, kit }); console.log('mod', n.padEnd(7), 'verts', kit.v.length); }
const b = pack(all); save('models', b); sizes(); console.log((b.length / 1024).toFixed(0) + ' KB', Date.now() - t, 'ms');
