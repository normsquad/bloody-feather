// The arena on screen: one draw call for everything solid, one for signs, plus sky, canal water and light shafts.
import { THREE, G, shader, geom, still, TRI, FSV } from './shared.js';
import { HEAD, NOISE, LIGHT, LIFT, LM } from './glsl.js';
import { WATER_Y } from '../world/env.js';
import { makeOcean } from './ocean.js';
import { makeFlora } from './flora.js';
import { makeWater } from './water.js';
import { Glass } from './glass.js';
import { makeDrift, makeFish, makeCrowd } from './drift.js';

const WAVES = `
// canal ripples: slope of a few drifting sine waves plus fine noise
vec2 waves(vec2 p, float t){ vec2 s = vec2(0.0); float a = 0.030; vec2 d = vec2(0.28, 0.96); float k = 2.1; for (int i = 0; i < 5; i++) { float ph = dot(p, d)*k + t*(0.9 + 0.55*float(i)); s += d*k*a*cos(ph + 0.8*sin(dot(p, d.yx)*k*0.43 + t*0.5)); k *= 1.63; a *= 0.50; d = mat2(-0.52, 0.854, -0.854, -0.52)*d; } return s; }
float caustic(vec2 p, float t){ float a = vnoise(vec3(p*1.9, t*0.55)), b = vnoise(vec3(p*2.7 + 9.0, t*0.7 + 4.0)); a = 1.0 - abs(a*2.0-1.0); b = 1.0 - abs(b*2.0-1.0); return pow(a, 5.0)*0.9 + pow(b, 6.0)*0.7 + pow(a*b, 4.0)*1.6; }
`;

const WORLD_VS = `precision highp float; uniform mat4 viewMatrix, projectionMatrix;
in vec3 position, normal, tangent, color; in vec2 uv, lm; in vec4 misc, edge;
out vec3 vP, vN, vT, vC; out vec2 vUv, vLm; flat out vec4 vM; out vec4 vE;
#ifdef SHIP
uniform mat4 modelMatrix; uniform float uTime; out vec3 vQ;
void main(){ vec3 p = position; if (misc.w > 0.8) p += normal*0.16*sin(p.z*3.1 - uTime*7.0) + vec3(0.0, 0.05*sin(uTime*5.0 + p.z*2.0), 0.0); else if (misc.w > 0.5) p += normal*0.05*sin(uTime*2.3 + p.y*1.1 + p.x*0.7); vQ = position; vec4 w = modelMatrix*vec4(p, 1.0); vP = w.xyz; vN = mat3(modelMatrix)*normal; vT = mat3(modelMatrix)*tangent; vC = color; vUv = uv; vLm = lm; vM = misc; vE = edge; gl_Position = projectionMatrix*viewMatrix*w; }
#else
void main(){ vP = position; vN = normal; vT = tangent; vC = color; vUv = uv; vLm = lm; vM = misc; vE = edge; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }
#endif
`;

