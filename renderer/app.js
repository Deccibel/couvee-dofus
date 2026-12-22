'use strict';
/* global Engine, Icons, api */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Math.round(n).toLocaleString('fr-FR');
const pl = (n, s, p) => `${nf(n)} ${n > 1 ? (p || s + 's') : s}`;
let db, E, S, M, plans = [], view = 'now', mini = false, sheetId = null, dofusId = null;
let ui = { sort: 'mix', cat: '', q: '', show: 'open', horizon: 0, more: 0 };
let watch = { state: 'off', title: '' }, seen = new Set(), found = new Map(), updateInfo = null;

const me = () => S.profiles.find(p => p.id === S.current) || S.profiles[0];
const blank = o => ({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '', breed: 0, level: 1, side: 0, align: 0, sub: true, done: {}, active: {}, obj: {}, ach: {}, dofus: {}, aims: [], bag: {}, skip: {}, follow: null, ...o });
const catName = id => (db.cats.find(c => c.id === id) || {}).n || '';
const breedName = id => (db.breeds.find(b => b.id === id) || {}).n || '';
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => api.save(S), 250); }

function defaultAims(p) { // les prochains Dofus à portée de niveau
  return db.P.filter(d => !d.ev && !p.dofus[d.id] && d.st.length).filter(d => d.L >= p.level).sort((a, b) => a.L - b.L).slice(0, 3).map(d => d.id);
}
function refresh() {
  const p = me(); if (!p) return;
  plans = p.aims.filter(i => !p.dofus[i]).map(i => E.plan(p, i));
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
  if (p.follow && p.done[p.follow]) { p.follow = null; }
  save(); refresh(); render();
  const undo = () => { const i = S.profiles.findIndex(x => x.id === p.id); S.profiles[i] = JSON.parse(snap); save(); refresh(); render(); };
  const up = p.level > before ? ` Tu dois être niveau ${p.level}.` : '';
  toast(n > 1 ? `${db.Q[main].n} terminée, avec ${pl(n - 1, 'quête')} obligatoire${n > 2 ? 's' : ''} avant.${up}` : `${db.Q[main].n} terminée.${up}`, 'Annuler', undo);
}
function reopen(id) { const p = me(); delete p.done[id]; save(); refresh(); render(); }
function follow(id) { const p = me(); p.follow = id; if (!p.done[id]) p.active[id] = 1; save(); refresh(); view = 'now'; closeSheet(); render(); $('main').scrollTop = 0; }
function tickObj(id, qid) {
  const p = me(); if (p.obj[id]) delete p.obj[id]; else p.obj[id] = 1;
  if (!p.done[qid]) p.active[qid] = 1;
  const all = db.Q[qid].s.flatMap(s => s.o); if (all.length && all.every(o => p.obj[o.id])) return finish([qid]);
  save(); refresh(); render();
}
function copyPos(x, y) { api.copy(`/travel ${x},${y}`); toast(`/travel ${x},${y} copié : colle-le dans le chat du jeu.`); }

// --- morceaux -------------------------------------------------------------------
const ic = (g, c = '') => `<img data-ic="${g}" alt="" class="${c}" draggable="false">`;
const pos = p => p ? `<button class="pos" data-go="${p.x},${p.y}" title="Copier /travel ${p.x},${p.y}${p.zp ? `&#10;Zaap le plus proche : ${esc(p.zp[0])} [${p.zp[1]},${p.zp[2]}]` : ''}">${p.x}, ${p.y}</button>` : '';
const where = p => p ? esc(p.z || '') + (p.zp ? ` <span class="dim">· zaap ${esc(p.zp[0])}</span>` : '') : '';
const eggs = l => l && l.length ? `<span class="eggs" title="Utile pour : ${esc(l.map(i => db.P.find(p => p.id === i).n).join(', '))}">${l.slice(0, 4).map(i => ic(db.P.find(p => p.id === i).g)).join('')}</span>` : '';
const LABEL = { done: ['Terminée', ''], active: ['En cours', 'act'], ready: ['Disponible', 'go'], level: ['Niveau trop bas', ''], locked: ['Prérequis', ''], never: ['Pas pour toi', 'no'] };
const useOf = id => plans.filter(p => p.quests.includes(id)).map(p => p.P.id);
function qrow(id, x = {}) {
  const p = me(), q = db.Q[id], s = E.status(p, id), r = x.xp !== undefined ? x : E.questReward(p, id), span = E.levelSpan(p.level);
  const pct = span === Infinity || s === 'done' ? '' : r.xp / span >= .01 ? `<span class="dim"> · ${Math.round(r.xp / span * 100)} % du niveau</span>` : '';
  return `<button class="q ${s}" data-q="${id}"><span class="lv">${q.l}</span><span class="grow"><span class="nm">${esc(q.n)}</span> ${eggs(useOf(id))}
    <span class="sm mut cut" style="display:block">${esc(catName(q.c))}${q.dj ? ' · donjon' : ''}${q.gp ? ' · en groupe' : ''}${x.unlocks > 1 ? ` · ouvre ${x.unlocks} quêtes` : ''}</span></span>
    <span class="rt">${s === 'done' ? '✓' : `<span class="xp">${nf(r.xp)} XP</span>${pct}`}<br>${x.xp === undefined || s === 'active' ? `<span class="tag ${LABEL[s][1]}">${LABEL[s][0]}</span>` : ''}</span></button>`;
}
function objs(id, only) {
  const p = me(), q = db.Q[id]; let cur = false;
  return q.s.map((s, i) => {
    const l = s.o.map(o => {
      const ok = !!p.obj[o.id] || !!p.done[id]; const c = !ok && !cur; if (c) cur = true;
      const m = o.mo && db.M[o.mo]; const boss = m && m.dj ? `<br><span class="sm mut">Donjon : ${esc(db.D[m.dj[0]].n)} (niv. ${db.D[m.dj[0]].l})</span>` : m && m.z ? `<br><span class="sm mut">${esc(m.z.join(', '))}${m.l ? ` · niv. ${m.l[0]}${m.l[1] !== m.l[0] ? '–' + m.l[1] : ''}` : ''}</span>` : '';
      return `<div class="obj ${ok ? 'ok' : ''} ${c ? 'cur' : ''}"><button class="box ${ok ? 'on' : ''}" data-obj="${o.id}" data-of="${id}" aria-label="Cocher l'objectif">${ok ? '✓' : ''}</button><span class="t">${esc(o.n)}${boss}${c && o.p && o.p.z ? `<br><span class="sm mut">${where(o.p)}</span>` : ''}</span>${pos(o.p)}</div>`;
    }).join('');
    return (q.s.length > 1 ? `<h3 style="margin:${i ? 16 : 4}px 0 4px">${i + 1}. ${esc(s.n)}</h3>` : '') + (only ? '' : s.d ? `<p class="mut sm txt" style="margin-bottom:6px">${esc(s.d)}</p>` : '') + l;
  }).join('');
}

