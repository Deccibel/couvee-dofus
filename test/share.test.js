'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'); const Share = require('../src/share');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'partage-')), file = path.join(dir, 'x', 'partage.json'); const mk = o => ({ id: 'a', name: 'Test', level: 10, done: {}, active: {}, obj: {}, ...o });
test('deux applis se partagent la progression sans se renvoyer la balle', () => {
  const a = Share(file, 'a', () => {}), b = Share(file, 'b', () => {}); const A = [mk()], B = []; const blank = x => ({ id: 'n', ...x });
  a.publish(A); assert.equal(b.merge(B, blank).length, 1); assert.equal(B[0].level, 10); const t = fs.readFileSync(file, 'utf8'); b.publish(B); a.publish(A); assert.equal(fs.readFileSync(file, 'utf8'), t, 'rien réécrit');
  B[0].done[5] = 1; B[0].follow = 7; b.publish(B); assert.equal(a.merge(A, blank).length, 1); assert.equal(A[0].done[5], 1); assert.equal(A[0].id, 'a'); assert.equal(A.length, 1); a.publish(A); assert.equal(a.merge(A, blank).length, 0);
  delete A[0].done[5]; A[0].follow = null; a.publish(A); b.merge(B, blank); assert.equal(B[0].done[5], undefined, 'décocher suit aussi'); assert.equal(B[0].follow, null);
});
test('fichier abîmé ou absent', () => { fs.writeFileSync(file, '{oups'); const c = Share(file, 'c', () => {}); assert.equal(c.merge([], x => x).length, 1, 'la copie de secours sert'); fs.writeFileSync(file, '{}'); fs.rmSync(file + '.bak', { force: true }); assert.equal(c.merge([], x => x).length, 0); });