// the country around the trenches as pilots see it: shell holes, more trenches, a river, a road, and ploughed fields behind the front
const BATTLE = `
#ifdef BATTLE
float hs(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec3 holes(vec2 p, float c){ vec3 s = vec3(0.0); vec2 i = floor(p/c); for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 g = i + vec2(a, b); float h = hs(g + c); if (h < 0.30) continue; vec2 d = p - (g + 0.2 + 0.6*vec2(hs(g*1.7 + 3.1 + c), hs(g*2.3 + 7.7 + c)))*c; float l = max(length(d), 0.01), q = l/(c*(0.12 + 0.26*h*h)); if (q > 1.7) continue; s.xy -= d/l*(q < 1.0 ? 0.95*q : -0.60*(1.7 - q)/0.7); s.z = max(s.z, (1.0 - q)*(0.4 + h)); } return s; }
float ditch(vec2 p, float x, float w){ float t = p.y/26.0 + x; float zig = (abs(fract(t)*2.0 - 1.0) - 0.5)*13.0 + 9.0*sin(p.y*0.013 + x); return abs(p.x - x - zig) - w; }
void land(vec3 P, float dist, inout vec3 alb, inout vec3 n, inout float rough){
  vec2 p = P.xz; float away = smoothstep(66.0, 96.0, max(abs(p.x)*0.92, abs(p.y))); if (away <= 0.0) return; vec3 c; vec2 tilt = vec2(0.0); float ro = 0.92, big = vnoise(vec3(p*0.011, 3.0)), mid = vnoise(vec3(p*0.055, 7.0)), sm = vnoise(vec3(p*0.31, 1.0));
  float front = smoothstep(470.0, 250.0, abs(p.x + 60.0*sin(p.y*0.006)) + (big - 0.5)*160.0);
  { // behind the lines: a patchwork of fields with hedges
    vec2 q = mat2(0.94, 0.34, -0.34, 0.94)*p + 18.0*vec2(sin(p.y*0.011), sin(p.x*0.009)), sz = vec2(92.0, 58.0); q.x += 46.0*mod(floor(q.y/sz.y), 2.0); vec2 id = floor(q/sz), f = fract(q/sz)*sz; float h = hs(id), e = min(min(f.x, sz.x - f.x), min(f.y, sz.y - f.y)); c = h < 0.28 ? vec3(0.105,0.078,0.052) : h < 0.5 ? vec3(0.135,0.118,0.066) : h < 0.76 ? vec3(0.070,0.076,0.040) : h < 0.9 ? vec3(0.090,0.088,0.046) : vec3(0.038,0.034,0.030); c *= 0.78 + 0.44*mid; float w = max(fwidth(q.x), fwidth(q.y)); c *= 1.0 + 0.20*sin((h < 0.5 ? q.x : q.y)*2.6)*smoothstep(0.9, 0.3, w); c = mix(c, vec3(0.026,0.031,0.018), smoothstep(3.4, 1.6, e + (sm - 0.5)*2.4)*0.9); }
  { // the front: churned mud
    vec3 m = mix(vec3(0.098,0.076,0.056), vec3(0.058,0.046,0.036), smoothstep(0.35, 0.7, mid)); m *= 0.75 + 0.5*sm; vec3 k = holes(p, 39.0); 
    if (uDetail > 0.5) { float f2 = smoothstep(620.0, 260.0, dist); if (f2 > 0.0) k += holes(p + 5.0, 14.0)*vec3(f2, f2, f2*0.7); }
    m *= 1.0 - 0.62*sat(k.z*1.4); float pool = smoothstep(0.46, 0.60, k.z)*step(0.42, big); m = mix(m, vec3(0.020,0.021,0.020), pool); ro = mix(ro, 0.09, pool); tilt = k.xy*(1.0 - pool); float d = 99.0; for (int i = 0; i < 3; i++) { float x = 118.0 + 74.0*float(i); d = min(d, min(ditch(p, x, 1.0), ditch(p, -x - 9.0, 1.0))); } float cz = mod(p.y + 14.0*sin(p.x*0.07) + 60.0, 120.0) - 60.0; d = min(d, abs(cz) - 0.8 + step(abs(p.x), 104.0)*50.0 + step(290.0, abs(p.x))*50.0); float aa = max(0.35, fwidth(d)); m = mix(m, vec3(0.160,0.128,0.094), smoothstep(3.0 + aa, 1.2, d)*0.75); m = mix(m, vec3(0.012,0.010,0.009), smoothstep(aa, -aa, d)*smoothstep(0.0, 1.0, 1.4/aa)); c = mix(c, m, front); tilt *= front; ro = mix(0.92, ro, front); }
  { // a road and a river
    float r = abs(p.y + 150.0 + 46.0*sin(p.x*0.0085) + 10.0*sin(p.x*0.031)); c = mix(c, vec3(0.150,0.126,0.098)*(0.7 + 0.6*sm), smoothstep(4.6, 3.0, r)*0.85); float w = abs(p.y - 262.0 - 74.0*sin(p.x*0.0062) - 20.0*sin(p.x*0.021)) + (sm - 0.5)*3.0; c = mix(c, vec3(0.150,0.125,0.092), smoothstep(24.0, 13.0, w)*0.6); float in0 = smoothstep(12.5, 10.5, w); c = mix(c, vec3(0.022,0.026,0.024), in0); ro = mix(ro, 0.07, in0); tilt *= 1.0 - in0; if (in0 > 0.5) { n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.8) + 0.02*vec3(vnoise(vec3(p*0.8, uTime*0.4)) - 0.5, 0.0, vnoise(vec3(p*0.8 + 9.0, uTime*0.4)) - 0.5)); } }
  alb = mix(alb, c, away); rough = mix(rough, ro, away); n = normalize(n + vec3(tilt.x, 0.0, tilt.y)*0.9*away); }
#endif
`;
const WORLD_FS = HEAD + NOISE + LIGHT + LIFT + LM + WAVES + `
in vec3 vP, vN, vT, vC; in vec2 vUv, vLm; flat in vec4 vM; in vec4 vE; layout(location=0) out vec4 o;
uniform sampler2DArray uA, uB; uniform sampler2D uLM, uDecal; uniform float uDetail;
#ifdef SHIP
in vec3 vQ; uniform vec3 uTeam; uniform float uWreck;
#define LP vQ
#else
#define LP vP
#endif
#ifdef WET
uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn;
#endif
` + BATTLE + `
void main(){
  vec3 n0 = vN/max(length(vN), 1e-5), t0 = vT/max(length(vT), 1e-5), b0 = cross(n0, t0), V = uCam - vP; float dist = length(V); V /= dist; vec2 uv = vUv; float deep = WATER_Y - vP.y;
  #ifdef DECAL
    vec4 d = texture(uDecal, uv); if (d.a < 0.02) discard; vec3 dc = pow(d.rgb/d.a, vec3(2.2));
    if (vM.z > 0.5) { o = vec4(haze(dc*vC, vP)*d.a, d.a); return; }
  #endif
  if (deep > 0.0 && V.y > 0.02) { vec3 w = vP + V*(deep/V.y); vec2 s = waves(w.xz, uTime)*deep*0.55; uv += vec2(dot(t0.xz, s), dot(b0.xz, s))*0.6; } // the canal floor wobbles through the ripples
  vec4 a = texture(uA, vec3(uv, vM.x)), m = texture(uB, vec3(uv, vM.x)); vec3 tn = vec3(m.xy*2.0 - 1.0, 0.0); tn.z = sqrt(max(0.05, 1.0 - dot(tn.xy, tn.xy)));
  #ifdef BATTLE
    float smear = smoothstep(24.0, 110.0, dist); if (smear > 0.0) { a = mix(a, textureLod(uA, vec3(uv, vM.x), 12.0), smear); m = mix(m, textureLod(uB, vec3(uv, vM.x), 12.0), smear); tn = normalize(vec3(tn.xy*(1.0 - smear), tn.z)); } // no repeating pattern from the air
  #endif
  #ifdef SAND
    float dune = step(abs(vM.x - 16.0), 0.5)*step(0.4, n0.y); if (dune > 0.5) { float nr = smoothstep(16.0, 4.0, dist)*0.55; a = mix(textureLod(uA, vec3(uv, vM.x), 12.0), a, nr); m = mix(vec4(0.5, 0.5, 0.95, 1.0), m, nr); m.z = 0.95; tn = normalize(vec3(tn.xy*nr*0.7, 1.0)); }
  #endif
  // moulded block edges: bend the normal close to a border, faded out before it gets thinner than a pixel
  vec2 e0 = vE.xy, e1 = vE.zw - vE.xy; float fw = max(length(dFdx(vE.xy)), length(dFdy(vE.xy))), bw = 0.030, vis = sat(1.6 - fw/bw*1.1); vec2 lo = smoothstep(bw, 0.0, e0), hi = smoothstep(bw, 0.0, e1), bend = (hi - lo)*vis; float rim = max(max(lo.x, lo.y), max(hi.x, hi.y))*vis;
  vec3 n = normalize(t0*(tn.x + bend.x*0.75) + b0*(tn.y + bend.y*0.75) + n0*tn.z);
  vec3 alb = vC*(a.rgb*a.rgb*1.4); float rough = m.z, ao = mix(1.0, a.a, 0.85);
  #ifdef BATTLE
    if (n0.y > 0.6) { float pn = vnoise(vec3(vP.xz*0.31, 5.0))*0.72 + vnoise(vec3(vP.xz*1.25, 2.0))*0.28, pud = smoothstep(0.655, 0.70, pn)*smoothstep(0.965, 0.985, n0.y)*(1.0 - 0.85*smoothstep(26.0, 100.0, dist)); rough = mix(max(rough, 0.84), 0.10, pud); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), pud*0.92)); alb *= 1.0 - 0.55*pud; } // standing water lies in irregular patches, not one per texture tile
  #endif
  #ifdef SAND
    if (dune > 0.5) { // ripples drawn by the wind, and the plain trodden by a hundred pairs of feet
      vec2 p = vP.xz, w = vec2(0.86, 0.50); float sw = vnoise(vec3(p*0.31, 1.0)), tr = smoothstep(56.0, 30.0, abs(p.y) + 14.0*sw)*smoothstep(120.0, 86.0, abs(p.x) + 20.0*sw), ph = dot(p, w)*10.5 + sw*13.0 + 2.2*vnoise(vec3(p*1.3, 6.0)), aa = smoothstep(1.7, 0.5, fwidth(ph)), st = (1.0 - 0.80*tr)*(0.45 + 0.55*vnoise(vec3(p*0.11, 9.0)))*aa; n.xz -= w*cos(ph)*0.27*st; alb *= 1.0 + 0.09*sin(ph)*st;
      float p2 = dot(p, w)*1.15 + 5.0*vnoise(vec3(p*0.07, 4.0)), a2 = smoothstep(1.6, 0.4, fwidth(p2)); n.xz -= w*cos(p2)*0.075*a2; alb *= 0.93 + 0.14*vnoise(vec3(p*0.045, 2.0)) + 0.03*sin(p2)*a2;
      if (uDetail > 0.5) { float nf = smoothstep(46.0, 14.0, dist); if (nf > 0.0) { vec3 q = vec3(p*3.4, 3.0); float d0 = vnoise(q), dx = vnoise(q + vec3(0.35, 0.0, 0.0)) - d0, dz = vnoise(q + vec3(0.0, 0.35, 0.0)) - d0; n.xz -= vec2(dx, dz)*(0.20 + 0.85*tr)*nf; alb *= 1.0 - 0.20*tr*nf*smoothstep(0.52, 0.30, d0); } alb *= 0.965 + 0.07*hash12(floor(p*90.0))*smoothstep(9.0, 3.0, dist) + 0.035*step(9.0, dist); }
      n = normalize(n); }
  #endif
  float sss = vM.w;
  #if defined(SHIP) && !defined(DECAL)
    if (sss > 0.8) alb = uTeam*(a.rgb*1.5 + 0.25); else if (sss > 0.5) alb *= mix(vec3(1.0), uTeam/max(0.05, max(uTeam.r, max(uTeam.g, uTeam.b)))*1.1, 0.30); else if (sss > 0.0) { float lu = dot(uTeam, vec3(0.3, 0.55, 0.15)); alb = mix(vec3(lu), uTeam, 0.78)*(0.16 + a.rgb*1.5)*0.8; sss = 0.0; }
    float char0 = uWreck*smoothstep(0.70 - 0.42*uWreck, 0.86 - 0.30*uWreck, vnoise(vQ*0.55 + 3.0)*0.7 + vnoise(vQ*2.3)*0.3); alb *= 1.0 - 0.80*char0; if (sss > 0.5 && char0 > 0.62 && vnoise(vQ*1.3 + 7.0) > 0.52) discard; // burnt planks, holes in the canvas
    float soak = max(smoothstep(1.5, 0.4, vQ.y), n0.y > 0.75 ? 0.75*smoothstep(0.40, 0.66, vnoise(vec3(vQ.xz*0.8, 2.0))*0.7 + vnoise(vec3(vQ.xz*2.9, 5.0))*0.3) : 0.0)*step(sss, 0.01); alb *= 1.0 - 0.42*soak; rough = mix(rough, 0.13, soak*0.85); n = normalize(mix(n, n0, soak*0.6));
  #endif
  if (uDetail > 0.5) { float mv = vnoise(LP*0.42)*0.6 + vnoise(LP*1.7 + 11.0)*0.4; alb *= 0.90 + 0.20*mv; rough = sat(rough + (mv-0.5)*0.16); float wear = rim*smoothstep(0.42, 0.72, vnoise(LP*7.0)*0.65 + vnoise(LP*23.0)*0.35); alb = mix(alb, alb*0.45 + 0.34, wear*0.65); }
  if (vM.z > 0.5) { o = vec4(haze(vC, vP), 1.0); return; }
  #if defined(BATTLE) && !defined(DECAL)
    if (n0.y > 0.6 && vM.w == 0.0) land(vP, dist, alb, n, rough);
  #endif
  #ifdef DECAL
    alb = dc*(0.80 + 0.2*a.r); rough = mix(rough, 0.55, 0.5);
  #endif
  float damp = smoothstep(0.42, -0.05, vP.y - WATER_Y); alb *= 1.0 - 0.38*damp; rough = mix(rough, 0.16, damp*0.8);
  vec3 E = lmDecode(texture(uLM, vLm).rgb); float sh = dot(n0, uSun) > -0.25 || sss > 0.0 ? sunShadow(vP, n0) : 0.0;
  Surf s; s.p = vP; s.n = n; s.v = V; s.alb = min(alb, vec3(0.94)); s.rough = clamp(rough, 0.05, 1.0); s.metal = vM.y; s.ao = ao; s.E = E; s.sss = sss;
  #ifdef SHIP
    s.sssCol = alb*1.1;
  #else
    s.sssCol = alb*vec3(1.35, 1.25, 0.55) + 0.02;
  #endif
  s.spec = 1.0;
  #if defined(WET) && !defined(DECAL)
    float pudl = 0.0; vec3 flatN = vec3(0.0, 1.0, 0.0); if (n0.y > 0.9 && (abs(vM.x - 10.0) < 0.5 || abs(vM.x - 2.0) < 0.5)) { float w0 = vnoise(vec3(vP.xz*0.23, 4.0))*0.68 + vnoise(vec3(vP.xz*0.9, 2.0))*0.32; pudl = (0.30 + 0.70*smoothstep(0.50, 0.60, w0)); if (uDetail > 0.5) { vec2 q = vP.xz*5.0; vec2 g = floor(q); vec3 h = hash33(vec3(g, floor(uTime*1.6 + hash12(g)*7.0))); vec2 r = fract(q) - 0.25 - 0.5*h.xy; float l = length(r), t = fract(uTime*1.6 + hash12(g)*7.0), k = sin((l - t*0.42)*60.0)*exp(-abs(l - t*0.42)*26.0)*(1.0 - t)*smoothstep(16.0, 5.0, dist); flatN.xz += r/(l + 0.01)*k*0.30; } flatN.xz += (vec2(vnoise(vec3(vP.xz*2.2, uTime*0.7)), vnoise(vec3(vP.xz*2.2 + 7.0, uTime*0.7))) - 0.5)*0.05; flatN = normalize(flatN); n = normalize(mix(n, flatN, pudl)); rough = mix(rough*0.72, 0.07, pudl); alb *= 1.0 - 0.45*pudl; s.n = n; s.rough = clamp(rough, 0.05, 1.0); s.alb = alb; }
  #endif
  vec3 c = shade(s, sh);
  #if defined(WET) && !defined(DECAL)
    if (pudl > 0.02) { float fr = 0.05 + 0.95*pow(1.0 - sat(dot(flatN, V)), 4.0); if (uReflOn > 0.5) { vec4 q = uReflMat*vec4(vP + vec3(flatN.x, 0.0, flatN.z)*min(2.4, dist*0.35), 1.0); vec2 u = sat(q.xy/q.w*0.5 + 0.5); vec3 rc = texture(uRefl, u).rgb*0.5 + texture(uRefl, u + vec2(0.0, 0.006)).rgb*0.25 + texture(uRefl, u - vec2(0.0, 0.006)).rgb*0.25; c += min(rc, vec3(6.0))*fr*pudl*0.85; } else c += s.E*fr*pudl*0.32; }
  #endif
  if (uDetail > 0.5 && WATER_Y > -9.0 && abs(vP.x) < 9.2 && vP.y < 2.7) { // light bouncing off the water
    vec2 q = vP.xz + n0.xz*vP.y; if (deep > 0.0) c += alb*SUNE/PI*sat(dot(n0, uSun))*sh*(caustic(vP.xz + uSun.xz*deep, uTime)*1.5 - 0.28)*0.55; else { float up = 1.0 - sat((vP.y - WATER_Y)/3.6); c += alb*caustic(q*0.8, uTime)*up*up*sat(0.75 - n0.y)*vec3(1.15, 1.25, 1.05)*0.55*smoothstep(9.2, 6.2, abs(vP.x)); } }
  if (deep > 0.0) { float path = deep*(1.0 + 1.0/max(V.y, 0.12)); vec3 T = exp(-path*vec3(0.80, 0.42, 0.46)); c = c*T + vec3(0.030, 0.075, 0.066)*(1.0 - T)*(0.35 + E*0.42); }
  c = haze(c, vP);
  #ifdef DECAL
    o = vec4(c*d.a, d.a);
  #else
    o = vec4(c, 1.0);
  #endif
}`;

