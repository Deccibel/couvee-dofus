'use strict';
/* global Engine, Icons, MapView, api, home, zonesView, zoneClick, goalView, stuffView, stuffClick, gearSheet, setSheet, own, ghits, klass, jobsView, guides, guideHits, kamas, khits, kamasChange, chatKamas, renew, kslot, srcOf, where, stuffData, ST */
const APP = 'Astrolabe';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Math.round(n).toLocaleString('fr-FR');
const pl = (n, s, p) => `${nf(n)} ${n > 1 ? (p || s + 's') : s}`;
let db, E, S, M, G, plans = [], view = 'home', sheetId = null, dofusId = null;
let ui = { sort: 'mix', cat: '', q: '', show: 'open', horizon: 0, more: 0, layer: 'q', cell: '', world: 0, item: 0, way: 'map', dt: 'goal', page: 0, zone: 0 };
let watch = { state: 'off', title: '' }, seen = new Set(), updateInfo = null, scan = null;
const maps = {}, mapW = {};

const me = () => S.profiles.find(p => p.id === S.current) || S.profiles[0];
const blank = o => ({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '', breed: 0, level: 1, side: 0, align: 0, sub: true, done: {}, active: {}, obj: {}, ach: {}, dofus: {}, aims: [], bag: {}, gear: {}, skip: {}, follow: null, ...o });
const catName = id => (db.cats.find(c => c.id === id) || {}).n || '';
const breedName = id => (db.breeds.find(b => b.id === id) || {}).n || '';
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => api.save(S), 250); }

function defaultAims(p) { // les prochains Dofus à portée de niveau
  return db.P.filter(d => !d.ev && !p.dofus[d.id] && d.st.length).filter(d => d.L >= p.level).sort((a, b) => a.L - b.L).slice(0, 3).map(d => d.id);
}
function refresh() {
  const p = me(); if (!p) return; if (p.zone === undefined) p.zone = E.firstZone(p);
  G = E.goal(p); if (p.goal !== 'free') { if (!p.mine) p.mine = p.aims.slice(); p.aims = G.road.slice(0, 3).map(x => x.P.id); }
  plans = p.aims.filter(i => !p.dofus[i]).map(i => G.all.find(x => x.P.id === i) || E.plan(p, i));
}

// --- actions ------------------------------------------------------------------
function toast(t, label, fn) {
  const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `<span>${esc(t)}</span>`;
  if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { fn(); d.remove(); }; d.append(b); }
  $('#toasts').append(d); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); setTimeout(() => d.remove(), label ? 8000 : 3200);
}
function setLevel(l) { const p = me(); p.level = Math.max(1, Math.min(200, l | 0 || 1)); p.xp = db.xp[p.level]; }
function finish(ids, quiet) {
  const p = me(); const snap = JSON.stringify(p); const before = p.level; const main = ids[0]; let n = 0;
  const gain = ids.length === 1 || quiet === 'one' ? E.questReward(p, main).xp : 0;
  for (const id of ids) for (const q of E.closure(p, id)) { if (!p.done[q]) n++; p.done[q] = 1; delete p.active[q]; db.Q[q].s.forEach(s => s.o.forEach(o => delete p.obj[o.id])); }
  if (gain) { p.xp = Math.max(p.xp || 0, db.xp[p.level]) + gain; p.level = Math.max(p.level, E.levelFor(p.xp)); }
  if (n && ids.length === 1) { p.log = (p.log || []).filter(e => e[1] !== main); p.log.push([Date.now(), main]); if (p.log.length > 3000) p.log = p.log.slice(-3000); }
  if (p.follow && p.done[p.follow]) { p.follow = null; }
  save(); refresh(); render(); const T = (G.use.get(main) || []).map(i => G.all.find(x => x.P.id === i)).filter(x => !x.owned).sort((a, b) => a.lv - b.lv)[0], fwd = n && T ? ` ${T.P.n} : ${T.done}/${T.total}.` : '';
  const undo = () => { const i = S.profiles.findIndex(x => x.id === p.id); S.profiles[i] = JSON.parse(snap); save(); refresh(); render(); };
  const up = p.level > before ? ` Tu dois être niveau ${p.level}.` : '';
  toast(n > 1 ? `${db.Q[main].n} terminée, avec ${pl(n - 1, 'quête')} obligatoire${n > 2 ? 's' : ''} avant.${fwd}${up}` : `${db.Q[main].n} terminée.${fwd}${up}`, 'Annuler', undo);
}
function reopen(id) { const p = me(); delete p.done[id]; p.log = (p.log || []).filter(e => e[1] !== id); save(); refresh(); render(); }
function follow(id) { const p = me(); p.follow = id; if (!p.done[id]) p.active[id] = 1; save(); refresh(); render(); toast(`Quête en cours : ${db.Q[id].n}`); }
function tickObj(id, qid) {
  const p = me(); if (p.obj[id]) delete p.obj[id]; else p.obj[id] = 1;
  if (!p.done[qid]) p.active[qid] = 1;
  const all = db.Q[qid].s.flatMap(s => s.o); if (all.length && all.every(o => p.obj[o.id])) return finish([qid]);
  save(); refresh(); render();
}
function copyPos(x, y) { api.copy(`/travel ${x},${y}`); toast(`/travel ${x},${y} copié : colle-le dans le chat du jeu.`); }

