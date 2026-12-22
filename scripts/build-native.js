'use strict';
const fs = require('fs'), path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), W = process.env.WINDIR || 'C:\\Windows';
const NET = path.join(W, 'Microsoft.NET', 'Framework64', 'v4.0.30319'), WM = path.join(W, 'System32', 'WinMetadata');
const out = path.join(ROOT, 'native', 'bin', 'ecran.exe'); fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync(path.join(NET, 'csc.exe'), ['/nologo', '/optimize', '/target:exe', '/platform:x64', `/out:${out}`,
  ...['Foundation', 'Graphics', 'Media', 'Globalization', 'Storage'].map(n => `/r:${path.join(WM, `Windows.${n}.winmd`)}`),
  ...['System.Runtime.WindowsRuntime.dll', 'System.Runtime.dll', 'System.Runtime.InteropServices.WindowsRuntime.dll', 'System.Threading.Tasks.dll', 'System.Drawing.dll', 'System.Core.dll'].map(n => `/r:${path.join(NET, n)}`),
  path.join(ROOT, 'native', 'ecran.cs')], { stdio: 'inherit' });
module.exports = out;
