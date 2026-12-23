'use strict';
// Images du jeu : la carte graphique décode les textures (BC7, DXT), on garde le résultat en mémoire.
const Icons = (() => {
  const done = new Map(), waiting = new Map(); let queue = new Set(), timer = null, gl = null, ready = false, canvas = null, bc7 = null, s3 = null;
  function init() {
    ready = true; canvas = document.createElement('canvas'); gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true }); if (!gl) return;
    bc7 = gl.getExtension('EXT_texture_compression_bptc'); s3 = gl.getExtension('WEBGL_compressed_texture_s3tc');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}'));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  }
  function draw(e) { // laisse l'image dans `canvas`
    if (!ready) init(); if (!gl) return false;
    const fmt = { 25: bc7 && bc7.COMPRESSED_RGBA_BPTC_UNORM_EXT, 12: s3 && s3.COMPRESSED_RGBA_S3TC_DXT5_EXT, 10: s3 && s3.COMPRESSED_RGBA_S3TC_DXT1_EXT }[e.f]; if (!fmt && e.f !== 4) return false;
    canvas.width = e.w; canvas.height = e.h; gl.viewport(0, 0, e.w, e.h);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (e.f === 4) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, e.w, e.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, e.d); else gl.compressedTexImage2D(gl.TEXTURE_2D, 0, fmt, e.w, e.h, 0, e.d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.deleteTexture(t); return true;
  }
  // toBlob attend que la fenêtre soit au repos : une seconde par image quand elle est masquée. L'encodage direct ne dépend de rien.
  const blob = () => { const d = canvas.toDataURL('image/png'); return d.length < 30 ? null : URL.createObjectURL(new Blob([Uint8Array.from(atob(d.slice(22)), c => c.charCodeAt(0))], { type: 'image/png' })); };
  let busy = Promise.resolve();
  function flush() {
    timer = null; const ids = [...queue].slice(0, 80); ids.forEach(i => queue.delete(i)); if (queue.size) timer = setTimeout(flush, 1);
    busy = busy.then(async () => { const r = await window.api.images(ids); for (const k of ids) { done.set(k, r[k] && draw(r[k]) ? blob() : null); (waiting.get(k) || []).forEach(f => f(done.get(k))); waiting.delete(k); } document.querySelectorAll('[data-im]').forEach(paint); }).catch(() => {});
  }
  function get(k) { if (done.has(k)) return Promise.resolve(done.get(k)); return new Promise(ok => { if (!waiting.has(k)) { waiting.set(k, []); queue.add(k); if (!timer) timer = setTimeout(flush, 5); } waiting.get(k).push(ok); }); }
  // data-im : « clé » ou « clé|clé de secours »
  function paint(el) {
    for (const k of el.dataset.im.split('|')) {
      if (!done.has(k)) { get(k); return; } const u = done.get(k); if (!u) continue;
      if (el.dataset.is === k) return; el.dataset.is = k; if (el.tagName === 'IMG') el.src = u; else if (el.dataset.mask !== undefined) el.style.setProperty('--m', `url(${u})`); else el.style.backgroundImage = `url(${u})`;
      el.classList.add('ok'); return;
    }
    el.classList.add('none');
  }
  const scan = root => root.querySelectorAll('[data-im]').forEach(paint);
  // Grandes tuiles de carte : dessinées directement, sans passer par un fichier image.
  async function bitmap(k) { const r = await window.api.images([k]); return r[k] && draw(r[k]) ? createImageBitmap(canvas) : null; }
  return { scan, get, bitmap, done };
})();
