// Weapon materials: polymer, steel, wood, brass... with worn edges, plus the animated skin on top.
import { THREE, G, shader } from './shared.js';
import { HEAD, NOISE, LIGHT, LIFT, PROBE, TONE } from './glsl.js';
import { SKIN_GLSL } from './skins.js';

const VS = `precision highp float; precision highp int;
in vec3 position, normal; in vec4 info; uniform mat4 modelMatrix, viewMatrix, projectionMatrix, uGrp[8]; uniform float uSize;
#ifdef VIEW
uniform mat4 uVPV;
#endif
#ifdef HULL
uniform vec2 uRes; uniform float uPxW;
#endif
out vec3 vP, vN, vO, vG; flat out int vZ; out vec2 vWA;
void main(){ int g = int(info.y + 0.5); vZ = int(info.x + 0.5); vWA = info.zw/255.0; vec3 q = position*uSize; vO = q; vG = normal; mat4 M = modelMatrix*uGrp[g]; vec4 w = M*vec4(q, 1.0); vP = w.xyz; vN = mat3(M)*normal;
#ifdef VIEW
  gl_Position = uVPV*w; gl_Position.z = (gl_Position.z/gl_Position.w*0.5 + 0.5)*0.05*2.0 - 1.0; gl_Position.z *= gl_Position.w;
#else
  gl_Position = projectionMatrix*viewMatrix*w;
#endif
#ifdef HULL
  vec4 e = projectionMatrix*viewMatrix*vec4(vP + normalize(vN)*0.01, 1.0); vec2 d = e.xy/e.w - gl_Position.xy/gl_Position.w; float l = length(d*uRes); if (l > 1e-4) gl_Position.xy += d/l*uPxW*2.0*gl_Position.w*0.7;
#endif
}`;

