'use strict';
/* global Engine, db, E, ui, me, esc, nf, pl, im, mi, band, gauge, qrow, catName, zoneIm, pic, plans, save, refresh, render */
// --- quêtes zone par zone : finir une région à 100 % avant de passer à la suivante ------------------
const catPic = {}; const catIm = c => catPic[c] || (catPic[c] = zoneIm(catName(c)) || Object.values(db.Q).filter(q => q.c === c && q.s.length).slice(0, 40).map(q => pic(q.id).big).find(x => x.startsWith('sug/')) || 'ui/quest');
const zpc = z => (z.t ? Math.floor(z.n / z.t * 100) : 100);
const zoneWord = z => (z.n === z.t ? 'Terminée' : z.ready.length ? `${pl(z.ready.length, 'quête')} à faire maintenant` : z.next ? `La suite au niveau ${z.next}` : 'La suite demande une autre quête');
// Rappel en haut de l'accueil : la zone qu'on finit d'abord
function zoneStrip() {
  const p = me(), z = p.zone && E.zone(p, p.zone); if (!z || !z.t) return ''; const full = z.n === z.t;
  return `<section class="zst ${full ? 'full' : ''}">${im(catIm(z.c) + '|ui/quest')}<div class="grow"><b>${full ? `${esc(catName(z.c))} est terminé à 100 %` : `D’abord ${esc(catName(z.c))} à 100 %`}</b>${gauge(z.n / z.t)}<span class="sm mut">${z.n} quêtes sur ${z.t} · ${full ? 'tu peux passer à la suite' : zoneWord(z).toLowerCase()}</span></div><b class="bign">${zpc(z)}<i> %</i></b><button class="btn ${full ? 'pri' : ''}" ${full ? 'data-act="zones"' : `data-zone="${z.c}"`}>${full ? 'Choisir la suite' : 'Voir la zone'}</button></section>`;
}
function zoneList() {
  const p = me(), l = E.zones(p), cur = p.zone; const S = { near: (a, b) => (b.c === cur) - (a.c === cur) || (a.n === a.t) - (b.n === b.t) || !a.ready.length - !b.ready.length || a.lv - b.lv, pct: (a, b) => (a.n === a.t) - (b.n === b.t) || b.n / b.t - a.n / a.t, name: (a, b) => catName(a.c).localeCompare(catName(b.c), 'fr') };
  l.sort(S[ui.zs || 'near'] || S.near); const full = l.filter(z => z.n === z.t).length;
  const nq = Engine.norm(ui.q || ''), hits = nq.length > 1 ? Object.values(db.Q).filter(q => E.listed(q.id) && Engine.norm(q.n).includes(nq)).sort((a, b) => a.l - b.l).slice(0, 30) : null;
  const find = `<div class="own"><input type="search" id="search" placeholder="Chercher une quête" value="${esc(ui.q || '')}" style="flex:1"><button class="btn" data-act="scan">Lire mon journal</button></div>`; if (hits) return `${find}<section class="pan"><div class="ql">${hits.map(q => qrow(q.id)).join('') || '<div class="empty">Aucune quête à ce nom.</div>'}</div></section>`;
  return `${find}<div class="own">${gauge(full / l.length, 'y')}<span><b>${full}</b> zones terminées sur ${l.length}</span><span class="grow"></span><span class="seg">${[['near', 'À ton niveau'], ['pct', 'Presque finies'], ['name', 'A à Z']].map(([k, t]) => `<button data-zs="${k}" class="${(ui.zs || 'near') === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>
  <div class="zones zgrid">${l.map(z => `<button class="zc ${z.n === z.t ? 'full' : ''} ${z.c === cur ? 'first' : ''}" data-zone="${z.c}">${im(catIm(z.c) + '|ui/quest')}<span class="grow"><b class="cut blk">${esc(catName(z.c))}</b>${gauge(z.n / z.t)}<span class="sm mut cut blk">${z.n}/${z.t} · ${z.c === cur && z.n < z.t ? 'à finir en premier' : z.n === z.t ? 'terminée' : z.ready.length ? `${z.ready.length} à faire` : z.next ? `niveau ${z.next}` : 'plus tard'}</span></span><b class="num">${zpc(z)} %</b></button>`).join('')}</div>`;
}
function zoneOne(c) {
  const p = me(), z = E.zone(p, c), first = p.zone === c, full = z.n === z.t; const G = [['À faire maintenant', z.ready], ['Ensuite', z.later], ['Terminées', z.done]];
  return `<section class="zhero">${im(catIm(c) + '|ui/quest')}<div class="grow"><button class="btn ghost zback" data-act="zones">${mi('chevronLeft')} Toutes les zones</button><h1>${esc(catName(c))}</h1><div class="row prog">${gauge(z.n / z.t, 'y')}<b class="num">${z.n}/${z.t}</b></div>
    <div class="row wrap"><button class="btn ${first || full ? '' : 'pri'}" data-first="${first ? 0 : c}" ${full && !first ? 'disabled' : ''}>${first ? 'Ne plus la finir en premier' : 'Finir cette zone d’abord'}</button><span class="sm mut">${full ? 'Zone terminée à 100 %' : first ? 'Les conseils restent dans cette zone jusqu’à 100 %' : esc(zoneWord(z))}</span></div></div></section>
  ${G.filter(g => g[1].length).map(([t, l], i) => `<section class="pan">${band(t, `<span class="num">${l.length}</span>`)}<div class="ql">${l.slice(0, i === 2 && !ui.zall ? 6 : 1e3).map(q => qrow(q)).join('')}</div>${i === 2 && l.length > 6 && !ui.zall ? '<button class="btn ghost" data-act="zall">Voir toutes les quêtes terminées</button>' : ''}</section>`).join('')}`;
}
const zonesView = () => (ui.zone ? zoneOne(ui.zone) : zoneList());
// Clic géré ici ; renvoie vrai si c'était pour les zones
function zoneClick(d) {
  if (d.zs) { ui.zs = d.zs; render(); return true; }
  if (d.first !== undefined) { me().zone = +d.first; save(); refresh(); render(); return true; }
  return false;
}
