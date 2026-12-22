'use strict';
// Parcourt l'appli hors écran et enregistre des captures : electron scripts/shots.js
require('./_quiet');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.COUVEE_TEST = '1'; process.env.COUVEE_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'couvee-'));
const m = require('../src/main'); const { app } = require('electron');
const out = path.join(__dirname, '..', 'shots'); fs.mkdirSync(out, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await wait(300); const w = m.win; const errs = []; w.webContents.on('console-message', e => { if (['warning', 'error'].includes(e.level)) errs.push(e.message); });
  const js = c => w.webContents.executeJavaScript(c).catch(e => { throw new Error(c.slice(0, 80) + ' → ' + e.message); });
  const snap = async n => { await wait(450); fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
  const click = s => js(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)throw new Error('absent');e.click()})()`);
  const t0 = Date.now(); while (!(await js("!!document.querySelector('#modal form')"))) { if (Date.now() - t0 > 30000) throw new Error('accueil absent'); await wait(150); }
  console.log('accueil en', Date.now() - t0, 'ms'); await snap('1-accueil');
  await js("f1.value='Testeur';f2.value='8';f3.value='32';document.querySelector('[data-ser=\"1378\"]').checked=true;document.querySelector('#modal form').requestSubmit()");
  await wait(600); await snap('2-maintenant');
  await click('[data-follow]'); await click('.obj .box'); await snap('3-suivie');
  await click('[data-view=dofus]'); await snap('4-dofus');
  await click('[data-dofus="8"]'); await snap('5-emeraude');
  await click('main .q'); await snap('6-fiche'); await click('[data-act=close]');
  await click('[data-view=quests]'); await snap('7-quetes'); await click('[data-view=prep]'); await snap('8-preparer'); await click('[data-view=settings]'); await snap('9-reglages');
  // lecture simulée du chat
  const before = await js("Object.keys(me().done).length");
  await js("onScan({mode:'chat',ok:true,game:true,title:'Testeur - Iop - 3.8.4.9 - Release',lines:['[12:01] Nouvelle quête : Les principes d\\'Archie m\\'aident','[12:04] Quête terminée : Les principes d\\'Archie m\\'aident']})");
  console.log('chat simulé : +', (await js("Object.keys(me().done).length")) - before, 'état', await js('watch.state'));
  await js("[...document.querySelectorAll('.toast button')].pop().click()"); console.log('annulé :', (await js("Object.keys(me().done).length")) === before);
  await js("onScan({mode:'chat',ok:true,game:true,title:'Autre - Crâ - 3.8.4.9 - Release',lines:['Quête terminée : On marche sur des œufs']})"); console.log('autre personnage ignoré :', !(await js('me().done[1959]||false')));
  await js("act('mini')"); await wait(300); await snap('10-compact'); await js("act('mini')");
  for (const l of [1, 60, 120, 199, 200]) { await js(`setLevel(${l});me().aims=db.P.map(p=>p.id);refresh();for(const v of ['now','dofus','quests','prep'])(view=v,dofusId=null,render());for(const p of db.P)(view='dofus',dofusId=p.id,render())`); }
  await js("for(const i in db.Q){sheetId=+i;sheet()}"); console.log('toutes les fiches et plans affichés');
  console.log('débordement horizontal :', await js("document.documentElement.scrollWidth>innerWidth"));
  await wait(500); const st = JSON.parse(fs.readFileSync(path.join(process.env.COUVEE_USERDATA, 'progression.json'))); console.log('sauvegarde :', st.profiles.length, 'personnage,', Object.keys(st.profiles[0].done).length, 'quêtes'); console.log('erreurs :', errs.length ? errs : 'aucune'); app.exit(errs.length ? 1 : 0);
});
