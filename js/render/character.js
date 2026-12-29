// Players on screen: the plumage shader (overlapping feathers, skin with light bleeding through, armour, glass, rim light, hit
// flash) and the rig that poses 18 bones every frame. Feet are placed on the ground with two-bone reach, never slid.
import { THREE, shader, sound, geom } from './shared.js';
import { HEAD, NOISE, LIGHT, LIFT, PROBE, TONE } from './glsl.js';
import { buildChicken, buildWings, lin, J, LEG, WING, BONES } from './chicken.js';
import { birdOf, PAT, setOfPat, dressOf, skinOf, CHICKENS } from '../data/chickens.js';
import { SETS, COMMON, HIDE } from './plumage.js';
import { model } from './models.js';
import { WEAPONS } from '../data/weapons.js';
import { gunMaterial, gunHull, gunShadow, lensMaterial, IDENT, STUDIO } from './gunmat.js';
import { trs, child, pt, limb, elbow } from './m4.js';
import { Ragdoll } from './ragdoll.js';
import { clamp, damp, sat, smooth, lerp, wrapPi, PI } from '../util.js';

const VS = `precision highp float; precision highp int;
in vec3 position, normal, hull, color; in vec4 info, fth; uniform mat4 viewMatrix, projectionMatrix, uBones[${BONES}];
#ifdef VIEW
uniform mat4 uVPV;
#endif
#ifdef HULL
uniform vec2 uRes; uniform float uPxW;
#endif
out vec3 vP, vN, vL, vG, vC; out vec4 vF; flat out int vM;
void main(){ float k = info.w/255.0; mat4 B = uBones[int(info.x + 0.5)]; if (k > 0.002) B = B*(1.0 - k) + uBones[int(info.y + 0.5)]*k; vec4 w = B*vec4(position, 1.0); vP = w.xyz; vN = mat3(B)*normal; vL = position; vG = normal; vC = color; vF = fth; vM = int(info.z + 0.5);
#ifdef VIEW
  gl_Position = uVPV*w; gl_Position.z = ((gl_Position.z/gl_Position.w*0.5 + 0.5)*0.05*2.0 - 1.0)*gl_Position.w;
#else
  { vec4 v = viewMatrix*w;
#ifdef HULL
  v.xyz *= 1.0 + 0.03/length(v.xyz); // sits just behind the body, so it only shows past its edge
#endif
  gl_Position = projectionMatrix*v; }
#endif
#ifdef HULL
  vec4 e = projectionMatrix*viewMatrix*vec4(vP + mat3(B)*hull*0.02, 1.0); vec2 d = (e.xy/e.w - gl_Position.xy/gl_Position.w)*uRes; float l = length(d); if (l > 1e-4) gl_Position.xy += d/l/uRes*uPxW*2.0*gl_Position.w;
#endif
}`;
const OLD = `// colour of one feather. x: -1..1 across, t: 0 root..1 tip, e: how close to its edge, z: 0 tail .. 1 crown, id: random per feather
vec3 plume(float x, float t, float e, float z, float id, vec3 p, float nv, inout float rough, inout float metal, inout vec3 emi){
  vec3 a = uC[0], b = uC[1], c = uC[2], k = a*(0.84 + 0.30*id);
  if (uPat == 1) { k = mix(k, c, smoothstep(0.52, 0.72, z)*0.8); k = mix(k, b, (1.0 - smoothstep(0.03, 0.09, z))*0.75); k *= 1.0 - 0.16*e; }
  else if (uPat == 2) { k = mix(k, c, smoothstep(0.5, 0.7, z)*0.6); k = mix(k, b, smoothstep(0.35, 0.75, e)*0.92); if (z < 0.07) k = b*(0.7 + 0.5*id); }
  else if (uPat == 3) { float s = smoothstep(-0.25, 0.25, sin(t*(z < 0.13 ? 24.0 : 11.0) + abs(x)*1.6 + id*0.8)); k = mix(b, mix(a, c, id), s); }
  else if (uPat == 4) { k = mix(k, b, smoothstep(0.55, 0.85, e)*smoothstep(0.35, 0.8, t)); }
  else if (uPat == 5) { float n = vnoise(p*7.5) + 0.35*vnoise(p*19.0) + (id - 0.5)*0.16; k = n > 0.86 ? b : n > 0.62 ? mix(a, b, 0.45) : n > 0.42 ? a : c; k *= 0.86 + 0.24*id; }
  else if (uPat == 6) { vec3 q = floor(p*34.0)/34.0; float n = vnoise(q*8.0) + 0.3*vnoise(q*23.0); k = n > 0.8 ? b : n > 0.56 ? a : c; }
  else if (uPat == 7) { float n = fbm3(p*5.0 + vec3(0.0, -uTime*0.55, 0.0), 3), h = sat(smoothstep(0.35, 0.95, e)*0.75 + (n - 0.42)*1.5)*(0.35 + 0.65*smoothstep(0.9, 0.05, z)); k = a*(0.7 + 0.6*id); emi = mix(b, c, h*h)*h*h*3.6; rough = 0.8; }
  else if (uPat == 8) { metal = 1.0; rough = 0.24 + 0.16*id + 0.22*e; k = mix(a, c, id*0.5)*(0.80 + 0.35*id); k = mix(k, b, smoothstep(0.5, 0.95, e)*0.7); }
  else if (uPat == 9) { k = a; rough = 0.42; vec2 s = gl_FragCoord.xy/uRes.y*46.0; vec2 g = floor(s), q = fract(s) - 0.5; float r1 = rnd(g); float star = r1 > 0.90 ? smoothstep(0.20, 0.0, length(q - (vec2(rnd(g + 3.1), rnd(g + 7.7)) - 0.5)*0.6))*(0.5 + 0.5*sin(uTime*2.0 + r1*90.0)) : 0.0; float n = fbm3(vec3(gl_FragCoord.xy/uRes.y*5.0, uTime*0.12), 4); emi = b*pow(n, 3.0)*0.8 + mix(b, c, r1)*star*3.0 + mix(b, c, 0.5 + 0.5*sin(uTime*1.3 + z*9.0))*smoothstep(0.78, 1.0, e)*0.5; }
  else if (uPat == 10) { float w = 1.0 - nv; k = a*(0.8 + 0.5*id); rough = 0.32; emi = vec3(0.0); vec3 s = mix(b, c, smoothstep(0.25, 0.85, w + 0.25*sin(t*3.0 + id*4.0))); k += s*(0.25 + 0.75*w)*0.75*smoothstep(0.1, 0.5, t); metal = 0.35; }
  else if (uPat == 11) { k = mix(a, c, id*0.6); k = mix(k, b, smoothstep(0.45, 0.95, e)*0.55); float g = rnd(floor(p.xy*430.0) + floor(p.z*430.0)); emi = vec3(0.8,0.95,1.1)*step(0.994, g)*pow(sat(sin(uTime*1.5 + g*4000.0 + nv*24.0)), 8.0)*1.4; }
  else if (uPat == 12) { k = mix(k, c, id*0.4); float n = fbm3(p*vec3(9.0, 3.2, 9.0) + vec3(0.0, uTime*0.02, 0.0), 4), w = smoothstep(0.50, 0.58, n + smoothstep(0.62, 0.10, z)*0.20 + 0.05*e); vec2 d = vec2(atan(p.x, p.z)*7.0, p.y*3.2 + uTime*0.20); float dr = smoothstep(0.80, 0.92, vnoise(vec3(d.x*1.0, d.y*0.35, 3.0)))*smoothstep(0.55, 0.35, abs(fract(d.x) - 0.5)); w = max(w, dr*0.9); k = mix(k, b*(0.6 + 0.6*id), w); rough = mix(rough, 0.16, w); emi = b*w*0.10*(0.6 + 0.4*sin(uTime*1.6)); }
  else if (uPat == 13) { k = a*(0.7 + 0.6*id); float n = fbm3(p*4.0 + vec3(0.0, -uTime*0.35, 0.0), 3); emi = b*smoothstep(0.70, 1.0, e)*smoothstep(0.52, 0.75, n)*1.5; }
  else if (uPat == 15) { float w = 1.0 - nv; k = mix(a*(0.7 + 0.6*id), b, smoothstep(0.25, 0.95, w + 0.35*id)); metal = 0.45; rough = 0.30; if (z < 0.20) { float r = length(vec2(x*0.72, (t - 0.70)*2.1)); k = mix(b*(0.5 + 0.4*id), c, smoothstep(0.62, 0.50, r)); k = mix(k, vec3(0.01,0.30,0.36), smoothstep(0.44, 0.37, r)); k = mix(k, vec3(0.015,0.02,0.22), smoothstep(0.27, 0.20, r)); emi = vec3(0.02,0.45,0.40)*smoothstep(0.44, 0.37, r)*smoothstep(0.20, 0.30, r)*0.35; } }
  else if (uPat == 16) { float s = sin((p.y*1.3 + abs(p.x)*1.2 + p.z*1.6)*24.0 + 5.0*vnoise(p*7.0)) + 0.5*vnoise(p*26.0) - 0.25; k = mix(mix(a, c, id*0.5), b, smoothstep(0.30, 0.55, s)); }
  else if (uPat == 17) { k = a*(0.7 + 0.6*id); float n = fbm3(p*vec3(5.0, 4.0, 5.0) + vec3(0.0, uTime*0.22, floor(uTime*3.0)*0.37), 4), l = pow(1.0 - abs(n*2.0 - 1.0), 20.0), f = 0.35 + 0.65*step(0.45, fract(sin(floor(uTime*8.0)*12.9)*437.5)); emi = mix(b, c, l)*l*3.4*f + b*smoothstep(0.80, 1.0, e)*0.10; }
  else if (uPat == 18) { vec3 cc = cells3(p*vec3(12.0, 11.0, 12.0)); float r = smoothstep(0.17, 0.24, cc.x)*smoothstep(0.46, 0.36, cc.x)*step(0.30, vnoise(p*30.0)); k = mix(mix(a, c, id*0.6), a*0.62, smoothstep(0.34, 0.22, cc.x)); k = mix(k, b, r); }
  else if (uPat == 19) { k = a*(0.6 + 0.9*id); rough = 0.35; metal = 0.25; vec3 cc = cells3(p*vec3(13.0, 11.0, 13.0)); float pu = 0.35 + 0.65*pow(0.5 + 0.5*sin(uTime*1.6 - p.y*7.0 + cc.z*5.0), 2.0); emi = mix(b, c, cc.z)*smoothstep(0.17, 0.04, cc.x)*step(0.25, cc.z)*3.4*pu + mix(c, b, cc.z)*smoothstep(0.72, 1.0, e)*0.42*pu; }
  else if (uPat == 20) { metal = 0.9; rough = 0.34 + 0.1*id; k = a*(0.75 + 0.5*id); vec3 g = p*15.0, f = abs(fract(g) - 0.5), i = floor(g); float r1 = rnd(i.xy + i.z*3.1), ln = smoothstep(0.060, 0.026, r1 < 0.40 ? f.y : r1 < 0.72 ? f.x : r1 < 0.88 ? f.z : 1.0), nd = smoothstep(0.15, 0.10, length(f.xy))*step(0.70, rnd(i.xy*1.7 + i.z)); float fl = pow(0.5 + 0.5*sin(uTime*3.0 - p.y*18.0 + rnd(i.xz)*6.0), 4.0); emi = (mix(b, c, fl)*ln*(0.20 + 1.9*fl) + c*nd*1.6)*0.9; }
  else if (uPat == 21) { float v = p.y*21.0 + 0.55*sin(p.x*7.0 + floor(p.y*21.0)*1.7) + 0.3*p.z*5.0, f = fract(v), q = rnd(vec2(floor(v), 3.0)); k = mix(a, c, q)*(0.62 + 0.38*smoothstep(0.0, 0.22, f)*smoothstep(1.0, 0.90, f)); k = mix(k, b, smoothstep(0.52, 0.78, fbm3(p*7.0, 3))*0.55); }
  else if (uPat == 22) { float s = vnoise(vec3(x*7.0, t*2.0, id*40.0)); k = mix(b, mix(a, c, id), smoothstep(0.18, 0.62, s)); k *= 0.75 + 0.5*vnoise(p*vec3(80.0, 9.0, 80.0)); }
  else if (uPat == 23) { float w = 1.0 - nv; k = mix(a*(0.7 + 0.6*id), c, 0.75*w*w); float g = smoothstep(0.58, 0.74, e); k = mix(k, b, g); metal = g*0.95; rough = mix(0.45, 0.22, g); emi = b*g*pow(sat(sin(uTime*1.1 + z*11.0 + id*2.0)), 14.0)*1.2; }
  else if (uPat == 24) { float n = fbm3(p*6.5, 4) + (id - 0.5)*0.14, r = smoothstep(0.46, 0.54, n); k = mix(mix(a, c, id), b*(0.5 + 0.8*vnoise(p*40.0)), r); metal = 1.0 - r*0.9; rough = mix(0.36, 0.92, r); k *= 1.0 - 0.35*smoothstep(0.75, 1.0, e); }
  else if (uPat == 25) { float s = smoothstep(-0.22, 0.22, sin(p.y*27.0 + p.z*10.0 + 0.25*sin(p.x*14.0))); k = mix(b, mix(a, c, id), s); rough = 0.40; metal = 0.15; }
  else if (uPat == 26) { k = mix(a, c, vnoise(p*6.0 + vec3(0.0, -uTime*0.3, 0.0)))*(0.6 + 0.7*id); vec3 q = p*vec3(6.2, 7.4, 6.2), i = floor(q), f = fract(q) - 0.5; float r1 = rnd(i.xy + i.z*7.3), op = smoothstep(-0.2, 0.25, sin(uTime*(0.5 + r1) + r1*40.0))*step(0.42, r1), al = abs(f.y)/max(0.02, 0.24*op*(1.0 - pow(abs(f.x)/0.40, 2.0))); float ey = step(abs(f.x), 0.39)*smoothstep(1.0, 0.72, al)*step(0.05, op); emi = mix(b*2.4, vec3(0.02), smoothstep(0.075, 0.045, abs(f.x + 0.05*sin(uTime*0.8 + r1*9.0))))*ey; }
  else if (uPat == 27) { k = a*(0.8 + 0.4*id); rough = 0.4; float an = atan(p.x, -p.z)*7.0, cl = floor(an), yy = p.y > 0.55 ? (p.y - 0.72)/0.72 : -p.y*3.1, lv = 0.24 + 0.34*(0.5 + 0.5*sin(uTime*(3.2 + rnd(vec2(cl, 1.0))*4.0) + cl*2.1)) + 0.30*pow(0.5 + 0.5*sin(uTime*6.28), 6.0); float lit = step(yy, lv)*step(0.30, fract(yy*17.0))*step(0.16, fract(an)); emi = mix(b, c, sat(yy*1.5))*lit*1.7 + c*smoothstep(0.85, 1.0, e)*0.06; }
  else if (uPat == 28) { float n = vnoise(p*9.0) + 0.4*vnoise(p*27.0) + (id - 0.5)*0.3; k = n > 0.92 ? c : n > 0.60 ? a : b; k *= 0.7 + 0.6*vnoise(p*60.0); }
  else if (uPat == 29) { k = mix(a, a*2.2, id*0.7)*(1.0 - 0.3*e); rough = 0.40; float q = max(smoothstep(0.13, 0.03, abs(x)), smoothstep(0.80, 0.94, e)*0.9), w = pow(0.5 + 0.5*sin(z*15.0 + uTime*1.7 + id*0.8), 5.0); k = mix(k, b, q); metal = q; rough = mix(rough, 0.2, q); emi = (c*q*(0.15 + 2.8*w) + c*pow(w, 2.0)*smoothstep(0.2, 0.9, e)*0.7)*1.1; }
  else if (uPat == 30) { k = mix(a, c, id*0.7)*(1.0 - 0.14*e); float g = smoothstep(0.62, 0.74, t)*smoothstep(0.30, 0.42, 1.0 - z*0.6); k = mix(k, b, g); metal = g*0.95; rough = mix(0.62, 0.26, g); }
  else if (uPat == 32) { k = mix(a, c, id*0.7)*(0.55 + 0.6*vnoise(p*13.0)); float n = fbm3(p*4.3 + 7.0, 4) + 0.10*(id - 0.5), bald = smoothstep(0.50, 0.565, n), vn = 1.0 - abs(2.0*vnoise(p*21.0) - 1.0); vec3 fl = mix(vec3(0.155,0.062,0.048), vec3(0.21,0.19,0.13), vnoise(p*8.0)); fl = mix(fl, vec3(0.045,0.012,0.030), smoothstep(0.86, 0.97, vn)*0.85); k = mix(k, fl, bald); k = mix(k, b*0.5, smoothstep(0.60, 0.80, e)*0.6*(1.0 - bald)); k = mix(k, vec3(0.055,0.003,0.002), smoothstep(0.52, 0.66, fbm3(p*vec3(9.0,3.4,9.0) - 5.0, 3) + 0.22*smoothstep(0.55, 0.0, z))*0.9); rough = mix(0.86, 0.40, bald); }
  else if (uPat == 31) { k = mix(a, c, id*0.5); float n = fbm3(p*5.0, 4) + 0.25*e; k = mix(k, b, smoothstep(0.42, 0.70, n)*0.95); }
  return k; }`;
