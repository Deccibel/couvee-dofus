'use strict';
// Fenêtre de guide : la vraie page du site, non modifiée, sous une barre de Couvée.
const { app, BrowserWindow, WebContentsView, net, session, shell, screen } = require('electron');
const fs = require('fs'), path = require('path'); const G = require('./guide');
const BAR = 44, DAY = 864e5;
module.exports = ({ TEST, prefs, icon }) => {
  let w = null, view = null, title = '', error = '', click = 0, pin = false, idx = null, stamp = 0; const file = () => path.join(app.getPath('userData'), 'guide.json');
  async function load(maxAge) {
    if (!idx) { try { const j = JSON.parse(fs.readFileSync(file(), 'utf8')); idx = new Map(j.l); stamp = j.t; } catch {} }
    if (idx && idx.size && Date.now() - stamp < maxAge) return idx;
    try { const r = await net.fetch(G.SITE + '/sitemap.xml', { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const n = G.index(await r.text()); if (n.size > 100) { idx = n; stamp = Date.now(); fs.writeFileSync(file(), JSON.stringify({ t: stamp, l: [...n] })); } } catch {}
    return idx || new Map();
  }
  async function locate(name) { let u = G.find(await load(7 * DAY), name); if (!u && Date.now() - stamp > DAY) u = G.find(await load(DAY), name); return u; } // page peut-être ajoutée depuis
  const push = () => { if (w && !w.isDestroyed()) w.webContents.send('guide-state', { title, url: view.webContents.getURL().replace(/^https:\/\/(www\.)?/, '') || 'dofuspourlesnoobs.com', pin, back: view.webContents.navigationHistory.canGoBack(), error }); };
  const outside = u => { if (/^https?:\/\//.test(u) && Date.now() - click < 1500 && !TEST) shell.openExternal(u); }; // seulement après un vrai clic du joueur
  // 5 px libres sur les bords pour pouvoir redimensionner la fenêtre
  const layout = () => { if (w && view) { const [a, b] = w.getContentSize(); view.setBounds({ x: 5, y: BAR, width: Math.max(0, a - 10), height: Math.max(0, b - BAR - 5) }); } };
  const setPin = v => { pin = v; w.setAlwaysOnTop(v, 'screen-saver'); };
  function make() {
    const s = session.fromPartition('persist:guide'); s.setPermissionRequestHandler((_, __, f) => f(false)); s.setPermissionCheckHandler(() => false); if (!s.guarded) { s.guarded = true; s.on('will-download', e => e.preventDefault()); }
    const b = prefs().guide, on = b && screen.getAllDisplays().some(({ workArea: a }) => b.x + b.width > a.x + 80 && b.x < a.x + a.width - 80 && b.y >= a.y - 10 && b.y < a.y + a.height - BAR);
    w = new BrowserWindow({ ...(on ? b : { width: 760, height: 820 }), minWidth: 420, minHeight: 320, show: false, frame: false, maximizable: true, backgroundColor: '#1b1d32', title: 'Couvée, guide', icon, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: TEST } });
    view = new WebContentsView({ webPreferences: { session: s, contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: TEST } }); w.contentView.addChildView(view); layout(); view.setVisible(false);
    const c = view.webContents, me = w;
    c.on('input-event', (_, e) => { if (['mouseDown', 'mouseUp', 'keyDown', 'rawKeyDown'].includes(e.type)) click = Date.now(); });
    c.setWindowOpenHandler(({ url }) => { if (G.inside(url)) { if (Date.now() - click < 1500) c.loadURL(url); } else outside(url); return { action: 'deny' }; });
    for (const n of ['will-navigate', 'will-redirect']) c.on(n, e => { if (e.isMainFrame !== false && !G.inside(e.url)) { e.preventDefault(); outside(e.url); } });
    c.on('did-navigate', push); c.on('did-navigate-in-page', push); c.on('dom-ready', () => { if (w === me && !error) { view.setVisible(true); push(); } });
    c.on('did-fail-load', (_, code, __, ___, main) => { if (main && code !== -3 && w === me) { error = 'Le site ne répond pas pour le moment.'; view.setVisible(false); push(); } });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault());
    w.on('resize', layout); w.on('close', () => { if (!w.isMaximized()) prefs().guide = w.getBounds(); }); w.on('closed', () => { if (w === me) { try { c.close(); } catch {} w = view = null; } });
    w.loadFile(path.join(__dirname, '..', 'renderer', 'guide.html'));
  }
  async function open(name, over) {
    const u = await locate(name); if (!u) { if (!TEST) shell.openExternal(G.search(name)); return { found: false }; }
    title = name; error = ''; if (!w) { make(); setPin(!!over); } else if (over && !pin) setPin(true);
    if (view.webContents.getURL() !== u) { view.setVisible(false); view.webContents.loadURL(u).catch(() => {}); } push();
    if (!TEST) { if (w.isMinimized()) w.restore(); w.show(); } return { found: true, url: u };
  }
  function act(a) {
    if (!w) return;
    if (a === 'ready') push(); else if (a === 'back') view.webContents.navigationHistory.goBack(); else if (a === 'pin') { setPin(!pin); push(); }
    else if (a === 'web') { const u = view.webContents.getURL(); if (G.inside(u) && !TEST) shell.openExternal(u); } else if (a === 'close') w.close();
  }
  return { open, act, close: () => { if (w) w.close(); }, bounds: () => { if (w && !w.isMaximized()) prefs().guide = w.getBounds(); }, get win() { return w; }, get view() { return view; }, locate };
};
