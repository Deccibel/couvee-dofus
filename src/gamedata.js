'use strict';
// Construit la base du compagnon à partir des fichiers du jeu installé (rien n'est téléchargé).
const fs = require('fs');
const path = require('path');
const { loadTable, loadI18n } = require('./unity');
const places = require('./places');
const dialogs = require('./dialogs');

const FORMAT = 15; // à augmenter quand la forme du cache change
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

  const worlds = byId('worldmaps');

  // Illustrations du jeu : décors de zones et de donjons
  const zoneImg = {}, djName = {}, djMap = {};
  for (const g of list('activitysuggestions')) if (g.iconCategoryId === 26 && g.icon) {
    const n = tr(g.nameId); if (g.categoryId === 15) zoneImg[n] = zoneImg[n] || +g.icon; else if (g.categoryId === 4) { djName[n] = +g.icon; if (g.mapId) djMap[g.mapId] = +g.icon; }
  }
  const areaImg = {}; for (const s of subs.values()) { const i = zoneImg[tr(s.nameId)]; if (i && !areaImg[s.areaId]) areaImg[s.areaId] = i; }
  const Z = {}; for (const s of subs.values()) { const n = tr(s.nameId), i = zoneImg[n] || areaImg[s.areaId]; if (n && i && (!Z[n] || zoneImg[n])) Z[n] = i; }

  // Zaaps et positions (voir places.js)
  const L = places.create({ maps, subs, areas, worlds, tr, edges: places.loadGraph(path.join(dir, ...SA)), zaapIds: list('waypoints').map(w => w.mapId), dungeons: [...dungeons.values()] });
  const zaaps = L.zaaps.map(m => ({ x: m.posX, y: m.posY, w: m.worldMap, z: L.zoneOf(m) }));
  // « Découvrir la carte : X » sans position : on la retrouve quand un seul endroit porte ce nom.
  const mapNamed = new Map(); for (const m of maps.values()) { const n = m.nameId && tr(m.nameId); if (n) { const k = mapNamed.get(n), o = k && maps.get(k); mapNamed.set(n, k === undefined || (o && o.posX === m.posX && o.posY === m.posY) ? k || m.id : null); } }
  let ctx = []; // cartes sûres de la quête en cours de lecture
  const place = (mapId, coords) => L.place(mapId, coords, ctx);

  // Personnages dont une étape ne dit pas la position : on reprend celle connue ailleurs dans le jeu.
  const NPCT = new Set([1, 2, 3, 9, 12]), npcMap = new Map(); const seenAt = (n, i) => { if (!n || !i || !maps.has(i)) return; const t = npcMap.get(n) || {}; t[i] = (t[i] || 0) + 1; npcMap.set(n, t); };
  for (const q of quests.values()) for (const s of q.startPosition || []) seenAt(s.npcId, s.mapId);
  for (const o of objs.values()) if (NPCT.has(o.typeId)) seenAt(o.parameters.parameter0, o.mapId);
  const npcAt = n => { const t = npcMap.get(n); if (!t) return undefined; const k = Object.keys(t).map(Number); return new Set(k.map(i => (L.door(i) || {}).id)).size === 1 ? k[0] : undefined; }; // un seul endroit possible

  const usedItems = new Set(), usedMon = new Set();
  const num = o => o.parameters;
  const objective = id => {
    const o = objs.get(id); if (!o) return null;
    const p = num(o), r = { id, t: o.typeId };
    let pl = place(o.mapId, o.coords); if (!pl && o.typeId === 4) pl = place(mapNamed.get(tr(p.parameter0))); if (!pl && NPCT.has(o.typeId)) pl = place(npcAt(p.parameter0)); if (pl) r.p = pl;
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
    ctx = [...(q.startPosition || []).map(s => s.mapId), ...q.stepIds.flatMap(i => steps.has(i) ? steps.get(i).objectiveIds : []).map(i => objs.has(i) ? objs.get(i).mapId : 0)].filter(Boolean).map(i => L.door(i)).filter(Boolean);
    const st = q.stepIds.map(i => steps.get(i)).filter(Boolean).map(s => ({
      n: tr(s.nameId), d: clean(tr(s.descriptionId)), l: s.optimalLevel, du: s.duration,
      o: s.objectiveIds.map(objective).filter(Boolean).map(o => { if (q.categoryId === 24 && o.p) o.p = o.p.i ? { i: o.p.i } : o.p; return o; }), // décor de tutoriel : on n'y retourne pas
      r: s.rewardsIds.map(i => rewards.get(i)).filter(Boolean).map(r => {
        const it = r.itemsReward.map(v => v.values).filter(v => v && v.length); it.forEach(v => usedItems.add(v[0]));
        return [r.levelMin, r.levelMax, +r.experienceRatio.toFixed(4), +r.kamasRatio.toFixed(4), it, r.kamasScaleWithPlayerLevel ? 1 : 0];
      }),
    }));
    const sp = (q.startPosition || []).map(s => ({ npc: nname(s.npcId), p: q.categoryId === 24 ? undefined : place(s.mapId) })).filter(s => s.p || s.npc);
    const e = { id: q.id, n: name, c: q.categoryId, l: q.levelMin, L: q.levelMax, k: q.startCriterion, s: st };
    if (q.repeatType !== 0 && q.repeatType !== undefined) e.rep = q.repeatType;
    if (q.isEvent) e.ev = 1;
    if (q.isDungeonQuest) e.dj = 1;
    if (q.isPartyQuest) e.gp = 1;
    if (sp.length) e.sp = sp.slice(0, 4);
    Q[q.id] = e;
  }

  // Consignes du journal et dialogues des personnages, rangés à part : lus seulement pour la quête affichée.
  const msgs = byId('npcmessages'), talk = dialogs.create({ quests, steps, objs, npcs, messages: msgs, text: tr });
  const params = new Map(); for (const m of msgs.values()) if (m.messageParams.length) params.set(+m.messageId, m.messageParams);
  const say = t => clean(tr(t)).replace(/\$\w+/g, '').replace(/#(\d)/g, (_, n) => (params.get(t) || ['PN'])[n - 1] === 'PN' ? '@moi' : '…').replace(/\[(?:wait|NO_)[^\]]*\]/g, '').trim();
  const quote = id => { const m = id > 0 && msgs.get(id); return m ? say(+m.messageId) : ''; };
  const detail = {};
  for (const i in Q) {
    const q = quests.get(+i), d = {}, g = [], h = {}, v = {};
    q.stepIds.map(k => steps.get(k)).filter(Boolean).forEach((x, n) => { const t = quote(x.dialogId); if (t) g[n] = t; for (const j of x.objectiveIds) { const o = objs.get(j), u = o && quote(o.dialogId); if (u && u !== t) h[j] = u; } });
    const l = talk.of(q.id); for (const k in l) v[k] = l[k].same ? { same: l[k].same } : (() => { const told = new Set(); return l[k].map(x => ({ s: x.sure, b: x.blocks.map(b => [b.m.map(say).filter(Boolean).join('\n'), b.r.map(say).filter(Boolean)]).filter(b => b[0] && !told.has(b[0]) && told.add(b[0])) })).filter(x => x.b.length); })();
    if (g.length) d.g = g.map(t => t || ''); if (Object.keys(h).length) d.h = h; if (Object.keys(v).length) d.v = v; if (Object.keys(d).length) detail[i] = d;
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
    if (/^Expédition/.test(tr(d.nameId))) continue; // variantes du mode Expéditions, sans entrée dans le monde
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

  // Kamas : métiers de récolte, zones de butin et toutes les recettes
  const zoneIds = new Map(), S = {}; const zoneRef = i => { if (!zoneIds.has(i)) { const s = subs.get(i), n = s && tr(s.nameId), q = s && n && !/^(Tutoriel guidé|Test conventionné|Prison)/.test(n) ? L.zonePlace(i) : null; zoneIds.set(i, !!q); if (q) S[i] = { n, p: q, l: s.level, f: s.basicAccountAllowed ? 1 : 0 }; } return zoneIds.get(i); };
  const H = {};
  for (const k of list('skills')) {
    const g = items.get(k.gatheredRessourceItem); if (!g || k.parentJobId < 2 || !tr(g.nameId)) continue; const l = H[k.parentJobId] = H[k.parentJobId] || []; if (l.some(x => x.i === g.id)) continue;
    const z = (g.resourcesBySubarea || []).map(v => v.values).filter(v => v && v[1] > 1 && zoneRef(v[0])).sort((a, b) => b[1] - a[1]).slice(0, 12); if (!z.length) continue; usedItems.add(g.id); l.push({ i: g.id, l: k.levelMin, z });
  }
  for (const j in H) H[j].sort((a, b) => a.l - b.l);
  const F = {}, rare = new Set(list('monsterminibosses').map(m => m.id));
  for (const s of subs.values()) {
    if (s.dungeonId > 0) continue; const ms = []; for (const i of s.monsters || []) { const m = monsters.get(i); if (!m || bossOf[i] || rare.has(i)) continue; const lv = (m.grades || []).map(g => g.level).filter(Boolean); if (!lv.length) continue;
      const d = (m.drops || []).filter(x => !x.hasCriterions && items.has(x.objectId) && items.get(x.objectId).recipeIds.length).map(x => [x.objectId, +((x.minDropPercentage + x.maxDropPercentage) / 2).toFixed(1)]); if (!d.length) continue; ms.push([i, Math.min(...lv), Math.max(...lv), d]); }
    if (!ms.length || !zoneRef(s.id)) continue; F[s.id] = ms; for (const m of ms) { usedMon.add(m[0]); m[3].forEach(x => usedItems.add(x[0])); }
  }
  for (const [i] of recipes) if (items.has(i)) usedItems.add(i);

  // Recettes : un niveau suffit pour préparer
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
    I[i] = { n: tr(it.nameId), g: it.iconId, l: it.level, ty: ty ? tr(ty.nameId) : '' }; if (it.recipeIds.length) I[i].u = it.recipeIds.length;
    if (ty && (ty.categoryId === 3 || ty.superTypeId === 14)) I[i].qi = 1;
    const dm = it.dropMonsterIds || [];
    if (dm.length) {
      I[i].dr = dm.slice(0, 3).map(mname);
      const best = dm.map(k => { const m = monsters.get(k), x = m && (m.drops || []).find(y => y.objectId === i); return m && [k, x ? +((x.minDropPercentage + x.maxDropPercentage) / 2).toFixed(1) : 0]; }).filter(Boolean).sort((a, b) => b[1] - a[1]).slice(0, 3); I[i].dm = best; best.forEach(b => usedMon.add(b[0]));
    }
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
    const gr = (m.grades || []).filter(g => g.level), mid = gr[gr.length >> 1]; if (mid) { e.hp = [Math.min(...gr.map(g => g.lifePoints)), Math.max(...gr.map(g => g.lifePoints))]; e.re = [mid.reductionNeutral, mid.reductionEarth, mid.reductionFire, mid.reductionWater, mid.reductionAir]; }
    const zi = [m.favoriteSubareaId, ...(m.subareas || [])].filter((s, k, l) => l.indexOf(s) === k && zoneRef(s)).slice(0, 3); if (zi.length) e.zi = zi;
    M[i] = e;
  }

  const xpt = loadTable(path.join(C, 'Data', 'data_assets_characterxpmappingsdataroot.asset.bundle'));
  const keys = xpt.root.objectsById.m_keys, vals = xpt.root.objectsById.m_values;
  const xp = []; keys.forEach((k, i) => { if (k <= 200) xp[k] = xpt.deref(vals[i]).experiencePoints; });

  const W = {}; for (const k of worlds.values()) W[k.id] = { n: tr(k.nameId), ox: k.origineX, oy: k.origineY, mw: +k.mapWidth.toFixed(3), mh: +k.mapHeight.toFixed(3), W: k.totalWidth, H: k.totalHeight, z: k.zoom.map(z => +z.toFixed(2)).sort((a, b) => a - b) };
  const T = zaaps.map(z => [z.x, z.y, z.w, z.z]);
  return {
    format: FORMAT, version: gameVersion(dir), Q, A, D, P, X, R, I, M, W, T, Z, H, S, F, detail, xp,
    cats: [...cats.values()].sort((a, b) => a.order - b.order).map(c => ({ id: c.id, n: tr(c.nameId) })),
    breeds: list('breeds').map(b => ({ id: b.id, n: tr(b.shortNameId) })).filter(b => b.n).sort((a, b) => a.n.localeCompare(b.n, 'fr')),
    jobs: Object.fromEntries([...jobs.values()].map(j => [j.id, tr(j.nameId)])),
  };
}

module.exports = { findGame, gameVersion, build, FORMAT, SA };
