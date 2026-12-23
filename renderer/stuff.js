'use strict';
/* global api, db, E, S, ui, me, esc, nf, pl, im, mi, it, slot, band, gauge, breedName, save, render, srcText, zn, Engine, Gear, Icons, $, qrow */
// --- équipements, panoplies et caractéristiques ------------------------------------------------------
let ST = null, GR = null, stAsk = false, PL = new Map();
function stuffData() { if (ST) return true; if (!stAsk) { stAsk = true; api.stuff().then(d => { ST = d && d.E ? d : { E: {}, T: {}, B: {}, G: {}, A: {}, J: {} }; GR = Gear.create(ST); render(); }).catch(() => { stAsk = false; }); } return false; }
const waitHtml = '<div class="empty">Lecture des données du jeu…</div>';
const myEls = p => { const B = ST.B[p.breed]; return B ? Gear.advised(B, p.level) : []; };
const myEl = p => p.el || (myEls(p)[0] || { e: 1 }).e;
function gearOpts(p, level = p.level) {
  const B = ST.B[p.breed], el = myEl(p), x = B ? Gear.elements(B, level).find(z => z.e === el) : null, pt = B ? Gear.points(level, el, B.c) : { main: 0 };
  return { level, el, breed: p.breed, base: x ? x.base : 0, style: p.style || 'eq', nat: pt.main, sub: p.sub !== false, mount: level >= 60 && p.sub !== false, ban: p.ban };
}
function myPlan(p, level) { const o = gearOpts(p, level), k = JSON.stringify(o); if (!PL.has(k)) { if (PL.size > 12) PL.clear(); PL.set(k, GR.best(o)); } return PL.get(k); }
// « 16 à 20 Force », avec le signe et sans décimales
const effTxt = e => { const a = Math.min(e[1], e[2] === undefined ? e[1] : e[2]), b = Math.max(e[1], e[2] === undefined ? e[1] : e[2]); return `${nf(a)}${b !== a ? ` à ${nf(b)}` : ''} ${esc(((ST.A[e[0]] || {}).n || '').replace(/^Invocations$/, b === 1 ? 'Invocation' : 'Invocations'))}`; };
const effSort = l => l.slice().sort((a, b) => rankOf(a[0]) - rankOf(b[0])); const ORDER = [1, 23, 19, 11, 10, 15, 13, 14, 12, 25, 18, 16, 88, 89, 90, 91, 92, 86]; const rankOf = c => { const i = ORDER.indexOf(+c); return i < 0 ? 50 + +c : i; };
const effs = (l, n = 99) => effSort(l).slice(0, n).map(e => `<span class="ef ${e[1] < 0 ? 'neg' : ''}">${effTxt(e)}</span>`).join('');
let RW = null; const rewardOf = i => { if (!RW) { RW = new Map(); for (const q of Object.values(db.Q)) for (const s of q.s) for (const r of s.r || []) for (const x of r[4] || []) if (!RW.has(x[0])) RW.set(x[0], q.id); } return RW.get(+i); };
// Ingrédient hors de portée : on dit quand même quel monstre le lâche
const srcOf = (p, i) => { const s = E.source(p, i), I = db.I[i]; return s.ok || s.k === 'c' || !(I && I.dr && I.dr.length) ? srcText(s) : `Butin : ${I.dr.slice(0, 2).join(', ')}`; };
// Comment obtenir un équipement, en une ligne
function gearSrc(i) {
  const e = ST.E[i], R = db.R[i]; const m0 = (e.m || [])[0]; if (e.o & 1 && R && !(m0 && m0[1] >= 5)) return `Fabrication : ${R.j} niv. ${R.l}`; if (e.m && e.m.length) { const m = e.m[0]; return `Butin : ${m[0]}${m[1] ? ` (${String(m[1]).replace('.', ',')} %)` : ''}${m[2] ? `, ${m[2]}` : ''}`; }
  if (e.o & 4) { const q = rewardOf(i); return q ? `Récompense : « ${db.Q[q].n} »` : 'Récompense de quête'; } return e.s === 'fam' ? (/^(Dragodinde|Muldo|Volkorne)$/.test(e.t) ? 'Élevage ou hôtel de vente' : 'Familier à trouver en jouant') : 'Hôtel de vente ou contenu particulier';
}
const EICO = { 1: 'earth', 2: 'fire', 3: 'water', 4: 'wind' };
const elSeg = p => { const l = myEls(p), top = (l[0] || {}).e, cur = myEl(p); return `<span class="seg els">${[1, 2, 3, 4].map(e => `<button data-el="${e}" class="e${e} ${cur === e ? 'on' : ''}" ${e === top ? 'title="Conseillé pour ta classe à ton niveau"' : ''}>${mi(EICO[e])}${Gear.EL[e].n}${e === top ? ' ★' : ''}</button>`).join('')}</span>`; };
function gearRow(k, i, p) {
  const e = ST.E[i], own = (p.gear || {})[i], nm = Gear.SLOTS.find(s => s[0] === k)[1];
  return `<div class="gr ${own ? 'mine' : ''}"><button class="slot l" data-gear="${i}" title="${esc(e.n)}">${it(e.g)}</button><button class="grow gb" data-gear="${i}"><span class="sm mut">${nm} · niv. ${e.l}</span><b class="cut blk">${esc(e.n)}</b><span class="efs">${effs(e.e, 4)}</span><span class="sm mut cut blk">${esc(gearSrc(i))}</span></button><label class="chk sm" title="Je l’ai déjà"><input type="checkbox" data-gown="${i}" ${own ? 'checked' : ''}><span>J’ai</span></label></div>`;
}
function stuffView() {
  const p = me(); if (!stuffData()) return waitHtml; if (!p.breed || !ST.B[p.breed]) return `<div class="empty">Indique d’abord la classe de ton personnage.</div><button class="btn pri" data-edit="${p.id}">Choisir ma classe</button>`;
  const lv = ui.gl || p.level, r = myPlan(p, lv), own = p.gear || {}, el = Gear.EL[myEl(p)];
  const head = `<div class="own wrap">${elSeg(p)}<span class="seg">${Object.entries(Gear.STYLES).map(([k, t]) => `<button data-style="${k}" class="${(p.style || 'eq') === k ? 'on' : ''}">${t}</button>`).join('')}</span><span class="grow"></span><label class="row sm">Niveau <input type="number" id="glevel" min="1" max="200" value="${lv}" style="width:70px"></label>${ui.gl && ui.gl !== p.level ? '<button class="btn ghost s" data-act="glreset">Mon niveau</button>' : ''}</div>`;
  if (!r) return head + '<div class="empty">Aucun équipement connu à ce niveau.</div>';
  const need = GR.order(r, own), have = Object.values(r.build).filter(i => own[i]).length, n = Object.keys(r.build).length; const st = Object.entries(r.stats).filter(x => Math.round(x[1])).sort((a, b) => rankOf(a[0]) - rankOf(b[0]));
  const step = lv < 200 ? [Math.min(200, Math.floor(lv / 10) * 10 + 10), Math.min(200, Math.floor(lv / 10) * 10 + 20)].filter((x, i, l) => l.indexOf(x) === i) : [];
  return `${head}<div class="two w"><div class="stack"><section class="pan">${band(`Ton stuff ${el.n} conseillé`, `<span class="num">${have}/${n}</span>`)}<div class="grs">${Gear.SLOTS.filter(([k]) => r.build[k]).map(([k]) => gearRow(k, r.build[k], p)).join('')}</div>
    <p class="sm mut" style="margin-top:10px">Choisi parmi tous les objets fabriqués, lâchés par des monstres ou gagnés en quête à ton niveau, en comptant les bonus de panoplie. Un objet te déplaît ? Ouvre-le et écarte-le.</p>${r.build.fam ? '' : pets(p, lv, r.w)}${step.length ? `<div class="row wrap" style="margin-top:8px"><span class="sm mut">Préparer la suite</span>${step.map(x => `<button class="btn s" data-gl="${x}">Niveau ${x}</button>`).join('')}</div>` : ''}</section>
    <section class="pan">${band('Chercher un équipement')}<input type="search" id="gq" placeholder="Nom d’un objet ou d’une panoplie" value="${esc(ui.gq || '')}" style="width:100%"><div id="ghits" class="ql">${ghits()}</div></section></div>
  <div class="stack"><section class="pan">${band('À obtenir dans cet ordre')}${need.length ? `<ol class="todo">${need.map(x => `<li><button class="cr" data-gear="${x.i}">${slot(ST.E[x.i].g, 0, 's')}<span class="grow"><span class="cut blk">${esc(ST.E[x.i].n)}</span><span class="sm mut cut blk">${esc(gearSrc(x.i))}</span></span></button></li>`).join('')}</ol>` : '<p class="mut">Tu as tout. Regarde le palier suivant.</p>'}</section>
    <section class="pan">${band('Ce que ça donne')}<div class="stats">${st.map(([c, v]) => `<div class="${v < 0 ? 'neg' : ''}"><span>${esc(ST.A[c].n)}</span><b class="num">${v > 0 ? '+' : ''}${nf(Math.round(v))}</b></div>`).join('')}</div>${r.sets.length ? `<p class="sm mut" style="margin-top:8px">Bonus compris : ${r.sets.map(([s, k]) => `<button class="lnk" data-set="${s}">${esc(ST.T[s].n)} (${k} objets)</button>`).join(', ')}</p>` : ''}</section>
    <section class="pan">${band('Panoplies de ton niveau')}<div class="ql">${GR.sets(gearOpts(p, lv)).slice(0, 10).map(x => setRow(x.p, own)).join('') || '<p class="mut">Aucune à ce niveau.</p>'}</div></section></div></div>`;
}
// Les familiers se débloquent en jouant : le jeu ne dit pas où, on montre seulement les plus utiles
function pets(p, lv, w) { const l = Object.keys(ST.E).map(Number).filter(i => ST.E[i].t === 'Familier' && ST.E[i].l <= lv && !(p.ban || {})[i]).map(i => [i, GR.value(ST.E[i].e, w)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3); return l.length ? `<div class="pets"><p class="sm mut">Familier : les plus utiles pour toi. Le jeu ne dit pas comment les obtenir, vérifie dans ton interface de familiers.</p><div class="gcols">${l.map(([i]) => `<button class="cr" data-gear="${i}">${slot(ST.E[i].g, 0, 's')}<span class="grow"><span class="cut blk">${esc(ST.E[i].n)}</span><span class="sm mut cut blk">${effSort(ST.E[i].e).slice(0, 2).map(effTxt).join(', ')}</span></span></button>`).join('')}</div></div>` : ''; }
const setRow = (s, own = {}) => { const T = ST.T[s], h = T.i.filter(i => own[i]).length; return `<button class="cr set" data-set="${s}"><span class="grow"><span class="cut blk">${esc(T.n)}</span><span class="sm mut">niv. ${T.l} · ${h ? `${h}/` : ''}${T.i.length} objets</span></span><span class="mini4">${T.i.slice(0, 5).map(i => it(ST.E[i].g)).join('')}</span></button>`; };
let GN = null;
function ghits() {
  const n = Engine.norm(ui.gq || ''); if (n.length < 2) return ''; if (!GN) GN = [...Object.keys(ST.T).map(i => ['s', +i, Engine.norm(ST.T[i].n)]), ...Object.keys(ST.E).map(i => ['e', +i, Engine.norm(ST.E[i].n)])];
  return GN.filter(x => x[2].includes(n)).sort((a, b) => b[2].startsWith(n) - a[2].startsWith(n) || a[2].length - b[2].length).slice(0, 12).map(([k, i]) => k === 's' ? setRow(i, me().gear) : `<button class="cr" data-gear="${i}">${slot(ST.E[i].g, 0, 's')}<span class="grow cut">${esc(ST.E[i].n)}</span><span class="sm mut">${esc(ST.E[i].t)} · niv. ${ST.E[i].l}</span></button>`).join('') || '<p class="mut sm" style="padding:6px">Rien à ce nom.</p>';
}
const shead = (g, tag, t, extra = '') => `<div class="shead">${slot(g, 0, 'xl')}<div class="grow"><span class="sm mut">${tag}</span><h2>${esc(t)}</h2>${extra}</div><button class="x" data-act="close" aria-label="Fermer">${mi('cross')}</button></div>`;
function gearSheet(i) {
  const e = ST.E[i], p = me(), R = db.R[i], own = (p.gear || {})[i], ban = (p.ban || {})[i], r = myPlan(p, ui.gl || p.level), w = r && r.w; const sl = Gear.kind(e.s), same = Object.keys(ST.E).map(Number).filter(x => x !== +i && Gear.kind(ST.E[x].s) === sl && ST.E[x].l <= Math.max(e.l, p.level) && ST.E[x].l >= e.l - 15 && (ST.E[x].o & 3 || ST.E[x].s === 'fam') && !(p.ban || {})[x]).map(x => [x, GR.value(ST.E[x].e, w || {})]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `${shead(e.g, `${esc(e.t)} · niv. ${e.l}`, e.n)}<div class="row wrap" style="margin:14px 0"><button class="btn ${own ? '' : 'pri'}" data-gset="${i}">${own ? 'Je ne l’ai plus' : 'Je l’ai'}</button><button class="btn ghost" data-ban="${i}">${ban ? 'Le proposer à nouveau' : 'Ne plus me le proposer'}</button></div>
  ${e.l > p.level ? `<p class="sm warn">Il faut être niveau ${e.l}.</p>` : ''}${e.c ? `<p class="sm">Conditions : ${esc(Gear.condText(e.c, db.breeds))}</p>` : ''}
  <section>${band('Effets')}<div class="stats">${effSort(e.e).map(x => `<div class="${x[1] < 0 ? 'neg' : ''}"><span>${effTxt(x)}</span></div>`).join('')}${(e.d || []).map(d => `<div><span>${d[1]} à ${d[2]} ${d[3] ? 'vol de vie' : 'dommages'} ${['Neutre', 'Terre', 'Feu', 'Eau', 'Air'][d[0]]}</span></div>`).join('')}${(e.x || []).map(x => `<div><span>${esc(x)}</span></div>`).join('')}</div>${e.w ? `<p class="sm mut">${e.w[0]} PA · portée ${e.w[1] === e.w[2] ? e.w[2] : `${e.w[1]} à ${e.w[2]}`} · ${e.w[5]} par tour${e.w[3] ? ` · critique ${e.w[3]} %` : ''}</p>` : ''}</section>
  <section>${band('Comment l’obtenir')}${R ? `<p class="sm">${esc(R.j)} niveau ${R.l}. Un artisan peut le fabriquer si tu apportes les ingrédients.</p><div class="ing">${R.g.map(([g, n]) => db.I[g] ? `<div class="row">${slot(db.I[g].g, n, 's')}<span class="grow"><span class="cut blk">${n} × ${esc(db.I[g].n)}</span><span class="sm mut cut blk">${esc(srcOf(p, g))}</span></span></div>` : '').join('')}</div>` : ''}${(e.m || []).filter(m => !R || m[1] >= .5).map(m => `<div class="row mdr">${im(`mon/${m[4]}|ui/bestiary`)}<span class="grow"><span class="blk">${esc(m[0])}${m[3] ? ` <span class="mut">niv. ${m[3]}</span>` : ''}</span><span class="sm mut">${esc(m[2])}</span></span><b class="num">${m[1] ? `${String(m[1]).replace('.', ',')} %` : ''}</b></div>`).join('')}${e.o & 4 && rewardOf(i) ? qrow(rewardOf(i)) : ''}${!R && !(e.m || []).length && !(e.o & 4) ? `<p class="sm">${esc(gearSrc(i))}.</p>` : ''}</section>
  ${e.p ? `<section>${band('Sa panoplie')}${setRow(e.p, p.gear)}</section>` : ''}
  ${same.length ? `<section>${band('Au même emplacement')}<div class="ql">${same.map(([x]) => `<button class="cr" data-gear="${x}">${slot(ST.E[x].g, 0, 's')}<span class="grow"><span class="cut blk">${esc(ST.E[x].n)}</span><span class="sm mut cut blk">niv. ${ST.E[x].l} · ${effSort(ST.E[x].e).slice(0, 3).map(effTxt).join(', ')}</span></span></button>`).join('')}</div></section>` : ''}`;
}
function setSheet(s) {
  const T = ST.T[s], own = me().gear || {}; const l = T.b.map((b, n) => [n + 1, b]).filter(x => x[1].e.length);
  return `${shead(ST.E[T.i[0]].g, `Panoplie · niv. ${T.l}`, T.n)}<section>${band('Objets', `<span class="num">${T.i.filter(i => own[i]).length}/${T.i.length}</span>`)}<div class="ql">${T.i.map(i => `<button class="cr" data-gear="${i}">${slot(ST.E[i].g, 0, 's' + (own[i] ? ' ok' : ''))}<span class="grow"><span class="cut blk">${esc(ST.E[i].n)}</span><span class="sm mut cut blk">niv. ${ST.E[i].l} · ${esc(gearSrc(i))}</span></span></button>`).join('')}</div></section>
  <section>${band('Bonus')}${l.map(([n, b]) => `<div class="bns"><b class="num">${n}</b><span class="efs">${effs(b.e)}${(b.x || []).map(x => `<span class="ef">${esc(x)}</span>`).join('')}</span></div>`).join('')}</section>`;
}
function stuffClick(d) {
  const p = me();
  if (d.el) { p.el = +d.el === (myEls(p)[0] || {}).e ? 0 : +d.el; save(); render(); return true; }
  if (d.style) { p.style = d.style; save(); render(); return true; }
  if (d.gl) { ui.gl = +d.gl; render(); return true; }
  if (d.gear) { openSheet('e' + d.gear); return true; }
  if (d.set) { openSheet('s' + d.set); return true; }
  if (d.gset) { own(d.gset); return true; }
  if (d.ban) { p.ban = p.ban || {}; if (p.ban[d.ban]) delete p.ban[d.ban]; else p.ban[d.ban] = 1; save(); render(); return true; }
  return false;
}
const own = i => { const p = me(); p.gear = p.gear || {}; if (p.gear[i]) delete p.gear[i]; else p.gear[i] = 1; save(); render(); };
/* global openSheet */

// --- ma classe : rôle, élément, points et sorts ---------------------------------------------------------
const rich = t => esc(t).replace(/##([^#]*)##/g, '<h3>$1</h3>').replace(/##/g, '').replace(/\*\*([\s\S]*?)\*\*/g, '<b>$1</b>').replace(/\*\*/g, '').replace(/\[\[f:(\d+)\|([^\]]*)\]\]/g, (_, i, n) => (ST.G[i] ? `<button class="lnk in" data-page="${i}">${n}</button>` : n)).replace(/\[\[m:(-?\d+),(-?\d+)\|([^\]]*)\]\]/g, '<button class="lnk in" data-go="$1,$2">$3 [$1, $2]</button>').replace(/\n{3,}/g, '\n\n').split(/\n\n/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');
function klass() {
  const p = me(); if (!stuffData()) return waitHtml; const B = ST.B[p.breed]; if (!B) return `<div class="empty">Indique d’abord la classe de ton personnage.</div><button class="btn pri" data-edit="${p.id}">Choisir ma classe</button>`;
  const l = myEls(p), el = myEl(p), X = Gear.EL[el], pt = Gear.points(p.level, el, B.c), max = Math.max(...l.map(x => x.pa), 1), hub = Object.values(ST.G).find(g => g.n === 'Classe' && !g.p), pg = hub && hub.c.find(c => ST.G[c].n === breedName(p.breed));
  const nx = B.s.filter(s => s.l[0] > p.level).slice(0, 4); const f = ui.sf || 'all'; const sp = B.s.filter(s => f === 'all' || (f === 'now' ? s.l[0] <= p.level : s.el.some(g => g.some(x => x[0] === +f))));
  const card = s => { const g = Gear.grade(s, p.level), k = Math.max(0, g), d = s.el[k] || []; return `<div class="sp ${g < 0 ? 'off' : ''}">${im(`sp/${s.g}|ui/spells`)}<div class="grow"><b class="cut blk">${esc(s.n)}</b><span class="sm mut blk">${g < 0 ? `niveau ${s.l[0]} · ` : s.l[g + 1] ? `s’améliore au ${s.l[g + 1]} · ` : ''}${s.ap} PA · portée ${s.r[0] === s.r[1] ? s.r[1] : `${s.r[0]}-${s.r[1]}`}${s.t ? ` · ${s.t}/tour` : ''}</span><span class="efs">${d.map(x => `<span class="ef e${x[0]}">${x[1]} à ${x[2]} ${['Neutre', 'Terre', 'Feu', 'Eau', 'Air'][x[0]]}</span>`).join('')}</span><p class="sm desc">${esc(s.d.split('\n')[0])}</p></div></div>`; };
  return `<section class="chero"><div class="god" data-im="cls/bgSelect_${p.breed}"></div><div class="grow"><h1>${esc(breedName(p.breed))}</h1><p class="txt">${esc(B.d)}</p></div></section>
  <div class="two w"><div class="stack"><section class="pan">${band('Quel élément jouer')}<p class="sm mut" style="margin-bottom:8px">Dégâts de base de tes meilleurs sorts au niveau ${p.level}, par PA dépensé.</p>${l.map((x, i) => `<button class="elr e${x.e} ${x.e === el ? 'on' : ''}" data-el="${x.e}">${mi(EICO[x.e])}<b>${Gear.EL[x.e].n}</b>${gauge(x.pa / max)}<span class="num">${x.pa.toFixed(1).replace('.', ',')}</span><span class="sm mut">${pl(x.n, 'sort')}${i === 0 ? ' · conseillé' : ''}</span></button>`).join('')}<p class="sm mut" style="margin-top:8px">Le conseil compte aussi les sorts que tu auras d’ici le niveau ${Math.min(200, p.level + 30)}. Clique pour changer d’élément : le stuff et les points suivent.</p></section>
    <section class="pan">${band('Tes sorts', `<span class="seg">${[['all', 'Tous'], ['now', 'Débloqués'], [1, 'Terre'], [2, 'Feu'], [3, 'Eau'], [4, 'Air']].map(([k, t]) => `<button data-sf="${k}" class="${String(f) === String(k) ? 'on' : ''}">${t}</button>`).join('')}</span>`)}<div class="sps">${sp.map(card).join('') || '<p class="mut">Aucun sort.</p>'}</div></section></div>
  <div class="stack"><section class="pan">${band('Tes points de caractéristiques')}<p class="sm">${pt.all} points au niveau ${p.level} (5 par niveau).</p><div class="stats duo"><div><span>${X.st}</span><b class="num">${pt.main}</b></div><div><span>Vitalité</span><b class="num">${pt.vit}</b></div></div><p class="sm mut">${pt.main < 100 ? `Mets tout en ${X.st} : chaque point n’en coûte qu’un jusqu’à 100.` : pt.main < 200 ? `Au-delà de 100, un point de ${X.st} en coûte 2. ${p.level < 60 ? 'Le reste est plus utile en Vitalité pour l’instant.' : 'Cela reste rentable jusqu’à 200.'}` : `Au-delà de 200, un point de ${X.st} en coûte 3 : la Vitalité devient plus rentable${pt.main >= 300 ? ' une fois à 300' : ''}.`} Les parchemins de caractéristiques ajoutent jusqu’à 100 points par-dessus.</p><button class="btn s" data-page="33">Tout sur les caractéristiques</button></section>
    ${nx.length ? `<section class="pan">${band('Prochains sorts')}<div class="ql">${nx.map(s => `<div class="cr">${im(`sp/${s.g}|ui/spells`, 'spi')}<span class="grow cut">${esc(s.n)}</span><b class="num">niv. ${s.l[0]}</b></div>`).join('')}</div></section>` : ''}
    <section class="pan">${band('Rôles')}${B.r.filter(r => r[1] > 1).map(r => `<div class="rol"><span>${esc(r[0])}</span>${gauge(r[1] / 10, 'y')}${r[2] && r[2] !== 'Rôle' ? `<p class="sm mut">${esc(r[2])}</p>` : ''}</div>`).join('')}</section>
    ${pg ? `<section class="pan">${band('Bien jouer ta classe')}<div class="ql">${[pg, ...ST.G[pg].c].map(i => `<button class="cr" data-page="${i}"><span class="grow">${esc(ST.G[i].n)}</span>${mi('chevronRight')}</button>`).join('')}</div></section>` : ''}</div></div>`;
}
