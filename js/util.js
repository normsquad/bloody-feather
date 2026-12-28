// Small math and random helpers shared by the game, the server and the build tools.
export const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => sat((v - a) / (b - a));
export const smooth = t => { t = sat(t); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach: k is how much of the gap closes per second (bigger = snappier). */
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const wrapPi = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
export const lerpAngle = (a, b, t) => a + wrapPi(b - a) * t;
export const hypot3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const dist3 = (a, b) => hypot3(a.x - b.x, a.y - b.y, a.z - b.z);
export const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const copyV = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };

/** Forward direction for a yaw/pitch pair. Yaw 0 looks down -Z, positive yaw turns left. */
export const dirFrom = (yaw, pitch, o = V()) => {
  const c = Math.cos(pitch);
  o.x = -Math.sin(yaw) * c; o.y = Math.sin(pitch); o.z = -Math.cos(yaw) * c;
  return o;
};

/** Seedable generator (mulberry32). */
export function makeRng(seed = 1) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = a => a[Math.floor(r() * a.length)];
  r.gauss = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r()); };
  r.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return r;
}

/** Pick from [{w: weight, ...}] using a 0..1 random number. */
export function pickWeighted(list, r = Math.random()) {
  let sum = 0; for (const i of list) sum += i.w;
  let t = r * sum;
  for (const i of list) { t -= i.w; if (t <= 0) return i; }
  return list[list.length - 1];
}

export const fmt = n => Math.round(n).toLocaleString('en-US');
export const mmss = s => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
export const hhmmss = s => { s = Math.max(0, Math.ceil(s)); const p = v => String(v).padStart(2, '0'); return p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };

/** '#rrggbb' to linear-light [r,g,b]. */
export function hexLin(h) {
  const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)];
}
