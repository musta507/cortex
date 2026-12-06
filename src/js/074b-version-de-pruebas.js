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
