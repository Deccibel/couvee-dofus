'use strict';
// Les icônes du jeu sont en BC7 : la carte graphique les décode, on garde une image par icône.
const Icons = (() => {
  const done = new Map(), asked = new Set(); let queue = new Set(), timer = null, gl = null, ext = null, canvas = null, prog = null;
  function init() {
    canvas = document.createElement('canvas'); gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true });
    ext = gl && gl.getExtension('EXT_texture_compression_bptc'); if (!ext) { gl = null; return false; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}'));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    return true;
  }
  function decode(e) {
    if (gl === null && canvas) return null; if (!canvas && !init()) return null;
    canvas.width = e.w; canvas.height = e.h; gl.viewport(0, 0, e.w, e.h);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.compressedTexImage2D(gl.TEXTURE_2D, 0, ext.COMPRESSED_RGBA_BPTC_UNORM_EXT, e.w, e.h, 0, e.d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.deleteTexture(t);
    return canvas.toDataURL('image/png');
  }
  async function flush() {
    timer = null; const ids = [...queue].slice(0, 300); ids.forEach(i => queue.delete(i)); if (queue.size) timer = setTimeout(flush, 30);
    const r = await window.api.icons(ids);
    for (const id in r) { const u = decode(r[id]); if (u) done.set(+id, u); }
    document.querySelectorAll('img[data-ic]').forEach(paint);
  }
  function paint(im) { const u = done.get(+im.dataset.ic); if (u && im.getAttribute('src') !== u) { im.src = u; im.classList.add('ok'); } }
  function scan(root) {
    root.querySelectorAll('img[data-ic]').forEach(im => { const id = +im.dataset.ic; if (done.has(id)) paint(im); else if (!asked.has(id)) { asked.add(id); queue.add(id); } });
    if (queue.size && !timer) timer = setTimeout(flush, 10);
  }
  return { scan, done };
})();
