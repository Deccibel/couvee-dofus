'use strict';
/* global db, E, G, ui, me, esc, nf, pl, im, mi, it, band, gauge, egg, qrow, catName, zoneIm, pic, plans, pos, where */
// --- écran « Objectif » : tous les Dofus et un maximum de quêtes ----------------------------
const MOOD = {
  start: ['Couvée commence à te suivre', () => 'Après trois quêtes terminées, tu verras ici si elles te rapprochent de tes Dofus.'],
  good: ['Bonne direction', g => `${g.useful} de tes ${g.last} dernières quêtes servent à un Dofus.`],
  mid: ['Direction correcte, avec des détours', g => `${g.useful} de tes ${g.last} dernières quêtes servent à un Dofus. Les autres comptent pour ton total de quêtes.`],
  off: ['Tu t’éloignes des Dofus', g => `${g.useful ? `Seulement ${g.useful}` : 'Aucune'} de tes ${g.last} dernières quêtes ne sert à un Dofus. Elles comptent quand même pour ton total.`],
};
MOOD.off[1] = g => (g.useful ? `Seulement ${g.useful} de tes ${g.last} dernières quêtes ${g.useful > 1 ? 'servent' : 'sert'} à un Dofus.` : `Aucune de tes ${g.last} dernières quêtes ne sert à un Dofus.`) + ' Elles comptent quand même pour ton total.';
const moodIco = { start: 'target', good: 'checkboxActive', mid: 'flag', off: 'exclamationMark' };
const pc = (a, b) => (b ? Math.floor(a / b * 100) : 100);
// Vignette d'une zone : la première image de décor parmi ses quêtes
const catPic = {}; const catIm = c => catPic[c] || (catPic[c] = zoneIm(catName(c)) || Object.values(db.Q).filter(q => q.c === c && q.s.length).slice(0, 40).map(q => pic(q.id).big).find(x => x.startsWith('sug/')) || 'ui/quest');
const nextUseful = p => E.suggest(p, plans, { sort: 'mix', use: G.use }).filter(s => G.use.has(s.id));
// Bandeau rappelé sur « Maintenant »
function goalStrip() {
  const g = G; return `<button class="dir ${g.mood}" data-view="goal"><span class="dic">${mi(moodIco[g.mood])}</span><span class="grow"><b>${MOOD[g.mood][0]}</b><span class="sm mut blk">${g.mood === 'start' ? (g.todo ? `${pl(g.todo, 'quête utile', 'quêtes utiles')} à un Dofus à ton niveau` : 'Aucune quête de Dofus n’attend à ton niveau') : MOOD[g.mood][1](g)}</span></span>
    <span class="dst"><b>${g.own}<i>/${g.main.length}</i></b><span class="sm mut">Dofus</span></span><span class="dst"><b>${pc(g.pathDone, g.path)}<i> %</i></b><span class="sm mut">du chemin</span></span><span class="dst"><b>${nf(g.questsDone)}<i>/${nf(g.quests)}</i></b><span class="sm mut">quêtes</span></span></button>`;
}
function weekChart(g) {
  const max = Math.max(4, ...g.weeks.map(w => w.d + w.o)); if (g.weeks.filter(w => w.d + w.o).length < 2) return '';
  const d = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `<div class="leg sm"><span><i class="kd"></i>Pour un Dofus</span><span><i class="ko"></i>Autres quêtes</span></div><div class="wks" role="img" aria-label="Quêtes terminées par semaine">${g.weeks.map((w, i) => `<div class="wk" title="Semaine du ${d(w.t)}&#10;${w.d} pour un Dofus&#10;${pl(w.o, 'autre')}"><span class="n num">${w.d + w.o || ''}</span><span class="col">${w.o ? `<i class="ko" style="height:${w.o / max * 100}px"></i>` : ''}${w.d ? `<i class="kd" style="height:${w.d / max * 100}px"></i>` : ''}</span><span class="sm mut">${i === 7 ? 'cette sem.' : d(w.t)}</span></div>`).join('')}</div>`;
}
function goalView() {
  const p = me(), g = G, nx = nextUseful(p), first = g.road[0]; const all = p.goal !== 'free';
  const tile = (t, a, b, s, c) => `<div class="gt"><span class="sm mut">${t}</span><b class="bign">${nf(a)}<i> / ${nf(b)}</i></b>${gauge(b ? a / b : 0, c)}<span class="sm mut">${s}</span></div>`;
  const eta = g.pace > 0 && first ? Math.ceil((first.total - first.done) / g.pace) : 0;
  const cat = ui.moreCats ? g.cats : g.cats.slice(0, 18);
  return `<section class="pan"><div class="gts">${tile('Dofus obtenus', g.own, g.main.length, g.own ? 'hors Dofus d’événement' : 'le premier est le plus rapide', 'y')}${tile('Quêtes vers tous les Dofus', g.pathDone, g.path, `${pc(g.pathDone, g.path)} % du chemin`, 'y')}${tile('Toutes les quêtes', g.questsDone, g.quests, `${pc(g.questsDone, g.quests)} % de ce que ton perso peut faire`)}</div></section>
  <div class="play"><section class="pan">${band('Est-ce que j’avance bien ?')}<div class="verd ${g.mood}"><span class="dic l">${mi(moodIco[g.mood])}</span><div><h2>${MOOD[g.mood][0]}</h2><p class="mut">${MOOD[g.mood][1](g)}</p></div></div>
      <p style="margin:14px 0 6px"><b>À jour à ${pc(g.reachDone, g.reach)} % pour ton niveau</b></p>${gauge(g.reach ? g.reachDone / g.reach : 1, 'y')}<p class="sm mut" style="margin-top:6px">${g.todo ? `${pl(g.todo, 'quête utile', 'quêtes utiles')} à un Dofus ${g.todo > 1 ? 'sont faisables' : 'est faisable'} dès le niveau ${p.level}. ${g.reachDone / Math.max(1, g.reach) < .5 ? 'Fais-les avant de monter plus haut : ton niveau a de l’avance sur tes quêtes.' : 'Tes quêtes suivent bien ton niveau.'}` : 'Aucune quête de Dofus n’attend à ton niveau : monte de niveau pour ouvrir la suite.'}</p>
      ${weekChart(g)}${eta ? `<p class="sm" style="margin-top:8px">À ton rythme (${pl(Math.round(g.pace) || 1, 'quête Dofus', 'quêtes Dofus')} par semaine), ${esc(first.P.n)} dans environ ${pl(eta, 'semaine')}.</p>` : ''}</section>
    <section class="pan">${band('Pour rester dans la bonne direction')}<div class="ql">${nx.slice(0, 7).map(s => qrow(s.id, s)).join('') || '<div class="empty">Rien pour un Dofus à ton niveau : gagne un niveau avec les autres quêtes.</div>'}</div></section></div>
  <section class="pan">${band('La route vers tous les Dofus', `<span class="seg"><button data-goal="all" class="${all ? 'on' : ''}">Dans l’ordre conseillé</button><button data-goal="free" class="${all ? '' : 'on'}">Je choisis</button></span>`)}<p class="sm mut" style="margin-bottom:10px">${all ? 'Les trois premiers sont visés automatiquement. Dès qu’un Dofus est obtenu, le suivant prend sa place.' : 'Tu vises les Dofus que tu choisis dans « Mes Dofus ».'}</p>
    <div class="shelf">${g.road.map((x, i) => `<button class="egg ${p.aims.includes(x.P.id) ? 'aim' : ''}" data-dofus="${x.P.id}"><span class="lvb">${i + 1}</span>${egg(x.P, x.pct)}<span class="nm">${esc(x.P.n)}</span>${gauge(x.pct, 'y')}<span class="pc">${x.total - x.done === 1 ? '1 étape restante' : `${x.total - x.done} étapes`} · niv. ${x.lv}</span></button>`).join('') || '<div class="empty">Tous les Dofus sont obtenus.</div>'}</div></section>
  <section class="pan">${band('Toutes les quêtes, zone par zone', `<span class="num">${g.cats.filter(c => c.n === c.t).length}/${g.cats.length} finies</span>`)}<div class="zones">${cat.map(c => `<button class="zc ${c.n === c.t ? 'full' : ''}" data-cat="${c.c}">${im(catIm(c.c) + '|ui/quest')}<span class="grow"><b class="cut blk">${esc(catName(c.c))}</b>${gauge(c.n / c.t)}<span class="sm mut">${c.n}/${c.t}${c.n === c.t ? '' : c.open ? ` · ${c.open} à ton niveau` : ' · plus tard'}</span></span></button>`).join('')}</div>${g.cats.length > cat.length ? '<button class="btn ghost" data-act="cats">Voir toutes les zones</button>' : ''}</section>`;
}