// --- écran « Maintenant » ----------------------------------------------------------
function almanax() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' })); const k = `${d.getDate()}/${d.getMonth() + 1}`; const a = db.X[k + '/' + d.getFullYear()] || db.X[k]; if (!a) return '';
  return `<div><h2>Almanax du jour</h2><p><b>${esc(a.n)}</b></p><p class="sm mut">${esc(a.d)}</p>${a.it ? `<div class="it" style="margin-top:6px">${ic(db.I[a.it].g)}<span>${a.q} × ${esc(db.I[a.it].n)}<br><span class="sm mut">Offrande à ${esc(a.npc)}</span></span></div>` : ''}</div>`;
}
function now() {
  const p = me(), sug = E.suggest(p, plans, { sort: ui.sort });
  const act = Object.keys(p.active).map(Number).filter(i => db.Q[i] && !p.done[i]);
  let f = p.follow && !p.done[p.follow] ? p.follow : act[0] || null; const pick = !f; if (!f && sug.length) f = sug[0].id;
  const q = f && db.Q[f], sp = q && q.sp && q.sp[0], r = q && E.questReward(p, f);
  const card = q ? `<section class="next"><div class="row wrap"><span class="tag ${pick ? 'go' : 'act'}">${pick ? 'Conseillée maintenant' : 'En cours'}</span><span class="sm mut">Niv. ${q.l} · ${esc(catName(q.c))}</span><span class="grow"></span>
      ${act.length > 1 && !pick ? `<select id="follow" class="sm">${act.map(i => `<option value="${i}" ${i === f ? 'selected' : ''}>${esc(db.Q[i].n)}</option>`).join('')}</select>` : ''}</div>
      <h2>${esc(q.n)} ${eggs(useOf(f))}</h2><p class="sm"><span class="xp">${nf(r.xp)} XP</span> · <span class="ka">${nf(r.ka)} kamas</span></p>
      ${pick && sp ? `<p style="margin:10px 0 4px">Commence auprès de <b>${esc(sp.npc)}</b> ${pos(sp.p)} <span class="mut sm">${where(sp.p)}</span></p>` : ''}
      <div style="margin:10px 0 14px">${objs(f, true)}</div>
      <div class="row wrap"><button class="btn pri" data-${pick ? 'follow' : 'done'}="${f}">${pick ? 'Suivre cette quête' : 'Quête terminée'}</button><button class="btn ghost" data-q="${f}">Détails</button>${pick ? `<button class="btn ghost" data-skip="${f}">Pas maintenant</button>` : `<button class="btn ghost" data-drop="${f}">Ne plus suivre</button>`}</div></section>` : `<div class="empty">Plus aucune quête disponible à ton niveau. Monte d'un niveau ou coche tes quêtes terminées.</div>`;
  if (mini) return `<div class="row" style="margin-bottom:10px"><b class="grow cut">${esc(p.name || 'Mon personnage')} · niv. ${p.level}</b><button class="btn s" data-act="mini">Agrandir</button></div>${card}`;
  const near = E.dungeonsFor(p); const rt = E.route(p, sug, 6, q && q.c); const n = 8 + ui.more; const dj = near.slice(0, 4);
  return `<div class="head"><div class="grow"><h1>Quoi faire maintenant</h1><p>${rt && rt.list.length > 1 ? `Enchaîne ${rt.list.length} quêtes (${esc(catName(rt.cat))}) pour environ ${nf(rt.xp)} XP${rt.to > p.level ? `, soit le niveau ${rt.to}` : ''}.` : sug.length ? `${pl(sug.length, 'quête')} à ta portée au niveau ${p.level}.` : `Niveau ${p.level}`}</p></div><button class="btn" data-act="mini" title="Petite fenêtre qui reste au-dessus du jeu">Mode compact</button></div>
  <div class="two"><div class="stack">${card}
    <section><div class="row wrap" style="margin-bottom:8px"><h2 class="grow" style="margin:0">Autres quêtes conseillées</h2><span class="seg">${[['mix', 'Équilibré'], ['xp', 'XP'], ['dofus', 'Dofus']].map(([k, t]) => `<button data-sort="${k}" class="${ui.sort === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>
    ${sug.filter(s => s.id !== f).slice(0, n).map(s => qrow(s.id, s)).join('') || '<div class="empty">Rien d’autre à ton niveau.</div>'}${sug.length > n + 1 ? `<button class="btn ghost" data-act="more">Voir plus</button>` : ''}</section></div>
  <div class="stack"><div><h2>Dofus visés</h2>${plans.map(x => `<button class="aim" data-dofus="${x.P.id}">${ic(x.P.g)}<span class="grow"><b>${esc(x.P.n)}</b><span class="bar" style="display:block;margin-top:5px"><i style="width:${x.pct * 100}%"></i></span></span><span class="num mut">${x.done}/${x.total}</span></button>`).join('') || '<p class="mut">Aucun pour l’instant.</p>'}<button class="btn ghost s" data-view="dofus">Choisir mes Dofus</button></div>
    ${almanax()}
    <div><h2>Donjons à ton niveau</h2>${dj.map(d => `<div class="row" style="padding:5px 0"><span class="num mut" style="width:30px">${d.l}</span><span class="grow">${esc(d.n)}</span>${pos(d.p)}</div>`).join('') || '<p class="mut">Aucun.</p>'}</div></div></div>`;
}

// --- écran « Dofus » ----------------------------------------------------------------
const egg = (P, pct, c = '') => `<span class="shell ${c}" style="--p:${pct >= 1 ? 100 : pct ? 14 + pct * 72 : 0}%">${ic(P.g, 'g')}${ic(P.g, 'f')}</span>`;
function dofus() {
  const p = me(); if (dofusId) return dofusOne(dofusId);
  const card = d => { const x = E.plan(p, d.id); return `<button class="egg ${p.dofus[d.id] ? 'own' : p.aims.includes(d.id) ? 'aim' : ''}" data-dofus="${d.id}">${egg(d, x.pct)}<span class="nm">${esc(d.n)}</span><span class="pc">${p.dofus[d.id] ? 'obtenu' : `${Math.round(x.pct * 100)} % · niv. ${d.L}`}</span></button>`; };
  const own = db.P.filter(d => p.dofus[d.id]).length; const g = (t, l) => l.length ? `<h2 style="margin-top:26px">${t}</h2><div class="shelf">${l.map(card).join('')}</div>` : '';
  return `<div class="head"><div class="grow"><h1>Mes Dofus</h1><p>${pl(own, 'obtenu')} sur ${db.P.length}. L'œuf se remplit avec tes quêtes ; clique dessus pour voir son plan.</p></div></div>
    ${g('Primordiaux', db.P.filter(d => d.prim))}${g('Jusqu’au niveau 140', db.P.filter(d => !d.prim && !d.ev && d.L <= 140))}${g('Haut niveau', db.P.filter(d => !d.prim && !d.ev && d.L > 140))}${g('Événements', db.P.filter(d => d.ev))}`;
}
function dofusOne(id) {
  const p = me(), x = E.plan(p, id), P = x.P, own = !!p.dofus[id], aim = p.aims.includes(id);
  const todo = x.quests.filter(q => !p.done[q]); const nx = todo.find(q => ['active', 'ready'].includes(E.status(p, q)));
  const sh = E.shopping(p, x.quests); let last = '', rows = '';
  const list = ui.show === 'all' ? x.quests : todo;
  for (const q of list) { const l = db.Q[q].l; const b = l <= 20 ? 'Niveaux 1 à 20' : `Niveaux ${Math.floor((l - 1) / 20) * 20 + 1} à ${Math.floor((l - 1) / 20) * 20 + 20}`; if (b !== last) { rows += `<div class="band"><span class="num">${b}</span></div>`; last = b; } rows += qrow(q); }
  const ex = x.extra.map(e => `<div class="obj ${e.ok ? 'ok' : ''}"><button class="box ${e.ok ? 'on' : ''}" ${e.kind === 'obj' ? `data-aobj="a${e.id}"` : e.kind === 'dofus' ? `data-dofus="${e.pid}"` : `data-own="${id}"`} aria-label="Cocher">${e.ok ? '✓' : ''}</button><span class="t">${esc(e.n)}${e.an ? `<br><span class="sm mut">${esc(e.an)}</span>` : ''}</span><span></span></div>`).join('');
  return `<button class="btn ghost" data-act="back" style="margin:-8px 0 8px -8px">← Tous les Dofus</button>
  <div class="row" style="gap:22px;margin-bottom:22px;align-items:center">${egg(P, x.pct, 'big')}<div class="grow"><h1>${esc(P.n)}</h1><p class="mut" style="margin:6px 0 12px;max-width:62ch">${esc(P.d.split('\n')[0])}</p>
    <div class="row wrap"><button class="btn ${own || aim ? '' : 'pri'}" data-aim="${id}" ${own ? 'disabled' : ''}>${aim ? 'Ne plus viser' : 'Viser ce Dofus'}</button><button class="btn" data-own="${id}">${own ? 'Je ne l’ai pas' : 'Je l’ai déjà'}</button><span class="mut">${x.done} étapes sur ${x.total}${todo.length ? ` · niveau ${x.level} pour tout finir` : ''}</span></div></div></div>
  ${nx && !own ? `<h2>Prochaine étape</h2>${qrow(nx)}` : ''}
  <div class="two" style="margin-top:22px"><div><div class="row"><h2 class="grow" style="margin:0">Le chemin complet</h2><span class="seg"><button data-show="open" class="${ui.show !== 'all' ? 'on' : ''}">À faire</button><button data-show="all" class="${ui.show === 'all' ? 'on' : ''}">Tout</button></span></div>${rows || '<div class="empty">Toutes les quêtes sont faites.</div>'}${ex ? `<div class="band"><span class="num">Hors quêtes</span></div><div style="padding:0 12px">${ex}</div>` : ''}</div>
  <div class="stack">${sh.dungeons.length ? `<div><h2>Donjons à passer</h2>${sh.dungeons.map(djRow).join('')}</div>` : ''}${sh.items.length ? `<div><h2>À préparer</h2>${sh.items.slice(0, 12).map(itRow).join('')}${sh.items.length > 12 ? `<p class="mut sm">et ${sh.items.length - 12} autres dans « Préparer »</p>` : ''}</div>` : ''}</div></div>`;
}

// --- écran « Quêtes » ------------------------------------------------------------------
function quests() {
  const p = me(); const nq = Engine.norm(ui.q); const all = Object.values(db.Q).filter(q => E.listed(q.id) && (!q.ev || ui.cat));
  const l = all.filter(q => (!ui.cat || q.c === +ui.cat) && (!nq || Engine.norm(q.n).includes(nq)) && (ui.show === 'all' || (ui.show === 'done' ? p.done[q.id] : ui.show === 'ready' ? ['ready', 'active'].includes(E.status(p, q.id)) : !p.done[q.id] && E.status(p, q.id) !== 'never'))).sort((a, b) => a.l - b.l || a.id - b.id);
  const n = 60 + ui.more * 8; const dn = all.filter(q => p.done[q.id]).length; const inCat = ui.cat ? all.filter(q => q.c === +ui.cat) : null;
  return `<div class="head"><div class="grow"><h1>Quêtes</h1><p>${nf(dn)} terminées sur ${nf(all.length)}${inCat ? ` · ${esc(catName(+ui.cat))} : ${inCat.filter(q => p.done[q.id]).length} sur ${inCat.length}` : ''}</p></div><button class="btn" data-act="import">Importer depuis le jeu</button></div>
  <div class="row wrap" style="margin-bottom:12px"><input type="search" id="search" placeholder="Chercher une quête" value="${esc(ui.q)}" style="width:240px"><select id="cat"><option value="">Toutes les zones</option>${db.cats.filter(c => !Engine.HIDDEN_CATS.has(c.id)).map(c => `<option value="${c.id}" ${+ui.cat === c.id ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select>
  <span class="seg">${[['open', 'À faire'], ['ready', 'Disponibles'], ['done', 'Terminées'], ['all', 'Toutes']].map(([k, t]) => `<button data-show="${k}" class="${ui.show === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>
  <div>${l.slice(0, n).map(q => qrow(q.id)).join('') || '<div class="empty">Aucune quête ne correspond.</div>'}</div>${l.length > n ? `<button class="btn ghost" data-act="more">Voir plus (${l.length - n})</button>` : ''}`;
}

// --- écran « Préparer » ------------------------------------------------------------------
function itRow(i) {
  const p = me(), I = db.I[i.id], h = p.bag[i.id] || 0, R = db.R[i.id];
  const how = /plante|bois|minerai|céréale|poisson|fleur|champignon/i.test(I.ty) && !R ? `Récolte : ${I.ty.toLowerCase()}` : R ? `Fabrication : ${R.j} niv. ${R.l}` : I.dr ? `Butin : ${I.dr.join(', ')}` : I.ty;
  return `<div class="it ${h >= i.q ? 'ok' : ''}" title="${esc([...i.qs].map(q => db.Q[q].n).join(', '))}${R ? '&#10;Recette : ' + esc(R.g.map(g => `${g[1]} × ${(db.I[g[0]] || {}).n || '?'}`).join(', ')) : ''}">${ic(I.g)}<span class="grow">${i.q} × ${esc(I.n)}<br><span class="sm mut">${esc(how || '')}</span></span><input type="number" min="0" value="${h || ''}" placeholder="0" data-bag="${i.id}" aria-label="Quantité possédée"></div>`;
}
const djRow = d => { const D = db.D[d.id]; const k = D.key.map(x => (db.I[x[0]] || {}).n).filter(Boolean)[0]; return `<div class="row" style="padding:7px 0"><span class="num mut" style="width:30px">${D.l}</span><span class="grow">${esc(D.n)}<br><span class="sm mut">${esc([...d.bosses].map(b => db.M[b].n).join(', '))}${d.soul ? ' · âme à capturer' : ''}${k ? ` · ${esc(k)}` : ''}</span></span>${pos(D.p)}</div>`; };
function prep() {
  const p = me(); const h = ui.horizon || Math.min(200, Math.ceil((p.level + 10) / 10) * 10);
  const ids = [...new Set(plans.flatMap(x => x.quests))].filter(q => db.Q[q].l <= h); const sh = E.shopping(p, ids); sh.items.sort((a, b) => ((p.bag[a.id] || 0) >= a.q) - ((p.bag[b.id] || 0) >= b.q) || b.q - a.q);
  return `<div class="head"><div class="grow"><h1>Préparer la chasse</h1><p>Tout ce que demandent tes Dofus visés : ${esc(plans.map(x => x.P.n).join(', ') || 'aucun choisi')}.</p></div><label class="row mut">Jusqu’au niveau <input type="number" id="horizon" min="1" max="200" value="${h}" style="width:74px"></label></div>
  ${!plans.length ? '<div class="empty">Choisis d’abord un Dofus à viser.</div><button class="btn pri" data-view="dofus">Choisir mes Dofus</button>' : `<div class="cols"><section><h2>Objets à réunir</h2>${sh.items.map(itRow).join('') || '<p class="mut">Rien à réunir jusqu’à ce niveau.</p>'}</section>
  <section><h2>Donjons à passer</h2>${sh.dungeons.map(djRow).join('') || '<p class="mut">Aucun jusqu’à ce niveau.</p>'}</section>
  <section><h2>Monstres à vaincre</h2>${sh.monsters.map(m => { const x = db.M[m.id]; return `<div class="row" style="padding:6px 0"><span class="grow">${m.q} × ${esc(x.n)}${m.soul ? ' <span class="tag">âme</span>' : ''}<br><span class="sm mut">${esc((x.z || []).join(', ') || 'pendant la quête')}</span></span>${x.l ? `<span class="num mut">${x.l[0]}</span>` : ''}</div>`; }).join('') || '<p class="mut">Aucun jusqu’à ce niveau.</p>'}</section></div>`}`;
}

// --- réglages --------------------------------------------------------------------------------
function settings() {
  const s = S.settings;
  return `<div class="head"><h1>Réglages</h1></div><div class="stack" style="max-width:640px">
  <section><h2>Suivi automatique</h2><label class="chk"><input type="checkbox" id="auto" ${s.auto ? 'checked' : ''}><span><b>Lire le chat du jeu à l’écran</b><br><span class="mut">Couvée repère « Nouvelle quête » et « Quête terminée » dans la fenêtre de Dofus et coche pour toi. Elle regarde seulement l’image, sans toucher au jeu, et rien ne quitte ton PC. Les conditions d’Ankama n’autorisent officiellement aucun logiciel tiers : c’est ton choix de l’activer.</span></span></label>
  <label class="chk"><input type="checkbox" id="zone" ${s.zone === 'all' ? 'checked' : ''}><span>Mon chat n’est pas en bas à gauche <span class="mut">(lit toute la fenêtre, un peu plus lourd)</span></span></label></section>
  <section><h2>Personnages</h2>${S.profiles.map(p => `<div class="row" style="padding:5px 0"><span class="grow">${esc(p.name || 'Sans nom')} <span class="mut">${esc(breedName(p.breed))} niv. ${p.level}</span></span><button class="btn s" data-edit="${p.id}">Modifier</button>${S.profiles.length > 1 ? `<button class="btn ghost s" data-del="${p.id}">Supprimer</button>` : ''}</div>`).join('')}<button class="btn" data-act="new" style="margin-top:8px">Ajouter un personnage</button></section>
  <section><h2>Jeu et mises à jour</h2><p class="mut txt">Données de Dofus ${esc(db.version)}, relues toutes seules après chaque mise à jour du jeu.<br>${esc(gameDir || 'Dossier du jeu introuvable : dernières données connues.')}</p><div class="row wrap" style="margin-top:8px"><button class="btn" data-act="pick">Changer de dossier</button><button class="btn" data-act="update">Rechercher une mise à jour</button><span class="mut">Couvée ${esc(appV)}</span></div></section></div>`;
}
let gameDir = '', appV = '';

// --- fiche de quête ------------------------------------------------------------------------------
function sheet() {
  const el = $('#sheet'); if (!sheetId) { el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); return; }
  const id = sheetId, p = me(), q = db.Q[id], s = E.status(p, id), r = E.questReward(p, id), d = E.questDeps(p, id), nt = E.notes(p, id), ml = E.minLevel(id), top = el.scrollTop;
  const next = Object.keys(db.Q).map(Number).filter(i => E.listed(i) && !E.questImpossible(p, i) && E.questDeps(p, i).includes(id)); const u = useOf(id);
  el.innerHTML = `<div class="row"><span class="tag ${LABEL[s][1]}">${LABEL[s][0]}</span><span class="sm mut grow">Niv. ${q.l} · ${esc(catName(q.c))}</span><button class="btn ghost" data-act="close" aria-label="Fermer">✕</button></div><h2>${esc(q.n)}</h2>
  <p><span class="xp">${nf(r.xp)} XP</span> · <span class="ka">${nf(r.ka)} kamas</span></p>
  ${ml > p.level || nt.length ? `<p class="sm" style="margin-top:6px">${[ml > p.level ? `<span class="warn">Il faut être niveau ${ml}</span>` : '', nt.length ? `Conditions : ${esc(nt.join(', '))}` : ''].filter(Boolean).join('<br>')}</p>` : ''}
  <div class="row wrap" style="margin-top:14px">${s === 'done' ? `<button class="btn" data-reopen="${id}">Pas encore terminée</button>` : `<button class="btn pri" data-done="${id}">Quête terminée</button><button class="btn" data-follow="${id}">Suivre</button>`}</div>
  ${q.sp ? `<section><h3>Où la prendre</h3>${q.sp.slice(0, 2).map(x => `<p style="margin-top:6px"><b>${esc(x.npc)}</b> ${pos(x.p)} <span class="mut sm">${where(x.p)}</span></p>`).join('')}</section>` : ''}
  ${d.length ? `<section><h3>À terminer avant</h3>${d.map(i => `<button class="lnk" data-q="${i}" style="display:block;margin-top:5px">${p.done[i] ? '✓ ' : ''}${esc(db.Q[i].n)}</button>`).join('')}</section>` : ''}
  <section><h3>Étapes</h3>${objs(id)}</section>
  ${r.it.length ? `<section><h3>Récompenses</h3>${r.it.map(x => db.I[x[0]] ? `<div class="it">${ic(db.I[x[0]].g)}<span>${x[1]} × ${esc(db.I[x[0]].n)}</span></div>` : '').join('')}</section>` : ''}
  ${u.length ? `<section><h3>Utile pour</h3>${u.map(i => { const P = db.P.find(x => x.id === i); return `<button class="aim" data-dofus="${i}">${ic(P.g)}<span>${esc(P.n)}</span></button>`; }).join('')}</section>` : ''}
  ${next.length ? `<section><h3>Débloque ensuite</h3>${next.slice(0, 10).map(i => `<button class="lnk" data-q="${i}" style="display:block;margin-top:5px">${esc(db.Q[i].n)}</button>`).join('')}</section>` : ''}`;
  if (el.dataset.id === String(id)) el.scrollTop = top; else el.scrollTop = 0; el.dataset.id = id;
  el.classList.add('on'); el.setAttribute('aria-hidden', 'false'); Icons.scan(el);
}
function closeSheet() { sheetId = null; sheet(); }

// --- cadre ---------------------------------------------------------------------------------------
const VIEWS = { now: ['Maintenant', now], dofus: ['Mes Dofus', dofus], quests: ['Quêtes', quests], prep: ['Préparer', prep], settings: ['Réglages', settings] };
function render() {
  const p = me(), old = $('main'), top = old && old.dataset.v === view + dofusId ? old.scrollTop : 0, foc = document.activeElement && document.activeElement.id, car = foc === 'search' ? document.activeElement.selectionStart : null;
  const w = { off: ['', 'Suivi automatique coupé'], wait: ['wait', 'En attente de Dofus'], on: ['on', 'Suit ton chat Dofus'], blank: ['wait', 'Fenêtre du jeu illisible : passe Dofus en mode fenêtré'] }[watch.state];
  document.body.classList.toggle('mini', mini);
  $('#app').innerHTML = `<nav><div class="who"><select id="who" aria-label="Personnage">${S.profiles.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name || 'Mon personnage')}</option>`).join('')}<option value="+">Ajouter un personnage…</option></select>
    <div class="lvl"><button class="step" data-lv="-1" aria-label="Niveau moins">−</button><input class="num" id="level" type="number" min="1" max="200" value="${p.level}" aria-label="Niveau"><button class="step" data-lv="1" aria-label="Niveau plus">+</button><span class="sm mut cut">${esc(breedName(p.breed) || 'niveau')}</span></div></div>
    ${Object.entries(VIEWS).map(([k, v]) => `<button class="nav ${view === k ? 'on' : ''}" data-view="${k}">${v[0]}</button>`).join('')}
    <div class="foot">${updateInfo ? `<button class="btn pri s" data-act="install">Installer la ${esc(updateInfo.version)}</button>` : ''}<button class="eye" data-view="settings"><span class="dot ${w[0]}"></span><span>${w[1]}</span></button></div></nav><main data-v="${view + dofusId}">${mini ? now() : VIEWS[view][1]()}</main>`;
  $('main').scrollTop = top; if (foc && $('#' + foc)) { $('#' + foc).focus(); if (car !== null) $('#search').setSelectionRange(car, car); }
  Icons.scan($('#app')); sheet();
}

// --- fenêtres de dialogue --------------------------------------------------------------------------
async function editProfile(p, first) {
  const isNew = !p; p = p || blank({});
  if (isNew) { try { const w = await api.windowInfo(); const t = w.game && who(w.title); if (t && !S.profiles.some(x => x.name.toLowerCase() === t.name.toLowerCase())) { p.name = t.name; p.breed = t.breed; } } catch {} }
  const done = new Set(Object.keys(p.done).map(Number)); const series = [[1378, 'Incarnam : quêtes principales'], [1678, 'Astrub : quêtes principales'], [1036, '« Mais où sont les Dofus ? »']].filter(a => db.A[a[0]] && isNew);
  $('#modal').innerHTML = `<form class="dlg"><h1>${first ? 'Bienvenue dans Couvée' : isNew ? 'Nouveau personnage' : 'Modifier le personnage'}</h1><p class="mut">${first ? 'Présente ton personnage : les conseils partent de là, tout reste modifiable.' : ''}</p><div class="form">
    <div class="f"><label for="f1">Nom en jeu</label><input type="text" id="f1" maxlength="30" value="${esc(p.name)}"></div><div class="f"><label for="f2">Classe</label><select id="f2"><option value="0">Choisir</option>${db.breeds.map(b => `<option value="${b.id}" ${b.id === p.breed ? 'selected' : ''}>${esc(b.n)}</option>`).join('')}</select></div>
    <div class="f"><label for="f3">Niveau</label><input type="number" id="f3" min="1" max="200" value="${p.level}"></div><div class="f"><label for="f4">Alignement</label><select id="f4">${['Neutre', 'Bonta', 'Brâkmar'].map((t, i) => `<option value="${i}" ${p.side === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <label class="chk full"><input type="checkbox" id="f5" ${p.sub ? 'checked' : ''}><span>Compte abonné</span></label>
    ${series.length ? `<div class="full"><h3 style="margin-bottom:4px">Déjà terminé</h3>${series.map(a => `<label class="chk"><input type="checkbox" data-ser="${a[0]}"><span>${a[1]}</span></label>`).join('')}<p class="sm mut">Pour le reste, « Importer depuis le jeu » lit ton journal de quêtes.</p></div>` : ''}</div>
    <div class="row"><span class="grow"></span>${first ? '' : '<button type="button" class="btn ghost" data-act="cancel">Annuler</button>'}<button class="btn pri">${first ? 'Commencer' : 'Enregistrer'}</button></div></form>`;
  $('#f1').focus();
  $('#modal form').onsubmit = e => {
    e.preventDefault(); p.name = $('#f1').value.trim(); p.breed = +$('#f2').value; p.side = +$('#f4').value; p.sub = $('#f5').checked;
    if (isNew) S.profiles.push(p); S.current = p.id; if (isNew || +$('#f3').value !== p.level) setLevel(+$('#f3').value);
    document.querySelectorAll('[data-ser]:checked').forEach(c => E.achQuests(p, +c.dataset.ser).forEach(i => E.closure(p, i).forEach(q => { if (!E.questImpossible(p, q)) p.done[q] = 1; })));
    if (isNew) p.aims = defaultAims(p); $('#modal').innerHTML = ''; view = 'now'; save(); refresh(); render();
  };
}
function importDlg() {
  found = new Map(); api.scanMode('import');
  const draw = () => {
    const l = [...found.values()];
    $('#modal').innerHTML = `<div class="dlg"><h1>Importer depuis le jeu</h1><p class="mut">Dans Dofus, ouvre ton journal de quêtes, affiche les quêtes <b>terminées</b> et fais défiler lentement. Couvée note les noms qu’elle lit ; tu valides à la fin.</p>
      <p style="margin:14px 0 6px"><b>${importMsg}</b></p><div style="max-height:320px;overflow:auto">${l.map(f => `<label class="chk"><input type="checkbox" data-imp="${f.id}" ${f.on ? 'checked' : ''}><span>${esc(db.Q[f.id].n)} <span class="mut sm">niv. ${db.Q[f.id].l} · ${esc(catName(db.Q[f.id].c))}</span></span></label>`).join('')}</div>
      <div class="row" style="margin-top:16px"><span class="grow"></span><button class="btn ghost" data-act="cancel">Annuler</button><button class="btn pri" data-act="import-ok" ${l.some(f => f.on) ? '' : 'disabled'}>Cocher ${pl(l.filter(f => f.on).length, 'quête')}</button></div></div>`;
  };
  importDraw = draw; importMsg = 'En attente de la fenêtre de Dofus…'; draw();
}
let importDraw = null, importMsg = '';
function endImport() { importDraw = null; $('#modal').innerHTML = ''; api.scanMode(S.settings.auto ? 'chat' : 'off'); }

// --- lecture de l'écran ----------------------------------------------------------------------------
function who(title) { const t = String(title || '').split(' - '); if (t.length < 3) return null; const b = db.breeds.find(x => Engine.norm(x.n) === Engine.norm(t[1])); return b ? { name: t[0].trim(), breed: b.id } : null; }
function onScan(r) {
  if (r.mode === 'import') {
    if (!importDraw) return; const n = found.size;
    const msg = !r.ok ? esc(r.error || 'Lecture impossible') : !r.game ? 'En attente de la fenêtre de Dofus…' : r.hidden ? 'La fenêtre de Dofus est réduite.' : r.blank ? 'Image noire : passe Dofus en mode fenêtré.' : null;
    for (const l of r.lines || []) { const m = M.find(l.replace(/^\W+|\s*\(?niv\S*\s*\d+\)?\s*$/gi, '')); if (m && m.d <= 2) { const id = Engine.choose(E, me(), m.ids, 'done'); if (!me().done[id] && !found.has(id)) found.set(id, { id, on: true }); } }
    const t = msg || (found.size ? `${pl(found.size, 'nouvelle quête', 'nouvelles quêtes')} repérée${found.size > 1 ? 's' : ''}` : 'Dofus est visible, aucune nouvelle quête lue pour l’instant.');
    if (t !== importMsg || found.size !== n) { importMsg = t; importDraw(); } return;
  }
  const st = !r.ok || !r.game || r.hidden ? 'wait' : r.blank ? 'blank' : 'on'; const ch = st !== watch.state; watch.state = st;
  if (r.title && r.title !== watch.title) {
    watch.title = r.title; const t = who(r.title);
    if (t) { const k = S.profiles.find(p => p.name.toLowerCase() === t.name.toLowerCase()); if (k && k.id !== S.current) { S.current = k.id; save(); refresh(); render(); toast(`Personnage : ${k.name}`); } else if (!k && !$('#modal').firstChild) toast(`${t.name} n’est pas encore suivi.`, 'Ajouter', () => editProfile(null)); }
  }
  const t = who(watch.title), p = me(); const mine = !t || !p.name || p.name.toLowerCase() === t.name.toLowerCase();
  if (r.lines && mine) for (const e of M.chat(r.lines)) {
    const id = Engine.choose(E, p, e.ids, e.kind); const k = `${p.id}|${e.kind}|${id}`; if (seen.has(k)) continue; seen.add(k);
    if (e.kind === 'done') { if (!p.done[id]) finish([id], 'one'); }
    else if (!p.done[id] && !p.active[id]) { p.active[id] = 1; if (!p.follow || p.done[p.follow]) p.follow = id; save(); refresh(); render(); toast(`Quête en cours : ${db.Q[id].n}`); }
  }
  if (ch) render();
}

// --- événements ---------------------------------------------------------------------------------------
async function act(a) {
  const p = me();
  if (a === 'mini') { mini = await api.compact(!mini); if (mini) { view = 'now'; sheetId = null; } render(); }
  else if (a === 'more') { ui.more += 12; render(); }
  else if (a === 'back') { dofusId = null; render(); }
  else if (a === 'close') closeSheet();
  else if (a === 'import') importDlg();
  else if (a === 'cancel') { if (importDraw) endImport(); else $('#modal').innerHTML = ''; }
  else if (a === 'import-ok') { const ids = [...found.values()].filter(f => f.on).map(f => f.id); const snap = JSON.stringify(p); let n = 0; for (const i of ids) for (const q of E.closure(p, i)) { if (!p.done[q]) n++; p.done[q] = 1; delete p.active[q]; } endImport(); save(); refresh(); render(); toast(`${pl(n, 'quête cochée', 'quêtes cochées')}, prérequis compris.`, 'Annuler', () => { S.profiles[S.profiles.findIndex(x => x.id === p.id)] = JSON.parse(snap); save(); refresh(); render(); }); }
  else if (a === 'new') editProfile(null);
  else if (a === 'pick') { const r = await api.pickGame(); if (r.error) toast(r.error); else if (r.dir) location.reload(); }
  else if (a === 'update') { toast('Recherche…'); const r = await api.checkUpdate(); if (r && r.version) { updateInfo = r; render(); } else toast(r && r.error ? r.error : 'Couvée est à jour.'); }
  else if (a === 'install') { toast('Téléchargement de la mise à jour…'); const r = await api.installUpdate(); if (r && r.error) toast(r.error); }
}
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !db) return; const d = t.dataset, p = me();
  if (d.go) { const [x, y] = d.go.split(','); return copyPos(x, y); }
  if (d.act) return act(d.act);
  if (d.obj) return tickObj(+d.obj, +d.of);
  if (d.done) return finish([+d.done]);
  if (d.reopen) return reopen(+d.reopen);
  if (d.follow) return follow(+d.follow);
  if (d.drop) { delete p.active[d.drop]; if (p.follow === +d.drop) p.follow = null; save(); refresh(); return render(); }
  if (d.skip) { p.skip[d.skip] = 1; save(); render(); return toast('Mise de côté.', 'Annuler', () => { delete p.skip[d.skip]; save(); render(); }); }
  if (d.q) { sheetId = +d.q; return sheet(); }
  if (d.view) { view = d.view; dofusId = null; ui.more = 0; if (view === 'quests' || view === 'dofus') ui.show = 'open'; closeSheet(); return render(); }
  if (d.dofus) { view = 'dofus'; dofusId = +d.dofus; ui.show = 'open'; closeSheet(); return render(); }
  if (d.sort) { ui.sort = d.sort; return render(); }
  if (d.show) { ui.show = d.show; ui.more = 0; return render(); }
  if (d.lv) { setLevel(p.level + +d.lv); save(); refresh(); return render(); }
  if (d.aim) { const i = +d.aim; p.aims = p.aims.includes(i) ? p.aims.filter(x => x !== i) : [...p.aims, i]; save(); refresh(); return render(); }
  if (d.own) { const i = +d.own; if (p.dofus[i]) delete p.dofus[i]; else { p.dofus[i] = 1; p.aims = p.aims.filter(x => x !== i); } save(); refresh(); return render(); }
  if (d.aobj) { if (p.obj[d.aobj]) delete p.obj[d.aobj]; else p.obj[d.aobj] = 1; save(); refresh(); return render(); }
  if (d.edit) return editProfile(S.profiles.find(x => x.id === d.edit));
  if (d.del) { const x = S.profiles.find(y => y.id === d.del); S.profiles = S.profiles.filter(y => y !== x); if (S.current === x.id) S.current = S.profiles[0].id; save(); refresh(); render(); toast(`${x.name || 'Personnage'} supprimé.`, 'Annuler', () => { S.profiles.push(x); save(); render(); }); }
});
document.addEventListener('change', e => {
  const t = e.target, p = db && me(); if (!p) return;
  if (t.id === 'who') { if (t.value === '+') { t.value = p.id; return editProfile(null); } S.current = t.value; dofusId = null; closeSheet(); }
  else if (t.id === 'level') setLevel(+t.value);
  else if (t.id === 'cat') { ui.cat = t.value; ui.more = 0; }
  else if (t.id === 'horizon') ui.horizon = Math.max(1, Math.min(200, +t.value || 1));
  else if (t.id === 'follow') p.follow = +t.value;
  else if (t.id === 'auto') { S.settings.auto = t.checked; watch.state = t.checked ? 'wait' : 'off'; api.save(S); api.scanMode(t.checked ? 'chat' : 'off'); }
  else if (t.id === 'zone') { S.settings.zone = t.checked ? 'all' : 'chat'; }
  else if (t.dataset.bag) { const n = Math.max(0, +t.value | 0); if (n) p.bag[t.dataset.bag] = n; else delete p.bag[t.dataset.bag]; }
  else if (t.dataset.imp) { found.get(+t.dataset.imp).on = t.checked; return importDraw(); }
  else return;
  save(); refresh(); render();
});
let sT = null;
document.addEventListener('input', e => { if (e.target.id === 'search') { ui.q = e.target.value; ui.more = 0; clearTimeout(sT); sT = setTimeout(render, 120); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#modal').firstChild) { if (S.profiles.length) act('cancel'); } else if (sheetId) closeSheet(); } });

(async () => {
  const load = t => { $('#app').innerHTML = `<div class="load"><h1>Couvée</h1><p class="mut">${esc(t)}</p></div>`; };
  load('Ouverture…'); api.onProgress(load); api.onToast(t => toast(t));
  const b = await api.boot(); S = b.state; appV = b.app; gameDir = b.dir;
  if (b.error) { $('#app').innerHTML = `<div class="load"><h1>Dofus est introuvable</h1><p class="mut">${esc(b.error)} Couvée lit les quêtes directement dans le jeu installé.</p><button class="btn pri" id="pick">Choisir le dossier de Dofus</button></div>`; $('#pick').onclick = async () => { const r = await api.pickGame(); if (r.error) toast(r.error); else if (r.dir) location.reload(); }; return; }
  db = b.db; E = Engine.create(db); M = Engine.matcher(db);
  api.onScan(onScan); api.onUpdate(u => { updateInfo = u; if (S.profiles.length) render(); });
  if (!S.profiles.length) { load(''); return editProfile(null, true); }
  if (!me()) S.current = S.profiles[0].id;
  if (S.settings.auto) { watch.state = 'wait'; api.scanMode('chat'); }
  refresh(); render();
})();
