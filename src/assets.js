'use strict';
// Images du jeu lues à la demande dans les bundles installés : rien n'est recopié ni téléchargé.
// Un index (clé → fichier, position, taille, format) est construit une fois par version du jeu.
const fs = require('fs');
const path = require('path');
const { lz4, openSerialized, readObject } = require('./unity');

// Bundle ouvert par morceaux : seuls les blocs utiles sont décompressés.
function openLazy(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const at = (o, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, o); return b; };
    const h = at(0, 256); let p = 0;
    const cstr = () => { const e = h.indexOf(0, p); const s = h.toString('latin1', p, e); p = e + 1; return s; };
    if (cstr() !== 'UnityFS') throw new Error('pas un bundle UnityFS : ' + file);
    const ver = h.readUInt32BE(p); p += 4; cstr(); cstr(); p += 8;
    const cs = h.readUInt32BE(p), us = h.readUInt32BE(p + 4), fl = h.readUInt32BE(p + 8); p += 12;
    if (ver >= 7) p = (p + 15) & ~15;
    const size = fs.fstatSync(fd).size; const end = (fl & 0x80) !== 0;
    let info = at(end ? size - cs : p, cs); if (!end) p += cs;
    if ((fl & 63) === 2 || (fl & 63) === 3) info = lz4(info, us); else if (fl & 63) throw new Error('index compressé autrement');
    if (fl & 0x200) p = (p + 15) & ~15;
    let q = 16; const nb = info.readUInt32BE(q); q += 4; const blocks = []; let u0 = 0;
    for (let i = 0; i < nb; i++, q += 10) { const u = info.readUInt32BE(q), c = info.readUInt32BE(q + 4), f = info.readUInt16BE(q + 8) & 63; if (f === 1 || f > 3) throw new Error('bloc compressé autrement'); blocks.push([u0, u, p, c, f]); u0 += u; p += c; }
    const nn = info.readUInt32BE(q); q += 4; const nodes = [];
    for (let i = 0; i < nn; i++) { const off = Number(info.readBigInt64BE(q)), sz = Number(info.readBigInt64BE(q + 8)); q += 20; const e = info.indexOf(0, q); nodes.push({ name: info.toString('latin1', q, e), off, size: sz }); q = e + 1; }
    return { file, blocks, nodes };
  } finally { fs.closeSync(fd); }
}
function readRange(b, off, size, cache) {
  const fd = fs.openSync(b.file, 'r');
  try {
    const out = Buffer.allocUnsafe(size); let lo = 0, hi = b.blocks.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b.blocks[m][0] <= off) lo = m; else hi = m - 1; }
    for (let i = lo; i < b.blocks.length && b.blocks[i][0] < off + size; i++) {
      const [u0, u, c0, c, f] = b.blocks[i]; let d = cache && cache.get(b.file + i);
      if (!d) { const raw = Buffer.allocUnsafe(c); fs.readSync(fd, raw, 0, c, c0); d = f ? lz4(raw, u) : raw; if (cache) { cache.set(b.file + i, d); if (cache.size > 24) cache.delete(cache.keys().next().value); } }
      const s = Math.max(off, u0), e = Math.min(off + size, u0 + u); d.copy(out, s - off, s - u0, e - u0);
    }
    return out;
  } finally { fs.closeSync(fd); }
}

// Catalogue du jeu : identifiant interne → nom lisible (« worldmaps/1/0.4/7.jpg »).
function catalog(file) {
  const b = fs.readFileSync(file), U = o => b.readUInt32LE(o), NO = 0xffffffff, out = new Map();
  if (U(0) !== 0x0de38942) throw new Error('catalogue inattendu');
  const plain = o => { const w = o & 0x80000000; o &= 0x3fffffff; const n = U(o - 4); return b.toString(w ? 'utf16le' : 'latin1', o, o + n); };
  const str = o => { if (o === NO) return ''; if (!(o & 0x40000000)) return plain(o); const a = []; for (let p = o & 0x3fffffff; p; ) { a.push(plain(U(p))); const n = U(p + 4); p = n === NO ? 0 : n & 0x3fffffff; } return a.reverse().join('/'); };
  const k0 = U(8), n = U(k0 - 4) / 8;
  for (let i = 0; i < n; i++) { const set = U(k0 + i * 8 + 4); for (let j = 0; j < U(set - 4) / 4; j++) { const r = U(set + j * 4); out.set(str(U(r + 4)), str(U(r))); } }
  return out;
}

