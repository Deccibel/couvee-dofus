'use strict';
// Relie une quête à sa page sur dofuspourlesnoobs.com. Le site interdit de reproduire ses textes : Couvée n'en copie rien,
// elle lit seulement son plan du site (fait pour ça) et ouvre la vraie page.
const SITE = 'https://www.dofuspourlesnoobs.com', HOST = /^(www\.)?dofuspourlesnoobs\.com$/;
const ENT = { é: 'eacute', è: 'egrave', ê: 'ecirc', ë: 'euml', à: 'agrave', â: 'acirc', ä: 'auml', ç: 'ccedil', î: 'icirc', ï: 'iuml', ô: 'ocirc', ö: 'ouml', ù: 'ugrave', û: 'ucirc', ü: 'uuml', œ: 'oelig', æ: 'aelig', '…': 'hellip', '’': 'rsquo', '«': 'laquo', '»': 'raquo', '–': 'ndash' };
const squash = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
// Les adresses du site ont trois styles selon leur âge : sans accent, accent écrit en toutes lettres (« eacute »), accent supprimé.
function keys(name) {
  const n = String(name).normalize('NFC').toLowerCase(), plain = n.replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), ent = n.replace(/[^\x00-\x7f]/g, c => ENT[c] || '');
  return [...new Set([squash(plain), squash(ent), squash(ent.replace(/hellip|rsquo|laquo|raquo|ndash/g, '')), squash(n)])].filter(k => k.length > 3);
}
// Même titre au pluriel ou à l'article près.
const loose = n => n.split(/[^a-z0-9]+/).filter(w => !/^(l|le|la|les|d|de|du|des)$/.test(w)).map(w => w.replace(/s$/, '')).join('');
const ascii = n => [n.replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), n.replace(/[^\x00-\x7f]/g, c => /[’«»…–]/.test(c) ? ' ' : ENT[c] || '')];
function index(xml) {
  const m = new Map();
  for (const [, u] of String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) { let x; try { x = new URL(u); } catch { continue; } if (x.protocol !== 'https:' || !HOST.test(x.hostname) || !/^\/[a-z0-9-]+\.html$/i.test(x.pathname)) continue; const k = squash(x.pathname.slice(1, -5)); if (!m.has(k)) m.set(k, x.pathname); }
  return m;
}
function find(idx, name) {
  return page(idx, name) || page(idx, String(name).replace(/ pour (amateur|spécialiste|expert)$/i, ' pour touriste').replace(/ (novices|matures|vénérables)$/i, ' juvéniles')); // une seule page pour toutes les difficultés
}
function page(idx, name) {
  const K = keys(name), low = String(name).normalize('NFC').toLowerCase(); for (const k of K) if (idx.has(k)) return SITE + idx.get(k);
  if (!idx.loose) { idx.loose = new Map(); for (const p of idx.values()) { const k = loose(p.slice(1, -5).toLowerCase()); idx.loose.set(k, idx.loose.has(k) ? null : p); } }
  for (const n of ascii(low)) { const p = idx.loose.get(loose(n)); if (p) return SITE + p; }
  for (const k of K) if (k.length >= 14) { const l = [...idx].filter(([s]) => s.startsWith(k)); if (l.length === 1) return SITE + l[0][1]; } // une page pour plusieurs variantes de la quête
  return /^offrande à /.test(low) && idx.has('calendrierdelalmanax') ? SITE + idx.get('calendrierdelalmanax') : null;
}
const search = name => 'https://www.google.com/search?q=' + encodeURIComponent(`site:dofuspourlesnoobs.com "${name}"`);
const inside = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOST.test(x.hostname); } catch { return false; } };
module.exports = { SITE, keys, index, find, search, inside };
