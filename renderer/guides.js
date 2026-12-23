'use strict';
/* global db, E, ST, ui, me, esc, im, mi, band, Engine, stuffData, waitHtml, rich, breedName */
// --- guides : conseils par palier, et les pages du guide intégré au jeu ----------------------------------
const TIPS = [
  [1, 10, 'Premiers pas', ['Termine les quêtes d’Incarnam : elles t’apprennent le jeu et te font monter jusqu’au niveau 10 environ.', 'Mets tous tes points dans un seul élément, celui de tes premiers sorts.', 'Passe à pied sur chaque zaap que tu croises : il faut l’avoir vu une fois pour pouvoir t’y téléporter.'], [131, 33, 170]],
  [10, 20, 'Prendre ses marques', ['Le havre-sac s’ouvre au niveau 10 : il contient un coffre et un zaap, accessibles depuis presque partout.', 'Équipe-toi d’une petite panoplie complète : à ce niveau, les bonus comptent plus que chaque objet.', 'Commence un métier de récolte en passant : ce que tu ramasses se vend.'], [135, 128, 145]],
  [20, 50, 'Trouver son rythme', ['L’Almanax s’ouvre au niveau 20 : une offrande par jour donne de l’expérience, des kamas et un bonus.', 'Les chasses au trésor commencent aussi au niveau 20 : une bonne source de kamas pour les abonnés.', 'Fais les donjons de ton niveau avec leurs succès : ils donnent beaucoup d’expérience une fois chacun.'], [17, 65, 121, 181]],
  [50, 100, 'Devenir solide', ['Une monture s’équipe au niveau 60 avec l’abonnement : elle ajoute des caractéristiques en permanence.', 'Le trousseau de clefs ouvre chaque donjon gratuitement une fois par semaine, et se recharge le mardi.', 'Regarde les résistances des monstres avant un donjon : ton élément n’est pas toujours le bon.'], [31, 121, 56, 130]],
  [100, 150, 'Le milieu de partie', ['Au niveau 100, tu gagnes 1 PA : revois tes combinaisons de sorts et ton équipement.', 'Remplis les emplacements libres de Dofus avec des trophées : ils se fabriquent.', 'La forgemagie améliore un objet gardé longtemps : garde-la pour ceux que tu porteras vingt niveaux.'], [49, 130, 147, 37]],
  [150, 201, 'Viser haut', ['Les Dofus et les succès de donjons deviennent ta vraie progression : planifie-les dans « Dofus ».', 'Garde un second équipement pour les donjons où ton élément est mal placé.', 'Après le niveau 200 viennent les niveaux Oméga : l’expérience continue de servir.'], [24, 181, 172, 180]],
];
const HOT = [[21, 'S’équiper'], [33, 'Caractéristiques'], [67, 'Le combat'], [121, 'Donjons'], [69, 'Challenges'], [181, 'Succès'], [106, 'Commerce'], [145, 'Métiers'], [147, 'Forgemagie'], [15, 'Élevage'], [161, 'Se déplacer'], [132, 'Guilde']];
const roots = () => Object.keys(ST.G).map(Number).filter(i => !ST.G[i].p).sort((a, b) => ST.G[a].n.localeCompare(ST.G[b].n, 'fr'));
const gim = i => ST.G[i].i.map(x => `gd/${x}|it/${x}|mon/${x}`);
let GX = null; const gfind = q => { const n = Engine.norm(q); if (n.length < 2) return []; if (!GX) GX = Object.keys(ST.G).map(i => [+i, Engine.norm(ST.G[i].n), Engine.norm(ST.G[i].d)]); return GX.filter(x => x[1].includes(n) || (n.length > 3 && x[2].includes(n))).sort((a, b) => b[1].includes(n) - a[1].includes(n) || a[1].length - b[1].length).slice(0, 24).map(x => x[0]); };
const pageBtn = i => `<button class="cr" data-page="${i}"><span class="grow cut">${esc(ST.G[i].n)}</span>${ST.G[i].p ? `<span class="sm mut">${esc(ST.G[ST.G[i].p].n)}</span>` : ''}${mi('chevronRight')}</button>`;
const guideHits = () => { const l = gfind(ui.dq || ''); return l.length ? l.map(pageBtn).join('') : (ui.dq || '').length > 1 ? '<p class="mut sm" style="padding:6px">Aucune page ne parle de ça.</p>' : ''; };
function guides() {
  if (!stuffData()) return waitHtml; if (ui.page && ST.G[ui.page]) return guidePage(ui.page); const p = me();
  return `<section class="pan"><input type="search" id="dq" placeholder="Chercher dans le guide : tacle, havre-sac, forgemagie…" value="${esc(ui.dq || '')}" style="width:100%"><div id="dhits" class="gcols">${guideHits()}</div></section>
  <div class="paliers">${TIPS.map(([a, b, t, l, g]) => { const on = p.level >= a && p.level < b; return `<section class="pan pal ${on ? 'here' : ''} ${p.level >= b ? 'past' : ''}">${band(t, `<span class="sm">${on ? 'Tu es ici · ' : ''}niv. ${a} à ${b === 201 ? 200 : b}</span>`)}<ul class="tips">${l.map(x => `<li>${x}</li>`).join('')}</ul><div class="row wrap">${g.filter(i => ST.G[i]).map(i => `<button class="btn s" data-page="${i}">${esc(ST.G[i].n)}</button>`).join('')}</div></section>`; }).join('')}</div>
  <section class="pan">${band('L’essentiel')}<div class="hot">${HOT.filter(x => ST.G[x[0]]).map(([i, t]) => `<button data-page="${i}">${im((gim(i)[0] || 'ui/guide') + '|ui/guide')}<span>${t}</span></button>`).join('')}</div></section>
  <section class="pan">${band('Toutes les pages', '<span class="sm mut">Guide intégré à Dofus, lu sur ton PC</span>')}<div class="gcols">${roots().map(i => pageBtn(i)).join('')}</div></section>`;
}
function guidePage(i) {
  const g = ST.G[i], up = g.p ? ST.G[g.p] : null, ims = gim(i);
  return `<section class="pan gpage"><div class="row"><button class="btn ghost" data-page="${g.p || 0}">${mi('chevronLeft')} ${up ? esc(up.n) : 'Tous les guides'}</button></div><h1>${esc(g.n)}</h1>${ims.length ? `<div class="gims">${ims.map(x => im(x)).join('')}</div>` : ''}<div class="gtxt">${g.d ? rich(g.d) : ''}</div>${g.c.length ? `<h3 class="stp">Dans cette rubrique</h3><div class="gcols">${g.c.map(c => `<button class="cr" data-page="${c}"><span class="grow">${esc(ST.G[c].n)}</span>${mi('chevronRight')}</button>`).join('')}</div>` : ''}<p class="sm mut src">Texte du guide intégré à Dofus, © Ankama, lu dans ton jeu.</p></section>`;
}
