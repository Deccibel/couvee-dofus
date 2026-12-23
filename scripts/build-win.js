'use strict';
// Construit dist/Couvee-win32-x64/Couvee.exe puis dist/Couvee-Setup-<version>.exe (NSIS) : npm run dist:win
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const pkg = require('../package.json');
const run = (cmd, args) => { console.log(`> ${path.basename(cmd)} ${args.join(' ')}`); execFileSync(cmd, args, { stdio: 'inherit', cwd: ROOT }); };

fs.mkdirSync(DIST, { recursive: true });

// 0. lecteur d'écran (C# fourni avec Windows)
const helper = require('./build-native');

// 1. appli
const ignore = '^/(test|scripts|build|dist|dev|native|shots|[^/]*\\.log|README\\.md|\\.git\\w*|package-lock\\.json|node_modules/(electron|@electron|\\.bin))($|/)';
run(process.execPath, [
  path.join(ROOT, 'node_modules', '@electron', 'packager', 'bin', 'electron-packager.mjs'),
  '.', 'Couvee',
  '--platform=win32', '--arch=x64', `--out=${DIST}`,
  '--icon=assets/icon.ico',
  `--extra-resource=${helper}`,
  '--asar', '--overwrite', `--ignore=${ignore}`,
  `--app-version=${pkg.version}`, `--build-version=${pkg.version}`,
  '--app-copyright=Astrolabe',
  '--win32metadata.CompanyName=Astrolabe', '--win32metadata.ProductName=Astrolabe',
  '--win32metadata.FileDescription=Astrolabe', '--win32metadata.InternalName=Couvee',
  '--win32metadata.OriginalFilename=Couvee.exe',
]);
const appDir = path.join(DIST, 'Couvee-win32-x64');

// 2. installeur
const makensis = ['C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe'].find((p) => fs.existsSync(p));
if (!makensis) { console.log('NSIS introuvable : pas d’installeur.'); process.exit(0); }
const out = path.join(DIST, `Couvee-Setup-${pkg.version}.exe`);
run(makensis, ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${pkg.version}`, `-DSRC_DIR=${appDir}`, `-DOUT_FILE=${out}`,
  `-DICON=${path.join(ROOT, 'assets', 'icon.ico')}`, path.join(ROOT, 'build', 'installer.nsi')]);
console.log(`\nInstalleur prêt : ${out}`);
