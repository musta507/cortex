/* ---------- vista previa ágil ----------
   Mientras mueves algo (arrastrar la línea blanca, mover o acercar el vídeo, el título, un texto, recortar un trozo, un deslizador)
   la vista previa se pinta más pequeña y sin lo caro, para que el ratón nunca vaya a tirones; al soltar (0,16 s después) se pinta
   un fotograma a calidad completa. Al reproducir se pinta al tamaño al que de verdad se ve en la pantalla (nunca menos de la mitad).
   Al exportar NO se toca nada: el lienzo vuelve a 1080×1920 antes del primer fotograma.
   Se apaga entero con window.__off = 'agil'. */
const PVQ = { q: 1, k: 1, lite: false, hot: 0, moving: false, seq: 0, lvl: 0.5, slow: 0, lastT: 0, fit: 1, fitAt: 0, sig: '', sigAt: 0 };
const PV_HOLD = 160;   // ms que sigue en modo ágil después del último movimiento
const pvOff = () => typeof isOff === 'function' && isOff('agil');
const pvTouch = () => { PVQ.hot = performance.now(); };
// ¿el editor de detrás está tapado? (panel del clip a pantalla completa o la portada): lo que solo sirve para él se queda quieto
// (el editor avanzado ya no existe: con el panel del clip abierto —a pantalla completa o al lado del directo—, o con el directo delante, el editor de detrás no se ve)
// ¿nadie ve la vista previa? (estás en el inicio, o en el directo sin el panel del clip): entonces no se repinta con cada tecla, clic o rueda
const pvUnseen = () => { try { if (document.hidden) return true; const e = $('stEd'); if (e && !e.hidden) return false; return !$('home').hidden || !$('livePage').hidden; } catch { return false; } };
const edCovered = () => { try { const e = $('stEd'); return !!(e && !e.hidden) || !$('home').hidden || !$('livePage').hidden; } catch { return false; } };
const MT_HOT = { seek: 1, trim: 1, bound: 1, cap: 1, mpart: 1, move: 1 };
// ¿se está arrastrando algo que cambia lo que se ve?
function pvDragging() {
  try { return !!(drag || cropDrag || tlDrag || rewT || (MT.drag && MT_HOT[MT.drag.type])); } catch { return false; }
}
// ¿hay movimiento ahora mismo? (lo usan las tareas de fondo para apartarse)
let pvBg = 0;
const pvBusy = () => PVQ.moving || performance.now() - PVQ.hot < 400 || performance.now() - pvBg < 400;
// lo que está «de adorno» detrás (miniaturas, copia ligera…) espera mientras mueves algo, y va más despacio mientras se reproduce
async function pvCalm() {
  // (antes, al reproducir solo «iban más despacio»: seguían descodificando vídeo a la vez que el clip sonaba y la imagen iba a tirones; ahora esperan a que pares, como mucho 2 min)
  const play = () => { try { return !vid.paused && !vid.ended && !exporting; } catch { return false; } };
  for (let i = 0; i < 1000 && (pvBusy() || play()); i++) await new Promise(r => setTimeout(r, 120));
}
// tamaño al que se ve la vista previa de verdad (se mira dos veces por segundo, no en cada fotograma)
function pvFit(now) {
  if (now - PVQ.fitAt < 500) return PVQ.fit;
  PVQ.fitAt = now;
  try {
    const ed = $('stEd'), el = ed && !ed.hidden ? $('seCv') : cv, w = el.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    const low = perfLow();   // en ligero: justo al tamaño de pantalla y hasta 3/8
    PVQ.fit = w > 0 ? Math.max(low ? 0.375 : 0.5, Math.min(1, Math.ceil(w * (low ? 1 : 1.15) / W * 8) / 8)) : 1;
  } catch { PVQ.fit = 1; }
  return PVQ.fit;
}
// a qué tamaño toca pintar ahora (1 = completo)
function pvWant(now, inter, playing) {
  if (exporting || !loaded || pvOff()) return 1;
  if (inter) return Math.min(PVQ.lvl, pvFit(now));
  if (playing) return pvFit(now);
  return 1;
}
function pvApply(q) {
  if (q === PVQ.q) return false;
  PVQ.q = q; cv.width = Math.round(W * q); cv.height = Math.round(H * q);
  return true;
}
// calidad completa ya (antes de exportar o de sacar una miniatura)
function pvFull() {
  PVQ.hot = 0; PVQ.moving = false;
  if (PVQ.q === 1) return;
  pvApply(1);
  try { if (!exporting) { draw(vid.currentTime || 0, false); PVQ.seq++; } } catch {}
}
// si aun a la mitad va lento, se baja un escalón más; cuando sobra, vuelve
function pvAdapt(now, inter) {
  const d = now - PVQ.lastT; PVQ.lastT = now;
  if (!inter || d > 400) { PVQ.slow = 0; return; }
  PVQ.slow = d > 30 ? Math.min(12, PVQ.slow + 1) : Math.max(-12, PVQ.slow - 1);
  if (PVQ.slow >= 6 && PVQ.lvl > 0.375) { PVQ.lvl = 0.375; PVQ.slow = 0; }
  else if (PVQ.slow <= -12 && PVQ.lvl < 0.5) { PVQ.lvl = 0.5; PVQ.slow = 0; }
}
// ¿ha cambiado algo de lo que se ve, sin que nadie avisara? (lo que pone la IA al terminar, una imagen que acaba de cargar…)
// Antes se repintaba todo cada 0,4 s «por si acaso»; ahora cada 0,4 s solo se mira esta firma, y se repinta si es distinta (o cada 2 s)
function pvSig() {
  try {
    let n = 0; for (const c of captions) n += c.words.length;
    const c0 = captions[0], cN = captions[captions.length - 1];
    return [JSON.stringify(S0()), JSON.stringify(pos), titleStyle, boxMode, titleHL.size, layoutMode, imgPos, cropMode ? 1 : 0, selected, hover, captions.length, n, c0 ? c0.start + ':' + c0.end : '', cN ? cN.end : '',
      texts.length ? JSON.stringify(texts) : '', logo ? logo.img.src.length + ':' + (logo.img.complete ? 1 : 0) + ':' + logoPos.x + ':' + logoPos.y + ':' + logoAuto.dy : '', img ? (img.naturalWidth || img.videoWidth || 0) + ':' + imgOff.x + ':' + imgOff.y : '',
      JSON.stringify(trk), JSON.stringify(crops), clipMeta.scenes ? JSON.stringify(clipMeta.scenes) : '', clipMeta.cam ? JSON.stringify(clipMeta.cam) : '', clipMeta.track ? (clipMeta.track.on ? 1 : 0) + ':' + (clipMeta.track.p ? clipMeta.track.p.length : 0) : '',
      clipMeta.imgPrompt || '', zones.length, segs.length, pseg, loaded ? 1 : 0, vid.readyState, vid.currentTime, cv.offsetWidth, document.fonts ? document.fonts.size + ':' + document.fonts.status : ''].join('|');
  } catch { return String(Math.random()); }
}
function pvChanged(now) {
  if (now - PVQ.sigAt < 400) return false;
  PVQ.sigAt = now; const s = pvSig();
  if (s === PVQ.sig) return false;
  PVQ.sig = s; return true;
}
{
  const opt = { capture: true, passive: true };
  // la rueda sobre la vista previa y los deslizadores también cuentan como «mover»
  document.addEventListener('wheel', e => { const t = e.target; if (t === cv || (t && t.id === 'seCv')) pvTouch(); }, opt);
  document.addEventListener('input', e => { const t = e.target; if (t && t.type === 'range') pvTouch(); }, opt);
  // un clic o una tecla fuera de la vista previa (por ejemplo «Exportar»): calidad completa antes de que pase nada más
  const full = e => { if (PVQ.q === 1 && !PVQ.hot) return; const t = e.target; if (t && t.tagName === 'CANVAS') return; if (e.type === 'keydown' && !(e.ctrlKey || e.metaKey || e.key === 'Enter')) return; try { if (vid.paused && !pvDragging()) pvFull(); } catch {} };
  document.addEventListener('pointerdown', full, true); document.addEventListener('keydown', full, true);
}
