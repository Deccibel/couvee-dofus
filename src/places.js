'use strict';
// Où aller vraiment : le jeu donne des coordonnées fictives aux intérieurs, aux donjons et aux décors de tutoriel.
// Son graphe de déplacement dit par quelle carte extérieure on y entre, et quel zaap est le plus proche à pied.
const path = require('path');
const { openSerialized, readObject } = require('./unity');
const { openLazy, readRange } = require('./assets');

const NONE = -2147483648;

function loadGraph(sa) {
  const b = openLazy(path.join(sa, 'aa', 'StandaloneWindows64', 'worldassets_assets_all.bundle'));
  const m = b.nodes.find(n => !/\.res[sS]$/.test(n.name)), sf = openSerialized(readRange(b, m.off, m.size));
  const o = sf.objects.find(x => x.type.classId === 114 && x.type.root.kids.some(k => k.name === 'm_outgoingEdges'));
  if (!o) throw new Error('graphe de déplacement introuvable');
  const e = [];
  for (const v of readObject(sf, o).m_outgoingEdges.m_values) for (const x of v.m_edgeList) for (const t of x.m_transitions)
    e.push({ a: x.m_from.m_mapId, b: x.m_to.m_mapId, u: x.m_from.m_uid, v: x.m_to.m_uid, t: t.m_type, c: t.m_criterion ? 1 : 0 });
  return e;
}

