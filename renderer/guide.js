'use strict';
/* global Icons */
// Barre de la fenêtre de guide ; la page du site s'affiche en dessous, telle quelle.
const $ = s => document.querySelector(s);
window.api.onGuideState(s => { $('#gt').textContent = s.title; $('#gu').textContent = s.url; $('#gp').classList.toggle('lit', s.pin); $('[data-g=back]').disabled = !s.back; $('#gm').textContent = s.error || 'Ouverture de la page…'; });
document.addEventListener('click', e => { const t = e.target.closest('[data-g]'); if (t) window.api.guideAct(t.dataset.g); });
(async () => { try { const f = await window.api.fonts(); await Promise.all(Object.entries(f).map(async ([n, d]) => { const [fam, w] = n.split('-'); document.fonts.add(await new FontFace(fam, Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer, { weight: { Regular: '400', Medium: '500', SemiBold: '600', Bold: '700' }[w] }).load()); })); } catch {} Icons.scan(document.body); window.api.guideAct('ready'); })();
