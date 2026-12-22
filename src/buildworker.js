'use strict';
// Exécuté dans un thread à part : lit le jeu et écrit le cache.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const g = require('./gamedata');
const { dir, out } = workerData;
fs.mkdirSync(out, { recursive: true });
const say = m => parentPort && parentPort.postMessage(m);
say({ step: 'Lecture des quêtes et des succès…' });
const db = g.build(dir);
say({ step: 'Extraction des icônes…' });
try { g.buildIcons(dir, db.iconIds, db.P.map(p => p.g), path.join(out, 'icons')); }
catch (e) { fs.writeFileSync(path.join(out, 'icons.json'), '{}'); fs.writeFileSync(path.join(out, 'icons.bin'), ''); say({ warn: 'icônes : ' + e.message }); }
delete db.iconIds;
fs.writeFileSync(path.join(out, 'db.json.tmp'), JSON.stringify(db));
fs.renameSync(path.join(out, 'db.json.tmp'), path.join(out, 'db.json'));
say({ done: true });
