'use strict';
// Décodeur LZMA1 (en-tête Unity : 5 octets de propriétés puis le flux brut).
module.exports = function lzma(src, outSize) {
  let props = src[0]; const lc = props % 9; props = (props / 9) | 0; const lp = props % 5, pb = (props / 5) | 0;
  let ip = 6; // 5 octets de propriétés + premier octet nul du codeur
  let code = src.readUInt32BE(ip) >>> 0, range = 0xffffffff; ip += 4;
  const out = Buffer.allocUnsafe(outSize); let op = 0;
  const P = n => new Uint16Array(n).fill(1024);
  const isMatch = P(192), isRep = P(12), isRepG0 = P(12), isRepG1 = P(12), isRepG2 = P(12), isRep0Long = P(192);
  const posSlot = P(256), posSpec = P(128), alignP = P(16), lit = P(0x300 << (lc + lp));
  const mkLen = () => ({ c: P(2), low: P(128), mid: P(128), high: P(256) });
  const lenD = mkLen(), repD = mkLen();
  const bit = (t, i) => {
    const pr = t[i], bound = (range >>> 11) * pr; let r;
    if (code < bound) { range = bound; t[i] = pr + ((2048 - pr) >> 5); r = 0; }
    else { range = (range - bound) >>> 0; code = (code - bound) >>> 0; t[i] = pr - (pr >> 5); r = 1; }
    if (range < 0x1000000) { range = (range << 8) >>> 0; code = ((code << 8) | src[ip++]) >>> 0; }
    return r;
  };
  const direct = n => {
    let r = 0;
    while (n--) {
      range >>>= 1; let b = 0;
      if (code >= range) { code = (code - range) >>> 0; b = 1; }
      r = (r << 1) | b;
      if (range < 0x1000000) { range = (range << 8) >>> 0; code = ((code << 8) | src[ip++]) >>> 0; }
    }
    return r;
  };
  const tree = (t, base, n) => { let m = 1; for (let i = 0; i < n; i++) m = (m << 1) | bit(t, base + m); return m - (1 << n); };
  const rtree = (t, base, n) => { let m = 1, s = 0; for (let i = 0; i < n; i++) { const b = bit(t, base + m); m = (m << 1) | b; s |= b << i; } return s; };
  const len = (L, ps) => {
    if (!bit(L.c, 0)) return 2 + tree(L.low, ps << 3, 3);
    if (!bit(L.c, 1)) return 10 + tree(L.mid, ps << 3, 3);
    return 18 + tree(L.high, 0, 8);
  };
  let state = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0;
  const pm = (1 << pb) - 1, lm = (1 << lp) - 1;
  while (op < outSize) {
    const ps = op & pm;
    if (!bit(isMatch, (state << 4) + ps)) {
      const prev = op ? out[op - 1] : 0;
      const base = 0x300 * (((op & lm) << lc) + (prev >> (8 - lc)));
      let s = 1;
      if (state >= 7) {
        let mb = out[op - r0 - 1];
        do { const b = (mb >> 7) & 1; mb <<= 1; const c = bit(lit, base + ((1 + b) << 8) + s); s = (s << 1) | c; if (b !== c) break; } while (s < 256);
      }
      while (s < 256) s = (s << 1) | bit(lit, base + s);
      out[op++] = s & 255;
      state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
      continue;
    }
    let l;
    if (bit(isRep, state)) {
      if (!bit(isRepG0, state)) {
        if (!bit(isRep0Long, (state << 4) + ps)) { state = state < 7 ? 9 : 11; out[op] = out[op - r0 - 1]; op++; continue; }
      } else {
        let d;
        if (!bit(isRepG1, state)) d = r1;
        else { if (!bit(isRepG2, state)) d = r2; else { d = r3; r3 = r2; } r2 = r1; }
        r1 = r0; r0 = d;
      }
      l = len(repD, ps); state = state < 7 ? 8 : 11;
    } else {
      r3 = r2; r2 = r1; r1 = r0;
      l = len(lenD, ps); state = state < 7 ? 7 : 10;
      const slot = tree(posSlot, Math.min(l - 2, 3) << 6, 6);
      if (slot < 4) r0 = slot;
      else {
        const nb = (slot >> 1) - 1; const d = (2 | (slot & 1));
        if (slot < 14) r0 = (d << nb) + rtree(posSpec, (d << nb) - slot, nb);
        else r0 = (((d << nb) >>> 0) + direct(nb - 4) * 16 + rtree(alignP, 0, 4)) >>> 0;
        if (r0 === 0xffffffff) break;
      }
    }
    if (r0 >= op) throw new Error('LZMA : distance invalide');
    for (let e = Math.min(op + l, outSize); op < e; op++) out[op] = out[op - r0 - 1];
  }
  return out.subarray(0, op);
};
