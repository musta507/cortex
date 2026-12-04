/* ---------- pantalla para elegir el crudo y los virales ---------- */
function repRender() {
  const useOpen = !repAtHome && loaded && file;
  $('repRawInfo').textContent = repRaw ? `${repRaw.name} · ${(repRaw.size / 1048576).toFixed(0)} MB` : (useOpen ? `Se usará el vídeo abierto: ${file.name}` : 'El directo o vídeo largo original');
  const list = $('repVirList'); list.innerHTML = '';
  repVir.forEach((f, i) => {
    const row = document.createElement('div'); row.className = 'rep-item';
    const s = document.createElement('span'); s.textContent = '🎬 ' + f.name;
    const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Quitar'; x.onclick = () => { repVir.splice(i, 1); repRender(); };
    row.append(s, x); list.append(row);
  });
  $('repVirInfo').textContent = repVir.length ? `${repVir.length} clip${repVir.length > 1 ? 's' : ''} viral${repVir.length > 1 ? 'es' : ''}` : 'Uno o varios clips hechos de ese vídeo';
  $('repGo').disabled = !(repRaw || useOpen) || !repVir.length;
  const all = repCopyAll(); $('repModeAll').checked = all; $('repModeSolo').checked = !all;
  $('repGo').textContent = all ? '🧬 Replicar' : '✂️ Buscar los trozos';
}
for (const id of ['repModeSolo', 'repModeAll']) $(id).onchange = () => { ezPref('repCopia', $('repModeAll').checked ? '1' : '0'); repRender(); };
// la misma tarjeta sirve en el editor (desde «Nuevo clip») y como sección del menú, con el menú lateral a la vista
let repAtHome = false; const repSpot = { p: null, n: null };
function repPlace(home) {
  const c = $('ezRep'); if (!repSpot.p) { repSpot.p = c.parentNode; repSpot.n = c.nextSibling; }
  repAtHome = home;
  if (home) { $('repHomeBox').append(c); c.hidden = false; c.classList.add('at-home'); }
  else if (c.parentNode !== repSpot.p) { repSpot.p.insertBefore(c, repSpot.n); c.classList.remove('at-home'); }
}
function repOpen() { repPlace(false); repRaw = null; repVir = []; ezShow('rep'); repRender(); }
function repHome() { if (!repAtHome) { repRaw = null; repVir = []; } repPlace(true); repRender(); }
// varios enlaces a la vez: separados por espacios, comas o saltos de línea (o pegados uno detrás de otro), se descargan uno tras otro
function repUrls(t) { return [...new Set((String(t || '').match(/https?:\/\/.+?(?=https?:\/\/|[\s,;]|$)/g) || []).map(u => u.trim()).filter(u => /^https?:\/\/\S+\.\S+/.test(u)))]; }
async function repLink(which) {
  const inp = $(which === 'raw' ? 'repRawUrl' : 'repVirUrl'), info = $(which === 'raw' ? 'repRawInfo' : 'repVirInfo');
  let urls = repUrls(inp.value);
  if (!urls.length) { toast('Pega primero el enlace'); inp.focus(); return; }
  if (which === 'raw') urls = urls.slice(0, 1);
  const btn = $(which === 'raw' ? 'repRawGo' : 'repVirGo'); btn.disabled = true;
  const fail = []; let ok = 0;
  try {
    for (let i = 0; i < urls.length; i++) {
      const pre = urls.length > 1 ? `${i + 1} de ${urls.length} · ` : '';
      inp.value = urls.slice(i).join(' ');
      try {
        const r = await grabFetch(urls[i], null, null, m => info.textContent = pre + m);
        if (which === 'raw') repRaw = r.file; else repVir.push(r.file);
        ok++; repRender();
        if (urls.length === 1) toast('Descargado: ' + (r.title || r.file.name));
      } catch (e) { fail.push(urls[i]); if (e.auth) { toast(e.message); break; } if (urls.length === 1) toast(/^no se pudo descargar/i.test(e.message) ? e.message : 'No se pudo descargar: ' + e.message); else console.warn('replicar', urls[i], e); }
    }
    inp.value = fail.join(' ');
    if (urls.length > 1) toast(fail.length ? `Descargados ${ok} de ${urls.length}. Los que fallaron se quedan en el recuadro para reintentar.` : `Descargados los ${ok} clips`);
  } finally { btn.disabled = false; repRender(); }
}
$('ezRepBtn').onclick = ev => { ev.stopPropagation(); repOpen(); };
$('repRawPick').onclick = () => { const i = $('repRawFile'); i.value = ''; i.click(); };
$('repRawFile').onchange = () => { const f = $('repRawFile').files[0]; if (f) { repRaw = f; repRender(); } };
$('repVirPick').onclick = () => { const i = $('repVirFile'); i.value = ''; i.onchange = () => { repVir.push(...i.files); repRender(); }; i.click(); };
$('repRawGo').onclick = () => repLink('raw');
$('repVirGo').onclick = () => repLink('vir');
for (const [i, w] of [['repRawUrl', 'raw'], ['repVirUrl', 'vir']]) $(i).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); repLink(w); } });
$('repBack').onclick = () => { if (repAtHome) { setHomeSec('inicio'); return; } ezShow(loaded ? 'edit' : 'insert'); };
$('repGo').onclick = async () => {
  if ($('repGo').disabled) return;
  const raw = repRaw, vir = repVir.slice();
  if (repAtHome) { repPlace(false); await newClip(); repRaw = null; repVir = []; }   // ahora sí se abre el editor, con el trabajo ya en marcha
  repStart(raw, vir);
};
for (const [zone, which] of [['repRawZone', 'raw'], ['repVirZone', 'vir']]) {
  const z = $(zone);
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); });
  z.addEventListener('dragleave', () => z.classList.remove('over'));
  z.addEventListener('drop', e => {
    e.preventDefault(); z.classList.remove('over');
    const fs = [...e.dataTransfer.files].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name));
    if (!fs.length) return;
    if (which === 'raw') repRaw = fs[0]; else repVir.push(...fs);
    repRender();
  });
}

