// Where progress is kept: this browser always, plus the player's private cloud space when the page offers one.
const KEY = 'voltslide.save';
export const local = { load() { let a = null, b = null; try { a = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* none */ } try { b = JSON.parse(window.desktop && window.desktop.load() || 'null'); } catch { /* none */ } return b && (!a || (b.t || 0) >= (a.t || 0)) ? b : a; }, save(d) { if (globalThis.window && window.desktop) window.desktop.save(JSON.stringify(d)); try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; } }, works() { try { localStorage.setItem(KEY + '.test', '1'); localStorage.removeItem(KEY + '.test'); return true; } catch { return false; } }, clear() { if (globalThis.window && window.desktop) window.desktop.save(''); try { localStorage.removeItem(KEY); } catch { /* nothing to do */ } } };
export class Store {
  constructor() { this.doc = null; this.cloud = false; this.ok = local.works(); this.last = 0; this.wait = null; }
  load() { return local.load(); }
  save(d) { this.ok = local.save(d); if (this.doc) this._cloud(d); }
  /** At most one cloud write every 20 seconds, and never two at once. */
  _cloud(d) { this.next = d; if (this.wait || this.busy) return; this.wait = setTimeout(() => { this.wait = null; this._push(); }, Math.max(0, 20e3 - (Date.now() - this.last))); }
  async _push() { if (this.busy || !this.next) return; const d = this.next, s = JSON.stringify(d); if (s === this.sent) return; this.busy = true; this.last = Date.now(); try { await this.doc.set({ v: 1, t: d.t, s }); this.sent = s; this.cloud = true; } catch { this.cloud = false; /* the local copy is still there */ } this.busy = false; if (this.next && JSON.stringify(this.next) !== this.sent) this._cloud(this.next); }
  /** The page is closing or going to the background: send what is waiting right away. */
  flush() { if (!this.doc || !this.next) return; clearTimeout(this.wait); this.wait = null; this._push(); }
  /** Connect the cloud copy. If it is newer than this browser's copy, hand it to the profile. */
  async link(doc, prof) { const snap = await doc.get(); if (!snap.exists && snap.metadata && snap.metadata.fromCache) return false; let far = null; if (snap.exists) { try { far = JSON.parse(snap.data().s); } catch { far = null; } } this.doc = doc; const mine = prof.d; if (far && (prof.isNew || far.t > mine.t && worth(far) >= worth(mine) * .5 || worth(far) > worth(mine) * 1.5)) { prof.load(far); local.save(prof.d); return true; } prof.dirty = true; prof.save(); return false; }
  words() { return this.cloud ? 'Progress is saved to your account and in this browser.' : this.ok ? 'Progress is saved in this browser.' : 'This browser is blocking storage, so progress lasts until you close the page.'; }
}
export const worth = d => (d.stats ? d.stats.kills + d.stats.matches * 5 + d.stats.time / 60 : 0) + d.lv * 10;
