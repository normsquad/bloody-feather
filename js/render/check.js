// The game looks at its own picture. Some graphics drivers get one step of the drawing wrong (blurred sky, textures made on the chip,
// glow...) and everything turns white or black. Each step is measured here against what it must be, and a broken one is swapped for a
// version that does not rely on the driver. The report says what was found.
import { THREE, G, shader, FSV, TRI } from './shared.js';
import { HEAD } from './glsl.js';
import { LAYERS, SURF_FILES } from './surfaces.js';
import { STUDIO_ENV } from '../world/env.js';

const KEY = 'voltslide.check', BASE = new URL('../../', import.meta.url).href;
let scene = null, cam = null, quad = null, small = null, mats = {};
/** Run a little piece of GLSL for W x H points and read the answers back. out = c/(1+c), so 0..endless fits into a byte; blue 1 alone marks a broken number. */
function ask(P, key, src, uniforms, W, H) {
  if (!scene) { scene = new THREE.Scene(); cam = new THREE.Camera(); quad = new THREE.Mesh(TRI); quad.frustumCulled = false; scene.add(quad); }
  const m = mats[key] || (mats[key] = shader(FSV, HEAD + 'in vec2 vUv; layout(location=0) out vec4 o;' + src.replace('RET', 'o = odd(c) ? vec4(0.0, 0.0, 0.0, 0.0) : vec4(max(c, 0.0)/(1.0 + max(c, 0.0)), 1.0);'), { depthTest: false, depthWrite: false, uniforms: Object.fromEntries(Object.keys(uniforms).map(k => [k, { value: null }])) }));
  for (const k in uniforms) m.uniforms[k].value = uniforms[k]; quad.material = m; const r = P.r, old = r.getRenderTarget(); if (!small || small.width !== W || small.height !== H) { if (small) small.dispose(); small = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  r.setRenderTarget(small); r.setClearColor(0, 0); r.clear(true, false, false); r.render(scene, cam); const d = new Uint8Array(W * H * 4); r.readRenderTargetPixels(small, 0, 0, W, H, d); r.setRenderTarget(old);
  const L = []; for (let i = 0; i < d.length; i += 4) L.push(d[i + 3] < 128 ? null : [0, 1, 2].map(k => { const v = Math.min(d[i + k], 254) / 255; return v / (1 - v); })); return L;
}
const lum = c => (c[0] + c[1] + c[2]) / 3, mean = L => { const g = L.filter(Boolean); return g.length ? g.reduce((a, c) => a + lum(c), 0) / g.length : NaN; }, n2 = v => Number.isFinite(v) ? +v.toFixed(3) : 'none';

// ---------------------------------------------------------------------------------------------------------------- the sky
const DIR = 'float a = vUv.x*6.2831853, y = vUv.y*1.8 - 0.9; vec3 d = vec3(cos(a)*sqrt(1.0 - y*y), y, sin(a)*sqrt(1.0 - y*y));';
function skyOk(P, tex, env) {
  const k = env.sky, top = Math.max(...['zen', 'hor', 'gnd', 'lit', 'dark'].flatMap(q => k[q])) + Math.max(...k.glow), lod = l => ask(P, 'sky', 'uniform samplerCube uT; uniform float uL; void main(){ ' + DIR + ' vec3 c = textureLod(uT, d, uL).rgb; RET }', { uT: tex, uL: l }, 16, 8);
  const A = [0, 2, 4, 6].map(lod), M = A.map(mean), bad = A.some(L => L.some(c => !c || lum(c) > top * 1.3 + .5)), off = M.some(m => !(m > M[0] * .25 && m < M[0] * 4 + .02)); return { ok: !bad && !off && M[0] > 1e-3, m: M.map(n2) };
}
/** The same sky without clouds, worked out by the processor, blurred levels included. */
export function plainSky(env) {
  const N = 64, k = env.sky, F = [(x, y) => [1, -y, -x], (x, y) => [-1, -y, x], (x, y) => [x, 1, y], (x, y) => [x, -1, -y], (x, y) => [x, -y, 1], (x, y) => [-x, -y, -1]], at = d => { const l = Math.hypot(...d), y = d[1] / l, g = Math.max(0, (d[0] * env.sun[0] + d[1] * env.sun[1] + d[2] * env.sun[2]) / l), t = Math.max(y, 0) ** .55, s = g ** k.gp * .5, w = y < 0 ? Math.min(1, -y / .12) : 0, u = w * w * (3 - 2 * w); return [0, 1, 2].map(i => (k.hor[i] + (k.zen[i] - k.hor[i]) * t + k.glow[i] * s) * (1 - u) + k.gnd[i] * u); };
  let faces = F.map(f => { const o = new Float32Array(N * N * 3); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) o.set(at(f((i + .5) / N * 2 - 1, (j + .5) / N * 2 - 1)), (j * N + i) * 3); return o; });
  const half = (o, n) => { const d = new Uint16Array(n * n * 4); for (let i = 0; i < n * n; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = THREE.DataUtils.toHalfFloat(o[i * 3 + c]); d[i * 4 + 3] = 15360; } return new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); };
  const t = new THREE.CubeTexture(faces.map(o => half(o, N))); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  for (let n = N >> 1; n >= 1; n >>= 1) { faces = faces.map(o => { const q = new Float32Array(n * n * 3), w = n * 2; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const p = (j * 2 * w + i * 2) * 3 + c; q[(j * n + i) * 3 + c] = (o[p] + o[p + 3] + o[p + w * 3] + o[p + w * 3 + 3]) / 4; } return q; }); t.mipmaps.push({ image: faces.map(o => half(o, n)) }); }
  t.needsUpdate = true; t.rt = { dispose() { t.dispose(); } }; return t;
}

