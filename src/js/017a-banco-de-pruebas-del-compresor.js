/* ---------- Banco de pruebas del compresor (Ctrl+Mayús+M). No lo usa nadie en el día a día: sirve para medir, en ESTE
   ordenador, cuántos fotogramas por segundo da cada forma de comprimir (códec, modo, de dónde sale el fotograma), y así
   elegir con datos y no a ojo. El resultado va a la consola ([exportar] banco …) y a «banco.json» en la carpeta del grabador. ---------- */
async function expBench(only) {
  const Wb = 1080, Hb = 1920, N = 140, res = [], t00 = performance.now();
  const say = m => { try { toast(m); } catch {} console.info('[exportar] banco ' + m); };
  const paint = (x, i) => {   // algo parecido a un clip: fondo que cambia, una «imagen» que se mueve y texto
    const g = x.createLinearGradient(0, 0, Wb, Hb); g.addColorStop(0, `hsl(${(i * 7) % 360} 60% 35%)`); g.addColorStop(1, `hsl(${(i * 7 + 120) % 360} 60% 20%)`); x.fillStyle = g; x.fillRect(0, 0, Wb, Hb);
    for (let k = 0; k < 24; k++) { x.fillStyle = `hsl(${(k * 31 + i * 3) % 360} 70% 55%)`; x.fillRect((k * 211 + i * 9) % (Wb - 200), (k * 157 + i * 13) % (Hb - 200), 200, 200); }
    x.fillStyle = '#fff'; x.font = '800 90px sans-serif'; x.fillText('prueba ' + i, 80, 300 + (i * 5) % 900);
  };
  const cvA = document.createElement('canvas'); cvA.width = Wb; cvA.height = Hb; const xA = cvA.getContext('2d');
  const cvO = new OffscreenCanvas(Wb, Hb), xO = cvO.getContext('2d');
  // fotogramas ya hechos en memoria (I420 y NV12): miden el compresor sin el paso de sacar la imagen del lienzo
  const mem = { I420: [], NV12: [] };
  for (let k = 0; k < 6; k++) { const ySz = Wb * Hb, a = new Uint8Array(ySz * 3 / 2); for (let j = 0; j < ySz; j += 1) a[j] = ((j % Wb) * 3 + Math.floor(j / Wb) * 2 + k * 40) & 255; for (let j = ySz; j < a.length; j++) a[j] = 96 + ((j * 7 + k * 30) & 63); mem.I420.push(a); mem.NV12.push(a); }
  // fotogramas «leídos»: como los que salen del lector de vídeo (en la tarjeta gráfica). Se fabrican comprimiendo y volviendo a leer unos pocos
  let dec = [];
  const mkDecoded = async () => {
    if (dec.length) return; const chunks = []; let dcfg = null, err = null;
    const ve = new VideoEncoder({ output: (c, m) => { chunks.push(c); if (m && m.decoderConfig) dcfg = m.decoderConfig; }, error: e => err = e });
    ve.configure({ codec: 'avc1.640033', width: Wb, height: Hb, framerate: 30, bitrate: 12e6, avc: { format: 'avc' }, hardwareAcceleration: 'prefer-software' });
    for (let i = 0; i < 24; i++) { paint(xO, i * 3); const f = new VideoFrame(cvO, { timestamp: i * 33333 }); ve.encode(f, { keyFrame: i === 0 }); f.close(); while (ve.encodeQueueSize > 2) await tick(); }
    await ve.flush(); ve.close(); if (err || !dcfg) throw err || new Error('sin configuración');
    const vd = new VideoDecoder({ output: f => dec.push(f), error: e => err = e }); vd.configure(dcfg);
    for (const c of chunks) vd.decode(c); await vd.flush(); vd.close(); if (err) throw err;
  };
  const SRC = {
    lienzo: i => { paint(xA, i); return new VideoFrame(cvA, { timestamp: i * 33333, duration: 33333, alpha: 'discard' }); },
    lienzoSolo: i => new VideoFrame(cvA, { timestamp: i * 33333, duration: 33333, alpha: 'discard' }),   // sin volver a pintar: aísla el coste de pintar
    lienzoFuera: i => { paint(xO, i); return new VideoFrame(cvO, { timestamp: i * 33333, duration: 33333, alpha: 'discard' }); },
    bitmap: i => { paint(xO, i); const b = cvO.transferToImageBitmap(); const f = new VideoFrame(b, { timestamp: i * 33333, duration: 33333, alpha: 'discard' }); b.close(); return f; },
    memoria: i => new VideoFrame(mem.I420[i % 6], { format: 'I420', codedWidth: Wb, codedHeight: Hb, timestamp: i * 33333, duration: 33333 }),
    memoriaNV12: i => new VideoFrame(mem.NV12[i % 6], { format: 'NV12', codedWidth: Wb, codedHeight: Hb, timestamp: i * 33333, duration: 33333 }),
    leido: i => new VideoFrame(dec[i % dec.length], { timestamp: i * 33333, duration: 33333 }),
  };
  const CFG = (codec, hw, mode, extra) => { const c = { codec, width: Wb, height: Hb, framerate: 30, bitrate: /^hvc|^hev/.test(codec) ? 16.5e6 : 22e6, bitrateMode: 'variable', latencyMode: mode, ...(extra || {}) }; if (hw) c.hardwareAcceleration = hw; if (/^avc/.test(codec)) c.avc = { format: 'avc' }; if (/^hvc|^hev/.test(codec)) c.hevc = { format: 'hevc' }; return c; };
  async function run(label, cfg, src, depth = 3, par = 1) {
    const r = { que: label };
    try {
      if (!(await VideoEncoder.isConfigSupported(cfg)).supported) { r.fallo = 'no disponible'; res.push(r); say(`${label}: no disponible`); return r; }
      if (src === 'leido') await mkDecoded();
      const encs = []; let err = null, outN = 0, bytes = 0;
      for (let k = 0; k < par; k++) { const ve = new VideoEncoder({ output: c => { outN++; bytes += c.byteLength; }, error: e => err = e }); ve.configure(cfg); encs.push(ve); }
      let tA = 0, tMake = 0, tEnc = 0, tWait = 0;
      for (let i = 0; i < N; i++) {
        if (i === 20) { tA = performance.now(); tMake = tEnc = tWait = 0; }
        for (const ve of encs) {
          const a = performance.now(); const f = SRC[src](i); const b = performance.now(); ve.encode(f, { keyFrame: i % 60 === 0 }); f.close(); const c = performance.now();
          while (ve.state === 'configured' && ve.encodeQueueSize > depth) { await tick(); if (performance.now() - c > 8000) throw new Error('se queda parado'); }
          const d = performance.now(); tMake += b - a; tEnc += c - b; tWait += d - c;
        }
        if (err) throw err; if (i % 8 === 0) await tick();
      }
      await Promise.all(encs.map(ve => expWait(ve.flush(), 15000, 'banco'))); if (err) throw err;
      const secs = (performance.now() - tA) / 1000, n = (N - 20) * par;
      for (const ve of encs) try { ve.close(); } catch {}
      Object.assign(r, { fps: +(n / secs).toFixed(1), msHacer: +(tMake / n).toFixed(2), msLlamar: +(tEnc / n).toFixed(2), msEsperar: +(tWait / n).toFixed(2), salen: outN, mb: +(bytes / 1048576).toFixed(1) });
    } catch (e) { r.fallo = String(e && e.message || e).slice(0, 80); }
    res.push(r); say(`${label}: ${r.fallo ? 'FALLO ' + r.fallo : r.fps + ' fps'}`); await sleep(150); return r;
  }
  const HV = 'hvc1.1.6.L123.B0', AV = 'avc1.640033';
  const plan = [
    ['HEVC tarjeta · calidad · lienzo (lo de hoy)', CFG(HV, 'prefer-hardware', 'quality'), 'lienzo'],
    ['HEVC tarjeta · tiempo real · lienzo', CFG(HV, 'prefer-hardware', 'realtime'), 'lienzo'],
    ['H.264 tarjeta · calidad · lienzo', CFG(AV, 'prefer-hardware', 'quality'), 'lienzo'],
    ['H.264 tarjeta · tiempo real · lienzo', CFG(AV, 'prefer-hardware', 'realtime'), 'lienzo'],
    ['H.264 sin tarjeta · calidad · lienzo', CFG(AV, 'prefer-software', 'quality'), 'lienzo'],
    ['H.264 sin tarjeta · tiempo real · lienzo', CFG(AV, 'prefer-software', 'realtime'), 'lienzo'],
    ['HEVC tarjeta · calidad · lienzo sin repintar', CFG(HV, 'prefer-hardware', 'quality'), 'lienzoSolo'],
    ['HEVC tarjeta · calidad · lienzo fuera de pantalla', CFG(HV, 'prefer-hardware', 'quality'), 'lienzoFuera'],
    ['HEVC tarjeta · calidad · bitmap', CFG(HV, 'prefer-hardware', 'quality'), 'bitmap'],
    ['HEVC tarjeta · calidad · memoria I420', CFG(HV, 'prefer-hardware', 'quality'), 'memoria'],
    ['HEVC tarjeta · calidad · memoria NV12', CFG(HV, 'prefer-hardware', 'quality'), 'memoriaNV12'],
    ['HEVC tarjeta · tiempo real · memoria NV12', CFG(HV, 'prefer-hardware', 'realtime'), 'memoriaNV12'],
    ['H.264 tarjeta · calidad · memoria NV12', CFG(AV, 'prefer-hardware', 'quality'), 'memoriaNV12'],
    ['H.264 tarjeta · tiempo real · memoria NV12', CFG(AV, 'prefer-hardware', 'realtime'), 'memoriaNV12'],
    ['H.264 sin tarjeta · tiempo real · memoria NV12', CFG(AV, 'prefer-software', 'realtime'), 'memoriaNV12'],
    ['H.264 sin tarjeta · tiempo real · bitmap', CFG(AV, 'prefer-software', 'realtime'), 'bitmap'],
    ['HEVC tarjeta · calidad · lienzo · cola de 12', CFG(HV, 'prefer-hardware', 'quality'), 'lienzo', 12],
    ['HEVC tarjeta · calidad · lienzo · bitrate fijo', CFG(HV, 'prefer-hardware', 'quality', { bitrateMode: 'constant' }), 'lienzo'],
    ['HEVC tarjeta · calidad · lienzo · 2 a la vez', CFG(HV, 'prefer-hardware', 'quality'), 'lienzo', 3, 2],
    ['H.264 sin tarjeta · tiempo real · lienzo · 2 a la vez', CFG(AV, 'prefer-software', 'realtime'), 'lienzo', 3, 2],
    ['H.264 sin tarjeta · tiempo real · lienzo · 3 a la vez', CFG(AV, 'prefer-software', 'realtime'), 'lienzo', 3, 3],
  ];
  say('empieza (unos 2 minutos, no toques nada)');
  for (const p of plan) { if (only && !only.test(p[0])) continue; await run(...p); }
  // cuánto cuesta sacar la imagen del lienzo a la memoria (lo que tendría que hacer el compresor si no la coge de la tarjeta)
  try { paint(xA, 1); const buf = new Uint8Array(Wb * Hb * 4); let t = 0; for (let i = 0; i < 20; i++) { paint(xA, i); const f = new VideoFrame(cvA, { timestamp: i }); const a = performance.now(); await f.copyTo(buf); t += performance.now() - a; f.close(); } res.push({ que: 'sacar del lienzo a memoria', ms: +(t / 20).toFixed(2) }); say('sacar del lienzo a memoria: ' + (t / 20).toFixed(2) + ' ms'); } catch (e) { res.push({ que: 'sacar del lienzo a memoria', fallo: String(e.message || e).slice(0, 80) }); }
  for (const f of dec) try { f.close(); } catch {} dec = [];
  const out = { cuando: new Date().toISOString(), tardo_s: +((performance.now() - t00) / 1000).toFixed(1), grafica: window.__gpu || '', nucleos: navigator.hardwareConcurrency || 0, resultados: res };
  console.info('[exportar] banco FIN ' + JSON.stringify(out));
  try { let d = liveDir; if (!d) d = await kv.get('grabDir'); if (d && (await d.queryPermission({ mode: 'readwrite' })) === 'granted') await wfile(d, 'banco.json', JSON.stringify(out, null, 1)); } catch (e) { console.warn('banco', e); }
  say('terminado'); window.__bench = out; return out;
}

