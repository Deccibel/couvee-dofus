'use strict';
/* global api, db, E, S, ui, me, esc, nf, pl, mi, it, slot, monIm, im, pos, inner, spots, questMap, render, objPic, thumb, qLeft */
// --- le détail d'une étape : où aller, quoi dire, quoi faire ----------------------------------------
const DT = new Map(); // consignes et dialogues, lus quête par quête
function detail(id) { if (DT.has(id)) return DT.get(id) || {}; DT.set(id, null); api.detail(id).then(d => { DT.set(id, d || {}); if (d) later(); }).catch(() => DT.delete(id)); return {}; }
let lateT = 0; const later = () => { clearTimeout(lateT); lateT = setTimeout(renderSoon, 20); };
const moi = t => esc(t).replace(/@moi/g, `<b>${esc(me().name || 'aventurier')}</b>`).replace(/\n/g, '<br>');
const dec = n => String(n).replace('.', ',');
// Réponses qui referment la discussion sans rien faire avancer.
const LEAVE = /^(s.en aller|partir\.?$|refuser|décliner|non\b|prendre congé|quitter|le laisser|la laisser|abandonner|renoncer)|(refuser et s.en aller|plus tard|une autre fois|pas intéressé|préférez? (ne pas|attendre|partir)|changer d.avis|rien à faire)/i;
const ways = (dx, dy) => [dx ? `${pl(Math.abs(dx), 'map')} vers la ${dx > 0 ? 'droite' : 'gauche'}` : '', dy ? `${pl(Math.abs(dy), 'map')} vers le ${dy > 0 ? 'bas' : 'haut'}` : ''].filter(Boolean).join(' et ');
const li = (ic, t) => `<li>${mi(ic)}<span>${t}</span></li>`;

