// Builds chicken bodies off the main thread, so a new skin walking into view never stops the game.
import { buildChicken } from './chicken.js';
onmessage = e => { const [id, lod] = e.data; try { const g = buildChicken(id, lod), a = {}, T = []; for (const k in g.attributes) { const q = g.attributes[k]; a[k] = [q.array, q.itemSize, q.normalized]; T.push(q.array.buffer); } T.push(g.index.array.buffer); postMessage([id, lod, a, g.index.array], T); } catch (x) { postMessage([id, lod, null, String(x)]); } };
