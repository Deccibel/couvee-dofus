'use strict';
// Ouvre la vraie page du site pour quelques quêtes, hors écran : electron scripts/guide-test.js (demande Internet)
require('./_quiet');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.COUVEE_TEST = 'isole'; process.env.COUVEE_USERDATA = process.env.COUVEE_TRY || fs.mkdtempSync(path.join(os.tmpdir(), 'couvee-'));
const m = require('../src/main'); const { app } = require('electron'); const wait = ms => new Promise(r => setTimeout(r, ms)), out = path.join(__dirname, '..', 'shots'); fs.mkdirSync(out, { recursive: true });
app.whenReady().then(async () => {
  const bad = [], ok = (n, v) => { console.log(v ? 'ok  ' : 'KO  ', n); if (!v) bad.push(n); }; const js = s => m.win.webContents.executeJavaScript(s);
  const until = async (f, what) => { const t = Date.now(); while (!(await f().catch(() => 0))) { if (Date.now() - t > 20000) throw new Error('attente : ' + what); await wait(100); } };
  await until(() => js("!!document.querySelector('#modal .wel')||!!document.querySelector('main')"), 'accueil'); m.win.webContents.on('console-message', e => { if (e.level === 'error') bad.push(e.message); }); m.win.setSize(958, 1010);
  await js("S.profiles=[blank({id:'t',name:'Deccitest',breed:8,level:60,read:1})];S.current='t';document.querySelector('#modal').innerHTML='';refresh();follow(1998)");
  await js("document.querySelector('.acts [data-guide]').click()"); await until(async () => m.guide.view && /dofuspourlesnoobs/.test(m.guide.view.webContents.getURL()) && !m.guide.view.webContents.isLoadingMainFrame(), 'page'); const v = m.guide.view.webContents;
  const t = await v.executeJavaScript('document.title'); console.log('page :', v.getURL(), '|', t); ok('bonne page', /artempeth/i.test(t + v.getURL())); await wait(2500);
  ok('le site n’a pas accès à Couvée', await v.executeJavaScript('typeof window.api') === 'undefined'); ok('pas affichée à l’écran pendant le test', !m.guide.win.isVisible());
  const bar = await m.guide.win.webContents.executeJavaScript("document.querySelector('#gt').textContent+' | '+document.querySelector('#gu').textContent"); console.log('barre :', bar); ok('barre remplie', /Artempeth/.test(bar) && /dofuspourlesnoobs/.test(bar));
  fs.writeFileSync(path.join(out, 'g1-page.png'), (await v.capturePage()).toPNG()); fs.writeFileSync(path.join(out, 'g2-barre.png'), (await m.guide.win.webContents.capturePage()).toPNG()); fs.writeFileSync(path.join(out, 'g3-maintenant.png'), (await m.win.webContents.capturePage()).toPNG());
  const u0 = v.getURL(); await v.executeJavaScript("location.href='https://example.com/'").catch(() => {}); await wait(1500); ok('un autre site ne s’ouvre pas dedans', v.getURL() === u0);
  await js("openGuide(+Object.keys(db.Q).find(i=>db.Q[i].n==='Le monde à l\\'envers'),true)"); ok('page introuvable signalée', await js("/Pas de page/.test(document.querySelector('#toasts').textContent)"));
  await js('openGuide(1998,true)'); ok('au-dessus du jeu depuis la popup', m.guide.win.isAlwaysOnTop()); m.guide.act('close'); await wait(300); ok('fermée', !m.guide.win);
  console.log('erreurs :', bad.length ? bad : 'aucune'); app.exit(bad.length ? 1 : 0);
}).catch(e => { console.error(e); app.exit(1); });
