'use strict';
// Étapes détaillées et popup de suivi, hors écran : electron scripts/popup-test.js
require('./_quiet');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.COUVEE_TEST = 'isole'; process.env.COUVEE_USERDATA = process.env.COUVEE_TRY || fs.mkdtempSync(path.join(os.tmpdir(), 'couvee-'));
const m = require('../src/main'); const { app } = require('electron');
const out = path.join(__dirname, '..', 'shots'); fs.mkdirSync(out, { recursive: true }); const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await wait(300); const w = m.win, bad = []; const listen = c => c.on('console-message', e => { if (['warning', 'error'].includes(e.level)) bad.push(e.message); }); listen(w.webContents);
  const run = (c, s) => c.webContents.executeJavaScript(s).catch(e => { throw new Error(s.slice(0, 90) + ' → ' + e.message); }); const js = s => run(w, s), pj = s => run(m.pop, s);
  const until = async (f, what) => { const t = Date.now(); while (!(await f())) { if (Date.now() - t > 15000) throw new Error('attente : ' + what + ' ' + bad.join(' | ')); await wait(80); } };
  const snap = async (c, n) => { await wait(800); fs.writeFileSync(path.join(out, n + '.png'), (await c.webContents.capturePage()).toPNG()); };
  const ok = (n, v) => { console.log(v ? 'ok  ' : 'KO  ', n); if (!v) bad.push(n); };
  await until(() => js("!!document.querySelector('#modal .wel')||!!document.querySelector('main')"), 'accueil'); w.setSize(958, 1010);
  const Q = n => `+Object.keys(db.Q).find(i=>db.Q[i].n===${JSON.stringify(n)})`;
  await js(`S.profiles=[blank({id:'t',name:'Deccitest',breed:8,level:60,read:1})];S.current='t';const PQ=${Q("Qui sème le vent récolte l'Artempeth")};document.querySelector('#modal').innerHTML='';for(const e of flat(PQ)){if(e.o.id===13863)break;me().obj[e.o.id]=1}refresh();follow(PQ);window.N0=Object.keys(me().obj).length`);
  await until(() => js("!!document.querySelector('.how .say')"), 'réponses'); await snap(w, 'd1-etape');
  ok('réponses numérotées', await js("document.querySelectorAll('.say .n').length>1")); ok('nom du personnage', !(await js("document.body.innerHTML.includes('@moi')")));
  await js("document.querySelector('[data-act=popup]').click()"); await until(async () => m.pop && !m.pop.webContents.isLoading() && await pj("!!document.querySelector('#pbody .pt')"), 'popup'); listen(m.pop.webContents);
  ok('au premier plan sans prendre le clavier', m.pop.isAlwaysOnTop() && !m.pop.isFocusable() && !m.pop.isVisible()); await until(() => pj("!!document.querySelector('#pmap canvas')"), 'carte'); await snap(m.pop, 'p1-popup');
  const h = () => pj("document.querySelector('#pbody .pt .sm').textContent"), press = async p => { await pj(`document.querySelector('[data-p=${p}]').click()`); await wait(150); };
  const a = await h(); await press('ok'); const b = await h(); ok(`cocher avance (${a} → ${b})`, a !== b && await js(`Object.keys(me().obj).length===N0+1`)); await press('back'); ok('revenir en arrière : ' + await h(), /faite/.test(await h())); await press('now'); ok('revenir à l’étape en cours', (await h()) === b);
  for (let i = 0; i < 3; i++) await press('fwd'); ok('voir plus loin : ' + await h(), /à venir/.test(await h())); await snap(m.pop, 'p2-suite');
  await js(`(()=>{const l=Object.keys(db.Q).map(Number).filter(i=>E.listed(i)&&db.Q[i].s[0].o[0]&&[6,14].includes(db.Q[i].s[0].o[0].t));const x=l.find(i=>db.M[db.Q[i].s[0].o[0].mo].dj)||l[0];follow(x)})()`); await wait(300); await snap(m.pop, 'p3-monstre'); ok('quêtes en cours : changer', await pj("!document.querySelector('[data-p=nextq]').disabled")); const q1 = await pj("document.querySelector('.ph b').textContent"); await press('nextq'); ok('quête suivante', q1 !== await pj("document.querySelector('.ph b').textContent"));
  await js(`(()=>{const l=Object.keys(db.Q).map(Number).filter(i=>E.listed(i)&&db.Q[i].s[0].o[0]&&db.Q[i].s[0].o[0].t===3&&db.R[db.Q[i].s[0].o[0].it]);follow(l[0])})()`); await wait(300); await snap(m.pop, 'p4-objet');
  await press('fold'); await wait(200); ok('réduite à une ligne', m.pop.getBounds().height <= 44); await snap(m.pop, 'p5-reduite'); await press('fold'); await wait(200); ok('dépliée', m.pop.getBounds().height > 400);
  m.pop.setBounds({ x: 40, y: 60, width: 320, height: 420 }); m.pop.emit('moved'); await wait(200); await snap(m.pop, 'p6-petite'); ok('rien ne déborde', !(await pj("document.documentElement.scrollWidth>innerWidth||document.querySelector('#pbody').scrollWidth>document.querySelector('#pbody').clientWidth")));
  await press('close'); await wait(200); ok('fermée', !m.pop && !(await js('S.settings.popup'))); await js('togglePopup(true)'); await until(() => m.pop && !m.pop.webContents.isLoading(), 'réouverture'); const r = m.pop.getBounds(); ok('rouverte au même endroit', r.x === 40 && r.width === 320);
  await js("me().active={};me().follow=null;me().level=21;refresh();render()"); await wait(500); await snap(m.pop, 'p7-conseil'); await wait(1500); console.log('images en attente :', await js("[...document.querySelectorAll('[data-im]')].filter(e=>!e.classList.contains('ok')).map(e=>e.dataset.im+(e.className)).slice(0,8).join(' ; ')")); await snap(w, 'd2-conseil'); ok('proposition identique à l’écran principal', (await pj("document.querySelector('.ph b').textContent")) === (await js("document.querySelector('.hero h2').childNodes[0].textContent.trim()"))); await press('follow'); ok('quête prise', await js('!!me().follow'));
  // toutes les étapes de toutes les quêtes : aucun calcul ne doit casser
  const n = await js("(async()=>{let n=0,say=0,bare=0;for(const i in db.Q){const id=+i;if(!E.listed(id))continue;DT.set(id,await api.detail(id)||{});startHow(id);for(const e of flat(id)){const h=how(id,e.o,e.si);n++;if(/class=\"say\"/.test(h))say++;if(!h||/\\b(undefined|NaN|null)\\b/.test(h))bare++,window.B=(window.B||[]).concat([[db.Q[id].n,e.o.n,e.o.t,h.slice(0,300)]]);}}return[n,say,bare]})()"); console.log('étapes', n[0], '· avec réponses', n[1], '· vides ou fautives', n[2]); if (n[2]) console.log(await js('JSON.stringify(B.slice(0,8),null,1)')); ok('chaque étape a un détail', n[2] === 0);
  console.log('erreurs :', bad.length ? bad : 'aucune'); app.exit(bad.length ? 1 : 0);
}).catch(e => { console.error(e); app.exit(1); });
