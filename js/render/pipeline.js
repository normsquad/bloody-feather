// The frame: shadows -> canal reflection -> HDR scene (MSAA) -> ambient occlusion -> bloom -> ACES tone mapping.
import { THREE, G, shader, setEnv, TRI, FSV } from './shared.js';
import { HEAD, NOISE, TONE } from './glsl.js';
import { STUDIO_ENV, WATER_Y, U } from '../world/env.js';
import { clamp } from '../util.js';

export const PRESETS = {
  low:    { scale: 0.70, msaa: 0, taps: 4,  dyn: 3,  shadowRes: 1024, dynRes: 1024, ssao: 0, bloom: 4, refl: 0,    detail: 0, surf: 256, sky: 256, dpr: 1, cap: .95 },
  medium: { scale: 0.85, msaa: 2, taps: 5,  dyn: 4,  shadowRes: 2048, dynRes: 1024, ssao: 6, bloom: 5, refl: 0.33, detail: 1, surf: 512, sky: 512, dpr: 1, cap: 1.6 },
  high:   { scale: 1.00, msaa: 2, taps: 8,  dyn: 6,  shadowRes: 2048, dynRes: 1024, ssao: 9, bloom: 6, refl: 0.5,  detail: 1, surf: 512, sky: 512, dpr: 1.25, cap: 2.3 },
  ultra:  { scale: 1.00, msaa: 4, taps: 18, dyn: 14, shadowRes: 4096, dynRes: 2048, ssao: 14, bloom: 6, refl: 0.75, detail: 1, surf: 512, sky: 512, dpr: 2, cap: 9 },
};

const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true };
const FLAT = { depthTest: false, depthWrite: false };

