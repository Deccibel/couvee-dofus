'use strict';
// Construit la base du compagnon à partir des fichiers du jeu installé (rien n'est téléchargé).
const fs = require('fs');
const path = require('path');
const { loadTable, loadI18n } = require('./unity');

const FORMAT = 12; // à augmenter quand la forme du cache change
const SA = ['Dofus_Data', 'StreamingAssets'];

function gameVersion(dir) {
  try { return (/Version=(\S+)/.exec(fs.readFileSync(path.join(dir, ...SA, 'version'), 'utf8')) || [])[1] || null; } catch { return null; }
}

function findGame(custom) {
  const c = [];
  if (custom) c.push(custom);
  const L = process.env.LOCALAPPDATA || '', A = process.env.APPDATA || '';
  c.push(path.join(L, 'Ankama', 'Dofus-dofus3'), path.join(L, 'Ankama', 'Dofus'));
  try { const r = JSON.parse(fs.readFileSync(path.join(A, 'zaap', 'repositories', 'production', 'dofus', 'dofus3', 'release.json'), 'utf8')); if (r.location) c.push(r.location); } catch {}
  for (const d of 'CDEFG') c.push(`${d}:\\Ankama\\Dofus-dofus3`, `${d}:\\Ankama\\Dofus`, `${d}:\\Jeux\\Ankama\\Dofus-dofus3`, `${d}:\\Games\\Ankama\\Dofus-dofus3`, `${d}:\\Ankamagames\\Dofus-dofus3`);
  for (const d of c) if (d && gameVersion(d) && fs.existsSync(path.join(d, ...SA, 'Content', 'I18n', 'fr.bin'))) return { dir: d, version: gameVersion(d) };
  return null;
}

