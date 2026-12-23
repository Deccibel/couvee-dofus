'use strict';
// Exécuté dans un thread à part : lit le jeu et écrit le cache.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const g = require('./gamedata'), a = require('./assets');
const { dir, out } = workerData; const sa = path.join(dir, ...g.SA);
fs.mkdirSync(out, { recursive: true });
const say = m => parentPort && parentPort.postMessage(m);
const put = (f, d) => { fs.writeFileSync(path.join(out, f + '.tmp'), JSON.stringify(d)); fs.renameSync(path.join(out, f + '.tmp'), path.join(out, f)); };
say({ step: 'Repérage des cartes et des images…' });
try { const x = a.buildIndex(sa); if (x.warn.length) say({ warn: x.warn.join(' ; ') }); put('images.json', { files: x.files, keys: x.keys }); } catch (e) { put('images.json', { files: [], keys: {} }); say({ warn: 'images : ' + e.message }); }
try { put('fonts.json', a.fonts(sa)); } catch (e) { put('fonts.json', {}); say({ warn: 'polices : ' + e.message }); }
say({ step: 'Lecture des quêtes et des succès…' });
put('db.json', g.build(dir));
say({ step: 'Lecture des équipements, des sorts et du guide…' });
put('stuff.json', require('./stuff').build(dir));
say({ done: true });
