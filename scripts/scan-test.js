'use strict';
// Analyse complète sur de fausses fenêtres de jeu, lues par le vrai lecteur d'écran : electron scripts/scan-test.js
require('./_quiet');
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
process.env.COUVEE_TEST = 'isole'; process.env.COUVEE_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'couvee-'));
const m = require('../src/main'); const { app, BrowserWindow } = require('electron'); const out = path.join(__dirname, '..', 'shots'); fs.mkdirSync(out, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0; const check = (n, ok, d = '') => { console.log(ok ? 'ok ' : 'KO ', n, d); if (!ok) bad++; };
app.whenReady().then(async () => {
  await wait(300); const w = m.win; const js = c => w.webContents.executeJavaScript(c).catch(e => { throw new Error(c.slice(0, 80) + ' → ' + e.message); });
  for (let i = 0; !(await js("!!document.querySelector('#modal .wel')")); i++) { if (i > 200) throw new Error('accueil absent'); await wait(100); }
  const fonts = await js('api.fonts()'); const css = Object.entries(fonts).map(([n, d]) => `@font-face{font-family:"${n}";src:url(data:font/ttf;base64,${d})}`).join('');
  const fake = new BrowserWindow({ show: false, width: 1600, height: 900, webPreferences: { offscreen: true } });
  const read = async (n, html) => { const f = path.join(process.env.COUVEE_USERDATA, n + '.html'), p = path.join(out, 'jeu-' + n + '.png'); fs.writeFileSync(f, `<meta charset="utf-8"><style>${css}body{margin:0;background:#8a9a3c;color:#fff;font:15px "Lexend-Regular"}.w{position:absolute;background:#1b1d32;padding:18px;width:460px}.r{padding:9px;border-bottom:1px solid #3d405c}h1{font:22px "Rowdies-Regular";text-align:center;margin:0 0 12px}.c{position:absolute;left:10px;bottom:10px;width:470px;background:#0008;padding:8px;font-size:13px}</style>${html}`); await fake.loadFile(f); await wait(350); fs.writeFileSync(p, (await fake.webContents.capturePage()).toPNG()); const r = spawnSync(path.join(__dirname, '..', 'native', 'bin', 'ecran.exe'), [], { input: `file ${p}\nquit\n`, encoding: 'utf8', windowsHide: true }); return JSON.parse(r.stdout.split('\n')[0]).lines; };
  const chat = '<div class="c">[12:01] Machinchose : niv 180 cherche groupe<br>[12:02] Vous avez gagné 1 250 points d\'expérience.</div>'; const title = 'Deccitest - Bellaphone - 3.8.4.9 - Release';
  const N = await js("(()=>{const p=blank({breed:21,level:60});const l=Object.values(db.Q).filter(q=>E.listed(q.id)&&!q.ev&&q.l<=40&&q.n.length>8&&!E.questImpossible(p,q.id));const k={};l.forEach(q=>k[q.n]=(k[q.n]||0)+1);const u=l.filter(q=>k[q.n]===1);const fin=u.filter((_,i)=>i%23===5).slice(0,26);const no=new Set(fin.flatMap(q=>E.closure(p,q.id)));const act=u.filter(q=>!no.has(q.id)&&!fin.some(f=>E.closure(p,q.id).includes(f.id))).filter((_,i)=>i%31===3).slice(0,5);return{fin:fin.map(q=>[q.id,q.n]),act:act.map(q=>[q.id,q.n])}})()");
  await js("document.querySelector('[data-act=scan-go]').click()"); const push = (lines, t = title) => js(`onScan(${JSON.stringify({ mode: 'import', ok: true, game: true, title: t, lines })})`);
  const jr = (l, b) => `<div class="w" style="left:560px;top:60px"><h1>Quêtes</h1>${l.map(q => `<div class="r">${q[1]}</div>`).join('')}${b ? `<div style="text-align:center;padding:12px">${b}</div>` : ''}</div>${chat}`;
  await push([]); check('personnage reconnu', await js("scan.who&&scan.who.name==='Deccitest'&&me().breed===21"));
  await push(await read('profil', `<div class="w" style="left:300px;top:120px"><h1>Mon profil</h1><div style="font:20px 'Lexend-SemiBold'">Deccitest</div><div style="font:13px 'LexendGiga-Regular'"><b>NIV. 47</b> BELLAPHONE</div></div>${chat}`)); check('niveau lu', await js('scan.level===47'), await js('scan.level'));
  await push(await read('encours', jr(N.act, `Voir les quêtes terminées (${N.fin.length})`)));
  for (let i = 0; i < N.fin.length; i += 9) await push(await read('finies' + i / 9, jr(N.fin.slice(i, i + 13))));
  const s = await js('({act:[...scan.act.keys()],fin:[...scan.fin.keys()],total:scan.total})'); const F = N.fin.map(x => x[0]), A = N.act.map(x => x[0]);
  check('nombre total lu', s.total === F.length, s.total); check('en cours', A.every(i => s.act.includes(i)) && s.act.length === A.length, `${s.act.length}/${A.length}`); check('terminées', F.filter(i => s.fin.includes(i)).length >= F.length - 1, `${F.filter(i => s.fin.includes(i)).length}/${F.length}`); check('aucune erreur de lecture', s.fin.every(i => F.includes(i)) && s.act.every(i => A.includes(i)));
  await wait(900); fs.writeFileSync(path.join(out, '11-analyse.png'), (await w.webContents.capturePage()).toPNG());
  await js("document.querySelector('[data-act=scan-ok]').click()"); await wait(900); const r = await js('({l:me().level,d:Object.keys(me().done).length,a:Object.keys(me().active).map(Number),n:S.profiles.length,read:!!me().read,aims:me().aims.length})');
  check('profil rempli', r.l === 47 && r.n === 1 && r.read && r.aims === 3 && r.d >= F.length - 1 && A.every(i => r.a.includes(i)), JSON.stringify(r)); fs.writeFileSync(path.join(out, '12-apres.png'), (await w.webContents.capturePage()).toPNG());
  const lv = L => js(`onScan(${JSON.stringify({ mode: 'chat', ok: true, game: true, title, lines: L })})`); await lv(['Deccitest', 'NIV. 48 BELLAPHONE']); const one = await js('me().level'); await lv(['Deccitest', 'NIV. 48 BELLAPHONE']); check('niveau suivi en jeu après deux lectures', one === 47 && (await js('me().level')) === 48);
  // journal ouvert directement sur les terminées, bouton jamais lu
  await js("S.profiles[0].done={};S.profiles[0].active={};refresh();startScan()"); await push([]); const names = await js('[1629,1630,1631,1638,2502,2511,2545].map(i=>db.Q[i].n)'); await push(['Deccitest', 'NIV. 21 BELLAPHONE']); await push(names); const z = await js('[scan.act.size,scan.fin.size,scan.tab]'); check('liste des terminées reconnue sans le bouton', z.join() === '0,7,fin', z.join());
  await js("startScan()"); await push([]); await push(N.act.map(q => q[1])); const y = await js('[scan.act.size,scan.fin.size,scan.tab]'); check('vraies quêtes en cours laissées en cours', y.join() === `${N.act.length},0,act`, y.join());
  app.exit(bad ? 1 : 0);
});
