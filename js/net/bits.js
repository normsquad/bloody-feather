// Numbers in as few characters as they need: sixty-four signs carry six bits apiece.
import { clamp, wrapPi, PI } from '../util.js';

const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', AT = new Map([...AB].map((c, i) => [c, i]));
export class Pack {
  constructor() { this.s = ''; this.v = 0; this.n = 0; }
  put(v, b) { v = clamp(Math.round(v) || 0, 0, 2 ** b - 1); this.v = this.v * 2 ** b + v; this.n += b; while (this.n >= 6) { const q = 2 ** (this.n - 6), c = Math.floor(this.v / q); this.s += AB[c]; this.v -= c * q; this.n -= 6; } return this; }
  /** A number between lo and hi. */
  num(v, lo, hi, b) { return this.put((v - lo) / (hi - lo) * (2 ** b - 1), b); }
  ang(v, b) { return this.put(((wrapPi(v) + PI) / (PI * 2) * 2 ** b) % 2 ** b, b); }
  end() { if (this.n) this.put(0, 6 - this.n); const s = this.s; this.s = ''; return s; }
}
export class Unpack {
  constructor(s, i = 0) { this.s = typeof s === 'string' ? s : ''; this.i = i; this.v = 0; this.n = 0; }
  get(b) { while (this.n < b) { this.v = this.v * 64 + (AT.get(this.s[this.i++]) || 0); this.n += 6; } const q = 2 ** (this.n - b), c = Math.floor(this.v / q); this.v -= c * q; this.n -= b; return c; }
  num(lo, hi, b) { return lo + this.get(b) / (2 ** b - 1) * (hi - lo); }
  ang(b) { return wrapPi(this.get(b) / 2 ** b * PI * 2 - PI); }
  skip() { this.v = this.n = 0; }
}
