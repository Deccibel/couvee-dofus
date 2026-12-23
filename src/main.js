'use strict';
const { app, BrowserWindow, ipcMain, dialog, clipboard, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Worker } = require('worker_threads');
const { findGame, FORMAT, SA } = require('./gamedata');
const assets = require('./assets');
const updater = require('./updater');

const TEST = !!process.env.COUVEE_TEST;
app.setPath('userData', process.env.COUVEE_USERDATA || path.join(app.getPath('appData'), 'Couvee'));
if (TEST) {
  dialog.showErrorBox = (t, c) => console.error(`${t}\n${c}`);
  const bail = e => { console.error((e && e.stack) || e); app.exit(1); };
  process.on('uncaughtException', bail); process.on('unhandledRejection', bail);
}
if (!TEST && !app.requestSingleInstanceLock()) app.quit();

const UD = app.getPath('userData');
const STATE = path.join(UD, 'progression.json');
let win = null, state = null, compact = false, normalBounds = null;

// --- sauvegarde -------------------------------------------------------------
function loadState() {
  for (const f of [STATE, STATE + '.bak']) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch {} }
  return { v: 1, profiles: [], current: null, settings: {} };
}
function saveState(s) {
  if (!s || !Array.isArray(s.profiles)) return;
  state = s; fs.mkdirSync(UD, { recursive: true });
  fs.writeFileSync(STATE + '.tmp', JSON.stringify(s));
  try { if (fs.existsSync(STATE)) fs.copyFileSync(STATE, STATE + '.bak'); } catch {}
  fs.renameSync(STATE + '.tmp', STATE);
}

// --- données du jeu ------------------------------------------------------------
let db = null, images = null, cacheDir = null, saDir = null;
const send = (ch, d) => { if (win && !win.isDestroyed()) win.webContents.send(ch, d); };
function openCache(dir) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
  if (j.format !== FORMAT) throw new Error('ancien format');
  images = null; cacheDir = dir; return j;
}
async function loadGame() {
  const base = path.join(UD, 'jeu');
  const g = findGame(state.settings.gameDir);
  if (g) {
    saDir = path.join(g.dir, ...SA); const out = path.join(base, `${g.version}-${FORMAT}`);
    try { return { db: (db = openCache(out)), dir: g.dir }; } catch {}
    try {
      await new Promise((ok, ko) => {
        const w = new Worker(path.join(__dirname, 'buildworker.js'), { workerData: { dir: g.dir, out } });
        w.on('message', m => { if (m.step) send('progress', m.step); if (m.done) ok(); }); w.on('error', ko); w.on('exit', c => c && ko(new Error('lecture interrompue')));
      });
      db = openCache(out);
      for (const d of fs.readdirSync(base)) if (path.join(base, d) !== out) fs.rmSync(path.join(base, d), { recursive: true, force: true });
      return { db, dir: g.dir };
    } catch (e) {
      const old = lastCache(base); if (old) return { db: (db = old), dir: g.dir, stale: e.message };
      return { error: `Lecture du jeu impossible : ${e.message}`, dir: g.dir };
    }
  }
  const old = lastCache(base);
  return old ? { db: (db = old), dir: null } : { error: 'Dofus est introuvable sur cet ordinateur.', dir: null };
}
function lastCache(base) { try { for (const d of fs.readdirSync(base).sort().reverse()) { try { return openCache(path.join(base, d)); } catch {} } } catch {} return null; }
function readImages(keys) {
  if (!cacheDir || !saDir) return {};
  if (!images) { try { images = assets.reader(saDir, JSON.parse(fs.readFileSync(path.join(cacheDir, 'images.json'), 'utf8'))); } catch { images = () => null; } }
  const out = {}; for (const k of keys.slice(0, 120)) out[k] = images(String(k)); return out;
}
function fonts() { try { return JSON.parse(fs.readFileSync(path.join(cacheDir, 'fonts.json'), 'utf8')); } catch { return {}; } }

