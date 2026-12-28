// The desktop version: the same game in its own window. It runs the game's little server inside this program (only this computer can
// reach it), keeps the save in a normal file, and can draw through a different graphics engine when a driver gets the usual one wrong.
const { app, BrowserWindow, Menu, ipcMain, session, shell } = require('electron'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
let GAME = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(__dirname, '..'), HOME = path.join(app.getPath('appData'), 'Bloody Feather'); fs.mkdirSync(HOME, { recursive: true }); app.setPath('userData', path.join(HOME, 'browser'));
const SAVE = path.join(HOME, 'save.json'), ENGINE = path.join(HOME, 'engine.json'), LOG = path.join(HOME, 'graphics.txt'), read = (f, z) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return z; } }, write = (f, s) => { try { fs.writeFileSync(f + '.tmp', s); fs.renameSync(f + '.tmp', f); } catch (e) { console.error(e.message); } };
const ENGINES = process.platform === 'win32' ? [['default', 'Automatic'], ['gl', 'OpenGL'], ['d3d11on12', 'Direct3D 12'], ['vulkan', 'Vulkan']] : [['default', 'Automatic'], ['gl', 'OpenGL']], known = k => ENGINES.some(e => e[0] === k);

let eng = read(ENGINE, {}); if (!eng || !known(eng.use)) eng = { use: 'default', tried: [] }; if (!Array.isArray(eng.tried)) eng.tried = [];
if (eng.use !== 'default') app.commandLine.appendSwitch('use-angle', eng.use);
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); app.disableDomainBlockingFor3DAPIs(); // one driver crash must not lock the game out of 3D
if (!app.requestSingleInstanceLock()) app.exit(0);

let win = null, note = null, home = ''; const ours = e => !!home && !!e.senderFrame && e.senderFrame.url.startsWith(home), again = () => { app.relaunch(); app.exit(0); };
ipcMain.on('load', e => { let s = ''; if (ours(e)) try { s = fs.readFileSync(SAVE, 'utf8'); } catch { /* first start */ } e.returnValue = { save: s, engine: eng.use, engines: ENGINES }; });
ipcMain.on('save', (e, s) => { if (!ours(e) || typeof s !== 'string' || s.length > 4e6) return; if (s && fs.existsSync(SAVE)) try { const old = fs.statSync(SAVE + '.bak', { throwIfNoEntry: false }); if (!old || Date.now() - old.mtimeMs > 864e5) fs.copyFileSync(SAVE, SAVE + '.bak'); } catch { /* the save itself matters more */ } write(SAVE, s); });
ipcMain.on('engine', (e, k) => { if (!ours(e) || !known(k)) return; write(ENGINE, JSON.stringify({ use: k, tried: [] })); again(); });
ipcMain.on('next', (e, report) => { // the picture is wrong: go through the engines once
  if (!ours(e)) return; fs.appendFileSync(LOG, `${new Date().toISOString()} engine ${eng.use}\n${String(report).slice(0, 4000)}\n\n`); if (eng.tried.includes('all')) return; const tried = [...new Set([...eng.tried, eng.use])], left = ENGINES.find(q => !tried.includes(q[0])); write(ENGINE, JSON.stringify(left ? { use: left[0], tried } : { use: 'default', tried: ['all'] })); again();
});
ipcMain.on('quit', e => { if (ours(e)) app.quit(); });

// New versions come from here. A copy that Steam installed is left to Steam. "updates" in config.json changes the address, and "" switches it off.
const UPDATES = 'https://raw.githubusercontent.com/normsquad/bloody-feather/main/', STEAM = !!process.env.SteamAppId || /[\\/]steamapps[\\/]/i.test(process.execPath);
/** Take in a newer version before anything opens. Where Windows does not let the game write to its own folder, a copy in the player's own folder is used. */
async function renew() {
  if (!process.env.BF_UPDATE) return null; const at = f => path.join(GAME, f), num = d => String((read(path.join(d, 'files.json'), {}) || {}).version || '0').split('.').reduce((a, b) => a * 1000 + (+b || 0), 0);
  try { fs.writeFileSync(at('.try'), ''); fs.unlinkSync(at('.try')); } catch { const own = path.join(HOME, 'game'); try { if (num(GAME) > num(own)) { fs.rmSync(own, { recursive: true, force: true }); fs.cpSync(GAME, own, { recursive: true }); } GAME = own; } catch (e) { console.error(e.message); return null; } }
  let note = null; try { const { update } = await import(pathToFileURL(at('tools/update.mjs')).href); await update(GAME, t => { console.log(t); if (note || !t.startsWith('Updating')) return; note = new BrowserWindow({ width: 460, height: 190, frame: false, resizable: false, center: true, backgroundColor: '#0b0d10', title: 'Bloody Feather', icon: path.join(__dirname, 'icon.png') }); note.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#0b0d10;color:#fff;font:600 17px system-ui"><b style="font-size:26px">BLOODY <span style="color:#e6323e">FEATHER</span></b><p>Getting the new version. One moment.</p>')); }, 4000); } catch (e) { console.error(e.message); } return note;
}
async function serve() {
  const c = read(path.join(app.isPackaged ? process.resourcesPath : __dirname, app.isPackaged ? 'app/config.json' : 'config.json'), {}); Object.assign(process.env, { BF_DESKTOP: '1', BF_UPDATE: !app.isPackaged || STEAM ? '' : typeof c.updates === 'string' ? c.updates : UPDATES, BF_ONLINE: c.online || '', PORT: '47815', SCORES: path.join(HOME, 'scores.json') });
  if (!process.env.BF_UPDATE) process.env.BF_NO_UPDATE = '1'; note = await renew();
  const port = new Promise((ok, no) => { process.once('bloody-feather', ok); setTimeout(() => no(new Error('The game could not start its files.')), 15000); }); await import(pathToFileURL(path.join(GAME, 'server.mjs')).href); return port;
}
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null); home = `http://localhost:${await serve()}/`; const S = session.defaultSession, may = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'keyboardLock']); S.setPermissionRequestHandler((w, p, ok) => ok(may.has(p))); S.setPermissionCheckHandler((w, p) => may.has(p));
  win = new BrowserWindow({ width: 1280, height: 720, minWidth: 960, minHeight: 540, backgroundColor: '#0b0d10', title: 'Bloody Feather', icon: path.join(__dirname, 'icon.png'), fullscreen: !process.argv.includes('--windowed'), show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  if (note && !note.isDestroyed()) note.destroy(); win.once('ready-to-show', () => win.show()); win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(home)) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.key === 'F11' || k.alt && k.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } }); win.webContents.on('render-process-gone', () => { if (!win.isDestroyed()) setTimeout(() => win.reload(), 1000); }); win.loadURL(home);
}).catch(e => { require('electron').dialog.showErrorBox('Bloody Feather', e.message); app.exit(1); });
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on('window-all-closed', () => app.quit());
