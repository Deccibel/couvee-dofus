'use strict';
// Publie une version sur GitHub : changer "version" dans package.json, puis
//   NOTES="ce qui change" node scripts/release.js
// La release v<version> contient latest.json et Couvee-Setup.exe : les applis installées la récupèrent seuls.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const run = (cmd, args) => { console.log(`> ${cmd} ${args.join(' ')}`); execFileSync(cmd, args, { stdio: 'inherit', cwd: ROOT }); };

if (!process.argv.includes('--no-build')) run(process.execPath, [path.join(__dirname, 'build-win.js')]);

const setup = path.join(DIST, `Couvee-Setup-${pkg.version}.exe`);
if (!fs.existsSync(setup)) throw new Error(`introuvable : ${setup}`);
fs.copyFileSync(setup, path.join(DIST, 'Couvee-Setup.exe'));
const notes = process.env.NOTES || `Astrolabe ${pkg.version}`;
fs.writeFileSync(path.join(DIST, 'latest.json'), JSON.stringify({ version: pkg.version, notes, sha256: require('crypto').createHash('sha256').update(fs.readFileSync(setup)).digest('hex') }));

run('gh', ['release', 'create', `v${pkg.version}`, path.join(DIST, 'latest.json'), path.join(DIST, 'Couvee-Setup.exe'),
  '--title', `Astrolabe ${pkg.version}`, '--notes', notes, '--latest']);