const PFR = new THREE.Frustum();
export class Pipeline {
  constructor(canvas) {
    THREE.ColorManagement.enabled = false;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.setPixelRatio(1);
    this.errs = []; r.debug.onShaderError = (g, p, vs, fs) => { const t = [g.getProgramInfoLog(p), g.getShaderInfoLog(vs), g.getShaderInfoLog(fs)].map(q => (q || '').trim()).filter(Boolean).join(' / ').slice(0, 400); this.errs.push(t); console.error('Shader: ' + t); };
    this.canvas = canvas; this.scene = new THREE.Scene(); this.casters = new THREE.Scene(); this.statics = new THREE.Scene();
    this.env = STUDIO_ENV; this.studio = null; this.cam = new THREE.PerspectiveCamera(80, 1, 0.05, 420); this.cam.layers.enable(1); this.rcam = new THREE.PerspectiveCamera(80, 1, 0.05, 260); this.rcam.matrixAutoUpdate = false;
    this.fx = { lines: 0, hurt: 0, low: 0, flash: 0, heal: 0, aberr: 0, dark: 0, blurUI: 0, sat: 1 };
    this.quad = new THREE.Mesh(TRI); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.q = null; this.far = 60; this.w = this.h = 0; this.rs = 1; this.time = 0; this._mats();
  }
  _mats() {
    const T = () => ({ value: null }), V2 = () => ({ value: new THREE.Vector2() }), fs = s => HEAD + 'in vec2 vUv; layout(location=0) out vec4 o;\n' + s;
    // horizon-style occlusion from the depth buffer; the weapon sits in the first 5% of depth and is skipped
    this.mAO = shader(FSV, fs(`uniform sampler2D uDepth; uniform mat4 uIP; uniform vec4 uPr; uniform vec2 uPx; uniform float uN; vec3 vp(vec2 uv){ float d = textureLod(uDepth, uv, 0.0).r; vec4 p = uIP*vec4(vec3(uv, d)*2.0-1.0, 1.0); return p.xyz/p.w; }
void main(){ vec2 e = uPx, u0 = (floor(gl_FragCoord.xy)*2.0 + 0.5)*e; /* centre of a full-size pixel, never the seam between two */ float d0 = textureLod(uDepth, u0, 0.0).r; if (d0 < 0.0501 || d0 > 0.99999) { o = vec4(1.0, 1.0, 0.0, 1.0); return; } vec3 P = vp(u0); vec3 l = P - vp(u0 - vec2(e.x,0)), r = vp(u0 + vec2(e.x,0)) - P, b = P - vp(u0 - vec2(0,e.y)), t = vp(u0 + vec2(0,e.y)) - P; vec3 dx = abs(l.z) < abs(r.z) ? l : r, dy = abs(b.z) < abs(t.z) ? b : t; vec3 N = normalize(cross(dx, dy));
  float R = 0.62, sr = clamp(uPr.x*R/-P.z, 3.0*e.x, 0.12), a0 = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))*6.2831853, s = 0.0; 
  for (int i = 0; i < 16; i++) { if (float(i) >= uN) break; float k = (float(i) + 0.6)/uN, a = a0 + float(i)*2.39996; vec2 q = (floor((u0 + vec2(cos(a), sin(a)*uPr.y)*sr*k)/e) + 0.5)*e; float dq = textureLod(uDepth, q, 0.0).r; if (dq >= 0.0501) { vec3 v = vp(q) - P; float vv = dot(v,v), vn = dot(v,N) - 0.012 + P.z*0.0006; float f = max(R*R - vv, 0.0); s += f*f*max(vn/(vv + 0.012), 0.0); } }
  float ao = max(0.0, 1.0 - s*2.6/(R*R*R*R)*0.28/uN*2.2); o = vec4(mix(ao, 1.0, smoothstep(40.0, 70.0, -P.z)), clamp(-P.z/100.0, 0.0, 1.0), 0.0, 1.0); }`), { ...FLAT, uniforms: { uDepth: T(), uIP: { value: new THREE.Matrix4() }, uPr: { value: new THREE.Vector4() }, uPx: V2(), uN: { value: 8 } } });
    this.mAOB = shader(FSV, fs(`uniform sampler2D uT; uniform vec2 uPx; void main(){ vec2 c = textureLod(uT, vUv, 0.0).rg; float s = 0.0, w = 0.0; for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 q = textureLod(uT, vUv + (vec2(x,y) + 0.5)*uPx, 0.0).rg; float k = exp(-abs(q.g - c.g)*900.0/(1.0 + c.g*60.0)) + 1e-3; s += q.r*k; w += k; } o = vec4(s/w, c.g, 0.0, 1.0); }`), { ...FLAT, uniforms: { uT: T(), uPx: V2() } });
    this.mBright = shader(FSV, fs(`uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1)*2.0 - 1.0; vec3 c = textureLod(uT, vUv + k*uPx, 0.0).rgb; c = odd(c) ? vec3(0.0) : clamp(c, 0.0, 60.0); float l = max(c.r, max(c.g, c.b)), g = 1.0/(1.0 + l*0.25); s += c*g*clamp((l - 2.3)/1.6, 0.0, 1.0); w += g; } o = vec4(s/w, 1.0); }`), { ...FLAT, uniforms: { uT: T(), uPx: V2() } });
    this.mDown = shader(FSV, fs(`uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 c = textureLod(uT, vUv, 0.0).rgb*4.0; for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1)*2.0 - 1.0; c += textureLod(uT, vUv + k*uPx, 0.0).rgb; } o = vec4(c/8.0, 1.0); }`), { ...FLAT, uniforms: { uT: T(), uPx: V2() } });
    this.mUp = shader(FSV, fs(`uniform sampler2D uT; uniform vec2 uPx; uniform float uK; void main(){ vec3 c = vec3(0.0); c += textureLod(uT, vUv + vec2(-2,0)*uPx, 0.0).rgb + textureLod(uT, vUv + vec2(2,0)*uPx, 0.0).rgb + textureLod(uT, vUv + vec2(0,2)*uPx, 0.0).rgb + textureLod(uT, vUv + vec2(0,-2)*uPx, 0.0).rgb; c += (textureLod(uT, vUv + vec2(-1,1)*uPx, 0.0).rgb + textureLod(uT, vUv + vec2(1,1)*uPx, 0.0).rgb + textureLod(uT, vUv + vec2(1,-1)*uPx, 0.0).rgb + textureLod(uT, vUv + vec2(-1,-1)*uPx, 0.0).rgb)*2.0; o = vec4(c/12.0*uK, 1.0); }`), { ...FLAT, ...ADD, uniforms: { uT: T(), uPx: V2(), uK: { value: 1 } } });
    this.mFinal = shader(FSV, HEAD + NOISE + TONE + `in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uT, uBloom, uAO; uniform vec4 uF, uF2; uniform vec3 uK; uniform float uTime; uniform vec2 uPx;
// white streaks racing in from the screen edge while sprinting, sliding or dashing
float streaks(vec2 p, float amt){ float r = length(p), a = atan(p.y, p.x)/6.2831853 + 0.5, s = 0.0; for (int k = 0; k < 2; k++) { float n = k == 0 ? 74.0 : 47.0, fr = floor(uTime*(k == 0 ? 17.0 : 12.0)), x = a*n, id = floor(x); vec3 h = hash33(vec3(id, fr, float(k)*9.0 + 2.0)); float on = step(1.0 - 0.16 - 0.30*amt, h.x), w = 0.07 + 0.17*h.y, st = mix(1.55, 0.62, sat(amt)*(0.35 + 0.65*h.z)); s = max(s, on*smoothstep(w, w*0.25, abs(fract(x) - 0.5)/max(r, 0.3))*smoothstep(st, st + 0.75, r)); } return s; }
void main(){ vec2 c = vUv - 0.5; float asp = uK.x; vec3 h; if (uF2.y > 0.001) { vec2 q = c*dot(c, c)*uF2.y*0.09; h = vec3(texture(uT, vUv - q).r, texture(uT, vUv).g, texture(uT, vUv + q).b); } else h = texture(uT, vUv).rgb; if (odd(h)) h = vec3(0.0);
  if (uK.y > 0.5) { float a = texture(uAO, vUv).r, l = dot(h, vec3(0.3,0.59,0.11)); h *= mix(1.0, a, 0.92 - 0.30*sat(l*0.35)); }
  h += texture(uBloom, vUv).rgb*uK.z; float v = dot(c, c); h *= 1.0 - 1.5*v*v - 0.30*v;
  vec3 g = grade(h); float l = dot(g, vec3(0.3,0.59,0.11)); vec2 p = c*vec2(asp, 1.0)*2.0/max(1.0, asp*0.62);
  if (uF.x > 0.004) { float s = streaks(p, uF.x)*sat(uF.x*1.3); g = mix(g, vec3(1.0), s*0.62); }
  float edge = smoothstep(0.10, 0.62, dot(c*vec2(1.0,1.15), c*vec2(1.0,1.15))*2.0); g = mix(g, vec3(0.80,0.03,0.05), sat(edge*uF.y)*0.72); g = mix(g, vec3(l)*vec3(1.05,0.82,0.80), uF.z*0.55); g = mix(g, vec3(0.45,0.0,0.03), edge*uF.z*(0.42 + 0.14*sin(uTime*7.0)));
  g = mix(g, vec3(0.35,1.0,0.55), edge*uF2.x*0.55); g = mix(g, vec3(1.0), uF.w); g *= 1.0 - uF2.z; g += (hash12(gl_FragCoord.xy + fract(uTime)*61.0) - 0.5)/255.0; g += (hash12(gl_FragCoord.xy*0.7 + fract(uTime*7.0)*97.0) - 0.5)*0.030*uLook.z*(1.0 - 0.6*l); o = vec4(g, 1.0); }`,
      { ...FLAT, uniforms: { uT: T(), uBloom: T(), uAO: T(), uF: { value: new THREE.Vector4() }, uF2: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector3() }, uPx: V2() } });
    const over = { ...FLAT, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    this.mPaste = shader(FSV, fs('uniform sampler2D uT; void main(){ o = texture(uT, vUv); }'), { ...over, uniforms: { uT: T() } });
    this.mShade = shader(FSV, fs('void main(){ float x = abs(vUv.x - 0.5)*2.0, y = 1.0 - vUv.y, h = mix(0.25, 0.86, sat((x - 0.28)/0.72)), v = y < 0.4 ? mix(0.5, 0.12, y/0.4) : mix(0.12, 0.86, (y - 0.4)/0.6), a = 1.0 - (1.0 - h)*(1.0 - v); o = vec4(vec3(6.0, 8.0, 10.0)/255.0*a, a); }'), over);
    this.mBare = shader(FSV, fs('uniform sampler2D uT; void main(){ vec3 c = texture(uT, vUv).rgb; if (odd(c)) c = vec3(0.0); c = max(c, 0.0); o = vec4(pow(c/(0.6 + c), vec3(0.4545)), 1.0); }'), { ...FLAT, uniforms: { uT: T() } });
    this.mCopy = shader(FSV, fs('uniform sampler2D uT; void main(){ o = texture(uT, vUv); }'), { ...FLAT, uniforms: { uT: T() } });
  }
  /** Light, fog and shadows for another arena. */
  setArena(env) { this.env = env; setEnv(env); this.staticDirty = true; this.cam.far = env.far || 420; }
  _pass(mat, target, clear) { this.quad.material = mat; this.r.setRenderTarget(target); if (clear) this.r.clear(true, false, false); this.r.render(this.qs, this.qc); }