// --- morceaux -------------------------------------------------------------------
const im = (k, c = '', t = '') => `<img data-im="${k}" alt="${esc(t)}" class="${c}" draggable="false">`;
const mi = (k, c = '') => `<i class="i ${c}" data-im="ico/${k}" data-mask></i>`;
const it = (g, c = '') => im('it/' + g, c);
const slot = (g, n, c = '', t = '') => `<span class="slot ${c}" title="${esc(t)}">${it(g)}${n > 1 ? `<em>${nf(n)}</em>` : ''}</span>`;
const pos = p => p && p.x !== undefined ? `<button class="pos" data-go="${p.x},${p.y}" title="Copier /travel ${p.x},${p.y}${p.zp ? `&#10;Zaap le plus proche : ${esc(p.zp[0])} [${p.zp[1]},${p.zp[2]}]` : ''}">${p.x}, ${p.y}</button>` : '';
// Une position mène toujours à une vraie carte ; « i » dit ce qu'il y a derrière la porte.
const inner = p => p && p.i ? `<span class="in">${p.x === undefined ? esc(p.i.n) : p.i.n === p.z ? 'puis entre dans le bâtiment' : `puis entre : ${esc(p.i.n)}`}</span>` : '';
const where = p => p ? [p.x !== undefined ? esc(p.z || '') : '', inner(p), p.zp ? `<span class="zp">${mi('zaap')}${esc(p.zp[0])}${p.zp[4] ? `, à ${pl(p.zp[4], 'map')}` : ''}</span>` : p.x !== undefined ? 'pas de zaap dans ce monde' : ''].filter(Boolean).join(' · ').replace(' · <span class="zp">', ' <span class="zp">') : '';
const spots = p => !p ? [] : [p.w && p.x !== undefined ? p : null, p.i && p.i.w ? { x: p.i.x, y: p.i.y, w: p.i.w, z: p.i.n } : null].filter(Boolean);
const DP = id => db.P.find(p => p.id === id);
const eggs = l => l && l.length ? `<span class="eggs" title="Utile pour : ${esc(l.map(i => DP(i).n).join(', '))}">${l.slice(0, 4).map(i => it(DP(i).g)).join('')}</span>` : '';
const LABEL = { done: ['Terminée', 'ok'], active: ['En cours', 'act'], ready: ['Disponible', 'go'], level: ['Niveau trop bas', ''], locked: ['Prérequis', ''], never: ['Pas pour toi', 'no'] };
const useOf = id => { const p = me(), l = (G && G.use.get(id)) || []; return l.filter(i => !p.dofus[i]).sort((a, b) => p.aims.includes(b) - p.aims.includes(a)); };
const zoneIm = z => db.Z[z] ? 'sug/' + db.Z[z] : '';
const monIm = m => m && m.g ? 'mon/' + m.g : '';
const djIm = D => [D.im ? 'sug/' + D.im : '', monIm(db.M[D.b[0]]), zoneIm(D.p && D.p.z), 'ui/key'].filter(Boolean).join('|');
const pics = new Map();
function pic(id) { // décor de la quête + ce qu'on y affronte ou rapporte
  if (pics.has(id)) return pics.get(id); const q = db.Q[id], o = q.s.flatMap(s => s.o); const mons = o.map(x => db.M[x.mo]).filter(Boolean); const boss = mons.find(m => m.dj), D = boss && db.D[boss.dj[0]];
  const z = [...(q.sp || []).map(x => x.p), ...o.map(x => x.p)].filter(Boolean).map(p => zoneIm(p.z)).find(Boolean); const item = o.map(x => db.I[x.it]).find(Boolean);
  const big = D && D.im ? 'sug/' + D.im : z || ''; const small = monIm(boss || mons[0]) || (item ? 'it/' + item.g : ''); const v = { big: big || small || 'ui/quest', small: big ? small : '' }; pics.set(id, v); return v;
}
const thumb = (id, c = '') => { const v = pic(id); return `<span class="th ${c}">${im(v.big, 'b')}${v.small ? im(v.small, 'm') : ''}</span>`; };
const gauge = (v, c = '') => `<span class="bar ${c}"><i style="width:${Math.max(0, Math.min(1, v)) * 100}%"></i></span>`;
const band = (t, x = '') => `<div class="band"><h2>${t}</h2>${x}</div>`;
function qrow(id, x = {}) {
  const p = me(), q = db.Q[id], s = E.status(p, id), r = x.xp !== undefined ? x : E.questReward(p, id), span = E.levelSpan(p.level), v = span === Infinity || s === 'done' ? 0 : r.xp / span;
  return `<button class="q ${s}" data-q="${id}">${thumb(id)}<span class="grow"><span class="nm">${esc(q.n)}</span> ${eggs(useOf(id))}
    <span class="sm mut cut blk">Niv. ${q.l} · ${esc(catName(q.c))}${q.dj ? ' · donjon' : ''}${q.gp ? ' · en groupe' : ''}${x.unlocks > 1 ? ` · ouvre ${x.unlocks} quêtes` : ''}</span></span>
    <span class="rt">${s === 'done' ? `<span class="tick">${mi('checkboxActive')}</span>` : `<span class="xp">${nf(r.xp)} XP</span>${v >= .01 ? gauge(v, 'xs') : ''}`}${s !== 'done' && (x.xp === undefined || s === 'active') ? `<span class="tag ${LABEL[s][1]}">${LABEL[s][0]}</span>` : ''}</span></button>`;
}
function qtile(id, n) {
  const s = E.status(me(), id), q = db.Q[id]; return `<button class="qt ${s}" data-q="${id}" title="${esc(q.n)}&#10;Niv. ${q.l} · ${esc(catName(q.c))} · ${LABEL[s][0]}">${thumb(id)}<span class="nm">${esc(q.n)}</span>${s === 'done' ? `<span class="st">${mi('checkboxActive')}</span>` : s === 'locked' || s === 'level' ? `<span class="st">${mi('lock')}</span>` : n ? `<span class="st n">${n}</span>` : ''}</button>`;
}
const objPic = o => { const m = db.M[o.mo], i = db.I[o.it]; if (m) return im(monIm(m) + '|ui/bestiary'); if (i) return it(i.g); return mi({ 1: 'chat', 9: 'chat', 4: 'treasureMap', 5: 'world', 10: 'playerStanding' }[o.t] || 'objectiveQuestPrincipal'); };
function objs(id) {
  const p = me(), q = db.Q[id]; let cur = false, k = 0; const dn = !!p.done[id];
  return q.s.map(s => {
    const l = s.o.map(o => {
      const n = ++k, ok = dn || !!p.obj[o.id], c = !ok && !cur; if (c) cur = true; const m = o.mo && db.M[o.mo], D = m && m.dj && db.D[m.dj[0]];
      const more = D ? `Donjon : ${esc(D.n)} (niv. ${D.l})` : m && m.z ? `${esc(m.z.join(', '))}${m.l ? ` · niv. ${m.l[0]}${m.l[1] !== m.l[0] ? '–' + m.l[1] : ''}` : ''}` : o.p && (c || o.p.i) ? where(o.p) : '';
      return `<div class="obj ${ok ? 'ok' : ''} ${c ? 'cur' : ''}"><button class="box ${ok ? 'on' : ''}" data-obj="${o.id}" data-of="${id}" aria-label="Cocher l’objectif">${ok ? mi('checkboxActive') : n}</button><span class="op">${objPic(o)}</span><span class="t">${esc(o.n)}${more ? `<span class="sm mut blk">${more}</span>` : ''}</span>${pos(o.p)}</div>`;
    }).join('');
    return (l && q.s.length > 1 ? `<h3 class="stp">${esc(s.n)}</h3>` : '') + (s.d ? `<p class="mut sm txt" style="margin:4px 0 6px">${esc(s.d)}</p>` : '') + l;
  }).join('');
}

// --- cartes ---------------------------------------------------------------------------
const noMap = `<div class="nomap">${mi('world')}<span>Le jeu n’indique aucun lieu pour cette quête.</span></div>`;
// Répare un profil où une ancienne analyse a rangé des quêtes terminées parmi les quêtes en cours.
function repair(p) { const l = E.surelyDone(p, Object.keys(p.active).map(Number).filter(i => !p.done[i])); if (!l.length) return; for (const i of l) for (const q of E.closure(p, i)) { p.done[q] = 1; delete p.active[q]; } if (p.follow && p.done[p.follow]) p.follow = +Object.keys(p.active)[0] || null; if (p.read) p.redo = 1; }
function questMap(slotName, id) {
  const p = me(), q = db.Q[id], dn = !!p.done[id], pins = []; let n = 0; const started = p.active[id] || q.s.some(s => s.o.some(o => p.obj[o.id]));
  if (!started && !dn) for (const x of (q.sp || []).slice(0, 3)) for (const s of spots(x.p)) pins.push({ ...s, c: pins.length ? 'start' : 'start cur', ic: 'ico/exclamationMark', t: esc('Commencer : ' + x.npc), pr: 9, o: 0 });
  let next = null; const list = []; for (const s of q.s) for (const o of s.o) { n++; if (!p.obj[o.id] || dn) { for (const s of spots(o.p)) list.push({ ...s, l: n, t: esc(`${n}. ${o.n}`), o: n }); if (!next) next = o; } }
  list.slice(0, 14).forEach((e, i) => { const c = started && e.l === list[0].l && next && next.p && !dn; pins.push({ ...e, c: c ? 'cur' : '', pr: c ? 10 : 5 - i / 10, f: i < 5 ? 1 : 0 }); });
  if (!pins.length) return ''; const ws = [...new Set(pins.map(x => x.w))]; const w = ws.includes(mapW[id]) ? mapW[id] : ws[0]; const l = pins.filter(x => x.w === w), z = l[0].zp;
  if (z && z[3] === w && !dn) l.push({ x: z[1], y: z[2], c: 'zaap', ic: 'ico/zaap', t: esc('Zaap ' + z[0]), pr: 1, o: -1 });
  return { slot: slotName, w, pins: l, path: true, key: `${id}:${w}:${pins[0].t}`, chips: ws.length > 1 ? ws.map(i => `<button data-mw="${id}:${i}" class="${i === w ? 'on' : ''}">${esc(db.W[i].n)}</button>`).join('') : '' };
}
let jobs = [];
const mapBox = (j, c = '') => { if (!j) return ''; jobs.push(j); return `<div class="mapbox ${c}">${j.chips ? `<div class="seg chips">${j.chips}</div>` : ''}<div data-map="${j.slot}"></div></div>`; };
function mountMaps(root) {
  for (const j of jobs) { const at = root.querySelector(`[data-map="${j.slot}"]`); if (!at) continue; const m = maps[j.slot] || (maps[j.slot] = new MapView(db.W)); if (j.slot === 'world') m.onpick = (x, y) => copyPos(x, y); at.replaceWith(m.el); m.set(j); }
  jobs = [];
}

