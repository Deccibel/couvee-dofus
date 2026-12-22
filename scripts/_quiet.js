'use strict';
const { app, dialog } = require('electron');
dialog.showErrorBox = (t, c) => console.error(`${t}\n${c}`);
const bail = e => { console.error((e && e.stack) || e); app.exit(1); };
process.on('uncaughtException', bail); process.on('unhandledRejection', bail);
setTimeout(() => { console.error('délai dépassé'); app.exit(2); }, 55000).unref();
