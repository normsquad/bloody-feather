// The score and the background loops, computed once in a worker. Everything is played by modelled instruments: a soft felt piano
// (inharmonic strings struck by a hammer), a small string section (bowed voices that drift and breathe) and a big low drum, in a hall.
// Notes wrap around the end so loops have no seam.
import { makeRng, TAU } from '../util.js';
const hz = n => 440 * 2 ** ((n - 69) / 12), th = Math.tanh, SR = 24000;

function band(seconds, seed) {
  const N = Math.round(seconds * SR), R = makeRng(seed), bus = () => [new Float32Array(N), new Float32Array(N)], dry = bus(), str = bus(), wet = new Float32Array(N), wrap = i => (i % N + N) % N;
  /** Felt piano. v 0..1 also sets how bright the note is. */
  const piano = (at, n, v, len = 7) => {
    const f = hz(n), s0 = Math.round((at + (R() - .5) * .022) * SR), vel = v * (.92 + R() * .16), pan = (n - 62) / 60, gl = vel * (1 - pan) * .5, gr = vel * (1 + pan) * .5, B = .00028 * 2 ** ((n - 48) / 14), L = Math.round(len * SR), rel = Math.round(.35 * SR), P = Math.min(16, Math.floor(9000 / f)), o = new Float32Array(L);
    for (let p = 1; p <= P; p++) {
      const fp = p * f * Math.sqrt(1 + B * p * p), amp = Math.abs(Math.sin(Math.PI * p * .118)) / p ** .85 * Math.exp(-(p - 1) * (.62 - vel * .42)), T = 5.2 * (262 / f) ** .55 / (1 + .42 * (p - 1)); if (amp < .0008) continue;
      for (const [dt, g] of p < 6 ? [[0, .58], [.00022 + R() * .0002, .42]] : [[0, 1]]) { const w = TAU * fp * (1 + dt) / SR, c = 2 * Math.cos(w); let a = Math.sin(-w + dt * 900), b = Math.sin(-2 * w + dt * 900); const kf = Math.exp(-1 / (T * .22 * SR)), ks = Math.exp(-1 / (T * SR)); let ef = .7 * amp * g, es = .3 * amp * g; for (let i = 0; i < L; i++) { const s = c * a - b; b = a; a = s; o[i] += s * (ef + es); ef *= kf; es *= ks; } }
    }
    let l = 0, l2 = 0; for (let i = 0; i < L; i++) { const t = i / SR; if (t < .09) { l += ((R() * 2 - 1) - l) * .06; l2 += (l - l2) * .10; o[i] += l2 * 1.5 * Math.exp(-t / .018); } const e = Math.min(1, i / 70) * (i > L - rel ? (L - i) / rel : 1), q = o[i] * e, j = wrap(s0 + i); dry[0][j] += q * gl; dry[1][j] += q * gr; wet[j] += q * vel * .50; }
  };
  /** A few players on one line. Each has their own pitch drift and vibrato; louder also means brighter. */
  const strings = (at, n, len, v, { voices = 4, att = .8, rel = 1.1, pan = 0, vib = 1, bright = 1 } = {}) => {
    const L = Math.round((len + rel) * SR), s0 = Math.round(at * SR), f = hz(n);
    for (let k = 0; k < voices; k++) {
      let p = R(), dr = 0, f1 = 0, f2 = 0, nb = 0, am = 0; const det = (R() - .5) * .0075, vr = 5.0 + R() * .9, vd = (.0045 + R() * .003) * vib, ph = R() * 6, late = Math.round(R() * .07 * SR), q = pan + (R() - .5) * .55, gl = v * (1 - q) / voices, gr = v * (1 + q) / voices, on = .35 + R() * .5; let inc = 0;
      for (let i = 0; i < L; i++) {
        const t = i / SR; if (!(i & 31)) { dr += ((R() - .5) * .010 - dr) * .012; am += ((R() - .5) - am) * .02; inc = f * (1 + det + dr + vd * Math.sin(TAU * vr * t + ph) * Math.min(1, Math.max(0, t - on) / .9)) / SR; }
        p += inc; if (p >= 1) p--; let s = 2 * p - 1; if (p < inc) { const u = p / inc; s -= u + u - u * u - 1; } else if (p > 1 - inc) { const u = (p - 1) / inc; s -= u * u + u + u + 1; }
        const u = Math.min(1, t / att), e = (u * u * (3 - 2 * u)) * (t > len ? Math.max(0, 1 - (t - len) / rel) ** 1.6 : 1) * (.93 + .07 * Math.sin(t * 1.1 + ph)) * (1 + am * .8), c = Math.min(.6, (.022 + .075 * e * bright) * (1 + f / 900)); nb += ((R() * 2 - 1) - nb) * .35;
        f1 += (s + nb * .12 - f1) * c; f2 += (f1 - f2) * Math.min(.8, c * 1.7); const o = f2 * e, j = wrap(s0 + i + late); str[0][j] += o * gl; str[1][j] += o * gr;
      }
    }
  };
  /** Large drum, struck softly with a felt mallet. */
  const drum = (at, v, f = 52) => { const s0 = Math.round((at + (R() - .5) * .012) * SR); let p = 0, p2 = 0, l = 0; for (let i = 0; i < SR * 2.2; i++) { const t = i / SR, w = f * (1 + .35 * Math.exp(-t / .035)); p += TAU * w / SR; p2 += TAU * w * 1.594 / SR; l += ((R() * 2 - 1) - l) * .05; const s = (Math.sin(p) * Math.exp(-t / .42) + Math.sin(p2) * .34 * Math.exp(-t / .16) + l * 1.6 * Math.exp(-t / .045)) * Math.min(1, i / 90) * v, j = wrap(s0 + i); dry[0][j] += s * .5; dry[1][j] += s * .5; wet[j] += s * .42; } };
  /** Low air under everything: basses that swell and fade. */
  const drone = (n, v, cyc) => { const k = Math.round(hz(n) * seconds) / seconds; for (const [m, g, ph] of [[1, 1, 0], [2, .42, 1], [3, .16, 2.2], [4, .07, 4]]) { const w = TAU * k * m / SR; for (let i = 0; i < N; i++) { const t = i / N, e = .62 + .38 * Math.sin(TAU * t * cyc + ph), s = Math.sin(w * i + ph + .35 * Math.sin(TAU * t * cyc * 3 + m)) * g * v * e; dry[0][i] += s * .5; dry[1][i] += s * .5; wet[i] += s * .10; } } };
  const finish = (peak) => {
    // wooden bodies: gentle resonances over the whole section
    const reson = (x, f, q, g) => { const w = TAU * f / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0, o = new Float32Array(N); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = -4000; i < N; i++) { const v = x[wrap(i)], y = b0 * (v - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; if (i >= 0) o[i] = y * g; } return o; };
    for (const ch of str) { const add = [[118, 3.2, .7], [230, 3.5, .6], [420, 2.6, .8], [760, 2.2, .55], [1250, 2.4, .32], [2500, 1.6, .16]].map(([f, q, g]) => reson(ch, f, q, g)); for (let i = 0; i < N; i++) { let s = ch[i] * .55; for (const a of add) s += a[i]; ch[i] = s; } }
    // hall: eight damped delays feeding each other, run once to fill the room and once for keeps
    const D = [1433, 1601, 1867, 2053, 2251, 2399, 2647, 2903].map(n => new Float32Array(n)), lp = new Float32Array(8), v = new Float32Array(8), pre = new Float32Array(Math.round(.034 * SR)), ap = [241, 383, 613].map(n => new Float32Array(n)); let l0 = 0; const out = bus(), G8 = D.map(d => 10 ** (-3 * d.length / SR / 3.9));
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      const j = pass * N + i, pi = j % pre.length; let x = pre[pi]; pre[pi] = wet[i] + (str[0][i] + str[1][i]) * .34; for (const a of ap) { const k = j % a.length, y = a[k]; a[k] = x + y * .62; x = y - a[k] * .62; }
      let sum = 0; for (let k = 0; k < 8; k++) { const r = D[k][j % D[k].length]; lp[k] += (r - lp[k]) * .36; v[k] = lp[k]; sum += v[k]; } for (let k = 0; k < 8; k++) D[k][j % D[k].length] = (v[k] - sum * .25) * G8[k] + x * .35;
      if (pass) { out[0][i] = dry[0][i] + str[0][i] + (v[0] + v[2] - v[4] + v[6]) * .62; out[1][i] = dry[1][i] + str[1][i] + (v[1] + v[3] - v[5] + v[7]) * .62; } l0 = x;
    } void l0;
    let m = 1e-6; for (const c of out) { let h = 0; for (let i = 0; i < N; i++) { h += (c[i] - h) * .004; c[i] = th((c[i] - h * .6) * .9); m = Math.max(m, Math.abs(c[i])); } } for (const c of out) for (let i = 0; i < N; i++) c[i] *= peak / m; return { l: out[0], r: out[1], sr: SR };
  };
  return { piano, strings, drum, drone, finish, R };
}

