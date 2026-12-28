// Values every shader can read (time, camera, sun, shadow maps...), plus a helper that wires them up by name.
import * as THREE from '../../vendor/three.module.min.js';
import { STUDIO_ENV, WATER_Y } from '../world/env.js';
const v3 = (a = [0, 0, 0]) => new THREE.Vector3(...a);
export { THREE };

export const G = {
  uTime: { value: 0 }, uHull: { value: new THREE.Vector4() }, uCam: { value: new THREE.Vector3() }, uSun: { value: v3(STUDIO_ENV.sun) }, uSunE: { value: v3(STUDIO_ENV.sunE) }, uFogC: { value: v3() }, uFogS: { value: v3() }, uFogK: { value: v3([10, 0, 0]) }, uLift: { value: .6 }, uWaterY: { value: -50 }, uLook: { value: v3([1.02, 1.04, 0]) }, uTint: { value: v3([1, 1, 1]) }, uSky: { value: null },
  uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowCfg: { value: new THREE.Vector4() },
  uShadow2: { value: null }, uShadowMat2: { value: new THREE.Matrix4() }, uShadowCfg2: { value: new THREE.Vector4() },
  uPt: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uPtC: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  uExposure: { value: 0.74 }, uOut: { value: 0 }, uA: { value: null }, uB: { value: null }, uLM: { value: null }, uDecal: { value: null },
  uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uRipple: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 9, 0)) },
  uVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(1, 1) }, uDetail: { value: 1 }, uLevel: { value: 2 }, uSafe: { value: 0 },
};

/** Whatever a shader works out, never let a broken number leave it: the glow would spread one such pixel over the whole screen. */
export const sound = fs => /out vec4 o;/.test(fs) && !fs.includes('main0') ? fs.replace(/void main\(\)\s*\{/, 'void main0(){') + '\nvoid main(){ main0(); if (any(equal(floatBitsToUint(o) & uvec4(0x7f800000u), uvec4(0x7f800000u)))) o = vec4(0.0); o = min(o, vec4(400.0)); }' : fs;

/** Build a material from raw GLSL. Any uniform declared in the source that exists in G is shared automatically. */
export function shader(vs, fs, o = {}) {
  const { uniforms = {}, defines, ...rest } = o, u = { ...uniforms };
  for (const m of (vs + fs).matchAll(/uniform\s+(?:highp\s+|lowp\s+|mediump\s+)?\w+\s+([^;]+);/g)) for (const n of m[1].split(',')) { const k = n.trim().replace(/\[.*/, ''); if (G[k] && !u[k]) u[k] = G[k]; }
  return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: sound(fs), uniforms: u, ...(defines ? { defines } : {}), ...rest });
}
/** Typed-array dictionary to BufferGeometry: { name: [array, itemSize], ... }. */
export function geom(attrs, idx) {
  const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, new THREE.BufferAttribute(attrs[k][0], attrs[k][1], attrs[k][2] || false)); if (idx) g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
export const TRI = geom({ position: [new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3] });
export const FSV = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export function still(m) { m.matrixAutoUpdate = false; m.frustumCulled = false; m.updateMatrix(); m.updateMatrixWorld(true); return m; }

/** Switch every shader to an arena's sun, fog and colour grading. */
export function setEnv(e) {
  G.uSun.value.set(...e.sun); G.uSunE.value.set(...e.sunE); G.uHull.value.set(...(e.deep || [0, 0, 0, 0])); const f = e.fog || { c: [0, 0, 0], s: [0, 0, 0], k: [10, 0, 0] }; G.uFogC.value.set(...f.c); G.uFogS.value.set(...f.s); G.uFogK.value.set(...f.k); G.uLift.value = e.lift ?? .6; G.uWaterY.value = e.water ? WATER_Y : -50; G.uExposure.value = e.exposure ?? .74; G.uLook.value.set(...(e.look || [1.02, 1.04, 0])); G.uTint.value.set(...(e.tint || [1, 1, 1]));
}
