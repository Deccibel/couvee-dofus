'use strict';
// Vérifie la mise à jour de bout en bout avec un faux serveur (rien n'est installé).
require('./_quiet'); const http = require('http'), crypto = require('crypto'), fs = require('fs'); const { app } = require('electron');
const file = Buffer.from('MZ' + 'x'.repeat(200000)); let sha = crypto.createHash('sha256').update(file).digest('hex'), v = '1.0.1';
app.getVersion = () => '1.0.0';
const s = http.createServer((q, r) => r.end(q.url.endsWith('.json') ? JSON.stringify({ version: v, notes: 'essai', sha256: sha }) : file)).listen(0, '127.0.0.1', () => app.whenReady().then(async () => {
  process.env.COUVEE_FEED = `http://127.0.0.1:${s.address().port}`; const u = require('../src/updater');
  const ok = await u.download(); console.log('téléchargée :', ok.version, fs.statSync(ok.exe).size === file.length); fs.unlinkSync(ok.exe);
  sha = '0'; console.log('fichier altéré refusé :', !!(await u.download()).error); v = '1.0.0'; console.log('déjà à jour :', !(await u.check()).version); app.exit(0);
}));