function build(dir) {
  const C = path.join(dir, ...SA, 'Content');
  const tr = loadI18n(path.join(C, 'I18n', 'fr.bin'));
  const list = n => [...loadTable(path.join(C, 'Data', `data_assets_${n}dataroot.asset.bundle`)).refs.values()];
  const byId = n => new Map(list(n).map(o => [o.id, o]));

  const quests = byId('quests'), steps = byId('queststeps'), objs = byId('questobjectives'), rewards = byId('queststeprewards');
  const ach = byId('achievements'), achObj = byId('achievementobjectives'), achRew = byId('achievementrewards');
  const items = byId('items'), itemTypes = byId('itemtypes'), monsters = byId('monsters'), npcs = byId('npcs');
  const maps = byId('mapsinformation'), subs = byId('subareas'), areas = byId('areas'), dungeons = byId('dungeons');
  const recipes = new Map(list('recipes').map(r => [r.resultId, r]));
  const jobs = byId('jobs'), cats = byId('questcategories');

  const mname = id => monsters.has(id) ? tr(monsters.get(id).nameId) : 'monstre ' + id;
  const iname = id => items.has(id) ? tr(items.get(id).nameId) : 'objet ' + id;
  const nname = id => npcs.has(id) ? tr(npcs.get(id).nameId) : 'PNJ ' + id;
  const clean = s => String(s || '')
    .replace(/\{\{[^{}]*?::([^{}]*)\}\}/g, '$1')
    .replace(/\{\{?(?:monster|chatmonster),(\d+)[^{}]*\}?\}/gi, (_, i) => mname(+i))
    .replace(/\{\{?(?:item|chatitem),(\d+)[^{}]*\}?\}/gi, (_, i) => iname(+i))
    .replace(/\{\{?npc,(\d+)[^{}]*\}?\}/gi, (_, i) => nname(+i))
    .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\[\[|\]\]/g, '').replace(/[ \t]+/g, ' ').trim();

  // Monde affiché : une salle intérieure est montrée sur la carte de sa sous-zone.
  const worlds = byId('worldmaps'); const tally = {};
  for (const m of maps.values()) if (worlds.has(m.worldMap)) { const t = tally[m.subAreaId] = tally[m.subAreaId] || {}; t[m.worldMap] = (t[m.worldMap] || 0) + 1; }
  const inside = (w, x, y) => { const k = worlds.get(w); if (!k) return false; const X = k.origineX + x * k.mapWidth, Y = k.origineY + y * k.mapHeight; return X >= 0 && Y >= 0 && X < k.totalWidth && Y < k.totalHeight; };
  const worldOf = (m, x, y) => { if (inside(m.worldMap, x, y)) return m.worldMap; const t = tally[m.subAreaId]; const best = t && Object.keys(t).sort((a, b) => t[b] - t[a]).map(Number).find(w => inside(w, x, y)); return best || (inside(1, x, y) ? 1 : 0); };

  // Illustrations du jeu : décors de zones et de donjons
  const zoneImg = {}, djName = {}, djMap = {};
  for (const g of list('activitysuggestions')) if (g.iconCategoryId === 26 && g.icon) {
    const n = tr(g.nameId); if (g.categoryId === 15) zoneImg[n] = zoneImg[n] || +g.icon; else if (g.categoryId === 4) { djName[n] = +g.icon; if (g.mapId) djMap[g.mapId] = +g.icon; }
  }
  const areaImg = {}; for (const s of subs.values()) { const i = zoneImg[tr(s.nameId)]; if (i && !areaImg[s.areaId]) areaImg[s.areaId] = i; }
  const Z = {}; for (const s of subs.values()) { const n = tr(s.nameId), i = zoneImg[n] || areaImg[s.areaId]; if (n && i && (!Z[n] || zoneImg[n])) Z[n] = i; }

  // Zaaps et positions
  const zaaps = list('waypoints').filter(w => maps.has(w.mapId)).map(w => {
    const m = maps.get(w.mapId); const s = subs.get(m.subAreaId);
    const a = s && areas.get(s.areaId);
    return { x: m.posX, y: m.posY, w: m.worldMap, sa: a ? a.superAreaId : -1, z: s ? tr(s.nameId) : '' };
  });
  const NONE = -2147483648;
  // « Découvrir la carte : X » sans position : on la retrouve quand un seul endroit porte ce nom.
  const mapNamed = new Map(); for (const m of maps.values()) { const n = m.nameId && tr(m.nameId); if (n) { const k = mapNamed.get(n), o = k && maps.get(k); mapNamed.set(n, k === undefined || (o && o.posX === m.posX && o.posY === m.posY) ? k || m.id : null); } }
  const place = (mapId, coords) => {
    const m = maps.get(mapId);
    let x, y, w = m ? m.worldMap : 1;
    if (coords && coords.x !== NONE) { x = coords.x; y = coords.y; } else if (m) { x = m.posX; y = m.posY; } else return undefined;
    if (x === 0 && y === 0 && !(m && m.worldMap === 1)) return undefined; // salles sans vraie position
    const s = m && subs.get(m.subAreaId); const a = s && areas.get(s.areaId);
    const p = { x, y }; const wd = m ? worldOf(m, x, y) : inside(1, x, y) ? 1 : 0; if (wd) p.w = wd;
    if (s) { p.z = tr(s.nameId); if (a) p.a = tr(a.nameId); }
    if (m && zaaps.length) {
      let best = null, bd = 1e9;
      for (const q of zaaps) if (q.w === w || (a && q.sa === a.superAreaId)) { const d = Math.abs(q.x - x) + Math.abs(q.y - y); if (d < bd) { bd = d; best = q; } }
      if (best && bd <= 30) p.zp = [best.z, best.x, best.y, best.w];
    }
    return p;
  };

  const usedItems = new Set(), usedMon = new Set();
  const num = o => o.parameters;
  const objective = id => {
    const o = objs.get(id); if (!o) return null;
    const p = num(o), r = { id, t: o.typeId };
    let pl = place(o.mapId, o.coords); if (!pl && o.typeId === 4) pl = place(mapNamed.get(tr(p.parameter0))); if (pl) r.p = pl;
    const item = (i, q) => { r.it = i; r.q = q || 1; usedItems.add(i); };
    const mon = (i, q) => { r.mo = i; r.q = q || 1; usedMon.add(i); };
    switch (o.typeId) {
      case 1: r.n = `Aller voir ${nname(p.parameter0)}`; break;
      case 9: r.n = `Retourner voir ${nname(p.parameter0)}`; break;
      case 2: item(p.parameter1, p.parameter2); r.n = `Montrer à ${nname(p.parameter0)} : ${r.q} × ${iname(r.it)}`; break;
      case 3: item(p.parameter1, p.parameter2); r.n = `Ramener à ${nname(p.parameter0)} : ${r.q} × ${iname(r.it)}`; break;
      case 4: r.n = `Découvrir la carte : ${clean(tr(p.parameter0))}`; break;
      case 5: r.n = `Découvrir la zone : ${subs.has(p.parameter0) ? tr(subs.get(p.parameter0).nameId) : '?'}`; break;
      case 6: mon(p.parameter0, p.parameter1); r.one = 1; r.n = `Vaincre ${r.q} × ${mname(r.mo)}${r.q > 1 ? ' en un seul combat' : ''}`; break;
      case 14: mon(p.parameter0, p.parameter1); r.n = `Vaincre ${r.q} × ${mname(r.mo)}`; break;
      case 16: mon(p.parameter0, p.parameter1); r.one = 1; r.n = `Vaincre ${r.q} × ${mname(r.mo)}${r.q > 1 ? ' en un seul combat' : ''}`; break;
      case 12: mon(p.parameter1, p.parameter2); r.soul = 1; r.n = `Rapporter à ${nname(p.parameter0)} : ${r.q} × âme de ${mname(r.mo)}`; break;
      case 17: item(p.parameter0, p.parameter1); r.cr = 1; r.n = `Fabriquer ${r.q} × ${iname(r.it)}`; break;
      default: r.n = clean(tr(p.parameter0)) || 'Objectif';
    }
    if (p.dungeonOnly) r.dj = 1;
    return r;
  };

  const Q = {};
  for (const q of quests.values()) {
    const name = tr(q.nameId); if (!name) continue;
    const st = q.stepIds.map(i => steps.get(i)).filter(Boolean).map(s => ({
      n: tr(s.nameId), d: clean(tr(s.descriptionId)), l: s.optimalLevel, du: s.duration,
      o: s.objectiveIds.map(objective).filter(Boolean),
      r: s.rewardsIds.map(i => rewards.get(i)).filter(Boolean).map(r => {
        const it = r.itemsReward.map(v => v.values).filter(v => v && v.length); it.forEach(v => usedItems.add(v[0]));
        return [r.levelMin, r.levelMax, +r.experienceRatio.toFixed(4), +r.kamasRatio.toFixed(4), it, r.kamasScaleWithPlayerLevel ? 1 : 0];
      }),
    }));
    const sp = (q.startPosition || []).map(s => ({ npc: nname(s.npcId), p: place(s.mapId) })).filter(s => s.p || s.npc);
    const e = { id: q.id, n: name, c: q.categoryId, l: q.levelMin, L: q.levelMax, k: q.startCriterion, s: st };
    if (q.repeatType !== 0 && q.repeatType !== undefined) e.rep = q.repeatType;
    if (q.isEvent) e.ev = 1;
    if (q.isDungeonQuest) e.dj = 1;
    if (q.isPartyQuest) e.gp = 1;
    if (sp.length) e.sp = sp.slice(0, 4);
    Q[q.id] = e;
  }

  const A = {};
  for (const a of ach.values()) {
    const rw = a.rewardIds.map(i => achRew.get(i)).filter(Boolean);
    A[a.id] = {
      id: a.id, n: tr(a.nameId), d: clean(tr(a.descriptionId)), l: a.level, pt: a.points,
      o: a.objectiveIds.map(i => achObj.get(i)).filter(Boolean).map(o => ({ id: o.id, n: clean(tr(o.nameId)), k: o.criterion })),
      x: Math.max(0, ...rw.map(r => r.experienceRatio || 0)),
    };
  }

  // Quelques succès n'ont pas d'objectif lisible : leur description nomme la quête attendue.
  const byName = new Map(); for (const i in Q) if (!byName.has(Q[i].n)) byName.set(Q[i].n, +i);
  for (const i in A) if (!A[i].o.length) { const m = /^Terminer la quête\s*:\s*(.+?)\s*\.?$/.exec(A[i].d); if (m && byName.has(m[1])) A[i].o.push({ id: 'q' + i, n: m[1], k: 'Qf=' + byName.get(m[1]) }); }

  const D = {};
  const bossOf = {};
  for (const d of dungeons.values()) {
    d.bosses.forEach(b => { usedMon.add(b); (bossOf[b] = bossOf[b] || []).push(d.id); });
    d.requiredObjects.forEach(o => usedItems.add(o.id));
    D[d.id] = { id: d.id, n: tr(d.nameId), l: d.optimalPlayerLevel, m: d.minLevel, im: djMap[d.entranceMapId] || djName[tr(d.nameId)] || 0, b: d.bosses, p: place(d.entranceMapId), key: d.requiredObjects.map(o => [o.id, o.quantity]) };
  }

  // Dofus : étapes 1 = succès, 2 = PNJ, 3 = quête, 4 = autre Dofus
  const kind = ['', 'a', 'n', 'q', 'd'];
  const conv = l => [...l].sort((x, y) => x.order - y.order).map(s => {
    const r = { t: kind[s.type] || '?', v: s.value };
    if (s.hideObjectives) r.h = 1;
    if (s.type === 2) r.n = nname(s.value);
    return r;
  });
  const P = list('dofusprogressions').sort((a, b) => a.order - b.order).map(d => ({
    id: d.id, n: tr(d.nameId), d: clean(tr(d.descriptionId)), g: +d.gfxId, l: d.minLevel, L: d.maxLevel,
    it: [...items.values()].filter(i => i.typeId === 23 && i.iconId === +d.gfxId).map(i => i.id), col: d.backgroundColor, prim: d.isPrimordial ? 1 : 0, ev: d.isEvent ? 1 : 0, pre: conv(d.prerequisites), st: conv(d.steps),
  }));

  // Almanax
  const X = {};
  for (const a of list('almanaxcalendars')) {
    const o = objs.get(a.objectiveId);
    const e = { n: clean(tr(a.nameId)), d: clean(tr(a.descId)), npc: npcs.has(a.npcId) ? nname(a.npcId) : '', g: a.npcId };
    if (o && (o.typeId === 3 || o.typeId === 2)) { e.it = o.parameters.parameter1; e.q = o.parameters.parameter2; usedItems.add(e.it); }
    for (const dt of a.dates) { const [dd, mm, yy] = dt.split('/'); X[`${+dd}/${+mm}${yy && yy !== '*' ? '/' + yy : ''}`] = e; }
  }

  // Recettes des objets demandés (un niveau suffit pour préparer)
  const R = {};
  for (const i of [...usedItems]) {
    const r = recipes.get(i); if (!r) continue;
    R[i] = { j: jobs.has(r.jobId) ? tr(jobs.get(r.jobId).nameId) : '', l: r.resultLevel, g: r.ingredientIds.map((x, k) => [x, r.quantities[k]]) };
    r.ingredientIds.forEach(x => usedItems.add(x));
  }
  const I = {};
  for (const i of usedItems) {
    const it = items.get(i); if (!it) continue;
    const ty = itemTypes.get(it.typeId);
    I[i] = { n: tr(it.nameId), g: it.iconId, l: it.level, ty: ty ? tr(ty.nameId) : '' };
    if (ty && (ty.categoryId === 3 || ty.superTypeId === 14)) I[i].qi = 1;
    const dm = it.dropMonsterIds || [];
    if (dm.length) I[i].dr = dm.slice(0, 3).map(mname);
  }
  const M = {};
  for (const i of usedMon) {
    const m = monsters.get(i); if (!m) continue;
    const lv = (m.grades || []).map(g => g.level).filter(Boolean);
    const e = { n: tr(m.nameId), g: +m.gfxId, l: lv.length ? [Math.min(...lv), Math.max(...lv)] : null };
    const z = [...new Set((m.subareas || []).map(s => subs.has(s) ? tr(subs.get(s).nameId) : '').filter(Boolean))];
    const fav = subs.has(m.favoriteSubareaId) ? tr(subs.get(m.favoriteSubareaId).nameId) : null;
    if (fav || z.length) e.z = [...new Set([fav, ...z].filter(Boolean))].slice(0, 3);
    if (bossOf[i]) e.dj = bossOf[i];
    M[i] = e;
  }

  const xpt = loadTable(path.join(C, 'Data', 'data_assets_characterxpmappingsdataroot.asset.bundle'));
  const keys = xpt.root.objectsById.m_keys, vals = xpt.root.objectsById.m_values;
  const xp = []; keys.forEach((k, i) => { if (k <= 200) xp[k] = xpt.deref(vals[i]).experiencePoints; });

  const W = {}; for (const k of worlds.values()) W[k.id] = { n: tr(k.nameId), ox: k.origineX, oy: k.origineY, mw: +k.mapWidth.toFixed(3), mh: +k.mapHeight.toFixed(3), W: k.totalWidth, H: k.totalHeight, z: k.zoom.map(z => +z.toFixed(2)).sort((a, b) => a - b) };
  const T = zaaps.filter(z => inside(z.w, z.x, z.y)).map(z => [z.x, z.y, z.w, z.z]);
  return {
    format: FORMAT, version: gameVersion(dir), Q, A, D, P, X, R, I, M, W, T, Z, xp,
    cats: [...cats.values()].sort((a, b) => a.order - b.order).map(c => ({ id: c.id, n: tr(c.nameId) })),
    breeds: list('breeds').map(b => ({ id: b.id, n: tr(b.shortNameId) })).filter(b => b.n).sort((a, b) => a.n.localeCompare(b.n, 'fr')),
    jobs: Object.fromEntries([...jobs.values()].map(j => [j.id, tr(j.nameId)])),
  };
}

module.exports = { findGame, gameVersion, build, FORMAT, SA };
