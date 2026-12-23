'use strict';
// Rattache les dialogues des personnages aux étapes de quête.
// Le jeu ne livre pas ce lien (il est côté serveur), mais les textes d'une quête ont été créés à la suite : leurs numéros se touchent,
// et chaque quête cite au moins un message (« ancre »). On reconstitue donc : message → quête la plus proche → visite du personnage.
const TALK = { 1: 0, 2: 0, 3: 0, 9: 0, 12: 0 }; // type d'objectif → paramètre qui désigne le personnage

const END = /^(s.en aller|s.éloigner|partir\b|accepter|refuser|décliner|rendre visite|prendre congé|se mettre en|se rendre|aller |retourner|le saluer|la saluer|les? laisser|la laisser|quitter|chercher|partir à)/i; // réplique qui met fin à la discussion

function create({ quests, steps, objs, npcs, messages, text }) {
  const said = new Map(); // personnage → [{ m: message, t: numéro de texte }]
  const reps = new Map();
  const txtOf = m => { const x = messages.get(m); return x ? +x.messageId : 0; };
  const GEN = /trousseau de clef|utiliser une clef|\$map#|\$price|donner la clef|sauvegarde en donjon|recherche de groupe|membres du groupe|dans cette salle|où vous l.avez quitté|clefs? de donjon|fonctionnement des donjons/i; // discours de gardien de donjon, sans rapport avec la quête
  const ok = t => { const x = t && text(t); return !!x && !GEN.test(x); };
  for (const n of npcs.values()) {
    said.set(n.id, (n.dialogMessages || []).map(v => ({ m: v.values[0], t: v.values[1] || txtOf(v.values[0]) })).filter(x => ok(x.t)).sort((a, b) => a.m - b.m));
    reps.set(n.id, (n.dialogReplies || []).map(v => ({ r: v.values[0], t: v.values[1] })).filter(x => ok(x.t)).sort((a, b) => a.r - b.r));
  }

  // Les réponses ont leur propre numérotation : on la recale sur celle des messages.
  const pairs = [];
  for (const [n, M] of said) {
    const all = [...M.map(x => [x.t, 0, x.m]), ...reps.get(n).map(x => [x.t, 1, x.r])].sort((a, b) => a[0] - b[0]); let last = null;
    for (const [t, k, i] of all) { if (!k) last = [t, i]; else if (last && t - last[0] <= 12) pairs.push([i, last[1]]); }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const curve = []; for (let i = 0; i < pairs.length; i += 15) { const w = pairs.slice(Math.max(0, i - 30), i + 31), med = k => w.map(p => p[k]).sort((a, b) => a - b)[w.length >> 1]; curve.push([med(0), med(1)]); }
  for (let i = 1; i < curve.length; i++) curve[i][1] = Math.max(curve[i][1], curve[i - 1][1]);
  const toMsg = r => { let a = 0, b = curve.length - 1; if (!curve.length) return 0; while (a < b) { const m = (a + b) >> 1; if (curve[m][0] < r) a = m + 1; else b = m; } const q = curve[a], p = curve[Math.max(0, a - 1)]; return q[0] === p[0] ? q[1] : p[1] + (q[1] - p[1]) * Math.max(0, Math.min(1, (r - p[0]) / (q[0] - p[0]))); };

  const visits = q => { // dans l'ordre : le départ, puis chaque objectif où l'on parle à quelqu'un
    const l = [...new Set((q.startPosition || []).map(s => s.npcId))].filter(n => npcs.has(n)).map(n => ({ n, k: 'start' }));
    for (const i of q.stepIds) { const s = steps.get(i); if (s) for (const j of s.objectiveIds) { const o = objs.get(j); if (o && o.typeId in TALK) l.push({ n: o.parameters.parameter0, k: j }); } } return l;
  };
  const V = new Map(), anchors = [], cast = new Map();
  for (const q of quests.values()) {
    const v = visits(q); V.set(q.id, v); for (const x of v) { if (!cast.has(x.n)) cast.set(x.n, new Set()); cast.get(x.n).add(q.id); }
    for (const i of q.stepIds) { const s = steps.get(i); if (!s) continue; if (s.dialogId > 0) anchors.push([s.dialogId, q.id]); for (const j of s.objectiveIds) { const o = objs.get(j); if (o && o.dialogId > 0) anchors.push([o.dialogId, q.id]); } }
  }
  anchors.sort((a, b) => a[0] - b[0]); const exact = new Map(anchors);
  const at = m => { let a = 0, b = anchors.length; while (a < b) { const c = (a + b) >> 1; if (anchors[c][0] <= m) a = c + 1; else b = c; } return a; }; // première ancre après m

  // Textes propres à la quête (nom, description, objectifs) : seconde série d'ancres, pour les quêtes sans message cité.
  const near = new Map(); for (const q of quests.values()) { const l = [q.nameId]; for (const i of q.stepIds) { const s = steps.get(i); if (!s) continue; l.push(s.nameId, s.descriptionId); for (const j of s.objectiveIds) { const o = objs.get(j); if (o && !(o.typeId in TALK) && o.parameters.parameter0 > 1000 && [0, 4].includes(o.typeId)) l.push(o.parameters.parameter0); } } near.set(q.id, l.filter(t => t > 0)); }
  const byText = (who, t) => { let b = 90, q = 0; for (const i of who) for (const a of near.get(i)) { const d = Math.abs(t - a); if (d < b) { b = d; q = i; } } return q; };

  const REACH = 45, got = new Map();
  for (const [n, M] of said) {
    const who = cast.get(n); if (!who || !M.length) continue;
    const runs = []; for (const x of M) { const r = runs[runs.length - 1]; if (r && x.m - r[r.length - 1].m <= 1) r.push(x); else runs.push([x]); }
    for (const run of runs) for (let i = 0; i < run.length; i++) {
      const x = run[i]; let weak = 0, q = who.has(exact.get(x.m)) ? exact.get(x.m) : 0;
      if (!q) { // même tirade qu'une ancre toute proche, sinon la dernière quête ouverte avec ce personnage
        const lead = run.slice(i, i + 4).find(y => who.has(exact.get(y.m)) && y.t - x.t >= 0 && y.t - x.t <= 8); if (lead) q = exact.get(lead.m); if (!q) q = byText(who, x.t);
        const k = at(x.m); for (let d = 1; !q && d <= 3; d++) { const a = anchors[k - d]; if (a && x.m - a[0] <= REACH && who.has(a[1])) q = a[1]; }
        const a = anchors[k]; if (!q && a && a[0] - x.m <= 6 && who.has(a[1])) q = a[1];
        if (!q && who.size === 1 && M.length <= 25) { q = [...who][0]; weak = 1; } // il ne sert qu'à cette quête
      }
      if (!q) continue; if (!got.has(q)) got.set(q, []); got.get(q).push({ n, m: x.m, t: x.t, weak });
    }
  }

  const direct = (n, x) => { const M = said.get(n), nx = M.reduce((a, y) => y.t > x.t && y.t < a ? y.t : a, Infinity); return reps.get(n).filter(y => y.t > x.t && y.t < nx && y.t - x.t <= 14 && Math.abs(toMsg(y.r) - x.m) < 400); };

  // Répliques d'une tirade : juste après elle dans les textes récents, sinon à la même époque de création.
  const out = new Map();
  for (const [qid, raw] of got) {
    const firm = raw.filter(x => !x.weak), l = firm.length ? raw.filter(x => !x.weak || firm.some(y => Math.abs(y.m - x.m) <= 60)) : raw; // propos sans rapport, tenus par le même personnage à une autre époque
    l.sort((a, b) => a.m - b.m); const segs = [];
    const multi = new Map(); for (const x of V.get(qid)) multi.set(x.n, (multi.get(x.n) || 0) + 1);
    for (const x of l) { const s = segs[segs.length - 1]; if (s && s.n === x.n && x.m - s.b <= 2 && !(s.end && multi.get(x.n) > 1)) { s.l.push(x); s.b = x.m; } else segs.push({ n: x.n, l: [x], b: x.m });
      const r = direct(x.n, x); segs[segs.length - 1].end = r.length > 0 && r.every(y => END.test(text(y.t))); } // la discussion s'arrête là : la suite appartient à une autre visite
    const v = V.get(qid), S = segs.length, N = v.length;
    // alignement croissant tirades → visites : chaque visite doit parler, une tirade hors d'ordre est ignorée
    const best = Array.from({ length: S + 1 }, () => new Array(N + 1).fill(-1e9)), from = Array.from({ length: S + 1 }, () => new Array(N + 1).fill(null)); for (let j = 0; j <= N; j++) best[0][j] = 0;
    for (let i = 1; i <= S; i++) for (let j = 0; j <= N; j++) {
      let b = best[i - 1][j] - 2, f = 'skip';
      if (j > 0) { if (best[i][j - 1] > b) { b = best[i][j - 1]; f = 'left'; } if (v[j - 1].n === segs[i - 1].n) { const fresh = best[i - 1][j - 1] + 3, more = best[i - 1][j] + .5; if (from[i - 1][j] === 'new' || from[i - 1][j] === 'more') if (more > b) { b = more; f = 'more'; } if (fresh > b) { b = fresh; f = 'new'; } } }
      best[i][j] = b; from[i][j] = f;
    }
    const res = {}; let i = S, j = N;
    while (i > 0) { const f = from[i][j]; if (f === 'left') j--; else if (f === 'skip') i--; else { const k = v[j - 1].k; (res[k] = res[k] || []).unshift(segs[i - 1]); i--; if (f === 'new') j--; } }
    for (const k in res) res[k] = res[k].map(s => {
      const R = reps.get(s.n), M = said.get(s.n), blocks = []; let fresh = true;
      for (const x of s.l) { const r = direct(s.n, x); blocks.push({ m: [x.t], r: r.sort((a, b) => b.r - a.r).map(y => y.t) }); }
      if (!blocks.some(b => b.r.length)) { fresh = false; const lo = s.l[0].m, hi = s.b; const others = M.filter(y => y.m < lo || y.m > hi).map(y => y.m); const r = R.filter(y => { const e = toMsg(y.r); const d = e < lo ? lo - e : e > hi ? e - hi : 0; return d <= 25 && !others.some(o => Math.abs(o - e) < d); }); if (r.length && r.length <= 20) blocks[blocks.length - 1].r = r.sort((a, b) => b.r - a.r).map(y => y.t); }
      return { sure: fresh ? 1 : 0, blocks };
    });
    // Plusieurs visites au même personnage sans pouvoir les séparer : elles renvoient à la même discussion.
    v.forEach((x, i) => { if (res[x.k] || i && v.slice(0, i).some(y => y.k === x.k)) return; for (const d of [-1, 1]) for (let j = i + d; v[j] && v[j].n === x.n; j += d) if (Array.isArray(res[v[j].k])) { res[x.k] = { same: v[j].k }; return; } });
    out.set(qid, res);
  }
  return { of: id => out.get(id) || {}, visits: V, stats: () => ({ anchors: anchors.length, quests: out.size }) };
}
module.exports = { create, TALK };
