// Where accounts live when the server runs on a normal computer: one folder, written so that a crash never leaves half a file.
import fs from 'node:fs'; import path from 'node:path';
export function disk(dir, log = console.log) {
  fs.mkdirSync(path.join(dir, 'saves'), { recursive: true, mode: 0o700 }); const FILE = path.join(dir, 'accounts.json'), of = id => path.join(dir, 'saves', id + '.json'); let all = {}; if (fs.existsSync(FILE)) all = JSON.parse(fs.readFileSync(FILE, 'utf8')); // a damaged file must stop the server, not be replaced by an empty one
  let late = null; const put = (f, s) => { fs.writeFileSync(f + '.tmp', s, { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }, write = () => { clearTimeout(late); late = null; put(FILE, JSON.stringify(all)); }; process.on('exit', () => { if (late) try { write(); } catch { /* nothing more to do */ } }); for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
  return { all, put() { late ||= setTimeout(() => { try { write(); } catch (e) { log('Accounts could not be saved: ' + e.message); } }, 800); }, del(id) { fs.rmSync(of(id), { force: true }); write(); }, load(id) { try { return fs.readFileSync(of(id), 'utf8'); } catch { return ''; } }, save(id, s) { put(of(id), s); } };
}