const frag = feathers => HEAD + NOISE + LIGHT + LIFT + PROBE + TONE + `
in vec3 vP, vN, vL, vG, vC; in vec4 vF; flat in int vM; layout(location=0) out vec4 o; uniform vec4 uFlash; uniform vec3 uRim, uC[3]; uniform float uFace, uEye; uniform float uFade, uShield, uTonic, uBlood; uniform vec2 uRes;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(41.7, 289.1)))*43758.5453); }
${feathers}
void main(){
  if (uFade < 0.999 && ign(gl_FragCoord.xy) > uFade) discard; int m = vM; vec3 n = normalize(vN)*(gl_FrontFacing ? 1.0 : -1.0), gn = n, alb = vC; vec3 V = normalize(uCam - vP); float nv0 = sat(dot(n, V));
  float rough = 0.85, metal = 0.0, sss = 0.0, spec = 1.0, ao = 1.0, h = 0.0, hs = 1.0; vec3 emi = vec3(0.0), sc = vec3(0.0); float fp = length(fwidth(vL)), near = smoothstep(0.0040, 0.0010, fp), mid = smoothstep(0.022, 0.006, fp);
#if SET > 0
  if (m == 0 && uSkin > 0) { alb = hide(vL, n, V, nv0, vC, near, rough, metal, emi, h, hs, sss, sc, spec); }
  else if (m > 10) {
    if (m == 11) { float x = vF.x, t = vF.y, id = fract(vF.w), q = fbm3(vL*6.0 + vec3(id*9.0, -uTime*1.25, 0.0), 3), al = smoothstep(0.30, 0.80, q + 0.42 - abs(x)*0.60 - t*0.62)*smoothstep(0.0, 0.10, t); if (ign(gl_FragCoord.xy + mod(floor(uTime*30.0), 8.0)*5.3) > al*0.80) discard; emi = vC*(0.5 + 1.9*q)*(1.25 - 0.75*t); alb = vec3(0.0); }
    else if (m == 13) { vec3 r = reflect(-V, n); float f = nv0; emi = min(probe(r), vec3(0.9))*0.25 + min(probe(refract(-V, n, 0.66)), vec3(0.9))*vC*0.45 + vC*pow(1.0 - f, 2.0)*0.30 + hue(f*1.5 + vL.y*2.0)*pow(1.0 - f, 1.5)*0.18; alb = vC*0.15; rough = 0.05; spec = 2.2; }
    else { alb = vec3(0.004); rough = 0.05; spec = 2.2; emi = vC*pow(1.0 - nv0, 2.5)*0.55; }
  }
#else
  if (m == 0 && uPat == 14) { alb = uC[0]*(0.86 + 0.20*vnoise(vL*vec3(16.0, 7.0, 16.0))); float w = vnoise(vL*vec3(22.0, 9.0, 22.0)); h = w*1.6; rough = 0.42; spec = 1.2; sss = 0.15; sc = alb; float sm = smoothstep(0.012, 0.004, abs(vL.x))*step(vL.z, 0.0); alb = mix(alb, uC[1], sm*0.8); }
#endif
  else if (m == 0) { // rows of overlapping feathers: the row nearer the head lies on top
    float u = vF.x, v = vF.y, x = 0.0, t = 0.0, e = 0.0, id = 0.5, cover = 0.0, prev = 0.0; float r0 = floor(v); bool hit = false; for (int q = -1; q <= 1; q++) { float r = r0 + float(q), of = 0.5*mod(abs(r), 2.0), cx = floor(u + of), jx = (fract(u + of) - 0.5)*2.0, rn = rnd(vec2(cx, r)); jx += (rn - 0.5)*0.12; float tip = r + 1.02 + 0.66*sqrt(max(0.0, 1.0 - jx*jx*0.92)) + (rn - 0.5)*0.26, d = tip - v; if (d > 0.0) { x = jx; id = rn; t = clamp(1.0 - d/1.72, 0.0, 1.0); e = sat(1.0 - min(d*1.5, (1.0 - abs(jx))*1.9)); cover = prev; hit = true; break; } prev = sat(1.0 + d*3.2); }
    alb = plume(x, t, e*mid, vF.z, mix(0.5, id, mid), vL, nv0, rough, metal, emi); float barb = sin((v*0.9 - abs(x)*0.55)*74.0)*0.35, quill = smoothstep(0.07, 0.0, abs(x)); h = (0.55*t - 0.42*x*x + barb*0.035*near + quill*0.10*near + 0.25*vnoise(vL*70.0)*near)*mid; hs = 3.4; ao *= 1.0 - 0.46*cover*mid; ao *= 1.0 - 0.10*(1.0 - t)*mid; alb *= 1.0 + 0.05*barb*near; sss = metal > 0.5 ? 0.0 : 0.30; sc = alb*vec3(1.1, 0.92, 0.80); spec = metal > 0.1 ? 1.2 : 0.55; if (metal < 0.1 && SET == 0) rough = max(rough, uPat == 12 ? rough : 0.74); if (uPat == 21) { h *= 0.15; ao = 1.0; } }
  else if (m == 1) { float x = vF.x, t = vF.y, id = fract(vF.w), nk = vnoise(vec3(t*13.0, id*77.0, 1.0)), wd = sqrt(max(0.0, 1.0 - pow(max(0.0, (t - 0.55)/0.45), 2.4)))*(0.93 + 0.07*sin(t*90.0 + abs(x)*20.0)); wd *= 1.0 - 0.30*smoothstep(0.72, 0.80, nk)*smoothstep(0.35, 0.75, abs(x)); if (abs(x) > wd) discard; float e = smoothstep(0.35, 1.0, max(abs(x)/max(wd, 0.05), smoothstep(0.75, 1.0, t)));
#if SET > 0
  if (uSkin > 0) { alb = hide(vL + id*0.05, n, V, nv0, vC, near, rough, metal, emi, h, hs, sss, sc, spec); alb *= 1.0 - 0.25*e; } else
#endif
  { alb = plume(x, t, e, vF.z, id, SET > 0 ? vL : vL + id*0.13, nv0, rough, metal, emi); float barb = sin((t*7.0 - abs(x)*1.1)*46.0)*0.35, quill = smoothstep(0.10, 0.02, abs(x)); alb *= 1.0 + 0.09*barb*near; alb = mix(alb, alb*0.55 + 0.05, quill*0.55*mid); h = (barb*0.10*near + quill*0.8*mid - x*x*0.4); hs = 2.4; ao = 0.62 + 0.38*smoothstep(0.0, 0.55, t); sss = metal > 0.5 ? 0.0 : 0.45; sc = alb*vec3(1.1, 0.92, 0.80); spec = metal > 0.1 ? 1.2 : 0.6; if (metal < 0.1 && SET == 0) rough = max(rough, uPat == 12 ? rough : 0.66); } }
  else if (m == 2) { float b1 = vnoise(vL*150.0), b2 = vnoise(vL*380.0); alb *= 0.70 + 0.55*vnoise(vL*38.0); h = b1 + 0.6*b2*near; hs = 2.0; rough = 0.50; sss = 0.85; sc = alb*vec3(1.2, 0.4, 0.3); if (uPat == 7 || uFace > 1.5) emi = vC*(1.2 + 0.5*sin(uTime*3.0 + vL.z*30.0)); if (uPat == 8 || uFace == 1.0) { metal = 1.0; rough = 0.3; sss = 0.0; } }
  else if (m == 3) { vec2 q = vec2(vL.y*54.0, atan(vL.x, vL.z)*2.6); q.y += 0.5*mod(floor(q.x), 2.0); vec2 f = fract(q) - 0.5; float sd = smoothstep(0.5, 0.36, max(abs(f.x), abs(f.y))), leg = step(vL.y, 0.09)*step(length(vL.xz), 0.24)*step(vL.y, 0.5); sd = mix(1.0, sd, leg*near); alb *= (0.78 + 0.32*vnoise(vL*70.0))*(0.62 + 0.38*sd); h = sd*0.9 + 0.3*vnoise(vL*120.0); hs = 1.2; rough = 0.42; sss = 0.30; sc = alb*vec3(1.2, 0.7, 0.4); if (uPat == 8 || uFace == 1.0) { metal = 1.0; rough = 0.28; sss = 0.0; } }
  else if (m == 4) { float a = acos(clamp(abs(vG.x), 0.0, 1.0)); alb = mix(vC*1.1, vC*0.35, smoothstep(0.55, 0.95, a) + 0.25*sin(atan(vG.y, vG.z)*26.0)); alb = mix(vec3(0.004), alb, smoothstep(0.36, 0.42, a)); alb = mix(alb, vec3(0.02,0.012,0.01), smoothstep(0.98, 1.08, a)); rough = 0.06; spec = 1.7; if (uPat == 9 || uPat == 13 || uPat == 7 || uPat == 12 || uPat == 8 || uPat == 17 || uPat == 19 || uPat == 20 || uPat == 21 || uPat == 26 || uPat == 27 || uPat == 29 || uPat == 32 || uFace > 2.5 || uEye > 0.5) emi = vC*smoothstep(0.40, 0.5, a)*smoothstep(1.0, 0.85, a)*(uPat == 12 || uPat == 8 ? 1.6 : 3.0); }
  else if (m == 5) { vec3 w = vL*1500.0; float wv = (sin(w.x + w.z)*sin(w.y))*smoothstep(0.0011, 0.0004, fp); h = wv*0.10 + vnoise(vL*26.0)*1.6 + 0.4*vnoise(vL*vec3(70.0,30.0,70.0)); hs = 1.2; alb *= 0.80 + 0.30*vnoise(vL*18.0) + 0.05*wv; float d = smoothstep(0.55, 0.8, fbm3(vL*5.0, 3)); alb = mix(alb, alb*0.62 + vec3(0.012,0.010,0.007), d*0.7); rough = 0.90; sss = 0.08; sc = alb; spec = 0.6; }
  else if (m == 6) { float sc1 = vnoise(vL*vec3(60.0, 22.0, 60.0)), wear = smoothstep(0.70, 0.86, fbm3(vL*13.0, 4) + 0.10*vnoise(vL*90.0)); alb *= 0.82 + 0.25*sc1; alb = mix(alb, alb*1.7 + 0.03, wear*0.55); rough = 0.46 + 0.22*sc1 - wear*0.12; h = vnoise(vL*260.0)*0.35*near + sc1*0.2; }
  else if (m == 7) { metal = 1.0; rough = 0.26 + 0.24*vnoise(vL*42.0); alb *= 0.75 + 0.4*vnoise(vL*20.0); }
  else if (m == 8) { emi = vC*(2.4 + 0.5*sin(uTime*3.1)); alb = vC*0.1; rough = 0.2; }
  else if (m == 9) { rough = 0.07; spec = 1.6; alb *= 0.35; metal = 0.25; if (vC.b > 0.25) { alb = vC*0.5; if (ign(gl_FragCoord.xy + 7.0) < 0.52) discard; } }
  else { float b = fbm3(vL*24.0, 3); alb *= 0.62 + 0.62*b; h = b*1.2; rough = 0.62; sss = 0.25; sc = alb; ao = 0.75 + 0.25*b; }
  if (h != 0.0) { vec3 dx = dFdx(vP), dy = dFdy(vP), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2)*0.0030*hs; float gl = length(g), mx = abs(det)*(m < 2 ? 0.50 : 1.30); /* the step from one feather to the next must not tip the surface over */ if (gl > mx) g *= mx/gl; vec3 q = normalize(abs(det)*n - g); if (!any(isnan(q))) n = q; }
  if (uBlood > 0.0) { float q = fbm3(vL*6.0 + 3.0, 4) + 0.10*vnoise(vL*60.0), w = smoothstep(0.66, 0.72, q + uBlood*0.09); alb = mix(alb*(1.0 - 0.35*smoothstep(0.52, 0.66, q)*uBlood), vec3(0.085,0.002,0.002), w); rough = mix(rough, 0.30, w); sss *= 1.0 - w; metal *= 1.0 - w; emi *= 1.0 - w; }
  Surf s; s.p = vP; s.n = n; s.v = V; s.alb = alb; s.rough = rough; s.metal = metal; s.ao = ao; s.E = probe(n);
#ifdef VIEW
  { float am = dot(s.E, vec3(0.333)); s.E = s.E*1.3 + (0.05 + am*0.45)*(0.35 + 0.65*sat(dot(n, normalize(V + vec3(0.0,0.9,0.0))))); }
#endif
  s.sss = sss; s.sssCol = sc; s.spec = spec; vec3 c = shade(s, sunShadow(vP, gn));
  float nv = sat(dot(m < 2 ? normalize(n + gn*1.5) : n, V)), fr = pow(1.0 - nv, 3.2); c += fr*(probe(reflect(-V, n))*0.22*(0.25 + alb) + uRim*0.45)*(m == 8 ? 0.0 : ao); c += emi;
  if (uShield > 0.0) { float b = smoothstep(0.75, 1.0, sin(vP.y*26.0 - uTime*7.0)*0.5 + 0.5); c = mix(c, vec3(0.32,0.52,0.72), uShield*(0.12 + fr*0.60 + b*0.10)); } if (uTonic > 0.0) c += vec3(0.30,0.75,0.25)*uTonic*(fr*1.1 + 0.05); if (uFade < 0.999) c = mix(c, vec3(0.30,0.45,0.55)*(0.25 + fr*1.6), 0.6);
  #if uPat == 65
  { float lt = dot(gn, uSun)*0.5 + 0.5, l = dot(s.E, vec3(0.33)) + 0.35; vec2 q = fract(gl_FragCoord.xy/7.0) - 0.5; c = alb*l*(lt > 0.52 ? 1.55 : lt > 0.34 ? (length(q) < 0.27 ? 0.95 : 1.40) : 0.92) + emi; float ink = sat(dot(gn, V)); c = mix(vec3(0.004), c, smoothstep(0.24, 0.30, ink)); }
  #endif
  c = mix(c, uFlash.rgb*(0.62 + 0.55*fr + 0.16*nv), uFlash.a); o = finish(c, 1.0); }`;