const PICTO = ['Content', 'Picto'], AA = ['aa', 'StandaloneWindows64'];
const base = s => s.split('/').pop().replace(/\.\w+$/, '');
const SOURCES = [
  { f: [...PICTO, 'Worldmaps', 'worldmap_assets_.bundle'], cat: [...PICTO, 'Worldmaps', 'catalog_1.0.bin'], k: n => { const m = /^worldmaps\/(\d+)\/([\d.]+)\/(\d+)\.jpg$/.exec(n); return m && `map/${m[1]}/${m[2]}/${m[3]}`; } },
  { f: [...PICTO, 'UI', 'suggestion_assets_all.bundle'], cat: [...PICTO, 'UI', 'catalog_1.0.bin'], k: n => /^suggestions\//.test(n) && 'sug/' + base(n) },
  { f: [...PICTO, 'Monsters', 'monster_assets_2x.bundle'], k: n => /\/monsters\//.test(n) && 'mon/' + base(n) },
  { f: [...PICTO, 'Items', 'item_assets_2x.bundle'], k: n => 'it/' + base(n) },
  { f: [...PICTO, 'UI', 'class_assets_.bundle'], k: n => /levelUp\/|characterSelection\/|heads\/big\/|symbols\/(?:large|transparent)\//.test(n) && 'cls/' + base(n) },
  { f: [...PICTO, 'UI', 'calendar_assets_.bundle'], k: n => /almanax\//.test(n) && 'alm/' + base(n) },
  { f: [...PICTO, 'Spells', 'spell_assets_2x.bundle'], k: n => 'sp/' + base(n).replace('sort_', '') },
  { f: [...PICTO, 'UI', 'job_assets_2x.bundle'], k: n => 'job/' + base(n) },
  { f: [...PICTO, 'UI', 'guidebook_assets_all.bundle'], cat: [...PICTO, 'UI', 'catalog_1.0.bin'], k: n => 'gd/' + base(n) },
  { f: [...AA, 'uiassets_assets_2x.bundle'], k: n => 'ui/' + base(n), big: true },
  { f: [...AA, 'icons_assets_2x.bundle'], k: n => 'ico/' + base(n) },
];

function buildIndex(sa) {
  const files = [], keys = {}, warn = [];
  for (const s of SOURCES) {
    try {
      const file = path.join(sa, ...s.f); const b = openLazy(file); const st = fs.statSync(file);
      const main = b.nodes.find(n => !/\.res[sS]$/.test(n.name)), res = b.nodes.find(n => n.name.endsWith('.resS'));
      const sf = openSerialized(readRange(b, main.off, main.size)); const names = s.cat && catalog(path.join(sa, ...s.cat));
      const byId = new Map(sf.objects.filter(o => o.type.classId === 28).map(o => [Number(o.id), o]));
      const ab = readObject(sf, sf.objects.find(o => o.type.classId === 142)); const fi = files.push({ f: s.f.join('/'), size: st.size, mt: Math.round(st.mtimeMs) }) - 1;
      for (const e of ab.m_Container) {
        const o = byId.get(e.second.asset.m_PathID); if (!o) continue; const name = names ? names.get(e.first) : e.first; if (!name) continue;
        const k = s.k(name); if (!k) continue; const t = readObject(sf, o);
        if (s.big && keys[k] && keys[k][3] >= t.m_Width) continue;
        const d = t.m_StreamData, inl = t['image data']; if (!d.size && !(inl && inl.length)) continue;
        if (!d.size) continue;
        keys[k] = [fi, res.off + d.offset, d.size, t.m_Width, t.m_Height, t.m_TextureFormat];
      }
    } catch (e) { warn.push(`${s.f.at(-1)} : ${e.message}`); }
  }
  return { files, keys, warn };
}

// Polices de l'interface du jeu (Lexend, etc.)
function fonts(sa) {
  const { openBundle } = require('./unity'); const sf = openSerialized(openBundle(path.join(sa, ...AA, 'tss_assets_all.bundle'))[0].data); const out = {};
  for (const o of sf.objects) if (o.type.classId === 128) { const f = readObject(sf, o); if (/^(Lexend-(Regular|Medium|SemiBold|Bold)|LexendGiga-Regular|LexendDeca-Regular|NotInter-Regular|Rowdies-Regular)$/.test(f.m_Name)) out[f.m_Name] = Buffer.from(f.m_FontData).toString('base64'); }
  return out;
}

// Taille lue pour le premier niveau d'image seulement
const bytes = (w, h, f) => { const bw = Math.ceil(w / 4), bh = Math.ceil(h / 4); return f === 4 ? w * h * 4 : f === 10 ? bw * bh * 8 : f === 12 || f === 25 ? bw * bh * 16 : 0; };
function reader(sa, index) {
  const open = new Map(), cache = new Map();
  return key => {
    const e = index.keys[key]; if (!e) return null; const [fi, off, size, w, h, f] = e; const n = bytes(w, h, f); if (!n || n > size) return null;
    const m = index.files[fi]; const file = path.join(sa, m.f);
    try {
      if (!open.has(fi)) { if (fs.statSync(file).size !== m.size) return null; open.set(fi, openLazy(file)); }
      const b = readRange(open.get(fi), off, n, cache); return { w, h, f, d: new Uint8Array(b.buffer, b.byteOffset, b.length) };
    } catch { return null; }
  };
}

module.exports = { openLazy, readRange, catalog, buildIndex, fonts, reader };
