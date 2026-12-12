/* ---------- El clip se estudia UNA sola vez. En cuanto se abre (o cambia el trozo), se da una pasada rápida al vídeo
   por detrás y de ahí salen las fotos de muestra, los cambios de escena y las muestras para seguir la cara. Después se
   buscan las caras, también por detrás. Así, al elegir un formato, casi todo está ya hecho y sale al momento.
   Si algo de esto falla, cada parte sigue teniendo su camino de siempre (más lento, pero funciona). ---------- */
const SCAN_N = 6, SCAN_AUTO_MAX = 240, SCAN_MAX = 900;   // fotos grandes · hasta cuántos segundos se estudia solo / a petición
let clipScan = null, scanFg = 0, scanFgT = 0;
const scanKey = () => loaded && vid.src ? vid.src + '|' + srcRange().map(x => x.toFixed(2)).join('-') : '';
const scanBusy = () => scanFg > 0 || performance.now() - scanFgT < 200;   // ¿hay alguien esperando algo pedido a mano?
function scanGet() { const k = scanKey(); return k && clipScan && clipScan.key === k && !clipScan.dead ? clipScan : null; }
function scanStart() {
  if (typeof isOff === 'function' && isOff('scan')) return null;
  const k = scanKey(); if (!k) return null;
  if (clipScan && clipScan.key === k && !clipScan.dead) return clipScan;
  const [a, b] = srcRange(); if (!(b - a > 0.3) || b - a > SCAN_MAX || exporting) return null;
  if (clipScan) scanDrop(clipScan);
  const S = clipScan = { key: k, a, b, frames: new Array(SCAN_N).fill(null), ts: [], sg: [], tk: [], t0: performance.now() };
  const safe = (pr, what) => pr.then(ok => ok && !S.dead, e => { console.warn('estudio del clip · ' + what, e); return false; });
  S.framesP = safe(scanFrames(S), 'fotos'); S.pass = safe(scanPass(S), 'pasada');
  S.framesP.then(ok => { S.msF = performance.now() - S.t0; if (ok) scanBg(S); });
  S.pass.then(ok => { S.ms = performance.now() - S.t0; tmNote('estudio del clip' + (ok ? '' : ' (pasada fallida)'), S.ms, `(${(b - a).toFixed(0)} s de clip · fotos en ${((S.msF || S.ms) / 1000).toFixed(2)} s · velocidad ${(S.rate || []).join('→')}x · ${S.ts.length} muestras de imagen, ${S.tk.length} de cara)`); });
  return S;
}
function scanDrop(S) { S.dead = true; if (clipScan === S) clipScan = null; for (const s of S.tk) if (s.c) { s.c.width = 0; s.c = null; } }
function scanPick(S, n) { return n >= SCAN_N ? S.frames.slice() : Array.from({ length: n }, (_, i) => S.frames[Math.floor((i + 0.5) * SCAN_N / n)]); }
// las fotos grandes de muestra: tres lectores a la vez saltando a sus puntos (así están listas cuanto antes)
async function scanFrames(S) {
  const { a, b } = S, D = b - a, FT = Array.from({ length: SCAN_N }, (_, i) => Math.min(b - 0.05, a + D * (i + 0.5) / SCAN_N));
  const one = async idx => { const tv = await openTv(); try { for (const i of idx) { if (S.dead) return; await tvSeek(tv, FT[i]); if (S.dead) return; S.frames[i] = grabFrame(tv); } } finally { try { tv.removeAttribute('src'); tv.load(); } catch {} tv.remove(); } };
  await Promise.all([one([0, 3]), one([2, 5]), one([4, 1])]);
  return S.frames.every(Boolean);
}
// de paso, la misma pasada deja hechas las miniaturas de la línea de tiempo y las de recortar (antes cada una saltaba por su cuenta
// a cientos de puntos del vídeo durante medio minuto, y eso frenaba todo lo demás: el estudio y, sobre todo, exportar)
function thumbFill(tv, mt) {
  try {
    for (const [F, fw] of [[typeof mtFr !== 'undefined' ? mtFr : null, 160], [typeof ezFrames !== 'undefined' ? ezFrames : null, 256]]) {
      if (!F || F.file !== file || !F.list || !F.D) continue;
      if (fw === 256 && !$('ezTrim').offsetParent) continue;   // los de la pantalla de recortar, solo si está a la vista
      const i = Math.round(mt * (F.n - 1) / F.D); if (i < 0 || i >= F.n || F.list[i]) continue;
      const c = document.createElement('canvas'); c.width = fw; c.height = Math.max(2, Math.round(fw * (tv.videoHeight || 9) / (tv.videoWidth || 16))); c.getContext('2d').drawImage(tv, 0, 0, c.width, c.height); F.list[i] = c;
    }
    // y las de la línea de tiempo de abajo
    if (typeof thumbsFor !== 'undefined' && thumbsFor === file && thumbStep > 0 && !edCovered()) {   // (solo si esa línea de tiempo se ve)
      const i = Math.floor((mt - thumbT0) / thumbStep);
      if (i >= 0 && i < 400 && !thumbs[i] && Math.abs(mt - (thumbT0 + (i + 0.5) * thumbStep)) < thumbStep * 0.45) {
        const c = document.createElement('canvas'); c.height = 52; c.width = Math.round(52 * (tv.videoWidth || 16) / (tv.videoHeight || 9)); c.getContext('2d').drawImage(tv, 0, 0, c.width, c.height); thumbs[i] = c;
        if (i % 8 === 7) try { drawTlCanvas(); } catch {}
      }
    }
  } catch {}
}
// lo que es «de adorno» (miniaturas…) espera mientras haya algo importante en marcha: una exportación, un formato pedido a mano o el estudio del clip
async function bgWait(first) {
  if (first) for (let k = 0; k < 8; k++) { if (clipScan || !loaded) break; const [a, b] = srcRange(); if (b - a > SCAN_AUTO_MAX) break; await sleep(250); }   // un momento para que arranque el estudio (si toca)
  while (exporting || scanBusy() || (clipScan && !clipScan.dead && clipScan.ms == null)) await sleep(250);
  await pvCalm();   // y mientras mueves algo o se reproduce el clip, las miniaturas no le quitan sitio
}
// la pasada: el vídeo se reproduce sin sonido lo más deprisa que da el ordenador y se va tomando nota
// (cambios de imagen para los cortes de escena y una muestra pequeña cada poco para seguir la cara)
async function scanPass(S) {
  const tv = await openTv();
  try {
    if (!('requestVideoFrameCallback' in tv)) return false;
    const { a, b } = S, D = b - a, step = Math.max(0.25, D / 240), trStep = Math.max(0.5, D / 90);
    const tw = 512, th = Math.max(2, Math.round(512 * tv.videoHeight / tv.videoWidth));
    // velocidad: la que haga falta para que la pasada dure unos 2 s (los clips cortos no necesitan correr y salen con más detalle);
    // si aun así el ordenador no llega al final, se repite una vez más despacio
    let got = 0;
    const sf = (typeof demuxFps !== 'undefined' && demuxFps) || (typeof fpsEst !== 'undefined' && fpsEst) || 60, calm = (edOnLive() || perfLow()) && !perfHigh(), top = Math.max(2, Math.min(16, Math.round((calm ? 240 : 480) / sf)));   // con el directo delante o en ligero, a la mitad de velocidad: tarda el doble pero no ahoga al resto   // 60 fps → 8x; 30 fps → 16x
    const r1 = Math.min(top, Math.max(1, D / 2)); S.rate = [];
    for (const rate of [r1, Math.max(1, r1 / 2)]) {
      S.rate.push(+rate.toFixed(1));
      S.ts = []; for (const s of S.tk) if (s.c) s.c.width = 0; S.tk = []; S.sg = [];
      await tvSeek(tv, a);
      let last = -1e9, nextTk = a;
      await new Promise(res => {
        let fin = false; const end = () => { if (!fin) { fin = true; res(); } };
        const cb = (now, md) => {
          if (fin) return; const mt = md.mediaTime;
          if (S.dead) return end();
          if (exporting) { scanDrop(S); return end(); }
          if (mt - last >= step) { last = mt; S.ts.push(mt); S.sg.push(frameSig(tv)); }
          if (mt >= nextTk && mt <= b + 0.05) { const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').drawImage(tv, 0, 0, tw, th); S.tk.push({ t: mt, c }); nextTk = Math.max(nextTk + trStep, mt + trStep * 0.5); }
          thumbFill(tv, mt);
          if (mt >= b - 0.04) return end();
          if (!tv.ended && !tv.paused) tv.requestVideoFrameCallback(cb); else end();
        };
        tv.requestVideoFrameCallback(cb); tv.onended = end;
        // arranca a velocidad normal y acelera al llegar el primer fotograma: si saliera ya acelerado, lo que tarda en arrancar
        // el reproductor (medio segundo) serían varios segundos de clip sin mirar
        tv.playbackRate = 1; tv.requestVideoFrameCallback(() => { try { tv.playbackRate = rate; } catch { tv.playbackRate = Math.min(8, rate); } });
        tv.play().catch(end);
        setTimeout(end, D / rate * 1000 * 4 + 6000);   // por si el ordenador no llega
      });
      tv.pause(); tv.playbackRate = 1; tv.onended = null;
      if (S.dead) return false;
      got = S.ts.length ? (S.ts[S.ts.length - 1] - a) / D : 0;   // ¿llegó hasta el final?
      if (got > 0.9 && S.ts.length >= Math.min(8, D / step * 0.5)) break;
    }
    S.sigOk = got > 0.9 && S.ts.length >= Math.min(8, D / step * 0.5);
    // si el ordenador no da para ir tan deprisa llegan menos muestras de cara: valen mientras no queden huecos enormes
    // (los huecos normales se rellenan al seguir la cara, y solo donde la cara se mueve)
    S.tsz = [tw, th];
    let gap = S.tk.length ? Math.max(S.tk[0].t - a, b - S.tk[S.tk.length - 1].t) : 1e9; for (let i = 1; i < S.tk.length; i++) gap = Math.max(gap, S.tk[i].t - S.tk[i - 1].t);
    S.tkOk = got > 0.9 && S.tk.length >= 2 && gap <= Math.max(6, trStep * 4);
    return S.sigOk || S.tkOk;
  } finally { try { tv.pause(); tv.removeAttribute('src'); tv.load(); } catch {} tv.remove(); }
}
// por detrás, cuando nadie está esperando nada: las caras de las fotos y (si el ordenador va sobrado) el seguimiento
async function scanBg(S) {
  const free = async () => { while (!S.dead && scanBusy()) await sleep(60); return !S.dead && !exporting; };
  try {
    // con el directo delante (o en rendimiento bajo) no se buscan caras «por adelantar»: la IA de caras usa la tarjeta gráfica a la vez que
    // el directo y el clip, y daba tirones al abrir cada clip. Si eliges un formato que las necesita, se buscan en ese momento, como siempre.
    if ((edOnLive() || perfLow()) && !perfHigh()) return;
    await faceWarm(); await loadFaceApi();
    const t0 = performance.now(); let n = 0;
    for (const i of [0, 2, 4, 1, 3, 5]) {
      if (!(await free())) return; await facesIn(S.frames[i], true); n++;
      if (n === 1 && faceMs > 300) await S.pass;   // ordenador justo: primero que termine la pasada, sin quitarle fuerza
    }
    S.slow = (performance.now() - t0) / n > 2500;
    tmNote('caras de las fotos (por detrás)', performance.now() - t0, `${n} fotos${S.slow ? ' · ordenador sin tarjeta gráfica para esto' : ''}`);   // sin tarjeta gráfica: no se adelanta lo que quizá no haga falta
    if (S.slow) return;
    if (await S.pass && S.tkOk) { if (!(await free())) return; await scanTrack(S); }
    for (const i of [0, 2, 4]) { if (!(await free())) return; await facesMid(S.frames[i]); }
  } catch (e) { console.warn('estudio del clip (caras)', e); }
}
// dónde está la cara a lo largo del clip. Se mira una muestra de cada dos; las de en medio, solo donde la cara se ha movido o se pierde
function scanTrack(S, onProg) {
  if (!S.trackP) { S.trackP = scanTrack0(S, onProg); S.trackP.catch(() => { S.trackP = null; }); }
  return S.trackP;
}
async function scanTrack0(S, onProg) {
  await loadFaceApi();
  const opt = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45, maxResults: 6 });
  const tk = S.tk, [tw, th] = S.tsz || [512, 288]; let done = 0, tv = null, fills = 0, total = 1;
  const look = async s => { if (s.d || !s.c) return; const c = s.c, d = await faceDet(c, opt); s.d = d.map(q => ({ x: (q.box.x + q.box.width / 2) / c.width, a: q.box.width * q.box.height })); c.width = 0; s.c = null; done++; if (onProg) onProg(Math.min(1, done / total)); };
  const main = d => d && d.length ? d.reduce((m, q) => q.a > m.a ? q : m).x : null;
  // primero, una muestra cada segundo más o menos (y siempre la primera y la última)
  const first = []; let lt = -1e9;
  for (let i = 0; i < tk.length; i++) if (i === tk.length - 1 || tk[i].t - lt >= 0.9) { first.push(tk[i]); lt = tk[i].t; }
  total = first.length; for (const s of first) await look(s);
  // después, entre dos seguidas, solo donde la cara se ha movido, se ha perdido o ha cambiado cuánta gente hay: ahí se miran
  // las de en medio y, si en ese trozo faltaban muestras (ordenador justo), se saca alguna más saltando a ese punto
  const differs = (x, y) => { const p = main(x.d), q = main(y.d); return p == null || q == null || Math.abs(p - q) > 0.04 || x.d.length !== y.d.length; };
  try {
    for (let k = 1; k < first.length; k++) {
      const s0 = first[k - 1], s1 = first[k]; if (!s0.d || !s1.d || !differs(s0, s1)) continue;
      const mid = tk.filter(s => s.t > s0.t && s.t < s1.t), pts = [s0.t, ...mid.map(s => s.t), s1.t], extra = [];
      for (let i = 1; i < pts.length; i++) { const g = pts[i] - pts[i - 1]; if (g > 1.4) { const n = Math.min(4, Math.ceil(g) - 1); for (let j = 1; j <= n; j++) extra.push(pts[i - 1] + g * j / (n + 1)); } }
      if (extra.length && fills < 40 && !S.dead) {
        tv = tv || await openTv();
        for (const t of extra) { await tvSeek(tv, Math.min(S.b - 0.03, t)); const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').drawImage(tv, 0, 0, tw, th); const s = { t, c }; tk.push(s); mid.push(s); fills++; }
      }
      total += mid.length; for (const s of mid) await look(s);
    }
  } finally { if (tv) { try { tv.removeAttribute('src'); tv.load(); } catch {} tv.remove(); } }
  tk.sort((x, y) => x.t - y.t); S.fill = fills;
  let prev = null, found = 0; const raw = [];
  for (const s of tk) {
    const d = s.d; if (!d) continue; let x = null;
    if (d.length) { const big = Math.max(...d.map(q => q.a)), cand = d.filter(q => q.a >= big * 0.45).map(q => q.x);
      x = prev == null ? main(d) : cand.reduce((m, q) => Math.abs(q - prev) < Math.abs(m - prev) ? q : m); prev = x; found++; }
    raw.push([s.t, x]);
  }
  for (const s of tk) if (s.c) { s.c.width = 0; s.c = null; }   // las muestras ya no hacen falta: se suelta la memoria
  return { raw, found };
}
// se pone en marcha solo: poco después de abrir un clip corto o de cambiarle el trozo (nunca mientras se exporta)
let scanSeen = '', scanSeenT = 0;
setInterval(() => {
  try {
    if (!loaded || exporting || document.hidden || ptrDown) return;   // mientras arrastras (por ejemplo, recortando el trozo) no se empieza nada
    const k = scanKey(); if (!k) return;
    if (k !== scanSeen) { if (k.split('|')[0] !== scanSeen.split('|')[0]) window.__loadedAt = performance.now(); scanSeen = k; scanSeenT = performance.now(); return; }
    if (clipScan && clipScan.key === k && !clipScan.dead) return;
    const [a, b] = srcRange(); if (b - a > SCAN_AUTO_MAX || performance.now() - scanSeenT < 900) return;
    scanStart();
  } catch (e) { console.warn('estudio del clip', e); }
}, 500);
// la IA de caras se deja cargada y «caliente» (la primera búsqueda es la lenta) antes de que haga falta
async function faceWarm() {
  try {
    await loadFaceApi(); if (faceWarm.done || faceapi.tf.getBackend() !== 'webgl') return; faceWarm.done = true;
    const c = document.createElement('canvas'); c.width = 320; c.height = 180; c.getContext('2d').fillRect(0, 0, 320, 180);
    const t0 = performance.now(); await faceDet(c, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.6, maxResults: 1 }));
    tmNote('IA de caras lista', performance.now() - t0);
  } catch (e) { console.warn('IA de caras (calentar)', e); }
}
@@solo-pc
setTimeout(() => { if (!document.hidden && !exporting) faceWarm(); }, 6000);   // en la app: nada más arrancar, sin esperar al primer clip
@@fin
// cuánto tarda cada cosa de verdad en este ordenador: se ve en la consola y se apunta en la carpeta del grabador (tiempos.jsonl)
const tmLog = []; let tmPend = [], tmTimer = 0;
function tmNote(what, ms, extra) {
  const row = { cuando: new Date().toISOString(), que: what, s: +(ms / 1000).toFixed(2), nota: extra || '' };
  try { row.caras = faceapi ? faceapi.tf.getBackend() : 'sin cargar'; if (faceMs) row.msPorMirada = Math.round(faceMs); } catch {}
  try { if (!window.__gpu) { const g = document.createElement('canvas').getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info'); window.__gpu = g ? String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)).slice(0, 120) : 'sin WebGL'; } row.grafica = window.__gpu; } catch {}
  tmLog.push(row); if (tmLog.length > 60) tmLog.shift();
  console.info(`[tiempos] ${what}: ${row.s.toFixed(2)} s ${extra || ''}`);
  tmPend.push(row); clearTimeout(tmTimer); tmTimer = setTimeout(tmFlush, 2500);
}
async function tmFlush() {
  const rows = tmPend; tmPend = [];
  try {
    if (!rows.length) return;
    let d = liveDir; if (!d) { try { d = await kv.get('grabDir'); } catch {} }
    if (!d || (await d.queryPermission({ mode: 'readwrite' })) !== 'granted') { tmPend = rows.concat(tmPend).slice(-80); return; }   // sin carpeta del grabador (o sin permiso ya dado) se guarda más tarde: no se pide permiso para esto
    const old = ((await rtext(d, 'tiempos.jsonl')) || '').split('\n').filter(Boolean).slice(-300);
    await wfile(d, 'tiempos.jsonl', old.concat(rows.map(r => JSON.stringify(r))).join('\n') + '\n');
  } catch (e) { console.warn('registro de tiempos', e); }
}

/* ---------- Cambio de formato sin esperas: al elegir un formato a mano se pone al momento lo que se ha encontrado en tu
   ordenador y, si tienes clave de Gemini, su respuesta llega después y afina el encuadre. Solo se aplica si mientras tanto
   no has tocado nada (ni el encuadre, ni el formato, ni el clip): lo que tú ajustas manda siempre. ---------- */
let fmtFast = false, fmtRef = null, ptrDown = false;
addEventListener('pointerdown', () => { ptrDown = true; }, true); addEventListener('pointerup', () => { ptrDown = false; }, true); addEventListener('pointercancel', () => { ptrDown = false; }, true);
const fmtState = () => JSON.stringify([clipMeta.fmt || '', scanKey(), crops, zones, $('zoom').value, $('offX').value, $('offY').value, clipMeta.cam || null]);
function bgChip(text) { const c = $('bgChip'); if (!c) return; if (!text) { c.hidden = true; return; } c.textContent = text; c.hidden = false; }
// «pr» = lo que va a contestar la IA; «apply» = cómo se pone. Devuelve enseguida.
function refineLater(fmt, pr, apply, opt = {}) {
  if (fmtRef) fmtRef.off = true;
  const R = fmtRef = { fmt, key: scanKey(), sig: null, t0: performance.now() };
  R.armed = new Promise(ok => { R.arm = () => { R.sig = fmtState(); ok(); }; });
  bgChip(opt.chip || 'La IA está afinando el encuadre…');
  (async () => {
    let r = null, why = ''; try { r = await pr; } catch (e) { console.warn('afinado con la IA', e); why = e && e.message === 'QUOTA' ? (e.server ? 'has llegado al límite de hoy' : 'has llegado al límite gratuito de ' + NOM_IA) : e && e.message === 'BADKEY' ? 'tu clave de Gemini no es válida' : e && e.message === 'NET' ? 'no hay conexión con ' + NOM_IA : ''; }
    await R.armed;
    const here = !R.off && clipMeta.fmt === fmt && scanKey() === R.key;
    if (here && r && !exporting && !ptrDown && fmtState() === R.sig) {
      try { apply(r); tlSig = ''; pushHistory(); toast(opt.done || 'Encuadre afinado con la IA'); tmNote('afinado con la IA · ' + fmt, performance.now() - R.t0); } catch (e) { console.warn('afinado con la IA', e); }
    } else if (here && !r && (why || opt.none)) toast(why ? `La IA no ha podido afinarlo (${why}): se queda como está` : opt.none);
    if (here) { try { fmtMemo.set(fmtSig(fmt), 1); fmtKeep(); } catch {} }   // desde ahora, volver a este formato es instantáneo
    if (fmtRef === R) { fmtRef = null; bgChip(false); }
  })();
}
function fmtArm() { if (fmtRef && fmtRef.arm) fmtRef.arm(); }
const fmtPending = fmt => !!(fmtRef && !fmtRef.off && fmtRef.fmt === fmt && fmtRef.key === scanKey());
// lo que contesta Gemini se guarda con el estudio del clip: pedirlo dos veces para el mismo trozo no vuelve a gastar ni a esperar
function scanMemo(name, fn) {
  const S = scanGet(); if (!S) return fn();
  if (!S[name]) { S[name] = fn(); S[name].then(r => { if (!r) S[name] = null; }, () => { S[name] = null; }); }
  return S[name];
}
// «buscar otra vez» pedido a mano: se olvida lo que contestó Gemini para este trozo y se le vuelve a preguntar
function scanForget() { const S = scanGet(); if (S) { S.gZones = null; S.gMc = null; S.gCam = null; } }
