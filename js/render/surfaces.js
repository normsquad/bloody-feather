// Surface textures. They are painted ahead of time by tools/build-pictures.mjs and only unpacked here: one small shader instead
// of the forty-five long ones that used to run at every start. Colour + ambient occlusion go into one texture array, normal + roughness into another.
import { THREE, shader, TRI, FSV } from './shared.js';
import { HEAD } from './glsl.js';
export const LAYERS = 22, SURF_FILES = Array.from({ length: LAYERS }, (_, i) => [`assets/surf/${i}c.webp`, `assets/surf/${i}d.webp`]).flat();
const BASE = new URL('../../', import.meta.url).href;
const picture = async u => { for (let go = 0; ; go++) try { const im = new Image(); im.src = BASE + u + (go ? '?' + go : ''); await im.decode(); return im; } catch (e) { if (go > 2) throw new Error(u + ' did not load'); await new Promise(r => setTimeout(r, 400 * (go + 1))); } };

/** onOne(file) is called as each picture arrives. */
export async function makeSurfaces(renderer, res = 512, onOne = () => {}) {
  const gl = renderer.getContext(), any = Math.min(res > 256 ? 8 : 4, renderer.capabilities.getMaxAnisotropy()), opt = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false };
  const A = new THREE.WebGLArrayRenderTarget(res, res, LAYERS, opt), B = new THREE.WebGLArrayRenderTarget(res, res, LAYERS, opt); for (const rt of [A, B]) { rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; rt.texture.anisotropy = any; }
  const m = shader(FSV, HEAD + 'in vec2 vUv; uniform sampler2D uC2, uD2; uniform int uB2; layout(location=0) out vec4 o; float q(float x, float y){ return texture(uD2, clamp(vUv, 0.001, 0.999)*0.5 + vec2(x, y)).r; } void main(){ o = uB2 == 0 ? vec4(texture(uC2, vUv).rgb, q(0.5, 0.5)) : vec4(q(0.0, 0.0), q(0.5, 0.0), q(0.0, 0.5), 1.0); }', { depthTest: false, depthWrite: false, uniforms: { uC2: { value: null }, uD2: { value: null }, uB2: { value: 0 } } });
  const cam = new THREE.Camera(), sc = new THREE.Scene(), q = new THREE.Mesh(TRI, m); q.frustumCulled = false; sc.add(q);
  const load = Array.from({ length: LAYERS }, (_, i) => Promise.all([0, 1].map(k => picture(SURF_FILES[i * 2 + k]).then(im => { onOne(SURF_FILES[i * 2 + k]); return im; }))));
  for (let i = 0; i < LAYERS; i++) {
    const T = (await load[i]).map(im => { const t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; }), old = renderer.getRenderTarget(); load[i] = null;
    m.uniforms.uC2.value = T[0]; m.uniforms.uD2.value = T[1]; for (const [k, rt] of [A, B].entries()) { m.uniforms.uB2.value = k; renderer.setRenderTarget(rt, i); renderer.render(sc, cam); } renderer.setRenderTarget(old); for (const t of T) t.dispose();
  }
  for (const rt of [A, B]) { const t = renderer.properties.get(rt.texture).__webglTexture, Y = gl.TEXTURE_2D_ARRAY; renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(Y, t); gl.generateMipmap(Y); gl.texParameteri(Y, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(Y, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(Y, gl.TEXTURE_WRAP_T, gl.REPEAT); const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex) gl.texParameterf(Y, ex.TEXTURE_MAX_ANISOTROPY_EXT, any); }
  m.dispose(); return { a: A.texture, b: B.texture, dispose() { A.dispose(); B.dispose(); } };
}