const FS = HEAD + NOISE + LIGHT + LIFT + PROBE + TONE + `
in vec3 vP, vN, vO, vG; flat in int vZ; in vec2 vWA; layout(location=0) out vec4 o; uniform vec3 uEyeG, uSunG, uAcc, uBody, uPoly; uniform float uGlow, uFade, uHeat; uniform vec4 uFlash;
struct Mat { vec3 alb; float rough, metal, spec; vec3 emi, nrm; };
void skin(inout Mat m, inout float h, vec3 p, vec3 n, vec2 q, vec3 e, vec3 tU, vec3 tV, float t, float k){ SKIN }
void main(){
  if (uFade < 0.999 && ign(gl_FragCoord.xy) > uFade) discard; vec3 p = vO, n = normalize(vG), gn = n, e = normalize(uEyeG - vO), a = abs(n); float t = uTime, h = 0.0, k = 1.0, wear = vWA.x, ao = vWA.y; vec2 q = a.x >= a.y && a.x >= a.z ? vec2(-p.z, p.y) : a.y >= a.z ? vec2(-p.z, p.x + 0.05) : vec2(p.x, p.y); vec3 tU = a.z > a.x && a.z > a.y ? vec3(1,0,0) : vec3(0,0,-1), tV = a.y > a.x && a.y > a.z ? vec3(1,0,0) : vec3(0,1,0);
  Mat m = Mat(vec3(0.5), 0.5, 0.0, 1.0, vec3(0.0), n); int z = vZ; float fine = vnoise(p*620.0), mid = vnoise(p*95.0); bool worn = true;
  if (z == 1) { m.alb = uPoly*(0.8 + 0.4*mid); m.rough = 0.50 + 0.14*fine; h = vnoise(p*1500.0)*0.00006; k = 0.42; }
  else if (z == 2) { m.alb = vec3(0.225,0.232,0.25)*(0.90 + 0.16*mid); m.metal = 0.92; m.rough = 0.33 + 0.10*mid; h = fine*0.00002; k = 0.0; }
  else if (z == 3) { float br = vnoise(vec3(p.x*120.0, p.y*1500.0, p.z*28.0)); m.alb = vec3(0.70,0.71,0.74)*(0.86 + 0.18*br); m.metal = 1.0; m.rough = 0.17 + 0.13*br; k = 0.0; }
  else if (z == 4) { vec3 w = vec3(p.x*46.0, p.y*46.0, p.z*4.2); float g = fbm3(w + 2.0*vnoise(vec3(p.xy*16.0, p.z*3.0)), 4), rg = 0.5 + 0.5*sin(g*46.0 + p.y*90.0), pr = vnoise(vec3(p.x*900.0, p.y*900.0, p.z*40.0)); m.alb = mix(vec3(0.060,0.026,0.012), vec3(0.205,0.092,0.040), rg*0.65 + g*0.35)*(0.72 + 0.34*pr); m.rough = 0.30 + 0.14*pr; m.spec = 1.3; h = (rg*0.4 + pr*0.6)*0.00005; k = 0.9; }
  else if (z == 5) { m.alb = vec3(0.042)*(0.7 + 0.6*mid); m.rough = 0.80; h = vnoise(p*2100.0)*0.00008; k = 0.0; worn = false; }
  else if (z == 6) { m.alb = vec3(0.93,0.62,0.24)*(0.8 + 0.3*mid); m.metal = 1.0; m.rough = 0.24 + 0.16*mid; k = 0.0; }
  else if (z == 7) { float f = pow(1.0 - sat(dot(n, e)), 3.0); m.alb = vec3(0.012,0.010,0.022); m.rough = 0.04; m.spec = 3.0; m.emi = mix(vec3(0.05,0.02,0.14), vec3(0.02,0.16,0.12), sat(q.y*22.0))*0.35 + vec3(0.12,0.05,0.20)*f; k = 0.0; worn = false; }
  else if (z == 8) { m.alb = vec3(0.2,0.0,0.0); m.emi = vec3(1.0,0.05,0.02)*6.0; k = 0.0; worn = false; }
  else if (z == 9) { m.alb = vec3(0.0,0.2,0.05); m.emi = vec3(0.12,1.0,0.32)*3.2; k = 0.0; worn = false; }
  else if (z == 10) { m.alb = vec3(0.62,0.030,0.022)*(0.85 + 0.25*mid); m.rough = 0.42; k = 0.0; }
  else if (z == 11) { vec2 u = vec2(-p.z*30.0, atan(p.y, p.x)*0.6366*2.0); float d1 = abs(fract(u.x + u.y*0.5) - 0.5), d2 = abs(fract(u.x - u.y*0.5) - 0.5), wr = smoothstep(0.17, 0.20, min(d1, d2)); m.alb = mix(vec3(0.20,0.17,0.11), vec3(0.030,0.032,0.028), wr)*(0.7 + 0.5*vnoise(p*vec3(900.0,900.0,300.0))); m.rough = 0.85; h = wr*0.0010; k = 0.0; worn = false; }
  else if (z == 12) { m.alb = vec3(0.008); m.rough = 0.9; k = 0.0; worn = false; }
  else if (z == 13) { m.alb = vec3(1.0,0.72,0.28); m.metal = 1.0; m.rough = 0.22 + 0.12*mid; k = 0.0; }
  else if (z == 14) { m.alb = vec3(0.9); m.emi = vec3(1.0,0.96,0.86)*7.0; k = 0.0; worn = false; }
  else if (z == 15) { m.alb = vec3(0.80,0.77,0.68)*(0.88 + 0.16*mid); m.rough = 0.38; k = 0.0; worn = false; }
  #ifdef SKINNED
  if (k > 0.0) { float hs = h; h = 0.0; m = Mat(vec3(0.5), 0.5, 0.0, 1.0, vec3(0.0), n); skin(m, h, p, n, q, e, tU, tV, t, k); if (z == 1) { m.alb *= 0.55; m.emi *= 0.8; h = h*0.7 + hs; } }
  #else
  if (z == 0) { skin(m, h, p, n, q, e, tU, tV, t, k); m.alb *= uBody; }
  #endif
  // bumps from the height function, using how it changes between neighbouring pixels
  vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, m.nrm), r2 = cross(m.nrm, dx); float det = dot(dx, r1), dhx = dFdx(h), dhy = dFdy(h); vec3 gr = sign(det)*(dhx*r1 + dhy*r2); float lim = abs(det) + 1e-12; vec3 bn = normalize(lim*m.nrm - clamp(gr, -lim*1.4, lim*1.4)); if (any(isnan(bn))) bn = m.nrm;
  if (worn) { float w = wear*smoothstep(0.35, 0.75, vnoise(p*140.0)*0.6 + vnoise(p*420.0)*0.4); bool wd = z == 4; m.alb = mix(m.alb, wd ? m.alb*1.5 + 0.03 : vec3(0.52,0.53,0.55), w*(z == 1 ? 0.10 : 0.55)); m.metal = mix(m.metal, wd || z == 1 ? 0.0 : 1.0, w*0.55); m.rough = mix(m.rough, 0.30, w*0.4); m.emi *= 1.0 - w*0.35; m.alb *= 0.75 + 0.25*smoothstep(0.25, 0.8, ao); }
  mat3 R = mat3(normalize(dFdx(vP)), normalize(dFdy(vP)), vec3(0)); vec3 N = normalize(vN); { vec3 d = bn - gn; mat3 J = mat3(dFdx(p), dFdy(p), cross(dFdx(p), dFdy(p))), Jw = mat3(dFdx(vP), dFdy(vP), cross(dFdx(vP), dFdy(vP))); if (abs(determinant(J)) > 1e-20) { vec3 dw = Jw*(inverse(J)*d); if (!any(isnan(dw))) N = normalize(N + clamp(dw, -1.5, 1.5)); } }
  Surf s; s.p = vP; s.n = N; s.v = normalize(uCam - vP); if (dot(s.n, s.v) < 0.0) s.n = normalize(s.n - s.v*dot(s.n, s.v)*1.02); s.alb = m.alb; s.rough = clamp(m.rough, 0.045, 1.0); s.metal = m.metal; s.ao = ao*ao*0.35 + ao*0.65; s.E = probe(N); s.sss = 0.0; s.sssCol = vec3(0.0); s.spec = m.spec;
  #ifdef VIEW
  { float am = dot(s.E, vec3(0.333)); s.E = s.E*1.45 + (0.07 + am*0.55)*(0.30 + 0.70*sat(dot(N, normalize(s.v + vec3(0.0,0.9,0.0))))); }
  #endif
  vec3 c = shade(s, sunShadow(vP, normalize(vN))); if (uOut > 0.5) { vec3 r = reflect(-s.v, s.n), f0 = mix(vec3(0.04*s.spec), s.alb, s.metal); float w = 0.05 + s.rough*0.5, b = smoothstep(0.42 - w, 0.42 + w, r.y)*smoothstep(0.86 + w, 0.86 - w, r.y)*smoothstep(-0.55 - w, -0.55 + w, r.x) + 0.7*smoothstep(0.10 + w, 0.10, abs(r.y + 0.12))*smoothstep(0.3 - w, 0.3 + w, r.x); c = c*0.86 + b*(1.0 - s.rough*0.72)*envBRDF(f0, s.rough, max(dot(s.n, s.v), 0.0))*2.6*ao; } c += m.emi*uGlow*(0.45 + 0.55*ao); float rim = pow(1.0 - sat(dot(s.n, s.v)), 3.5); c += rim*s.E*(0.10 + 0.16*s.alb)*ao;
  if (uHeat > 0.0) c += vec3(1.0,0.22,0.03)*uHeat*smoothstep(0.10, 0.0, abs(p.z + uAcc.z))*1.4; if (uFade < 0.999) c = mix(c, vec3(0.35,0.95,1.5)*(0.30 + pow(1.0 - sat(dot(s.n, s.v)), 2.2)*2.0), 0.65); c = mix(c, uFlash.rgb, uFlash.a);
  o = finish(c, 1.0);
}`;

