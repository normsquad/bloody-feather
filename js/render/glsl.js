// Shared GLSL. Every material is written by hand against these pieces, so the whole game lights the same way.
import { LM_RANGE, LM_GAMMA } from '../world/lightconst.js';
const f = n => Number.isInteger(n) ? n + '.0' : String(n);

export const HEAD = `precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp samplerCube;
#define PI 3.14159265359
#define sat(x) clamp(x, 0.0, 1.0)
// true for a colour that is not a number or endless. Tested on the bits: a shader compiler may remove any test that uses arithmetic
bool odd(vec3 c){ return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
`;

/** Procedural noise: hash, value/gradient noise, fractal sums and cell noise. Integer hashing keeps it identical on every GPU. */
export const NOISE = `
vec3 hash33(vec3 p){ uvec3 u = uvec3(ivec3(floor(p)) + 32768); uvec3 h = (u.x*0x9e3779b1u + u.y*0x85ebca77u + u.z*0xc2b2ae3du)*uvec3(1u, 0x27d4eb2fu, 0x165667b1u); h ^= h >> 16u; h *= 0x45d9f3bu; h ^= h >> 15u; h *= 0x2c1b3c6du; h ^= h >> 16u; return vec3(h)*(1.0/4294967295.0); }
float hash13(vec3 p){ return hash33(p).x; }
vec2 hash22(vec2 p){ return hash33(vec3(p, 7.0)).xy; }
float hash12(vec2 p){ return hash33(vec3(p, 3.0)).x; }
// the corners of a cell are hashed four at a time: a tenth of the work, and Direct3D builds the shaders in a fraction of the time
uvec4 mix4(uvec4 h){ h ^= h >> 16u; h *= 0x45d9f3bu; h ^= h >> 15u; h *= 0x2c1b3c6du; return h ^ (h >> 16u); }
float vnoise(vec3 p){ vec3 i = floor(p), f = p - i; f = f*f*(3.0-2.0*f); uvec3 u = uvec3(ivec3(i) + 32768); uvec4 b = uvec4(u.x, u.x + 1u, u.x, u.x + 1u)*0x9e3779b1u + uvec4(u.y, u.y, u.y + 1u, u.y + 1u)*0x85ebca77u;
  vec4 q = mix(vec4(mix4(b + u.z*0xc2b2ae3du)), vec4(mix4(b + (u.z + 1u)*0xc2b2ae3du)), f.z)*(1.0/4294967295.0); vec2 r = mix(q.xy, q.zw, f.y); return mix(r.x, r.y, f.x); }
float vnoise2(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.0-2.0*f); uvec2 u = uvec2(ivec2(i) + 32768); vec4 q = vec4(mix4(uvec4(u.x, u.x + 1u, u.x, u.x + 1u)*0x9e3779b1u + uvec4(u.y, u.y, u.y + 1u, u.y + 1u)*0x85ebca77u + 0x165667b1u))*(1.0/4294967295.0); vec2 r = mix(q.xy, q.zw, f.y); return mix(r.x, r.y, f.x); }
float fbm3(vec3 p, int o){ float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++) { if (i >= o) break; s += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
float fbm2(vec2 p, int o){ float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++) { if (i >= o) break; s += a*vnoise2(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 5.3; a *= 0.5; } return s; }
vec3 cells2(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x,y), h = hash22(i+g), r = g + h - f; float d = dot(r,r); if (d < a) { b = a; a = d; id = h.x + h.y*0.37; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), fract(id*7.13)); }
vec3 cells3(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(x,y,z), h = hash33(i+g), r = g + h - f; float d = dot(r,r); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
`;