// --- accueil : voir home.js ----------------------------------------------------------
function almanax() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' })); const k = `${d.getDate()}/${d.getMonth() + 1}`; const a = db.X[k + '/' + d.getFullYear()] || db.X[k]; if (!a) return '';
  return `<section class="pan">${band('Almanax du jour')}<div class="alm">${im('alm/' + a.g + '|ui/calendar')}<div><b>${esc(a.n)}</b><p class="sm mut">${esc(a.d)}</p></div></div>${a.it ? `<div class="row off">${slot(db.I[a.it].g, a.q)}<span class="sm">${a.q} × ${esc(db.I[a.it].n)}<span class="mut blk">Offrande à ${esc(a.npc)}</span></span></div>` : ''}</section>`;
}
const djTile = D => `<button class="dj" ${D.p && D.p.x !== undefined ? `data-go="${D.p.x},${D.p.y}"` : ''} title="${esc(D.n)}${D.p && D.p.x !== undefined ? `&#10;Copier /travel ${D.p.x},${D.p.y}` : ''}">${im(djIm(D))}<span class="lvb">${D.l}</span><span class="nm">${esc(D.n)}</span><span class="sm mut">${D.p && D.p.x !== undefined ? `${D.p.x}, ${D.p.y}` : ''}</span></button>`;
// --- écran « Carte » -----------------------------------------------------------------
function world() {
  const p = me(), L = ui.layer, pins = [];
  if (L === 'q' || L === 'd') { const use = G.use; for (const s of E.suggest(p, plans, { use })) { const a = (db.Q[s.id].sp || [])[0]; if (!a || !a.p || (L === 'd' && !use.has(s.id))) continue; for (const z of spots(a.p)) pins.push({ ...z, id: s.id, q: s.id, many: true, ic: 'ico/exclamationMark', c: s.s === 'active' ? 'cur' : use.has(s.id) ? 'gold' : 'go', pr: use.has(s.id) ? 5 : 1, t: esc(`${db.Q[s.id].n} (niv. ${db.Q[s.id].l})`) }); } }
  if (L === 'j') for (const D of Object.values(db.D)) if (!pins.some(x => x.nm === D.n) && D.p && D.p.w && D.n && D.l <= p.level + 20) pins.push({ ...D.p, ic: 'ico/skull', c: Math.abs(D.l - p.level) <= 12 ? 'red' : 'grey', pr: -Math.abs(D.l - p.level), t: esc(`${D.n} (niv. ${D.l})`), dj: D.id, nm: D.n, many: true });
  for (const [x, y, w, n] of db.T) if (L === 'z' || L !== 'j') pins.push({ x, y, w, ic: 'ico/zaap', c: 'zaap' + (L === 'z' ? '' : ' tiny'), t: esc('Zaap ' + n), pr: -99, f: L === 'z' ? 1 : 0 });
  const cnt = {}; pins.forEach(x => { if (!(x.c || '').includes('tiny')) cnt[x.w] = (cnt[x.w] || 0) + 1; }); const ws = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a]); const w = ws.includes(ui.world) ? ui.world : ws[0] || 1;
  const here = pins.filter(x => x.w === w); const sel = here.filter(x => `${x.x},${x.y}` === ui.cell && !(x.c || '').includes('zaap')); const list = sel.length ? sel : here.filter(x => x.q || x.dj).sort((a, b) => b.pr - a.pr).slice(0, 40);
  jobs.push({ slot: 'world', w, pins: here, key: `${w}:${L}:${p.id}` });
  return `<div class="wd"><div class="wmap"><div data-map="world"></div><div class="seg lay">${[['q', 'Quêtes', 'exclamationMark'], ['d', 'Pour un Dofus', 'dofus'], ['j', 'Donjons', 'skull'], ['z', 'Zaaps', 'zaap']].map(([k, t, i]) => `<button data-layer="${k}" class="${L === k ? 'on' : ''}">${mi(i)}${t}</button>`).join('')}</div>${ws.length > 1 ? `<select id="world" aria-label="Monde">${ws.map(i => `<option value="${i}" ${i === w ? 'selected' : ''}>${esc(db.W[i].n)} (${cnt[i]})</option>`).join('')}</select>` : ''}</div>
  <div class="wl pan">${band(sel.length ? `En ${ui.cell.replace(',', ', ')}` : L === 'j' ? 'Donjons proches de ton niveau' : L === 'z' ? 'Zaaps' : 'À prendre ici', sel.length ? '<button class="btn ghost" data-cell="">Tout voir</button>' : '')}
  <div class="ql">${L === 'z' ? here.map(z => `<div class="row zl">${mi('zaap')}<span class="grow">${z.t.replace('Zaap ', '')}</span>${pos(z)}</div>`).join('') : L === 'j' ? `<div class="djs">${list.map(x => djTile(db.D[x.dj])).join('')}</div>` : list.map(x => qrow(x.q)).join('') || '<div class="empty">Aucune quête disponible dans ce monde.</div>'}</div></div></div>`;
}

// --- écran « Dofus » ----------------------------------------------------------------
const egg = (P, pct, c = '') => `<span class="shell ${c}" style="--p:${pct >= 1 ? 100 : pct ? 14 + pct * 72 : 0}%">${it(P.g, 'g')}${it(P.g, 'f')}</span>`;
const DT = { goal: 'Objectif', all: 'Mes Dofus', prep: 'À réunir' };
function dofus() {
  if (dofusId) return dofusOne(dofusId);
  return `<div class="tabs2">${Object.entries(DT).map(([k, t]) => `<button data-dt="${k}" class="${ui.dt === k ? 'on' : ''}">${t}</button>`).join('')}</div>${ui.dt === 'all' ? shelf() : ui.dt === 'prep' ? prep() : goalView()}`;
}
function shelf() {
  const p = me();
  const card = d => { const x = E.plan(p, d.id), own = p.dofus[d.id]; return `<button class="egg ${own ? 'own' : p.aims.includes(d.id) ? 'aim' : ''}" data-dofus="${d.id}">${egg(d, x.pct)}<span class="nm">${esc(d.n)}</span>${own ? '<span class="pc">Obtenu</span>' : `${gauge(x.pct, 'y')}<span class="pc">${Math.round(x.pct * 100)} % · niv. ${d.L}</span>`}</button>`; };
  const own = db.P.filter(d => p.dofus[d.id]).length; const g = (t, l) => l.length ? `<section class="pan">${band(t, `<span class="num">${l.filter(d => p.dofus[d.id]).length}/${l.length}</span>`)}<div class="shelf">${l.map(card).join('')}</div></section>` : '';
  return `<div class="own">${gauge(own / db.P.length, 'y')}<span><b>${own}</b> sur ${db.P.length} obtenus</span></div>
    ${g('Primordiaux', db.P.filter(d => d.prim))}${g('Jusqu’au niveau 140', db.P.filter(d => !d.prim && !d.ev && d.L <= 140))}${g('Haut niveau', db.P.filter(d => !d.prim && !d.ev && d.L > 140))}${g('Événements', db.P.filter(d => d.ev))}`;
}
function dofusOne(id) {
  const p = me(), x = E.plan(p, id), P = x.P, own = !!p.dofus[id], aim = p.aims.includes(id);
  const todo = x.quests.filter(q => !p.done[q]); const nx = todo.find(q => ['active', 'ready'].includes(E.status(p, q))); const sh = E.shopping(p, x.quests);
  const list = ui.show === 'all' ? x.quests : todo; const G = new Map(); let top = 0; // l'ordre du plan est gardé : une étape ne redescend jamais de palier
  for (const q of list) { top = Math.max(top, Math.floor((db.Q[q].l - 1) / 20)); if (!G.has(top)) G.set(top, []); G.get(top).push(q); }
  const way = [...G].map(([b, l]) => { const a = b * 20 + 1, z = Math.min(200, b * 20 + 20), dn = l.filter(q => p.done[q]).length; return `<div class="stage ${p.level >= a && p.level <= z ? 'here' : ''} ${p.level > z ? 'past' : ''}"><div class="lvm" title="Niveaux ${a} à ${z}"><b>${a}</b><span>à ${z}</span></div><div class="grow"><p class="sm mut">${pl(l.length, 'quête')}${dn ? ` · ${dn} faites` : ''}</p>${ui.way === 'list' ? `<div class="ql">${l.map(q => qrow(q)).join('')}</div>` : `<div class="qts">${l.map(q => qtile(q)).join('')}</div>`}</div></div>`; }).join('');
  const ex = x.extra.map(e => `<div class="obj ${e.ok ? 'ok' : ''}"><button class="box ${e.ok ? 'on' : ''}" ${e.kind === 'obj' ? `data-aobj="a${e.id}"` : e.kind === 'dofus' ? `data-dofus="${e.pid}"` : `data-own="${id}"`} aria-label="Cocher">${e.ok ? mi('checkboxActive') : ''}</button><span class="op">${e.kind === 'dofus' && DP(e.pid) ? it(DP(e.pid).g) : mi(e.kind === 'npc' ? 'chat' : 'trophy')}</span><span class="t">${esc(e.n)}${e.an ? `<span class="sm mut blk">${esc(e.an)}</span>` : ''}</span><span></span></div>`).join('');
  return `<section class="dhero"><button class="btn ghost back" data-act="back">${mi('chevronLeft')} Tous les Dofus</button>${egg(P, x.pct, 'big')}<div class="grow"><h1>${esc(P.n)}</h1><p class="mut">${esc(P.d.split('\n')[0])}</p>
    <div class="row prog">${gauge(x.pct, 'y')}<b class="num">${x.done}/${x.total}</b></div>
    <div class="row wrap"><button class="btn ${own || aim ? '' : 'pri'}" data-aim="${id}" ${own ? 'disabled' : ''}>${aim ? 'Ne plus viser' : 'Viser ce Dofus'}</button><button class="btn" data-own="${id}">${own ? 'Je ne l’ai pas' : 'Je l’ai déjà'}</button>${todo.length ? `<span class="sm mut">Niveau ${x.level} pour tout finir</span>` : ''}</div></div></section>
  ${nx && !own ? `<section class="pan">${band('Prochaine étape')}${qrow(nx)}</section>` : ''}
  <section class="pan">${band('Le chemin', `<span class="seg"><button data-show="open" class="${ui.show !== 'all' ? 'on' : ''}">À faire</button><button data-show="all" class="${ui.show === 'all' ? 'on' : ''}">Tout</button></span><span class="seg"><button data-way="map" class="${ui.way !== 'list' ? 'on' : ''}">Images</button><button data-way="list" class="${ui.way === 'list' ? 'on' : ''}">Liste</button></span>`)}<div class="way">${way || '<div class="empty">Toutes les quêtes sont faites.</div>'}
    <div class="stage end"><div class="lvm egg1">${it(P.g)}</div><div class="grow">${ex ? `<p class="sm mut">Pour finir, hors quêtes</p>${ex}` : `<b>${esc(P.n)}</b>`}</div></div></div></section>
  <div class="cols">${sh.dungeons.length ? `<section class="pan">${band('Donjons à passer')}<div class="djs">${sh.dungeons.map(d => djTile(db.D[d.id])).join('')}</div></section>` : ''}${sh.items.length ? `<section class="pan">${band('À réunir')}<div class="bag">${sh.items.slice(0, 40).map(i => bagSlot(i)).join('')}</div>${sh.items.length > 40 ? `<p class="mut sm" style="margin-top:8px">et ${sh.items.length - 40} autres dans « À réunir »</p>` : ''}</section>` : ''}</div>`;
}

