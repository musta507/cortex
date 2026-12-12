/* ---------- al entrar en «En directo»: pantalla de carga hasta que todo está listo ----------
   Antes se veía la página a medio hacer (canales vacíos, avisos de «no hay directo», el vídeo en negro) y luego se recolocaba.
   Ahora sale una pantalla de carga encima; se va con un fundido cuando ya se han leído los directos
   y el vídeo ha empezado (o como mucho a los 4 s, para no dejarte esperando si el vídeo tarda). */
let lvLoadT = 0, lvLoadStep = 0;
function lvLoadEl() {
  let o = $('lvLoad'); if (o) return o;
  o = document.createElement('div'); o.id = 'lvLoad'; o.hidden = true; o.setAttribute('role', 'status'); o.setAttribute('aria-live', 'polite');
  o.innerHTML = '<div class="lvl-in"><span class="lvl-sp" aria-hidden="true"></span><b>Cargando el directo…</b><small>Buscando tus canales</small></div>';
  document.body.append(o); return o;
}
function lvLoadOn(what) {
  const o = lvLoadEl(); clearTimeout(lvLoadT); lvLoadStep = 1;
  o.classList.remove('out'); o.hidden = false; o.querySelector('b').textContent = (what || 'Cargando el directo') + '…'; o.querySelector('small').textContent = what ? 'Leyendo la grabación' : 'Buscando tus canales';
  lvLoadT = setTimeout(lvLoadOff, 6000);   // por si algo se queda colgado: nunca más de 6 s
}
function lvLoadOff() {
  const o = $('lvLoad'); lvLoadStep = 0; clearTimeout(lvLoadT); if (!o || o.hidden) return;
  o.classList.add('out'); setTimeout(() => { if (!lvLoadStep) o.hidden = true; }, 260);
}
// la primera lectura ya ha terminado: se espera un poco a que arranque el vídeo y se quita
function lvLoadDone() {
  if (lvLoadStep !== 1) return; lvLoadStep = 2;
  const o = $('lvLoad'); if (o) o.querySelector('small').textContent = 'Conectando con el vídeo';
  const v = $('lvMiniV'), mini = $('lvMini'), t0 = Date.now();
  const ok = () => !mini || mini.hidden || (v && !v.hidden && v.readyState >= 2) || ($('lvMiniF') && !$('lvMiniF').hidden && Date.now() - t0 > 1200);
  const chk = () => { if (lvLoadStep !== 2) return; if (ok() || Date.now() - t0 > 4000) requestAnimationFrame(() => requestAnimationFrame(lvLoadOff)); else setTimeout(chk, 120); };
  chk();
}