  // ------------------------------------------------------------------ quality and size
  /** Apply a preset plus individual switches ({shadows, reflections, ssao, bloom, scale}). */
  setQuality(name, sw = {}) { G.uLevel.value = name === 'low' ? 0 : name === 'medium' ? 1 : 2;
    const p = { ...PRESETS[name] }; if (sw.shadows === false) p.taps = p.dyn = 0; if (sw.reflections === false) p.refl = 0; if (sw.ssao === false) p.ssao = 0; if (sw.bloom === false) p.bloom = 0; if (sw.scale) p.scale *= sw.scale;
    if (this.lean) { p.msaa = p.ssao = p.bloom = p.refl = 0; } const old = this.q; this.q = p; this.name = name; G.uDetail.value = p.detail;
    if (!old || old.shadowRes !== p.shadowRes || old.dynRes !== p.dynRes) this._shadowTargets();
    this.w = 0; this.resize();
  }
  _shadowTargets() {
    const mk = n => { const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(n, n, { depthTexture: d, format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); };
    for (const k of ['sRT', 'dRT']) if (this[k]) { this[k].depthTexture.dispose(); this[k].dispose(); }
    this.sRT = mk(this.q.shadowRes); this.dRT = mk(this.q.dynRes); G.uShadow.value = this.sRT.depthTexture; G.uShadow2.value = this.dRT.depthTexture; this.staticDirty = true;
    for (const t of [this.sRT, this.dRT]) { this.r.setRenderTarget(t); this.r.clear(true, true, false); } this.r.setRenderTarget(null);
  }
  resize() {
    const cw = this.canvas.clientWidth || 1, ch = this.canvas.clientHeight || 1, dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr), W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(ch * dpr)), s = Math.min(this.q.scale, Math.sqrt(this.q.cap * 1e6 / (W * H))) * this.rs * (this.calm ? .8 : 1), w = Math.max(2, Math.round(W * s)), h = Math.max(2, Math.round(H * s));
    if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.r.setSize(W, H, false); }
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this._free();
    const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.hdr = new THREE.WebGLRenderTarget(w, h, { ...half, depthBuffer: true, depthTexture: dt, samples: this.q.msaa });
    if (this.q.refl) this.refl = new THREE.WebGLRenderTarget(Math.max(2, Math.round(w * this.q.refl)), Math.max(2, Math.round(h * this.q.refl)), { ...half, depthBuffer: true });
    if (this.q.ssao) { const o = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGFormat, type: THREE.HalfFloatType }; this.ao1 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.ao2 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); }
    this.bl = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < Math.max(1, this.q.bloom) && a > 4 && b > 4; i++) { this.bl.push(new THREE.WebGLRenderTarget(a, b, half)); a >>= 1; b >>= 1; }
    G.uRefl.value = this.refl ? this.refl.texture : this.bl[0].texture; G.uRes.value.set(w, h);
  }
  _free() { this.rok = false; if (this.hdr) { this.hdr.depthTexture.dispose(); this.hdr.dispose(); } for (const k of ['refl', 'ao1', 'ao2']) { if (this[k]) this[k].dispose(); this[k] = null; } for (const t of this.bl || []) t.dispose(); }

  // ------------------------------------------------------------------ shadows
  _fit(cam, mat, cx, cy, cz, half, near, far) { cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = near; cam.far = far; const SUN = this.env.sun, D = this.far; cam.position.set(cx + SUN[0] * D, cy + SUN[1] * D, cz + SUN[2] * D); cam.up.set(0, 0, -1); cam.lookAt(cx, cy, cz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); }
  _staticShadow() {
    const c = this.scam || (this.scam = new THREE.OrthographicCamera()); const B = this.env.bounds || { x: 44, z: 29 }; this.far = Math.max(60, B.x * 1.6); let half = 0; this._fit(c, G.uShadowMat.value, 0, 2, 0, 1, 1, this.far * 2); const v = new THREE.Vector3();
    for (const x of [-B.x - 1, B.x + 1]) for (const y of [-2, 9.5]) for (const z of [-B.z - 1, B.z + 1]) { v.set(x, y, z).applyMatrix4(c.matrixWorldInverse); half = Math.max(half, Math.abs(v.x), Math.abs(v.y)); }
    this._fit(c, G.uShadowMat.value, 0, 2, 0, half + 0.5, 1, this.far * 2); this.sHalf = half + 0.5; const SN = this.env.sun, tan = Math.min(2.8, Math.hypot(SN[0], SN[2]) / SN[1]); /* a low sun needs more slack or flat ground shades itself */ this.sBias = Math.max(0.0011 * 120 / (this.far * 2) * Math.max(1, this.sHalf / 52), ((this.sHalf * 1.3 / this.sRT.width + 0.075) * tan + 0.03) / (this.far * 2)); this.r.setRenderTarget(this.sRT); this.r.clear(true, true, false); this.r.render(this.statics, c); this.staticDirty = false;
  }
  _dynShadow() {
    const c = this.dcam || (this.dcam = new THREE.OrthographicCamera()), H = 24, tx = 2 * H / this.q.dynRes, f = new THREE.Vector3(); this.cam.getWorldDirection(f); let x = this.cam.position.x + f.x * 13, y = clamp(this.cam.position.y, -2, 7), z = this.cam.position.z + f.z * 13;
    this._fit(c, G.uShadowMat2.value, x, y, z, H, this.far - 40, this.far + 40); f.set(0, 0, 0).applyMatrix4(c.matrixWorldInverse); const e = c.matrixWorld.elements, ox = f.x - Math.round(f.x / tx) * tx, oy = f.y - Math.round(f.y / tx) * tx; x += e[0] * ox + e[4] * oy; y += e[1] * ox + e[5] * oy; z += e[2] * ox + e[6] * oy; // snap so shadow edges do not crawl
    this._fit(c, G.uShadowMat2.value, x, y, z, H, this.far - 40, this.far + 40); this.r.setRenderTarget(this.dRT); this.r.clear(true, true, false); this.r.render(this.casters, c);
  }
  _reflect() {
    if (this.q.refl < .5 && this.rok && (this.rn = !this.rn)) return; this.rok = true; // on modest computers the mirror is redrawn every other frame
    const c = this.cam, m = this.rcam, y = this.env.wet ?? this.env.mirror ?? WATER_Y, e = c.matrixWorld.elements, b = new THREE.Matrix4(); // mirrored view that is still a proper rotation, so triangles keep their winding
    b.set(-e[0], e[4], e[8], e[12], e[1], -e[5], -e[9], 2 * y - e[13], -e[2], e[6], e[10], e[14], 0, 0, 0, 1); m.matrixWorld.copy(b); m.matrix.copy(b); m.matrixWorldInverse.copy(b).invert(); m.projectionMatrix.copy(c.projectionMatrix);
    // bend the near plane onto the water so nothing below it shows up in the mirror
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.02).applyMatrix4(m.matrixWorldInverse), q = new THREE.Vector4(), n = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = m.projectionMatrix.elements;
    q.set((Math.sign(n.x) + P[8]) / P[0], (Math.sign(n.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); n.multiplyScalar(2 / n.dot(q)); P[2] = n.x; P[6] = n.y; P[10] = n.z + 1; P[14] = n.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    G.uReflMat.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse); const cam = G.uCam.value.clone(); G.uCam.value.set(b.elements[12], b.elements[13], b.elements[14]); m.matrixWorldAutoUpdate = false;
    const d = G.uDetail.value, tex = G.uRefl.value, on = G.uReflOn.value; G.uRefl.value = this.bl[0].texture; G.uReflOn.value = 0; G.uDetail.value = 0; if (this.cull) this.cull(c.projectionMatrix, m.matrixWorldInverse); this.r.setRenderTarget(this.refl); this.r.clear(true, true, false); this.r.render(this.scene, m); G.uCam.value.copy(cam); G.uDetail.value = d; G.uRefl.value = tex; G.uReflOn.value = on;
  }

  // ------------------------------------------------------------------ one frame
  /** Draw something once into a single pixel: many drivers only finish a shader when it is first used, and that must not happen in the middle of a fight. */
  prime(sc) { const r = this.r, t = this.hdr; if (!t || this.lost) return; t.scissorTest = true; t.scissor.set(0, 0, 1, 1); r.setRenderTarget(t); r.render(sc, this.cam); t.scissorTest = false; t.scissor.set(0, 0, t.width, t.height); r.setRenderTarget(null); }
  render(dt) { if (this.lost) return; this.away = this.dirty = false; this._clock(true); this._render(dt); this._clock(false); }
  /** Show the last picture again without drawing the arena a second time. */
  again() { if (this.away) { this.render(0); return; } this.dirty = false; if (this.hdr && !this.lost) { if (this.bare) this.mBare.uniforms.uT.value = this.hdr.texture; this._pass(this.bare ? this.mBare : this.mFinal, null); } }
  /** Ask the graphics chip itself how long a frame takes it (not every browser tells). */
  _clock(on) { const g = this.r.getContext(); if (this.tx === undefined) this.tx = g.getExtension('EXT_disjoint_timer_query_webgl2'); const X = this.tx; if (!X) return; if (on) { if (this.tq) { if (!this.tw && g.getQueryParameter(this.tq, g.QUERY_RESULT_AVAILABLE)) { const ms = g.getQueryParameter(this.tq, g.QUERY_RESULT) / 1e6; if (!g.getParameter(X.GPU_DISJOINT_EXT) && ms > 0 && ms < 900) this.gpu = this.gpu ? this.gpu * .8 + ms * .2 : ms; g.deleteQuery(this.tq); this.tq = null; } } if (!this.tq) { this.tq = g.createQuery(); g.beginQuery(X.TIME_ELAPSED_EXT, this.tq); this.tw = true; } } else if (this.tw) { g.endQuery(X.TIME_ELAPSED_EXT); this.tw = false; } }
  _render(dt) {
    const r = this.r, c = this.cam, q = this.q; this.time += dt; G.uTime.value = this.time; r.info.reset(); this.resize(); const asp = this.w / this.h; if (Math.abs(c.aspect - asp) > 1e-4) c.aspect = asp; c.updateProjectionMatrix(); c.updateMatrixWorld(true); G.uCam.value.setFromMatrixPosition(c.matrixWorld); G.uOut.value = 0; G.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    if (this.staticDirty) this._staticShadow(); const sh = q.taps > 0; G.uShadowCfg.value.set(0.065 / this.sHalf / 2, q.taps, this.sBias, sh && this.casters.children.length ? q.dyn : 0); G.uShadowCfg2.value.set(0.055 / 48, 0.0022, 0, 0);
    if (sh && this.casters.children.length) this._dynShadow();
    const lvl = this.env.wet ?? this.env.mirror; let wet = lvl !== undefined ? c.position.y > lvl : this.env.water && Math.abs(c.position.x) < 34; if (wet && this.pond) wet = PFR.setFromProjectionMatrix(G.uVP.value).intersectsBox(this.pond); /* no mirror when the water is out of sight */ G.uReflOn.value = q.refl && wet ? 1 : 0; if (G.uReflOn.value) this._reflect(); else this.rok = false; if (this.cull) this.drawn = this.cull(c.projectionMatrix, c.matrixWorldInverse);
    r.setRenderTarget(this.hdr); r.setClearColor(0x000000, 0); r.clear(true, true, false); r.render(this.scene, c);
    if (q.ssao) { const u = this.mAO.uniforms; u.uDepth.value = this.hdr.depthTexture; u.uIP.value.copy(c.projectionMatrixInverse); u.uPr.value.set(c.projectionMatrix.elements[0] * 0.5, asp, 0, 0); u.uPx.value.set(1 / this.w, 1 / this.h); u.uN.value = q.ssao; this._pass(this.mAO, this.ao1); this.mAOB.uniforms.uT.value = this.ao1.texture; this.mAOB.uniforms.uPx.value.set(1 / this.ao1.width, 1 / this.ao1.height); this._pass(this.mAOB, this.ao2); }
    if (q.bloom) {
      const L = this.bl; this.mBright.uniforms.uT.value = this.hdr.texture; this.mBright.uniforms.uPx.value.set(0.5 / this.w, 0.5 / this.h).multiplyScalar(2); this._pass(this.mBright, L[0]);
      for (let i = 1; i < L.length; i++) { this.mDown.uniforms.uT.value = L[i - 1].texture; this.mDown.uniforms.uPx.value.set(1 / L[i - 1].width, 1 / L[i - 1].height); this._pass(this.mDown, L[i]); }
      for (let i = L.length - 2; i >= 0; i--) { this.mUp.uniforms.uT.value = L[i + 1].texture; this.mUp.uniforms.uPx.value.set(0.5 / L[i + 1].width, 0.5 / L[i + 1].height); this.mUp.uniforms.uK.value = 0.85; this._pass(this.mUp, L[i]); }
    } else { r.setRenderTarget(this.bl[0]); r.clear(true, false, false); }
    const F = this.fx, u = this.mFinal.uniforms; for (const k in F) if (!Number.isFinite(F[k])) F[k] = 0; /* one bad number here would paint the whole screen */ if (this.bare) { this.again(); return; } u.uT.value = this.hdr.texture; u.uBloom.value = this.bl[0].texture; u.uAO.value = this.ao2 ? this.ao2.texture : this.bl[0].texture; u.uF.value.set(F.lines, F.hurt, F.low, F.flash); u.uF2.value.set(F.heal, F.aberr, F.dark, 0); u.uK.value.set(asp, q.ssao ? 1 : 0, q.bloom ? 0.16 : 0); this._pass(this.mFinal, null);
  }
  /** Light and camera of the photo studio while f() draws. */
  _studio(cam, asp, f) {
    G.uOut.value = 1; const cp = G.uCam.value.clone(), cfg = G.uShadowCfg.value.y, sky = G.uSky.value; G.uShadowCfg.value.y = 0; setEnv(STUDIO_ENV); if (this.studio) G.uSky.value = this.studio; cam.aspect = asp; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); G.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    try { f(); } finally { G.uOut.value = 0; setEnv(this.env); G.uSky.value = sky; G.uCam.value.copy(cp); G.uShadowCfg.value.y = cfg; }
  }
  /** Draw a small scene off to the side and copy it onto a 2D canvas (icons). Copying makes the page wait for the graphics chip, so never do this for something that moves. */
  snap(scene, cam, ctx, w, h, ss = 2, x = 0, y = 0) {
    if (this.lost) return; const r = this.r; ss = Math.min(ss, this.W / w, this.H / h); const W = Math.max(2, Math.floor(w * ss)), H = Math.max(2, Math.floor(h * ss)); this.dirty = true;
    this._studio(cam, w / h, () => { r.setRenderTarget(null); r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true); r.setClearColor(0x000000, 0); r.clear(true, true, false); try { r.render(scene, cam); } finally { r.setScissorTest(false); r.setViewport(0, 0, this.W, this.H); } });
    ctx.clearRect(x, y, w, h); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(this.canvas, 0, this.H - H, W, H, x, y, w, h);
  }
  /** Draw a small scene straight onto the screen: x, y (from the bottom), w and h in pixels of the canvas. */
  show(scene, cam, x, y, w, h, clear) {
    if (this.lost) return; const r = this.r, K = this.pvs || (this.pvs = new Map()), k = w * 8192 + h; let t = K.get(k); if (t) K.delete(k); else { t = new THREE.WebGLRenderTarget(w, h, { samples: 4, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); if (K.size > 1) { const [a, b] = K.entries().next().value; b.dispose(); K.delete(a); } } K.set(k, t);
    this._studio(cam, w / h, () => { r.setRenderTarget(t); r.setClearColor(0x000000, 0); r.clear(true, true, false); r.render(scene, cam); }); r.setRenderTarget(null); if (clear) r.clear(true, true, false); r.setViewport(x, y, w, h); this.mPaste.uniforms.uT.value = t.texture; this._pass(this.mPaste, null); r.setViewport(0, 0, this.W, this.H); this.dirty = false;
  }
  /** Give the canvas the size of the panel it is shown in. */
  fitTo(w, h) { if (w !== this.W || h !== this.H) { this.W = w; this.H = h; this.r.setSize(w, h, false); } this.away = true; }
  /** Darken the arena behind the main menu. */
  shade() { this._pass(this.mShade, null); }
}
export { U };
