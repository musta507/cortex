/* ---------- subtítulos con ElevenLabs Scribe: el reconocedor en internet (en la web, por el servidor; en el PC, con tu clave) ---------- */
const elWeb = () => typeof CORTEX_PROXY !== 'undefined' && !!CORTEX_PROXY;
const getElKey = () => { try { return (localStorage.getItem('cortex-eleven') || '').trim(); } catch { return ''; } };
let elOff = 0;   // si el servidor no lo tiene o falla la conexión, no se vuelve a probar en un rato
const elReady = () => Date.now() - elOff > 10 * 60e3 && (elWeb() || !!getElKey());
function wav16k(a) {
  const n = a.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), ws = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, a[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}
const elLimit = () => { try { return AbortSignal.timeout(120000); } catch { return undefined; } };   // dos minutos como mucho esperando a ElevenLabs
const EL_LANG = { spanish: 'es', english: 'en', portuguese: 'pt', french: 'fr', italian: 'it', german: 'de' };
async function elevenWords(audio, a0, lang) {
  const wav = wav16k(audio), lc = EL_LANG[lang] || (/^[a-z]{2}$/.test(lang || '') ? lang : '');
  let j = null, err = '';
  if (elWeb()) {
    let r; try { r = await fetch('/api/voz', { method: 'POST', headers: { 'Content-Type': 'audio/wav', 'x-lang': lc }, body: wav, signal: elLimit() }); } catch (e) { throw new Error('no se pudo conectar (¿sin internet?)'); }
    j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 503 || r.status === 404) elOff = Date.now();
      if (r.status === 401) { try { sesionCaducada(); } catch {} iaFailSet('sesion'); }
      else if (j.error && j.error.cortex === 'limite') { elOff = Date.now(); iaFailSet('limite', j.error.message); }
      throw new Error((j.error && j.error.message) || ('servidor ' + r.status));
    }
  } else {
    for (const model of ['scribe_v3', 'scribe_v2', 'scribe_v1']) {   // primero el más nuevo; si la cuenta no lo tiene, se baja al anterior
      const fd = new FormData(); fd.append('file', wav, 'clip.wav'); fd.append('model_id', model); fd.append('timestamps_granularity', 'word'); fd.append('tag_audio_events', 'false'); if (lc) fd.append('language_code', lc);
      let r; try { r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': getElKey() }, body: fd, signal: elLimit() }); }
      catch (e) { elOff = Date.now(); throw new Error('no se pudo conectar con ElevenLabs'); }
      const t = await r.text(); try { j = JSON.parse(t); } catch { j = null; }
      if (r.ok) break;
      err = (j && j.detail && (j.detail.message || j.detail.status || JSON.stringify(j.detail))) || ('error ' + r.status);
      if (/quota|credit|limit/i.test(String(j && j.detail && j.detail.status || '') + ' ' + err) && r.status !== 429) { elOff = Date.now(); throw new Error('se ha acabado el saldo de tu cuenta de ElevenLabs'); }   // sin saldo: no se insiste en un rato
      if (r.status === 401) throw new Error('la clave de ElevenLabs no vale');
      if (r.status === 429 || r.status >= 500 || model === 'scribe_v1') throw new Error(err); j = null;   // si este modelo no está disponible, se prueba el anterior
    }
    if (!j) throw new Error(err || 'sin respuesta');
  }
  const out = [];
  for (const w of (j.words || [])) { if (w.type && w.type !== 'word') continue; const t = String(w.text || '').trim(); if (!t || w.start == null) continue; out.push({ text: t, start: +w.start + a0, end: +(w.end != null ? w.end : w.start + 0.3) + a0 }); }
  return out;
}
setTimeout(() => { const k = $('elKey'); if (!k) return; if (elWeb()) { $('elKeyW').hidden = $('elKeyH').hidden = true; return; } k.value = getElKey(); k.addEventListener('input', () => { try { localStorage.setItem('cortex-eleven', k.value.trim()); } catch {} elOff = 0; }); }, 0);
/* opt.ligero: para buscar palabras (no para subtítulos): modelos pequeños que arrancan rápido, nunca el grande.
   opt.eleven === false: sin ElevenLabs.  opt.whisper === false: solo por internet (si no se puede, no carga ningún modelo en el PC).
   Si falla, el motivo queda en trErr. */
