/* ---------- «En directo» en la web ----------
   En la web el directo funciona igual que en el PC: el grabador corre en TU ordenador y Cortex lee lo que graba en una carpeta.
   Aquí se enseña lo que hace falta (Chrome o Edge en un PC, la carpeta y el .bat) mientras no esté todo listo,
   y el botón para elegir la carpeta o, si ya estaba elegida, volver a darle permiso (el navegador lo pide cada vez que abres la web). */
let lsWebBusy = false;
async function lsWebSync() {
  if (typeof CORTEX_PROXY === 'undefined' || !CORTEX_PROXY || !$('lsWeb')) return;
  if (CX_CLIENTE) { $('lsWeb').hidden = true; $('lsWebNo').hidden = true; return; }   // en la app no hay nada que preparar: el grabador viene dentro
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
    else { b.textContent = '📁 Cambiar de carpeta'; st.textContent = lsPyMsg || `Carpeta «${d.name}» puesta. Falta abrir «Grabador Cortex.bat» en ella.`; b.dataset.k = 'pick'; }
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

/* el grabador con Python dentro: al elegir la carpeta, la web deja en ella «python-windows.zip» (unos 150 MB, una sola vez).
   El .bat lo descomprime la primera vez y lo usa: quien entra en la web no tiene que instalar Python ni nada más. */
let lsPyMsg = '', lsPyBusy = false;
async function lsWebPy(d) {
  if (typeof CORTEX_PROXY === 'undefined' || !CORTEX_PROXY || !d || lsPyBusy || CX_CLIENTE) return;   // (la app ya trae su Python)
  const has = async (n, dir) => { try { await (dir ? d.getDirectoryHandle(n) : d.getFileHandle(n)); return true; } catch { return false; } };
  if (await has('python', true) || await has('python-windows.zip')) return;
  lsPyBusy = true; const say = t => { lsPyMsg = t; if ($('lsWebSt')) $('lsWebSt').textContent = t; };
  try {
    const r = await fetch('/descargas/python-windows.zip'); if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
    const tot = +r.headers.get('Content-Length') || 0; let got = 0, last = 0;
    const fh = await d.getFileHandle('python-windows.zip.descargando', { create: true }), w = await fh.createWritable();
    const prog = new TransformStream({ transform(ch, c) { got += ch.byteLength; const now = Date.now(); if (now - last > 400) { last = now; say(`Preparando el grabador: ${tot ? Math.round(got / tot * 100) + ' %' : Math.round(got / 1e6) + ' MB'}… no cierres esta pestaña`); } c.enqueue(ch); } });
    await r.body.pipeThrough(prog).pipeTo(w);
    if (tot && got !== tot) throw new Error('incompleto');
    // ya entero: se le pone su nombre (si el navegador no sabe renombrar, se copia)
    try { await fh.move('python-windows.zip'); }
    catch { const f = await fh.getFile(), o = await (await d.getFileHandle('python-windows.zip', { create: true })).createWritable(); await f.stream().pipeTo(o); try { await d.removeEntry('python-windows.zip.descargando'); } catch {} }
    say(''); toast('Grabador listo: abre «Grabador Cortex.bat» en tu carpeta con doble clic');
  } catch (e) {
    console.warn('python-windows', e); try { await d.removeEntry('python-windows.zip.descargando'); } catch {}
    say('No se pudo bajar todo el grabador (' + (e.message || e) + '). Vuelve a pulsar «Cambiar de carpeta» y elige la misma para reintentarlo.');
  } finally { lsPyBusy = false; }
}
{ const w0 = writeGrabadorFiles; writeGrabadorFiles = async function () { const r = await w0.apply(this, arguments); try { const d = await getLiveDir(false); if (d) lsWebPy(d); } catch {} return r; }; }

/* ---------- la app de Cortex para Windows (la de los clientes) ----------
   La app trae el grabador dentro y lo arranca ella sola en una carpeta fija del ordenador. Aquí no se elige nada:
   la app le entrega esa carpeta a la página (la «suelta» encima, como si la arrastraras tú) y le da el permiso para escribir en ella.
   Si algo de eso fallara, queda lo de siempre: el botón «Elegir la carpeta». */
let cxDirWait = null, cxDirBusy = null, cxDirAt = 0, cxDirFails = 0;
for (const ev of ['dragenter', 'dragover', 'drop']) addEventListener(ev, e => {
  if (!cxDirWait) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.type !== 'drop') return;
  const done = cxDirWait; cxDirWait = null;
  (async () => { try { const it = [...(e.dataTransfer.items || [])].find(x => x.kind === 'file'); const h = it && it.getAsFileSystemHandle ? await it.getAsFileSystemHandle() : null; done(h && h.kind === 'directory' ? h : null); } catch (err) { console.warn('carpeta de la app', err); done(null); } })();
}, true);
window.cxCarpetaPermiso = async () => { try { return liveDir ? await liveDir.requestPermission({ mode: 'readwrite' }) : 'sin carpeta'; } catch (e) { return 'error: ' + (e && e.message); } };
function cxAppDir() {
  if (!CX_CLIENTE || !window.cortexApp.carpeta) return Promise.resolve(null);
  if (cxDirBusy) return cxDirBusy;
  if (cxDirFails >= 6 || Date.now() - cxDirAt < 8000) return Promise.resolve(null);   // si no sale, no se insiste sin parar
  cxDirAt = Date.now();
  return cxDirBusy = (async () => {
    try {
      let h = liveDir;
      if (!h) {
        const got = new Promise(res => { cxDirWait = res; setTimeout(() => { if (cxDirWait === res) { cxDirWait = null; res(null); } }, 5000); });
        const r = await Promise.race([window.cortexApp.carpeta(), new Promise(res => setTimeout(() => res({ ok: false, error: 'la app no contesta' }), 9000))]); if (!r || !r.ok) { if (cxDirWait) { cxDirWait(null); cxDirWait = null; } throw new Error((r && r.error) || 'la app no ha dado la carpeta'); }
        h = await got; if (!h) throw new Error('la carpeta no ha llegado');
        liveDir = h; ldg('carpeta de la app: «' + h.name + '»');
      }
      let p = await h.queryPermission({ mode: 'readwrite' });
      if (p !== 'granted') p = await Promise.race([window.cortexApp.permiso(), new Promise(res => setTimeout(() => res('la app no contesta'), 9000))]);
      if (p !== 'granted') throw new Error('sin permiso (' + p + ')');
      try { await kv.set('grabDir', h); } catch {}
      cxDirFails = 0; cxDirAt = 0;
      if (!cxAppDir.puesto) { cxAppDir.puesto = true; try { await writeGrabadorFiles(); await writeLiveConfig(); } catch (e) { console.warn(e); } }
      return h;
    } catch (e) { cxDirFails++; ldg('carpeta de la app: ' + (e.message || e)); console.warn('carpeta de la app', e); return null; }
    finally { cxDirBusy = null; }
  })();
}
if (CX_CLIENTE) {
  // si la app estaba minimizada o tapada puede no haber llegado la carpeta: al volver a ella se intenta otra vez
  for (const ev of ['focus', 'pointerdown']) addEventListener(ev, () => { if (!liveDir || cxDirFails) { cxDirFails = 0; cxDirAt = 0; } }, true);
  const g0 = getLiveDir; getLiveDir = async function (ask) { let d = await g0(ask); if (!d) { if (await cxAppDir()) d = await g0(false); } return d; };
  const p0 = pickLiveDir; pickLiveDir = async function (change) { const d = await getLiveDir(false); return d || p0(change); };
  setTimeout(() => getLiveDir(false).then(d => { if (d) { try { lsRender(true); } catch {} } }), 300);
}