/** Only the lines about one pattern. The full list made every bird's shader several times longer than it had to be. */
function only(src, pat) {
  const out = []; let hit = false; for (const l of src.split('\n')) { const m = /^\s*(else )?if \((uPat == \d+(?: \|\| uPat == \d+)*)\) (.*)$/.exec(l), e = /^  else (\{.*)$/.exec(l); if (m) { if (!m[1]) hit = false; if (!hit && m[2].match(/\d+/g).some(n => +n === pat)) { hit = true; out.push('  ' + m[3]); } } else if (e) { if (!hit && pat) out.push('  ' + e[1]); hit = true; } else out.push(l); } return out.join('\n');
}
const FS = new Map(), fsOf = p => { let q = FS.get(p.pat); if (!q) FS.set(p.pat, q = frag(only(p.set ? COMMON + SETS[p.set] : OLD, p.pat))); return q; }, METAL = new Set(['gold', 'rank', 'mech', 'gears']), LIT = new Set(['lava', 'sun', 'plasma', 'hell', 'neon', 'holo']);
const PALC = new Map(); function pal(id) { let p = PALC.get(id); if (!p) { const S = birdOf(id), pat = PAT[S.pat] || 1; PALC.set(id, p = { pat, set: setOfPat(pat), skin: HIDE.has(pat) ? S.bare ? 1 : 2 : 0, face: METAL.has(S.pat) ? 1 : LIT.has(S.pat) ? 2 : 0, eye: S.lit ? 1 : 0, c: S.c.map(h => new THREE.Vector3(...lin(h))) }); } return p; }
const PLAIN = { pat: 0, set: 0, skin: 0 }, keyOf = (p, view) => 'bird:' + p.pat + ':' + p.skin + (view ? ':v' : ''), late = new Set(); let brew = null;
export const setBrew = b => { brew = b; };
/** Give a material the shader of one pattern. */
function wear(m, p) { m.defines = { ...(m.view ? { VIEW: 1 } : {}), SET: p.set, uPat: p.pat, uSkin: p.skin }; m.fragmentShader = sound(fsOf(p)); m.needsUpdate = true; }
const raw = (p, view) => { const m = shader(VS, fsOf(p), { side: THREE.DoubleSide, defines: { ...(view ? { VIEW: 1 } : {}), SET: p.set, uPat: p.pat, uSkin: p.skin }, uniforms: { uFace: { value: 0 }, uEye: { value: 0 }, uBones: { value: new Float32Array(16 * BONES) }, uC: { value: pal('recruit').c }, uFlash: { value: new THREE.Vector4(1.25, 0.03, 0.02, 0) }, uRim: { value: new THREE.Vector3() }, uFade: { value: 1 }, uShield: { value: 0 }, uTonic: { value: 0 }, uBlood: { value: 0 }, uSH: { value: STUDIO }, uVPV: { value: new THREE.Matrix4() } } }); m.view = view; return m; };
/** Is this bird's shader built? If not it is asked for. Until then it walks around in its plain colour. */
export const birdReady = (id, view = false, first = false) => { const p = pal(id); return !brew || brew.ask(keyOf(p, view), () => raw(p, view), birdGeo('recruit', view ? 'w' : 1), first); };
export const birdNeed = (id, view = false, first = true) => { const p = pal(id); return brew.need(keyOf(p, view), () => raw(p, view), birdGeo('recruit', view ? 'w' : 1), first); };
export function bodyMaterial(id, view = false) { const m = raw(PLAIN, view); m.on = PLAIN; m.addEventListener('dispose', () => late.delete(m)); paint(m, id); return m; }
export function paint(m, id) { const p = pal(id), u = m.uniforms; m.bird = id; u.uFace.value = p.face; u.uEye.value = p.eye; u.uC.value = p.c; const q = birdReady(id, m.view) ? p : PLAIN; if (q === p) late.delete(m); else late.add(m); if (m.on.pat !== q.pat || m.on.skin !== q.skin) { m.on = q; wear(m, q); } }
const hullMat = (bones, col, w, fade) => shader(VS, HEAD + 'uniform vec4 uCol; uniform float uFade; in vec4 vF; flat in int vM; layout(location=0) out vec4 o; void main(){ if (uFade < 0.999) discard; if (vM == 1 || vM == 9 || vF.w > 1.5) discard; o = uCol; }', { defines: { HULL: 1 }, side: THREE.BackSide, uniforms: { uBones: bones, uCol: col, uPxW: w, uFade: fade } });
const shadowMat = bones => shader(VS, 'precision highp float; flat in int vM; void main(){ if (vM == 11) discard; }', { uniforms: { uBones: bones }, colorWrite: false, side: THREE.DoubleSide });

/** One of every material birds are drawn with, so their programs can be compiled before anybody walks in. */
export const spares = () => { const b = { value: new Float32Array(16 * BONES) }, v = new THREE.Vector4(); return [raw(PLAIN, false), raw(PLAIN, true), hullMat(b, { value: v }, { value: 1 }, { value: 1 }), shadowMat(b), gunHull(v), gunShadow(), lensMaterial(true), lensMaterial(false)]; };
const cache = new Map();
/** Meshes shared by everyone wearing the same skin: lod 0 up close, 1 far away, 'w' the first-person wings. */
export function birdGeo(id, lod = 0) { id = String(id).split('~')[0]; const k = id + lod; let c = cache.get(k); if (!c) cache.set(k, c = lod === 'w' ? buildWings(id) : buildChicken(id, lod)); return c; }
/** The same, but never waits: null until a helper thread has built it. */
const asked = new Set(); let hand = null, slow = [];
function helper() { if (hand !== null) return hand; try { hand = new Worker(new URL('./birdwork.js', import.meta.url), { type: 'module' }); hand.onmessage = e => { const [id, lod, a, ix] = e.data, k = id + lod; if (!a) { slow.push([id, lod]); return; } if (cache.has(k)) return; const g = geom(a, ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); cache.set(k, g); }; hand.onerror = () => { hand = false; for (const k of asked) if (!cache.has(k)) slow.push([k.slice(0, -1), +k.slice(-1)]); }; } catch { hand = false; } return hand; }
export function birdSoon(id, lod) { id = String(id).split('~')[0]; const k = id + lod, c = cache.get(k); if (c) return c; if (!asked.has(k)) { asked.add(k); const h = helper(); if (h) h.postMessage([id, lod]); else slow.push([id, lod]); } return null; }
/** Without helper threads, build at most one body per frame here. */
export function birdTick() { for (const m of late) if (birdReady(m.bird, m.view)) paint(m, m.bird); while (slow.length) { const [id, lod] = slow.shift(); if (!cache.has(id + lod)) { birdGeo(id, lod); return; } } }

const V = () => ({ x: 0, y: 0, z: 0 }), A = V(), Bp = V(), C = V(), D = V(), E = V(), F = V(), GM = new Float32Array(16), GM2 = new Float32Array(16), CH = new Float32Array(16), FR = new Float32Array(16 * 6), PIV = V();
export const EMOTES = ['Salute', 'Crow', 'Peck', 'Wing Flap', 'Scratch', 'Sit', 'Point', 'Victory'];
/** Bone matrix from a joint frame: move the joint back to where it was modelled. */
function bind(b, i, f, o, j) { for (let k = 0; k < 12; k++) b[i * 16 + k] = f[o + k]; const q = J[j]; for (let r = 0; r < 3; r++) b[i * 16 + 12 + r] = f[o + 12 + r] - (f[o + r] * q[0] + f[o + 4 + r] * q[1] + f[o + 8 + r] * q[2]); b[i * 16 + 15] = 1; }
const rel = (a, b) => [J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]], R12 = rel(1, 2), RN = rel(15, 1), RM = rel(16, 15), RH = rel(0, 16), RT = rel(17, 2);

