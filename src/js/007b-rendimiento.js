/* ---------- rendimiento ----------
   Lo que decide cuánta fuerza gasta el editor mientras editas (la exportación NO se toca: sale siempre igual).
   Ajustes → Rendimiento: «Automático» (baja la vista previa sola si el ordenador va justo), «Alto» (todo al máximo) y «Bajo» (lo más ligero).
   - la vista previa se pinta como mucho 30 veces por segundo al reproducir (24 en bajo, 60 en alto)
   - con el editor abierto encima del directo, el directo baja a 720p (360p en ligero; sigue sonando), su gráfica y su chat van más despacio,
     y lo que solo era «por adelantar» (buscar caras por si acaso) no se hace
   - la copia ligera para arrastrar la línea solo cubre el trozo del clip (no los márgenes) y lleva menos fotogramas */
const PERF = { slow: false, bad: 0, n: 0, lastT: 0, okRuns: 0, cap: null, capHls: null, for: null };
const perfMode = () => { try { const m = localStorage.getItem('cortex-perf'); return m === 'alto' || m === 'bajo' ? m : 'auto'; } catch { return 'auto'; } };
const perfHigh = () => perfMode() === 'alto';
const perfLow = () => { const m = perfMode(); return m === 'bajo' || (m === 'auto' && PERF.slow); };
// ¿el panel del clip está abierto encima de la página del directo? (con clip o preparándolo; «vacío» no cuenta)
const edOnLive = () => { try { const e = $('stEd'); return !!(e && !e.hidden) && !$('livePage').hidden && stPend !== 'prep'; } catch { return false; } };
// cuántas veces por segundo se pinta la vista previa al reproducir
const pvFps = () => perfHigh() ? 60 : perfLow() ? 24 : 30;
// automático: si al reproducir uno de cada cuatro fotogramas de pantalla llega tarde (menos de ~18 por segundo), se pasa a ligero hasta el clip siguiente
function perfTick(now, playing) {
  if (PERF.for !== file) { PERF.for = file; PERF.slow = false; PERF.bad = PERF.n = 0; }
  const d = now - PERF.lastT; PERF.lastT = now;
  if (!playing || exporting || document.hidden || d > 1000) { PERF.bad = PERF.n = 0; return; }
  PERF.n++; if (d > 55) PERF.bad++;
  if (PERF.n >= 90) { if (PERF.bad / PERF.n > 0.25 && !PERF.slow && perfMode() === 'auto') { PERF.slow = true; try { tmNote('rendimiento: vista previa ligera (el ordenador iba justo)', 0); } catch {} } PERF.bad = PERF.n = 0; }
}
// el directo, a poca resolución mientras editas encima (se sigue oyendo igual); al cerrar el editor vuelve a su calidad
function lvEditCap() {
  try {
    const h = typeof lvHls !== 'undefined' ? lvHls : null;
    if (!h || !h.levels || h.levels.length < 2) { PERF.cap = null; PERF.capHls = h; return null; }
    if (PERF.capHls !== h) { PERF.capHls = h; PERF.cap = null; }
    let want = null;
    if (edOnLive() && !perfHigh()) { const top = perfLow() ? 360 : 720; want = 0; h.levels.forEach((l, i) => { if ((l.height || 0) <= top && (l.height || 0) >= (h.levels[want].height || 0)) want = i; }); if ((h.levels[want].height || 0) > top) { want = 0; h.levels.forEach((l, i) => { if ((l.height || 1e9) < (h.levels[want].height || 1e9)) want = i; }); } }
    if (want !== PERF.cap) { PERF.cap = want; h.nextLevel = want == null ? -1 : want; }
    return want;
  } catch (e) { return null; }
}
setInterval(() => { if (typeof lvHls !== 'undefined' && (lvHls || PERF.cap != null)) lvEditCap(); }, 700);   // sin directo abierto no hay nada que mirar
/* ---------- efectos de la interfaz (toda la web, no solo el editor) ----------
   Lo caro de pintar depende del mismo ajuste:
   - «Alto» (html.fx-alto): vuelve el efecto cristal, las animaciones de adorno y las sombras animadas
   - «Automático»: sin nada de eso (se ve prácticamente igual y va mucho más suelto)
   - «Bajo», o «Automático» con el ordenador justo (html.fx-bajo): además, sin animaciones de entrada ni transiciones
   «Ordenador justo» = la vista previa del editor iba a tirones (PERF.slow) o, al abrir secciones, la pantalla tardó dos veces en moverse */
