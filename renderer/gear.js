'use strict';
// Calculs de stuff : poids des caractéristiques, meilleur équipement par emplacement, ordre d'achat. Sans interface, pour être testé seul.
(function (root) {
  const EL = { 1: { n: 'Terre', s: 10, d: 88, st: 'Force' }, 2: { n: 'Feu', s: 15, d: 89, st: 'Intelligence' }, 3: { n: 'Eau', s: 13, d: 90, st: 'Chance' }, 4: { n: 'Air', s: 14, d: 91, st: 'Agilité' } };
  const SLOTS = [['cha', 'Chapeau'], ['cap', 'Cape'], ['amu', 'Amulette'], ['ann', 'Anneau'], ['an2', 'Anneau'], ['cei', 'Ceinture'], ['bot', 'Bottes'], ['arm', 'Arme'], ['bou', 'Bouclier'], ['fam', 'Familier ou monture']];
  const kind = s => (s === 'an2' ? 'ann' : s); const MOUNT = /^(Dragodinde|Muldo|Volkorne)$/;
  const STYLES = { eq: 'Équilibré', deg: 'Dégâts', tank: 'Résistant', xp: 'Sagesse et butin' };
  // Points naturels d'un personnage : 5 par niveau. Coût lu dans la classe : [[à partir de, prix], …]
  function reach(points, cost) { let v = 0, left = points; const c = cost && cost.length ? cost : [[0, 1]]; for (let i = 0; i < c.length; i++) { const to = i + 1 < c.length ? c[i + 1][0] : Infinity, n = Math.min(to - v, Math.floor(left / c[i][1])); v += n; left -= n * c[i][1]; if (v < to) break; } return { v, left }; }
  const spend = (v, cost) => { let t = 0; for (let i = 0; i < cost.length; i++) { const a = cost[i][0], b = i + 1 < cost.length ? cost[i + 1][0] : Infinity; if (v > a) t += (Math.min(v, b) - a) * cost[i][1]; } return t; };
  // Conseil de répartition : l'élément tant qu'un point coûte 1 ou 2, plus loin seulement quand la Vitalité est déjà correcte
  function points(level, el, cost) { const all = (level - 1) * 5, s = EL[el].s, c = cost[s] || [[0, 1]]; const cap = level >= 180 ? 300 : level >= 60 ? 200 : 100; const max = reach(all, c), v = Math.min(cap, max.v), used = spend(v, c); return { all, main: v, used, vit: all - used, max: max.v }; }
  // Niveau d'un sort pour ce personnage, puis dégâts moyens par PA dans chaque élément
  const grade = (sp, lv) => sp.l.filter(x => x <= lv).length - 1;
  function elements(B, level) { return Object.keys(EL).map(Number).map(e => { const l = B.s.map(s => { const g = grade(s, level); const d = g >= 0 && s.el[g] && s.el[g].find(x => x[0] === e); return d && s.ap ? { s, g, m: (d[1] + d[2]) / 2, pa: (d[1] + d[2]) / 2 / s.ap } : null; }).filter(Boolean).sort((a, b) => b.pa - a.pa); const t = l.slice(0, 3); return { e, n: l.length, list: l, pa: t.length ? t.reduce((a, x) => a + x.pa, 0) / t.length : 0, base: t.length ? t.reduce((a, x) => a + x.m, 0) / t.length : 0 }; }).sort((a, b) => b.pa * Math.min(3, b.n) - a.pa * Math.min(3, a.n)); }
  // Élément conseillé : ce que les sorts donnent maintenant et trente niveaux plus loin, pour ne pas changer d'avis en route
  function advised(B, level) { const l = elements(B, level), n = elements(B, Math.min(200, level + 30)); const v = (k, e) => { const x = k.find(y => y.e === e), m = Math.max(...k.map(y => y.pa * Math.min(3, y.n)), 1); return x.pa * Math.min(3, x.n) / m; }; return l.map(x => ({ ...x, s: v(l, x.e) + v(n, x.e) })).sort((a, b) => b.s - a.s); }
  // Valeur d'un point de chaque caractéristique, comptée en « points de l'élément »
  function weights(el, level, base, style = 'eq') {
    const E = EL[el], S = 30 + 3.2 * level, k = 1 + S / 100, D = 100 / Math.max(6, base || 8 + level * .12), dmg = style === 'tank' ? .55 : style === 'xp' ? .6 : 1, w = {}; const at = (c, v) => { w[c] = (w[c] || 0) + v; };
    at(E.s, dmg); at(25, dmg); at(E.d, D * dmg); at(16, D * dmg); if (el === 1) at(92, D * .15); at(18, .8 * k * .5 * dmg); at(86, D * .12 * dmg); at(123, k * dmg); at(120, k * .5 * dmg); at(125, k * .5 * dmg); at(122, k * .25 * dmg);
    at(1, 14 * k + 12); at(23, 9 * k + 12); at(19, 4 * k); at(26, 1.5); const def = { eq: 1, deg: .35, tank: 2.4, xp: .8 }[style];
    at(11, .2 * def); for (const c of [33, 34, 35, 36, 37]) at(c, (1 + level / 100) * def); for (const c of [54, 55, 56, 57, 58]) at(c, .5 * def); at(85, .15 * def); at(87, .2 * def); at(121, 3 * def); at(124, 3 * def); at(79, 1 * def); at(78, .9 * def); at(27, .5 * def); at(28, .5 * def);
    at(12, style === 'xp' ? 3 : .3); at(48, style === 'xp' ? 1.5 : .12); at(44, .01); at(49, .3); at(82, .3); at(83, .3); at(84, .1); at(40, .01); return w;
  }
  const mid = e => (e[2] === undefined ? e[1] : (e[1] + e[2]) / 2);
  const value = (l, w) => l.reduce((t, e) => t + (w[e[0]] || 0) * mid(e), 0);
  // Conditions d'un objet : vrai, faux, ou inconnu (null) quand elle ne dépend pas du stuff
  const CS = { CS: 10, CV: 11, CW: 12, CC: 13, CA: 14, CI: 15 };
  function cond(txt, ctx) {
    let i = 0; const s = String(txt).replace(/\s/g, '');
    const cmp = (a, o, b) => (o === '<' ? a < b : o === '>' ? a > b : o === '=' ? a === b : a !== b); const and = (a, b) => (a === false || b === false ? false : a === null || b === null ? null : true), or = (a, b) => (a === true || b === true ? true : a === null || b === null ? null : false);
    const atom = () => { if (s[i] === '(') { i++; const v = ex(); i++; return v; } const m = /^([A-Za-z]{2})([<>=!~X])([^&|()]*)/.exec(s.slice(i)); if (!m) { i = s.length; return null; } i += m[0].length; const n = +m[3]; if (m[1] === 'PL') return cmp(ctx.level, m[2], n); if (m[1] === 'PG') return cmp(ctx.breed, m[2], n); if (m[1] === 'CP') return cmp(ctx.pa, m[2], n); if (m[1] === 'CM') return cmp(ctx.pm, m[2], n); if (m[1] === 'pk') return cmp(ctx.bonus, m[2], n); if (CS[m[1]]) return cmp(ctx.stat(CS[m[1]]), m[2], n); return null; };
    const term = () => { let v = atom(); while (s[i] === '&') { i++; v = and(v, atom()); } return v; }; const ex = () => { let v = term(); while (s[i] === '|') { i++; v = or(v, term()); } return v; }; return ex();
  }
  const CN = { CS: 'Force', CV: 'Vitalité', CW: 'Sagesse', CC: 'Chance', CA: 'Agilité', CI: 'Intelligence', CP: 'PA', CM: 'PM', PL: 'Niveau' };
  function condText(c, breeds = []) { const l = []; for (const m of String(c).matchAll(/([A-Za-z]{2})([<>=!~X])([^&|()]*)/g)) { const n = CN[m[1]]; if (n) l.push(`${n} ${m[2] === '<' ? 'inférieur à' : m[2] === '>' ? 'supérieur à' : m[2] === '=' ? '=' : 'différent de'} ${m[3]}`); else if (m[1] === 'pk') l.push(`moins de ${m[3]} bonus de panoplie`); else if (m[1] === 'PG') { const b = breeds.find(x => x.id === +m[3]); l.push(b ? `${m[2] === '!' ? 'pas ' : ''}classe ${b.n}` : 'classe précise'); } else if (m[1] === 'BI') l.push('non échangeable ou retiré du jeu'); else l.push('condition particulière, à lire en jeu'); } return [...new Set(l)].join(/\|/.test(c) ? ' ou ' : ', '); }
  function create(D) {
    const E = D.E, T = D.T, ids = Object.keys(E).map(Number);
    const usable = (e, L, o) => e.l <= L && (e.o & 3 || (e.o & 4 && !e.c) || (MOUNT.test(e.t) && o.mount)) && !/^(Outil|Pioche)$/.test(e.t) && !(e.s === 'fam' && !o.sub) && !(e.c && cond(e.c, { level: L, breed: o.breed, pa: 6, pm: 3, bonus: 0, stat: () => 1e9 }) === null);
    // Total d'un équipement : objets, bonus de panoplie, PA et PM plafonnés
    function total(build) { const s = {}, sets = {}; for (const k in build) { const e = E[build[k]]; if (!e) continue; for (const x of e.e) s[x[0]] = (s[x[0]] || 0) + mid(x); if (e.p) (sets[e.p] = sets[e.p] || new Set()).add(build[k]); } let bonus = 0; const l = []; for (const p in sets) { const n = sets[p].size, b = T[p] && T[p].b[n - 1]; if (b && b.e.length) { bonus += n - 1; l.push([+p, n]); for (const x of b.e) s[x[0]] = (s[x[0]] || 0) + x[1]; } } return { s, sets: l, bonus }; }
    function rate(build, w, o) {
      const t = total(build), L = o.level, pa0 = L >= 100 ? 7 : 6; let v = 0; for (const c in t.s) { let x = t.s[c]; if (+c === 1) x = Math.min(x, 12 - pa0); else if (+c === 23) x = Math.min(x, 3); v += (w[c] || 0) * x; }
      const ctx = { level: L, breed: o.breed, pa: pa0 + (t.s[1] || 0), pm: 3 + (t.s[23] || 0), bonus: t.bonus, stat: c => (t.s[c] || 0) + (c === o.main ? o.nat : c === 11 ? 50 + 5 * L : 0) }; let bad = 0; for (const k in build) { const e = E[build[k]]; if (e && e.c && cond(e.c, ctx) !== true) bad++; } return { v: v - bad * 400, t, bad };
    }
    function best(o) { // o : { level, el, breed, base, style, nat, sub, mount, ban }
      const w = weights(o.el, o.level, o.base, o.style), opt = { ...o, main: EL[o.el].s, nat: o.nat || 0 }; const pool = {}; for (const [k] of SLOTS) if (k !== 'an2') pool[k] = [];
      for (const i of ids) { const e = E[i]; if (!pool[e.s] || (o.ban && o.ban[i]) || !usable(e, o.level, o)) continue; pool[e.s].push([i, value(e.e, w)]); } for (const k in pool) pool[k].sort((a, b) => b[1] - a[1]); const ok = new Set(Object.values(pool).flat().map(x => x[0])), val = new Map(Object.values(pool).flat());
      const setL = Object.keys(T).map(Number).map(p => { const l = T[p].i.filter(i => ok.has(i)); if (l.length < 2) return null; const by = {}; for (const i of l) { const s = E[i].s; if (s === 'ann' && by.ann) { by.an2 = i; continue; } if (!by[s] || val.get(i) > val.get(by[s])) by[s] = i; } const n = Object.keys(by).length, b = T[p].b[n - 1]; return n < 2 ? null : { p, by, v: Object.values(by).reduce((t, i) => t + val.get(i), 0) + (b ? value(b.e, w) : 0) - Object.keys(by).reduce((t, s) => t + ((pool[kind(s)][0] || [0, 0])[1]) * .8, 0) }; }).filter(Boolean).sort((a, b) => b.v - a.v).slice(0, 22);
      const cand = {}; for (const k in pool) cand[k] = [...new Set([...pool[k].slice(0, 22).map(x => x[0]), ...setL.flatMap(s => Object.values(s.by)).filter(i => E[i].s === k)])];
      const start = {}; for (const [k] of SLOTS) { const l = pool[kind(k)]; const x = l[k === 'an2' ? 1 : 0]; if (x && x[1] > 0) start[k] = x[0]; }
      const seeds = [start, ...setL.map(s => ({ ...start, ...s.by }))]; for (let a = 0; a < Math.min(9, setL.length); a++) for (let b = 0; b < Math.min(9, setL.length); b++) if (a !== b) seeds.push({ ...start, ...setL[b].by, ...setL[a].by });
      const tidy = b => { if (b.ann && b.ann === b.an2) { const x = pool.ann.find(y => y[0] !== b.ann); if (x) b.an2 = x[0]; else delete b.an2; } return b; }; let top = null; const ranked = seeds.map(s => { const b = tidy({ ...s }); return [b, rate(b, w, opt).v]; }).sort((a, b) => b[1] - a[1]).slice(0, 12);
      const climb = (b, turns = 6) => { let v = rate(b, w, opt).v; for (let turn = 0, go = true; go && turn < turns; turn++) { go = false; for (const [k] of SLOTS) for (const i of cand[kind(k)]) { if (b[k] === i || (kind(k) === 'ann' && (b.ann === i || b.an2 === i))) continue; const n = { ...b, [k]: i }, x = rate(n, w, opt).v; if (x > v + 1e-6) { b = n; v = x; go = true; } } } return { b, v }; };
      for (const [s] of ranked) { const x = climb(s); if (!top || x.v > top.v) top = x; }
      // Changer un objet à la fois peut bloquer sur une panoplie : on essaie d'y poser chaque autre panoplie, entière ou par deux objets, puis on réajuste.
      const packs = setL.flatMap(({ by }) => { const k = Object.keys(by), o = [by]; for (let a = 0; a < k.length; a++) for (let b = a + 1; b < k.length; b++) o.push({ [k[a]]: by[k[a]], [k[b]]: by[k[b]] }); return k.length > 2 ? o : [by]; });
      for (let turn = 0, go = !!top; go && turn < 4; turn++) { go = false; const near = packs.map(p => { const b = tidy({ ...top.b, ...p }); return [b, rate(b, w, opt).v]; }).sort((a, b) => b[1] - a[1]).slice(0, 14); for (const [b] of near) { const x = climb(b, 3); if (x.v > top.v + 1e-6) { top = x; go = true; } } }
      if (!top) return null; for (const k of Object.keys(top.b)) { const n = { ...top.b }; delete n[k]; if (rate(n, w, opt).v >= top.v) { top.b = n; } } const r = rate(top.b, w, opt); return { build: top.b, v: r.v, stats: r.t.s, sets: r.t.sets, w, opt };
    }
    // Quoi obtenir d'abord : à chaque étape l'objet qui apporte le plus, panoplies comprises
    function order(res, own = {}) { const cur = {}; for (const k in res.build) if (own[res.build[k]]) cur[k] = res.build[k]; const out = []; let v = rate(cur, res.w, res.opt).v; const left = Object.keys(res.build).filter(k => !cur[k]); while (left.length) { let bi = 0, bv = -1e9; left.forEach((k, i) => { const x = rate({ ...cur, [k]: res.build[k] }, res.w, res.opt).v; if (x > bv) { bv = x; bi = i; } }); const k = left.splice(bi, 1)[0]; cur[k] = res.build[k]; out.push({ k, i: res.build[k], gain: bv - v }); v = bv; } return out; }
    // Panoplies proches du niveau, notées avec le bonus complet
    function sets(o, span = 25) { const w = weights(o.el, o.level, o.base, o.style); return Object.keys(T).map(Number).filter(p => T[p].l <= o.level && T[p].l >= o.level - span && T[p].i.some(i => E[i].o & 3)).map(p => { const s = T[p], n = s.i.length, b = s.b[n - 1] || s.b.at(-1) || { e: [] }; return { p, n, v: s.i.reduce((t, i) => t + value(E[i].e, w), 0) + value(b.e, w), avg: 0 }; }).map(x => ({ ...x, avg: x.v / x.n })).sort((a, b) => b.avg - a.avg); }
    return { best, order, sets, total, rate, value, weights };
  }
  const api = { EL, SLOTS, STYLES, create, weights, elements, advised, grade, reach, points, cond, condText, kind };
  if (typeof module !== 'undefined') module.exports = api; else root.Gear = api;
})(typeof window !== 'undefined' ? window : globalThis);