// ----------------------------------------------------------------------------------------------------------- wall textures
function surfOk(P, t) {
  const f = l => ask(P, 'surf', 'uniform sampler2DArray uT; uniform float uL; void main(){ vec3 c = textureLod(uT, vec3(vUv.y*0.7 + 0.13, fract(vUv.y*3.7), floor(vUv.x*' + LAYERS + '.0)), uL).rgb; RET }', { uT: t, uL: l }, LAYERS, 4), A = [f(0), f(6)], w = A.map(L => L.filter(c => c && lum(c) > .94).length / L.length), z = A.map(L => L.filter(c => !c || lum(c) < .004).length / L.length); return { ok: Math.max(...w, ...z) < .8, m: A.map(L => n2(mean(L))) };
}
/** Wall textures put together by the processor. */
async function plainSurf() {
  const N = 256, cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }), a = new Uint8Array(N * N * 4 * LAYERS), b = new Uint8Array(N * N * 4 * LAYERS).fill(255), get = async (u, w) => { const im = new Image(); im.src = BASE + u; await im.decode(); cv.width = cv.height = w; x.drawImage(im, 0, 0, w, w); return x.getImageData(0, 0, w, w).data; };
  for (let i = 0; i < LAYERS; i++) { const c = await get(SURF_FILES[i * 2], N), d = await get(SURF_FILES[i * 2 + 1], N * 2), o = i * N * N * 4; for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const p = (j * N + k) * 4, q = (dx, dy) => d[((j + dy * N) * N * 2 + k + dx * N) * 4]; a[o + p] = c[p]; a[o + p + 1] = c[p + 1]; a[o + p + 2] = c[p + 2]; a[o + p + 3] = q(1, 1); b[o + p] = q(0, 0); b[o + p + 1] = q(1, 0); b[o + p + 2] = q(0, 1); } }
  const T = [a, b].map(d => { const t = new THREE.DataArrayTexture(d, N, N, LAYERS); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t; }); return { a: T[0], b: T[1], dispose() { for (const t of T) t.dispose(); } };
}

// -------------------------------------------------------------------------------------------------------- the whole picture
const share = L => { const g = L.length; return { white: L.filter(c => c && Math.min(...c) >= .955).length / g, black: L.filter(c => !c || Math.max(...c) < .004).length / g }; };
/** The finished frame, read straight from the screen. */
function screen(P) {
  P.render(0); const g = P.r.getContext(), W = g.drawingBufferWidth, H = g.drawingBufferHeight, d = new Uint8Array(W * 4), L = []; g.bindFramebuffer(g.FRAMEBUFFER, null); P.r.state.reset(); for (let j = 1; j < 10; j++) { g.readPixels(0, Math.floor(H * j / 10), W, 1, g.RGBA, g.UNSIGNED_BYTE, d); for (let i = 0; i < 32; i++) { const p = Math.floor((i + .5) / 32 * W) * 4; L.push([d[p] / 255, d[p + 1] / 255, d[p + 2] / 255]); } } return share(L);
}
/** The same before glow and colour grading: how much is so bright that it can only come out white. */
const inside = P => { const L = ask(P, 'hdr', 'uniform sampler2D uT; void main(){ vec3 c = textureLod(uT, vUv, 0.0).rgb*0.1; RET }', { uT: P.hdr.texture }, 32, 18); return { m: n2(mean(L) * 10), hot: L.filter(c => c && Math.min(...c) > .8).length / L.length, dead: L.filter(c => !c).length / L.length }; };
const bad = s => s.white > .9 || s.black > .97;

