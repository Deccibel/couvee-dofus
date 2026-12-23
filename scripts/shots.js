'use strict';
// Parcourt l'appli hors écran et enregistre des captures : electron scripts/shots.js [largeur] [captures|balayage]
// « captures » photographie les écrans, « balayage » affiche toutes les classes, fiches et pages ; sans précision, les deux.
require('./_quiet');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.COUVEE_TEST = 'isole'; process.env.COUVEE_USERDATA = process.env.COUVEE_USERDATA || fs.mkdtempSync(path.join(os.tmpdir(), 'astrolabe-'));
const W = +process.argv.find(a => /^\d{3,4}$/.test(a)) || 1240; const DO = k => !['captures', 'balayage'].some(x => process.argv.includes(x)) || process.argv.includes(k); fs.mkdirSync(process.env.COUVEE_USERDATA, { recursive: true }); for (const x of ['partage.json', 'partage.json.bak', 'progression.json.bak']) fs.rmSync(path.join(process.env.COUVEE_USERDATA, x), { force: true }); fs.writeFileSync(path.join(process.env.COUVEE_USERDATA, 'progression.json'), JSON.stringify({ v: 1, profiles: [], current: null, settings: { bounds: { width: W, height: 860 } } }));
const m = require('../src/main'); const { app } = require('electron');
const out = path.join(__dirname, '..', 'shots', String(W)); fs.mkdirSync(out, { recursive: true }); const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await wait(300); const w = m.win; const errs = []; w.webContents.on('console-message', e => { if (['warning', 'error'].includes(e.level)) errs.push(e.message); });
  const await_errs = (c, e) => { throw new Error(c.slice(0, 90) + ' → ' + e.message + '\n' + errs.join('\n')); };
  const js = c => w.webContents.executeJavaScript(c).catch(e => { await_errs(c, e); });
  const snap = async n => { await wait(800); if (await js('document.documentElement.scrollWidth>innerWidth||document.querySelector("main")&&document.querySelector("main").scrollWidth>document.querySelector("main").clientWidth+1')) errs.push('débordement : ' + n); fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
  const click = s => js(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)throw new Error('absent');e.click()})()`); const go = v => click(`.nav[data-view=${v}]`); const down = y => js(`document.querySelector('main').scrollTo(0,${y})`);
  const t0 = Date.now(); while (!(await js("!!document.querySelector('#modal .wel')"))) { if (Date.now() - t0 > 40000) throw new Error('accueil absent'); await wait(150); } console.log('prêt en', Date.now() - t0, 'ms');
  await snap('00-bienvenue'); await click('[data-act=manual]'); for (let i = 0; i < 40 && !(await js("!!document.querySelector('#f1')")); i++) await wait(150);
  await js("f1.value='Testeur';f2.value='21';f3.value='23';document.querySelector('#modal form').requestSubmit()"); await wait(700);
  await js("(()=>{const p=me();p.read=1;Object.values(db.Q).filter(q=>q.c===19).slice(0,18).forEach(q=>E.closure(p,q.id).forEach(i=>p.done[i]=1));p.jl={28:20,26:10};save();refresh();render()})()");
  if (DO('captures')) { await snap('01-accueil'); await down(700); await snap('01b-accueil');
  await go('zones'); await snap('02-zones'); await click('.zc'); await snap('02b-zone'); await click('main .q'); await snap('02c-quete'); await click('#sheet [data-act=close]');
  await go('dofus'); await snap('03-objectif'); await click('[data-dt=all]'); await snap('03b-dofus'); await click('[data-dofus="8"]'); await snap('03c-emeraude'); await go('dofus'); await click('[data-dt=prep]'); await snap('03d-reunir');
  await go('stuff'); await snap('04-stuff'); await down(700); await snap('04b-stuff'); await click('.gr [data-gear]'); await snap('04c-objet'); await click('#sheet [data-act=close]'); await click('[data-set]'); await snap('04d-panoplie'); await click('#sheet [data-act=close]');
  await click('[data-gown]'); await js("ui.gl=120;render();gq.value='gelano';gq.dispatchEvent(new Event('input',{bubbles:true}))"); await down(0); await snap('04e-stuff120');
  await go('klass'); await snap('05-classe'); await down(700); await snap('05b-classe'); await go('jobs'); await snap('06-metiers'); await down(650); await snap('06b-metiers'); await click('main [data-kit]'); await snap('06c-objet'); await click('#sheet [data-act=close]');
  await go('kamas'); await snap('07-kamas'); await go('map'); await wait(500); await snap('08-carte'); await go('guides'); await snap('09-guides'); await down(900); await snap('09b-guides'); await click('[data-page="121"]'); await snap('09c-page'); await go('settings'); await snap('10-reglages'); }
  if (DO('balayage')) {
  await js("p0=JSON.stringify(me());for(const l of [1,10,60,100,150,200])for(const b of db.breeds.map(b=>b.id)){me().breed=b;setLevel(l);refresh();for(const v of ['home','stuff','klass'])(view=v,render())}");
  for (const l of [1, 60, 120, 199, 200]) await js(`setLevel(${l});me().aims=db.P.map(p=>p.id);refresh();for(const v of Object.keys(VIEWS))(view=v,dofusId=null,ui.zone=0,ui.page=0,render());for(const t of ['goal','all','prep'])(view='dofus',ui.dt=t,render());for(const p of db.P)(dofusId=p.id,render());dofusId=null`);
  await js("for(const j of jobIds())for(const l of [1,50,120,200]){me().jl={[j]:l};ui.job=j;view='jobs';render()}"); console.log('classes, niveaux, Dofus et métiers affichés');
  await js("view='guides';for(const i in ST.G){ui.page=+i;render()}"); await js("view='zones';for(const z of E.zones(me())){ui.zone=z.c;render()}"); await js("view='home';render();for(const i in db.Q){sheetId=+i;sheet()}");
  await js("for(const i in ST.T)openSheet('s'+i);Object.keys(ST.E).filter((_,n)=>n%5===0).forEach(i=>openSheet('e'+i));Object.keys(db.I).filter((_,n)=>n%25===0).forEach(i=>openSheet('i'+i))"); console.log('pages, zones et fiches affichées');
  const bad = await js("(()=>{const r=[];for(const i in ST.G){const t=guidePage(+i);if(/undefined|\\[\\[|\\*\\*|NaN/.test(t.replace(/data-im=\"[^\"]*\"/g,'')))r.push(i+' '+ST.G[i].n)}return r})()"); if (bad.length) errs.push('pages mal écrites : ' + bad.slice(0, 8).join(', ')); }
  await wait(500); const st = JSON.parse(fs.readFileSync(path.join(process.env.COUVEE_USERDATA, 'progression.json'))); console.log('sauvegarde :', st.profiles.length, 'personnage'); console.log('erreurs :', errs.length ? [...new Set(errs)] : 'aucune'); app.exit(errs.length ? 1 : 0);
});