function goLines(p) { // du zaap jusqu'à la porte
  if (!p) return []; const l = [], z = p.zp;
  if (p.x === undefined) return p.i ? [li('pin', `Dans ${esc(p.i.n)}`)] : [];
  if (z) { const far = z[3] !== p.w, w = far ? '' : ways(p.x - z[1], p.y - z[2]); l.push(li('zaap', `Zaap <b>${esc(z[0])}</b> [${z[1]}, ${z[2]}]`)); if (z[4] || w) l.push(li('arrowRight', `${w && !far ? `${w}` : 'Marche'} jusqu’en <b>[${p.x}, ${p.y}]</b>${z[4] > Math.abs(p.x - z[1]) + Math.abs(p.y - z[2]) ? `, avec un détour : ${pl(z[4], 'map')} de marche` : ''}`)); else l.push(li('pin', `Tu y es : <b>[${p.x}, ${p.y}]</b>`)); }
  else l.push(li('pin', `Va en <b>[${p.x}, ${p.y}]</b>${p.z ? `, ${esc(p.z)}` : ''}. Pas de zaap dans cette région.`));
  if (p.i) l.push(li('arrowRight', p.i.n === p.z ? 'Entre dans le bâtiment de cette map' : `Entre dans <b>${esc(p.i.n)}</b>, sur cette map`)); return l;
}
const EL = ['Neutre', 'Terre', 'Feu', 'Eau', 'Air'];
const zoneLine = z => { const s = db.S[z]; return s ? `${esc(s.n)}${pos(s.p)}` : ''; };
function monLines(i, q, one) {
  const m = db.M[i]; if (!m) return []; const l = [], D = m.dj && db.D[m.dj[0]], p = me();
  if (D) { l.push(li('dungeonRusher', `Boss du donjon <b>${esc(D.n)}</b>, conseillé niv. ${D.l}${D.m > 1 ? `, accessible dès le niv. ${D.m}` : ''} ${pos(D.p)}`)); if (D.key && D.key.length) l.push(li('lock', `Prévois ${D.key.filter(k => db.I[k[0]]).map(k => `${k[1]} × ${esc(db.I[k[0]].n)}`).join(', ')}, ou ton trousseau de clefs`)); }
  else if (m.zi && m.zi.length) l.push(li('pin', `Zone : ${m.zi.slice(0, 2).map(zoneLine).join(' ou ')}`)); else if (m.z) l.push(li('pin', `Zone : ${esc(m.z.join(', '))}`));
  if (q > 1) l.push(li('target', one ? `Les ${q} doivent être dans <b>le même combat</b> : choisis un groupe qui en contient au moins ${q}` : `${q} à vaincre, en autant de combats que tu veux`));
  if (m.l) l.push(li('spell', `Niv. ${m.l[0]}${m.l[1] !== m.l[0] ? ` à ${m.l[1]}` : ''}${m.hp ? `, ${nf(m.hp[0])}${m.hp[1] !== m.hp[0] ? ` à ${nf(m.hp[1])}` : ''} PV` : ''}${m.l[0] > p.level + 15 ? ' : <b class="warn">trop fort pour toi seul, viens accompagné</b>' : ''}`));
  if (m.re) { const lo = Math.min(...m.re), hi = Math.max(...m.re); if (lo !== hi) l.push(li('target', `Frappe en <b>${m.re.map((r, k) => r === lo ? EL[k] : '').filter(Boolean).join(' ou ')}</b> (${lo} % de résistance), évite ${m.re.map((r, k) => r === hi ? EL[k] : '').filter(Boolean).join(' et ')} (${hi} %)`)); }
  return l;
}
function itemLines(i, q, deep = 0) {
  const I = db.I[i]; if (!I) return []; const p = me(), have = p.bag[i] || 0, s = E.source(p, i), R = db.R[i], l = [];
  if (s.k === 'h') l.push(li('pin', `Récolte ${q} × ${esc(I.n)} : ${esc(db.jobs[s.j])} niv. ${s.l}${s.z ? `, ${zoneLine(s.z[0])}` : ''}`));
  else if (R) l.push(li('recipe', `Fabrique ${q} × ${esc(I.n)} : ${esc(R.j)} niv. ${R.l}<span class="bag">${R.g.filter(g => db.I[g[0]]).map(g => slot(db.I[g[0]].g, g[1] * q, 's', `${g[1] * q} × ${db.I[g[0]].n}`)).join('')}</span><span class="sm mut blk">${R.g.filter(g => db.I[g[0]]).map(g => `${g[1] * q} × ${esc(db.I[g[0]].n)}`).join(', ')}</span>`));
  if (I.dm) for (const [k, c] of I.dm.slice(0, 2)) { const m = db.M[k]; if (m) l.push(li('target', `Bats <b>${esc(m.n)}</b>${c ? ` (${dec(c)} % de chance)` : ''}${m.zi ? `, ${zoneLine(m.zi[0])}` : ''}`)); }
  if (!l.length) l.push(li('chest', I.qi ? `${esc(I.n)} s’obtient pendant la quête` : `${esc(I.n)} : à acheter à l’hôtel de vente, ou reçu pendant la quête`)); else if (!I.qi && !deep) l.push(li('kamas', 'Ou achète-le à l’hôtel de vente'));
  if (have) l.push(li('checkboxActive', `Tu en as noté ${have} dans « Préparer »`)); return l;
}
// Ce que dit le personnage et ce qu'il faut répondre
function talkHtml(d, key, npc) {
  const v = d.v || {}; let x = v[key], shared = Object.values(v).some(y => y.same === String(key) || y.same === +key); if (x && x.same) { x = v[x.same]; shared = true; } if (!x || !x.length) return '';
  const blocks = x.flatMap(s => s.b.map(b => ({ m: b[0], r: b[1], s: s.s }))), sure = x.some(s => s.s); const seen = new Set();
  const reps = blocks.flatMap(b => b.r.map(t => ({ t, s: b.s }))).filter(r => (sure && !LEAVE.test(r.t)) || (!seen.has(r.t) && seen.add(r.t))); let n = 0;
  const line = r => { const bye = LEAVE.test(r.t); return `<li class="${bye ? 'bye' : ''}"><span class="n">${bye ? '×' : sure ? ++n : '›'}</span><span>${moi(r.t)}${bye ? '<span class="sm blk">Ferme la discussion</span>' : ''}</span></li>`; };
  const main = sure ? reps : reps.slice(0, 12);
  return `${reps.length ? `<h4>${mi('chat')}${sure ? 'Réponds dans cet ordre' : 'Réponses possibles'}</h4><ol class="say">${main.map(line).join('')}</ol>${reps.length > 1 ? `<p class="sm mut">${shared || !sure ? `Ces répliques couvrent toute la discussion avec ${esc(npc)} : seules celles de ton étape s’affichent en jeu.` : 'Si une réponse n’apparaît pas en jeu, passe à la suivante.'}</p>` : ''}` : `<p>${mi('chat')} Parle-lui et va au bout de la discussion.</p>`}
    <details class="dlg-txt"><summary>Lire ce que dit ${esc(npc)}</summary>${blocks.map(b => `<p>${moi(b.m)}</p>`).join('')}</details>`;
}
const TALK = new Set([1, 2, 3, 9, 12]);
const npcOf = o => (/(?:Aller voir|Retourner voir|Montrer à|Ramener à|Rapporter à) (.+?)(?: : |$)/.exec(o.n) || [])[1] || 'ce personnage';
// Tout ce qu'on sait d'un objectif
function how(id, o, si) {
  const d = detail(id), l = [], go = goLines(o.p), q = db.Q[id]; let act = [];
  if (o.t === 2 || o.t === 3) act = [li('chat', `${o.t === 2 ? 'Montre' : 'Donne'} <b>${o.q} × ${esc((db.I[o.it] || {}).n || '')}</b> à ${esc(npcOf(o))}${o.t === 2 ? ' : tu le gardes' : ''}`), ...itemLines(o.it, o.q)];
  else if (o.t === 6 || o.t === 14 || o.t === 16) act = monLines(o.mo, o.q, o.one);
  else if (o.t === 12) act = [li('chest', 'Équipe une pierre d’âme assez puissante et lance le sort Capture d’âmes pendant le combat, avant d’achever le monstre'), ...monLines(o.mo, o.q, 0)];
  else if (o.t === 17) act = itemLines(o.it, o.q);
  else if (o.t === 4 || o.t === 5) act = [li('world', 'L’étape se valide dès que tu entres au bon endroit')];
  const hint = (d.h && d.h[o.id]) || (d.g && (o.t === 0 || q.s[si].o[0] === o) && d.g[si]) || ''; // la consigne d'une étape à plusieurs objectifs n'est rappelée qu'au premier
  const talk = TALK.has(o.t) ? talkHtml(d, o.id, npcOf(o)) : '';
  if (go.length) l.push(`<h4>${mi('pin')}Y aller</h4><ul class="do">${go.join('')}</ul>`);
  if (talk) l.push(talk); else if (o.t === 1 || o.t === 9) l.push(`<h4>${mi('chat')}Quoi dire</h4><p>Parle à <b>${esc(npcOf(o))}</b> et choisis à chaque fois la réponse qui continue la discussion. Le jeu ne contient pas de texte rattaché à cette étape.</p>`);
  if (act.length) l.push(`<h4>${mi('target')}Quoi faire</h4><ul class="do">${act.join('')}</ul>`);
  const desc = !hint && !act.length && !talk && q.s[si] && q.s[si].d; if (hint) l.push(`<h4>${mi('objectiveQuestPrincipal')}Consigne donnée en jeu</h4><blockquote>${moi(hint)}</blockquote>`); else if (desc) l.push(`<h4>${mi('objectiveQuestPrincipal')}Consigne donnée en jeu</h4><blockquote>${moi(desc)}</blockquote>`);
  if (o.t === 0) l.push(`<p class="sm mut">${hint ? "" : "Le jeu n’en dit pas plus sur cette action. "}${guideBtn(id)}</p>`);
  return l.join('');
}
const guideBtn = id => `<button class="lnk" data-guide="${id}">Voir le guide Dofus pour les Noobs</button>`;
const guideBig = id => `<button class="btn gb" data-guide="${id}" title="Ouvre la page de cette quête sur dofuspourlesnoobs.com">${mi('parchment')}Guide Dofus pour les Noobs</button>`;
async function openGuide(id, over) { const r = await api.guide(id, over); if (!r || !r.found) toast('Pas de page trouvée pour cette quête : une recherche s’ouvre dans ton navigateur.'); }
function startHow(id) { const q = db.Q[id], sp = q.sp && q.sp[0]; if (!sp) return ''; const t = talkHtml(detail(id), 'start', sp.npc); return `${goLines(sp.p).length ? `<h4>${mi('pin')}Y aller</h4><ul class="do">${goLines(sp.p).join('')}</ul>` : ''}${t || `<h4>${mi('chat')}Quoi dire</h4><p>Parle à <b>${esc(sp.npc)}</b> et accepte la quête.</p>`}`; }

