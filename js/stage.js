// Loads everything a match needs and puts it on screen: downloads, arena, collision, textures, sky and lighting.
import { Pipeline } from './render/pipeline.js';
import { THREE, G } from './render/shared.js';
import { makeSky, makeWorld } from './render/world.js';
import { makeSurfaces, SURF_FILES } from './render/surfaces.js';
import { makeDecals } from './render/decals.js';
import { parseModels } from './render/models.js';
import { Probes } from './render/probes.js';
import { buildMap, settle, split } from './world/maps/index.js';
import { MAPS, STUDIO_ENV, WATER_Y } from './world/env.js';
import { BVH } from './world/bvh.js';
import { Nav } from './world/nav.js';
import { ATLAS } from './world/lightconst.js';
import { SIZES } from './world/sizes.js';

const BASE = new URL('../', import.meta.url).href, tick = () => new Promise(r => setTimeout(r, 0));

async function pull(url, add) {
  let last; for (let go = 0; go < 3; go++) { let got = 0; try { const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status); if (!r.body) return new Uint8Array(await r.arrayBuffer()); const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; add(value.length); } const o = new Uint8Array(got); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; } catch (e) { last = e; add(-got); await new Promise(r => setTimeout(r, 500 * (go + 1))); } } throw last;
}
export const unpack = async b => { const j = JSON.parse(new TextDecoder().decode(b)), s = atob(j.data), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return j.gz ? new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : o.buffer; };
const parts = id => ['nav', 'probes', 'light'].map(k => 'assets/maps/' + id + '.' + k + (k === 'light' ? '.webp' : '.json'));

export class Stage {
  /** onStep(fraction, words) reports real progress. */
  static async load(canvas, quality, sw, mapId, onStep) {
    const S = new Stage(), P = S.P = new Pipeline(canvas); P.setQuality(quality, sw); S.id = null; S.cache = new Map(); S.queue = Promise.resolve();
    const all = ['assets/models.json', ...parts(mapId), ...SURF_FILES], total = all.reduce((a, f) => a + (SIZES[f] || 0), 0); let got = 0; const add = n => { got += n; onStep(Math.min(.7, got / total * .7), 'Downloading'); };
    const files = S._files(mapId, add), surf = S._paint(f => add(SIZES[f] || 0)), mb = await pull(BASE + all[0], add); await files;
    onStep(.72, 'Unpacking weapons'); await tick(); parseModels(await unpack(mb));
    onStep(.78, 'Painting surfaces'); await tick(); P.studio = makeSky(P.r, 128, STUDIO_ENV); await surf;
    onStep(.84, 'Raising the arena'); await tick(); await S.go(mapId); return S;
  }
  _files(id, add = () => {}) { let f = this.cache.get(id); if (!f) { f = Promise.all(parts(id).map(u => pull(BASE + u, add))); this.cache.set(id, f); f.catch(() => this.cache.delete(id)); } return f; }
  /** Swap to another arena. onStep(fraction) is optional. */
  go(id, onStep) { return this.queue = this.queue.catch(() => {}).then(() => this._go(id, onStep)); }
  async _go(id, onStep) {
    if (!MAPS[id]) id = 'canal'; if (this.id === id) return this; const env = MAPS[id], P = this.P, total = parts(id).reduce((a, f) => a + (SIZES[f] || 1), 0); let got = 0; const [nb, pb, lb] = await this._files(id, n => { got += n; if (onStep) onStep(Math.min(.8, got / total * .8)); }); if (onStep) { onStep(.85); await tick(); }
    const url = URL.createObjectURL(new Blob([lb], { type: 'image/webp' })), im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url); const map = buildMap(id, ATLAS); if (onStep) { onStep(.93); await tick(); } const cut = env.sea && env.sea.fleet ? split(map) : null, hull = cut ? new BVH(cut.ship.tris, cut.ship.mat) : null, bvh = cut ? new BVH(cut.rocks.tris, cut.rocks.mat) : new BVH(map.tris, map.triMat); settle(map, hull || bvh); const nav = new Nav(await unpack(nb)), probes = new Probes(await unpack(pb), env.probes);
    const t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; if (this.decals) this.decals.tex.dispose(); this.decals = makeDecals(P.r, new Set(map.M.charts.map(c => c.decal).filter(Boolean))); G.uDecal.value = this.decals.tex; const W = makeWorld(map, this.decals, env, hull || bvh, probes);
    if (G.uLM.value) G.uLM.value.dispose(); G.uLM.value = t; if (this.W) this.W.dispose(); this.W = W; P.cull = W.cull; P.pond = null; if (env.mirror !== undefined && map.pools) { P.pond = new THREE.Box3(); for (const q of map.pools) if (q.kind !== 'lava' && Math.abs(q.y - env.mirror) < .02) P.pond.union(new THREE.Box3(new THREE.Vector3(q.x0, q.y, q.z0), new THREE.Vector3(q.x1, q.y + .1, q.z1))); } P.scene.add(W.group); P.statics.add(W.caster); P.setArena(env); if (G.uSky.value) G.uSky.value.rt.dispose(); G.uSky.value = makeSky(P.r, P.q.sky, env);
    map.M = null; map.tris = map.triMat = map.cards = map.seats = null; this.id = id; this.env = env; this.map = map; this.bvh = bvh; this.nav = nav; this.probes = probes; for (const k of [...this.cache.keys()]) if (k !== id) this.cache.delete(k);
    this.world = { id, env, water: !!env.water, fleet: hull ? { bvh: hull, nav } : null, fell: env.fell, edge: env.edge || 0, deep: env.floor !== undefined ? env.floor : hull ? -40 : env.sea ? env.sea.y + 1.5 : (env.low || 0) - 12, bvh, bounds: env.bounds, height: map.height, spawns: map.spawns, ffa: map.ffa, flags: map.flags, pads: map.pads, probes, fires: map.fires || [], perch: map.perch || null, nav, gates: map.gates, hold: map.hold, horde: map.horde, core: map.core, corn: map.corn, hide: map.hide || null, panes: map.panes || null, noises: map.noises || null, grav: env.grav || 1, lava: (map.pools || []).filter(q => q.kind === 'lava'), pools: map.pools && map.pools.some(q => q.kind !== 'lava') ? map.pools.filter(q => q.kind !== 'lava') : env.water ? [{ x0: -5.35, x1: 5.35, z0: -29, z1: 29, y: WATER_Y }] : null }; if (onStep) onStep(1); return this;
  }
  async _paint(onOne) { const P = this.P, k = P.q.surf + ':' + P.q.sky, n = P.q.surf; if (k === this.pk) return; this.pk = k; if (this.pn !== n) { this.pn = n; const s = await makeSurfaces(P.r, n, onOne); if (this.pn !== n) { s.dispose(); return; } if (this.surf) this.surf.dispose(); this.surf = s; G.uA.value = s.a; G.uB.value = s.b; } if (this.env && k === this.pk) { G.uSky.value.rt.dispose(); G.uSky.value = makeSky(P.r, P.q.sky, this.env); } }
  /** soft: change only what is cheap to change in the middle of a match; textures and sky keep their size. */
  quality(name, sw, soft) { this.P.setQuality(name, sw); if (!soft) this._paint().catch(e => { this.pk = this.pn = null; console.warn(e); }); }
}
