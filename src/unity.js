'use strict';
// Lecture minimale des bundles Unity (UnityFS + LZ4 + typetree) du jeu installé.
const fs = require('fs');

function lz4(src, size) {
  const out = Buffer.allocUnsafe(size);
  let i = 0, o = 0;
  while (i < src.length) {
    const t = src[i++];
    let n = t >> 4;
    if (n === 15) { let b; do { b = src[i++]; n += b; } while (b === 255); }
    src.copy(out, o, i, i + n); i += n; o += n;
    if (i >= src.length) break;
    const off = src[i] | (src[i + 1] << 8); i += 2;
    let m = t & 15;
    if (m === 15) { let b; do { b = src[i++]; m += b; } while (b === 255); }
    m += 4;
    if (off >= m) { out.copy(out, o, o - off, o - off + m); o += m; }
    else for (; m > 0; m--, o++) out[o] = out[o - off];
  }
  return out.subarray(0, o);
}

function decompress(buf, size, flag) {
  if (flag === 0) return buf;
  if (flag === 1) return require('./lzma')(buf, size);
  if (flag === 2 || flag === 3) return lz4(buf, size);
  throw new Error('compression non gérée : ' + flag);
}

function openBundle(file) {
  const b = fs.readFileSync(file);
  let p = 0;
  const cstr = () => { const e = b.indexOf(0, p); const s = b.toString('latin1', p, e); p = e + 1; return s; };
  if (cstr() !== 'UnityFS') throw new Error('pas un bundle UnityFS : ' + file);
  const ver = b.readUInt32BE(p); p += 4; cstr(); cstr();
  p += 8;
  const cs = b.readUInt32BE(p), us = b.readUInt32BE(p + 4), fl = b.readUInt32BE(p + 8); p += 12;
  if (ver >= 7) p = (p + 15) & ~15;
  let info;
  if (fl & 0x80) info = b.subarray(b.length - cs);
  else { info = b.subarray(p, p + cs); p += cs; }
  info = decompress(info, us, fl & 63);
  if (fl & 0x200) p = (p + 15) & ~15;
  let q = 16;
  const nb = info.readUInt32BE(q); q += 4;
  const parts = [];
  for (let i = 0; i < nb; i++) {
    const u = info.readUInt32BE(q), c = info.readUInt32BE(q + 4), f = info.readUInt16BE(q + 8); q += 10;
    parts.push(decompress(b.subarray(p, p + c), u, f & 63)); p += c;
  }
  const data = Buffer.concat(parts);
  const nn = info.readUInt32BE(q); q += 4;
  const files = [];
  for (let i = 0; i < nn; i++) {
    const off = Number(info.readBigInt64BE(q)), size = Number(info.readBigInt64BE(q + 8)); q += 20;
    const e = info.indexOf(0, q); const name = info.toString('latin1', q, e); q = e + 1;
    files.push({ name, data: data.subarray(off, off + size) });
  }
  return files;
}

// Table des chaînes communes de Unity (décalage → nom), seules celles utiles à la lecture.
const COMMON = {};
('AABB AnimationClip AnimationCurve AnimationState Array Base BitField bitset bool char ColorRGBA Component data deque double dynamic_array FastPropertyName first float Font GameObject ' +
 'Generic~Mono GradientNEW GUID GUIStyle int list long~long map Matrix4x4f MdFour MonoBehaviour MonoScript m_ByteSize m_Curve m_EditorClassIdentifier m_EditorHideFlags m_Enabled m_ExtensionPtr ' +
 'm_GameObject m_Index m_IsArray m_IsStatic m_MetaFlag m_Name m_ObjectHideFlags m_PrefabInternal m_PrefabParentObject m_Script m_StaticEditorFlags m_Type m_Version Object pair PPtr<Component> ' +
 'PPtr<GameObject> PPtr<Material> PPtr<MonoBehaviour> PPtr<MonoScript> PPtr<Object> PPtr<Prefab> PPtr<Sprite> PPtr<TextAsset> PPtr<Texture> PPtr<Texture2D> PPtr<Transform> Prefab Quaternionf ' +
 'Rectf RectInt RectOffset second set short size SInt16 SInt32 SInt64 SInt8 staticvector string TextAsset TextMesh Texture Texture2D Transform TypelessData UInt16 UInt32 UInt64 UInt8 unsigned~int ' +
 'unsigned~long~long unsigned~short vector Vector2f Vector3f Vector4f m_ScriptingClassIdentifier Gradient Type* int2_storage int3_storage BoundsInt m_CorrespondingSourceObject m_PrefabInstance ' +
 'm_PrefabAsset FileSize Hash128 RenderingLayerMask').split(' ').reduce((o, s) => { s = s.replace(/~/g, ' '); COMMON[o] = s; return o + s.length + 1; }, 0);

