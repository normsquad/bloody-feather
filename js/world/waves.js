// The storm swell. Ships, swimmers and the picture all read the same few waves, so what you see is what rocks the deck.
/** direction x, z; waves per metre (times 2 pi); speed; height. */
export const SWELL = [[.86, .51, .066, .80, 2.10], [.42, .91, .112, 1.08, 1.05], [.98, -.18, .187, 1.38, .60], [-.28, .96, .33, 1.85, .27], [.62, -.78, .56, 2.4, .13]].map(([x, z, k, w, a]) => { const l = Math.hypot(x, z); return [x / l * k, z / l * k, w, a]; });
/** Height of the sea above its resting level. Crests are sharper than troughs, as in real weather. */
export function seaH(x, z, t) { let h = 0; for (let i = 0; i < 5; i++) { const s = SWELL[i]; h += s[3] * (2 * Math.exp(Math.sin(x * s[0] + z * s[1] + t * s[2]) - 1) - .93); } return h; }
const f = v => Number.isInteger(v) ? v + '.0' : v.toFixed(5);
/** The same in GLSL: returns height, slope x, slope z. */
export const SEA_GLSL = `vec3 seaAt(vec2 p, float t){ vec3 r = vec3(0.0); float s, e; ${SWELL.map(s => `s = p.x*${f(s[0])} + p.y*${f(s[1])} + t*${f(s[2])}; e = 2.0*${f(s[3])}*exp(sin(s) - 1.0); r += vec3(e - ${f(s[3] * .93)}, e*cos(s)*${f(s[0])}, e*cos(s)*${f(s[1])});`).join(' ')} return r; }
`;
