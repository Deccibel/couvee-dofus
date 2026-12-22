const db=JSON.parse(require('fs').readFileSync('dev/db.json'));const {create,matcher}=require('../renderer/engine');const E=create(db);
const mk=o=>({level:1,breed:8,side:0,sub:true,done:{},active:{},dofus:{},ach:{},obj:{},...o});
const st=mk({level:+process.argv[2]||15});
console.time('plans');const plans=db.P.map(p=>E.plan(st,p.id));console.timeEnd('plans');
for(const p of plans)console.log(p.P.n.padEnd(24),'quêtes',p.quests.length,'direct',p.direct.size,'extra',p.extra.length,'niv',p.level);
const cat=Object.fromEntries(db.cats.map(c=>[c.id,c.n]));
for(const l of [1,15,30,60,110,160,200]){const s=mk({level:l});console.time('sug'+l);const g=E.suggest(s,[E.plan(s,8),E.plan(s,7),E.plan(s,16)]);console.timeEnd('sug'+l);
 console.log('== niveau',l,g.length);g.slice(0,8).forEach(x=>console.log('  ',x.score.toFixed(1),db.Q[x.id].n,'['+cat[db.Q[x.id].c]+'] niv',db.Q[x.id].l,'xp',x.xp,(x.pct*100).toFixed(0)+'%','dofus',x.dofus.join(),'ouvre',x.unlocks));const r=E.route(s,g);console.log('   route',cat[r.cat],r.list.length,'→',r.to)}
for(const id of [7,8,9]){const p=E.plan(st,id);console.log('\n',p.P.n);p.quests.forEach(q=>console.log('  ',db.Q[q].l,E.status(st,q),db.Q[q].n,'['+cat[db.Q[q].c]+']',E.notes(st,q).join('; ')))}
const sh=E.shopping(st,E.plan(st,9).quests);console.log(sh.items.slice(0,15).map(i=>i.q+'×'+db.I[i.id].n),sh.dungeons.map(d=>db.D[d.id].n),sh.monsters.length);
const m=matcher(db);console.log(m.chat(['[12:04] Quête terminée : On marche sur des oeufs','12:05 Quete terminee : Voir le Dark VIad et mourir... ou pas','Nouvelle quête : La magicienne des','marécages','[1:2] Quête mise à jour : Le Iivre des Taures']));