// --- objets à réunir ------------------------------------------------------------------
function howTo(id) { const I = db.I[id], R = db.R[id]; return /plante|bois|minerai|céréale|poisson|fleur|champignon/i.test(I.ty) && !R ? `Récolte : ${I.ty.toLowerCase()}` : R ? `Fabrication : ${R.j} niv. ${R.l}` : I.dr ? `Butin : ${I.dr.join(', ')}` : I.ty; }
const bagSlot = i => { const h = me().bag[i.id] || 0, I = db.I[i.id]; return `<button class="slot b ${h >= i.q ? 'ok' : ''} ${ui.item === i.id ? 'on' : ''}" data-item="${i.id}" title="${esc(I.n)}&#10;${esc(howTo(i.id) || '')}">${it(I.g)}<em>${h ? `${nf(h)}/` : ''}${nf(i.q)}</em></button>`; };
let MN = null; const monByName = n => { if (!MN) MN = new Map(Object.values(db.M).map(m => [m.n, m])); return MN.get(n); };
function itemCard(i) {
  const p = me(), I = db.I[i.id], R = db.R[i.id], h = p.bag[i.id] || 0;
  return `<div class="icard"><div class="row">${slot(I.g, 0, 'l')}<div class="grow"><b>${esc(I.n)}</b><p class="sm mut">${esc(I.ty || '')}${I.l ? ` · niv. ${I.l}` : ''}</p></div><label class="row sm">J’en ai <input type="number" min="0" value="${h || ''}" placeholder="0" data-bag="${i.id}"></label><span class="num">/ ${nf(i.q)}</span></div>
    ${R ? `<p class="sm mut">${esc(R.j)} niveau ${R.l}</p><div class="bag">${R.g.map(g => db.I[g[0]] ? slot(db.I[g[0]].g, g[1] * Math.max(1, i.q - h), '', `${g[1]} × ${db.I[g[0]].n}`) : '').join('')}</div>` : I.dr ? `<p class="sm mut">Butin de</p><div class="row wrap">${I.dr.map(n => `<span class="mo">${im((monIm(monByName(n)) || 'ui/bestiary') + '|ui/bestiary')}<span class="sm">${esc(n)}</span></span>`).join('')}</div>` : `<p class="sm">${esc(howTo(i.id) || '')}</p>`}
    <p class="sm mut">Pour : ${[...i.qs].slice(0, 6).map(q => `<button class="lnk" data-q="${q}">${esc(db.Q[q].n)}</button>`).join(', ')}</p></div>`;
}
function prep() {
  const p = me(); const h = ui.horizon || Math.min(200, Math.ceil((p.level + 10) / 10) * 10);
  const ids = [...new Set(plans.flatMap(x => x.quests))].filter(q => db.Q[q].l <= h); const sh = E.shopping(p, ids); sh.items.sort((a, b) => ((p.bag[a.id] || 0) >= a.q) - ((p.bag[b.id] || 0) >= b.q) || b.q - a.q); const cur = sh.items.find(i => i.id === ui.item) || sh.items[0]; if (cur) ui.item = cur.id;
  const ok = sh.items.filter(i => (p.bag[i.id] || 0) >= i.q).length;
  if (!plans.length) return '<div class="empty">Choisis d’abord un Dofus à viser.</div><button class="btn pri" data-dt="all">Choisir mes Dofus</button>';
  return `<div class="own">${plans.map(x => `<button class="slot b" data-dofus="${x.P.id}" title="${esc(x.P.n)}">${it(x.P.g)}</button>`).join('')}<span class="grow"></span><label class="row">Jusqu’au niveau <input type="number" id="horizon" min="1" max="200" value="${h}" style="width:74px"></label></div>
  <div class="cols"><section class="pan">${band('Objets à réunir', sh.items.length ? `<span class="num">${ok}/${sh.items.length}</span>` : '')}${cur ? `<div class="bag">${sh.items.map(bagSlot).join('')}</div>${itemCard(cur)}` : '<p class="mut">Rien à réunir jusqu’à ce niveau.</p>'}</section>
  <section class="pan">${band('Monstres à vaincre')}<div class="mos">${sh.monsters.map(m => { const x = db.M[m.id]; return `<div class="mob" title="${esc((x.z || []).join(', ') || 'Pendant la quête')}">${im(monIm(x) + '|ui/bestiary')}<em>${m.q}</em><span class="nm">${esc(x.n)}</span><span class="sm mut cut blk">${m.soul ? 'âme · ' : ''}${esc((x.z || [])[0] || 'pendant la quête')}</span></div>`; }).join('') || '<p class="mut">Aucun jusqu’à ce niveau.</p>'}</div></section></div>
  <section class="pan">${band('Donjons à passer')}<div class="djs">${sh.dungeons.map(d => djTile(db.D[d.id])).join('') || '<p class="mut">Aucun jusqu’à ce niveau.</p>'}</div></section>`;
}

// --- réglages --------------------------------------------------------------------------------
function settings() {
  const s = S.settings;
  return `<div class="stack" style="max-width:700px">
  <section class="pan">${band('Lecture du jeu')}<div class="row" style="margin-bottom:8px"><button class="btn pri" data-act="scan">Analyser mon perso</button><span class="sm mut">Relit le niveau et le journal de quêtes.</span></div><label class="chk"><input type="checkbox" id="auto" ${s.auto ? 'checked' : ''}><span><b>Suivre ma progression pendant que je joue</b><br><span class="mut">${APP} repère « Nouvelle quête », « Quête terminée » et ton niveau dans la fenêtre de Dofus et met tout à jour. Elle regarde seulement l’image, sans toucher au jeu, et rien ne quitte ton PC. Les conditions d’Ankama n’autorisent officiellement aucun logiciel tiers : c’est ton choix de l’activer.</span></span></label>
  <label class="chk"><input type="checkbox" id="zone" ${s.zone === 'all' ? 'checked' : ''}><span>Mon chat n’est pas en bas à gauche <span class="mut">(lit toute la fenêtre, un peu plus lourd)</span></span></label></section>
  <section class="pan">${band('Personnages')}${S.profiles.map(p => `<div class="row" style="padding:5px 0">${im(headIm(p), 'hd')}<span class="grow">${esc(p.name || 'Sans nom')} <span class="mut">${esc(breedName(p.breed))} niv. ${p.level}</span></span><button class="btn s" data-edit="${p.id}">Modifier</button>${S.profiles.length > 1 ? `<button class="btn ghost s" data-del="${p.id}">Supprimer</button>` : ''}</div>`).join('')}<button class="btn" data-act="new" style="margin-top:8px">Ajouter un personnage</button></section>
  <section class="pan">${band('Jeu et mises à jour')}<p class="mut txt">Données de Dofus ${esc(db.version)}, relues toutes seules après chaque mise à jour du jeu.<br>${esc(gameDir || 'Dossier du jeu introuvable : dernières données connues.')}</p><div class="row wrap" style="margin-top:8px"><button class="btn" data-act="pick">Changer de dossier</button><button class="btn" data-act="update">Rechercher une mise à jour</button><span class="mut">${APP} ${esc(appV)}</span></div></section></div>`;
}
let gameDir = '', appV = '';
const headIm = p => p.breed ? `cls/Head_${p.breed}${p.sex ? 1 : 0}` : 'ui/character';

