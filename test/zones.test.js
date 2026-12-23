'use strict';
const test = require('node:test'), assert = require('node:assert'); const { findGame, build } = require('../src/gamedata'), X = require('../renderer/engine'); const G = findGame(), db = G && build(G.dir), E = db && X.create(db); const opt = { skip: !G && 'Dofus absent' };
const mk = o => ({ level: 23, xp: 0, breed: 21, side: 0, sub: true, done: {}, active: {}, dofus: {}, ach: {}, obj: {}, skip: {}, ...o });
test('Incarnam à 100 % avant le reste', opt, () => {
  const st = mk(); assert.equal(E.firstZone(st), 19); assert.equal(E.firstZone(mk({ level: 120 })), 0); const t = E.zone(st, 19).t; assert(t > 20); const seen = [];
  for (let i = 0; i < t; i++) { const s = E.suggest(st, [], { zone: 19 }); assert(s.length && s.every(x => db.Q[x.id].c === 19), 'rien que la zone'); const q = s[0].id; assert(['ready', 'active'].includes(E.status(st, q))); st.done[q] = 1; seen.push(q); assert.equal(E.zone(st, 19).n, i + 1); }
  assert.equal(seen.at(-1), 2004, 'la quête qui quitte Incarnam vient en dernier'); assert.equal(E.zone(st, 19).n, t); assert(E.suggest(st, [], { zone: 19 }).some(x => db.Q[x.id].c !== 19), 'la suite s’ouvre'); assert.equal(E.firstZone(st), 0);
});
test('chaque zone : comptes justes, rien d’impossible', opt, () => { for (const b of [1, 8, 21]) for (const side of [0, 1, 2]) { const st = mk({ breed: b, side, level: 100 }); for (const z of E.zones(st)) { assert.equal(z.n + z.ready.length + z.later.length, z.t); for (const q of [...z.ready, ...z.later]) assert(!E.questImpossible(st, q)); } } });
