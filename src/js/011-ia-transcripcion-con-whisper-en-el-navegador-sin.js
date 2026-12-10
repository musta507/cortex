/* ---------- IA: transcripción con Whisper en el navegador (sin worker: funciona con doble clic) ---------- */
const TJS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5/dist/transformers.min.js';
let tjs = null; const pipeCache = {};
// una promesa con tiempo límite: si no acaba a tiempo, falla con ese mensaje (nada se queda «cargando» para siempre)
const tope = (p, ms, msg) => { let tm; return Promise.race([p, new Promise((_, rej) => { tm = setTimeout(() => rej(Object.assign(new Error(msg), { tope: true })), ms); })]).finally(() => clearTimeout(tm)); };
async function hasWebGPU(){ try { return !!(navigator.gpu && await tope(navigator.gpu.requestAdapter(), 5000, 'sin respuesta de la tarjeta gráfica')); } catch { return false; } }
const nextTick = () => new Promise(r => setTimeout(r, 30));

/* Memoria de la IA de voz en este ordenador: qué forma de cargar cada modelo funcionó y cuál falló.
   Lo que falló (o se quedó colgado) no se vuelve a probar en 30 días: antes se repetía entero en cada pulsación, con minutos de espera.
   Lo que funcionó se prueba lo primero. */
const WH_KEY = 'cortex-whisper', WH_DAYS = 30;
const whMem = () => { try { const o = JSON.parse(localStorage.getItem(WH_KEY) || '{}') || {}; return { ok: o.ok || {}, no: o.no || {} }; } catch { return { ok: {}, no: {} }; } };
function whSet(k, good) { try { const m = whMem(); if (good) { m.ok[k] = Date.now(); delete m.no[k]; } else m.no[k] = Date.now(); localStorage.setItem(WH_KEY, JSON.stringify(m)); } catch {} }
const whForget = () => { try { const m = whMem(); m.no = {}; localStorage.setItem(WH_KEY, JSON.stringify(m)); } catch {} };
const whEnc = o => typeof o.dtype === 'string' ? o.dtype : o.dtype.encoder_model;
const whKey = (model, o) => model + '|' + o.device + '|' + whEnc(o);
const whBad = k => Date.now() - (whMem().no[k] || 0) < WH_DAYS * 864e5;
// ¿este modelo ya está guardado en el ordenador? (se mira el almacén del navegador, donde se queda al descargarlo; en la app está además en el disco)
async function whSaved(model, o) {
  try {
    const suf = { q8: '_quantized', fp16: '_fp16', q4: '_q4', fp32: '' }[whEnc(o)] || '';
    const c = await caches.open('transformers-cache');
    if (await c.match('https://huggingface.co/' + model + '/resolve/main/onnx/encoder_model' + suf + '.onnx')) return true;
  } catch {}
  return !!whMem().ok[whKey(model, o)];
}
const WH_LIM = { down: 60000, prep: 90000, colgados: 2 };   // esperas máximas: descarga parada · modelo que no arranca · cuántos cuelgues se aguantan antes de dejarlo
const WH_NET = /failed to fetch|networkerror|network error|load failed|net::|\(50\d\)/i;   // fallos de conexión (no del ordenador)
// limpieza: el modelo grande sin comprimir (2,4 GB) que versiones anteriores llegaban a descargar ya no se usa: se quita del almacén del navegador
setTimeout(async () => { try { const c = await caches.open('transformers-cache'); for (const r of await c.keys()) if (/whisper-large-v3-turbo_timestamped\/resolve\/main\/onnx\/encoder_model\.onnx(_data)?$/.test(r.url)) await c.delete(r); } catch {} }, 8000);