const PLAIN = [[1, 1, 1], [.066, .070, .080]];
/** One material per skin and use; the compiled program is shared, the uniforms belong to the caller. */
export function gunMaterial(skin, view = false, tone = PLAIN) {
  const src = FS.replace('{ SKIN }', () => '{ ' + (SKIN_GLSL[skin] || SKIN_GLSL.stock) + ' }'), D = { ...(view ? { VIEW: 1 } : {}), ...(skin !== 'stock' ? { SKINNED: 1 } : {}) };
  const u = { uGrp: { value: IDENT.slice() }, uSize: { value: 1 }, uSH: { value: STUDIO }, uEyeG: { value: new THREE.Vector3() }, uSunG: { value: new THREE.Vector3(0, 1, 0) }, uAcc: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector3(...tone[0]) }, uPoly: { value: new THREE.Vector3(...tone[1]) }, uGlow: { value: 1 }, uFade: { value: 1 }, uHeat: { value: 0 }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) }, uVPV: { value: new THREE.Matrix4() } };
  return shader(VS, src, { uniforms: u, defines: D });
}
export function gunHull(color) { return shader(VS, 'precision highp float; uniform vec4 uCol; layout(location=0) out vec4 o; void main(){ o = uCol; }', { defines: { HULL: 1 }, side: THREE.BackSide, uniforms: { uGrp: { value: IDENT }, uSize: { value: 1 }, uPxW: { value: 2 }, uCol: { value: color } } }); }
export function gunShadow() { return shader(VS, 'precision highp float; void main(){}', { uniforms: { uGrp: { value: IDENT }, uSize: { value: 1 } }, colorWrite: false }); }
export function lensMaterial(view) { return shader(VS, HEAD + LIGHT + TONE + 'in vec3 vP, vN; layout(location=0) out vec4 o; void main(){ vec3 v = normalize(uCam - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; float f = pow(1.0 - sat(dot(n, v)), 4.0); vec3 c = skyBlur(reflect(-v, n), 0.1)*(0.015 + f*0.6) + vec3(0.02,0.05,0.09)*0.25; o = finish(c, 1.0); o.a = 0.10 + f*0.4; }', { defines: view ? { VIEW: 1 } : {}, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uGrp: { value: IDENT }, uSize: { value: 1 }, uVPV: { value: new THREE.Matrix4() } } }); }
export const IDENT = (() => { const a = new Float32Array(128); for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) a[i * 16 + k * 5] = 1; return a; })();
/** Even, slightly warm-from-above light used for menu previews. */
export const STUDIO = [new THREE.Vector4(0.5, 1.1, 0.5, 2.6), new THREE.Vector4(0.4, 1.15, 0.6, 2.6), new THREE.Vector4(0.2, 1.3, 0.8, 2.8)];
void G;