export class Character {
  constructor(look, num, { outline = true, shadow = true, soon = false } = {}) {
    this.look = look; this.num = num; this.id = dressOf(look); this.soon = soon; const g = this._geo(0), g1 = outline || shadow ? this._geo(1) : null; this.mat = bodyMaterial(this.id); this.bones = this.mat.uniforms.uBones.value; this.mesh = new THREE.Mesh(g, this.mat); this.group = new THREE.Group(); this.group.add(this.mesh); this.casters = new THREE.Group(); this.col = new THREE.Vector4(1, .06, .09, 1); this.pxw = { value: 1.5 }; this.lod = 0;
    if (outline) { this.hull = new THREE.Mesh(g1, hullMat(this.mat.uniforms.uBones, { value: this.col }, this.pxw, this.mat.uniforms.uFade)); this.hull.renderOrder = 1; this.hull.layers.set(1); this.group.add(this.hull); } if (shadow) this.casters.add(this.sh1 = new THREE.Mesh(g1, shadowMat(this.mat.uniforms.uBones)));
    this.gun = new THREE.Group(); this.group.add(this.gun); this.gunS = new THREE.Group(); this.casters.add(this.gunS); this.gunId = null; this.grp = IDENT.slice(); this.muzzle = V(); this.s = { ph: Math.random() * 6, legYaw: 0, run: 0, slide: 0, air: 0, lean: 0, aim: 1, twist: .4, land: 0, bank: 0, em: 0, ek: 0, tail: 0, tv: 0, bodyYaw: null, turn: 0, hang: 0, sq: 0, blink: 0 }; this.dead = null; this.flash = 0;
    for (const m of [this.mesh, this.hull, ...this.casters.children]) if (m) { m.frustumCulled = false; m.matrixAutoUpdate = false; } this.group.matrixAutoUpdate = this.casters.matrixAutoUpdate = this.gun.matrixAutoUpdate = this.gunS.matrixAutoUpdate = false;
  }
  setLook(look, num) { this.num = num; const id = dressOf(look); this.look = look; this.arm = null; if (id === this.id) return; this.id = id; paint(this.mat, id); this._dress(); }
  /** The body for a level of detail; while it is still being built, whatever is ready. */
  _geo(l) { if (!this.soon) return birdGeo(this.id, l); const g = birdSoon(this.id, l); if (g) return g; this.bare = true; return cache.get(this.id.split('~')[0] + (1 - l)) || birdGeo('recruit', 1); }
  _dress() { this.bare = false; this.mesh.geometry = this._geo(this.lod); if (this.hull || this.sh1) { const g = this._geo(1); if (this.hull) this.hull.geometry = g; if (this.sh1) this.sh1.geometry = g; } }
  /** Fewer triangles for birds far away. */
  detail(l) { if (l !== this.lod || this.bare) { this.lod = l; this._dress(); } }
  setGun(id, skin, mods = '') {
    const k = id + ':' + skin + ':' + mods; if (k === this.gunId) return; this.gunId = k; this.gunKind = id; for (const g of [this.gun, this.gunS]) for (const c of g.children.splice(0)) { if (c.material) c.material.dispose(); } this.gm = this.gmesh = this.ghull = null; this.g2 = null; if (!id) { this.meta = null; return; } const m = model((WEAPONS[id] || {}).body || id, mods); if (!m) return;
    const gm = gunMaterial(skin || 'stock', false, m.meta.tone), mk = (geo, mat, to, ord) => { mat.uniforms.uGrp.value = this.grp; mat.uniforms.uSize.value = m.size; const q = new THREE.Mesh(geo, mat); q.matrixAutoUpdate = false; q.frustumCulled = false; if (ord) q.renderOrder = ord; to.add(q); return q; }; gm.uniforms.uFlash = this.mat.uniforms.uFlash; gm.uniforms.uFade = this.mat.uniforms.uFade; gm.uniforms.uSH = this.mat.uniforms.uSH; this.gm = gm; this.gmesh = mk(m.low, gm, this.gun); this.meta = m.meta; this.gsize = m.size; if (this.hull) { this.ghull = mk(m.low, gunHull(this.col), this.gun, 1); this.ghull.material.uniforms.uPxW.value = 1.4; this.ghull.layers.set(1); } if (this.sh1) mk(m.low, gunShadow(), this.gunS); if ((WEAPONS[id] || {}).dual) { this.g2 = [mk(m.low, gm, this.gun)]; if (this.hull) { const q = new THREE.Mesh(m.low, this.ghull.material); q.matrixAutoUpdate = false; q.frustumCulled = false; q.renderOrder = 1; q.layers.set(1); this.gun.add(q); this.g2.push(q); } if (this.sh1) this.g2.push(mk(m.low, this.gunS.children[0].material, this.gunS)); }
  }
  dispose() { this.mat.dispose(); if (this.hull) this.hull.material.dispose(); if (this.sh1) this.sh1.material.dispose(); if (this.gm) this.gm.dispose(); this.group.removeFromParent(); this.casters.removeFromParent(); }
  setRim(c) { this.mat.uniforms.uRim.value.set(...c); }

