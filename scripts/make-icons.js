'use strict';
// Génère assets/icon.png, icon.ico et tray*.png (rendu hors écran) : electron scripts/make-icons.js
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, dialog } = require('electron');
dialog.showErrorBox = (t, c) => console.error(`${t}\n${c}`);
process.on('uncaughtException', (e) => { console.error(e); app.exit(1); });
setTimeout(() => { console.error('délai dépassé'); app.exit(2); }, 60000).unref();

const ASSETS = path.join(__dirname, '..', 'assets');
fs.mkdirSync(ASSETS, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.disableHardwareAcceleration();
const keep = [];

async function render(px) {
  const win = new BrowserWindow({ width: px, height: px, useContentSize: true, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(__dirname, 'icon.html'), { query: { size: String(px) } });
  await wait(400);
  const img = await win.webContents.capturePage();
  keep.push(win);
  return img;
}

function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8); e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  const big = await render(512);
  const small = await render(64);
  const pick = (px) => (px <= 32 ? small : big).resize({ width: px, height: px, quality: 'best' }).toPNG();
  fs.writeFileSync(path.join(ASSETS, 'icon.png'), pick(256));
  fs.writeFileSync(path.join(ASSETS, 'icon.ico'), ico([16, 24, 32, 48, 64, 128, 256].map((px) => ({ size: px, data: pick(px) }))));
  for (const [n, px] of [['tray.png', 16], ['tray@1.25x.png', 20], ['tray@1.5x.png', 24], ['tray@2x.png', 32]]) fs.writeFileSync(path.join(ASSETS, n), pick(px));
  console.log('icônes ok');
  app.exit(0);
});