/* ---------- Banco 2 (Ctrl+Mayús+Y, con un clip abierto): exporta de verdad los primeros segundos del clip varias veces,
   cada vez quitando o cambiando UNA cosa (sin audio, sin fondo, sin leer con la tarjeta…). Así se ve cuál es la que frena.
   No guarda ningún vídeo. ---------- */
async function expBench2(secs = 8) {
  if (!loaded || exporting) { toast('Abre un clip antes'); return null; }
  const res = [], say = m => { try { toast(m); } catch {} console.info('[exportar] banco2 ' + m); };
  const HV = 'hvc1.1.6.L123.B0', AV = 'avc1.640033';
  const venc = (codec, hw, mode) => fps => { const c = { codec, width: W, height: H, framerate: fps, bitrate: /^hvc/.test(codec) ? 16.5e6 : 22e6, bitrateMode: 'variable', latencyMode: mode || 'quality' }; if (hw) c.hardwareAcceleration = hw; if (/^avc/.test(codec)) c.avc = { format: 'avc' }; else c.hevc = { format: 'hevc' }; return { cfg: c, mux: /^hvc/.test(codec) ? 'hevc' : 'avc', q: null, hw: hw !== 'prefer-software' }; };
  // una imagen fija del propio clip (para dibujar «lo mismo» sin usar el fotograma que da el lector)
  const still = document.createElement('canvas'); still.width = vid.videoWidth; still.height = vid.videoHeight; still.getContext('2d').drawImage(vid, 0, 0);
  const proto = CanvasRenderingContext2D.prototype, dq = Object.getOwnPropertyDescriptor(proto, 'imageSmoothingQuality');
  const smooth = q => Object.defineProperty(proto, 'imageSmoothingQuality', q ? { set(v) { dq.set.call(this, q); }, get() { return dq.get.call(this); }, configurable: true } : dq);
  const blur0 = window.blurInto;
  const full = [
    ['sin mezclar el audio a la vez', { noMix: true }],
    ['sin dibujar nada (solo leer y comprimir)', { noFreeze: true, noStill: true, draw: () => {} }],
    ['leyendo el vídeo sin la tarjeta', { decSw: true }],
    ['H.264 con tarjeta', { venc: venc(AV, 'prefer-hardware') }],
    ['HEVC tiempo real', { venc: venc(HV, 'prefer-hardware', 'realtime') }],
  ];
  // fotograma ya hecho en memoria (sin pasar por la tarjeta para sacarlo del lienzo) y animación que mantiene la pantalla «viva»
  const nv = new Uint8Array(W * H * 3 / 2); for (let j = 0; j < W * H; j += 7) nv[j] = (j * 13) & 255; nv.fill(128, W * H);
  const memFrame = (ts, d) => { nv[(ts / 1000) % (W * H) | 0] ^= 255; return new VideoFrame(nv, { format: 'NV12', codedWidth: W, codedHeight: H, timestamp: ts, duration: d }); };
  let animOn = false; const dot = document.createElement('div'); dot.style.cssText = 'position:fixed;left:0;top:0;width:3px;height:3px;background:#fff;z-index:99999;will-change:transform';
  const anim = on => { animOn = on; if (on) { document.body.append(dot); let k = 0; const step = () => { if (!animOn) return; dot.style.transform = `translateX(${(k++ % 40)}px)`; requestAnimationFrame(step); }; step(); } else dot.remove(); };
  const quick = 'abcdefghi'.split('').map(x => ['tal cual · ' + x, {}]);
  if (!window.__benchFull && !window.__benchLong) secs = 2;
  const plan = window.__benchLong ? [['tal cual · 1ª', {}], ['tal cual · 2ª', {}], ['tal cual · 3ª', {}]] : !window.__benchFull ? quick : window.__benchFull ? [['tal cual · 1ª', {}], ['tal cual · 2ª', {}], ...full, ['tal cual · al final', {}]] : quick;
  // qué más está pasando mientras tanto: tirones del hilo principal y vídeos abiertos
  const lagOf = () => { const L = { max: 0, sum: 0, n: 0, long: 0 }; let last = performance.now(); L.iv = setInterval(() => { const n = performance.now(), d = n - last - 100; last = n; L.max = Math.max(L.max, d); L.sum += Math.max(0, d); L.n++; }, 100);
    try { L.po = new PerformanceObserver(l => { for (const e of l.getEntries()) L.long += e.duration; }); L.po.observe({ entryTypes: ['longtask'] }); } catch {} return L; };
  const lagEnd = L => { clearInterval(L.iv); try { L.po.disconnect(); } catch {} return { tironMax: Math.round(L.max), tironMedio: +(L.sum / Math.max(1, L.n)).toFixed(1), tareasLargasMs: Math.round(L.long) }; };
  const vids = () => [...new Set([...document.querySelectorAll('video'), ...VIDS.map(w => w.deref()).filter(Boolean)])].map(v => (v.isConnected ? '' : 'f') + (v.paused ? 'p' : 'R') + (v.seeking ? 's' : '') + v.readyState).join(',');
  // espía: cuenta lo que hace la página mientras dura cada prueba (saltos de vídeo, lecturas de lienzo, trabajo de la IA de caras…)
  const spy = () => {
    const C = {}, un = [], add = k => { C[k] = (C[k] || 0) + 1; };
    const wrap = (o, k, name) => { const f = o && o[k]; if (typeof f !== 'function') return; o[k] = function () { add(typeof name === 'function' ? name(arguments) : name); return f.apply(this, arguments); }; un.push(() => { o[k] = f; }); };
    const MP = HTMLMediaElement.prototype, ct = Object.getOwnPropertyDescriptor(MP, 'currentTime');
    Object.defineProperty(MP, 'currentTime', { get: ct.get, set(v) { add('salto'); ct.set.call(this, v); }, configurable: true }); un.push(() => Object.defineProperty(MP, 'currentTime', ct));
    wrap(MP, 'play', 'play'); wrap(CanvasRenderingContext2D.prototype, 'getImageData', 'leerLienzo'); wrap(HTMLCanvasElement.prototype, 'toBlob', 'toBlob'); wrap(HTMLCanvasElement.prototype, 'toDataURL', 'toDataURL');
    wrap(CanvasRenderingContext2D.prototype, 'drawImage', a => a[0] instanceof HTMLVideoElement ? 'pintaVideo' : (window.VideoFrame && a[0] instanceof VideoFrame) ? 'pintaFot' : 'pintaOtro');
    for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G) { const P = G.prototype; wrap(P, 'readPixels', 'glLeer'); wrap(P, 'getBufferSubData', 'glLeer'); wrap(P, 'drawArrays', 'glPinta'); wrap(P, 'drawElements', 'glPinta'); wrap(P, 'fenceSync', 'glVallas'); wrap(P, 'texImage2D', 'glTex'); wrap(P, 'texSubImage2D', 'glTex'); wrap(P, 'finish', 'glFin'); wrap(P, 'clientWaitSync', 'glEspera'); }
    wrap(window, 'fetch', 'fetch'); wrap(window, 'createImageBitmap', 'bitmap');
    let raf = 0, on = true; const tick = () => { if (!on) return; raf++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    const f0 = typeof faceN === 'number' ? faceN : 0;
    return () => { on = false; un.forEach(f => f()); C.raf = raf; C.caras = (typeof faceN === 'number' ? faceN : 0) - f0; return C; };
  };
  say(`empieza con ${secs} s del clip · apagado: ${window.__off || 'nada'}`);
  exporting = true; const G = ++expGen;
  try {
    for (const [label, o] of plan) {
      const r = { que: label };
      try {
        if (o.pre) o.pre(); window.EXD = { secs, ...o }; OV.key = null;
        const L = lagOf(), v0 = vids(), sc = clipScan ? [clipScan.ms ? 'pasada' : 'PASANDO', clipScan.trackP ? 'cara' : '', clipScan.frames.filter(c => c && c._facesP).length].join('/') : 'sin estudio';
        const SP = spy(); let out; const t0 = performance.now(); try { out = await exportFast(() => {}, () => {}); } finally { r.hace = SP(); } const P = window.__expProf || {}; Object.assign(r, lagEnd(L), { videos: v0 + ' → ' + vids(), estudio: sc, desdeAbrir: +((t0 - (window.__loadedAt || 0)) / 1000).toFixed(0) });
        const loop = (P.total || performance.now() - t0) - (P.prep || 0);
        Object.assign(r, { fps: +(P.n / (loop / 1000)).toFixed(1), n: P.n, s: +(loop / 1000).toFixed(2), dibujar: +(P.draw / P.n).toFixed(2), llamar: +(P.enc / P.n).toFixed(2), esperaComp: +(P.waitEnc / P.n).toFixed(2), esperaLector: +(P.waitDec / P.n).toFixed(2), mezclaMs: P.pre && P.pre.mezcla, porSegundo: Array.from(P.tl || [], x => x || 0).join(' '), mb: out ? +(out.blob.size / 1048576).toFixed(1) : 0 });
      } catch (e) { r.fallo = String(e && e.message || e).slice(0, 90); }
      finally { window.EXD = null; try { if (o.post) o.post(); } catch {} }
      res.push(r); say(`${label}: ${r.fallo ? 'FALLO ' + r.fallo : r.fps + ' fps · por segundo: ' + r.porSegundo + ' · tirón máx ' + r.tironMax + ' ms · tareas largas ' + r.tareasLargasMs + ' ms · mezcla ' + r.mezclaMs + ' ms · vídeos ' + r.videos + ' · estudio ' + r.estudio + ' · ' + r.desdeAbrir + ' s desde abrir · hace ' + JSON.stringify(r.hace || {})}`); await sleep(300);
      if (G !== expGen) break;
    }
  } finally { window.EXD = null; smooth(null); window.blurInto = blur0; exporting = false; if (G === expGen) expGen++; ovOn = false; seekOut(0); }
  const out = { cuando: new Date().toISOString(), clip: `${vid.videoWidth}x${vid.videoHeight}`, formato: layoutMode, grafica: window.__gpu || '', resultados: res };
  console.info('[exportar] banco2 FIN ' + JSON.stringify(out));
  try { let d = liveDir; if (!d) d = await kv.get('grabDir'); if (d && (await d.queryPermission({ mode: 'readwrite' })) === 'granted') await wfile(d, 'banco2.json', JSON.stringify(out, null, 1)); } catch (e) { console.warn('banco2', e); }
  say('terminado'); window.__bench2 = out; return out;
}
// Ctrl+Mayús+M con un clip abierto: el banco 2 (exportación real por partes, con lo que hace la página mientras tanto).
// «window.__off» permite apagar a mano piezas de fondo para buscar un fallo (px, scan, wave, mtfr, warm, face)
// los vídeos que la página ha abierto, aunque no estén a la vista (para saber cuántos hay vivos en cada prueba)
const VIDS = [];
try { const MP = HTMLMediaElement.prototype, sd = Object.getOwnPropertyDescriptor(MP, 'src'); Object.defineProperty(MP, 'src', { get: sd.get, set(v) { try { if (!VIDS.some(w => w.deref() === this)) { VIDS.push(new WeakRef(this)); if (VIDS.length > 80) VIDS.splice(0, 40); } } catch {} sd.set.call(this, v); }, configurable: true }); } catch {}
window.__off = '';
const isOff = k => (',' + (window.__off || '') + ',').includes(',' + k + ',');
addEventListener('keydown', e => {
  if (!(e.ctrlKey && e.shiftKey && (e.key === 'M' || e.key === 'm')) || exporting || expBench.on) return;
  e.preventDefault(); e.stopPropagation();
  if (!loaded) return;   // sin clip abierto no hace nada (antes iba apagando piezas por turnos: servía para buscar un fallo y ya no hace falta)
  expBench.on = true;
  expBench2().catch(err => console.info('[exportar] banco ERROR ' + (err && err.message))).finally(() => { expBench.on = false; });
}, true);
