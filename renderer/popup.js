'use strict';
/* global Icons, MapView */
// Fenêtre de suivi : elle affiche ce que la fenêtre principale lui envoie et lui renvoie les clics.
const $ = s => document.querySelector(s); let view = null, map = null, worlds = null, last = '', fold = false, showMap = true;
let tT = 0; const say = t => { document.querySelectorAll('.ptoast').forEach(e => e.remove()); const e = document.createElement('div'); e.className = 'ptoast'; e.textContent = t; document.body.append(e); clearTimeout(tT); tT = setTimeout(() => e.remove(), 2200); };
function draw() {
  if (!view) return; const top = $('#pbody').scrollTop, open = [...document.querySelectorAll('#pbody details')].map(d => d.open);
  $('#pt').textContent = fold ? view.line || view.title : 'Suivi de quête'; $('#pbody').innerHTML = view.html; $('#pfoot').innerHTML = view.foot || '';
  if (last === view.key) { $('#pbody').scrollTop = top; document.querySelectorAll('#pbody details').forEach((d, i) => { d.open = !!open[i]; }); } else $('#pbody').scrollTop = 0; last = view.key;
  document.body.classList.toggle('fold', fold); document.body.classList.toggle('nomap', !showMap || !view.map);
  if (view.map && showMap && worlds && !fold) { if (!map) { map = new MapView(worlds); $('#pmap').append(map.el); } map.set(view.map); }
  Icons.scan(document.body);
}
window.api.onPopupView(v => { view = v; draw(); });
window.api.onPopupState(s => { if (s.worlds) worlds = s.worlds; fold = !!s.fold; showMap = s.map !== false; draw(); });
document.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset; if (d.p) window.api.popupAct({ p: d.p, v: d.v, of: d.of }); else if (d.go) { say(`/travel ${d.go} copié`); window.api.popupAct({ p: 'go', v: d.go }); } else if (d.guide) window.api.popupAct({ p: 'guide', v: d.guide }); });
(async () => { try { const f = await window.api.fonts(); await Promise.all(Object.entries(f).map(async ([n, d]) => { const [fam, w] = n.split('-'); document.fonts.add(await new FontFace(fam, Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer, { weight: { Regular: '400', Medium: '500', SemiBold: '600', Bold: '700' }[w] }).load()); })); } catch {} window.api.popupAct({ p: 'ready' }); })();
