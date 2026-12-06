/* ---------- ajustes de exportación: tamaño, fotogramas, formato, calidad, sonido y velocidad ----------
   Una sola ventana (botón del engranaje junto a «Exportar») con lo que ofrecen CapCut o Premiere, en cristiano.
   Lo elegido se recuerda (cortex-expCfg). Sin tocar nada sale lo de siempre: 1080×1920, hasta 30 fps, H.264, 22 Mb/s y sonido AAC a 320 kb/s.
   El clip se dibuja siempre a 1080×1920 (todo el diseño está medido así); si se elige otro tamaño, cada fotograma se reduce entero
   justo antes de comprimirlo, de modo que título, subtítulos y logo quedan exactamente en su sitio. */
const EXP_KEY = 'cortex-expCfg';
const EXP_DEF = { res: '1080', fps: 30, codec: 'auto', q: 'rec', mbps: 20, audio: 320, speed: 'fast', fmt: 'v' };   // fmt: v vertical · h horizontal · vh los dos
let expHz = false, hzC = null;   // exportando ahora la versión horizontal (y su lienzo)
const EXP_RES = { '1080': [1080, 1920], '720': [720, 1280] };
const EXP_FPS = [24, 25, 30, 50, 60];
const EXP_Q = { rec: 22, alta: 30, max: 45 };                 // Mb/s a 1080p (a 720p, la mitad)
const EXP_QN = { rec: 'Recomendada', alta: 'Alta', max: 'Máxima', custom: 'Personalizada' };
const EXP_AUD = [128, 192, 320];
// formato → [nombre, cuánto pesa frente a H.264 con la misma calidad]
const EXP_CODEC = { auto: ['H.264', 1], h264: ['H.264', 1], hevc: ['H.265', 0.75], av1: ['AV1', 0.65] };
const expIsApp = () => !!(window.cortexApp && window.cortexApp.isApp);
function expClean(o) {
  const c = { ...EXP_DEF }; if (!o || typeof o !== 'object') return c;
  if (EXP_RES[o.res]) c.res = String(o.res);
  if (EXP_FPS.includes(+o.fps)) c.fps = +o.fps;
  if (EXP_CODEC[o.codec]) c.codec = o.codec;
  if (EXP_QN[o.q]) c.q = o.q;
  if (isFinite(+o.mbps) && +o.mbps > 0) c.mbps = Math.max(1, Math.min(80, Math.round(+o.mbps * 10) / 10));
  if (EXP_AUD.includes(+o.audio)) c.audio = +o.audio;
  if (o.speed === 'precise') c.speed = 'precise';
  if (['v', 'h', 'vh'].includes(o.fmt)) c.fmt = o.fmt;
  return c;
}
function expLoad() {
  try {
    const raw = localStorage.getItem(EXP_KEY); if (raw) return expClean(JSON.parse(raw));
    // lo que se había elegido en el desplegable de antes («Normal» y «Máxima» iban con los fotogramas del original)
    const old = localStorage.getItem('cortex-expQ');
    if (old === '20000000') return expClean({ q: 'alta', fps: 60 });
    if (old === '35000000') return expClean({ q: 'max', fps: 60 });
  } catch {}
  return { ...EXP_DEF };
}
let expCfg = expLoad();
const expSize = () => { const r = EXP_RES[expCfg.res] || EXP_RES['1080']; return expHz ? { w: r[1], h: r[0] } : { w: r[0], h: r[1] }; };   // en horizontal, al revés
// fotogramas: nunca más de los que trae el vídeo (repetir fotogramas solo engorda el archivo)
const expFps = src => Math.max(1, Math.min(expCfg.fps, src || expCfg.fps));
const expFast = () => expCfg.q === 'rec';
const expBitrate = () => expCfg.q === 'custom' ? Math.round(expCfg.mbps * 1e6) : Math.round(EXP_Q[expCfg.q] * 1e6 * (expCfg.res === '720' ? 0.5 : 1));
// lo que de verdad se le pide al compresor: H.265 y AV1 dan la misma imagen con menos megas (si el número lo pones tú, se respeta tal cual)
const expBitrateFor = codec => Math.round(expBitrate() * (expCfg.q === 'custom' ? 1 : (EXP_CODEC[codec] || EXP_CODEC.auto)[1]));
function expSummary(full) {
  const p = [expCfg.res + 'p', expCfg.fps + ' fps'];
  if (full || expCfg.q !== 'rec') p.push(expCfg.q === 'custom' ? String(expCfg.mbps).replace('.', ',') + ' Mb/s' : EXP_QN[expCfg.q]);
  if (full || (expCfg.codec !== 'auto' && expCfg.codec !== 'h264')) p.push(expCfg.codec === 'auto' && expIsApp() ? 'Automático' : EXP_CODEC[expCfg.codec][0]);
  if (full) p.push(expCfg.audio + ' kb/s');
  if (expCfg.speed === 'precise') p.push('Precisa');
  return p.join(' · ');
}
// el fotograma que se comprime: el lienzo tal cual o, si se exporta a otro tamaño, reducido entero
let expSc = null;
function expFrame(cfg, ts, dur, opaque) {
  const o = { timestamp: ts, duration: dur }; if (opaque) o.alpha = 'discard';   // opaco: sin canal de transparencia va por el camino corto
  const w = cfg && cfg.width || W, h = cfg && cfg.height || H;
  if (expHz && hzC) return new VideoFrame(hzC.c, o);   // la versión horizontal se dibuja en su propio lienzo, ya a su tamaño
  if (w === cv.width && h === cv.height) return new VideoFrame(cv, o);
  if (!expSc || expSc.c.width !== w || expSc.c.height !== h) { const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { alpha: false }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; expSc = { c, x }; }
  expSc.x.drawImage(cv, 0, 0, w, h);
  return new VideoFrame(expSc.c, o);
}
// compresores de los formatos que se eligen a mano
function expCodecCfgs(kind, w, h, fps, bitrate) {
  const base = c => ({ codec: c, width: w, height: h, framerate: fps, bitrate, bitrateMode: 'variable', latencyMode: 'quality' }), out = [];
  const list = kind === 'hevc' ? ['hvc1.1.6.L123.B0', 'hev1.1.6.L123.B0'] : kind === 'av1' ? ['av01.0.09M.08', 'av01.0.08M.08'] : [];
  for (const hw of [true, false]) for (const c of list) { const k = base(c); if (hw) k.hardwareAcceleration = 'prefer-hardware'; if (kind === 'hevc') k.hevc = { format: 'hevc' }; out.push(k); }
  return out;
}
async function expPickCodec(kind, w, h, fps) {
  if (!('VideoEncoder' in window)) return null;
  const mem = encMem();
  for (const cfg of expCodecCfgs(kind, w, h, fps, expBitrateFor(kind))) {
    if (cfg.hardwareAcceleration && encNoHw) continue;
    try { if (!(await VideoEncoder.isConfigSupported(cfg)).supported) continue; } catch { continue; }
    const r = mem[encKey(cfg)]; if (r && r.ok === false && Date.now() - r.at < 14 * 864e5) continue;   // ya falló en este ordenador
    return { cfg, mux: kind, q: null, hw: !!cfg.hardwareAcceleration, probe: 0 };
  }
  return null;
}
// qué formatos puede comprimir ESTE ordenador (se pregunta una vez; lo que no pueda, no se ofrece)
let expSup = null, expSupP = null;
function expSupport() {
  if (expSupP) return expSupP;
  expSupP = (async () => {
    const s = { hevc: false, av1: false };
    if ('VideoEncoder' in window) for (const k of Object.keys(s)) for (const cfg of expCodecCfgs(k, 1080, 1920, 30, 16e6)) {
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) { s[k] = true; break; } } catch {}
    }
    expSup = s; window.__expSup = s;
    if ((expCfg.codec === 'hevc' || expCfg.codec === 'av1') && !s[expCfg.codec]) expSet({ codec: 'auto' });   // se eligió en otro ordenador
    return s;
  })();
  return expSupP;
}
// lo que se sabe del vídeo abierto: cuántos fotogramas por segundo trae y cuánto dura el clip
let expSrc = { fps: 0, dur: 0, w: 0, h: 0 };
async function expSrcRead() {
  const s = { fps: 0, dur: 0, w: 0, h: 0 };
  try {
    if (loaded) {
      s.w = vid.videoWidth || 0; s.h = vid.videoHeight || 0;
      s.dur = exportSegs().reduce((a, g) => a + Math.max(0, g.e - g.s), 0) || 0;
      s.fps = Math.round(demuxFps || 0);
      if (!s.fps && file) { try { const M = await movieIndex(file); if (M && M.vs && M.vs.length) s.fps = Math.round(M.vs.length / (vid.duration || M.dur || 1)); } catch {} }
      if (!s.fps) s.fps = Math.round(fpsEst || 0);
    }
  } catch {}
  expSrc = s; return s;
}
// un valor de fotogramas se puede elegir si el vídeo los trae (30 siempre: es lo normal, y si el vídeo trae menos sale con los suyos)
const expFpsOk = f => !expSrc.fps || f === 30 || (f === 60 ? expSrc.fps >= 50 : expSrc.fps >= f - 1);
const EXP_PRE = {
  tiktok: () => ({ res: '1080', fps: 30, codec: 'auto', q: 'rec', audio: 320, speed: 'fast' }),
  light: () => ({ res: '720', fps: 30, codec: 'auto', q: 'rec', audio: 192, speed: 'fast' }),
  max: () => ({ res: '1080', fps: expFpsOk(60) ? 60 : 30, codec: 'auto', q: 'max', audio: 320, speed: 'fast' }),
};
const expPreOn = k => { const p = EXP_PRE[k](); return Object.keys(p).every(x => (x === 'codec' ? (expCfg.codec === 'auto' || expCfg.codec === 'h264') : expCfg[x] === p[x])); };
function expSet(patch) {
  expCfg = expClean({ ...expCfg, ...patch });
  try { localStorage.setItem(EXP_KEY, JSON.stringify(expCfg)); } catch {}
  expSync();
  try { setTimeout(() => { try { expWarm(); } catch {} }, 300); } catch {}   // el compresor de lo elegido queda preparado
}
const expMb = n => n >= 1000 ? (n / 1024).toFixed(1).replace('.', ',') + ' GB' : n >= 10 ? Math.round(n) + ' MB' : n.toFixed(1).replace('.', ',') + ' MB';
// pinta la ventana con lo elegido (y los textos de ayuda de cada opción)
function expSync() {
  try { fmtSync(); } catch {}
  for (const id of ['expCfgT', 'seCfgT']) { const e = $(id); if (e) e.textContent = expSummary(false); }
  const bk = $('xpBk'); if (!bk || bk.hidden) return;
  const set = (name, v) => { for (const r of bk.querySelectorAll(`input[name="${name}"]`)) r.checked = r.value === String(v); };
  set('xpFmt', expCfg.fmt || 'v'); set('xpRes', expCfg.res); set('xpFps', expCfg.fps); set('xpQ', expCfg.q); set('xpAud', expCfg.audio); set('xpSpd', expCfg.speed);
  set('xpCodec', expCfg.codec === 'h264' && !expIsApp() ? 'auto' : expCfg.codec);
  for (const b of bk.querySelectorAll('[data-pre]')) { const on = expPreOn(b.dataset.pre); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  // resolución
  const small = expSrc.h && Math.max(expSrc.w, expSrc.h) <= 1280 && Math.min(expSrc.w, expSrc.h) <= 720;
  $('xpResH').textContent = expCfg.res === '720' ? '720 × 1280. Pesa la mitad; en pantallas grandes se ve algo menos nítido.'
    : small ? `1080 × 1920, lo que piden TikTok, Reels y Shorts. Tu vídeo original es de ${expSrc.w} × ${expSrc.h}: a 1080p no gana nitidez, pero tampoco la pierde.`
    : '1080 × 1920, lo que piden TikTok, Reels y Shorts. No hay 4K: el clip se monta a 1080p y agrandarlo no añadiría detalle.';
  // fotogramas
  const off = EXP_FPS.filter(f => !expFpsOk(f));
  for (const r of bk.querySelectorAll('input[name="xpFps"]')) { const no = off.includes(+r.value) && !r.checked; r.disabled = no; r.parentElement.title = no ? `Tu vídeo va a ${expSrc.fps} fps: no ganaría nada` : ''; }
  const real = expSrc.fps ? expFps(expSrc.fps) : expCfg.fps;
  $('xpFpsH').textContent = (real < expCfg.fps ? `Tu vídeo va a ${expSrc.fps} fps: se exportará a ${real}, sin fotogramas repetidos. `
    : ({ 24: 'Aspecto de cine. ', 25: 'El estándar de la tele en Europa. ', 30: 'Lo normal en TikTok, Reels y Shorts. ', 50: 'Movimiento muy fluido. Pesa más y tarda más en exportar. ', 60: 'Movimiento muy fluido, ideal para juegos. Pesa más y tarda el doble en exportar. ' })[expCfg.fps])
    + (off.length && expSrc.fps ? `Tu vídeo va a ${expSrc.fps} fps: ${off.join(' y ')} no añadirían nada.` : '');
  // formato
  const app = expIsApp(), sup = expSup || {};
  $('xpCodecAutoT').textContent = app ? 'Automático' : 'H.264';
  $('xpCodecH264').hidden = !app;
  const noHay = [];
  for (const k of ['hevc', 'av1']) { const r = bk.querySelector(`input[name="xpCodec"][value="${k}"]`), ok = !!sup[k]; r.disabled = !ok; r.parentElement.hidden = !expSup; r.parentElement.title = ok ? '' : 'Tu ordenador no lo admite'; if (expSup && !ok) noHay.push(EXP_CODEC[k][0]); }
  $('xpCodecH').textContent = ({ auto: app ? 'H.264 o H.265, el que vaya mejor en tu ordenador. Se abre en cualquier móvil y red social. ' : 'Máxima compatibilidad: se abre en cualquier móvil, red social y editor. ',
    h264: 'Máxima compatibilidad: se abre en cualquier móvil, red social y editor. ', hevc: 'La misma imagen con un 25 % menos de peso. Algún programa antiguo no lo abre. ',
    av1: 'El que menos pesa, pero tarda bastante más en exportar y no todas las apps lo abren. ' })[expCfg.codec] + (noHay.length ? `${noHay.join(' y ')}: tu ordenador no lo${noHay.length > 1 ? 's' : ''} admite.` : '');
  // calidad
  const br = expBitrate() / 1e6, brT = String(Math.round(br * 10) / 10).replace('.', ',') + ' Mb/s';
  $('xpMbW').hidden = expCfg.q !== 'custom';
  if (document.activeElement !== $('xpMb')) $('xpMb').value = expCfg.mbps;
  $('xpQH').textContent = ({ rec: `${brT}. De sobra para redes: TikTok e Instagram vuelven a comprimir el vídeo al subirlo.`, alta: `${brT}. Para guardar el clip o volver a editarlo después.`,
    max: `${brT}. La mejor imagen; el archivo pesa el doble que con Recomendada.`, custom: 'Megabits por segundo: a más, mejor imagen y más peso. Entre 8 y 45 es lo habitual.' })[expCfg.q];
  $('xpAudH').textContent = ({ 128: 'Suficiente para voz.', 192: 'Buena para voz y música.', 320: 'La máxima.' })[expCfg.audio] + ' AAC estéreo, el que aceptan todas las redes.';
  // peso aproximado: duración × (vídeo + sonido)
  const codec = expCfg.codec === 'h264' ? 'auto' : expCfg.codec, bps = expBitrateFor(codec) + expCfg.audio * 1000, z = expSize();
  const mb = s => s * bps / 8 / 1048576;
  // (es el tope: con poco movimiento el compresor gasta menos de lo que se le deja)
  $('xpSize').textContent = expSrc.dur ? 'Hasta ' + expMb(mb(expSrc.dur)) : 'Hasta ' + expMb(mb(60)) + ' por minuto';
  $('xpSizeL').textContent = expSrc.dur ? `Peso aproximado · clip de ${expSrc.dur >= 60 ? Math.floor(expSrc.dur / 60) + ' min ' + Math.round(expSrc.dur % 60) + ' s' : Math.round(expSrc.dur) + ' s'}` : 'Peso aproximado';
  $('xpSum').textContent = `MP4 · ${z.w} × ${z.h} · ${real} fps · ${app && expCfg.codec === 'auto' ? 'H.264 o H.265' : EXP_CODEC[expCfg.codec][0]} · ${String(Math.round(expBitrateFor(codec) / 1e5) / 10).replace('.', ',')} Mb/s`;
  $('xpGo').disabled = !loaded;
  $('xpGo').title = loaded ? '' : 'Abre primero un clip';
}
let expFrom = null, expBack = null;
function expOpen(from) {
  if (exporting) { toast('Espera a que termine la exportación para cambiar los ajustes'); return; }
  const bk = $('xpBk'); expFrom = from || 'top'; expBack = document.activeElement;
  bk.hidden = false; expSync();
  expSrcRead().then(() => { if (!bk.hidden) expSync(); });
  expSupport().then(() => { if (!bk.hidden) expSync(); });
  $('xpCard').scrollTop = 0; $('xpCard').focus();
}
function expClose() {
  const bk = $('xpBk'); if (bk.hidden) return; bk.hidden = true;
  try { if (expBack && expBack.focus && document.contains(expBack)) expBack.focus(); } catch {} expBack = null;
}
setTimeout(() => {
  const bk = $('xpBk'); if (!bk) return;
  if ($('expCfg')) $('expCfg').onclick = () => expOpen('top');
  if ($('seCfg')) $('seCfg').onclick = () => expOpen('se');
  $('xpX').onclick = $('xpOk').onclick = expClose;
  bk.addEventListener('pointerdown', e => { if (e.target === bk) expClose(); });
  bk.addEventListener('change', e => {
    const r = e.target; if (!r || r.type !== 'radio' || !r.checked) return;
    const k = ({ xpRes: 'res', xpFps: 'fps', xpCodec: 'codec', xpQ: 'q', xpAud: 'audio', xpSpd: 'speed', xpFmt: 'fmt' })[r.name]; if (!k) return;
    expSet(k === 'q' && r.value === 'custom' && expCfg.q !== 'custom' ? { q: 'custom', mbps: expBitrate() / 1e6 } : { [k]: r.value });   // «Personalizada» arranca en lo que había
    if (k === 'q' && r.value === 'custom') { $('xpMb').focus(); $('xpMb').select(); }
  });
  $('xpMb').addEventListener('input', () => { const v = parseFloat(String($('xpMb').value).replace(',', '.')); if (isFinite(v) && v > 0) expSet({ q: 'custom', mbps: v }); });
  $('xpMb').addEventListener('blur', () => { $('xpMb').value = expCfg.mbps; });
  for (const b of bk.querySelectorAll('[data-pre]')) b.onclick = () => expSet(EXP_PRE[b.dataset.pre]());
  $('xpDef').onclick = () => { expSet({ ...EXP_DEF }); toast('Ajustes de exportación como al principio'); };
  $('xpGo').onclick = () => { const b = expFrom === 'se' ? $('seExp') : $('export'); expClose(); if (b && !b.disabled) b.click(); };
  // teclado: Esc cierra, el tabulador no se sale de la ventana y los atajos del editor no actúan mientras está abierta
  bk.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); expClose(); return; }
    if (e.key !== 'Tab') return;
    const f = [...bk.querySelectorAll('button,input,[tabindex="0"]')].filter(x => !x.disabled && x.offsetParent && !(x.type === 'radio' && !x.checked && bk.querySelector(`input[name="${x.name}"]:checked`)));
    if (!f.length) return; const a = f[0], z = f[f.length - 1], cur = document.activeElement;
    if (e.shiftKey && (cur === a || cur === $('xpCard'))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && cur === z) { e.preventDefault(); a.focus(); }
  });
  expSync();
  setTimeout(() => { expSupport().catch(() => {}); }, 2500);
}, 0);
