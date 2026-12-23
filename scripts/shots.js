'use strict';
// Parcourt l'appli hors écran et enregistre des captures : electron scripts/shots.js
require('./_quiet');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.COUVEE_TEST = 'isole'; process.env.COUVEE_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'couvee-'));
const m = require('../src/main'); const { app } = require('electron');
const out = path.join(__dirname, '..', 'shots'); fs.mkdirSync(out, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await wait(300); const w = m.win; const errs = []; w.webContents.on('console-message', e => { if (['warning', 'error'].includes(e.level)) errs.push(e.message); });
  const js = c => w.webContents.executeJavaScript(c).catch(e => { throw new Error(c.slice(0, 80) + ' → ' + e.message); });
  const snap = async n => { await wait(900); fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
  const click = s => js(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)throw new Error('absent');e.click()})()`);
  const t0 = Date.now(); while (!(await js("!!document.querySelector('#modal .wel')"))) { if (Date.now() - t0 > 30000) throw new Error('accueil absent'); await wait(150); }
  console.log('accueil en', Date.now() - t0, 'ms'); await snap('1-accueil'); await click('[data-act=manual]'); await snap('1b-manuel');
  await js("f1.value='Testeur';f2.value='8';f3.value='32';document.querySelector('[data-ser=\"1378\"]').checked=true;document.querySelector('#modal form').requestSubmit()");
  await wait(600); await snap('2-maintenant');
  await click('[data-follow]'); await click('.obj .box'); await snap('3-suivie');
  await click('[data-view=map]'); await wait(700); await snap('3b-carte'); await click('[data-layer=j]'); await snap('3c-donjons'); await click('[data-view=dofus]'); await snap('4-dofus');
  await click('[data-dofus="8"]'); await snap('5-emeraude');
  await js("document.querySelector('.way').scrollIntoView()"); await snap('5b-chemin'); await click('main .q, main .qt'); await snap('6-fiche'); await click('[data-act=close]');
  await click('[data-view=quests]'); await snap('7-quetes'); await click('[data-view=prep]'); await snap('8-preparer'); await click('[data-view=settings]'); await snap('9-reglages');
  await js("setLevel(21);me().jl={28:20,26:10};save();refresh();render()"); await click('[data-view=goal]'); await snap('11-objectif'); await js("document.querySelector('main').scrollTo(0,99999)"); await snap('11b-objectif'); await click('[data-view=kamas]'); await snap('12-kamas'); await js("document.querySelector('main').scrollTo(0,760)"); await snap('12b-kamas');
  await js("(()=>{const c=E.money(me()).crafts.find(c=>db.R[c.i].g.length>1)||E.money(me()).crafts[0];const k=me().k;k.have=2150000;const d=new Date(Date.now()+12*864e5);k.end=d.toISOString().slice(0,10);k.price={[c.i]:4200};db.R[c.i].g.forEach((g,n)=>k.price[g[0]]=90+n*35);ui.kit=c.i;setTimeout(()=>document.querySelector('#book').scrollIntoView(),300);const u=[...G.use.keys()],o=Object.keys(db.Q).map(Number).filter(q=>!G.use.has(q));me().log=[];for(let i=0;i<40;i++)me().log.push([Date.now()-(40-i)*1.2*864e5,(i%3?u:o)[i]]);refresh();render()})()"); await snap('12c-kamas-prix'); await click('[data-view=goal]'); await snap('11c-objectif'); await click('[data-view=now]'); await snap('13-maintenant'); await js('me().log=[];me().k={};setLevel(32);refresh()');
  // vraies frappes au clavier : date de fin d'abonnement puis passage d'un champ à l'autre
  const key = async k => { for (const type of ['keyDown', ...(k.length === 1 ? ['char'] : []), 'keyUp']) w.webContents.sendInputEvent({ type, keyCode: k }); await wait(40); };
  await js("S.settings.auto=false;me().k={};view='kamas';render()"); w.webContents.focus(); const dt = await js("(()=>{const r=document.querySelector('[data-k=end]').getBoundingClientRect();return{x:Math.round(r.x+18),y:Math.round(r.y+18)}})()"); for (const type of ['mouseDown', 'mouseUp']) w.webContents.sendInputEvent({ type, ...dt, button: 'left', clickCount: 1 }); await wait(100); for (const c of '15012027') await key(c); const typed = await js("[me().k.end,document.activeElement.dataset.k,document.querySelector('#ksum').textContent]"); console.log('date tapée :', typed.join(' | ')); if (typed[0] !== '2027-01-15') errs.push('date');
  await js("document.querySelector('[data-k=og]').focus();document.querySelector('[data-k=og]').select()"); for (const c of '6000') await key(c); await key('Tab'); await wait(200); const tab = await js("[me().k.og,document.activeElement.dataset.k]"); console.log('champ suivant :', tab.join(' | ')); if (tab.join() !== '6000,rate') errs.push('tabulation');
  await js("document.querySelector('[data-k=og]').focus();document.querySelector('[data-k=og]').select()"); for (const c of '5200') await key(c); const at = await js("(()=>{const r=document.querySelector('.nav[data-view=goal]').getBoundingClientRect();return{x:Math.round(r.x+40),y:Math.round(r.y+12)}})()"); w.webContents.sendInputEvent({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 }); await wait(120); w.webContents.sendInputEvent({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 }); await wait(200); const clk = await js('[me().k.og,view]'); console.log('clic juste après une saisie :', clk.join(' | ')); if (clk.join() !== '5200,goal') errs.push('clic');
  await js("me().k={};view='now';render()");
  // lecture simulée du chat
  const before = await js("Object.keys(me().done).length");
  await js("onScan({mode:'chat',ok:true,game:true,title:'Testeur - Iop - 3.8.4.9 - Release',lines:['[12:01] Nouvelle quête : Les principes d\\'Archie m\\'aident','[12:04] Quête terminée : Les principes d\\'Archie m\\'aident']})");
  console.log('chat simulé : +', (await js("Object.keys(me().done).length")) - before, 'état', await js('watch.state'));
  await js("[...document.querySelectorAll('.toast button')].pop().click()"); console.log('annulé :', (await js("Object.keys(me().done).length")) === before);
  await js("onScan({mode:'chat',ok:true,game:true,title:'Autre - Crâ - 3.8.4.9 - Release',lines:['Quête terminée : On marche sur des œufs']})"); console.log('nouveau personnage ajouté seul :', await js("me().name==='Autre'&&!S.profiles[0].done[1959]")); await js("S.current=S.profiles[0].id;document.querySelector('#toasts').innerHTML='';follow(E.suggest(me(),plans,{})[0].id)");
  const kh = () => js('(me().k||{}).have||0'); const ks = n => js(`onScan({mode:'chat',ok:true,game:true,title:'Testeur - Iop - 3.8.4.9 - Release',lines:${JSON.stringify(n)}})`); const a1 = '[12:02] Vous avez gagné 1 250 kamas.', a2 = '[12:05] Vous avez perdu 200 kamas.'; await js("S.current=S.profiles[0].id;for(const i in kseen)delete kseen[i];me().k={have:1000}"); const kr = []; for (const l of [[a1], [a1], [a1, a2], [a1, a2], [a1, a2]]) { await ks(l); kr.push(await kh()); } console.log('kamas du chat :', kr.join(' '), '(attendu 1000 1000 1000 800 800)');
  await js("act('mini')"); await wait(300); await snap('10-compact'); await js("act('mini')");
  for (const l of [1, 60, 120, 199, 200]) { await js(`setLevel(${l});me().aims=db.P.map(p=>p.id);refresh();for(const v of ['now','goal','kamas','map','dofus','quests','prep'])(view=v,dofusId=null,render());for(const p of db.P)(view='dofus',dofusId=p.id,render())`); }
  await js("for(const i in db.Q){sheetId=+i;sheet()}"); console.log('toutes les fiches et plans affichés');
  console.log('débordement horizontal :', await js("document.documentElement.scrollWidth>innerWidth"));
  await wait(500); const st = JSON.parse(fs.readFileSync(path.join(process.env.COUVEE_USERDATA, 'progression.json'))); console.log('sauvegarde :', st.profiles.length, 'personnage,', Object.keys(st.profiles[0].done).length, 'quêtes'); console.log('erreurs :', errs.length ? errs : 'aucune'); app.exit(errs.length ? 1 : 0);
});
