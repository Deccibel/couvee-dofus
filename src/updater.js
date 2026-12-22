'use strict';
// Mises à jour depuis les releases GitHub : latest.json ({ version, notes, sha256 }) et Couvee-Setup.exe.
// L'appli signale une nouvelle version ; l'installation attend toujours un clic, pour ne pas couper une partie.
const { net, app } = require('electron');
const { spawn } = require('child_process');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const FEED = process.env.COUVEE_FEED || 'https://github.com/Deccibel/couvee-dofus/releases/latest/download';

function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
async function get(name) { const r = await net.fetch(`${FEED}/${name}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; }
async function check() {
  try { const f = await (await get('latest.json')).json(); return f.version && newer(f.version, app.getVersion()) ? { version: String(f.version), notes: String(f.notes || ''), sha256: f.sha256 } : {}; }
  catch { return { error: 'Impossible de vérifier les mises à jour pour le moment.' }; }
}
async function download() {
  const f = await check(); if (!f.version) return f;
  try {
    const b = Buffer.from(await (await get('Couvee-Setup.exe')).arrayBuffer());
    if (crypto.createHash('sha256').update(b).digest('hex') !== f.sha256) throw new Error('fichier incomplet');
    const exe = path.join(os.tmpdir(), `Couvee-Setup-${f.version.replace(/[^\d.]/g, '')}.exe`); fs.writeFileSync(exe, b);
    return { exe, version: f.version };
  } catch (e) { return { error: `Mise à jour impossible : ${e.message}` }; }
}
function install(exe) { spawn(exe, ['/S', '--relaunch'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); setTimeout(() => app.quit(), 500); }
module.exports = { check, download, install, newer };
