'use strict';
const test = require('node:test'), assert = require('node:assert');
const { findGame, build } = require('../src/gamedata'); const X = require('../renderer/engine'); const { newer } = (() => { const M = require('module'), o = M._load; M._load = function (r, ...a) { return r === 'electron' ? { net: {}, app: {} } : o.call(this, r, ...a); }; const m = require('../src/updater'); M._load = o; return m; })();
const G = findGame(); const db = G && build(G.dir); const E = db && X.create(db);
const mk = o => ({ level: 50, breed: 8, side: 0, sub: true, done: {}, active: {}, dofus: {}, ach: {}, obj: {}, skip: {}, ...o }); const opt = { skip: !G && 'Dofus absent' };
test('versions', () => { assert(newer('1.0.10', '1.0.9')); assert(!newer('1.0.0', '1.0.0')); assert(!newer('0.9.9', '1.0.0')); });
test('les données du jeu sont complètes', opt, () => { assert(Object.keys(db.Q).length > 1900); assert(db.P.length > 25); assert.equal(db.xp[2], 110); assert.equal(db.xp.length, 201); assert(!Object.values(db.Q).some(q => q.s.some(s => s.o.some(o => /[{}<>]/.test(o.n)))), 'texte mal nettoyé'); });
test('tous les plans : prérequis toujours avant, pour chaque classe et alignement', opt, () => {
  for (const b of db.breeds) for (const side of [0, 1, 2]) { const st = mk({ breed: b.id, side }); for (const p of db.P) { const l = E.plan(st, p.id).quests, at = new Map(l.map((q, i) => [q, i])); for (const q of l) for (const d of E.questDeps(st, q)) assert(at.get(d) < at.get(q), `${p.n} : ${db.Q[d].n} après ${db.Q[q].n}`); } }
});
test('le plan ne demande pas la quête d’une autre classe', opt, () => { for (const b of db.breeds) { const st = mk({ breed: b.id }); for (const q of E.plan(st, 7).quests) assert(!E.questImpossible(st, q), `${b.n} : ${db.Q[q].n}`); } });
test('suivre le plan Émeraude mène à 100 %', opt, () => { const st = mk({ level: 200 }); for (const q of E.plan(st, 8).quests) { assert(['ready', 'active'].includes(E.status(st, q)), db.Q[q].n + ' ' + E.status(st, q)); st.done[q] = 1; } assert.equal(E.plan(st, 8).pct, 1); });
test('conseils : rien de terminé, de saisonnier ou d’impossible', opt, () => { for (const l of [1, 20, 80, 150, 200]) { const st = mk({ level: l }); const s = E.suggest(st, [E.plan(st, 8)]); assert(s.length, 'niveau ' + l); for (const x of s) { assert(['ready', 'active'].includes(E.status(st, x.id))); assert(!X.SEASON_CATS.has(db.Q[x.id].c)); assert(Number.isFinite(x.score)); } } });
test('lecture du chat avec fautes d’OCR', opt, () => { const m = X.matcher(db); const r = m.chat(['[06:51) Quête terminée : On marche sur des ceufs', '[06:58) Quete terminee : Voir le Dark VIad et mourir... ou pas', 'Bob : ma quête terminée hier']); assert.deepEqual(r.map(x => [x.kind, x.ids[0]]), [['done', 1959], ['done', 2195]]); });