const SKY_FN = `
// must stay in step with sky() in tools/bake.cpp
uniform vec3 uZen, uHor, uGnd, uCov, uLit, uDark; uniform vec4 uGlow;
vec3 skyBase(vec3 d){ float up = max(d.y, 0.0), k = pow(up, 0.55), g = max(dot(d, uSun), 0.0); vec3 c = mix(uHor, uZen, k); return c + uGlow.rgb*pow(g, uGlow.w)*0.5; }
vec3 skyFull(vec3 d){ vec3 c = skyBase(d); if (d.y > 0.0) {
    vec2 p = d.xz/(d.y + 0.16)*1.15; float w = fbm3(vec3(p*0.9, 3.0), 4); float n = fbm3(vec3(p*1.7 + w*0.9, 1.7), 7), n2 = fbm3(vec3((p + uSun.xz*0.10)*1.7 + w*0.9, 1.7), 6); float cov = smoothstep(uCov.x, uCov.y, n)*smoothstep(-0.02, 0.22, d.y), lit = sat(0.52 + (n - n2)*5.5 - (n - 0.5)*0.9); vec3 cl = mix(uDark, uLit, lit) + uGlow.rgb*pow(max(dot(d, uSun), 0.0), uGlow.w)*0.35*(1.0 - cov*0.6); c = mix(c, cl, cov*uCov.z); float ci = smoothstep(0.52, 0.85, fbm3(vec3(p.x*0.7 + p.y*0.25, p.y*3.2, 8.0), 5))*0.35*smoothstep(0.1, 0.5, d.y); c = mix(c, mix(uDark, uLit, 0.8), ci*0.7); }
  else c = mix(c, uGnd, smoothstep(0.0, -0.12, d.y)); return c; }`;