// --- lecture de l'écran (facultative) -----------------------------------------------
const HELPER = app.isPackaged ? path.join(process.resourcesPath, 'ecran.exe') : path.join(__dirname, '..', 'native', 'bin', 'ecran.exe');
let helper = null, waiting = [], timer = null, buf = '';
function startHelper() {
  if (helper) return;
  helper = spawn(HELPER, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  helper.stdout.setEncoding('utf8'); buf = '';
  const me = helper;
  helper.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); const f = waiting.shift(); if (f) { try { f(JSON.parse(l)); } catch { f({ ok: false }); } } } });
  const end = () => { if (helper !== me) return; helper = null; waiting.splice(0).forEach(f => f({ ok: false, error: 'lecteur arrêté' })); };
  helper.on('exit', end); helper.on('error', end); helper.stdin.on('error', () => {});
}
function ask(cmd) { startHelper(); return new Promise(ok => { waiting.push(ok); helper.stdin.write(cmd + '\n'); }); }
function stopHelper() { if (helper) { try { helper.stdin.write('quit\n'); } catch {} } }
let mode = 'off'; // off | title (nom de la fenêtre seulement) | chat | import
function setMode(m) {
  mode = m; clearTimeout(timer); timer = null;
  if (m === 'off') { stopHelper(); return; }
  let n = 0; if (m === 'import') ask('fresh');
  const tick = async () => {
    const my = mode; const full = my === 'import' || state.settings.zone === 'all' || ++n % 3 === 0; // une lecture sur trois couvre toute la fenêtre (niveau)
    const r = await ask(my === 'title' ? 'info' : `scan ${full ? '0 0 100 100' : '0 45 48 55'}`);
    if (mode !== my) return;
    send('scan', { mode: my, ...r });
    timer = setTimeout(tick, my === 'import' ? 700 : my === 'title' ? (r.game ? 10000 : 5000) : r.game ? 3000 : 8000);
  };
  tick();
}

// --- fenêtre ------------------------------------------------------------------
function setCompact(on) {
  if (!win || on === compact) return compact;
  compact = on;
  if (on) {
    normalBounds = win.getBounds(); if (win.isMaximized()) win.unmaximize();
    win.setMinimumSize(300, 260);
    const { screen } = require('electron'); const a = screen.getDisplayMatching(normalBounds).workArea;
    win.setBounds(state.settings.compactBounds || { x: a.x + a.width - 380, y: a.y + 60, width: 360, height: 560 });
    win.setAlwaysOnTop(true, 'screen-saver');
  } else {
    state.settings.compactBounds = win.getBounds();
    win.setAlwaysOnTop(false); win.setMinimumSize(900, 620); if (normalBounds) win.setBounds(normalBounds);
  }
  return compact;
}
function createWindow() {
  Menu.setApplicationMenu(null);
  const b = state.settings.bounds || { width: 1240, height: 820 };
  win = new BrowserWindow({
    ...b, minWidth: 900, minHeight: 620, show: false, backgroundColor: '#1b1d32', title: 'Couvée', titleBarStyle: 'hidden', titleBarOverlay: { color: '#474563', symbolColor: '#ffffff', height: 43 }, icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: TEST },
  });
  if (!TEST) win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('close', () => { try { const s = loadState(); s.settings = { ...s.settings, ...(compact ? { compactBounds: win.getBounds(), bounds: normalBounds } : { bounds: win.isMaximized() ? win.getNormalBounds() : win.getBounds() }) }; saveState(s); } catch {} });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

ipcMain.handle('boot', async () => ({ state, ...(await loadGame()), app: app.getVersion() }));
ipcMain.on('save', (_, s) => { try { saveState({ ...s, settings: { ...s.settings, bounds: state.settings.bounds, compactBounds: state.settings.compactBounds } }); } catch (e) { send('toast', 'Sauvegarde impossible : ' + e.message); } });
ipcMain.handle('images', (_, k) => readImages(Array.isArray(k) ? k : []));
ipcMain.handle('fonts', () => fonts());
ipcMain.on('copy', (_, t) => { if (!TEST) clipboard.writeText(String(t).slice(0, 200)); });
ipcMain.handle('compact', (_, on) => setCompact(!!on));
ipcMain.on('scan-mode', (_, m) => setMode(process.env.COUVEE_TEST === 'isole' ? 'off' : ['title', 'chat', 'import'].includes(m) ? m : 'off'));
ipcMain.handle('window-info', () => ask('info').then(r => { if (mode === 'off') stopHelper(); return r; }));
ipcMain.handle('pick-game', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Dossier de Dofus (celui qui contient Dofus.exe)', properties: ['openDirectory'] });
  if (r.canceled) return { canceled: true };
  if (!findGame(r.filePaths[0]) || findGame(r.filePaths[0]).dir !== r.filePaths[0]) return { error: 'Ce dossier ne contient pas Dofus 3.' };
  state.settings.gameDir = r.filePaths[0]; saveState(state); return { dir: r.filePaths[0] };
});

ipcMain.handle('check-update', () => updater.check());
ipcMain.handle('install-update', async () => { const r = await updater.download(); if (r.exe) updater.install(r.exe); return { error: r.error }; });
function autoCheck() { updater.check().then(u => { if (u.version) send('update', u); }); }

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { state = loadState(); createWindow(); if (app.isPackaged && !TEST) { setTimeout(autoCheck, 12000); setInterval(autoCheck, 6 * 3600000); } });
app.on('window-all-closed', () => { stopHelper(); app.quit(); });
app.on('quit', () => { if (helper) helper.kill(); });
module.exports = { get win() { return win; }, setCompact };
