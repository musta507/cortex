/* ---------- «En directo» en la web ----------
   En la web el directo funciona igual que en el PC: el grabador corre en TU ordenador y Cortex lee lo que graba en una carpeta.
   Aquí se enseña lo que hace falta (Chrome o Edge en un PC, Python, la carpeta y el .bat) mientras no esté todo listo,
   y el botón para elegir la carpeta o, si ya estaba elegida, volver a darle permiso (el navegador lo pide cada vez que abres la web). */
let lsWebBusy = false;
async function lsWebSync() {
  if (typeof CORTEX_PROXY === 'undefined' || !CORTEX_PROXY || !$('lsWeb')) return;
  const sec = document.querySelector('.hsec[data-sec="directo"]'); if (!sec || sec.hidden || lsWebBusy) return;
  lsWebBusy = true;
  try {
    const can = !!window.showDirectoryPicker && !esTactil();
    $('lsWebNo').hidden = can; if (!can) { $('lsWeb').hidden = true; $('ls').hidden = true; return; }
    $('ls').hidden = false;
    let saved = liveDir; if (!saved) { try { saved = await kv.get('grabDir'); } catch {} }
    const d = await getLiveDir(false);
    let alive = false;
    if (d) { try { const kd = await d.getDirectoryHandle('kick', { create: true }); const v = JSON.parse((await rtext(kd, 'vivo.json')) || 'null'); alive = !!v && Date.now() / 1000 - v.t < 15; } catch {} }
    $('lsWeb').hidden = alive;
    const b = $('lsWebDir'), st = $('lsWebSt');
    if (!d && saved && saved.name) { b.textContent = `📁 Dar permiso a «${saved.name}»`; st.textContent = 'El navegador pide permiso cada vez que abres la web.'; b.dataset.k = 'perm'; }
    else if (!d) { b.textContent = '📁 Elegir la carpeta'; st.textContent = ''; b.dataset.k = 'pick'; }
    else { b.textContent = '📁 Cambiar de carpeta'; st.textContent = `Carpeta «${d.name}» puesta. Falta abrir «Grabador Cortex.bat» en ella.`; b.dataset.k = 'pick'; }
  } finally { lsWebBusy = false; }
}
setTimeout(() => {
  if (!$('lsWebDir')) return;
  $('lsWebDir').onclick = async () => {
    if ($('lsWebDir').dataset.k === 'perm') { const d = await getLiveDir(true); if (d) { try { await writeGrabadorFiles(); await writeLiveConfig(); } catch {} toast('Carpeta lista. Si el grabador no está abierto, abre «Grabador Cortex.bat»'); } }
    else await pickLiveDir(true);
    lsWebSync(); try { lsRender(true); } catch {}
  };
  setInterval(lsWebSync, 2000); lsWebSync();
}, 0);