const PERF_UI = { low: false, bad: 0, probing: false };
try { if ((navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2) PERF_UI.low = true; } catch {}
const perfFxLow = () => { const m = perfMode(); return m === 'bajo' || (m === 'auto' && (PERF.slow || PERF_UI.low)); };
function perfFx() {
  try { const c = document.documentElement.classList, a = perfHigh(), b = perfFxLow(); if (c.contains('fx-alto') !== a) c.toggle('fx-alto', a); if (c.contains('fx-bajo') !== b) c.toggle('fx-bajo', b); } catch {}
}
perfFx(); setInterval(perfFx, 2000);
addEventListener('storage', e => { if (e.key === 'cortex-perf') perfFx(); });
// tras abrir una sección o una pantalla: ¿cuánto tardan los fotogramas siguientes? Si dos veces van a menos de ~20 por segundo, se pasa a ligero (solo en «Automático»)
function perfUiProbe() {
  if (PERF_UI.probing || PERF_UI.low || perfMode() !== 'auto' || document.hidden) return; PERF_UI.probing = true;
  let n = 0, t0 = 0, last = 0, worst = 0;
  const f = t => { if (document.hidden) { PERF_UI.probing = false; return; } if (!t0) t0 = t; else worst = Math.max(worst, t - last); last = t;
    if (++n < 14) { requestAnimationFrame(f); return; }
    PERF_UI.probing = false; const avg = (t - t0) / (n - 1);
    if (avg > 50 || worst > 400) { if (++PERF_UI.bad >= 2) { PERF_UI.low = true; perfFx(); try { tmNote('rendimiento: interfaz ligera (el ordenador iba justo)', 0); } catch {} } } else if (PERF_UI.bad > 0 && avg < 25) PERF_UI.bad--;
  };
  requestAnimationFrame(f);
}
// Ajustes → Rendimiento
setTimeout(() => {
  try {
    const sec = document.querySelector('.hsec[data-sec="ajustes"]'); if (!sec || $('setPerf')) return;
    const c = document.createElement('div'); c.className = 'agent set-card'; c.id = 'setPerf';
    c.innerHTML = '<div class="agent-h"><strong>Rendimiento</strong><span class="hint">Cuánta fuerza gasta Cortex: la vista previa del editor y los efectos de la web (cristal, animaciones y sombras). El vídeo exportado sale siempre con la misma calidad.</span></div>'
      + '<label class="f">Vista previa del editor<select id="setPerfSel"><option value="auto">Automático (recomendado): fluido, y baja solo si el ordenador va justo</option><option value="alto">Alto: todo al máximo, con el efecto cristal</option><option value="bajo">Bajo: lo más ligero posible, sin animaciones</option></select></label>';
    sec.append(c);
    const s = $('setPerfSel'); s.value = perfMode();
    s.onchange = () => { try { localStorage.setItem('cortex-perf', s.value); } catch {} PERF.slow = false; PERF_UI.low = false; PERF_UI.bad = 0; perfFx(); PVQ.fitAt = 0; try { toast('Rendimiento: ' + ({ auto: 'automático', alto: 'alto', bajo: 'bajo' })[s.value]); } catch {} };
  } catch (e) { console.warn('ajuste de rendimiento', e); }
}, 0);
