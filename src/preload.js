'use strict';
const { contextBridge, ipcRenderer: i } = require('electron');
const on = ch => f => i.on(ch, (_, d) => f(d));
contextBridge.exposeInMainWorld('api', {
  boot: () => i.invoke('boot'), save: s => i.send('save', s), images: k => i.invoke('images', k), fonts: () => i.invoke('fonts'), copy: t => i.send('copy', t),
  compact: v => i.invoke('compact', v), scanMode: m => i.send('scan-mode', m), windowInfo: () => i.invoke('window-info'), pickGame: () => i.invoke('pick-game'),
  detail: id => i.invoke('detail', id), guide: (id, over) => i.invoke('guide', id, over), guideAct: a => i.send('guide-act', a), onGuideState: on('guide-state'), popup: v => i.send('popup', v), popupView: v => i.send('popup-view', v), popupAct: a => i.send('popup-act', a), onPopupAct: on('popup-act'), onPopupView: on('popup-view'), onPopupState: on('popup-state'),
  checkUpdate: () => i.invoke('check-update'), installUpdate: () => i.invoke('install-update'), onUpdate: on('update'),
  onProgress: on('progress'), onScan: on('scan'), onToast: on('toast'),
});