/** Menu theme, "The Long Yard": D minor, slow, mostly space. Piano states the tune, the cellos answer it, then it empties out. */
export function track() {
  const B = 60 / 54, bar = 4 * B, M = band(20 * bar, 5), T = (b, q) => (b - 1) * bar + (q - 1) * B + .05, { piano, strings, drum, drone } = M; drone(26, .055, 3); drone(38, .055, 5);
  // the tune, fourth up and a slow fall
  for (const [b, q, n, v] of [[1, 1, 69, .50], [1, 4, 74, .44], [2, 1, 72, .52], [2, 4, 69, .36], [3, 1, 70, .48], [3, 4, 74, .46], [4, 1, 69, .50], [4, 3.5, 67, .34], [5, 1, 65, .46], [5, 4, 69, .40], [6, 1, 67, .46], [6, 3.5, 64, .32], [7, 1, 65, .42], [7, 3, 67, .38], [8, 1, 64, .44], [9, 4.5, 81, .20], [11, 3, 77, .22], [11, 4, 74, .18], [13, 4, 82, .22], [15, 3, 77, .24], [15, 4, 74, .20], [17, 1, 74, .40], [17, 3, 69, .30], [18, 2, 62, .30], [19, 1, 57, .26]]) piano(T(b, q), n, v, 8);
  // left hand: a root, and now and then a tenth above it
  for (const [b, q, n, v] of [[1, 1, 38, .42], [1, 2.5, 53, .20], [2, 1, 36, .38], [2, 3, 57, .18], [3, 1, 34, .40], [3, 2.5, 53, .20], [4, 1, 43, .36], [4, 3, 58, .18], [5, 1, 34, .38], [5, 3, 50, .18], [6, 1, 36, .38], [6, 2.5, 52, .20], [7, 1, 43, .34], [7, 3.5, 58, .18], [8, 1, 45, .38], [8, 2, 52, .20], [8, 3, 57, .20], [8, 4, 61, .24], [9, 1, 38, .44], [10, 1, 41, .38], [11, 1, 43, .40], [12, 1, 45, .36], [13, 1, 34, .44], [14, 1, 40, .40], [15, 1, 43, .42], [16, 1, 33, .46], [16, 3, 45, .24], [17, 1, 38, .40]]) piano(T(b, q), n, v, 9);
  // section: held chords that grow into the middle
  for (const [b, len, v, ...N] of [[3, 1, .05, 46, 53], [4, 1, .07, 43, 50, 58], [5, 1, .08, 46, 53, 57], [6, 1, .09, 48, 52, 55], [7, 1, .10, 43, 50, 58], [8, 1, .11, 45, 52, 57], [9, 1, .16, 38, 53, 57, 62], [10, 1, .18, 41, 53, 57, 60], [11, 1, .20, 43, 50, 58, 62], [12, 1, .18, 45, 50, 53, 62], [13, 1, .22, 46, 53, 58, 65], [14, 1, .24, 40, 52, 55, 60], [15, 1, .25, 43, 50, 58, 65], [16, 1, .24, 45, 52, 57, 64], [17, 2, .12, 38, 50, 57]]) N.forEach((n, i) => strings(T(b, 1) - .25, n, len * bar - .1, v * (i ? .8 : 1.15), { voices: 3, att: 1.3, rel: 1.6, pan: [-.35, .3, -.12, .42][i], vib: .6, bright: .8 }));
  // the answer, on cellos
  for (const [b, q, n, l, v] of [[9, 1, 57, 2.9, .36], [9, 4, 62, 1, .40], [10, 1, 65, 2, .46], [10, 3, 64, 1, .40], [10, 4, 60, 1, .36], [11, 1, 62, 2.9, .44], [11, 4, 58, 1, .36], [12, 1, 57, 3.4, .38], [13, 1, 58, 2.9, .44], [13, 4, 62, 1, .46], [14, 1, 67, 2, .54], [14, 3, 65, 1, .48], [14, 4, 64, 1, .44], [15, 1, 65, 2, .52], [15, 3, 62, 2, .46], [16, 1, 61, 3.6, .46], [17, 1, 62, 3.5, .30]]) strings(T(b, q) - .06, n, l * B * .97, v, { voices: 3, att: .22, rel: .7, pan: -.15, vib: 1.25, bright: 1.5 });
  for (const [b, q, v] of [[9, 1, .34], [11, 1, .28], [12, 4.5, .14], [13, 1, .38], [14, 4, .16], [14, 4.5, .20], [15, 1, .40], [16, 1, .30], [16, 3.5, .14], [16, 4.5, .20], [17, 1, .42]]) drum(T(b, q), v); return M.finish(.80);
}
/** Underscore for matches: a low bed with a slow pulse. It is meant to be felt more than heard. */
export function under() {
  const B = 60 / 72, bar = 4 * B, M = band(12 * bar, 9), T = (b, q) => (b - 1) * bar + (q - 1) * B + .05, { strings, drum, drone, piano } = M; drone(26, .075, 2); drone(38, .05, 3);
  for (const [b, len, v, ...N] of [[1, 2, .16, 38, 45], [3, 2, .17, 38, 46], [5, 2, .18, 36, 43], [7, 2, .19, 41, 48], [9, 2, .20, 43, 50], [11, 2, .20, 45, 52, 57]]) N.forEach((n, i) => strings(T(b, 1) - .3, n, len * bar, v, { voices: 4, att: 1.8, rel: 2, pan: [-.3, .3, 0][i], vib: .4, bright: .7 }));
  for (let b = 1; b <= 12; b++) { drum(T(b, 1), .34, 48); drum(T(b, 1.75), .16, 48); if (b % 4 === 0) { drum(T(b, 3.5), .16, 58); drum(T(b, 4), .20, 58); drum(T(b, 4.5), .24, 54); } if (b > 4) for (let e = 0; e < 8; e++) strings(T(b, 1 + e * .5), [0, 0, 0, 0, 38, 38, 36, 36, 41, 41, 43, 43, 45][b] + (e === 3 || e === 6 ? 7 : 0), .10, (e % 4 ? .13 : .20) * (.6 + b * .035), { voices: 3, att: .018, rel: .16, vib: 0, bright: 2.2, pan: e % 2 ? .25 : -.25 }); }
  for (const [b, q, n, v] of [[2, 3, 74, .22], [4, 2, 69, .20], [8, 3, 77, .20], [10, 3, 74, .22], [12, 1, 73, .22]]) piano(T(b, q), n, v, 7); return M.finish(.78);
}

