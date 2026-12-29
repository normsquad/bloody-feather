// Films the picture into a video file: what the canvas shows, with the sound of the game.
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const failed = new Set(); // formats this computer promised and then could not write
export const canClip = c => typeof MediaRecorder !== 'undefined' && !!c.captureStream;
export class Clip {
  constructor(canvas, snd) {
    const st = canvas.captureStream(60); this.snd = snd; this.tap = null; if (snd.ctx && snd.master) { this.tap = snd.ctx.createMediaStreamDestination(); snd.master.connect(this.tap); for (const t of this.tap.stream.getAudioTracks()) st.addTrack(t); } this.st = st; this.parts = []; this.t0 = performance.now(); let R = null; const bps = Math.min(24e6, Math.max(6e6, canvas.width * canvas.height * 6));
    for (const k of KINDS) { if (failed.has(k) || !MediaRecorder.isTypeSupported(k)) continue; try { R = new MediaRecorder(st, { mimeType: k, videoBitsPerSecond: bps, audioBitsPerSecond: 160000 }); this.kind = k.split(';')[0]; this.type = k; R.start(1000); break; } catch { R = null; } } if (!R) { this._free(); throw new Error('This computer cannot record video'); }
    this.r = R; this.end = new Promise(ok => { R.ondataavailable = e => { if (e.data && e.data.size) this.parts.push(e.data); }; R.onstop = () => { this._free(); ok(new Blob(this.parts, { type: this.kind })); }; R.onerror = () => { try { R.stop(); } catch { this._free(); ok(null); } }; });
  }
  get secs() { return (performance.now() - this.t0) / 1000; }
  _free() { if (this.tap) { try { this.snd.master.disconnect(this.tap); } catch { /* already gone */ } this.tap = null; } for (const t of this.st.getTracks()) t.stop(); }
  /** Finish and hand the file over. Returns its size, or 0 when nothing was filmed. */
  async stop(name) { this.len = this.secs; if (this.r.state !== 'inactive') this.r.stop(); const b = await this.end; if (!b || !b.size) { failed.add(this.type); return 0; } const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name + (this.kind.includes('mp4') ? '.mp4' : '.webm'); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); this.blob = b; return b.size; }
}
