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
const places = () => { const l = []; for (const q of Object.values(db.Q)) for (const x of [...(q.sp || []), ...q.s.flatMap(s => s.o)]) if (x.p) l.push([q, x.p]); return l; };
test('positions : jamais une carte fictive', opt, () => { const l = places(); assert(l.length > 10000); for (const [q, p] of l) { assert(p.x !== undefined || (p.i && p.i.n), q.n); if (p.w === 2) assert(!(p.x === 1 && p.y === 1), q.n + ' en 1,1 sur Incarnam'); } assert(!places().some(([q, p]) => q.c === 24 && p.x !== undefined && !p.zp && !p.w), 'décor de tutoriel'); });
test('objectif : tout faire mène à 100 % et au bon verdict', opt, () => {
  const now = Date.now(), st = mk({ level: 200 }); const g = E.goal(st, now); assert(g.path > 300 && g.quests > g.path); assert.equal(g.mood, 'start'); assert.equal(g.pathDone, 0);
  const use = [...g.use.keys()], other = Object.keys(db.Q).map(Number).filter(q => !g.use.has(q)); const log = l => l.map((q, i) => [now - (l.length - i) * 1000, q]);
  assert.equal(E.goal({ ...st, log: log(use.slice(0, 5)) }, now).mood, 'good'); assert.equal(E.goal({ ...st, log: log(other.slice(0, 10)) }, now).mood, 'off'); assert.equal(E.goal({ ...st, log: log([...other.slice(0, 7), ...use.slice(0, 3)]) }, now).mood, 'mid');
  const done = Object.fromEntries(use.map(q => [q, 1])); const f = E.goal({ ...st, done }, now); assert.equal(f.pathDone, f.path); assert.equal(f.todo, 0);
});
test('kamas : abonnement, marge et idées à la portée du joueur', opt, () => {
  const st = mk({ level: 21, jl: { 28: 20 }, k: { have: 1e6, og: 5200, rate: 1000, end: '2027-01-02' } }); const s = E.subscription(st, new Date(2026, 11, 23, 12).getTime()); assert.equal(s.price, 5.2e6); assert.equal(s.left, 4.2e6); assert.equal(s.days, 10); assert.equal(s.perDay, 420000);
  const i = +Object.keys(db.R)[0], price = { [i]: 10000 }; let c = 0; for (const [g, q] of db.R[i].g) { price[g] = 10; c += 10 * q; } const r = E.cost({ ...st, k: { price, tax: 2 } }, i); assert(r.full); assert.equal(r.margin, 9800 - c);
  const m = E.money(st); assert(m.zones.length && m.harvest.length && m.quests.length); for (const h of m.harvest) for (const x of h.list) assert(x.l <= E.jobLv(st, h.j)); for (const z of m.zones) assert(db.S[z.z].p.x !== undefined); for (const x of m.crafts) assert(db.R[x.i].l <= E.jobLv(st, x.j));
  for (const x of E.money({ ...st, sub: false }).zones) assert(db.S[x.z].f, 'zone réservée aux abonnés');
});
test('kamas annoncés dans le chat', opt, () => { const k = X.matcher(db).kamas(['[12:02] Vous avez gagné 1 250 kamas.', '[12:03] Vous avez perdu 2OO kamas.', '3 lots vendus. Montant total : 45 000 Kamas', '[12:04] Bob : je vends 500 kamas']); assert.deepEqual(k, [{ v: 1250, t: 722 }, { v: -200, t: 723 }, { v: 45000, t: -1 }]); });
test('quêtes terminées prises pour des quêtes en cours', opt, () => { const bad = [1629, 1630, 1631, 1638, 2502, 2511, 2545]; assert.deepEqual(E.surelyDone(mk({ level: 21 }), bad).sort((a, b) => a - b), [1629, 1630, 2502, 2511, 2545]); assert.deepEqual(E.surelyDone(mk({ level: 1 }), [2502, 2545]), []); assert.deepEqual(E.surelyDone(mk({ level: 21 }), [1631, 1638]), []); });