let trErr = '';
const WH_SUBS = [{ id: 'onnx-community/whisper-small_timestamped', word: true }, { id: 'Xenova/whisper-small', word: false }, { id: 'onnx-community/whisper-base_timestamped', word: true }];   // para los subtítulos: el pequeño, nunca el grande
const WH_LIGHT = gpu => [...(gpu ? [{ id: 'onnx-community/whisper-small_timestamped', word: true, only: 'webgpu' }] : []), { id: 'onnx-community/whisper-base_timestamped', word: true }, { id: 'Xenova/whisper-base', word: false }];
async function doTranscribe(onMsg, opt = {}) {
  trErr = '';
  if (!file) return false;
  const say = (m, k) => { setStatus($('tStatus'), m, k); if (onMsg) onMsg(m, k); };
  const btn = $('transcribe'), st = $('tStatus'), barW = $('tBarW'), bar = $('tBar');
  btn.disabled = true; barW.hidden = false; bar.style.width = '0%';
  try {
    const ranges = subRanges();
    /* Orden para escuchar (también para los subtítulos): 1) ElevenLabs por internet; 2) Gemini por internet; 3) la IA de voz del ordenador
       con un modelo pequeño. El modelo enorme (large-v3, hasta 2,4 GB) ya no se carga nunca. */
    const gpu = await hasWebGPU();
    const models = opt.ligero ? WH_LIGHT(gpu) : WH_SUBS;
    let files = {}, pName = '', pT0 = 0;
    // el modelo se lee igual venga de internet (la primera vez) o del propio PC (todas las demás): el mensaje dice cuál de las dos
    const onProgress = (p, saved) => {
      if (p.status !== 'progress') return;
      if (p.name !== pName) { pName = p.name; files = {}; pT0 = performance.now(); }
      files[p.file] = { l: p.loaded || 0, t: p.total || 0 };
      let l = 0, t = 0; for (const k in files) { l += files[k].l; t += files[k].t; }
      if (!t) return;
      bar.style.width = (l / t * 100).toFixed(1) + '%';
      const mb = `${(l/1048576).toFixed(0)} / ${(t/1048576).toFixed(0)} MB`, dt = (performance.now() - pT0) / 1000, left = l > 0 && dt > 2 ? Math.ceil((t - l) / (l / dt)) : null;
      const whole = Object.keys(files).some(k => /\.onnx/.test(k));   // (los archivos pequeños de configuración llegan antes que el modelo: aún no está «descargado»)
      if (l >= t * 0.999 && !whole) return;
      if (l >= t * 0.999) say(saved ? 'Modelo de voz cargado. Preparándolo…' : 'Modelo de voz descargado y guardado en tu PC (ya no se vuelve a descargar). Preparándolo…');
      else if (saved) say(`Cargando el modelo de voz guardado en tu PC (no se descarga nada)… ${mb}`);
      else say(`Descargando el modelo de voz (solo esta vez)… ${mb}` + (left != null ? ` · faltan unos ${left > 90 ? Math.ceil(left / 60) + ' min' : left + ' s'}` : ''));
    };
    const words = [];
    for (let k = 0; k < ranges.length; k++) {
      const [a0, a1] = ranges[k], tag = ranges.length > 1 ? ` (trozo ${k + 1} de ${ranges.length})` : '';
      say('Extrayendo el audio del clip…' + tag);
      await nextTick();
      const audio = await voiceAudio16k(a0, a1);
      const onStatus = (msg) => { say(msg + tag); if (msg.startsWith('Transcribiendo')) bar.style.width = '100%'; };
      // primero el reconocedor en internet (ElevenLabs Scribe): entiende mucho mejor y no se salta frases
      if (opt.eleven !== false && elReady()) {
        try { say('Escuchando el audio con ElevenLabs…' + tag); bar.style.width = '60%'; const ew = await elevenWords(audio, a0, $('lang').value);
          if (ew.length) { clipMeta.wordMode = 'word'; clipMeta.stt = 'elevenlabs'; words.push(...voiceSnap(cleanRepeats(ew.filter(w => w.end > w.start && w.start < a1 + 0.5)), audio, a0)); continue; }
        } catch (e) { console.warn('ElevenLabs', e); trErr = 'ElevenLabs no ha podido: ' + (e.message || e); if (opt.whisper !== false) say('ElevenLabs no ha podido (' + (e.message || e) + '): uso la IA del ordenador…' + tag); }
      }
      if (opt.whisper === false) throw Object.assign(new Error(trErr || 'no hay reconocedor por internet'), { quiet: true });
      // después Gemini, también por internet: escucha el audio y da las frases con su momento (no carga nada en el PC)
      let gemTried = false;
      if (!opt.ligero && opt.gemini !== false && getGemKey() && audio.length / 16000 >= 1.2) {
        gemTried = true;
        try { say('La IA está escuchando el audio…' + tag); bar.style.width = '60%'; const gw = await geminiFixWords([], audio, a0, m => say(m));
          if (gw.length) { clipMeta.wordMode = 'word'; clipMeta.stt = 'gemini'; words.push(...voiceSnap(cleanRepeats(gw.filter(w => w.end > w.start && w.start < a1 + 0.5)), audio, a0)); continue; }
        } catch (e) { console.warn('Gemini', e); }
        say('La IA por internet no ha podido: uso la IA del ordenador (modelo pequeño)…' + tag);
      }
      let res;
      try { res = await runAI(trLoud(audio), models, $('lang').value, onProgress, onStatus, { no_repeat_ngram_size: 4, repetition_penalty: 1.1 }); }
      catch (e) { if (!getGemKey()) throw e; console.warn('IA de voz del navegador no disponible: solo Gemini', e); res = { chunks: [], mode: 'word' }; }   // sin la IA del navegador, Gemini lo hace solo
      clipMeta.wordMode = res.mode;
      let ws = cleanRepeats(chunksToWords(res.chunks, res.mode).map(w => ({ ...w, start: w.start + a0, end: w.end + a0 })).filter(w => w.end > w.start && w.start < a1 + 0.5));
      if (res.chunks.length) ws = await fillGaps(ws, audio, a0, models, onStatus);
      // Gemini escucha el mismo audio y corrige lo mal oído, lo inventado y lo que faltaba
      if (getGemKey() && !gemTried) try { ws = await geminiFixWords(ws, audio, a0, m => say(m)); } catch (e) { console.warn('Revisión de subtítulos', e); }
      words.push(...voiceSnap(ws, audio, a0));
    }
    allWords = words;
    if (!allWords.length) throw new Error('No se ha detectado voz en el clip');
    buildCaptions();
    say(`${captions.length} subtítulos generados. Puedes corregir cualquier texto abajo.`, 'ok');
    pushHistory(); return true;
  } catch (err) {
    console.error(err);
    trErr = err.message; if (err.quiet) setStatus($('tStatus'), '', ''); else say('Error: ' + err.message, 'err');
    if (err.red) voiceDown = Date.now(); return false;
  } finally {
    btn.disabled = false; barW.hidden = true;
  }
}
$('transcribe').onclick = async () => {
  const ok = await doTranscribe();
  if (ok) clipMeta.subR = srcRange();   // silenciar malas palabras ya no es automático: se hace desde su panel si quieres
};

