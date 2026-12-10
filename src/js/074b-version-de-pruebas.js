/* ---------- versión de pruebas para clippers ----------
   El directo va solo en «Manual»: «Con IA» sale con «Pronto» y no se abre (todo lo de dentro sigue en el código). */
{ const st0 = stMode; stMode = function (m, ...a) { return st0.call(this, m === 'tr' ? 'stage' : m, ...a); }; stMode.full = st0; }   // .full: el de verdad (para las pruebas)
setTimeout(() => {
  const b = $('lvModeTr'); if (!b) return;
  b.classList.add('pronto'); b.title = 'Clipping con IA en directo: próximamente';
  if (!b.querySelector('.hpro')) { const t = document.createElement('em'); t.className = 'hpro'; t.textContent = 'Pronto'; b.append(t); }
  b.onclick = () => toast('El clipping con IA en directo llega pronto. De momento, clipea en «Manual»');
}, 0);

/* lo que no es para el clipper: CapCut, «Editar con IA», carpetas, editor avanzado, mantenimiento.
   Los subtítulos, «Pronto» (los clips salen sin subtítulos). Ajustes: un solo botón para borrar todos los datos. */
try { if (ezPref('stAutoS') !== '0') ezPref('stAutoS', '0'); } catch {}
setTimeout(() => {
  document.body.classList.add('cx-beta');
  const sb = $('seSubsOn'); if (sb) { sb.checked = false; sb.disabled = true; const l = sb.closest('label'); if (l) { l.classList.add('pronto'); const h = l.querySelector('em'); if (h) h.textContent = '· próximamente'; } }
  const tab = document.querySelector('[data-tab="subs"]'); if (tab && !tab.querySelector('.hpro')) { const t = document.createElement('em'); t.className = 'hpro'; t.textContent = 'Pronto'; tab.append(t); tab.classList.add('pronto');
    tab.addEventListener('click', e => { e.stopImmediatePropagation(); e.preventDefault(); toast('Los subtítulos llegan pronto'); }, true); }
  const w = $('setWipe'); if (w) w.onclick = async () => {
    if (!await askOk('Se borran todos tus clips, plantillas, logos y ajustes de este ordenador. No se puede deshacer. Tus claves de la IA se quedan.', { ok: 'Borrar todo', title: 'Borrar todos los datos', danger: true })) return;
    const keep = {}; for (const k of ['cortex-gemini', 'cortex-eleven']) { try { const v = localStorage.getItem(k); if (v != null) keep[k] = v; } catch {} }
    try { const dbs = indexedDB.databases ? await indexedDB.databases() : []; await Promise.all(dbs.map(d => new Promise(r => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; }))); } catch {}
    try { localStorage.clear(); for (const k in keep) localStorage.setItem(k, keep[k]); } catch {}
    try { sessionStorage.clear(); } catch {}
    try { for (const k of await caches.keys()) await caches.delete(k); } catch {}
    try { const d = await navigator.storage.getDirectory(); for await (const n of d.keys()) await d.removeEntry(n, { recursive: true }).catch(() => {}); } catch {}
    toast('Datos borrados'); setTimeout(() => location.reload(), 600);
  };
}, 0);
// la carpeta del grabador solo se pide si aún no hay una (después de «Borrar todos los datos», por ejemplo)
setInterval(() => { const b = $('lvDir'); if (b) b.classList.toggle('cx-need', !liveDir); }, 1500);

/* modo desarrollador (solo para ti): Ctrl + Alt + Mayús + D lo enciende o lo apaga en este ordenador.
   Con él se pueden editar cosas de dentro, como «Cuándo usarla» en las plantillas. */
const cxDev = () => { try { return localStorage.getItem('cortex-dev') === '1'; } catch { return false; } };
const TPL_WHY = {
  horizontal: 'Para clips grabados en horizontal: el vídeo en el centro y el título arriba.',
  horizontal_cam: 'Para cuando solo se ve la cámara del streamer, en horizontal.',
  podcast: 'Para cuando el streamer habla a cámara: su cara en grande y el título arriba.',
  reaccion: 'Para cuando reacciona a algo en pantalla: arriba su cámara y abajo lo que está viendo.',
  dividida: 'Arriba el streamer y abajo una imagen que acompaña lo que dice.',
  duo: 'Para cuando hay dos personas: una arriba y otra abajo.',
  llamada: 'Para llamadas con varias cámaras, como en Discord.',
  varias: 'Para directos con varias cámaras a la vez.',
};
// con el modo desarrollador se ven tus claves de la IA en Ajustes (para el clipper siguen escondidas)
setTimeout(() => document.body.classList.toggle('cx-dev', cxDev()), 0);
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey && e.altKey && e.shiftKey && (e.key === 'D' || e.key === 'd'))) return;
  e.preventDefault(); const on = !cxDev(); try { localStorage.setItem('cortex-dev', on ? '1' : '0'); } catch {}
  document.body.classList.toggle('cx-dev', on);
  toast(on ? 'Modo desarrollador encendido: en Ajustes ya ves tus claves de la IA' : 'Modo desarrollador apagado'); try { tplRender(); } catch {}
});
