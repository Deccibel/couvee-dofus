'use strict';
const test = require('node:test'), assert = require('node:assert'); const { create } = require('../src/dialogs');
const T = { 10: 'Bonjour #1, veux-tu m’aider ?', 11: 'Accepter.', 12: 'Refuser.', 20: 'Tu es revenu ! As-tu la fleur ?', 21: 'Donner la fleur.', 22: 'Lui rendre visite plus tard.', 30: 'On m’a parlé de toi.', 31: 'Expliquer la situation.', 40: 'Utiliser votre trousseau de clefs ?' };
const by = l => new Map(l.map(x => [x.id, x]));
const world = () => ({
  text: t => T[t], quests: by([{ id: 1, nameId: 9001, stepIds: [1], startPosition: [{ npcId: 7 }] }]),
  steps: by([{ id: 1, nameId: 9002, descriptionId: 9003, dialogId: 100, objectiveIds: [51, 52] }]),
  objs: by([{ id: 51, typeId: 1, dialogId: 0, parameters: { parameter0: 8 } }, { id: 52, typeId: 9, dialogId: 0, parameters: { parameter0: 7 } }]),
  messages: by([[100, 10], [101, 30], [102, 20], [103, 40]].map(([id, m]) => ({ id, messageId: m, messageParams: [] }))),
  npcs: by([{ id: 7, dialogMessages: [{ values: [100, 10] }, { values: [102, 20] }, { values: [103, 40] }], dialogReplies: [{ values: [501, 12] }, { values: [502, 11] }, { values: [505, 21] }] }, { id: 8, dialogMessages: [{ values: [101, 30] }], dialogReplies: [{ values: [503, 31] }] }]),
});
test('chaque tirade va à la bonne visite, avec ses réponses', () => {
  const r = create(world()).of(1); assert.deepEqual(r.start[0].blocks[0], { m: [10], r: [11, 12] }); assert.deepEqual(r[51][0].blocks[0], { m: [30], r: [31] }); assert.deepEqual(r[52][0].blocks[0], { m: [20], r: [21] }); assert.equal(r.start[0].sure, 1);
});
test('le discours des gardiens de donjon est écarté', () => { assert.ok(!JSON.stringify(create(world()).of(1)).includes('40')); });
test('quête inconnue : rien, sans erreur', () => { assert.deepEqual(create(world()).of(99), {}); });
