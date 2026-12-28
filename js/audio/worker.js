// Computes every sound off the main thread and hands each one over as soon as it is ready, interface sounds first.
import { SOUNDS, SR, impulse } from './synth.js';
import { LOOPS } from './music.js';
const first = ['ui', 'hover', 'back', 'open', 'no', 'equip', 'coin', 'coins', 'claim', 'tick', 'buy', 'got0', 'got1', 'got2', 'got3', 'got4'], names = [...first, ...Object.keys(SOUNDS).filter(k => !first.includes(k))], send = (k, o) => postMessage([k, o.l, o.r || null, o.sr], [o.l.buffer, ...(o.r ? [o.r.buffer] : [])]);
for (const k of names.slice(0, 40)) send(k, { l: SOUNDS[k](), sr: SR });
for (const [k, a] of [['ir_out', [1.5, .34, .55]], ['ir_in', [1.1, .24, .75]]]) { const [l, r] = impulse(...a); send(k, { l, r, sr: SR }); }
send('air', LOOPS.air()); send('heart', LOOPS.heart()); send('music', LOOPS.music());
for (const k of names.slice(40)) send(k, { l: SOUNDS[k](), sr: SR });
for (const k of ['jetroar', 'jetwhine', 'jetwind', 'jetburn', 'jetext', 'mslloop', 'under', 'water', 'front', 'gale']) send(k, LOOPS[k]()); postMessage(['done']);
// later: whatever the arena that is being loaded asks for
onmessage = async e => { const { WILD, WILD_LOOPS } = await import('./wild.js'); for (const k of e.data) { if (WILD[k]) send(k, { l: WILD[k](), sr: SR }); else if (WILD_LOOPS[k]) send(k, WILD_LOOPS[k]()); } };
