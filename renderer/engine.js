'use strict';
// Moteur du compagnon : critères du jeu, prérequis, plans vers les Dofus, conseils d'XP.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Engine = factory(); })(typeof self !== 'undefined' ? self : this, () => {
  const HIDDEN_CATS = new Set([24, 47, 31]); // tutoriel guidé, Temporis, Almanax
  const SEASON_CATS = new Set([26, 44, 28, 29]); // Nowel, Pwâk, événements, Vulkania : une partie de l'année seulement
  const ALIGN_CATS = { 9: 1, 10: 2 };

  // --- critères -------------------------------------------------------------
  const cache = new Map();
  function parse(s) {
    s = String(s || '').replace(/\s+/g, '');
    if (cache.has(s)) return cache.get(s);
    let i = 0;
    const or = () => { const l = [and()]; while (s[i] === '|') { i++; l.push(and()); } return l.length > 1 ? { op: '|', l } : l[0]; };
    const and = () => { const l = [atom()]; while (s[i] === '&') { i++; l.push(atom()); } return l.length > 1 ? { op: '&', l } : l[0]; };
    const atom = () => {
      if (s[i] === '(') { i++; const r = or(); if (s[i] === ')') i++; return r; }
      const m = /^([A-Za-z]{2})([=!<>~]+)([^&|()]*)/.exec(s.slice(i));
      if (!m) { while (i < s.length && !'&|)'.includes(s[i])) i++; return { op: '?' }; }
      i += m[0].length;
      return { op: 'c', k: m[1], c: m[2], v: m[3].split(','), raw: m[0] };
    };
    const r = s ? or() : { op: 'true' };
    cache.set(s, r); return r;
  }
  const cmp = (a, c, b) => c === '=' ? a === b : c === '!' ? a !== b : c === '>' ? a > b : c === '<' ? a < b : null;

  function create(db) {
    const { Q, A } = db;
    const objQuest = new Map();
    for (const id in Q) for (const s of Q[id].s) for (const o of s.o) objQuest.set(o.id, +id);
    const qids = Object.keys(Q).map(Number);

    const dofusItem = new Map(); for (const p of db.P) for (const i of p.it || []) dofusItem.set(i, p.id);
    // Tâches de fond : des centaines d'étapes, à mener en parallèle plutôt qu'à « enchaîner ».
    const isLong = id => Q[id].s.reduce((t, s) => t + s.o.length, 0) > 60;
    const isDone = (st, id) => !!st.done[id];
    const isActive = (st, id) => !!st.active[id];

    // true / false / null (inconnu : dépend du jeu, on ne bloque pas dessus)
    function atom(st, a, depth) {
      const v = +a.v[0];
      switch (a.k) {
        case 'Qf': { const d = a.c === '>' ? isDone(st, v) : isDone(st, v); return a.c === '!' ? !d : d; }
        case 'QF': return isDone(st, v);
        case 'Qa': { const d = isActive(st, v); return a.c === '!' ? !d : d || isDone(st, v); }
        case 'Qc': return a.c === '!' ? null : (isActive(st, v) || isDone(st, v) || (Q[v] && depth < 6 ? evalQuest(st, v, depth + 1) : null));
        case 'Qo': { const q = objQuest.get(v); return q === undefined ? null : isDone(st, q) || isActive(st, q); }
        case 'PL': return cmp(st.level, a.c, v);
        case 'PG': return st.breed ? cmp(st.breed, a.c, v) : null;
        case 'Ps': return cmp(st.side || 0, a.c, v);
        case 'Pa': return st.side ? cmp(alignLevel(st), a.c, v) : cmp(0, a.c, v);
        case 'Pr': return null;
        case 'PZ': return cmp(st.sub === false ? 0 : 1, a.c, v);
        case 'Pz': return cmp(st.sub === false ? 0 : 1, a.c, v);
        case 'SC': return cmp(0, a.c, v);
        case 'ST': return false;
        case 'OA': return A[v] ? achState(st, v, depth + 1).done : null;
        case 'PO': { const p = dofusItem.get(v); if (p === undefined || a.c === '<') return null; const h = !!st.dofus[p]; return a.c === '!' ? !h : h; }
        case 'PJ': case 'Pj': { const j = st.jobs && st.jobs[v]; return j === undefined ? null : cmp(j, a.c, +a.v[1]); }
        default: return null;
      }
    }
    function evalNode(st, n, depth = 0) {
      if (n.op === 'true') return true;
      if (n.op === '?') return null;
      if (n.op === 'c') return atom(st, n, depth);
      let un = false;
      for (const x of n.l) {
        const r = evalNode(st, x, depth);
        if (n.op === '&' && r === false) return false;
        if (n.op === '|' && r === true) return true;
        if (r === null) un = true;
      }
      return un ? null : n.op === '&';
    }
    const evalQuest = (st, id, d = 0) => evalNode(st, parse(Q[id].k), d);

    // Le niveau d'alignement monte d'un cran par quête d'alignement terminée ; on prend le plus haut des deux.
    function alignLevel(st) {
      const cat = st.side === 1 ? 9 : st.side === 2 ? 10 : 0;
      let n = 0; if (cat) for (const id in st.done) { const q = Q[id]; if (q && q.c === cat) { const m = /Pa=(\d+)/.exec(q.k); if (m) n = Math.max(n, +m[1] + 1); } }
      return Math.max(n, st.align || 0);
    }

    // « Jamais possible » pour ce personnage : autre classe, autre alignement, Temporis, etc.
    function impossible(st, n) {
      if (n.op === 'c') {
        if (n.k === 'PG') return st.breed ? !cmp(st.breed, n.c, +n.v[0]) : false;
        if (n.k === 'SC') return !cmp(0, n.c, +n.v[0]);
        if (n.k === 'ST') return n.c === '=';
        if (n.k === 'Ps' && n.c === '=') return !!st.side && st.side !== +n.v[0];
        if (n.k === 'Qf' && n.c === '!') return isDone(st, +n.v[0]);
        return false;
      }
      if (n.op === '&') return n.l.some(x => impossible(st, x));
      if (n.op === '|') return n.l.every(x => impossible(st, x));
      return false;
    }
    const questImpossible = (st, id) => { const q = Q[id]; return ALIGN_CATS[q.c] && st.side ? ALIGN_CATS[q.c] !== st.side : impossible(st, parse(q.k)); };

    // Quêtes à terminer avant (une branche choisie quand il y a le choix).
    function deps(st, n, out = new Set(), depth = 0) {
      if (n.op === '&') { n.l.forEach(x => deps(st, x, out, depth)); return out; }
      if (n.op === '|') {
        if (evalNode(st, n) === true) return out;
        const c = n.l.filter(x => !impossible(st, x) && ![...deps(st, x, new Set(), depth)].some(q => questImpossible(st, q)));
        const scored = (c.length ? c : n.l).map(x => { const s = deps(st, x, new Set(), depth); return { s, w: [...s].reduce((t, q) => t + 1 + Q[q].l / 1000, 0) }; }).sort((a, b) => a.w - b.w);
        if (scored.length) scored[0].s.forEach(q => out.add(q));
        return out;
      }
      if (n.op !== 'c') return out;
      const v = +n.v[0];
      if ((n.k === 'Qf' || n.k === 'Qa' || n.k === 'Qc') && n.c === '=' && Q[v]) out.add(v);
      else if (n.k === 'QF' && Q[v]) out.add(v);
      else if (n.k === 'Qo' && objQuest.has(v)) out.add(objQuest.get(v));
      else if (n.k === 'OA' && n.c === '=' && A[v] && depth < 8) for (const o of A[v].o) deps(st, parse(o.k), out, depth + 1);
      return out;
    }
    const achQuests = (st, id) => { const s = new Set(); for (const o of A[id].o) deps(st, parse(o.k), s); return [...s]; };
    const questDeps = (st, id) => { const s = deps(st, parse(Q[id].k)); s.delete(+id); return [...s]; };

    function minLevel(id) { // niveau exigé explicitement par le jeu
      let m = 1; const re = /PL>(\d+)/g; let x; const k = Q[id].k;
      if (k.includes('|')) { const t = parse(k); if (t.op === '&') t.l.forEach(a => { if (a.op === 'c' && a.k === 'PL' && a.c === '>') m = Math.max(m, +a.v[0] + 1); }); return m; }
      while ((x = re.exec(k))) m = Math.max(m, +x[1] + 1);
      return m;
    }
    const JOBS = db.jobs || {};
    function notes(st, id) { // conditions à signaler au joueur
      const out = []; const seen = new Set();
      const walk = n => { if (n.l) return n.l.forEach(walk); if (n.op !== 'c') return;
        let t = '';
        if (n.k === 'PJ' && n.c === '>') t = `métier ${JOBS[n.v[0]] || '?'} niveau ${+n.v[1] + 1}`;
        else if (n.k === 'Pa' && n.c === '>') t = `alignement niveau ${+n.v[0] + 1}`;
        else if (n.k === 'Pa' && n.c === '=') t = `alignement niveau ${n.v[0]}`;
        else if (n.k === 'Ps' && n.c === '=' && !st.side) t = n.v[0] === '1' ? 'être Bontarien' : n.v[0] === '2' ? 'être Brâkmarien' : '';
        else if (n.k === 'SH') t = 'à une certaine heure du jeu';
        else if (n.k === 'Pr') t = 'grade dans un ordre d’alignement';
        else if (n.k === 'WE') t = 'selon l’événement du moment dans la zone';
        else if (n.k === 'PZ' && st.sub === false) t = 'abonnement';
        if (t && !seen.has(t)) { seen.add(t); out.push(t); } };
      walk(parse(Q[id].k)); if (seasonal(id)) out.push('seulement à certaines périodes'); return out.slice(0, 3);
    }

    function status(st, id) {
      const q = Q[id];
      if (isDone(st, id)) return 'done';
      if (isActive(st, id)) return 'active';
      if (questImpossible(st, id)) return 'never';
      const need = minLevel(id);
      if (questDeps(st, id).some(d => !isDone(st, d) && !isActive(st, d))) return 'locked';
      if (st.level < need) return 'level';
      const r = evalNode(st, parse(q.k));
      return r === false ? 'locked' : 'ready';
    }

    // --- XP -------------------------------------------------------------------
    const fixed = (lvl, dur, ratio) => lvl * Math.pow(100 + 2 * lvl, 2) / 20 * dur * ratio;
    function scaled(st, opt, dur, ratio) {
      const L = st.level;
      if (L > opt) return Math.floor(0.3 * fixed(opt, dur, ratio) + 0.7 * fixed(Math.min(L, opt * 1.5), dur, ratio));
      return Math.floor(fixed(L, dur, ratio));
    }
    function questReward(st, id) {
      let xp = 0, ka = 0; const it = [];
      for (const s of Q[id].s) for (const r of s.r) {
        if ((r[0] !== -1 && st.level < r[0]) || (r[1] !== -1 && st.level > r[1])) continue;
        xp += scaled(st, s.l, s.du, r[2]);
        const kl = r[5] ? st.level : s.l; ka += Math.floor((kl * kl + 20 * kl - 20) * r[3] * s.du);
        r[4].forEach(x => it.push(x));
      }
      return { xp: Math.max(0, xp), ka: Math.max(0, ka), it };
    }
    const duration = id => Q[id].s.reduce((t, s) => t + (s.du || 0), 0);
    const levelSpan = l => l >= 200 ? Infinity : db.xp[l + 1] - db.xp[l];
    function levelFor(xp) { let l = 1; while (l < 200 && xp >= db.xp[l + 1]) l++; return l; }

    // --- succès ---------------------------------------------------------------
    function achState(st, id, depth = 0) {
      const a = A[id]; if (!a) return { done: false, n: 0, t: 0, list: [] };
      if (st.ach && st.ach[id]) return { done: true, n: a.o.length, t: a.o.length, list: a.o.map(o => ({ ...o, ok: true })) };
      const list = a.o.map(o => ({ ...o, ok: depth > 5 ? false : (evalNode(st, parse(o.k), depth) === true) || !!(st.obj && st.obj['a' + o.id]) }));
      const n = list.filter(o => o.ok).length;
      return { done: list.length > 0 && n === list.length, n, t: list.length, list };
    }

    // --- plan vers un Dofus -----------------------------------------------------
    function plan(st, pid, opts = {}) {
      const P = db.P.find(p => p.id === pid);
      const want = new Set(), extra = [], seenA = new Set(), seenP = new Set();
      const addNode = (n, o) => { deps(st, n).forEach(q => want.add(q)); };
      const addAch = (id) => {
        if (seenA.has(id) || !A[id]) return; seenA.add(id);
        const s = achState(st, id);
        for (const o of A[id].o) {
          const d = deps(st, parse(o.k));
          if (d.size) d.forEach(q => want.add(q));
          else extra.push({ kind: 'obj', ach: id, id: o.id, n: o.n, an: A[id].n, k: o.k, ok: s.list.find(x => x.id === o.id).ok });
        }
      };
      const addP = p => {
        if (seenP.has(p.id)) return; seenP.add(p.id);
        for (const s of [...p.pre, ...p.st]) {
          if (s.t === 'q' && Q[s.v]) want.add(s.v);
          else if (s.t === 'a') addAch(s.v);
          else if (s.t === 'n') extra.push({ kind: 'npc', id: 'n' + s.v, n: `Parler à ${s.n}`, an: p.n, ok: !!st.dofus[p.id] });
          else if (s.t === 'd') { const c = db.P.find(x => x.id === s.v); extra.push({ kind: 'dofus', id: 'd' + s.v, pid: s.v, n: c ? c.n : '?', ok: !!st.dofus[s.v] }); if (c && !st.dofus[s.v] && !opts.shallow) addP(c); }
        }
      };
      addP(P);
      const all = new Set(); const direct = new Set(want);
      const stack = [...want];
      while (stack.length) { const q = stack.pop(); if (all.has(q) || !Q[q]) continue; all.add(q); if (!isDone(st, q)) questDeps(st, q).forEach(d => stack.push(d)); }
      // ordre : prérequis d'abord, puis niveau
      const depth = new Map(); const visiting = new Set();
      const eff = q => { if (depth.has(q)) return depth.get(q); if (visiting.has(q)) return { l: Q[q].l, d: 0 }; visiting.add(q);
        let l = Math.max(Q[q].l, minLevel(q)), d = 0; for (const x of questDeps(st, q)) if (all.has(x)) { const e = eff(x); l = Math.max(l, e.l); d = Math.max(d, e.d + 1); }
        visiting.delete(q); const r = { l, d }; depth.set(q, r); return r; };
      const order = [...all].sort((a, b) => { const x = eff(a), y = eff(b); return x.l - y.l || Q[a].c - Q[b].c || x.d - y.d || a - b; });
      // garantit qu'un prérequis passe toujours avant
      const placed = new Set(), sorted = []; const busy = new Set();
      const put = q => { if (placed.has(q) || busy.has(q)) return; busy.add(q); questDeps(st, q).filter(d => all.has(d)).forEach(put); busy.delete(q); placed.add(q); sorted.push(q); };
      order.forEach(put);
      const owned = !!st.dofus[pid];
      const doneN = sorted.filter(q => isDone(st, q)).length;
      const ex = extra.filter((e, i) => extra.findIndex(x => x.id === e.id) === i);
      const tot = sorted.length + ex.length, dn = doneN + ex.filter(e => e.ok).length;
      return { P, quests: sorted, direct, extra: ex, done: dn, total: tot, pct: owned ? 1 : tot ? dn / tot : 0, owned, level: sorted.filter(q => !isDone(st, q)).reduce((m, q) => Math.max(m, eff(q).l), 0) };
    }

    // --- préparation : tout ce qu'il faut réunir ---------------------------------
    function shopping(st, ids) {
      const it = new Map(), mo = new Map(), dj = new Map();
      for (const id of ids) {
        if (isDone(st, id)) continue;
        for (const s of Q[id].s) for (const o of s.o) {
          if (st.obj && st.obj[o.id]) continue;
          if (o.it && db.I[o.it] && !db.I[o.it].qi) { const e = it.get(o.it) || { id: o.it, q: 0, qs: new Set(), craft: false }; e.q += o.q; e.qs.add(id); if (o.cr) e.craft = true; it.set(o.it, e); }
          if (o.mo && db.M[o.mo]) {
            const e = mo.get(o.mo) || { id: o.mo, q: 0, soul: false, qs: new Set() }; e.q = Math.max(e.q, o.q); e.soul = e.soul || !!o.soul; e.qs.add(id); mo.set(o.mo, e);
            if (db.M[o.mo].dj) { const d = db.M[o.mo].dj[0]; const f = dj.get(d) || { id: d, bosses: new Set(), qs: new Set(), soul: false }; f.bosses.add(o.mo); f.qs.add(id); f.soul = f.soul || !!o.soul; dj.set(d, f); }
          }
        }
      }
      return { items: [...it.values()], monsters: [...mo.values()].filter(m => !db.M[m.id].dj), dungeons: [...dj.values()].sort((a, b) => db.D[a.id].l - db.D[b.id].l) };
    }

    // --- que faire maintenant ----------------------------------------------------
    function dofusUse(st, plans) { // quête → Dofus visés qui en ont besoin
      const m = new Map();
      for (const p of plans) if (!p.owned) for (const q of p.quests) if (!isDone(st, q)) { if (!m.has(q)) m.set(q, []); m.get(q).push(p.P.id); }
      return m;
    }
    // Sc = saison active côté serveur ; 702, 703 et 842 sont des contenus permanents.
    const seasonal = id => { const m = /Sc=(\d+)/.exec(Q[id].k); return !!m && !['702', '703', '842'].includes(m[1]); };
    const listed = id => { const q = Q[id]; return !HIDDEN_CATS.has(q.c); };
    function suggest(st, plans, opts = {}) {
      const use = dofusUse(st, plans);
      const unlocks = new Map();
      for (const id of qids) if (!isDone(st, id) && listed(id)) for (const d of questDeps(st, id)) unlocks.set(d, (unlocks.get(d) || 0) + 1);
      const span = levelSpan(st.level); const out = [];
      for (const id of qids) {
        const q = Q[id];
        if (!listed(id) || q.ev || (q.rep && q.rep !== -1) || SEASON_CATS.has(q.c) || isLong(id)) continue;
        const s = status(st, id); if (s !== 'ready' && s !== 'active') continue;
        if (q.l > st.level + 5 && s !== 'active') continue;
        if (st.skip && st.skip[id]) continue;
        const r = questReward(st, id); const du = Math.max(0.25, duration(id));
        const pct = span === Infinity ? 0 : r.xp / span; const d = use.get(id) || [];
        const eff = r.xp / fixed(Math.max(1, st.level), 1, 1) / du; // 1 = quête idéale pour le niveau
        let score = eff * 10 + Math.min(pct, 1.5) * 6 + Math.min(6, (unlocks.get(id) || 0) * 0.8) + (d.length ? 8 + Math.min(6, d.length) : 0);
        if (s === 'active') score += 7;
        if (q.dj) score -= 1.5;
        if (!d.length && opts.use && opts.use.has(id)) score += 3; // sert à un Dofus, même s'il n'est pas encore visé
        if (q.gp) score -= 2;
        if (seasonal(id)) score -= 5;
        score -= Math.max(0, q.l - st.level) * 1.2;
        out.push({ id, s, xp: r.xp, ka: r.ka, pct, du, dofus: d, unlocks: unlocks.get(id) || 0, score, eff });
      }
      const by = { mix: (a, b) => b.score - a.score, xp: (a, b) => (b.eff - a.eff) || b.xp - a.xp, dofus: (a, b) => b.dofus.length - a.dofus.length || b.score - a.score };
      out.sort(by[opts.sort || 'mix'] || by.mix); const z = opts.zone && zone(st, opts.zone); if (!z || !z.ready.some(q => !(st.skip && st.skip[q]))) return out;
      const at = new Map(z.ready.map((q, i) => [q, i])), had = new Map(out.map(x => [x.id, x])); // une zone à finir : elle d'abord, dans son ordre, et rien d'autre
      return z.ready.filter(q => !(st.skip && st.skip[q])).map(q => { if (had.has(q)) return had.get(q); const r = questReward(st, q); return { id: q, s: status(st, q), xp: r.xp, ka: r.ka, pct: span === Infinity ? 0 : r.xp / span, du: Math.max(.25, duration(q)), dofus: use.get(q) || [], unlocks: unlocks.get(q) || 0, score: 10, eff: 0 }; }).sort((a, b) => at.get(a.id) - at.get(b.id));
    }
    // Étape conseillée : les quêtes d'une même zone enchaînées, et le niveau atteint à la fin.
    function route(st, sug, n = 6, cat = 0) {
      if (!sug.length) return null;
      const g = new Map(); for (const s of sug.slice(0, 60)) { const c = Q[s.id].c; if (!g.has(c)) g.set(c, []); g.get(c).push(s); }
      const best = [...g.entries()].map(([c, l]) => ({ c, l: l.slice(0, n), w: l.slice(0, n).reduce((t, x) => t + x.score, 0) })).sort((a, b) => (b.c === cat) - (a.c === cat) || b.w - a.w)[0];
      const sim = { ...st }; let xp = st.xp && st.xp >= db.xp[st.level] ? st.xp : db.xp[st.level];
      for (const s of best.l) { xp += questReward(sim, s.id).xp; sim.level = Math.max(sim.level, levelFor(xp)); }
      return { cat: best.c, list: best.l, xp: xp - db.xp[st.level], to: sim.level };
    }
    function dungeonsFor(st) {
      return Object.values(db.D).filter(d => d.n && d.b.length && d.l >= st.level - 12 && d.l <= st.level + 6).sort((a, b) => Math.abs(a.l - st.level) - Math.abs(b.l - st.level) || b.l - a.l);
    }
    // --- objectif : tous les Dofus et un maximum de quêtes ------------------------
    const countable = Object.values(Q).filter(q => !HIDDEN_CATS.has(q.c) && !q.ev && !SEASON_CATS.has(q.c) && !(q.rep && q.rep !== -1) && q.s.length);
    // --- zone par zone --------------------------------------------------------------
    const START = 19; // Incarnam
    const away = id => { const q = Q[id], w = p => p && p.a, home = q.sp && q.sp[0] && w(q.sp[0].p), l = q.s.flatMap(s => s.o).map(o => w(o.p)).filter(Boolean); return home && l.length && l[l.length - 1] !== home ? 1 : 0; }; // la quête emmène hors de la zone
    function zone(st, c) {
      const l = countable.filter(q => q.c === c && !questImpossible(st, q.id)).map(q => q.id), z = { c, t: 0, n: 0, ready: [], later: [], done: [], next: 0, lv: 200 }; const need = q => Math.max(Q[q].l, minLevel(q));
      const depth = new Map(), dep = (q, s = new Set()) => { if (depth.has(q)) return depth.get(q); if (s.has(q)) return 0; s.add(q); const d = questDeps(st, q).filter(x => Q[x] && Q[x].c === c); const v = d.length ? 1 + Math.max(...d.map(x => dep(x, s))) : 0; depth.set(q, v); return v; };
      for (const q of l) {
        if (isDone(st, q)) { z.done.push(q); z.t++; z.n++; continue; } z.t++;
        const s = status(st, q); z.lv = Math.min(z.lv, need(q)); if (s === 'active' || (s === 'ready' && need(q) <= st.level + 5)) z.ready.push(q); else { z.later.push(q); if (s !== 'locked' || need(q) > st.level) { const n = need(q); if (n > st.level && (!z.next || n < z.next)) z.next = n; } }
      }
      const by = (a, b) => (status(st, b) === 'active') - (status(st, a) === 'active') || away(a) - away(b) || dep(a) - dep(b) || Q[a].l - Q[b].l || a - b; z.ready.sort(by); z.later.sort((a, b) => dep(a) - dep(b) || Q[a].l - Q[b].l || a - b); z.done.sort((a, b) => Q[a].l - Q[b].l || a - b); return z;
    }
    const zones = st => [...new Set(countable.map(q => q.c))].map(c => zone(st, c)).filter(z => z.t);
    // Zone à finir d'abord proposée à un personnage qui n'a rien choisi
    const firstZone = st => { if (st.level > 30) return 0; const z = zone(st, START); return z.t && z.n < z.t ? START : 0; };
    function goal(st, now = Date.now()) {
      const all = db.P.filter(P => P.st.length || P.pre.length).map(P => plan(st, P.id)); const main = all.filter(x => !x.P.ev);
      const use = new Map(); for (const x of all) for (const q of x.quests) { if (!use.has(q)) use.set(q, []); use.get(q).push(x.P.id); }
      const left = x => x.total - x.done; for (const x of all) x.lv = x.quests.length > 1 ? Math.max(...x.quests.map(q => Q[q].l)) : x.P.L; // sans vraie suite de quêtes, le jeu indique seulement une fourchette
      const road = main.filter(x => !x.owned && x.total).sort((a, b) => Math.max(a.lv, st.level) - Math.max(b.lv, st.level) || left(a) - left(b) || a.lv - b.lv);
      const path = new Set(main.flatMap(x => x.quests)); const pathDone = [...path].filter(q => isDone(st, q)).length;
      const reach = [...path].filter(q => Math.max(Q[q].l, minLevel(q)) <= st.level && !questImpossible(st, q)); const reachDone = reach.filter(q => isDone(st, q)).length;
      const can = countable.filter(q => !questImpossible(st, q.id)); const cats = new Map();
      for (const q of can) { const c = cats.get(q.c) || { c: q.c, t: 0, n: 0, open: 0 }; c.t++; if (isDone(st, q.id)) c.n++; else if (Math.max(q.l, minLevel(q.id)) <= st.level) c.open++; cats.set(q.c, c); }
      const D = 86400000, log = (st.log || []).filter(e => Q[e[1]]), last = log.slice(-10), useful = last.filter(e => use.has(e[1])).length;
      const day = new Date(now); day.setHours(0, 0, 0, 0); const mon = day.getTime() - ((day.getDay() + 6) % 7) * D;
      const weeks = Array.from({ length: 8 }, (_, i) => ({ t: mon - (7 - i) * 7 * D, d: 0, o: 0 })); for (const e of log) { const w = weeks.findLast(x => e[0] >= x.t); if (w) use.has(e[1]) ? w.d++ : w.o++; }
      const recent = log.filter(e => e[0] > now - 28 * D), span = log.length ? Math.min(28, Math.max(1, (now - log[0][0]) / D)) : 0; const pace = span >= 3 && recent.length >= 5 ? recent.filter(e => use.has(e[1])).length / span * 7 : 0; // quêtes Dofus par semaine
      const todo = reach.length - reachDone; let mood = 'start';
      if (last.length >= 3) mood = useful / last.length >= .5 || !todo ? 'good' : useful / last.length >= .2 ? 'mid' : 'off';
      return { all, main, use, road, own: main.filter(x => x.owned).length, path: path.size, pathDone, reach: reach.length, reachDone, todo, quests: can.length, questsDone: can.filter(q => isDone(st, q.id)).length, cats: [...cats.values()].sort((a, b) => (b.open > 0) - (a.open > 0) || b.n / b.t - a.n / a.t || a.t - b.t), last: last.length, useful, weeks, pace, mood };
    }

    // Parmi des quêtes dites « en cours », celles qui sont forcément terminées : prérequis d'une autre, ou tutoriel depuis longtemps passé.
    function surelyDone(st, ids) { const l = ids.filter(i => Q[i]), out = new Set(l.filter(i => Q[i].c === 24 && st.level >= 10)); for (const i of l) for (const q of closure(st, i)) if (q !== i && l.includes(q)) out.add(q); return [...out]; }

    // --- kamas --------------------------------------------------------------------
    const GATHER = [28, 26, 2, 24, 36];
    let wanted = null; // objet → quêtes qui le réclament : autant de joueurs qui en cherchent
    function demand(i) {
      if (!wanted) { wanted = new Map(); for (const q of countable) for (const x of q.s) for (const o of x.o) if (o.it && o.t !== 17 && db.I[o.it] && !db.I[o.it].qi) { if (!wanted.has(o.it)) wanted.set(o.it, new Set()); wanted.get(o.it).add(q.id); } }
      const w = wanted.get(i); return w ? w.size : 0;
    }
    const jobLv = (st, j) => Math.min(st.sub === false ? 60 : 200, (st.jl && st.jl[j]) || 1);
    const zoneOk = (st, z) => db.S[z] && (st.sub !== false || db.S[z].f);
    const jobId = n => +Object.keys(db.jobs).find(k => db.jobs[k] === n) || 0;
    let droppers = null;
    // Comment obtenir un objet avec ce niveau : récolte, butin ou fabrication
    function source(st, i, depth = 0) {
      for (const j of GATHER) { const h = (db.H[j] || []).find(x => x.i === i); if (h) return { k: 'h', j, l: h.l, ok: jobLv(st, j) >= h.l, z: h.z.find(z => zoneOk(st, z[0])) }; }
      if (!droppers) { droppers = new Map(); for (const z in db.F) for (const m of db.F[z]) for (const d of m[3]) { if (!droppers.has(d[0])) droppers.set(d[0], []); droppers.get(d[0]).push({ z: +z, m: m[0], l: m[1], L: m[2], p: d[1] }); } }
      const d = (droppers.get(i) || []).filter(x => zoneOk(st, x.z)).sort((a, b) => (a.L > st.level + 3) - (b.L > st.level + 3) || b.p - a.p || a.l - b.l)[0]; if (d) return { k: 'd', ...d, ok: d.L <= st.level + 3 };
      const r = db.R[i]; if (r) { const j = jobId(r.j); return { k: 'c', j, l: r.l, ok: jobLv(st, j) >= r.l && (depth > 2 || r.g.every(g => source(st, g[0], depth + 1).ok)) }; }
      return { k: '', ok: false };
    }
    function almanaxOf(d) { const k = `${d.getDate()}/${d.getMonth() + 1}`; return db.X[k + '/' + d.getFullYear()] || db.X[k] || null; }
    function money(st, opts = {}) {
      const now = opts.now || new Date(), price = i => (st.k && st.k.price && st.k.price[i]) || 0;
      const almanax = []; for (let n = 1; n <= 21; n++) { const d = new Date(now); d.setDate(d.getDate() + n); const a = almanaxOf(d); if (a && a.it && db.I[a.it]) almanax.push({ d, it: a.it, q: a.q, src: source(st, a.it) }); }
      const harvest = GATHER.map(j => { const lv = jobLv(st, j), l = (db.H[j] || []).filter(x => x.l <= lv); if (!l.length) return null;
        const best = l.slice(-3).reverse().map(x => ({ ...x, z: x.z.filter(z => zoneOk(st, z[0])) })).filter(x => x.z.length).sort((a, b) => price(b.i) - price(a.i) || b.l - a.l); if (!best.length) return null;
        const w = new Map(); for (const x of best) for (const z of x.z) w.set(z[0], (w.get(z[0]) || 0) + z[1] * (price(x.i) || 1)); const zone = [...w].sort((a, b) => b[1] - a[1])[0][0];
        const next = (db.H[j] || []).find(x => x.l > lv); return { j, lv, zone, list: l.filter(x => x.z.some(z => z[0] === zone)).map(x => ({ i: x.i, l: x.l, n: x.z.find(z => z[0] === zone)[1] })).sort((a, b) => b.l - a.l), next }; }).filter(Boolean);
      const zones = Object.keys(db.F).map(Number).filter(z => zoneOk(st, z)).map(z => {
        const ms = db.F[z], lo = Math.min(...ms.map(m => m[1])), hi = Math.max(...ms.map(m => m[2])), av = ms.reduce((t, m) => t + (m[1] + m[2]) / 2, 0) / ms.length; if (av > st.level + 2 || av < st.level - 8 - st.level / 8) return null;
        const it = new Map(); for (const m of ms) for (const [i, p] of m[3]) { const e = it.get(i) || { i, p: 0, n: 0 }; e.p = Math.max(e.p, p); e.n++; it.set(i, e); }
        const l = [...it.values()].map(e => ({ ...e, v: e.p / 100 * (price(e.i) || Math.min(40, db.I[e.i].u || 0) + 6 * Math.min(4, demand(e.i))) * e.n / ms.length })).sort((a, b) => b.v - a.v); const priced = l.filter(e => price(e.i)).length;
        return { z, lo, hi, list: l.slice(0, 5), mons: ms.map(m => m[0]), v: l.reduce((t, e) => t + e.v, 0) * Math.max(.05, 1 - Math.abs(st.level - av) / (20 + st.level / 5)), priced }; }).filter(Boolean).sort((a, b) => (b.priced > 0) - (a.priced > 0) || b.v - a.v).slice(0, 4);
      const crafts = Object.keys(db.R).map(Number).map(i => { const r = db.R[i], j = jobId(r.j); if (!db.I[i] || db.I[i].qi || jobLv(st, j) < r.l) return null; const d = demand(i), a = almanax.filter(x => x.it === i).length; if (!d && !a && !price(i)) return null; const c = cost(st, i); const ok = r.g.filter(g => source(st, g[0]).ok).length; return { i, j, d, a, ok, n: r.g.length, m: c.full && price(i) ? c.margin : null, s: d + a * 6 + ok / r.g.length * 4 }; }).filter(Boolean).sort((a, b) => (b.m !== null) - (a.m !== null) || (b.m || 0) - (a.m || 0) || b.s - a.s).slice(0, 12);
      const quests = suggest(st, []).filter(x => x.ka > 0).sort((a, b) => b.ka / b.du - a.ka / a.du || b.ka - a.ka).slice(0, 6);
      return { almanax, harvest, zones, crafts, quests };
    }
    // Coût et marge d'une fabrication avec les prix notés par le joueur
    function cost(st, i) {
      const r = db.R[i], P = (st.k && st.k.price) || {}, tax = st.k && st.k.tax !== undefined ? st.k.tax : 2; if (!r) return { full: false, cost: 0, miss: 0, margin: 0 };
      let c = 0, miss = 0; for (const [g, q] of r.g) P[g] ? c += P[g] * q : miss++; const sell = P[i] || 0; return { full: !miss, cost: c, miss, sell, net: sell * (1 - tax / 100), margin: sell * (1 - tax / 100) - c };
    }
    function subscription(st, now = Date.now()) { // ce qu'il manque pour un mois
      const k = st.k || {}, price = Math.round((k.og || 5200) * (k.rate || 1313)), have = k.have || 0, left = Math.max(0, price - have); const end = k.end ? new Date(k.end + 'T00:00:00').getTime() : 0, days = end ? Math.max(0, Math.ceil((end - now) / 86400000)) : null;
      return { price, have, left, past: !!end && end + 86400000 <= now, pct: price ? Math.min(1, have / price) : 0, days, perDay: days === null ? null : Math.ceil(left / Math.max(1, days)) };
    }

    // Cocher une quête coche aussi tout ce qui était obligatoire avant.
    function closure(st, id) {
      const out = new Set(), stack = [+id];
      while (stack.length) { const q = stack.pop(); if (out.has(q) || !Q[q]) continue; out.add(q); questDeps(st, q).forEach(d => { if (!isDone(st, d)) stack.push(d); }); }
      return [...out];
    }

    return { parse, evalNode, status, questDeps, minLevel, notes, questReward, duration, achQuests, isLong, seasonal, achState, plan, shopping, suggest, route, dungeonsFor, closure, surelyDone, goal, zone, zones, firstZone, money, cost, subscription, source, demand, jobLv, GATHER, levelSpan, levelFor, listed, alignLevel, questImpossible, objQuest };
  }

  // --- rapprochement des textes lus à l'écran avec les noms de quêtes --------------
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, ' ').trim();
  const squash = s => norm(s).replace(/ /g, '').replace(/[il1|]/g, 'i').replace(/[o0]/g, 'o');
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const c = [i]; let m = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); m = Math.min(m, c[j]); } if (m > max) return max + 1; p = c; }
    return p[b.length];
  }
  function matcher(db) {
    const idx = new Map(); const all = [];
    for (const id in db.Q) { const k = squash(db.Q[id].n); if (!k) continue; if (!idx.has(k)) { idx.set(k, []); all.push(k); } idx.get(k).push(+id); }
    const find = (text, prefix) => {
      const k = squash(text); if (k.length < 4) return null;
      if (idx.has(k)) return { ids: idx.get(k), d: 0 };
      const max = k.length < 8 ? 1 : k.length < 16 ? 2 : 3;
      let best = null, bd = max + 1, tie = false;
      for (const c of all) { const d = dist(k, c, Math.min(max, bd)); if (d < bd) { bd = d; best = c; tie = false; } else if (d === bd && best && d <= max) tie = true; }
      if (best && !tie) return { ids: idx.get(best), d: bd };
      if (prefix && k.length >= 12) { const c = all.filter(x => x.startsWith(k)); if (c.length === 1) return { ids: idx.get(c[0]), d: 0 }; }
      return null;
    };
    // Lignes du chat : « [12:03] Quête terminée : Nom »
    const chat = lines => {
      const out = [];
      lines.forEach((raw, i) => {
        const m = /(nouvelle\s+qu\S{1,3}te|qu\S{1,3}te\s+termin\S{1,3}|qu\S{1,3}te\s+mise\s+\S{1,2}\s+jour)\s*[:;.]\s*(.+)$/i.exec(raw); if (!m) return;
        const kind = /nouvelle/i.test(m[1]) ? 'new' : /termin/i.test(m[1]) ? 'done' : 'update';
        const name = m[2].replace(/[[\]]/g, ' ').trim();
        const r = (lines[i + 1] && !/^\W*\d{1,2}[:.]\d{2}|qu\S{1,3}te\s/i.test(lines[i + 1]) && find(name + ' ' + lines[i + 1])) || find(name, true);
        if (r) out.push({ kind, ids: r.ids, raw });
      });
      return out;
    };
    // Kamas gagnés ou dépensés annoncés dans le chat : « [12:02] Vous avez gagné 1 250 kamas. »
    const kamas = lines => lines.map(l => {
      const m = /(gagn\S{1,2}|perdu|montant total)\s*:?\s*([\dOoIl|][\dOoIl| .,\u00a0\u202f]*?)\s*kamas?\b/i.exec(l); if (!m) return null; const v = parseInt(m[2].replace(/[oO]/g, '0').replace(/[Il|]/g, '1').replace(/\D/g, ''), 10); if (!v || v > 5e8) return null;
      const h = /^\W{0,2}(\d{1,2})[:.](\d{2})/.exec(l); return { v: /perdu/i.test(m[1]) ? -v : v, t: h ? +h[1] * 60 + +h[2] : -1 };
    }).filter(Boolean);
    return { find, chat, kamas };
  }
  // Titre de la fenêtre du jeu : « Nom - Classe - 3.8.4.9 - Release »
  function who(db, title) {
    const t = String(title || '').split(' - '); if (t.length < 3) return null;
    const b = db.breeds.find(x => norm(x.n) === norm(t[1])); return b && t[0].trim() ? { name: t[0].trim(), breed: b.id } : null;
  }
  // Niveau affiché à côté du nom ou de la classe (profil, caractéristiques) : « NIV. 134 ENIRIPSA »
  function readLevel(lines, name, breed) {
    const n = squash(name || ''), b = squash(breed || ''); const has = (l, k) => { if (k.length < 3) return false; const x = squash(l); if (x.includes(k)) return true; return k.length > 6 && Math.abs(x.length - k.length) < 3 && dist(x, k, 2) <= 2; };
    for (let i = 0; i < lines.length; i++) {
      if (/^\W{0,2}\d{1,2}[:.]\d{2}/.test(lines[i])) continue; // ligne de chat
      const m = /(?:^|[^a-z])n[il1|]v(?:eau)?\s*[.,:]?\s*(\d{1,4})(?!\s*(?:requis|\d|%|\/))/i.exec(lines[i]) || (b.length > 2 && has(lines[i], b) && /(?:^|\s)(\d{1,3})\s+\S{2,}\s*$/.exec(lines[i])); if (!m) continue;
      const v = +m[1]; if (v < 1 || v > 2000) continue; const near = lines.slice(Math.max(0, i - 3), i + 4).filter(l => !/^\W{0,2}\d{1,2}[:.]\d{2}/.test(l));
      if (near.some(l => has(l, n)) || has(lines[i], b)) return Math.min(200, v);
    }
    return 0;
  }
  // Plusieurs quêtes portent parfois le même nom : on garde celle qui est logique pour le personnage.
  function choose(E, st, ids, kind) {
    const rank = { active: kind === 'new' ? 1 : 5, ready: 4, level: 2, locked: 2, done: 0, never: -1 };
    return ids.slice().sort((a, b) => rank[E.status(st, b)] - rank[E.status(st, a)] || a - b)[0];
  }
  return { create, matcher, choose, who, readLevel, norm, SEASON_CATS, HIDDEN_CATS };
});
