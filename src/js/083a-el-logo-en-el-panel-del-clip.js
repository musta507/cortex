/* ---------- el logo desde el panel del clip: tus logos para elegir, subir otro o ninguno en este clip ---------- */
// se pinta al momento con la lista que ya se tiene, y luego otra vez si la biblioteca de logos ha cambiado
let seLgLib = null;
async function seLgRender() { seLgPaint(); const l = await lgLib(); if (JSON.stringify(l.map(x => x.src.length + x.name)) !== JSON.stringify((seLgLib || []).map(x => x.src.length + x.name))) { seLgLib = l; seLgPaint(); } }
function seLgPaint() {
  const box = $('seLg'); if (!box) return;
  const lib = (seLgLib || []).slice(), cur = logo && !trk.logo.hide ? logo.src : '';
  if (logo && !lib.some(x => x.src === logo.src)) lib.unshift({ src: logo.src, name: 'Tu logo' });
  box.innerHTML = '';
  const off = document.createElement('button'); off.type = 'button'; off.className = 'txt' + (!cur ? ' on' : ''); off.innerHTML = '<span><b>⊘</b>Ninguno</span>'; off.title = 'Este clip sin logo';
  off.setAttribute('aria-pressed', !cur ? 'true' : 'false');
  off.onclick = () => { if (!logo || trk.logo.hide) return; trk.logo.hide = true; seLgPaint(); syncTrackUI(); pushHistory(); };
  box.append(off);
  for (const x of lib.slice(0, 12)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cur === x.src ? 'on' : ''; b.title = x.name || 'Logo'; b.setAttribute('aria-pressed', cur === x.src ? 'true' : 'false');
    const im = document.createElement('img'); im.src = x.src; im.alt = x.name || 'Logo'; b.append(im);
    b.onclick = async () => { if (logo && logo.src !== x.src) await setLogo(x.src); else if (!logo) await setLogo(x.src); if (trk.logo.hide) { trk.logo.hide = false; seLgPaint(); syncTrackUI(); pushHistory(); } seLgRender(); };
    box.append(b);
  }
  const up = document.createElement('button'); up.type = 'button'; up.className = 'txt'; up.innerHTML = '<span><b>+</b>Subir</span>'; up.title = 'Subir otro logo (PNG con fondo transparente)';
  up.onclick = () => { trk.logo.hide = false; $('logoFile').click(); }; box.append(up);
}
{ let sig = '';
  setInterval(() => { const box = $('seLg'); if (!box || !box.offsetParent) return; const s = (logo ? logo.src.length + ':' + logo.src.slice(-40) : '') + '|' + (trk.logo.hide ? 1 : 0); if (s !== sig) { sig = s; seLgRender().catch(() => {}); } }, 700); }