  // -------------------------------------------------------------------------------------------------------------- pose
  /** a: { x, y, z, yaw, pitch, vx, vz, ground, sliding, reload, melee, emote, swap, ads, hang }, w: weapon data, t: seconds. */
  pose(a, w, dt, t) {
    const s = this.s, b = this.bones, sp = Math.hypot(a.vx, a.vz), cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), fwd = -(a.vx * sy + a.vz * cy), side = a.vx * cy - a.vz * sy, em = a.emote ? a.emote.k : -1, et = a.emote ? t - a.emote.t : 0, melee = !!(w && w.melee), pistol = !!(w && w.slot === 1);
    const war = w && (w.style === 'spear' || w.style === 'bow' || w.style === 'throw') ? w.style : '', mo = a.mount ? 1 : 0; if (this.arm == null) this.arm = hasShield(this.look); const shd = this.arm && war !== 'bow'; s.run = damp(s.run, a.ground && !a.sliding && !mo ? sat(sp / 7) : 0, 13, dt); s.slide = damp(s.slide, a.sliding ? 1 : 0, 15, dt); s.air = damp(s.air, a.ground || a.sliding || a.hang || mo ? 0 : 1, 11, dt); s.hang = damp(s.hang, a.hang ? 1 : 0, 6, dt); s.em = damp(s.em, em >= 0 ? 1 : 0, 9, dt); if (em >= 0) s.ek = em;
    // which way the legs run relative to the body
    let ly = 0; if (sp > .8 && a.ground && !mo) { ly = Math.atan2(-side, Math.abs(fwd) < .4 && Math.abs(side) > 1 ? .6 : Math.abs(fwd)) * (fwd < -.5 ? -1 : 1); ly = clamp(ly, -1.05, 1.05); } if (s.bodyYaw === null) s.bodyYaw = a.yaw; s.legYaw = damp(s.legYaw, ly, 12, dt);
    let d = wrapPi(a.yaw - s.bodyYaw); if (sp > .6 || a.sliding || em >= 0 || a.hang) { s.bodyYaw += d * (1 - Math.exp(-18 * dt)); s.turn = 0; } else { if (Math.abs(d) > .7) s.turn = 1; if (s.turn) { s.bodyYaw += d * (1 - Math.exp(-9 * dt)); if (Math.abs(d) < .06) s.turn = 0; } }
    const run = s.run, sl = s.slide, air = s.air, hg = s.hang, back = fwd < -.5 ? -1 : 1, stride = lerp(.10, .40, run), step = mo ? 0 : Math.max(sp, s.turn ? 1.6 : 0); s.ph += step * dt / Math.max(.10, stride) * 1.02 * back; const si = Math.sin(s.ph), co = Math.cos(s.ph), mv = sat(step / 1.4) * (a.ground && !a.sliding ? 1 : 0); s.sq = damp(s.sq, mv, 12, dt); const go = s.sq * (1 - sl) * (1 - air) * (1 - hg), idle = Math.sin(t * 1.7 + (this.num || 0));
    s.lean = damp(s.lean, clamp(fwd / 9, -.5, 1) * (a.sprint ? .34 : .15), 9, dt); s.bank = damp(s.bank, clamp(-side / 9, -1, 1) * .13, 9, dt); s.aim = damp(s.aim, a.sprint && !a.sliding && !a.reload && run > .4 ? .25 : 1, 11, dt); s.twist = damp(s.twist, war === 'bow' ? .62 : war === 'throw' ? -.35 : shd ? .30 : melee ? .10 : w && w.dual ? 0 : pistol ? .12 : .42, 10, dt); const e = this._emote(s, em, et, t); if (a.sick) this._feral(a, e, t, run); const k0 = 1 - s.em, tw = -s.twist * k0 * (1 - hg);
    // body: hips, then chest, neck and head, each a frame in the world
    const bob = .030 * Math.abs(co) * run * go, dip = .022 * idle * .3 + s.land * .12 + sl * .34 + (a.crouch ? .16 : 0) + e.dip, by = s.bodyYaw + e.yaw, roll = s.bank + si * .07 * go * (.4 + run) + e.roll + sl * .10, cb = Math.cos(by), sb = Math.sin(by), hx = si * .022 * go, hz = J[2][2] + e.slide; PIV.x = a.x + hx * cb + hz * sb; PIV.y = a.y + J[2][1] + bob - dip; PIV.z = a.z - hx * sb + hz * cb;
    const hp = -s.lean * .8 + sl * .62 + air * .10 + e.pitch - hg * .15, hy = by + s.legYaw * .45 * (1 - sl) + si * .06 * go, cp = -s.lean * .95 + sl * .34 + clamp(a.pitch, -.9, .9) * .30 * k0 + e.pitch * 1.15 + idle * .010 + air * .06; trs(FR, 0, PIV.x, PIV.y, PIV.z, hp, hy, roll); bind(b, 2, FR, 0, 2);
    pt(FR, 0, R12[0], R12[1], R12[2], A); trs(FR, 16, A.x, A.y, A.z, cp, a.yaw + e.yaw + tw + e.twist, roll * .6); bind(b, 1, FR, 16, 1);
    const hpitch = clamp(a.pitch, -.95, .85), nk = clamp(hpitch * .45 + cp * .15, -.7, .6), lk = a.yaw + e.yaw, gx = (melee ? 0 : 1) * k0 * (1 - hg) * s.aim, bobh = go * (1 - run * .75) * .085 * Math.sin(s.ph * 2 + .6); // the head thrusts and holds with each step, less so at a run
    pt(FR, 16, RN[0], RN[1], RN[2], A); trs(FR, 32, A.x, A.y, A.z, nk * .55 * k0 - bobh * 1.2 + e.neck, lk + tw * .5 + e.twist * .5, roll * .3 - gx * .07 + e.tilt * .3); bind(b, 15, FR, 32, 15); pt(FR, 32, RM[0], RM[1], RM[2], A); trs(FR, 48, A.x, A.y, A.z, nk * .9 * k0 - bobh + e.neck * 1.3 + e.nod * .3, lk + tw * .15 + e.look * .5, -gx * .12 + e.tilt * .6); bind(b, 16, FR, 48, 16);
    pt(FR, 48, RH[0], RH[1], RH[2], A); const tick = Math.sin(t * .73 + (this.num || 0) * 2) > .86 ? .05 * Math.sin(t * 9) : 0; trs(FR, 64, A.x, A.y, A.z, hpitch * k0 + e.nod, lk + e.look + tick * k0, e.tilt - gx * .14 + roll * .2); bind(b, 0, FR, 64, 0);
    // tail: a loose spring
    const tg = clamp((a.vy || 0) * -.05 + sp * .012, -.5, .5) + s.lean * .55 + idle * .02 - sl * .5 + e.tail; s.tv += ((tg - s.tail) * 120 - s.tv * 11) * Math.min(dt, .033); s.tail += s.tv * Math.min(dt, .033); pt(FR, 0, RT[0], RT[1], RT[2], A); trs(FR, 80, A.x, A.y, A.z, hp - s.tail, hy - si * .10 * go + s.bank, roll); bind(b, 17, FR, 80, 17);
    // legs: feet follow a stride on the ground, the joint bends backwards
    const dy = by + s.legYaw, cd = Math.cos(dy), sd = Math.sin(dy); for (const g of [0, 1]) { const q = g ? 1 : -1, th = g ? 9 : 12, ph = s.ph + (g ? 0 : PI), sn = Math.sin(ph), cs = Math.cos(ph), lift = Math.max(0, cs * back); pt(FR, 0, q * LEG.x, LEG.y - J[2][1], LEG.z - J[2][2], A);
      // stance, stride, jump, slide and dangling targets, all in the leg frame (x right, z back)
      let fx = q * lerp(.165, .115, run) + e.sp * q, fy = LEG.ank, fz = .015 + (g ? -.05 : .05) * (1 - go), pitch = 0; const st = stride * (.7 + .3 * run); fz = lerp(fz, -sn * st + s.lean * .10, go); fy += lift * go * lerp(.09, .25, run); pitch = go * (lift * -.95 + Math.max(0, -sn) * (cs < 0 ? .55 : .2) * run); fz = lerp(fz, (g ? -.20 : .12) + .05, air); fy = lerp(fy, (g ? .34 : .20), air); pitch = lerp(pitch, -.7, air); fz = lerp(fz, g ? -.62 : -.44, sl); fy = lerp(fy, g ? .12 : .09, sl); pitch = lerp(pitch, .75, sl); fz = lerp(fz, .10 + .05 * Math.sin(t * 2 + g), hg); fy = lerp(fy, .10 + .04 * g, hg); pitch = lerp(pitch, -.8, hg); if (s.em > .01) { fx = lerp(fx, q * (.165 + e.sp), s.em); fy = lerp(fy, LEG.ank + e.fy[g], s.em); fz = lerp(fz, e.fz[g], s.em); pitch = lerp(pitch, e.fp[g], s.em); }
      if (mo) { fx = q * .47; fy = .20 + .02 * Math.sin(t * 9 + q); fz = -.02; pitch = -.25; } Bp.x = a.x + fx * cd + fz * sd; Bp.y = a.y + fy; Bp.z = a.z - fx * sd + fz * cd; if (this.foot && a.ground && !a.sliding && !mo && go < .5) Bp.y += clamp(this.foot(Bp.x, a.y, Bp.z) - a.y, -.22, .22); const fxw = -sd, fzw = -cd; elbow(A, Bp, LEG.th, LEG.sh, -fxw + q * cd * .12, .05, -fzw - q * sd * .12, D); limb(b, th * 16, A, D, fxw, .5, fzw, LEG.th); limb(b, th * 16 + 16, D, Bp, fxw, .5, fzw, LEG.sh); trs(b, th * 16 + 32, Bp.x, Bp.y, Bp.z, pitch, dy + q * -.10, 0); }
    // weapon: shouldered beside the neck, then the wings reach for it
    const since = t - (a.lastShot ?? -9), rec = Math.max(0, 1 - since * 9) * .05, rl = a.reload ? sat(a.reload.t / a.reload.d) : -1, rk = rl >= 0 ? smooth(Math.min(rl / .15, (1 - rl) / .15)) : 0, me = a.melee ? sat(a.melee.t / a.melee.d) : -1, sw = a.swap > 0 ? smooth(a.swap / .38) : 0, lay = (1 - s.aim) * (melee ? 0 : 1);
    trs(CH, 0, a.x, a.y, a.z, 0, lk, 0); pt(FR, 16, 0, .20, 0, A); A.x = lerp(A.x, FR[28] , .5); A.z = lerp(A.z, FR[30], .5); trs(GM, 0, A.x, A.y, A.z, clamp(a.pitch, -1.2, 1.2) * (1 - lay * .7), a.yaw, 0);
    if (war === 'spear' && !(me >= 0 && a.melee.quick)) { const up = s.up = damp(s.up ?? 0, a.form ? 1 : 0, 5, dt), k = me >= 0 ? kf3(me) : 0, n = me >= 0 && a.melee.n % 2; child(GM, 0, GM, 0, lerp(.40, .26, Math.max(0, k)), lerp(.02 + idle * .008, .13 + (n ? .10 : 0), Math.max(0, k)) - up * .10, lerp(-.26, -.42, up) - k * .62, lerp(lerp(.16 + run * .16 * (1 - Math.max(0, k)) + si * .03 * go, -.03, Math.max(0, k)), 1.50, up), lerp(.05, .16, Math.max(0, k)), 0); }
    else if (war === 'throw') { const th = since < .32 ? Math.sin(sat(since / .32) * PI) : 0, bk = rl >= 0 ? 1 - smooth(rl) : 0; child(GM, 0, GM, 0, .36, .46 - bk * .5 - sw * .4 - th * .15, .16 - th * .75 + bk * .1, -.02 + th * -.25 + (1 - s.aim) * .25 + bk * .8, .06, 0); }
    else if (war === 'bow') { const lo = 1 - (s.bw = damp(s.bw ?? 0, a.ads > .3 || since < 1.6 || a.tg ? 1 : 0, 8, dt)); child(GM, 0, GM, 0, .10 - lo * .10, .10 - lo * .42 - sw * .3, -.06 - lo * .12, -lo * .55, lo * .5, -.16 - lo * .55); }
    else if (melee || me >= 0) { const k = me >= 0 ? me : 0, sg = me >= 0 ? (a.melee.n % 2 ? 1 : -1) : 1, s2 = me >= 0 ? Math.sin(Math.min(1, k * 1.7) * PI) : 0, q = me >= 0 ? smooth(k * 2.2) : 0; child(GM, 0, GM, 0, lerp(.34, sg * lerp(.46, -.36, q), s2), -.04 + s2 * .10 + idle * .006, -.40 - s2 * .22, .60 - s2 * .8, sg * lerp(-.5, 1.1, q) * s2, sg * s2 * -1.1); }
    else if (w && w.dual) { GM2.set(GM); for (const o of [1, 0]) { const M = o ? GM : GM2, q = o ? 1 : -1, my = ((a.shots | 0) & 1) === o ? rec : 0; child(M, 0, M, 0, q * (.235 - lay * .03), .02 - lay * .24 - sw * .28 + rk * .05, -.46 + my + lay * .10 + rk * .06, my * 3 - lay * .75 - sw * .9 + rk * .55, q * (.05 + lay * .35), q * (-.10 - rk * .30)); } }
    else if (pistol) child(GM, 0, GM, 0, .06, .06 - lay * .22 - sw * .28, -.53 + rec + lay * .08 + rk * .06, rec * 3 - lay * .5 - sw * .9 + rk * .35, 0, rk * -.35);
    else child(GM, 0, GM, 0, .175 - lay * .02, .065 - lay * .16 - sw * .26 - rk * .04, -.38 + rec + lay * .04, rec * 1.1 - lay * .50 - sw * .8 + rk * .28, lay * .60, lay * .22 - rk * .34);
    const vis = s.em < .5 && !a.bare, mt = this.meta; this.gun.visible = this.gunS.visible = vis && !!mt; const quick = me >= 0 && !melee; if (quick) child(GM, 0, CH, 0, -.36, .92, -.20, -.9, .5, 0);
    if (mt) { child(GM, 0, GM, 0, 0, 0, 0, 0, 0, 0, 1.16); for (const m of [this.gmesh, this.ghull, this.gunS.children[0]]) if (m) { m.matrix.fromArray(GM); m.matrixWorld.fromArray(GM); } if (this.g2) { child(GM2, 0, GM2, 0, 0, 0, 0, 0, 0, 0, 1.16); for (const m of this.g2) { m.matrix.fromArray(GM2); m.matrixWorld.fromArray(GM2); } } pt(this.g2 && (a.shots | 0) & 1 && !quick ? GM2 : GM, 0, ...(mt.muzzle || [0, 0, -.5]), this.muzzle); this._groups(a, w, rl, since, t); if (war === 'bow') { const g = a.guns && a.guns[a.slot], d = s.dr = !g || g.mag > 0 ? damp(s.dr ?? 1, 1, 14, dt) : rl > .45 ? smooth((rl - .45) / .5) : 0; strung(this.grp, d, !g || g.mag > 0 || rl > .4); } else if (war === 'throw') { const g = a.guns && a.guns[a.slot]; this.gun.visible = this.gunS.visible = vis && (!g || g.mag > 0 || rl > .55); } }
    // wings
    const g0 = mt ? mt.grip : [0, 0, 0], f0 = mt && mt.fore ? mt.fore : [0, 0, 0], fX = -Math.sin(lk), fZ = -Math.cos(lk), rX = Math.cos(lk), rZ = -Math.sin(lk); for (const g of [0, 1]) { const q = g ? 1 : -1, o = g ? 48 : 96; pt(FR, 16, q * WING.x, WING.y - J[1][1], WING.z - J[1][2], A); const h = e.arm[g]; pt(FR, 16, h[0], h[1], h[2], F);
      if (vis && mt) { if (g && war) pt(GM, 0, 0, -.01, war === 'bow' ? HANDZ * (1 - (s.dr ?? 1)) : 0, Bp); else if (g) pt(GM, 0, g0[0] + .012, g0[1] - .035, g0[2] + .015, Bp); else if (shd) pt(FR, 16, lerp(-.17, -.24, run), lerp(-.06, -.10, run) + si * .02 * go, lerp(-.44, -.40, run), Bp); else if (this.g2) pt(GM2, 0, g0[0] - .012, g0[1] - .035, g0[2] + .015, Bp); else if (melee) pt(FR, 16, -.40 + si * .02 * go, -.18 + run * .10, -.12 - si * .16 * run, Bp); else { let fz0 = f0[2]; pt(GM, 0, f0[0] - .015, f0[1] - .018, fz0, Bp); const far = Math.hypot(Bp.x - A.x, Bp.y - A.y, Bp.z - A.z) - .60; if (far > 0) { fz0 = Math.min(g0[2] - .10, fz0 + far * 1.25); pt(GM, 0, f0[0] - .015, f0[1] - .018, fz0, Bp); } if (rl >= 0 && mt.mag) { const m = w && w.shells ? (rl * 5) % 1 : rl, y = w && w.shells ? -.10 - .22 * Math.abs(Math.sin(m * PI)) : m < .22 ? 0 : m < .5 ? -.42 * smooth((m - .22) / .14) : -.42 * (1 - smooth((m - .5) / .14)); pt(GM, 0, mt.mag[0], mt.mag[1] + y, mt.mag[2], C); Bp.x = lerp(Bp.x, C.x, rk); Bp.y = lerp(Bp.y, C.y, rk); Bp.z = lerp(Bp.z, C.z, rk); } } if (quick && g) pt(CH, 0, lerp(.60, -.28, smooth(me * 2)), 1.22, -.62, Bp); } else { Bp.x = F.x; Bp.y = F.y; Bp.z = F.z; }
      if (s.em > .02 && s.em < .98) { Bp.x = lerp(Bp.x, F.x, s.em); Bp.y = lerp(Bp.y, F.y, s.em); Bp.z = lerp(Bp.z, F.z, s.em); }
      // the last joint lies along the grip direction, so the wrist sits behind the target
      const dx = Bp.x - A.x, dyy = Bp.y - A.y, dz = Bp.z - A.z, l = Math.hypot(dx, dyy, dz) || 1, tl = WING.tip * .72; let tx = dx / l * .55 + fX * .45, ty = dyy / l * .55, tz = dz / l * .55 + fZ * .45; if (shd && !g) { tx = rX; ty = .10; tz = rZ; } else if (war === 'bow' && !g) { const v = GM; tx = -v[8]; ty = -v[9] - .2; tz = -v[10]; } else if (!vis || !mt || melee && !g) { tx = dx / l; ty = dyy / l; tz = dz / l; } const m = Math.hypot(tx, ty, tz) || 1; E.x = Bp.x - tx / m * tl; E.y = Bp.y - ty / m * tl; E.z = Bp.z - tz / m * tl;
      const up = e.up && s.em > .5 ? e.up : -.75; elbow(A, E, WING.up, WING.fore, q * rX * .9 - fX * .25, up, q * rZ * .9 - fZ * .25, D); limb(b, o, A, D, fX + q * rX * .1, .45, fZ + q * rZ * .1, WING.up); const hu = s.em > .5 && !vis ? .55 : shd && !g ? .02 : 1; limb(b, o + 16, D, E, fX * (1 - hu) + q * rX * .25, hu, fZ * (1 - hu) + q * rZ * .25, WING.fore); F.x = Bp.x + tx / m * tl * .4; F.y = Bp.y + ty / m * tl * .4; F.z = Bp.z + tz / m * tl * .4; limb(b, o + 32, E, F, fX * (1 - hu) + q * rX * .25, hu, fZ * (1 - hu) + q * rZ * .25, WING.tip); }
    if (a.ground && this.was === false) s.land = 1; this.was = a.ground; s.land = damp(s.land, 0, 9, dt); this.x = a.x; this.y = a.y; this.z = a.z;
  }
  /** Slide the last pose along without working out a new one: far-away birds only need a fresh pose every other frame. */
  shift(dx, dy, dz) { const b = this.bones; for (let i = 12; i < b.length; i += 16) { b[i] += dx; b[i + 1] += dy; b[i + 2] += dz; } for (const m of [this.gmesh, this.ghull, this.gunS.children[0], ...(this.g2 || [])]) if (m) { for (const e of [m.matrix.elements, m.matrixWorld.elements]) { e[12] += dx; e[13] += dy; e[14] += dz; } } this.muzzle.x += dx; this.muzzle.y += dy; this.muzzle.z += dz; this.x += dx; this.y += dy; this.z += dz; }
  /** Moving weapon parts seen from outside: magazine out during a reload, pump and bolt after a shot. */
  _groups(a, w, rl, since, t) { const g = this.grp, mt = this.meta, out = w && (w.style === 'mag' || w.style === 'pistol' || w.style === 'break') && rl > .2 && rl < .55; trs(g, 16, 0, out ? -.5 : 0, 0, 0, 0, 0, out ? .001 : 1); trs(g, 48, 0, 0, w && w.cycle === 'pump' ? (mt.pump || 0) * .01 * Math.sin(sat(1 - Math.abs(since - .28) / .18) * PI / 2) : 0); if (mt.spin) { if (since < .25) this.sa = t * 28 % 6.2832; const o = mt.spin[1], c = Math.cos(this.sa || 0), q = Math.sin(this.sa || 0); g[112] = g[117] = c; g[113] = q; g[116] = -q; g[124] = q * o; g[125] = o - c * o; } else if (mt.hinge) { const n = -.55 * sat(Math.min(rl * 6, (1 - rl) * 6)) * (rl > 0 && rl < 1 ? 1 : 0), c = Math.cos(n), q = Math.sin(n), [, hy, hz] = mt.hinge; for (const k of rl > .2 && rl < .55 ? [112] : [112, 16]) { g[k + 5] = g[k + 10] = c; g[k + 6] = q; g[k + 9] = -q; g[k + 13] = hy - c * hy + q * hz; g[k + 14] = hz - q * hy - c * hz; } } if (w && w.style !== 'revolver') trs(g, 96, 0, 0, 0, 0, 0, 0, w && w.shells ? .001 : 1); }
  /** The infected run low with the neck stretched out, wings half open and the head never still. A bite throws all of it forward. */
  _feral(a, e, t, run) {
    const n = (this.num || 0) * 1.7, k = a.melee ? sat(a.melee.t / a.melee.d) : -1, u = k >= 0 ? Math.sin(Math.min(1, k * 1.7) * PI) : 0, fl = Math.sin(t * 10.5 + n) * run, tw = Math.sin(t * 2.1 + n) * Math.sin(t * 5.3 + n * 2);
    e.pitch -= .20 + run * .16 + u * .22; e.neck += .16 - u * .75; e.nod += .30 - u * .30 + Math.sin(t * 7.3 + n) * .05; e.tilt += tw * .34 * (1 - u); e.look += Math.sin(t * 1.3 + n) * .22 * (1 - run * .6) * (1 - u); e.roll += Math.sin(t * 1.9 + n) * .05; e.tail += .25;
    for (const [h, g] of [[e.arm[0], -1], [e.arm[1], 1]]) { h[0] = g * (.50 + fl * g * .05 - u * .22); h[1] = -.16 + fl * g * .16 + Math.sin(t * 2.6 + n + g) * .04 + u * .22; h[2] = -.02 - u * .46; }
  }
  /** Emotes: body sway plus wing tip targets in the chest's frame (shoulders sit at +-.285, .07, .06). */
  _emote(s, k, t, T) {
    const e = EM; e.yaw = e.pitch = e.roll = e.twist = e.neck = e.nod = e.look = e.tilt = e.up = e.dip = e.slide = e.sp = e.tail = 0; e.fy[0] = e.fy[1] = e.fp[0] = e.fp[1] = 0; e.fz[0] = .04; e.fz[1] = -.02; const L = e.arm[0], R = e.arm[1]; L[0] = -.36; L[1] = -.42; L[2] = .22; R[0] = .36; R[1] = -.42; R[2] = .22; if (s.em < .01) return e; if (k < 0) k = s.ek; const i = s.em, q = Math.sin(t * 9), p = Math.sin(t * 4.5);
    if (k === 0) { const u = smooth(sat(t * 3)); R[0] = lerp(.36, .17, u); R[1] = lerp(-.42, .60, u); R[2] = lerp(.22, -.18, u); e.neck = .10 * i; e.up = u > .3 ? .2 : 0; }
    else if (k === 1) { const u = smooth(sat(t * 2.2)) * (1 - smooth(sat((t - 2.2) * 2.5))); e.pitch = .28 * u; e.neck = .55 * u; e.nod = .75 * u + q * .03 * u; e.tail = .4 * u; for (const [h, g] of [[L, -1], [R, 1]]) { h[0] = g * lerp(.36, .62, u); h[1] = lerp(-.42, -.02 + q * .05, u); h[2] = .28; } }
    else if (k === 2) { const c = (t * 1.6) % 1, u = c < .25 ? smooth(c / .25) : c < .5 ? 1 : 1 - smooth((c - .5) / .4); e.pitch = -.75 * u * i; e.neck = -.75 * u * i; e.nod = -1.2 * u * i; e.tail = -.5 * u; e.dip = .10 * u * i; }
    else if (k === 3) { for (const [h, g] of [[L, -1], [R, 1]]) { h[0] = g * (.66 - Math.abs(q) * .05); h[1] = .20 + q * .38; h[2] = .16; } e.up = .1; e.dip = -.035 * q * i; e.neck = .12 * i; }
    else if (k === 4) { const f = Math.floor(t / 1.6) % 2, c = (t % 1.6) / 1.6, u = Math.sin(sat(c * 1.2) * PI); e.fz[f] = lerp(-.24, .26, (c * 4) % 1) * u; e.fy[f] = u * .10 * (((c * 4) % 1) > .5 ? 1.6 : .2); e.pitch = -.28 * i; e.nod = -.6 * i; e.neck = -.2 * i; }
    else if (k === 5) { e.dip = .44 * i; e.fz[0] = e.fz[1] = -.26; e.sp = .03; e.pitch = .10 * i; e.neck = -.10 * i; e.tail = .15; }
    else if (k === 6) { R[0] = .20; R[1] = .22; R[2] = -.62; e.neck = .05; e.twist = .12 * i; e.up = -.3; }
    else if (k === 7) { const u = smooth(sat(t * 2.4)); R[0] = lerp(.36, .40, u); R[1] = lerp(-.42, .74 + q * .02, u); R[2] = .02; L[0] = -.40; L[1] = -.26; L[2] = -.05; e.pitch = .16 * i; e.neck = .20 * i; e.nod = .20 * i; e.up = u > .3 ? .3 : 0; }
    void p; void T; return e;
  }

  // ------------------------------------------------------------------------------------------------------------- death
  /** Go limp: from here the bones follow a small physics body. (kx, ky, kz) is the push of the killing shot, hy the height it hit. */
  scatter(kx, ky, kz, vx = 0, vy = 0, vz = 0, hy = 1.1) { this.dead = new Ragdoll(this, kx, ky, kz, vx, vy, vz, hy); this.gun.visible = this.gunS.visible = false; this.detail(this.lod); }
  fall(dt, W) { return this.dead.step(dt, W); }
}
const hasShield = look => (CHICKENS[skinOf(look)].gear || []).some(g => g[0] === 'aspis'), HANDZ = -.40;
/** A thrust: draw back a little, shoot forward, come home. */
const kf3 = p => p < .14 ? -.35 * smooth(p / .14) : p < .34 ? lerp(-.35, 1, smooth((p - .14) / .20)) : 1 - smooth((p - .34) / .60);
/** How far a bow is drawn (0 to 1), and whether there is an arrow on it. */
export function strung(g, d, on) { trs(g, 32, 0, 0, HANDZ * (1 - d), 0, 0, 0, 1, 1, Math.max(.001, d)); trs(g, 16, 0, 0, HANDZ * (1 - d), 0, 0, 0, on ? 1 : .001); }
const EM = { fy: [0, 0], fz: [0, 0], fp: [0, 0], arm: [[0, 0, 0], [0, 0, 0]] };