// --- fiche de quête ------------------------------------------------------------------------------
function sheet() {
  const el = $('#sheet'); if (!sheetId) { el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); return; }
  if (typeof sheetId === 'string') return otherSheet(el);
  const id = sheetId, p = me(), q = db.Q[id], s = E.status(p, id), r = E.questReward(p, id), d = E.questDeps(p, id), nt = E.notes(p, id), ml = E.minLevel(id), top = el.scrollTop;
  const next = Object.keys(db.Q).map(Number).filter(i => E.listed(i) && !E.questImpossible(p, i) && E.questDeps(p, i).includes(id)); const u = useOf(id);
  el.innerHTML = `<div class="shead">${thumb(id, 'xl')}<div class="grow"><div class="row"><span class="tag ${LABEL[s][1]}">${LABEL[s][0]}</span><span class="sm mut">Niv. ${q.l} · ${esc(catName(q.c))}</span></div><h2>${esc(q.n)}</h2><div class="row rew"><span>${mi('experience', 'xp')} <b class="xp">${nf(r.xp)}</b></span><span>${mi('kamas', 'ka')} <b class="ka">${nf(r.ka)}</b></span></div></div><button class="x" data-act="close" aria-label="Fermer">${mi('cross')}</button></div>
  ${ml > p.level || nt.length ? `<p class="sm" style="margin-top:8px">${[ml > p.level ? `<span class="warn">Il faut être niveau ${ml}</span>` : '', nt.length ? `Conditions : ${esc(nt.join(', '))}` : ''].filter(Boolean).join('<br>')}</p>` : ''}
  <div class="row wrap" style="margin:14px 0">${s === 'done' ? `<button class="btn" data-reopen="${id}">Pas encore terminée</button>` : `<button class="btn pri" data-follow="${id}">Suivre</button><button class="btn" data-done="${id}">Quête terminée</button>${p.active[id] ? `<button class="btn ghost" data-drop="${id}">Ne plus suivre</button>` : `<button class="btn ghost" data-skip="${id}">Pas maintenant</button>`}`}</div>
  ${mapBox(questMap('sheet', id)) || noMap}
  ${q.sp ? `<section>${band('Où la prendre')}${q.sp.slice(0, 2).map(x => `<div class="obj"><span class="box">${mi('exclamationMark')}</span><span class="op">${mi('chat')}</span><span class="t"><b>${esc(x.npc)}</b><span class="sm mut blk">${where(x.p)}</span></span>${pos(x.p)}</div>`).join('')}</section>` : ''}
  ${d.length ? `<section>${band('À terminer avant')}<div class="qts">${d.map(i => qtile(i)).join('')}</div></section>` : ''}
  <section>${band('Étapes')}${objs(id)}</section>
  ${r.it.length ? `<section>${band('Récompenses')}<div class="bag">${r.it.map(x => db.I[x[0]] ? slot(db.I[x[0]].g, x[1], '', `${x[1]} × ${db.I[x[0]].n}`) : '').join('')}</div></section>` : ''}
  ${u.length ? `<section>${band('Utile pour')}${u.map(i => `<button class="aim" data-dofus="${i}">${it(DP(i).g)}<span>${esc(DP(i).n)}</span></button>`).join('')}</section>` : ''}
  ${next.length ? `<section>${band('Débloque ensuite')}<div class="qts">${next.slice(0, 12).map(i => qtile(i)).join('')}</div></section>` : ''}`; mountMaps(el);
  if (el.dataset.id === String(id)) el.scrollTop = top; else el.scrollTop = 0; el.dataset.id = id;
  el.classList.add('on'); el.setAttribute('aria-hidden', 'false'); Icons.scan(el);
}
function otherSheet(el) { // objet, équipement ou panoplie
  const top = el.scrollTop, k = sheetId[0], i = +sheetId.slice(1); el.innerHTML = k === 'i' ? itemSheet(i) : k === 's' ? setSheet(i) : gearSheet(i);
  el.scrollTop = el.dataset.id === sheetId ? top : 0; el.dataset.id = sheetId; el.classList.add('on'); el.setAttribute('aria-hidden', 'false'); Icons.scan(el);
}
function openSheet(id) { sheetId = id; sheet(); }
function itemSheet(i) {
  const I = db.I[i], p = me(), R = db.R[i], s = E.source(p, i); const z = s.k === 'd' ? s.z : s.k === 'h' && s.z ? s.z[0] : null, used = Object.keys(db.R).map(Number).filter(x => db.I[x] && db.R[x].g.some(g => g[0] === i)).sort((a, b) => db.R[a].l - db.R[b].l);
  return `<div class="shead">${slot(I.g, 0, 'xl')}<div class="grow"><span class="sm mut">${esc(I.ty || 'Objet')}${I.l ? ` · niv. ${I.l}` : ''}</span><h2>${esc(I.n)}</h2></div><button class="x" data-act="close" aria-label="Fermer">${mi('cross')}</button></div>
  <section>${band('Comment l’obtenir')}${R ? `<p class="sm">${esc(R.j)} niveau ${R.l}</p><div class="ing">${R.g.filter(g => db.I[g[0]]).map(g => `<button class="cr" data-kit="${g[0]}">${slot(db.I[g[0]].g, g[1], 's')}<span class="grow"><span class="cut blk">${esc(db.I[g[0]].n)}</span><span class="sm mut cut blk">${esc(srcOf(p, g[0]))}</span></span></button>`).join('')}</div>` : `<p class="sm">${esc(srcOf(p, i))}</p>`}${z && db.S[z] ? `<div class="row"><span class="grow sm mut">${where(db.S[z].p)}</span>${pos(db.S[z].p)}</div>` : ''}</section>
  ${used.length ? `<section>${band('Sert à fabriquer', `<span class="num">${used.length}</span>`)}<div class="ql">${used.slice(0, 8).map(x => `<button class="cr" data-kit="${x}">${slot(db.I[x].g, 0, 's')}<span class="grow cut">${esc(db.I[x].n)}</span><span class="sm mut">${esc(db.R[x].j)} ${db.R[x].l}</span></button>`).join('')}</div></section>` : ''}
  <div class="row" style="margin-top:12px"><button class="btn s" data-price0="${i}">Calculer le gain à la vente</button></div>`;
}
function closeSheet() { sheetId = null; sheet(); }