const V = a => ({ value: new THREE.Vector3(...a) });
const skyU = e => { const k = e.sky; return { uSun: V(e.sun), uZen: V(k.zen), uHor: V(k.hor), uGnd: V(k.gnd), uCov: V(k.cov), uLit: V(k.lit), uDark: V(k.dark), uGlow: { value: new THREE.Vector4(...k.glow, k.gp) } }; };

/** Paint the sky and clouds into a cube map; its blurred mip levels double as ambient reflections. */
export function makeSky(renderer, size, env) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const m = shader(FSV, HEAD + NOISE + 'uniform vec3 uSun; uniform int uFace; in vec2 vUv; layout(location=0) out vec4 o;' + SKY_FN + `
void main(){ vec2 q = vUv*2.0 - 1.0; vec3 d = uFace == 0 ? vec3(1.0,-q.y,-q.x) : uFace == 1 ? vec3(-1.0,-q.y,q.x) : uFace == 2 ? vec3(q.x,1.0,q.y) : uFace == 3 ? vec3(q.x,-1.0,-q.y) : uFace == 4 ? vec3(q.x,-q.y,1.0) : vec3(-q.x,-q.y,-1.0); o = vec4(skyFull(normalize(d)), 1.0); }`, { uniforms: { uFace: { value: 0 }, ...skyU(env) }, depthTest: false, depthWrite: false });
  const sc = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(TRI, m); q.frustumCulled = false; sc.add(q); const old = renderer.getRenderTarget();
  for (let i = 0; i < 6; i++) { m.uniforms.uFace.value = i; renderer.setRenderTarget(rt, i); renderer.render(sc, cam); }
  renderer.setRenderTarget(old); m.dispose(); rt.texture.rt = rt; return rt.texture;
}