export class Check {
  constructor(stage) { this.S = stage; this.fixed = new Set(); this.last = ''; try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.gpu === this.gpu()) for (const f of o.fixed) this.fixed.add(f); } catch { /* private window */ } }
  gpu() { if (this.g) return this.g; try { const g = this.S.P.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); this.g = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch { this.g = 'unknown'; } return this.g; }
  _apply(f) { const P = this.S.P; if (f === 'lean') P.lean = true; else if (f === 'final') P.bare = true; else if (f === 'simple') G.uSafe.value = 1; if (f === 'lean') { P.setQuality(P.name, {}); } this.fixed.add(f); }
  _drop(f) { const P = this.S.P; this.fixed.delete(f); if (f === 'lean') { P.lean = false; P.setQuality(P.name, {}); } else if (f === 'simple') G.uSafe.value = 0; }
  /** What was needed last time is needed again. Before anything is measured. */
  again() { for (const f of this.fixed) this._apply(f); }
  _sky() { const S = this.S, out = []; for (const [n, t, env, put] of [['studio light', S.P.studio, STUDIO_ENV, q => { S.P.studio = q; }], ['sky', G.uSky.value, S.env, q => { G.uSky.value = q; }]]) { if (t.plain) { out.push(n + ' replaced'); continue; } const r = skyOk(S.P, t, env); out.push(`${n} ${r.ok ? 'ok' : 'WRONG'} [${r.m}]`); if (!r.ok || this.fixed.has('sky')) { const q = plainSky(env); q.plain = true; put(q); if (t.rt) t.rt.dispose(); this.fixed.add('sky'); } } return out; }
  async _surf() { const S = this.S; if (S.surf.plain) return ['wall textures replaced']; const A = [surfOk(S.P, G.uA.value), surfOk(S.P, G.uB.value)], ok = A.every(r => r.ok), out = [`wall textures ${ok ? 'ok' : 'WRONG'} [${A.map(r => r.m)}]`]; if (!ok || this.fixed.has('surf')) { const s = await plainSurf(); s.plain = true; S.surf.dispose(); S.surf = s; G.uA.value = s.a; G.uB.value = s.b; this.fixed.add('surf'); } return out; }
  /** Look at everything. quick: only the finished frame and the sky. Returns { ok, healed, text }. */
  async run(quick) {
    const S = this.S, P = S.P; if (P.lost || this.busy || !P.hdr) return { ok: true, healed: [] }; this.busy = true; const was = new Set(this.fixed), log = []; let s;
    try {
      log.push(...this._sky()); if (!quick) log.push(...await this._surf()); s = screen(P); const w = inside(P), say = q => `white ${Math.round(q.white * 100)}% black ${Math.round(q.black * 100)}%`; log.push(`frame ${bad(s) ? 'WRONG' : 'ok'} ${say(s)}, light ${w.m}, too bright ${Math.round(w.hot * 100)}%, broken ${Math.round(w.dead * 100)}%`);
      if (bad(s) && quick) log.push(...await this._surf());
      for (const f of ['lean', 'simple', 'final']) { if (!bad(s)) break; if (this.fixed.has(f)) continue; this._apply(f); s = screen(P); log.push(`with ${f}: ${say(s)}`); }
      if (!bad(s)) for (const f of ['simple', 'lean']) { if (was.has(f) || !this.fixed.has(f)) continue; this._drop(f); const q = screen(P); if (bad(q)) this._apply(f); else { s = q; log.push(`fine without ${f}`); } } /* keep only what helped */
    } catch (e) { log.push('check failed: ' + (e && e.message)); s = s || { white: 0, black: 0 }; } this.busy = false;
    const healed = [...this.fixed].filter(f => !was.has(f)); try { localStorage.setItem(KEY, JSON.stringify({ gpu: this.gpu(), fixed: [...this.fixed] })); } catch { /* private window */ }
    this.last = [`Bloody Feather picture check`, `graphics: ${this.gpu()}`, `arena: ${S.id}, quality: ${P.name}, ${P.w}x${P.h}`, ...log, `shader errors: ${P.errs.length ? P.errs.length + '\n' + P.errs.slice(0, 3).join('\n') : 'none'}`, `replaced: ${[...this.fixed].join(', ') || 'nothing'}`, navigator.userAgent].join('\n'); if (healed.length || bad(s)) console.warn(this.last); return { ok: !bad(s), healed, text: this.last };
  }
  /** Settings: the plainest way of drawing, on or off. */
  simple(on) { this.fixed.clear(); const P = this.S.P; P.lean = P.bare = on; G.uSafe.value = on ? 1 : 0; if (on) for (const f of ['lean', 'simple', 'final']) this.fixed.add(f); P.setQuality(P.name, {}); try { localStorage.setItem(KEY, JSON.stringify({ gpu: this.gpu(), fixed: [...this.fixed] })); } catch { /* private window */ } }
}