function openSerialized(d) {
  let p = 8;
  const version = d.readUInt32BE(p); p += 8;
  const little = d[p] === 0; p += 4;
  if (version < 22) throw new Error('version de fichier sérialisé inattendue : ' + version);
  p += 4; p += 8;
  const dataOff = Number(d.readBigInt64BE(p)); p += 16;
  if (!little) throw new Error('gros-boutiste non géré');
  const cstr = () => { const e = d.indexOf(0, p); const s = d.toString('utf8', p, e); p = e + 1; return s; };
  cstr(); p += 4;
  const hasTree = d[p++] === 1;
  if (!hasTree) throw new Error('typetree absent');
  const readType = isRef => {
    const t = { classId: d.readInt32LE(p) }; p += 5;
    const si = d.readInt16LE(p); p += 2;
    if (isRef ? si >= 0 : (t.classId === 114)) p += 16;
    p += 16;
    const n = d.readInt32LE(p), sl = d.readInt32LE(p + 4); p += 8;
    const sb = p + n * 32;
    const str = o => {
      if (o & 0x80000000) return COMMON[o & 0x7fffffff] || '?';
      const e = d.indexOf(0, sb + o); return d.toString('utf8', sb + o, e);
    };
    const nodes = [];
    for (let i = 0; i < n; i++, p += 32) {
      nodes.push({ level: d[p + 2], flags: d[p + 3], type: str(d.readUInt32LE(p + 4)), name: str(d.readUInt32LE(p + 8)), size: d.readInt32LE(p + 12), align: (d.readInt32LE(p + 20) & 0x4000) !== 0, kids: [] });
    }
    p = sb + sl;
    const st = [];
    for (const x of nodes) { st.length = x.level; if (x.level) st[x.level - 1].kids.push(x); st[x.level] = x; }
    t.root = nodes[0];
    if (isRef) { t.cls = cstr(); t.ns = cstr(); t.asm = cstr(); }
    else { const k = d.readInt32LE(p); p += 4 + k * 4; }
    return t;
  };
  const types = []; let n = d.readInt32LE(p); p += 4;
  for (let i = 0; i < n; i++) types.push(readType(false));
  const objects = []; n = d.readInt32LE(p); p += 4;
  for (let i = 0; i < n; i++) {
    p = (p + 3) & ~3;
    objects.push({ id: d.readBigInt64LE(p), start: dataOff + Number(d.readBigInt64LE(p + 8)), size: d.readUInt32LE(p + 16), type: types[d.readInt32LE(p + 20)] }); p += 24;
  }
  n = d.readInt32LE(p); p += 4;
  for (let i = 0; i < n; i++) { p += 4; p = (p + 3) & ~3; p += 8; }
  n = d.readInt32LE(p); p += 4;
  for (let i = 0; i < n; i++) { cstr(); p += 20; cstr(); }
  const refTypes = {}; n = d.readInt32LE(p); p += 4;
  for (let i = 0; i < n; i++) { const t = readType(true); refTypes[t.cls] = t; }
  return { d, types, objects, refTypes };
}