/**
 * The arena is cut into blocks that share one set of corner points. Only blocks inside the camera's view are drawn, nearest first, so
 * walls in front hide what is behind them before it costs anything.
 */
function pieces(idx, pos, size, B) {
  const M = new Map(), g = idx.length; for (let i = 0; i < g; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, x = (pos[a] + pos[b] + pos[c]) / 3, z = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3, far = Math.abs(x) > B.x + 4 || Math.abs(z) > B.z + 4, s = far ? size * 5 : size, k = (far ? 'f' : '') + Math.floor(x / s) + ',' + Math.floor(z / s); let q = M.get(k); if (!q) M.set(k, q = { i: [], b: new THREE.Box3() }); q.i.push(idx[i], idx[i + 1], idx[i + 2]); for (const v of [a, b, c]) q.b.expandByPoint(PV.set(pos[v], pos[v + 1], pos[v + 2])); }
  return [...M.values()];
}
/** What lies beyond the glass: stars, a planet with rings and a far nebula, or the deep sea with light falling from the surface. */
const SPACE = `
float star(vec3 d, float K, float dens, float size){ vec3 a = abs(d); vec2 u; float f; if (a.x > a.y && a.x > a.z) { u = d.yz/a.x; f = d.x > 0.0 ? 0.0 : 1.0; } else if (a.y > a.z) { u = d.xz/a.y; f = d.y > 0.0 ? 2.0 : 3.0; } else { u = d.xy/a.z; f = d.z > 0.0 ? 4.0 : 5.0; } u *= K; vec2 g = floor(u); vec3 h = hash33(vec3(g, f*17.0 + K)); if (h.z > dens) return 0.0; vec2 r = fract(u) - 0.2 - 0.6*h.xy; float b = h.z/dens; return (0.25 + 1.6*b*b*b*b)*exp(-dot(r, r)*size); }
vec3 space(vec3 d0){ float t = uTime*0.0035; mat3 M = mat3(cos(t), 0.0, sin(t), 0.0, 1.0, 0.0, -sin(t), 0.0, cos(t)); vec3 d = M*d0; vec3 c = vec3(0.0012, 0.0014, 0.0026); float band = exp(-pow(dot(d, normalize(vec3(0.42, 0.80, 0.35)))*2.6, 2.0)); float n = fbm3(d*2.6 + 3.0, 5), n2 = fbm3(d*5.5 + 11.0, 4); c += band*(mix(vec3(0.030, 0.022, 0.060), vec3(0.085, 0.040, 0.055), n2)*pow(n, 2.0)*2.2 + vec3(0.02, 0.03, 0.05)*pow(n2, 3.0)); c *= 1.0 - 0.7*band*smoothstep(0.50, 0.68, fbm3(d*4.0 + 31.0, 4)); vec3 tc = mix(vec3(1.0, 0.82, 0.66), vec3(0.70, 0.82, 1.0), vnoise(d*9.0)); c += tc*(star(d, 38.0, 0.20, 900.0)*0.9 + star(d, 90.0, 0.30, 260.0)*(0.35 + band*0.7) + star(d, 170.0, 0.4, 110.0)*band*0.35);
  vec3 P = normalize(vec3(-0.72, -0.10, 0.62)); const float R = 0.52; float b = dot(d0, P), q = 1.0 - b*b, r2 = R*R; if (b > 0.0) { float l = sqrt(max(q, 0.0)); if (q < r2) { float h = sqrt(r2 - q); vec3 N = normalize(d0*(b - h) - P); float day = dot(N, uSun), s = uTime*0.006; vec3 m = mat3(cos(s), 0.0, sin(s), 0.0, 1.0, 0.0, -sin(s), 0.0, cos(s))*N; float w = fbm3(m*3.0 + 5.0, 4), h2 = fbm3(m*4.2 + w*1.3, 7), cl = smoothstep(0.50, 0.72, fbm3(m*vec3(4.0, 7.5, 4.0) + w*2.2 + uTime*0.002, 6)); vec3 land = mix(vec3(0.20, 0.12, 0.055), vec3(0.055, 0.080, 0.030), smoothstep(0.42, 0.60, w)); land = mix(land, vec3(0.42, 0.40, 0.38), smoothstep(0.62, 0.74, h2)); vec3 sea = mix(vec3(0.010, 0.035, 0.070), vec3(0.015, 0.090, 0.110), smoothstep(0.38, 0.49, h2)); float is = smoothstep(0.485, 0.505, h2); vec3 s0 = mix(sea, land, is); s0 = mix(s0, vec3(0.60, 0.62, 0.64), cl*0.92); float li = smoothstep(-0.10, 0.45, day); vec3 e = s0*li*3.4 + vec3(1.0, 0.95, 0.85)*pow(sat(dot(reflect(-uSun, N), -d0)), 40.0)*(1.0 - is)*(1.0 - cl)*0.8; e += vec3(1.0, 0.55, 0.18)*smoothstep(0.02, -0.16, day)*is*(1.0 - cl)*pow(vnoise(m*70.0), 7.0)*smoothstep(0.45, 0.62, vnoise(m*9.0))*2.4; float rim = 1.0 - sat(dot(N, -d0)); e = mix(e, vec3(0.16, 0.42, 0.90)*(0.06 + 1.5*li), pow(rim, 3.2)*0.85); c = e; } else c += vec3(0.14, 0.38, 0.85)*exp(-(l - R)*34.0)*smoothstep(-0.55, 0.35, dot(normalize(d0*b - P), uSun)*1.0)*0.9; }
  vec3 A = normalize(vec3(0.55, 0.34, -0.76)); float mb = dot(d0, A), mq = 1.0 - mb*mb; if (mb > 0.0 && mq < 0.0085) { vec3 N = normalize(d0*(mb - sqrt(0.0085 - mq)) - A); vec3 cr = cells3(N*7.0); c = vec3(0.34, 0.32, 0.30)*(0.6 + 0.5*fbm3(N*9.0, 4))*(0.7 + 0.5*smoothstep(0.12, 0.42, cr.x))*sat(dot(N, uSun))*2.6 + 0.002; } return c; }`;
