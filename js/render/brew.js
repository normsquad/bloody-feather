// One line for every shader the game needs. Compiling them all at once used every core of the processor for many seconds and
// could stop the whole computer, so they are built a few at a time: two while the loading picture is up, one after that.
import { THREE } from './shared.js';
const DOT = new THREE.BufferGeometry(); DOT.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); DOT.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
const nap = ms => new Promise(r => setTimeout(r, ms));

/** Build what a scene needs and wait until the driver has finished. A material thrown away in the meantime counts as finished: three's own
 *  wait never ends then, and everything behind it in the line would wait forever. */
export const built = (r, sc, cam, to = null) => { const L = new Set(r.compile(sc, cam, to)); return new Promise(ok => { const look = () => { for (const m of L) { const p = r.properties.get(m).currentProgram; if (!p || p.isReady()) L.delete(m); } if (L.size) setTimeout(look, 10); else ok(sc); }; if (r.extensions.get('KHR_parallel_shader_compile')) look(); else setTimeout(look, 10); }); };

export class Brew {
  constructor(P) { this.P = P; this.kept = new Map(); this.wip = new Map(); this.line = []; this.busy = 0; this.wide = 2; this.rest = 0; }
  has(k) { return this.kept.has(k); }
  /** Have a shader built. make() gives a material that uses it; it is kept, so the finished program stays on the graphics chip. */
  need(k, make, geo = DOT, first = false) {
    if (this.kept.has(k)) return Promise.resolve(); const old = this.wip.get(k); if (old) { if (first) { const i = this.line.indexOf(old); if (i > 0) { this.line.splice(i, 1); this.line.unshift(old); } } return old.p; }
    const j = { k, make, geo }; j.p = new Promise(r => { j.done = r; }); this.wip.set(k, j); first ? this.line.unshift(j) : this.line.push(j); this._go(); return j.p;
  }
  /** True when it is ready. If not, it joins the line and is ready a moment later. */
  ask(k, make, geo, first) { if (this.kept.has(k)) return true; if (!this.wip.has(k) || first) this.need(k, make, geo, first); return false; }
  _go() { while (this.busy < this.wide && this.line.length) { this.busy++; this._one(this.line.shift()).finally(() => { this.busy--; this._go(); }); } }
  async _one(j) {
    let m = null; try { m = j.make(); const q = new THREE.Mesh(j.geo, m), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q); await built(this.P.r, sc, this.P.cam); this.P.prime(sc); } catch (e) { console.warn('shader', j.k, e); }
    this.kept.set(j.k, m); this.wip.delete(j.k); if (this.rest) await nap(this.rest); j.done();
  }
  /** Every material in these scenes, each different program once. */
  all(scenes, extra = []) {
    const L = [...extra], jobs = []; for (const s of scenes) s.traverse(o => { if (o.material) L.push(...(Array.isArray(o.material) ? o.material : [o.material])); }); const seen = new Set();
    for (const m of L) { if (!m.fragmentShader) continue; const k = 'src:' + m.vertexShader + m.fragmentShader + JSON.stringify(m.defines || {}); if (seen.has(k)) continue; seen.add(k); jobs.push(this.need(k, () => m)); } return Promise.all(jobs);
  }
}
