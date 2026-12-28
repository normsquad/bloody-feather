// Small helpers for building the interface.
export const $ = (s, r = document) => r.querySelector(s);
/** h('div.panel#id', { onclick, html, style, data-x }, ...children). Strings become text, never markup; html is for our own icons only. */
export function h(spec, props, ...kids) {
  const m = spec.match(/^[\w-]+/), el = document.createElement(m ? m[0] : 'div'), id = spec.match(/#([\w-]+)/), cl = [...spec.matchAll(/\.([\w-]+)/g)].map(q => q[1]); if (id) el.id = id[1]; if (cl.length) el.className = cl.join(' ');
  if (props !== null && props !== undefined && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; } for (const k in props || {}) { const v = props[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else if (k === 'text') el.textContent = v; else if (k === 'style') typeof v === 'string' ? el.setAttribute('style', v) : Object.entries(v).forEach(([a, b]) => a.startsWith('--') ? el.style.setProperty(a, b) : el.style[a] = b); else if (k === 'class') el.className += ' ' + v; else el.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); return el;
}
export const btn = (label, cls, onclick, o = {}) => h('button.btn', { class: cls, onclick, type: 'button', ...o }, h('span', label));
/** Replace everything inside el. Empty entries are skipped. */
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(3).filter(k => k !== null && k !== undefined && k !== false)); return el; };
/** Only touch the page when a value really changed. */
export function set(el, v) { if (el._v !== v) { el._v = v; el.textContent = v; } }
export function css(el, k, v) { const s = el._s || (el._s = {}); if (s[k] !== v) { s[k] = v; if (k.startsWith('--')) el.style.setProperty(k, v); else el.style[k] = v; } }
export function cls(el, k, on) { const s = el._c || (el._c = {}); on = !!on; if (s[k] !== on) { s[k] = on; el.classList.toggle(k, on); } }

// ---- pictures inside long lists are only drawn once they scroll into view
const want = new WeakMap(), eye = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(L => { for (const e of L) if (e.isIntersecting) { eye.unobserve(e.target); const w = want.get(e.target); if (w) { want.delete(e.target); w[0].put(e.target, w[1]); } } }, { rootMargin: '160px' });
/** A canvas that asks the preview renderer for its picture when it is needed. */
export function pic(pv, spec, cls = '') { const c = h('canvas', { class: cls }); c.width = spec.w || 160; c.height = spec.h || 80; if (!eye || pv.has(spec)) return pv.put(c, spec); want.set(c, [pv, spec]); eye.observe(c); return c; }