// --- popup de suivi, au premier plan ---------------------------------------------------------------
const flat = id => db.Q[id].s.flatMap((s, si) => s.o.map(o => ({ o, si, s })));
let popKey = '', popAt = null; // étape regardée quand ce n'est pas l'étape en cours
function currentQuest(sug) // la même que sur l'écran « Maintenant »
 { const p = me(), act = Object.keys(p.active).map(Number).filter(i => db.Q[i] && !p.done[i]); const f = p.follow && !p.done[p.follow] ? p.follow : act[0]; if (f) return { id: f, pick: false, act }; const s = sug; return { id: s.length ? s[0].id : 0, pick: true, act }; }
function popupView() {
  const p = me(); if (!p) return null; const c = currentQuest(popSug()), id = c.id; if (!id) return { title: 'Couvée', html: '<div class="empty">Plus aucune quête disponible à ton niveau.</div>', map: null };
  const q = db.Q[id], l = flat(id), cur = c.pick ? -1 : l.findIndex(e => !p.obj[e.o.id]); if (popKey !== id + ':' + cur) { popKey = id + ':' + cur; popAt = null; }
  const i = popAt === null ? cur : Math.max(-1, Math.min(l.length - 1, popAt)), e = l[i], sp = q.sp && q.sp[0], done = l.filter(x => p.obj[x.o.id]).length; const next = l[i + 1];
  const P = e ? e.o.p : sp && sp.p, ok = e && p.obj[e.o.id]; const ai = c.act.indexOf(id), m = questMap('pop', id);
  const html = `<div class="ph"><button class="x" data-p="prevq" ${c.act.length > 1 ? '' : 'disabled'} title="Quête précédente">${mi('chevronLeft')}</button><div class="grow"><b class="cut blk">${esc(q.n)}</b><span class="sm mut">${c.pick ? 'Conseillée' : `${done}/${l.length} étapes`} · niv. ${q.l}${c.act.length > 1 ? ` · quête ${ai + 1} sur ${c.act.length}` : ''}</span></div><button class="x" data-p="nextq" ${c.act.length > 1 ? '' : 'disabled'} title="Quête suivante">${mi('chevronRight')}</button></div>
    <span class="bar"><i style="width:${l.length ? done / l.length * 100 : 0}%"></i></span>
    <div class="pc"><div class="pt"><span class="op">${e ? objPic(e.o) : mi('exclamationMark')}</span><div class="grow"><span class="sm mut">${i < 0 ? 'Départ' : `Étape ${i + 1} sur ${l.length}`}${i === cur ? '' : ok ? ' · faite' : ' · à venir'}</span><h2>${e ? esc(e.o.n) : sp ? `Parle à ${esc(sp.npc)} pour prendre la quête` : 'Prends la quête'}</h2></div>${pos(P)}</div>
    ${guideBig(id)}<div class="how">${e ? how(id, e.o, e.si) : startHow(id)}</div>${next ? `<p class="nx sm"><span class="mut">Ensuite :</span> ${esc(next.o.n)}</p>` : ''}</div>`;
  const foot = `<button class="btn s" data-p="back" ${i > (sp ? -1 : 0) ? '' : 'disabled'} title="Étape précédente">${mi('chevronLeft')}</button>${c.pick ? `<button class="btn pri grow" data-p="follow" data-v="${id}">J’ai pris la quête</button>` : i !== cur ? `${ok ? `<button class="btn ghost s" data-p="ok" data-v="${e.o.id}" data-of="${id}">Pas faite</button>` : ''}<button class="btn grow" data-p="now">Étape en cours</button>` : e ? `<button class="btn pri grow" data-p="ok" data-v="${e.o.id}" data-of="${id}">Étape faite</button>` : `<button class="btn pri grow" data-p="done" data-v="${id}">Quête terminée</button>`}<button class="btn s" data-p="fwd" ${i < l.length - 1 ? '' : 'disabled'} title="Étape suivante">${mi('chevronRight')}</button>`;
  return { title: q.n, line: e ? e.o.n : sp ? `Parle à ${sp.npc}` : q.n, html, foot, key: `${id}:${i}`, map: m ? { w: m.w, pins: m.pins.map(({ el, ...x }) => x), key: m.key, path: true } : null };
}
let sugKey = '', sugVal = []; const popSug = () => { const p = me(), k = `${p.id}|${p.level}|${Object.keys(p.done).length}|${Object.keys(p.active).length}|${Object.keys(p.skip).length}|${ui.sort}|${p.aims}`; if (k !== sugKey) { sugKey = k; sugVal = E.suggest(p, plans, { sort: ui.sort, use: G.use }); } return sugVal; };
const pushPopup = () => { if (S && S.settings.popup && S.profiles.length) api.popupView(popupView()); };
function togglePopup(on) { S.settings.popup = on === undefined ? !S.settings.popup : on; api.save(S); api.popup(S.settings.popup); render(); }
api.onPopupAct(a => {
  if (!db || !S.profiles.length) return; const p = me(), c = currentQuest(popSug()), at = c.act.indexOf(c.id);
  if (a.p === 'ready') pushPopup();
  else if (a.p === 'back' || a.p === 'fwd') { const l = c.id ? flat(c.id) : [], cur = c.pick ? -1 : l.findIndex(e => !p.obj[e.o.id]); popAt = Math.max(-1, Math.min(l.length - 1, (popAt === null ? cur : popAt) + (a.p === 'fwd' ? 1 : -1))); if (popAt === cur) popAt = null; pushPopup(); }
  else if (a.p === 'now') { popAt = null; pushPopup(); }
  else if (a.p === 'nextq' || a.p === 'prevq') { if (c.act.length < 2) return; p.follow = c.act[(at + (a.p === 'nextq' ? 1 : -1) + c.act.length) % c.act.length]; save(); render(); }
  else if (a.p === 'follow' && db.Q[a.v]) { p.follow = +a.v; p.active[a.v] = 1; save(); refresh(); render(); }
  else if (a.p === 'ok' && db.Q[a.of]) { popAt = null; tickObj(+a.v, +a.of); }
  else if (a.p === 'done' && db.Q[a.v]) finish([+a.v]);
  else if (a.p === 'go') { const [x, y] = a.v.split(','); copyPos(x, y); }
  else if (a.p === 'guide') openGuide(+a.v, true);
  else if (a.p === 'closed') { S.settings.popup = false; api.save(S); render(); }
});