function create({ maps, subs, areas, worlds, edges, zaapIds, dungeons, tr }) {
  const sub = m => m && subs.get(m.subAreaId), areaId = m => { const s = sub(m); return s ? s.areaId : -1; }, area = m => areas.get(areaId(m));
  const zone = m => { const s = sub(m); return s ? tr(s.nameId) : ''; };
  const link = (M, a, b) => { let s = M.get(a); if (!s) M.set(a, s = new Set()); s.add(b); };
  const out = new Map(), inn = new Map(), scroll = new Set();
  for (const e of edges) { if (e.t === 1) scroll.add(e.a); if (e.a !== e.b) { link(out, e.a, e.b); link(inn, e.b, e.a); } }

  // Une vraie carte : affichée dans un monde du jeu et accessible en marchant (les cartes de combat sont toutes en 0,0).
  const onMap = (w, x, y) => { const k = worlds.get(w); if (!k) return false; const X = k.origineX + x * k.mapWidth, Y = k.origineY + y * k.mapHeight; return X >= 0 && Y >= 0 && X < k.totalWidth && Y < k.totalHeight; };
  const real = m => !!m && m.id !== 0 && m.worldMap > 0 && (out.has(m.id) || inn.has(m.id));
  const at = new Map(); for (const m of maps.values()) if (real(m)) { const k = `${m.posX},${m.posY}`; if (!at.has(k)) at.set(k, []); at.get(k).push(m); }
  const pick = (l, f) => l.reduce((a, b) => (a && f(a) >= f(b) ? a : b), null);

  // Zaaps : distance à pied depuis chacun, d'abord sans passage soumis à condition.
  const zaaps = zaapIds.map(i => maps.get(i)).filter(real), zw = new Set(zaaps.map(m => m.worldMap));
  const next = new Map(), start = new Map(); for (const e of edges) { if (!next.has(e.u)) next.set(e.u, []); next.get(e.u).push(e); start.set(e.u, e.a); }
  const near = new Map();
  for (const strict of [true, false]) {
    let f = []; const seen = new Set(); for (const [u, id] of start) { const z = zaaps.find(m => m.id === id); if (z) { f.push([u, z]); seen.add(u); if (!near.has(id)) near.set(id, [z, 0]); } }
    for (let d = 1; f.length; d++) { const n = []; for (const [u, z] of f) for (const e of next.get(u) || []) { if (seen.has(e.v) || (strict && e.c)) continue; seen.add(e.v); if (!near.has(e.b)) near.set(e.b, [z, d]); n.push([e.v, z]); } f = n; }
  }
  const zaapOf = m => {
    const n = near.get(m.id); if (n && n[0].worldMap === m.worldMap) return n;
    let b = null, bd = 31; for (const z of zaaps) if (z.worldMap === m.worldMap) { const d = Math.abs(z.posX - m.posX) + Math.abs(z.posY - m.posY); if (d < bd) { bd = d; b = z; } }
    return b ? [b, 0] : n || null;
  };

  // Parcours de proche en proche jusqu'à une carte qui convient ; à distance égale, on garde celle qui ressemble le plus au départ.
  const walk = (m, steps, ok) => {
    let f = [m.id]; const seen = new Set(f);
    for (let d = 0; f.length && d < 40; d++) {
      const n = [], hit = []; for (const x of f) for (const y of steps(x)) if (!seen.has(y)) { seen.add(y); n.push(y); const k = maps.get(y); if (k && ok(k)) hit.push(k); }
      if (hit.length) return pick(hit, k => (k.posX === m.posX && k.posY === m.posY ? 8 : 0) + (k.subAreaId === m.subAreaId ? 4 : 0) + (areaId(k) === areaId(m) ? 2 : 0) + (scroll.has(k.id) ? 1 : 0));
      f = n;
    }
    return null;
  };
  const both = x => [...(out.get(x) || [])].filter(y => (inn.get(x) || new Set()).has(y)), before = x => inn.get(x) || [], after = x => out.get(x) || [];
  const roomOf = new Map(); for (const d of dungeons) for (const i of [...(d.mapIds || []), d.exitMapId]) if (!roomOf.has(i)) roomOf.set(i, d);

  const byArea = new Map(); for (const l of at.values()) for (const k of l) if (zw.has(k.worldMap) && scroll.has(k.id)) { const a = areaId(k); if (!byArea.has(a)) byArea.set(a, []); byArea.get(a).push(k); }

  const memo = new Map();
  // Carte extérieure d'où l'on entre, dans un monde qui a un zaap si possible.
  function door(id, deep) {
    if (memo.has(id)) return memo.get(id); memo.set(id, null);
    const m = maps.get(id); if (!m || !m.id) return null;
    const good = k => real(k) && zw.has(k.worldMap); let r = null;
    if (good(m)) r = m;
    else {
      const same = (at.get(`${m.posX},${m.posY}`) || []).filter(k => good(k) && areaId(k) === areaId(m) && (m.posX || m.posY));
      const here = pick(same, k => (k.subAreaId === m.subAreaId ? 2 : 0) + (scroll.has(k.id) ? 1 : 0));
      const w = walk(m, both, good); const near1 = w && (areaId(w) === areaId(m) || !here);
      r = (near1 && w.posX === m.posX && w.posY === m.posY ? w : null) || here || (near1 ? w : null) || walk(m, before, good) || null;
      const d = !r && !deep && roomOf.get(id); if (d) r = (d.entranceMapId !== id && door(d.entranceMapId, true)) || (d.exitMapId !== id && door(d.exitMapId, true)) || null;
      if (!r) r = walk(m, after, good);
      if (!r && (m.posX || m.posY)) { const l = byArea.get(areaId(m)) || [], far = k => Math.abs(k.posX - m.posX) + Math.abs(k.posY - m.posY); const k = pick(l, x => -far(x)); if (k && far(k) <= 12) r = k; } // passage que le jeu ne décrit pas : au plus près sur la même île
      if (!r && real(m)) r = m;
    }
    memo.set(id, r); return r;
  }

  const describe = (m, x, y) => {
    const p = { x, y, w: m.worldMap, m: m.id }, z = zone(m), a = area(m); if (!onMap(p.w, x, y)) delete p.w; if (z) p.z = z; if (a) p.a = tr(a.nameId);
    const n = zaapOf(m); if (n) p.zp = [zone(n[0]), n[0].posX, n[0].posY, n[0].worldMap, n[1]];
    return p;
  };
  // ctx : cartes connues de la même quête, pour choisir entre deux mondes qui ont les mêmes coordonnées.
  function byCoords(x, y, ctx) {
    const l = at.get(`${x},${y}`) || []; if (!l.length) return null; const c = ctx || [];
    return pick(l, k => 4 * c.filter(m => areaId(m) === areaId(k)).length / (c.length || 1) + 3 * c.filter(m => m.worldMap === k.worldMap).length / (c.length || 1) + (zw.has(k.worldMap) ? 1 : 0) + (k.worldMap === 1 ? 1 : 0) + (scroll.has(k.id) ? .5 : 0));
  }
  function place(mapId, coords, ctx) {
    const m = maps.get(mapId) && mapId !== 0 ? maps.get(mapId) : null; const c = coords && coords.x !== NONE && (coords.x || coords.y) ? byCoords(coords.x, coords.y, ctx) : null;
    if (!m) { if (!c) return undefined; const d = door(c.id) || c; const p = describe(d, d.posX, d.posY); if (d !== c) p.i = inside(c); return p; }
    let d = door(m.id);
    if (c && zw.has(c.worldMap) && (!d || (!real(m) && areaId(d) !== areaId(m)) || (d === m && !m.posX && !m.posY))) d = c;
    if (!d) return { i: inside(m) };
    const p = describe(d, d.posX, d.posY); if (d.id !== m.id) { const i = inside(m); if (i.n !== p.z || i.x !== undefined || !real(m)) p.i = i; }
    return p;
  }
  // Ce qu'on trouve une fois entré : nom de la salle ou de la zone, et sa position si le jeu a un plan pour elle.
  function inside(m) {
    const i = { n: (m.nameId && tr(m.nameId)) || zone(m) || 'Intérieur' }; if (real(m) && onMap(m.worldMap, m.posX, m.posY)) { i.x = m.posX; i.y = m.posY; i.w = m.worldMap; }
    return i;
  }
  // Porte d'entrée d'une zone : sa carte la plus proche d'un zaap à pied.
  const zoneMaps = new Map(); for (const l of at.values()) for (const k of l) if (zw.has(k.worldMap)) { if (!zoneMaps.has(k.subAreaId)) zoneMaps.set(k.subAreaId, []); zoneMaps.get(k.subAreaId).push(k); }
  function zonePlace(id) {
    const l = (zoneMaps.get(id) || []).filter(k => { const n = near.get(k.id); return n && n[0].worldMap === k.worldMap; });
    const k = pick(l, x => (scroll.has(x.id) ? 1000 : 0) - near.get(x.id)[1]); return k ? describe(k, k.posX, k.posY) : null;
  }
  return { place, door, zaaps, zoneOf: zone, zonePlace };
}

module.exports = { loadGraph, create, NONE };