function readObject(sf, obj) {
  const d = sf.d; let p = obj.start;
  const base = obj.start;
  let inRef = false;
  const al = () => { p = base + ((p - base + 3) & ~3); };
  const prim = {
    int: () => { p += 4; return d.readInt32LE(p - 4); }, 'unsigned int': () => { p += 4; return d.readUInt32LE(p - 4); },
    float: () => { p += 4; return d.readFloatLE(p - 4); }, double: () => { p += 8; return d.readDoubleLE(p - 8); },
    SInt64: () => { p += 8; return Number(d.readBigInt64LE(p - 8)); }, UInt64: () => { p += 8; return Number(d.readBigUInt64LE(p - 8)); },
    SInt16: () => { p += 2; return d.readInt16LE(p - 2); }, UInt16: () => { p += 2; return d.readUInt16LE(p - 2); },
    SInt8: () => d.readInt8(p++), UInt8: () => d[p++], bool: () => d[p++] !== 0, char: () => d[p++],
  };
  prim.SInt32 = prim.int; prim.UInt32 = prim['unsigned int']; prim.short = prim.SInt16; prim['unsigned short'] = prim.UInt16;
  prim['long long'] = prim.SInt64; prim['unsigned long long'] = prim.UInt64; prim['Type*'] = prim['unsigned int']; prim.FileSize = prim.UInt64;
  const read = node => {
    let v;
    const f = prim[node.type];
    if (f) v = f();
    else if (node.type === 'string') { const n = d.readInt32LE(p); p += 4; v = d.toString('utf8', p, p + n); p += n; al(); }
    else if (node.type === 'TypelessData') { const n = d.readInt32LE(p); p += 4; v = d.subarray(p, p + n); p += n; al(); }
    else if (node.type === 'ManagedReferencesRegistry') { if (inRef) return undefined; inRef = true; v = readRegistry(node); inRef = false; }
    else if (node.kids.length === 1 && node.kids[0].type === 'Array') {
      const arr = node.kids[0]; const el = arr.kids[1];
      const n = d.readInt32LE(p); p += 4;
      if (el.type === 'UInt8' && n > 64) { v = d.subarray(p, p + n); p += n; }
      else { v = new Array(n); for (let i = 0; i < n; i++) v[i] = read(el); }
      if (arr.align) al();
    } else { v = {}; for (const k of node.kids) v[k.name] = read(k); }
    if (node.align) al();
    return v;
  };
  const readRegistry = () => {
    const ver = d.readInt32LE(p); p += 4;
    if (ver !== 2) throw new Error('registre de références v' + ver);
    const n = d.readInt32LE(p); p += 4;
    const map = new Map();
    const S = () => { const l = d.readInt32LE(p); p += 4; const s = d.toString('utf8', p, p + l); p += l; al(); return s; };
    for (let i = 0; i < n; i++) {
      const rid = d.readBigInt64LE(p).toString(); p += 8;
      const cls = S(); S(); S();
      if (!cls) continue;
      const t = sf.refTypes[cls]; if (!t) throw new Error('type inconnu : ' + cls);
      const o = read(t.root); o.$c = cls; map.set(rid, o);
    }
    return map;
  };
  // Les rid dépassent 2^53 : on les garde en texte.
  const sint = prim.SInt64;
  const readRid = () => { p += 8; return d.readBigInt64LE(p - 8).toString(); };
  prim.SInt64 = sint;
  const patch = node => { for (const k of node.kids) { if (k.name === 'rid' && k.type === 'SInt64') k.type = '$rid'; else patch(k); } };
  prim.$rid = readRid;
  patch(obj.type.root); for (const k in sf.refTypes) patch(sf.refTypes[k].root);
  return read(obj.type.root);
}

// Charge une table de données du jeu : { id → objet }.
function loadTable(file) {
  const files = openBundle(file);
  const sf = openSerialized(files[0].data);
  const o = sf.objects.find(x => x.type.classId === 114);
  if (!o) throw new Error('aucune table dans ' + file);
  const root = readObject(sf, o);
  const refs = root.references;
  const deref = v => (v && typeof v === 'object' && typeof v.rid === 'string') ? refs.get(v.rid) : v;
  return { root, refs, deref };
}

function loadI18n(file) {
  const b = fs.readFileSync(file);
  let p = 1 + b[0];
  const n = b.readInt32LE(p); p += 4;
  const idx = new Map();
  for (let i = 0; i < n; i++, p += 8) idx.set(b.readInt32LE(p), b.readUInt32LE(p + 4));
  return id => {
    let o = idx.get(Number(id)); if (o === undefined) return '';
    let len = 0, s = 0, c; do { c = b[o++]; len |= (c & 127) << s; s += 7; } while (c & 128);
    return b.toString('utf8', o, o + len);
  };
}

module.exports = { lz4, openBundle, openSerialized, readObject, loadTable, loadI18n };
