const g=require('../src/gamedata'),fs=require('fs');const G=g.findGame();console.log(G);console.time('db');const db=g.build(G.dir);console.timeEnd('db');fs.mkdirSync('dev',{recursive:true});
console.time('ic');console.log('icones',g.buildIcons(G.dir,db.iconIds,db.P.map(p=>p.g),'dev/icons'),'/',db.iconIds.length);console.timeEnd('ic');fs.writeFileSync('dev/db.json',JSON.stringify(db));
console.log(fs.statSync('dev/db.json').size/1e6,Object.keys(db.Q).length,db.breeds.map(b=>b.id+b.n).join(' '),db.xp.length,db.xp[200]);
const show=i=>{const q=db.Q[i];console.log('\n',q.id,q.n,q.l,q.k,JSON.stringify(q.sp));for(const s of q.s){console.log(' *',s.n,s.l,s.du,JSON.stringify(s.r));for(const o of s.o)console.log('    -',o.n,JSON.stringify(o.p||''),o.mo?JSON.stringify(db.M[o.mo]):'')}};[1959,1524,1462,827].forEach(show);
console.log(db.X['22/12'],db.I[db.X['22/12'].it],db.D[1]);
const no=Object.values(db.Q).filter(q=>!q.s.length).length;console.log('sans étape',no,'sans position',Object.values(db.Q).filter(q=>!q.sp).length);
