'use strict';
const test = require('node:test'), assert = require('node:assert'); const G = require('../src/guide');
const loc = l => l.map(p => `<url><loc>https://www.dofuspourlesnoobs.com/${p}.html</loc></url>`).join('');
const I = G.index(loc(['la-geste-de-ratagnan', 'strateacutegie-en-trithon', 'lart-de-la-langue-de-bois', 'qutes-du-dofus', 'crocs-en-jambes', 'kilukru-pour-touristeamateurspeacutecialisteexpert', 'calendrier-de-lalmanax', 'formation-des-dixiegravemes-anneacutees']) + '<url><loc>https://ailleurs.example/piege.html</loc></url>');
const p = n => { const u = G.find(I, n); return u && u.split('/').pop(); };
test('titres et adresses', () => { assert.equal(p('La geste de Ratagnan'), 'la-geste-de-ratagnan.html'); assert.equal(p('Stratégie en Trithon'), 'strateacutegie-en-trithon.html'); assert.equal(p("L'art de la langue de bois"), 'lart-de-la-langue-de-bois.html'); assert.equal(p('Quêtes du Dofus'), 'qutes-du-dofus.html'); });
test('pluriel, variantes, almanax', () => { assert.equal(p('Crocs en jambe'), 'crocs-en-jambes.html'); assert.match(p('Kilukru pour expert'), /^kilukru/); assert.match(p('Offrande à Nido'), /almanax/); });
test('jamais une autre quête à la place', () => { assert.equal(p('Formation des sixième année'), null); assert.equal(p('Piège'), null); assert.equal(p('Inconnue'), null); });
test('seul le site est affiché', () => { assert.ok(G.inside('https://www.dofuspourlesnoobs.com/x.html')); for (const u of ['http://www.dofuspourlesnoobs.com/', 'https://dofuspourlesnoobs.com.pub.example/', 'javascript:1', 'file:///c:/x']) assert.ok(!G.inside(u)); });