const loop = (sec, sr, fn) => { const n = Math.round(sec * sr), x = Math.round(sr * 1.2), a = new Float32Array(n + x); fn(a, sr); const o = a.slice(0, n); for (let i = 0; i < x; i++) { const k = i / x; o[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); } return o; };   // the overlap hides the join
const level = (o, p) => { let m = 1e-6; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] *= p / m; return o; };
/** Open air: a low rumble and wind that comes and goes. */
export function air() {
  const mk = seed => { const R = makeRng(seed); return level(loop(17, 22050, (a, sr) => { let l = 0, m = 0, h = 0, w = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, n = R() * 2 - 1; l += (n - l) * .012; m += (n - m) * .10; h += (m - h) * .03; w += (n - w) * .0004; const g = .5 + .5 * Math.sin(t * .55 + seed) * Math.sin(t * .23 + 1.1 * seed); a[i] = l * 1.1 + (m - h) * (.08 + .30 * g * g); } }), .5); }; return { l: mk(3), r: mk(8), sr: 22050 };
}
/** Artillery a long way off, rolling over the horizon. */
export function front() {
  const mk = seed => { const R = makeRng(seed), T = makeRng(40); return level(loop(23, 11025, (a, sr) => { const hits = Array.from({ length: 13 }, () => [T() * 23, .3 + T() * .7, 34 + T() * 30, .25 + T() * .6]); for (const [t0, v, f, d] of hits) { let l = 0, l2 = 0, p = 0; const s = Math.round((t0 + R() * .02) * sr); for (let i = 0; i < sr * d * 5 && s + i < a.length; i++) { const t = i / sr, c = .02 + .06 * Math.exp(-t / .2); p += TAU * f / sr; l += ((R() * 2 - 1) - l) * c; l2 += (l - l2) * c; a[s + i] += (l2 * 5 + Math.sin(p) * .22 * Math.exp(-t / .15)) * Math.min(1, t / .03) * Math.exp(-t / d) * v; } } }), .8); }; return { l: mk(3), r: mk(8), sr: 11025 };
}
/** The canal: small laps against stone. */
export function water() { const R = makeRng(21); return { l: level(loop(9, 22050, (a, sr) => { let l = 0, b = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, n = R() * 2 - 1, g = .4 + .6 * Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 1.37 + 1)); l += (n - l) * .16; b += (l - b) * .02; a[i] = (l - b) * (.18 + .5 * g); } for (let k = 0; k < 60; k++) { const s = Math.round(R() * 9.8 * sr), f = 380 + R() * 900, d = .02 + R() * .035, v = .05 + R() * .12; let p = 0; for (let i = 0; i < d * 5 * sr && s + i < a.length; i++) { const t = i / sr; p += TAU * f * (1 + t * 7) / sr; a[s + i] += Math.sin(p) * Math.exp(-t / d) * Math.min(1, t / .004) * v; } } }), .6), sr: 22050 }; }
// ---- a jet, taken apart: the wall of air, the turbine, the wind on the canopy, the burner, and the same thing heard from outside
const jband = (seed, sec, f) => level(loop(sec, 22050, (a, sr) => f(a, sr, makeRng(seed))), .8);
export function jetroar() { const mk = s => jband(s, 5, (a, sr, R) => { let m = 0, h = 0, l = 0, w = 0; for (let i = 0; i < a.length; i++) { const n = R() * 2 - 1; m += (n - m) * .34; h += (m - h) * .022; l += (n - l) * .05; w += (R() * 2 - 1 - w) * .0012; const g = 1 + clampf(w * 26, -.3, .3); a[i] = ((m - h) * .62 + l * 1.5) * g + .10 * Math.sin(TAU * 118 * i / sr + Math.sin(TAU * 9 * i / sr) * .5); } }); return { l: mk(4), r: mk(9), sr: 22050 }; }
export function jetwhine() { return { l: jband(5, 4, (a, sr, R) => { let n = 0; for (let i = 0; i < a.length; i++) { const t = i / sr; n += (R() * 2 - 1 - n) * .02; const q = n * .9; a[i] = .5 * Math.sin(TAU * 1250 * t + q) + .30 * Math.sin(TAU * 1875 * t + q * 1.5 + 1) + .22 * Math.sin(TAU * 2500 * t + q * 2) + .13 * Math.sin(TAU * 3750 * t + q * 3 + 2) + .10 * Math.sin(TAU * 4375 * t + 1) + .25 * Math.sin(TAU * 625 * t + q); } }), sr: 22050 }; }
export function jetwind() { const mk = s => jband(s, 6, (a, sr, R) => { let m = 0, w = 0; for (let i = 0; i < a.length; i++) { const n = R() * 2 - 1; m += (n - m) * .22; w += (R() * 2 - 1 - w) * .0006; a[i] = (n * .5 - m * .55) * (1 + clampf(w * 40, -.55, .55)); } }); return { l: mk(14), r: mk(15), sr: 22050 }; }
export function jetburn() { return { l: jband(6, 4, (a, sr, R) => { let m = 0, l = 0, k = 0, c = 0; for (let i = 0; i < a.length; i++) { const n = R() * 2 - 1; if (R() < .006) k = (R() - .35) * 2.6; k *= .982; c += (k - c) * .5; m += (n - m) * .16; l += (n - l) * .03; a[i] = c * .8 + m * .7 + l * 2.4 + .3 * Math.sin(TAU * 62 * i / sr + l * 3); } }), sr: 22050 }; }
export function jetext() { return { l: jband(7, 5, (a, sr, R) => { let m = 0, h = 0, l = 0, k = 0, c = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, n = R() * 2 - 1; if (R() < .004) k = (R() - .4) * 2; k *= .985; c += (k - c) * .5; m += (n - m) * .42; h += (m - h) * .03; l += (n - l) * .05; a[i] = (m - h) * .75 + l * 1.7 + c * .5 + .09 * Math.sin(TAU * 1480 * t + l * 4) + .06 * Math.sin(TAU * 2220 * t); } }), sr: 22050 }; }
export function mslloop() { return { l: jband(8, 3, (a, sr, R) => { let m = 0, h = 0, l = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, n = R() * 2 - 1; m += (n - m) * .5; h += (m - h) * .16; l += (n - l) * .06; a[i] = ((m - h) * 1.1 + l * 1.3) * (.8 + .2 * Math.sin(TAU * 47 * t)); } }), sr: 22050 }; }
/** A gale at sea: rain on planks, wind in the rigging that rises and falls, and waves rolling past the hull. */
export function gale() { const mk = s => level(loop(19, 22050, (a, sr) => { const R = makeRng(s); let m = 0, h = 0, l = 0, l2 = 0, k = 0, c = 0, w = 0, y1 = 0, y2 = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, n = R() * 2 - 1, g = .5 + .5 * Math.sin(t * .66 + s) * Math.sin(t * .29 + s * 1.7), sw = Math.max(0, Math.sin(t * TAU / 6.4 + (s > 40 ? .7 : 0))) ** 2; m += (n - m) * .55; h += (m - h) * .22; l += (n - l) * .055; l2 += (l - l2) * .06; w += (n - w) * .0008; if (R() < .012) k = (R() - .5) * 1.7; k *= .90; c += (k - c) * .6; const f = 430 + 260 * g + w * 900, q = 2 * Math.cos(TAU * f / sr) * .9965; const y = n * .010 + q * y1 - .9930 * y2; y2 = y1; y1 = y; a[i] = (m - h) * .20 + c * .16 + (l - l2) * (.45 + 1.7 * sw) + l2 * 1.5 + y * (.05 + .30 * g * g); } }), .6); return { l: mk(33), r: mk(47), sr: 22050 }; }
const clampf = (v, a, b) => v < a ? a : v > b ? b : v;
/** Two beats of a heart, for when health is low. */
export function heart() { const sr = 22050, a = new Float32Array(Math.round(sr * .92)); for (const [t0, v] of [[.02, 1], [.24, .7]]) { let p = 0; for (let i = 0; i < sr * .22; i++) { const t = i / sr; p += TAU * (42 + 38 * Math.exp(-t / .02)) / sr; a[Math.round(t0 * sr) + i] += Math.sin(p) * Math.exp(-t / .06) * Math.min(1, t / .004) * v; } } return { l: level(a, .9), sr }; }
export const LOOPS = { air, heart, water, front, jetroar, jetwhine, jetwind, jetburn, jetext, mslloop, gale, music: track, under };
