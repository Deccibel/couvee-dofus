'use strict';
const { contextBridge, ipcRenderer: i } = require('electron');
const on = ch => f => i.on(ch, (_, d) => f(d));
contextBridge.exposeInMainWorld('api', {
  boot: () => i.invoke('boot'), save: s => i.send('save', s), images: k => i.invoke('images', k), fonts: () => i.invoke('fonts'), stuff: () => i.invoke('stuff'), copy: t => i.send('copy', t),
  scanMode: m => i.send('scan-mode', m), windowInfo: () => i.invoke('window-info'), pickGame: () => i.invoke('pick-game'),
  checkUpdate: () => i.invoke('check-update'), installUpdate: () => i.invoke('install-update'), onUpdate: on('update'),
  onProgress: on('progress'), onScan: on('scan'), onToast: on('toast'), onShared: on('shared'),
});
