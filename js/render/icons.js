// Small pictures of guns, finishes, grenades and chickens, drawn ahead of time by tools/build-pictures.mjs. A picture that is not in
// here, or does not load, is drawn live by preview.js instead.
import { ICONS } from '../data/icons.js';
import { dressOf } from '../data/chickens.js';
const BASE = new URL('../../assets/icons/', import.meta.url).href, pages = new Map();
function page(name) { let p = pages.get(name); if (p) { pages.delete(name); pages.set(name, p); return p; } const im = new Image(); p = { im, ok: false, bad: false, wait: [] }; const end = k => { p[k] = true; for (const f of p.wait.splice(0)) f(); }; im.onload = () => end('ok'); im.onerror = () => { pages.delete(name); end('bad'); }; im.decoding = 'async'; im.src = BASE + name + '.webp'; pages.set(name, p); if (pages.size > 150) for (const [k, v] of pages) if (v.ok) { pages.delete(k); break; } return p; }
/** Where the picture for this spec is, or null. */
function find(s) {
  if (s.gun === 'swatch') { const i = ICONS.swatch.indexOf(s.skin); return i < 0 ? null : { f: 'swatch', i, k: 'swatch' }; }
  if (s.gun) { const i = ICONS.guns.indexOf(s.gun), k = s.skin || 'stock'; return i < 0 || !ICONS.skins.includes(k) ? null : { f: 'skin-' + k, i, k: 'gun', box: ICONS.box[i], roll: s.roll }; }
  if (s.lethal) { const i = ICONS.lethals.indexOf(s.lethal); return i < 0 ? null : { f: 'lethals', i, k: 'lethal' }; }
  const id = dressOf(s.head || s.body), i = ICONS.birds.indexOf(id); if (i < 0) return null; if (s.head) return { f: 'heads', i, k: 'head' }; return s.hold === 'warden' && s.fit === 1 && !s.holdSkin && !s.emote ? { f: 'bird-' + id, i: 0, k: 'bird', box: ICONS.full[i] } : null;
}
function draw(x, w, h, q, im, s) {
  const [cw, ch, n] = ICONS.cell[q.k], sx = q.i % n * cw, sy = Math.floor(q.i / n) * ch, b = q.box || [.5, .5, .5, .5], z = s.gun || s.lethal ? s.zoom || 1 : 1; x.clearRect(0, 0, w, h); x.save(); x.imageSmoothingQuality = 'high'; x.translate(w / 2, h / 2);
  let bw = b[2] * 2 * cw, bh = b[3] * 2 * ch; if (q.roll) { const c = Math.abs(Math.cos(q.roll)), d = Math.abs(Math.sin(q.roll)); [bw, bh] = [bw * c + bh * d, bh * c + bw * d]; x.rotate(q.roll); } const k = (q.box ? Math.min(w / bw, h / bh) * .92 : Math.min(w / cw, h / ch)) * z; x.drawImage(im, sx, sy, cw, ch, -b[0] * cw * k, -b[1] * ch * k, cw * k, ch * k); x.restore();
  if (s.white) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; if (s.gun) { const d = h < 60 ? .9 : .6; for (const [i, j] of [[d, 0], [-d, 0], [0, d], [0, -d]]) x.drawImage(x.canvas, i, j); } }
}
/** Is the picture for this spec already in memory? Then it can be drawn at once. */
export const here = s => { const q = find(s), p = q && pages.get(q.f); return !!(p && p.ok); };
/** Put a stored picture on a canvas: true when it is there or on its way. miss() is called if it turns out not to load. */
export function icon(el, s, w, h, k, miss) {
  const q = find(s); if (!q) return false; const p = page(q.f), go = () => { if (el._pv !== k) return; if (p.bad) { miss(); return; } draw(el.getContext('2d'), w, h, q, p.im, s); el._ok = 1; }; if (p.ok || p.bad) go(); else p.wait.push(go); return true;
}