async function loadTjs(onStatus) {
  if (tjs) return tjs;
  onStatus('Cargando la IA de voz…');
  try { tjs = await tope(import(TJS_URL), 45000, 'tarda demasiado'); }
  catch (e) { throw Object.assign(new Error('No se pudo descargar la IA de voz. Revisa tu conexión a internet y desactiva el bloqueador de anuncios para esta página.'), { red: true }); }
  tjs.env.allowLocalModels = false;
  return tjs;
}
async function loadPipe(model, onProgress, onStatus, m) {
  if (pipeCache[model]) return pipeCache[model];
  await loadTjs(onStatus);
  let tries = []; const gpu = await hasWebGPU();
  if (m && m.gpu) {   // modelo grande: solo con tarjeta gráfica y solo en su versión ligera (la de 2,4 GB no cabe en el navegador: se quedaba colgada)
    if (!gpu) throw Object.assign(new Error('sin tarjeta gráfica para este modelo'), { skip: true });
    tries.push({ device: 'webgpu', dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' } });
  } else {
    if (gpu) tries.push({ device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } });
    if (!(m && m.only === 'webgpu')) tries.push({ device: 'wasm', dtype: 'q8' }, { device: 'wasm', dtype: 'fp32' });
  }
  const mem = whMem();
  tries = tries.filter(o => !whBad(whKey(model, o))).sort((a, b) => !!mem.ok[whKey(model, b)] - !!mem.ok[whKey(model, a)]);
  if (!tries.length) throw Object.assign(new Error('este modelo no arranca en este ordenador'), { skip: true });
  let last;
  for (const o of tries) {
    const k = whKey(model, o), saved = await whSaved(model, o), where = o.device === 'webgpu' ? 'tarjeta gráfica' : 'procesador';
    const st = { last: performance.now(), files: {} };
    const onP = p => { st.last = performance.now(); if (p && p.status === 'progress') st.files[p.file] = [p.loaded || 0, p.total || 0]; try { onProgress(p, saved); } catch {} };
    onStatus(saved ? 'Cargando el modelo de voz guardado en tu PC (' + where + ')…' : 'Descargando el modelo de voz (solo esta vez; luego se queda guardado)…');
    // vigilante: si la descarga se para un minuto, o el modelo ya descargado no arranca en minuto y medio, se deja y se dice (no se espera sin fin)
    let iv; const stall = new Promise((_, rej) => { iv = setInterval(() => {
      const idle = performance.now() - st.last, down = !saved && (!Object.keys(st.files).length || Object.values(st.files).some(([l, t]) => !t || l < t));
      if (down && idle > WH_LIM.down) rej(Object.assign(new Error('La descarga del modelo de voz se ha parado. Revisa tu internet y vuelve a pulsar.'), { red: true }));
      else if (!down && idle > WH_LIM.prep) rej(Object.assign(new Error('el modelo de voz no arrancó en ' + where), { tope: true }));
      else if (!down && idle > 4000) onStatus('Preparando el modelo de voz (' + where + ')… ' + Math.round(idle / 1000) + ' s');
    }, 1000); });
    try {
      const p = await Promise.race([tjs.pipeline('automatic-speech-recognition', model, { ...o, progress_callback: onP }), stall]);
      whSet(k, true); pipeCache[model] = p; p.cxKey = k;
      if (!saved) try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch {}   // que el navegador no lo borre por su cuenta
      return p;
    } catch (e) {
      console.warn('Intento fallido', model, o, e); last = e;
      if (e.red || WH_NET.test(String(e && e.message || e))) { e.red = true; throw e; }   // sin conexión: probar otra forma no sirve de nada
      whSet(k, false);
      if (e.tope && ++whHung >= WH_LIM.colgados) throw e;   // dos cuelgues seguidos: no se sigue probando (cada uno es minuto y medio de espera)
    } finally { clearInterval(iv); }
  }
  throw last;
}
let whHung = 0;   // cuelgues en esta búsqueda
let aiLock = Promise.resolve();
async function runAI(audio, models, language, onProgress, onStatus, extra) {
  const prev = aiLock; let free; aiLock = new Promise(r => free = r);   // la IA de voz solo puede hacer una cosa a la vez
  try { await prev; } catch {}
  const t0 = performance.now(); try { return await runAI0(audio, models, language, onProgress, onStatus, extra); } finally { tmWhisper += performance.now() - t0; free(); }
}
async function runAI0(audio, models, language, onProgress, onStatus, extra, again) {
  let lastErr, real = 0; if (!again) whHung = 0;
  const sec = audio.length / 16000;
  for (const m of models) {
    let pipe = null, iv;
    try {
      pipe = await loadPipe(m.id, onProgress, onStatus, m);
      onStatus('Transcribiendo el audio… (la página puede ir lenta un momento)');
      await nextTick();
      const t0 = performance.now(); iv = setInterval(() => onStatus('Transcribiendo el audio… ' + Math.round((performance.now() - t0) / 1000) + ' s'), 1000);
      const lim = 120000 + sec * 8000, late = 'la IA de voz tarda demasiado en este ordenador';   // nunca más de 2 min + 8 veces lo que dura el audio
      const base = { language, task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, ...(extra || {}) };
      let out = null, mode = 'word';
      if (m.word) { try { out = await tope(pipe(audio, { ...base, return_timestamps: 'word' }), lim, late); } catch (e) { if (e.tope) throw e; console.warn('Sin marcas por palabra', e); } }
      if (!out) { mode = 'segment'; out = await tope(pipe(audio, { ...base, return_timestamps: true }), lim, late); }
      return { chunks: out.chunks || [], text: out.text, mode };
    } catch (err) {
      console.warn('Modelo fallido', m.id, err); lastErr = err; if (!err.skip) real++;
      if (err.red) break;   // sin conexión: los demás modelos tampoco se van a poder descargar
      if (err.tope && whHung >= WH_LIM.colgados) break;
      if (err.tope && pipe) { whHung++; try { whSet(pipe.cxKey, false); delete pipeCache[m.id]; pipe.dispose && pipe.dispose().catch(() => {}); } catch {} }   // se quedó colgado transcribiendo: no se vuelve a usar así
    } finally { clearInterval(iv); }
  }
  // todo lo que hay consta como «falló antes»: se olvida y se prueba otra vez desde cero (una vez), por si fue algo pasajero
  if (!real && !again && models.length) { whForget(); return runAI0(audio, models, language, onProgress, onStatus, extra, true); }
  const msg = String(lastErr && lastErr.message || lastErr || '');
  if (lastErr && lastErr.red) throw Object.assign(new Error(/^(No se pudo|La descarga)/.test(msg) ? msg : 'No se pudo descargar el modelo de voz. Revisa tu internet y desactiva el bloqueador de anuncios o el antivirus web para esta página.'), { red: true });
  if (lastErr && lastErr.tope) throw new Error('La IA de voz de tu ordenador no arranca (' + msg + '). Cierra otros programas pesados y vuelve a probar.');
  throw new Error(msg || 'La IA de voz no ha podido arrancar');
}

// decodifica el audio de un archivo a la frecuencia pedida (OfflineAudioContext: no necesita permisos de sonido)
async function decodeAudio(f, rate, channels) {
  const ab = await f.arrayBuffer();
  const ac = new OfflineAudioContext(channels, rate, rate);
  return Promise.race([
    new Promise((res, rej) => { const p = ac.decodeAudioData(ab, res, () => rej(new Error('No se pudo leer el audio. Prueba con un MP4 (H.264 + AAC).'))); if (p && p.catch) p.catch(() => {}); }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('Leer el audio está tardando demasiado. Prueba con un archivo más corto o en MP4.')), 90000)),
  ]);
}
async function decodeAudio16k(f) {
  const buf = await decodeAudio(f, 16000, 1);
  if (buf.numberOfChannels === 1) return buf.getChannelData(0);
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels; }
  return out;
}

function chunksToWords(chunks, mode) {
  const dur = vid.duration || 0;
  const words = [];
  if (mode === 'word') {
    for (const c of chunks) {
      const t = (c.text || '').trim(); if (!t) continue;
      let [a, b] = c.timestamp; if (b == null) b = Math.min(dur, a + 0.4);
      words.push({ text: t, start: a, end: b });
    }
  } else {
    chunks.forEach((c, i) => {
      let [a, b] = c.timestamp;
      if (b == null) b = (chunks[i + 1] && chunks[i + 1].timestamp[0]) || dur || a + 2;
      const parts = (c.text || '').trim().split(/\s+/).filter(Boolean);
      const total = parts.reduce((x, p) => x + p.length + 1, 0);
      let t = a;
      for (const p of parts) { const d = (b - a) * (p.length + 1) / total; words.push({ text: p, start: t, end: t + d }); t += d; }
    });
  }
  return words;
}