// --- cadre ---------------------------------------------------------------------------------------
const VIEWS = { home: ['Accueil', () => home(), 'ui/guide'], zones: ['Zones', () => zonesView(), 'ui/quest'], dofus: ['Dofus', dofus, 'ui/dofus'], stuff: ['Stuff', () => stuffView(), 'ui/equipments'], klass: ['Ma classe', () => klass(), 'ui/spells'], jobs: ['Métiers', () => jobsView(), 'ui/job'], kamas: ['Kamas', () => kamas(), 'ui/ogrines'], map: ['Carte', world, 'ui/map'], guides: ['Guides', () => guides(), 'ui/encyclopedia'], settings: ['Réglages', settings, 'ui/characteristic'] };
const place = () => view + dofusId + ui.dt + ui.zone + ui.page; // même endroit : on garde la position de lecture
function render() {
  if (!S.profiles.length) return;
  const p = me(), old = $('main'), top = old && old.dataset.v === place() ? old.scrollTop : 0, foc = document.activeElement && document.activeElement.id, car = ['search', 'gq', 'dq', 'kq'].includes(foc) ? document.activeElement.selectionStart : null;
  const w = { off: ['', 'Suivi automatique coupé'], wait: ['wait', 'En attente de Dofus'], on: ['on', 'Suit ta partie'], blank: ['wait', 'Fenêtre du jeu illisible : passe Dofus en mode fenêtré'] }[S.settings.auto ? watch.state : 'off'];
  const span = E.levelSpan(p.level), xp = span === Infinity ? 1 : Math.max(0, (p.xp || 0) - db.xp[p.level]) / span; jobs = [];
  $('#ttl').innerHTML = `${im(VIEWS[view][2])}${VIEWS[view][0]}`;
  $('#app').innerHTML = `<nav><div class="who">${p.breed ? `<div class="god" data-im="cls/bgSelect_${p.breed}"></div>` : ''}<button class="head" data-edit="${p.id}" title="Modifier le personnage">${im(headIm(p))}</button>
    <select id="who" aria-label="Personnage">${S.profiles.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name || 'Mon personnage')}</option>`).join('')}<option value="+">Ajouter un personnage…</option></select>
    <div class="lvl"><button class="step" data-lv="-1" aria-label="Niveau moins">−</button><span>Niv.</span><input class="num" id="level" type="number" min="1" max="200" value="${p.level}" aria-label="Niveau"><button class="step" data-lv="1" aria-label="Niveau plus">+</button></div><div class="cls">${esc(breedName(p.breed))}</div>${gauge(xp)}</div>
    ${Object.entries(VIEWS).map(([k, v]) => `<button class="nav ${view === k ? 'on' : ''}" data-view="${k}">${im(v[2])}<span>${v[0]}</span></button>`).join('')}
    <div class="foot">${updateInfo ? `<button class="btn pri" data-act="install">Installer la ${esc(updateInfo.version)}</button>` : ''}<button class="eye" data-view="settings"><span class="dot ${w[0]}"></span><span>${w[1]}</span></button></div></nav><main data-v="${place()}" class="v-${view}">${VIEWS[view][1]()}</main>`;
  mountMaps($('#app')); $('main').scrollTop = top; if (foc && $('#' + foc)) { $('#' + foc).focus(); if (car !== null) $('#' + foc).setSelectionRange(car, car); }
  Icons.scan($('#bar')); Icons.scan($('#app')); sheet();
}

// --- fenêtres de dialogue --------------------------------------------------------------------------
async function editProfile(p, first) {
  const isNew = !p; p = p || blank({});
  if (isNew) { try { const w = await api.windowInfo(); const t = w.game && Engine.who(db, w.title); if (t && !S.profiles.some(x => x.name.toLowerCase() === t.name.toLowerCase())) { p.name = t.name; p.breed = t.breed; } } catch {} }
  const done = new Set(Object.keys(p.done).map(Number)); const series = [[1378, 'Incarnam : quêtes principales'], [1678, 'Astrub : quêtes principales'], [1036, '« Mais où sont les Dofus ? »']].filter(a => db.A[a[0]] && isNew);
  $('#modal').innerHTML = `<form class="dlg"><h1>${first ? 'Bienvenue dans ' + APP : isNew ? 'Nouveau personnage' : 'Modifier le personnage'}</h1><p class="mut">${first ? 'Les conseils partent de là, tout reste modifiable.' : ''}</p><div class="form">
    <div class="f"><label for="f1">Nom en jeu</label><input type="text" id="f1" maxlength="30" value="${esc(p.name)}"></div><div class="f"><label for="f2">Classe</label><select id="f2"><option value="0">Choisir</option>${db.breeds.map(b => `<option value="${b.id}" ${b.id === p.breed ? 'selected' : ''}>${esc(b.n)}</option>`).join('')}</select></div>
    <div class="f"><label for="f3">Niveau</label><input type="number" id="f3" min="1" max="200" value="${p.level}"></div><div class="f"><label for="f4">Alignement</label><select id="f4">${['Neutre', 'Bonta', 'Brâkmar'].map((t, i) => `<option value="${i}" ${p.side === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="f"><label for="f6">Apparence</label><select id="f6"><option value="0">Homme</option><option value="1" ${p.sex ? 'selected' : ''}>Femme</option></select></div><label class="chk"><input type="checkbox" id="f5" ${p.sub ? 'checked' : ''}><span>Compte abonné</span></label>
    ${series.length ? `<div class="full"><h3 style="margin-bottom:4px">Déjà terminé</h3>${series.map(a => `<label class="chk"><input type="checkbox" data-ser="${a[0]}"><span>${a[1]}</span></label>`).join('')}<p class="sm mut">Pour le reste, « Analyser mon perso » lit ton journal de quêtes.</p></div>` : ''}</div>
    <div class="row"><span class="grow"></span><button type="button" class="btn ghost" data-act="${first ? 'welcome' : 'cancel'}">${first ? 'Retour' : 'Annuler'}</button><button class="btn pri">${first ? 'Commencer' : 'Enregistrer'}</button></div></form>`;
  $('#f1').focus();
  $('#modal form').onsubmit = e => {
    e.preventDefault(); p.name = $('#f1').value.trim(); p.breed = +$('#f2').value; p.side = +$('#f4').value; p.sub = $('#f5').checked; p.sex = +$('#f6').value;
    if (isNew) S.profiles.push(p); S.current = p.id; if (isNew || +$('#f3').value !== p.level) setLevel(+$('#f3').value);
    document.querySelectorAll('[data-ser]:checked').forEach(c => E.achQuests(p, +c.dataset.ser).forEach(i => E.closure(p, i).forEach(q => { if (!E.questImpossible(p, q)) p.done[q] = 1; })));
    if (isNew) p.aims = defaultAims(p); $('#modal').innerHTML = ''; view = 'home'; save(); refresh(); idle(); render();
  };
}

// --- analyse du personnage dans la fenêtre du jeu ----------------------------------------
const idle = () => { watch.state = S.settings.auto ? 'wait' : 'off'; api.scanMode(S.settings.auto ? 'chat' : 'title'); };
function byName(t) { return S.profiles.find(p => p.name && p.name.toLowerCase() === t.name.toLowerCase()); }
function adopt(t) { // profil du personnage connecté, créé au besoin
  let p = byName(t); if (!p && S.profiles.length === 1 && !S.profiles[0].name) { p = S.profiles[0]; p.name = t.name; p.breed = t.breed; }
  if (!p) { p = blank({ name: t.name, breed: t.breed, xp: db.xp[1], auto: 1 }); p.aims = defaultAims(p); S.profiles.push(p); } if (!p.breed) p.breed = t.breed; S.current = p.id; save(); refresh(); return p;
}
function welcome() {
  scan = null; const first = !S.profiles.length; const p = me();
  $('#modal').innerHTML = `<div class="dlg wel"><div class="god" data-im="${p && p.breed ? `cls/LevelUp${p.breed}` : 'cls/LevelUp8'}"></div><h1>${first ? 'Bienvenue dans ' + APP : 'Analyser mon perso'}</h1><p>${APP} lit ton personnage dans la fenêtre de Dofus. Tu n’as rien à recopier.</p>
    <div class="steps">${[['ui/character', 'Nom et classe', 'Dès que Dofus est ouvert'], ['ui/characteristic', 'Niveau', 'Ouvre ton profil un instant'], ['ui/quest', 'Quêtes', 'Fais défiler ton journal']].map(x => `<div>${im(x[0])}<b>${x[1]}</b><span class="sm mut">${x[2]}</span></div>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="keep" checked><span>Continuer à suivre ma progression pendant que je joue</span></label>
    <p class="sm mut">${APP} regarde seulement l’image de la fenêtre, ne touche pas au jeu et n’envoie rien. Ankama n’autorise officiellement aucun logiciel tiers : tu l’utilises en connaissance de cause.</p>
    <div class="row" style="margin-top:16px"><button class="btn ghost" data-act="manual">${first ? 'Saisir à la main' : 'Modifier à la main'}</button><span class="grow"></span>${first ? '' : '<button class="btn" data-act="cancel">Annuler</button>'}<button class="btn pri" data-act="scan-go">Lancer l’analyse</button></div></div>`; Icons.scan($('#modal'));
}
function startScan() { S.settings.auto = $('#keep') ? $('#keep').checked : S.settings.auto; scan = { who: null, level: 0, act: new Map(), fin: new Map(), btn: false, tab: 'act', total: 0, seg: new Set(), last: new Set(), msg: 'Ouvre Dofus et connecte ton personnage.' }; api.save(S); drawScan(); api.scanMode('import'); }
function drawScan() {
  const c = scan, p = c.who && byName(c.who), nQ = c.act.size + c.fin.size; const of = k => [...c[k].values()].map(f => ({ ...f, k })).reverse(); const l = c.tab === 'fin' ? [...of('fin'), ...of('act')] : [...of('act'), ...of('fin')];
  const st = (ok, on, img, t, d) => `<div class="sst ${ok ? 'ok' : on ? 'on' : ''}"><span class="n">${ok ? mi('checkboxActive') : im(img)}</span><div class="grow"><b>${t}</b><p class="sm mut">${d}</p></div></div>`;
  const old = $('#modal .rl'), top = old ? old.scrollTop : 0;
  $('#modal').innerHTML = `<div class="dlg wide"><h1>Analyse en cours</h1><p class="live"><span class="dot ${c.see ? 'on' : 'wait'}"></span>${c.msg}</p>
    ${st(!!c.who, true, 'ui/character', c.who ? `${esc(c.who.name)}, ${esc(breedName(c.who.breed))}` : 'Ton personnage', c.who ? 'Reconnu grâce à la fenêtre du jeu.' : 'Ouvre Dofus et entre en jeu.')}
    ${st(!!c.level, !!c.who, 'ui/characteristic', c.level ? `Niveau ${c.level}` : 'Ton niveau', c.level ? 'Lu dans ton profil.' : 'Ouvre « Mon profil » dans le jeu et laisse la fenêtre affichée deux secondes.')}
    ${st(false, !!c.who, 'ui/quest', nQ ? `${pl(c.fin.size, 'terminée')}${c.total ? ` sur ${c.total}` : ''}, ${c.act.size} en cours` : 'Tes quêtes', c.btn ? (c.tab === 'act' ? 'Clique sur « Voir les quêtes terminées » en bas du journal, puis fais défiler doucement.' : 'Fais défiler doucement jusqu’en bas : les prérequis sont déduits tout seuls.') : 'Ouvre ton journal de quêtes et fais défiler les quêtes en cours.')}
    ${c.total ? gauge(c.fin.size / c.total) : ''}
    <div class="row" style="margin:12px 0 6px"><span class="sm mut">Je montre les quêtes</span><span class="seg">${[['act', 'En cours'], ['fin', 'Terminées']].map(([k, t]) => `<button data-stab="${k}" class="${c.tab === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>
    <div class="rl">${l.map(f => `<div class="row">${thumb(f.id)}<span class="grow cut">${esc(db.Q[f.id].n)}</span><button class="tag ${f.k === 'fin' ? 'ok' : 'act'}" data-flip="${f.id}" title="Changer">${f.k === 'fin' ? 'Terminée' : 'En cours'}</button><button class="x" data-unread="${f.id}" aria-label="Retirer">${mi('cross')}</button></div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn ghost" data-act="cancel">Annuler</button><span class="grow"></span><button class="btn pri" data-act="scan-ok" ${p || c.level || nQ ? '' : 'disabled'}>Terminer</button></div></div>`; Icons.scan($('#modal')); if ($('#modal .rl')) $('#modal .rl').scrollTop = top;
}
function readScan(r) {
  const c = scan, b4 = JSON.stringify([c.msg, c.level, c.tab, c.total, c.act.size, c.fin.size, c.who]); c.see = !!(r.ok && r.game && !r.hidden && !r.blank);
  c.msg = !r.ok ? esc(r.error || 'Lecture impossible') : !r.game ? 'J’attends la fenêtre de Dofus.' : r.hidden ? 'La fenêtre de Dofus est réduite : affiche-la.' : r.blank ? 'Image noire : passe Dofus en mode fenêtré.' : 'Je vois Dofus.';
  const t = r.title && Engine.who(db, r.title); if (t && (!c.who || c.who.name !== t.name)) { if (c.who) { c.level = 0; c.act.clear(); c.fin.clear(); c.btn = c.hand = false; c.tab = 'act'; c.total = 0; } c.who = t; adopt(t); }
  const L = r.lines || [], p = c.who && byName(c.who);
  if (p && L.length) {
    const lv = Engine.readLevel(L, c.who.name, breedName(c.who.breed)); if (lv) c.level = lv;
    const b = L.map(l => /voir les qu\S{1,3}tes termin\S{1,4}\s*\(?\s*([\dOoIl| .]+)?/i.exec(l)).find(Boolean); if (b) { c.btn = true; if (!c.hand) c.tab = 'act'; const n = parseInt((b[1] || '').replace(/[oO]/g, '0').replace(/[Il|]/g, '1').replace(/\D/g, ''), 10); if (n) c.total = n; }
    const hits = []; for (const l of L) { if (/^\W{0,2}\d{1,2}[:.]\d{2}/.test(l)) continue; const m = M.find(l.replace(/^\W+|\s*\(?niv\S*\s*\d+\)?\s*$/gi, '')); if (m && m.d <= 2) hits.push(m); }
    if (hits.length && c.btn && !b && !c.hand && c.tab === 'act' && hits.some(m => !m.ids.some(i => c.act.has(i)))) c.tab = 'fin'; // le bouton a disparu : la liste affichée est celle des terminées
    // Liste affichée = suite de lectures qui se recouvrent. Si une quête y est le prérequis d'une autre, c'est la liste des terminées, même si le bouton n'a pas été lu.
    if (hits.length) {
      const ids = hits.map(m => m.ids.find(i => c.act.has(i) || c.fin.has(i)) || Engine.choose(E, p, m.ids, 'new')); if (!ids.some(i => c.last.has(i))) c.seg = new Set(); c.last = new Set(ids); for (const i of ids) c.seg.add(i);
      if (!b && !c.hand && c.tab === 'act' && E.surelyDone({ ...p, level: c.level || p.level }, [...c.seg]).length) { c.tab = 'fin'; for (const i of c.seg) if (c.act.has(i)) { c.act.delete(i); c.fin.set(i, { id: i }); } }
    }
    for (const m of hits) { const was = m.ids.find(i => c.fin.has(i)); if (was && b && !c.hand) { c.fin.delete(was); c.act.set(was, { id: was }); } if (m.ids.some(i => c.act.has(i) || c.fin.has(i))) continue; const id = Engine.choose(E, p, m.ids, c.tab === 'fin' ? 'done' : 'new'); if (!(c.tab === 'fin' ? c.fin : c.act).has(id)) (c.tab === 'fin' ? c.fin : c.act).set(id, { id }); }
  }
  if (b4 !== JSON.stringify([c.msg, c.level, c.tab, c.total, c.act.size, c.fin.size, c.who])) drawScan();
}
function endScan(ok) {
  const c = scan; scan = null; $('#modal').innerHTML = ''; if (!c) return idle(); const p = c.who ? byName(c.who) : me(); if (!p) { idle(); return welcome(); } if (!ok) { idle(); return render(); }
  const snap = JSON.stringify(p); let n = 0; if (c.level) setLevel(c.level); for (const i of E.surelyDone(p, [...c.act.keys()])) { c.act.delete(i); c.fin.set(i, { id: i }); } delete p.redo; for (const i of c.fin.keys()) for (const q of E.closure(p, i)) if (!c.act.has(q)) { if (!p.done[q]) n++; p.done[q] = 1; delete p.active[q]; }
  for (const i of c.act.keys()) { for (const q of E.closure(p, i)) if (q !== i && !c.act.has(q)) { if (!p.done[q]) n++; p.done[q] = 1; delete p.active[q]; } delete p.done[i]; p.active[i] = 1; } if (!p.follow || p.done[p.follow]) p.follow = [...c.act.keys()][0] || null;
  if (c.level || n || c.act.size) p.read = Date.now(); if (p.auto && c.level) { p.aims = defaultAims(p); delete p.auto; }
  view = 'home'; save(); refresh(); idle(); render(); toast(`${p.name} : niveau ${p.level}, ${pl(n, 'quête cochée', 'quêtes cochées')}, prérequis compris.`, 'Annuler', () => { S.profiles[S.profiles.findIndex(x => x.id === p.id)] = JSON.parse(snap); save(); refresh(); render(); });
}

// --- lecture de l'écran ----------------------------------------------------------------------------
function onScan(r) {
  if (r.mode === 'import') { if (scan) readScan(r); return; }
  const st = r.mode === 'title' ? 'off' : !r.ok || !r.game || r.hidden ? 'wait' : r.blank ? 'blank' : 'on'; const ch = st !== watch.state; watch.state = st;
  if (r.title && r.title !== watch.title) {
    watch.title = r.title; const t = Engine.who(db, r.title);
    if (t && !$('#modal').firstChild) { const k = byName(t); if (!k) { adopt(t); render(); toast(`${t.name} ajouté.`, 'Analyser', welcome); } else if (k.id !== S.current) { S.current = k.id; save(); refresh(); render(); toast(`Personnage : ${k.name}`); } }
  }
  const t = Engine.who(db, watch.title), p = me(); const mine = p && (!t || !p.name || p.name.toLowerCase() === t.name.toLowerCase());
  if (r.lines && mine) {
    const lv = p.name && Engine.readLevel(r.lines, p.name, breedName(p.breed)); // deux lectures identiques avant de changer le niveau
    if (lv && lv !== p.level && lv === watch.lv) { setLevel(lv); save(); refresh(); render(); toast(`Niveau ${lv}`); } if (lv) watch.lv = lv;
    const kg = chatKamas(p, r.lines); if (kg) { save(); if (view === 'kamas' && !$('#modal').firstChild && !/INPUT|SELECT/.test((document.activeElement || {}).tagName)) render(); }
    for (const e of M.chat(r.lines)) {
      const id = Engine.choose(E, p, e.ids, e.kind); const k = `${p.id}|${e.kind}|${id}`; if (seen.has(k)) continue; seen.add(k);
      if (e.kind === 'done') { if (!p.done[id]) finish([id], 'one'); }
      else if (!p.done[id] && !p.active[id]) { p.active[id] = 1; if (!p.follow || p.done[p.follow]) p.follow = id; save(); refresh(); render(); toast(`Quête en cours : ${db.Q[id].n}`); }
    }
  }
  if (ch) render();
}

// --- événements ---------------------------------------------------------------------------------------
async function act(a) {
  const p = me();
  if (a === 'more') { ui.more += 12; render(); }
  else if (a === 'zones') { ui.zone = 0; view = 'zones'; closeSheet(); render(); }
  else if (a === 'zall') { ui.zall = true; render(); }
  else if (a === 'glreset') { ui.gl = 0; render(); }
  else if (a === 'renew') { const b4 = JSON.stringify(p.k); renew(); save(); render(); toast('Abonnement renouvelé d’un mois.', 'Annuler', () => { p.k = JSON.parse(b4); save(); render(); }); }
  else if (a === 'back') { dofusId = null; render(); }
  else if (a === 'close') closeSheet();
  else if (a === 'scan' || a === 'welcome') welcome();
  else if (a === 'manual') { if (S.profiles.length) editProfile(me()); else editProfile(null, true); }
  else if (a === 'scan-go') startScan();
  else if (a === 'scan-ok') endScan(true);
  else if (a === 'cancel') { if (scan) endScan(false); else $('#modal').innerHTML = ''; }
  else if (a === 'new') editProfile(null);
  else if (a === 'pick') { const r = await api.pickGame(); if (r.error) toast(r.error); else if (r.dir) location.reload(); }
  else if (a === 'update') { toast('Recherche…'); const r = await api.checkUpdate(); if (r && r.version) { updateInfo = r; render(); } else toast(r && r.error ? r.error : APP + ' est à jour.'); }
  else if (a === 'install') { toast('Téléchargement de la mise à jour…'); const r = await api.installUpdate(); if (r && r.error) toast(r.error); }
}
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !db) return; const d = t.dataset, p = me();
  if (t.dataset.i !== undefined && t.closest('.pins')) { const pin = maps.world && maps.world.el.contains(t) && maps.world.pins[t.dataset.i]; if (pin && pin.many) { ui.cell = `${pin.x},${pin.y}`; render(); if (pin.all.length === 1 && pin.q) { sheetId = pin.q; sheet(); } return; } }
  if (d.layer) { ui.layer = d.layer; ui.cell = ''; return render(); }
  if (d.kit && view !== 'kamas') { const i = +d.kit; return openSheet(ST && ST.E[i] ? 'e' + i : 'i' + i); }
  if (d.price0) { ui.kit = +d.price0; ui.kq = ''; view = 'kamas'; closeSheet(); render(); $('#book').scrollIntoView({ block: 'nearest' }); return; }
  if (d.kit) { ui.kit = +d.kit; ui.kq = ''; render(); const b = $('#book'); if (b) b.scrollIntoView({ block: 'nearest' }); return; }
  if (d.goal) { if (d.goal === 'free') { if (p.mine && p.mine.length) p.aims = p.mine; } else if (p.goal === 'free') p.mine = p.aims.slice(); p.goal = d.goal; save(); refresh(); return render(); }
  if (d.zone) { ui.zone = +d.zone; ui.zall = false; view = 'zones'; closeSheet(); return render(); }
  if (d.gl && view !== 'stuff') { ui.gl = +d.gl; view = 'stuff'; return render(); }
  if (zoneClick(d) || stuffClick(d)) return;
  if (d.dt) { ui.dt = d.dt; view = 'dofus'; dofusId = null; return render(); }
  if (d.job) { ui.job = +d.job; view = 'jobs'; return render(); }
  if (d.sf) { ui.sf = d.sf; return render(); }
  if (d.page !== undefined) { ui.page = +d.page; view = 'guides'; closeSheet(); return render(); }
  if (d.cell !== undefined) { ui.cell = d.cell; return render(); }
  if (d.mw) { const [a, b] = d.mw.split(':'); mapW[a] = +b; return render(); }
  if (d.way) { ui.way = d.way; return render(); }
  if (d.item) { ui.item = +d.item; ui.dt = 'prep'; view = 'dofus'; dofusId = null; return render(); }
  if (d.stab) { scan.tab = d.stab; scan.hand = true; return drawScan(); }
  if (d.flip) { const i = +d.flip, a = scan.act.has(i) ? scan.act : scan.fin, b = a === scan.act ? scan.fin : scan.act; b.set(i, a.get(i)); a.delete(i); return drawScan(); }
  if (d.unread) { scan.act.delete(+d.unread); scan.fin.delete(+d.unread); return drawScan(); }
  if (d.go) { const [x, y] = d.go.split(','); return copyPos(x, y); }
  if (d.act) return act(d.act);
  if (d.obj) return tickObj(+d.obj, +d.of);
  if (d.done) return finish([+d.done]);
  if (d.reopen) return reopen(+d.reopen);
  if (d.follow) return follow(+d.follow);
  if (d.drop) { delete p.active[d.drop]; if (p.follow === +d.drop) p.follow = null; save(); refresh(); return render(); }
  if (d.skip) { p.skip[d.skip] = 1; save(); render(); return toast('Mise de côté.', 'Annuler', () => { delete p.skip[d.skip]; save(); render(); }); }
  if (d.q) { sheetId = +d.q; return sheet(); }
  if (d.view) { view = d.view; dofusId = null; ui.more = 0; ui.zone = 0; ui.page = 0; ui.gl = 0; if (view === 'dofus') { ui.dt = 'goal'; ui.show = 'open'; } closeSheet(); return render(); }
  if (d.dofus) { view = 'dofus'; dofusId = +d.dofus; ui.show = 'open'; closeSheet(); return render(); }
  if (d.sort) { ui.sort = d.sort; return render(); }
  if (d.show) { ui.show = d.show; ui.more = 0; return render(); }
  if (d.lv) { setLevel(p.level + +d.lv); save(); refresh(); return render(); }
  if (d.aim) { const i = +d.aim; p.goal = 'free'; p.aims = p.aims.includes(i) ? p.aims.filter(x => x !== i) : [...p.aims, i]; save(); refresh(); return render(); }
  if (d.own) { const i = +d.own; if (p.dofus[i]) delete p.dofus[i]; else { p.dofus[i] = 1; p.aims = p.aims.filter(x => x !== i); } save(); refresh(); return render(); }
  if (d.aobj) { if (p.obj[d.aobj]) delete p.obj[d.aobj]; else p.obj[d.aobj] = 1; save(); refresh(); return render(); }
  if (d.edit) return editProfile(S.profiles.find(x => x.id === d.edit));
  if (d.del) { const x = S.profiles.find(y => y.id === d.del); S.profiles = S.profiles.filter(y => y !== x); if (S.current === x.id) S.current = S.profiles[0].id; save(); refresh(); render(); toast(`${x.name || 'Personnage'} supprimé.`, 'Annuler', () => { S.profiles.push(x); save(); render(); }); }
});
// Redessine après le passage au champ suivant, ou après la fin du clic, pour ne perdre ni l'un ni l'autre.
let ptr = false, late = false; const renderSoon = () => { late = true; setTimeout(flush); }; const flush = () => { if (ptr || !late) return; late = false; const d = (document.activeElement || {}).dataset || {}, k = ['price', 'k', 'jl'].find(x => d[x]); render(); const f = k && $(`input[data-${k}="${d[k]}"]`); if (f) { f.focus(); if (f.type === 'text') f.select(); } };
document.addEventListener('pointerdown', () => { ptr = true; }, true); for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { ptr = false; if (late) setTimeout(flush); }, true);
document.addEventListener('change', e => {
  let kc; const t = e.target, p = db && me(); if (!p) return;
  if (t.id === 'who') { if (t.value === '+') { t.value = p.id; return editProfile(null); } S.current = t.value; dofusId = null; closeSheet(); }
  else if (t.id === 'level') setLevel(+t.value);
  else if (t.id === 'glevel') { ui.gl = Math.max(1, Math.min(200, +t.value || p.level)); }
  else if (t.dataset.gown) return own(t.dataset.gown);
  else if (t.id === 'world') { ui.world = +t.value; ui.cell = ''; }
  else if (t.id === 'horizon') ui.horizon = Math.max(1, Math.min(200, +t.value || 1));
  else if (t.id === 'auto') { S.settings.auto = t.checked; api.save(S); idle(); }
  else if (t.id === 'zone') { S.settings.zone = t.checked ? 'all' : 'chat'; }
  else if ((kc = kamasChange(t, p))) { if (kc !== 'keep') { save(); refresh(); renderSoon(); } return; }
  else if (t.dataset.bag) { const n = Math.max(0, +t.value | 0); if (n) p.bag[t.dataset.bag] = n; else delete p.bag[t.dataset.bag]; }
  else return;
  save(); refresh(); render();
});
let sT = null;
document.addEventListener('input', e => { if (e.target.id === 'search') { ui.q = e.target.value; ui.more = 0; clearTimeout(sT); sT = setTimeout(render, 120); } else if (e.target.id === 'gq') { ui.gq = e.target.value; $('#ghits').innerHTML = ghits(); Icons.scan($('#ghits')); } else if (e.target.id === 'dq') { ui.dq = e.target.value; $('#dhits').innerHTML = guideHits(); Icons.scan($('#dhits')); } else if (e.target.id === 'kq') { ui.kq = e.target.value; $('#khits').innerHTML = khits(); Icons.scan($('#khits')); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#modal').firstChild) { if (S.profiles.length || scan) act('cancel'); } else if (sheetId) closeSheet(); } });

// Une autre application installée sur ce PC a noté du nouveau sur un personnage.
function shared(l) { for (const x of l) { const i = S.profiles.findIndex(p => p.name && p.name.toLowerCase() === x.name.toLowerCase()); if (i < 0) S.profiles.push(blank(x)); else Object.assign(S.profiles[i], x, x.follow === undefined ? { follow: null } : {}); } if (l.length && me()) { refresh(); if (!$('#modal').firstChild) renderSoon(); } }

(async () => {
  const load = t => { $('#app').innerHTML = `<div class="load"><h1>${APP}</h1><p class="mut">${esc(t)}</p></div>`; };
  load('Ouverture…'); api.onProgress(load); api.onToast(t => toast(t));
  const b = await api.boot(); S = b.state; appV = b.app; gameDir = b.dir;
  if (b.error) { $('#app').innerHTML = `<div class="load"><h1>Dofus est introuvable</h1><p class="mut">${esc(b.error)} ${APP} lit tout directement dans le jeu installé.</p><button class="btn pri" id="pick">Choisir le dossier de Dofus</button></div>`; $('#pick').onclick = async () => { const r = await api.pickGame(); if (r.error) toast(r.error); else if (r.dir) location.reload(); }; return; }
  db = b.db; E = Engine.create(db); M = Engine.matcher(db);
  api.onScan(onScan); api.onShared(shared); api.onUpdate(u => { updateInfo = u; if (S.profiles.length) render(); });
  try { const f = await api.fonts(); await Promise.all(Object.entries(f).map(async ([n, d]) => { const [fam, w] = n.split('-'); const ff = new FontFace(fam, Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer, { weight: { Regular: '400', Medium: '500', SemiBold: '600', Bold: '700' }[w] }); document.fonts.add(await ff.load()); })); } catch {}
  if (!S.profiles.length) { $('#app').innerHTML = '<div class="load"></div>'; return welcome(); }
  S.profiles = S.profiles.map(p => (p.id ? p : blank(p))); if (!me()) S.current = S.profiles[0].id;
  S.profiles.forEach(repair); save(); refresh(); idle(); render();
})();