export const TONE = `
uniform float uExposure; uniform float uOut; uniform vec3 uLook, uTint;
// ACES filmic curve (Stephen Hill's fit of the reference transform)
vec3 aces(vec3 c){ c = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777) * c; vec3 a = c*(c + 0.0245786) - 0.000090537, b = c*(0.983729*c + 0.4329510) + 0.238081; return sat(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602) * (a/b)); }
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
vec3 grade(vec3 c){ c *= uExposure; float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = max(mix(vec3(l), c, uLook.x), 0.0)*uTint; c = toSRGB(aces(c)); return sat(mix(c, c*c*(3.0-2.0*c), uLook.y - 1.0 + 0.12)); }
// previews draw straight to the screen; the game itself draws into an HDR buffer that is graded at the end
// one broken pixel must never reach the glow, which would smear it over the whole screen
vec4 finish(vec3 c, float a){ if (odd(c)) c = vec3(0.0); c = clamp(c, 0.0, 400.0); return uOut > 0.5 ? vec4(grade(c)*a, a) : vec4(c*a, a); }
`;

// Every loop needs a fixed upper limit. Direct3D (every Windows browser) refuses a shader that reads a texture in a loop without one, and
// then nothing that uses the shader is drawn at all. tools/check-loops.mjs looks for such loops.
/** Lighting shared by the world, characters and guns. */
export const LIGHT = `
uniform vec3 uSun; uniform sampler2DShadow uShadow, uShadow2; uniform mat4 uShadowMat, uShadowMat2; uniform vec4 uShadowCfg, uShadowCfg2; uniform samplerCube uSky; uniform vec3 uCam; uniform float uTime; uniform vec4 uPt[2]; uniform vec4 uPtC[2];
uniform vec3 uSunE, uFogC, uFogS, uFogK; uniform vec4 uHull; uniform float uSafe;
#define SUNE uSunE
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Soft sun shadows: a rotated spiral of hardware-filtered taps in two maps. One holds the buildings (drawn once),
// the other holds players and props near the camera (drawn every frame).
float tap(sampler2DShadow m, vec3 c, float r, float n, float a, float bias){ if (c.x < 0.003 || c.y < 0.003 || c.x > 0.997 || c.y > 0.997 || c.z > 1.0) return 1.0; float s = 0.0; for (int i = 0; i < 18; i++) { if (float(i) >= n) break; float q = sqrt((float(i)+0.5)/n), t = float(i)*2.39996323 + a; s += textureGrad(m, vec3(c.xy + vec2(cos(t), sin(t))*q*r, c.z - bias), vec2(0.0), vec2(0.0)); } return s/n; }
float sunShadow(vec3 p, vec3 n){ if (uShadowCfg.y < 0.5) return 1.0; float nl = sat(dot(n, uSun)); vec4 q = vec4(p + n*(0.02 + 0.07*(1.0-nl)), 1.0); float a = ign(gl_FragCoord.xy)*6.2831853;
  float s = tap(uShadow, (uShadowMat*q).xyz, uShadowCfg.x, uShadowCfg.y, a, uShadowCfg.z); if (uShadowCfg.w > 0.5 && s > 0.01) s = min(s, tap(uShadow2, (uShadowMat2*q).xyz, uShadowCfg2.x, uShadowCfg.w, a, uShadowCfg2.y)); return s; }
vec3 skyBlur(vec3 d, float rough){ return textureLod(uSky, d, rough*6.5).rgb; }
float D_GGX(float nh, float a){ float a2 = a*a, d = nh*nh*(a2-1.0)+1.0; return a2/(PI*d*d + 1e-7); }
float V_Smith(float nv, float nl, float a){ float a2 = a*a; return 0.5/(nl*sqrt(nv*nv*(1.0-a2)+a2) + nv*sqrt(nl*nl*(1.0-a2)+a2) + 1e-5); }
vec3 F_Schlick(vec3 f0, float vh){ float k = pow(1.0-vh, 5.0); return f0 + (1.0-f0)*k; }
vec3 envBRDF(vec3 f0, float rough, float nv){ vec4 r = rough*vec4(-1.0,-0.0275,-0.572,0.022) + vec4(1.0,0.0425,1.04,-0.04); float a = min(r.x*r.x, exp2(-9.28*nv))*r.x + r.y; vec2 ab = vec2(-1.04,1.04)*a + r.zw; return f0*ab.x + ab.y; }
struct Surf { vec3 p, n, v, alb; float rough, metal, ao; vec3 E; float sss; vec3 sssCol; float spec; };
vec3 shade(Surf s, float sh){
  if (uSafe > 0.5) return s.alb*(0.35 + 1.5*sat(dot(s.n, vec3(0.44, 0.78, 0.44)))); // the plainest light there is: see check.js
  vec3 f0 = mix(vec3(0.04*s.spec), s.alb, s.metal), dif = s.alb*(1.0-s.metal)/PI; float nv = max(dot(s.n, s.v), 1e-3), a = max(s.rough*s.rough, 0.004), nlr = dot(s.n, uSun), nl = sat(nlr);
  vec3 h = normalize(uSun + s.v); float nh = sat(dot(s.n, h)), vh = sat(dot(s.v, h));
  vec3 c = SUNE*sh*nl*(dif + F_Schlick(f0, vh)*min(D_GGX(nh, a)*V_Smith(nv, nl, a), 24.0));
  // subsurface: light wraps past the shadow edge and glows through thin parts when lit from behind
  if (s.sss > 0.0) { float w = sat((nlr + 0.45)/1.45); c += SUNE*mix(0.25, 1.0, sh)*s.sss*s.sssCol*(max(w*w - nl, 0.0)*0.9 + pow(sat(dot(-uSun, s.v)*0.5+0.5), 3.0)*0.35*(1.0-nl))/PI; }
  c += s.E*dif*s.ao;
  vec3 r = reflect(-s.v, s.n); float occ = sat(dot(s.E, vec3(0.33))*0.42)*s.ao; vec3 env = skyBlur(r, s.rough); env = mix(env, vec3(dot(env, vec3(0.36,0.40,0.24))), 0.62*s.metal); c += env*envBRDF(f0, s.rough, nv)*mix(occ, 1.0, 0.04);
  for (int i = 0; i < 2; i++) if (uPtC[i].w > 0.0) { vec3 l = uPt[i].xyz - s.p; float d2 = dot(l,l), d = sqrt(d2); l /= d; float fall = sat(1.0 - d/uPt[i].w); fall *= fall/(1.0 + d2); float n2 = sat(dot(s.n, l)); vec3 hh = normalize(l + s.v); c += uPtC[i].rgb*fall*n2*(dif*PI + f0*D_GGX(sat(dot(s.n, hh)), max(a, 0.05))*0.3); }
  return c; }
vec3 haze(vec3 c, vec3 p){ vec3 d = p - uCam; float l = max(length(d), 1e-4); d /= l; if (uHull.w > 0.0) { vec3 e = (vec3(uHull.x, uHull.z*0.5, uHull.y)*sign(d) - uCam + vec3(0.0, uHull.z*0.5, 0.0))/(d + sign(d)*1e-5); float w = max(0.0, l - max(0.0, min(min(e.x, e.y), e.z))); /* metres of sea water between the hull and there */ vec3 T = exp(-w*uHull.w*vec3(1.9, 0.62, 0.50)); c = c*T + vec3(0.0035, 0.021, 0.032)*(1.0 + 2.2*max(d.y, 0.0))*(1.0 - T); } float k = (1.0 - exp(-max(l - uFogK.x, 0.0)*uFogK.y))*uFogK.z; return mix(c, mix(uFogC, uFogS, pow(sat(dot(d, uSun)*0.5+0.5), 5.0)), k); }
`;

export const LIFT = `// keep shade readable: calm the blue of the sky light and never let a corner go black
uniform float uLift;
vec3 lift(vec3 e){ float l = dot(e, vec3(0.30,0.55,0.15)); return mix(vec3(l), e, 0.66)*1.06 + vec3(1.0,0.97,1.0)*uLift*exp(-l*0.9/max(uLift*1.6, 0.2)); }
`;
export const LM = `vec3 lmDecode(vec3 t){ return lift(pow(t, vec3(${f(LM_GAMMA)}))*${f(LM_RANGE)}); }
uniform float uWaterY;
#define WATER_Y uWaterY
`;

/** One light-probe sample: colour of the surroundings as a function of direction. */
export const PROBE = `uniform vec4 uSH[3]; vec3 probe(vec3 n){ vec4 q = vec4(n, 1.0); return lift(max(vec3(dot(uSH[0], q), dot(uSH[1], q), dot(uSH[2], q)), 0.02)); }
`;
