'use strict';
/* global Icons */
// Carte du monde du jeu : tuiles lues dans l'installation, déplacement, zoom et repères cliquables.
class MapView {
  constructor(worlds) {
    this.W = worlds; this.tiles = new Map(); this.asked = new Set(); this.key = null; this.pins = []; this.s = .4; this.x = this.y = 0; this.w = 0;
    this.el = document.createElement('div'); this.el.className = 'map';
    this.el.innerHTML = '<canvas></canvas><div class="pins"></div><div class="mname"></div><div class="mxy"></div><div class="mbtn"><button data-z="1" aria-label="Zoomer">+</button><button data-z="-1" aria-label="Dézoomer">−</button><button data-z="0" aria-label="Recentrer" title="Recentrer"><i class="i" data-im="ico/pin" data-mask></i></button></div>';
    this.cv = this.el.querySelector('canvas'); this.pe = this.el.querySelector('.pins'); this.xy = this.el.querySelector('.mxy'); this.nm = this.el.querySelector('.mname');
    new ResizeObserver(() => { if (this.el.clientWidth) { if (this.wait) this.fit(); this.draw(); } }).observe(this.el);
    let d = null;
    this.el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; d = { x: e.clientX, y: e.clientY, a: this.x, b: this.y }; this.el.setPointerCapture(e.pointerId); this.el.classList.add('drag'); });
    this.el.addEventListener('pointermove', e => { if (d) { this.x = d.a - (e.clientX - d.x) / this.s; this.y = d.b - (e.clientY - d.y) / this.s; this.draw(); } const c = this.cell(e); this.xy.textContent = c ? `${c[0]}, ${c[1]}` : ''; });
    const up = () => { d = null; this.el.classList.remove('drag'); }; this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up); this.el.addEventListener('pointerleave', () => { this.xy.textContent = ''; });
    this.el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * .0016), e); }, { passive: false });
    this.el.addEventListener('dblclick', e => { const c = !e.target.closest('button') && this.cell(e); if (c && this.onpick) this.onpick(c[0], c[1]); });
    this.el.addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (!b) return; e.stopPropagation(); if (b.dataset.z === '0') { this.fit(); this.draw(); } else this.zoom(b.dataset.z === '1' ? 1.5 : 1 / 1.5); });
  }
  cell(e) { const k = this.W[this.w]; if (!k) return null; const r = this.el.getBoundingClientRect(); const X = this.x + (e.clientX - r.left - r.width / 2) / this.s, Y = this.y + (e.clientY - r.top - r.height / 2) / this.s; return [Math.floor((X - k.ox) / k.mw), Math.floor((Y - k.oy) / k.mh)]; }
  at(p) { const k = this.W[this.w]; return [k.ox + (p.x + .5) * k.mw, k.oy + (p.y + .5) * k.mh]; }
  // key identique : on garde la vue choisie par le joueur et on ne change que les repères
  set({ w, pins, key, path }) {
    const same = key === this.key && w === this.w; this.w = w; this.key = key; this.path = !!path;
    const g = new Map(); for (const p of pins) { const k = p.x + ',' + p.y; if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
    this.pins = [...g.values()].map(l => ({ ...l.sort((a, b) => (b.pr || 0) - (a.pr || 0))[0], all: l }));
    this.nm.textContent = this.W[w] ? this.W[w].n : '';
    this.pe.innerHTML = this.pins.map((p, i) => `<button class="pin ${p.c || ''}" data-i="${i}" ${p.q ? `data-q="${p.q}"` : `data-go="${p.x},${p.y}"`} title="${p.t}${p.all.length > 1 ? '&#10;' + p.all.slice(1, 8).map(x => x.t).join('&#10;') : ''}">${p.ic ? `<i class="i" data-im="${p.ic}" data-mask></i>` : `<b>${p.l || ''}</b>`}${p.all.length > 1 && p.many ? `<em>${p.all.length}</em>` : ''}</button>`).join('');
    this.pe.querySelectorAll('.pin').forEach((e, i) => { this.pins[i].el = e; }); Icons.scan(this.el);
    if (!same) this.fit(); this.draw();
  }
  fit() {
    const k = this.W[this.w]; if (!k) return; const r = this.el; if (!r.clientWidth) { this.wait = true; return; } this.wait = false;
    let l = this.pins.filter(p => p.f !== 0); if (!l.length) l = this.pins; if (!l.length) { this.x = k.W / 2; this.y = k.H / 2; this.s = this.min(); return; }
    const X = l.map(p => this.at(p)); const a = Math.min(...X.map(p => p[0])), b = Math.max(...X.map(p => p[0])), c = Math.min(...X.map(p => p[1])), d = Math.max(...X.map(p => p[1]));
    this.x = (a + b) / 2; this.y = (c + d) / 2; this.s = Math.max(this.min(), Math.min(1, (r.clientWidth - 90) / (b - a + k.mw * 3), (r.clientHeight - 90) / (d - c + k.mh * 3)));
  }
  min() { const k = this.W[this.w]; return Math.max(this.el.clientWidth / k.W, this.el.clientHeight / k.H); }
  zoom(f, e) {
    const r = this.el.getBoundingClientRect(), dx = e ? e.clientX - r.left - r.width / 2 : 0, dy = e ? e.clientY - r.top - r.height / 2 : 0; const n = Math.max(this.min(), Math.min(1.6, this.s * f));
    this.x += dx / this.s - dx / n; this.y += dy / this.s - dy / n; this.s = n; this.draw();
  }
  draw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
  tile(w, z, i) {
    const k = `map/${w}/${z}/${i}`; const t = this.tiles.get(k); if (t) { this.tiles.delete(k); this.tiles.set(k, t); return t; }
    if (!this.asked.has(k)) { this.asked.add(k); Icons.bitmap(k).then(b => { if (b) { this.tiles.set(k, b); while (this.tiles.size > 40) { const o = this.tiles.keys().next().value; this.tiles.get(o).close(); this.tiles.delete(o); this.asked.delete(o); } } this.draw(); }).catch(() => {}); }
    return null;
  }
  layer(g, w, k, z, W, H) {
    const n = 1024 / z, cols = Math.ceil(k.W * z / 1024 - .001), rows = Math.ceil(k.H * z / 1024 - .001), L = this.x - W / 2 / this.s, T = this.y - H / 2 / this.s; let ok = true;
    for (let r = Math.max(0, Math.floor(T / n)); r < rows && r * n < T + H / this.s; r++) for (let c = Math.max(0, Math.floor(L / n)); c < cols && c * n < L + W / this.s; c++) {
      const t = this.tile(w, z, r * cols + c + 1); if (!t) { ok = false; continue; } g.drawImage(t, (c * n - L) * this.s, (r * n - T) * this.s, t.width / z * this.s + .5, t.height / z * this.s + .5);
    }
    return ok;
  }
  paint() {
    const k = this.W[this.w], W = this.el.clientWidth, H = this.el.clientHeight; if (!k || !W) return; const D = devicePixelRatio || 1; this.s = Math.max(this.s, this.min());
    const hx = W / 2 / this.s, hy = H / 2 / this.s; this.x = Math.max(hx, Math.min(k.W - hx, this.x)); this.y = Math.max(hy, Math.min(k.H - hy, this.y));
    if (this.cv.width !== Math.round(W * D) || this.cv.height !== Math.round(H * D)) { this.cv.width = Math.round(W * D); this.cv.height = Math.round(H * D); }
    const g = this.cv.getContext('2d'); g.setTransform(D, 0, 0, D, 0, 0); g.imageSmoothingQuality = 'high'; g.fillStyle = '#15172a'; g.fillRect(0, 0, W, H);
    const z = k.z.find(v => v >= this.s * D * .85) || k.z[k.z.length - 1]; if (z !== k.z[0]) this.layer(g, this.w, k, k.z[0], W, H); this.layer(g, this.w, k, z, W, H);
    const P = this.pins.map(p => { const [a, b] = this.at(p); return [(a - this.x) * this.s + W / 2, (b - this.y) * this.s + H / 2]; });
    if (this.path) { const o = this.pins.map((p, i) => ({ o: p.o, i })).filter(e => e.o !== undefined).sort((a, b) => a.o - b.o); g.lineCap = 'round'; for (const [c, w, d] of [['#000a', 6, []], ['#f0ff4f', 2.5, [2, 7]]]) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(d); g.beginPath(); o.forEach((e, i) => g[i ? 'lineTo' : 'moveTo'](P[e.i][0], P[e.i][1])); g.stroke(); } g.setLineDash([]); }
    this.pins.forEach((p, i) => { if (/cur/.test(p.c || '')) { const w = k.mw * this.s, h = k.mh * this.s; if (w > 14) { g.strokeStyle = '#f0ff4f'; g.lineWidth = 2; g.strokeRect(P[i][0] - w / 2, P[i][1] - h / 2, w, h); } } const e = p.el; if (!e) return; const out = P[i][0] < -20 || P[i][1] < -10 || P[i][0] > W + 20 || P[i][1] > H + 40; e.style.display = out ? 'none' : ''; if (!out) e.style.transform = `translate(${P[i][0]}px,${P[i][1]}px)`; });
  }
}
