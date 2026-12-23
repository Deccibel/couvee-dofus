'use strict';
// Progression partagée sur ce PC : un petit fichier que plusieurs applications peuvent lire et compléter. Rien ne sort de l'ordinateur.
// Pour chaque personnage, la dernière modification l'emporte.
const fs = require('fs'), path = require('path');
const KEYS = ['name', 'breed', 'sex', 'level', 'xp', 'side', 'align', 'sub', 'done', 'active', 'obj', 'dofus', 'skip', 'follow', 'log', 'aims', 'mine', 'goal', 'zone', 'read'];
const id = p => String(p.name || '').trim().toLowerCase();
const pick = p => { const o = {}; for (const k of KEYS) if (p[k] !== undefined && p[k] !== null) o[k] = p[k]; return o; };
const sorted = v => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
const sig = p => JSON.stringify(sorted(pick(p)));
module.exports = (file, by, onChange) => {
  const known = new Map(); let timer = null, last = 0; // personnage → signature déjà partagée
  const read = () => { for (const f of [file, file + '.bak']) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j && j.p && typeof j.p === 'object') return j; } catch {} } return { v: 1, p: {} }; };
  const write = j => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.' + by, JSON.stringify(j)); try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); } catch {} fs.renameSync(file + '.' + by, file); try { last = fs.statSync(file).mtimeMs; } catch {} };
  const usable = x => x && typeof x === 'object' && x.name && x.done && typeof x.done === 'object' && x.active && typeof x.active === 'object';
  // Complète des profils avec ce que l'autre appli a noté ; renvoie ceux qui ont changé.
  function merge(profiles, blank) {
    const j = read(), out = [];
    for (const k in j.p) { const x = j.p[k]; if (!usable(x)) continue; let p = profiles.find(q => id(q) === k); const s = sig(x); if (known.get(k) === s) continue; known.set(k, s); if (p && sig(p) === s) continue; if (p && (p.shared || 0) >= (x.t || 0)) { known.delete(k); continue; } if (!p) { p = blank(x); profiles.push(p); } for (const n of KEYS) if (x[n] !== undefined) p[n] = x[n]; else if (n === 'follow') p[n] = null; p.shared = x.t || 0; out.push(p); }
    return out;
  }
  function publish(profiles) {
    let j = null; const t = Date.now();
    for (const p of profiles) { const k = id(p); if (!k) continue; const s = sig(p); if (known.get(k) === s) continue; j = j || read(); known.set(k, s); j.p[k] = { ...JSON.parse(JSON.stringify(pick(p))), t, by }; p.shared = t; }
    if (j) write(j);
  }
  function watch() { try { last = fs.statSync(file).mtimeMs; } catch {} timer = setInterval(() => { let m = 0; try { m = fs.statSync(file).mtimeMs; } catch { return; } if (m === last) return; last = m; onChange(); }, 1200); if (timer.unref) timer.unref(); }
  return { merge, publish, watch, read, stop: () => clearInterval(timer) };
};
module.exports.KEYS = KEYS;