const ABYSS = `vec3 abyss(vec3 d){ float up = d.y*0.5 + 0.5; vec3 c = mix(vec3(0.0015, 0.0075, 0.014), vec3(0.010, 0.060, 0.085), smoothstep(0.30, 0.95, up)); c = mix(c, vec3(0.060, 0.26, 0.31), pow(sat(d.y), 2.2)); vec2 q = d.xz/(d.y + 0.35); float ray = vnoise(vec3(atan(q.x + 0.15, q.y + 0.3)*7.0, uTime*0.10, 1.0))*0.6 + vnoise(vec3(atan(q.x + 0.15, q.y + 0.3)*17.0, uTime*0.16, 4.0))*0.4; c += vec3(0.05, 0.19, 0.21)*pow(ray, 3.0)*smoothstep(-0.05, 0.75, d.y)*0.9; return c; }`;
const PV = new THREE.Vector3(), PM = new THREE.Matrix4(), PF = new THREE.Frustum();
const OVER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export function makeWorld(map, decals, env, bvh, probes) {
  const M = map.M, group = new THREE.Group(), pack = g => geom({ position: [g.pos, 3], normal: [g.nor, 3], tangent: [g.tan, 3], uv: [g.uv, 2], lm: [g.lm, 2], color: [g.col, 3], misc: [g.misc, 4], edge: [g.edge, 4] }, g.idx);
  const solid = M.geometry('solid'), afloat = env.sea && env.sea.fleet; let fleet = null; if (afloat) { // the ship is taken out of the arena: js/render/sea.js draws it six times, wherever the ships are
    const part = g => { const a = [], b = []; for (let i = 0; i < g.idx.length; i += 3) { const v = g.idx[i] * 3; (Math.hypot(g.pos[v], g.pos[v + 2]) < 30 ? a : b).push(g.idx[i], g.idx[i + 1], g.idx[i + 2]); } return [new Uint32Array(a), new Uint32Array(b)]; }, [si, ri] = part(solid), dg = M.geometry('decal', decals.rect), [di] = part(dg); fleet = { solid: pack({ ...solid, idx: si }), decal: pack({ ...dg, idx: di }), cast: geom({ position: [solid.pos, 3] }, si) }; solid.idx = ri; const BS = new THREE.Sphere(new THREE.Vector3(0, 6.5, -2), 24); fleet.solid.boundingSphere = fleet.decal.boundingSphere = BS;
    fleet.mats = (team, wreck) => [shader(WORLD_VS, WORLD_FS, { defines: { SHIP: 1 }, uniforms: { uTeam: team, uWreck: wreck } }), shader(WORLD_VS, WORLD_FS, { defines: { SHIP: 1, DECAL: 1 }, uniforms: { uTeam: team, uWreck: wreck }, ...OVER })]; }
  const sg = pack(solid), wmat = shader(WORLD_VS, WORLD_FS, { defines: { ...(env.battle ? { BATTLE: 1 } : {}), ...(env.sand ? { SAND: 1 } : {}), ...(env.wet !== undefined ? { WET: 1 } : {}) } }), blocks = pieces(solid.idx, solid.pos, env.cell || (env.big ? 17 : 13), env.bounds).map(q => { const g = new THREE.BufferGeometry(); for (const k in sg.attributes) g.setAttribute(k, sg.attributes[k]); g.setIndex(new THREE.BufferAttribute(new Uint32Array(q.i), 1)); g.boundingBox = q.b; g.boundingSphere = q.b.getBoundingSphere(new THREE.Sphere()); const m = still(new THREE.Mesh(g, wmat)); group.add(m); return m; });
  const dm = still(new THREE.Mesh(pack(M.geometry('decal', decals.rect)), shader(WORLD_VS, WORLD_FS, { defines: { DECAL: 1 }, ...OVER }))); dm.renderOrder = 1; if (!afloat) group.add(dm);

  // sky: drawn last among solid things so hidden sky costs nothing
  const sky = still(new THREE.Mesh(TRI, shader(`precision highp float; in vec3 position; uniform mat4 uInvVP; out vec3 vD; void main(){ vec4 a = uInvVP*vec4(position.xy, 1.0, 1.0); vD = a.xyz/a.w; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    HEAD + `in vec3 vD; uniform vec3 uCam, uSun, uSunE, uFogC, uFogK; uniform float uDisc, uTime; uniform samplerCube uSky; layout(location=0) out vec4 o;` + (env.space ? NOISE + SPACE : env.abyss ? NOISE + ABYSS : '') + ` void main(){ vec3 d = normalize(vD - uCam); vec3 c = ${env.space ? 'space(d)' : env.abyss ? 'abyss(d)/1.12' : 'textureLod(uSky, d, 0.0).rgb'}; c *= 1.12; float g = sat(dot(d, uSun)); c += uSunE*0.12*uDisc*(pow(g, 90.0)*0.7 + pow(g, 900.0)*3.0) + uSunE*3.0*uDisc*smoothstep(0.99935, 0.99965, g); ${env.space || env.abyss ? '' : 'c = mix(c, uFogC, uFogK.z*0.75*smoothstep(0.16, -0.01, d.y));'} o = vec4(c, 1.0); }`, { uniforms: { uInvVP: { value: new THREE.Matrix4() }, uDisc: { value: env.sky.disc } }, depthWrite: false, depthFunc: THREE.LessEqualDepth })));
  sky.renderOrder = 5; sky.onBeforeRender = (r, s, cam) => { sky.material.uniforms.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); sky.material.uniformsNeedUpdate = true; }; group.add(sky);

  // canal: planar reflection, Fresnel, sun glints, foam at the walls and rings where players splash
  if (env.water) { const wg = geom({ position: [new Float32Array([-9, WATER_Y, -29, -9, WATER_Y, 29, 9, WATER_Y, 29, 9, WATER_Y, -29]), 3] }, new Uint16Array([0, 1, 2, 0, 2, 3]));
  const water = still(new THREE.Mesh(wg, shader(`precision highp float; uniform mat4 viewMatrix, projectionMatrix; in vec3 position; out vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }`,
    HEAD + NOISE + LIGHT + LIFT + LM + WAVES + `in vec3 vP; uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn, uDetail; uniform vec4 uRipple[6]; layout(location=0) out vec4 o;
void main(){ vec3 V = uCam - vP; float dist = length(V); V /= dist; vec2 s = waves(vP.xz, uTime); if (uDetail > 0.5) { float e = 0.05; float h0 = vnoise(vec3(vP.xz*5.0, uTime*0.8)), hx = vnoise(vec3((vP.xz + vec2(e,0))*5.0, uTime*0.8)), hz = vnoise(vec3((vP.xz + vec2(0,e))*5.0, uTime*0.8)); s += (vec2(hx, hz) - h0)*0.55*smoothstep(22.0, 6.0, dist); }
  for (int i = 0; i < 6; i++) { vec2 r = vP.xz - uRipple[i].xy; float l = length(r) + 1e-3, age = uRipple[i].z; if (age < 2.2) { float w = l - age*1.9; s += r/l*sin(w*13.0)*exp(-w*w*7.0)*(1.0 - age/2.2)*uRipple[i].w*0.5; } }
  s *= mix(1.0, 0.42, sat(dist/38.0)); vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float nv = sat(dot(N, V)), F = 0.022 + 0.978*pow(1.0 - nv, 5.0);
  vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 rc = textureLod(uSky, R, 1.5).rgb*0.8;
  if (uReflOn > 0.5) { vec4 q = uReflMat*vec4(vP + vec3(N.x, 0.0, N.z)*min(1.6, dist*0.12), 1.0); rc = texture(uRefl, sat(q.xy/q.w*0.5 + 0.5)).rgb; }
  float sh = sunShadow(vP, vec3(0,1,0)); vec3 H = normalize(V + uSun); float a = 0.0036 + dist*0.00006; vec3 glint = SUNE*sh*min(D_GGX(sat(dot(N, H)), sqrt(a)), 260.0)*0.022*sat(uSun.y);
  float edge = abs(abs(vP.x) - 5.3); float foam = smoothstep(0.16, 0.0, edge + (vnoise(vec3(vP.xz*vec2(6.0,2.2), uTime*0.6)) - 0.5)*0.20)*step(abs(vP.z), 24.4)*step(3.4, abs(vP.z)); foam *= 0.55;
  vec3 c = rc*F + glint; float al = F; c = mix(c, vec3(0.30, 0.31, 0.29)*(0.42 + 0.9*sh), foam); al = mix(al, 1.0, foam); c = haze(c, vP); o = vec4(c, al); }`,
    { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))); water.renderOrder = 10; group.add(water); water.layers.set(1); }

  // sunbeams through the warehouse skylights: the ray is intersected with the slanted beam, so the glow has real depth
  if (map.shafts.length) { const SUN = env.sun, pos = [], box = [], idx = [];
  for (const q of map.shafts) { const b = pos.length / 3, sx = -SUN[0] / SUN[1], sz = -SUN[2] / SUN[1]; for (let i = 0; i < 8; i++) { const y = i & 4 ? q.y : 0.02, k = q.y - y; pos.push((i & 1 ? q.x1 : q.x0) + sx * k, y, (i & 2 ? q.z1 : q.z0) + sz * k); box.push(q.x0, q.z0, q.x1, q.z1); } for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) idx.push(b + f[0], b + f[1], b + f[2], b + f[0], b + f[2], b + f[3]); }
  const beams = still(new THREE.Mesh(geom({ position: [new Float32Array(pos), 3], box: [new Float32Array(box), 4] }, new Uint16Array(idx)), shader(`precision highp float; uniform mat4 viewMatrix, projectionMatrix; in vec3 position; in vec4 box; out vec3 vP; flat out vec4 vB; void main(){ vP = position; vB = box; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }`,
    HEAD + NOISE + `in vec3 vP; flat in vec4 vB; uniform vec3 uCam, uSun; uniform float uTime; layout(location=0) out vec4 o; void main(){ vec3 d = normalize(vP - uCam), sk = vec3(uSun.x/uSun.y, 1.0, uSun.z/uSun.y); const float T = 7.1; vec3 a = uCam, b = d; a.xz += sk.xz*(T - a.y); b.xz -= sk.xz*b.y; b = mix(b, vec3(1e-5), lessThan(abs(b), vec3(1e-5)));
  vec3 lo = (vec3(vB.x, 0.0, vB.y) - a)/b, hi = (vec3(vB.z, T, vB.w) - a)/b, mn = min(lo, hi), mx = max(lo, hi); float t0 = max(max(mn.x, max(mn.y, mn.z)), 0.0), t1 = min(mx.x, min(mx.y, mx.z)); if (t1 <= t0) discard; float len = t1 - t0, g = 0.0; for (int i = 0; i < 4; i++) { vec3 p = uCam + d*(t0 + len*(float(i)+0.5)/4.0); g += (0.45 + 0.9*vnoise(p*1.1 + vec3(uTime*0.10, -uTime*0.07, 0.0)))*(0.35 + 0.65*p.y/T); } float dust = 0.0; { vec3 p = uCam + d*(t0 + min(len, 2.5)*0.5); vec3 c = cells3(p*5.0 + vec3(uTime*0.15, uTime*0.08, 0.0)); dust = smoothstep(0.055, 0.0, c.x)*0.35; }
  float ph = 0.55 + 0.9*pow(sat(dot(d, uSun)*0.5 + 0.5), 4.0); o = vec4(vec3(1.0, 0.86, 0.64)*((1.0 - exp(-len*0.055))*g*0.25*0.62*ph + dust*step(0.6, len)), 0.0); }`,
    { transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))); beams.renderOrder = 20; group.add(beams); beams.layers.set(1); }

  // things that throw shadows: the arena itself, not the far-away skyline
  const keep = []; for (let i = 0; i < solid.idx.length; i += 3) { const v = solid.idx[i] * 3; if (Math.abs(solid.pos[v]) < env.bounds.x + 2.5 && Math.abs(solid.pos[v + 2]) < env.bounds.z + 16 && solid.misc[solid.idx[i] * 4 + 2] < 0.5) keep.push(solid.idx[i], solid.idx[i + 1], solid.idx[i + 2]); }
  const caster = still(new THREE.Mesh(geom({ position: [solid.pos, 3] }, new Uint32Array(keep)), shader('precision highp float; uniform mat4 viewMatrix, projectionMatrix; in vec3 position; void main(){ gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }', 'precision highp float; void main(){}', { side: THREE.DoubleSide, colorWrite: false })));
  const sky2 = env.snow || env.rain ? weather(env, bvh) : null; if (sky2) group.add(sky2); if (env.sea) group.add(makeOcean(env)); if (fleet) fleet.roof = sky2.material.uniforms.uAt.value;
  // plants, ponds, windows and whatever drifts through the air
  const uGust = { value: env.gust ?? 1 }, extra = [], add = q => { group.add(q.group); extra.push(q); return q; }, flora = map.cards && map.cards.length ? makeFlora(map.cards, env, probes, uGust) : null, cast2 = new THREE.Group(); cast2.add(caster); if (flora) { add(flora); cast2.add(flora.casters); blocks.push(...flora.blocks); }
  if (map.pools && map.pools.length) add(makeWater(map.pools, map.falls || [], bvh, env)); const glass = map.panes && map.panes.length ? add(new Glass(map.panes, probes, bvh)) : null; if (env.drift) add(makeDrift(env.drift, env, bvh)); if (map.shoals) add(makeFish(map.shoals)); const crowd = map.seats ? add(makeCrowd(map.seats)) : null;
  /** Switch off every block the given camera cannot see. */
  const cull = (proj, view) => { if (flora) flora.level(G.uLevel.value); PF.setFromProjectionMatrix(PM.multiplyMatrices(proj, view)); let n = 0; for (const m of blocks) if (m.visible = PF.intersectsBox(m.geometry.boundingBox)) n++; return n; };
  const own = new Set(extra.map(q => q.group)), all = [...group.children.filter(m => !own.has(m)), caster, dm]; return { group, blocks, cull, sky, caster: cast2, fleet, flora, glass, crowd, dispose() { for (const q of extra) q.dispose(); if (fleet) for (const k of ['solid', 'decal', 'cast']) fleet[k].dispose(); group.removeFromParent(); cast2.removeFromParent(); for (const m of all) { if (m.geometry !== TRI) m.geometry.dispose(); m.material.dispose(); if (m.userData.tex) m.userData.tex.dispose(); } } };
}

/** Snow or rain around the camera. A small height map of the roofs keeps it out of the buildings. */
function weather(env, bvh) {
  const afloat = env.sea && env.sea.fleet, B = afloat ? env.box : env.bounds, nx = B.x * 2, nz = B.z * 2, H = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const h = bvh.ray(i + .5 - B.x, afloat ? 7.4 : 16, j + .5 - B.z, 0, -1, 0, 24); H[j * nx + i] = h ? h.y : -9; }
  const tex = new THREE.DataTexture(H, nx, nz, THREE.RedFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const n = env.gale ? 2600 : env.rain ? 1500 : 1700, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
  const m = still(new THREE.Mesh(g, shader(`precision highp float; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; uniform float uTime, uRain; uniform sampler2D uTop; uniform vec2 uB; uniform vec4 uAt; in vec2 position; in vec4 seed; out vec2 vQ; out float vA;
void main(){ vec3 box = vec3(26.0, 14.0, 26.0), v = uRain > 0.5 ? vec3(1.6, -17.0 - seed.w*5.0, 0.9) : vec3(1.5 + 0.8*sin(uTime*0.4 + seed.w*20.0), -1.5 - seed.w*1.3, 0.7*cos(uTime*0.5 + seed.w*31.0)); vec3 p = mod(seed.xyz*box + v*uTime - uCam, box) - box*0.5 + uCam; vec2 q = p.xz - uAt.xy; float ca = cos(uAt.z), sa = sin(uAt.z); q = vec2(ca*q.x - sa*q.y, sa*q.x + ca*q.y); vec2 t = (q + uB)/(uB*2.0); float top = t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0 ? -9.0 : texture(uTop, t).r + uAt.w; vec3 e = p - uCam; float d = length(e);
  vA = p.y < top ? 0.0 : smoothstep(0.6, 2.0, d)*smoothstep(13.0, 8.0, d); vec3 ax = uRain > 0.5 ? normalize(v)*0.24 : vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y)*(0.010 + 0.014*seed.w); vec3 r = uRain > 0.5 ? normalize(cross(e, ax))*0.0042 : vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x)*(0.010 + 0.014*seed.w); vQ = position; gl_Position = vA <= 0.0 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*viewMatrix*vec4(p + r*position.x + ax*position.y, 1.0); }`,
    HEAD + `in vec2 vQ; in float vA; uniform vec3 uFogC, uFogS; uniform float uRain; layout(location=0) out vec4 o; void main(){ float a = uRain > 0.5 ? (1.0 - abs(vQ.x))*(1.0 - vQ.y*vQ.y)*0.34 : smoothstep(1.0, 0.25, length(vQ))*0.9; a *= vA; o = vec4((uRain > 0.5 ? mix(uFogC, uFogS, 0.4)*1.5 : uFogC*1.35)*a, a); }`,
    { uniforms: { uTop: { value: tex }, uB: { value: new THREE.Vector2(B.x, B.z) }, uAt: { value: new THREE.Vector4() }, uRain: { value: env.rain ? 1 : 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))); m.renderOrder = 18; m.layers.set(1); m.userData.tex = tex; return m;
}
