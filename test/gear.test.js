'use strict';
const { test } = require('node:test'), assert = require('node:assert');
const { findGame } = require('../src/gamedata'), Gear = require('../renderer/gear.js'); const game = findGame();
const D = game && require('../src/stuff').build(game.dir), G = D && Gear.create(D), on = { skip: !game };

test('conditions d’équipement', () => {
  const c = { level: 50, breed: 8, pa: 11, pm: 5, bonus: 2, stat: x => (x === 10 ? 200 : 0) };
  assert.equal(Gear.cond('CP<12|CM<6', c), true); assert.equal(Gear.cond('CP<11&CM<6', c), false); assert.equal(Gear.cond('CS>100', c), true); assert.equal(Gear.cond('(CS>300|CA>10)&PL>1', c), false);
  assert.equal(Gear.cond('Qf=12', c), null); assert.equal(Gear.cond('Qf=12&PL>60', c), false); assert.equal(Gear.cond('PG=8', c), true);
});
test('points de caractéristiques', () => {
  const cost = { 13: [[0, 1], [100, 2], [200, 3], [300, 4]] };
  assert.deepEqual(Gear.points(1, 3, cost), { all: 0, main: 0, used: 0, vit: 0, max: 0 }); assert.equal(Gear.points(21, 3, cost).main, 100);
  const p = Gear.points(200, 3, cost); assert.equal(p.all, 995); assert.equal(p.main, 300); assert.equal(p.used, 600); assert.equal(p.vit, 395); assert.equal(p.max, 398);
});
test('équipements : données complètes', on, () => {
  assert.ok(Object.keys(D.E).length > 3000); assert.ok(Object.keys(D.T).length > 400); assert.ok(Object.keys(D.B).length >= 19); assert.ok(Object.keys(D.G).length > 200);
  for (const e of Object.values(D.E)) { assert.ok(e.n && !/[{}#]/.test(e.n), e.n); if (e.o & 2) assert.ok(e.m.length && e.m.every(m => m[1] > 0 && m[1] <= 100 && m[2]), e.n); }
  for (const b of Object.values(D.B)) for (const s of b.s) assert.equal(s.el.length, s.l.length, s.n);
});
test('meilleur stuff : portable, accessible, sans doublon, pour chaque classe', on, () => {
  for (const b in D.B) for (const level of [1, 23, 61, 130, 200]) {
    const B = D.B[b], a = Gear.advised(B, level)[0], nat = Gear.points(level, a.e, B.c).main, o = { level, el: a.e, breed: +b, base: a.base, style: 'eq', nat, sub: true, mount: level >= 60 }, r = G.best(o); if (level === 1 && !r) continue; assert.ok(r, B.d);
    for (const k in r.build) { const e = D.E[r.build[k]]; assert.ok(e.l <= level, e.n); assert.equal(e.s, Gear.kind(k), e.n); assert.ok(e.o || /^(Dragodinde|Muldo|Volkorne)$/.test(e.t), e.n); if (e.c) assert.equal(Gear.cond(e.c, { level, breed: +b, pa: (level >= 100 ? 7 : 6) + (r.stats[1] || 0), pm: 3 + (r.stats[23] || 0), bonus: r.sets.reduce((t, s) => t + s[1] - 1, 0), stat: c => (r.stats[c] || 0) + (c === Gear.EL[a.e].s ? nat : c === 11 ? 50 + 5 * level : 0) }), true, e.n + ' ' + e.c); }
    if (r.build.ann) assert.notEqual(r.build.ann, r.build.an2);
    const l = G.order(r, {}); assert.equal(l.length, Object.keys(r.build).length); assert.equal(G.order(r, Object.fromEntries(Object.values(r.build).map(i => [i, 1]))).length, 0);
    // La recherche n'essaie pas tout : se priver d'un objet ne doit jamais révéler un stuff nettement meilleur.
    if ((+b + level) % 4 === 0) { const ban = Object.values(r.build)[0], r2 = G.best({ ...o, ban: { [ban]: 1 } }); assert.ok(!Object.values(r2.build).includes(ban)); assert.ok(r2.v <= r.v * 1.04, `${r2.v} contre ${r.v}`); }
  }
});
test('un stuff de niveau supérieur vaut mieux', on, () => { let v = 0; for (const level of [20, 60, 100, 150, 200]) { const r = G.best({ level, el: 1, breed: 8, base: 20, style: 'deg', nat: 100, sub: true, mount: level >= 60 }); assert.ok(r.v > v, level); v = r.v; } });
