'use strict';
// Équipements, panoplies, sorts de classe et guide intégré, lus dans le jeu installé. Fichier à part : il n'est chargé qu'à l'ouverture de ces écrans.
const path = require('path');
const { loadTable, loadI18n } = require('./unity');
// Emplacements, d'après le super-type des objets
const SLOT = { 1: 'amu', 2: 'arm', 3: 'ann', 4: 'cei', 5: 'bot', 7: 'bou', 10: 'cha', 11: 'cap', 12: 'fam', 13: 'dof' };
const STAT = { 10: 'Strength', 11: 'Vitality', 12: 'Wisdom', 13: 'Chance', 14: 'Agility', 15: 'Intelligence' };
function build(dir) {
  const C = path.join(dir, 'Dofus_Data', 'StreamingAssets', 'Content'), tr = loadI18n(path.join(C, 'I18n', 'fr.bin'));
  const table = n => loadTable(path.join(C, 'Data', `data_assets_${n}dataroot.asset.bundle`)), list = n => [...table(n).refs.values()]; const byId = n => new Map(list(n).map(x => [x.id, x]));
  const effects = byId('effects'), chars = byId('characteristics'), types = byId('itemtypes'), TI = table('items'), TS = table('itemsets');
  const plain = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\{\{~p([^}]*)\}\}\{\{~z\1\}\}/g, '$1').trim();
  // Effet → [caractéristique, min, max] ; les dégâts d'une arme à part ; le reste en toutes lettres
  function read(refs, T) {
    const e = [], d = [], x = [];
    for (const r of refs) {
      const v = r && r.rid !== undefined ? T.deref(r) : r; const f = v && effects.get(v.actionId); if (!f) continue; const a = v.diceNum || v.value || 0, b = v.diceSide > a ? v.diceSide : a;
      if (f.characteristic > 0 && f.characteristicOperator && chars.has(f.characteristic) && a) { const s = f.characteristicOperator === '-' ? -1 : 1; e.push([f.characteristic, s * a, s * b]); continue; }
      if (f.category === 2 && f.elementId >= 0 && a) { d.push([f.elementId, a, b, /vol/i.test(tr(f.descriptionId)) ? 1 : 0]); continue; }
      const t = plain(tr(f.descriptionId)).replace(/#1\{\{~1~2([^}]*)\}\}#2/g, () => (b > a ? `${a} à ${b}` : a)).replace(/\{\{[^}]*\}\}/g, ''); if (t && !/#\d/.test(t) && t.length < 140) x.push(t);
    }
    return { e, d, x };
  }
  const monsters = byId('monsters'), subs = byId('subareas'); // qui lâche un objet, et où
  const areas = byId('areas');
  const drops = i => (i.dropMonsterIds || []).map(k => {
    const m = monsters.get(k), at = l => (l || []).find(x => x.objectId === i.id); if (!m || !(m.subareas || []).length) return null;
    const d = at(m.drops) || at(m.globalDrops); if (!d || /P[OX]|Q[a-z]|S[cGd]=/.test(d.criterions || '')) return null; // réservé à une quête, un évènement ou un objet précis
    const g = d.percentDropsForGrades || [], p = Math.max(...g), n = g.indexOf(p), lv = ((m.grades || [])[n] || (m.grades || [])[0] || {}).level || 0;
    const z = m.subareas.map(s => subs.get(s)).filter(Boolean).sort((a, b) => Math.abs(a.level - lv) - Math.abs(b.level - lv))[0], r = z && areas.get(z.areaId), zn = z ? tr(z.nameId) : '', an = r ? tr(r.nameId) : '';
    return p > 0 ? [tr(m.nameId), +p.toPrecision(2), zn + (an && an !== zn && !zn.includes(an) ? ` (${an})` : ''), lv, +m.gfxId] : null;
  }).filter(Boolean).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const recipes = new Set(list('recipes').map(r => r.resultId)), reward = new Set();
  for (const s of list('queststeprewards')) for (const r of s.itemsReward || []) { const v = r.values || r; if (v && v[0]) reward.add(v[0]); }
  const E = {}, T = {};
  for (const i of TI.refs.values()) {
    const ty = i.typeId && types.get(i.typeId), s = ty && SLOT[ty.superTypeId]; if (!s || !i.level || i.typeId === 20 || i.typeId === 21) continue; const n = tr(i.nameId); if (!n || /^\[|test\b/i.test(n)) continue;
    const dl = drops(i), src = (recipes.has(i.id) ? 1 : 0) | (dl.length ? 2 : 0) | (reward.has(i.id) ? 4 : 0); const { e, d, x } = read(i.possibleEffects, TI); if (!e.length && !d.length && !x.length) continue;
    const o = E[i.id] = { n, s, t: tr(ty.nameId), l: i.level, g: i.iconId, e, o: src }; if (i.itemSetId > 0) o.p = i.itemSetId; if (x.length) o.x = x.slice(0, 6); if (i.criterions) o.c = i.criterions; if (dl.length) o.m = dl;
    if (i.$c === 'WeaponData') { o.w = [i.apCost, i.minRange, i.range, i.criticalHitProbability, i.criticalHitBonus, i.maxCastPerTurn]; o.d = d; if (/^Lance|mains/i.test(o.t)) o.h = 2; }
  }
  for (const p of TS.refs.values()) {
    if (p.isCosmetic || !p.items) continue; const l = p.items.filter(i => E[i]); if (l.length < 2) continue;
    T[p.id] = { n: tr(p.nameId), i: l, l: Math.max(...l.map(i => E[i].l)), b: p.effects.map(v => { const r = read((v && v.values) || [], TS); return r.x.length ? { e: r.e.map(y => [y[0], y[1]]), x: r.x } : { e: r.e.map(y => [y[0], y[1]]) }; }) };
  }
  for (const i in E) if (E[i].p && !T[E[i].p]) delete E[i].p;
  // Classes : rôles, coût des caractéristiques, sorts
  const roles = byId('breedroles'), TL = table('spelllevels'), spells = byId('spells'), levels = new Map([...TL.refs.values()].filter(x => x.spellId).map(x => [x.id, x]));
  const twin = new Map(); for (const v of list('spellvariants')) v.spellIds.forEach((s, k) => twin.set(s, [v.id, k]));
  const B = {};
  for (const b of list('breeds')) {
    const sp = []; const ids = [...new Set([...b.breedSpellsId, ...[...twin].filter(([s, v]) => b.breedSpellsId.some(x => twin.has(x) && twin.get(x)[0] === v[0])).map(x => x[0])])];
    for (const id of ids) {
      const s = spells.get(id); if (!s) continue; const lv = s.spellLevels.map(l => levels.get(l)).filter(Boolean); if (!lv.length) continue; const z = lv.at(-1);
      const hit = x => { const el = new Map(); for (const r of x.effects || []) { const v = r && r.rid !== undefined ? TL.deref(r) : r, f = v && effects.get(v.actionId); if (f && f.category === 2 && f.elementId >= 0 && f.elementId <= 4 && v.diceNum) { const o = el.get(f.elementId); if (!o || v.diceNum > o[0]) el.set(f.elementId, [v.diceNum, Math.max(v.diceNum, v.diceSide)]); } } return [...el].map(([k, v]) => [k, ...v]); };
      sp.push({ id, n: tr(s.nameId), d: plain(tr(s.descriptionId)), g: s.iconId, l: lv.map(x => x.minPlayerLevel), ap: z.apCost, r: [z.minRange, z.range], el: lv.map(hit), v: twin.has(id) ? twin.get(id) : [0, 0], t: z.maxCastPerTurn || 0, c: z.minCastInterval || 0 });
    }
    B[b.id] = { d: plain(tr(b.gameplayDescriptionId)), r: b.breedRoles.slice().sort((x, y) => y.value - x.value).map(r => [tr((roles.get(r.roleId) || {}).nameId), r.value, plain(tr(r.descriptionId))]), c: Object.fromEntries(Object.entries(STAT).map(([k, n]) => [k, (b['statsPointsFor' + n] || []).map(v => v.values)])), k: b.complexity, s: sp.sort((x, y) => x.l[0] - y.l[0] || x.v[0] - y.v[0] || x.v[1] - y.v[1]) };
  }
  // Guide intégré au jeu : texte allégé, liens gardés sous la forme [[f:id|texte]] et [[m:x,y|texte]]
  const rich = s => String(s || '').replace(/\{\{featureDescription,(\d+)::([^}]*)\}\}/g, '[[f:$1|$2]]').replace(/\{\{map,(-?\d+),(-?\d+),\d+::([^}]*)\}\}/g, '[[m:$1,$2|$3]]').replace(/\{\{[^}]*?::([^}]*)\}\}/g, '$1').replace(/\{\{[^}]*\}\}/g, '').replace(/<b>/g, '**').replace(/<\/b>/g, '**').replace(/<size[^>]*>/g, '##').replace(/<[^>]+>/g, '').replace(/\r/g, '').trim();
  const G = {}; for (const f of list('featuredescriptions')) { const n = tr(f.nameId); if (n) G[f.id] = { n, d: rich(tr(f.descriptionId)), p: f.parentId || 0, c: f.children || [], i: f.images.sort((a, b) => a.order - b.order).map(x => x.imageId) }; }
  for (const i in G) { if (G[i].p && !G[G[i].p]) G[i].p = 0; G[i].c = G[i].c.filter(c => G[c]); }
  const A = {}; for (const e of [...Object.values(E).map(x => x.e), ...Object.values(T).flatMap(t => t.b.map(b => b.e))]) for (const [c] of e) if (!A[c]) { const k = chars.get(c), f = [...effects.values()].filter(z => z.characteristic === c && z.characteristicOperator === '+' && z.boost).sort((a, b) => b.showInSet - a.showInSet || a.id - b.id)[0]; const t = f ? plain(tr(f.descriptionId)) : ''; A[c] = { n: t.replace(/^#1\{\{[^}]*\}\}#2\s*/, '').replace(/#\d/g, '').trim() || tr(k.nameId), o: k.order, w: f ? Math.abs(+f.effectPowerRate.toFixed(2)) : 0 }; }
  const J = {}; for (const j of list('jobs')) J[j.id] = { g: j.iconId };
  return { E, T, B, G, A, J };
}
module.exports = { build, SLOT };
