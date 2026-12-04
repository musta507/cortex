/* ---------- el logo desde el panel del clip: tus logos para elegir, subir otro o ninguno en este clip ---------- */
// se pinta al momento con la lista que ya se tiene, y luego otra vez si la biblioteca de logos ha cambiado
let seLgLib = null;
async function seLgRender() { seLgPaint(); const l = await lgLib(); if (JSON.stringify(l.map(x => x.src.length + x.name)) !== JSON.stringify((seLgLib || []).map(x => x.src.length + x.name))) { seLgLib = l; seLgPaint(); } }
var seLgPaint = function () {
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
    const use = async () => { if (logo && logo.src !== x.src) await setLogo(x.src); else if (!logo) await setLogo(x.src); if (trk.logo.hide) { trk.logo.hide = false; seLgPaint(); syncTrackUI(); pushHistory(); } seLgRender(); };
    b.onclick = use;
    // lápiz arriba a la derecha (como en las plantillas de título): abre el tamaño, la transparencia, el giro y la esquina
    const w = document.createElement('div'); w.className = 'se-lgi' + (cur === x.src ? ' on' : '');
    const ed = document.createElement('button'); ed.type = 'button'; ed.className = 'se-tted se-lgpen'; ed.textContent = '✏️'; ed.title = 'Editar el logo: tamaño, transparencia, giro y sitio';
    ed.onclick = async e => { e.stopPropagation(); if (cur !== x.src) { await use(); seLgOpen = true; } else seLgOpen = !seLgOpen; seLgPaint(); };
    w.append(b, ed); box.append(w);
  }
  const up = document.createElement('button'); up.type = 'button'; up.className = 'txt'; up.innerHTML = '<span><b>+</b>Subir</span>'; up.title = 'Subir otro logo (PNG con fondo transparente)';
  up.onclick = () => { trk.logo.hide = false; $('logoFile').click(); }; box.append(up);
};
{ let sig = '';
  setInterval(() => { const box = $('seLg'); if (!box || !box.offsetParent) return; const s = (logo ? logo.src.length + ':' + logo.src.slice(-40) : '') + '|' + (trk.logo.hide ? 1 : 0); if (s !== sig) { sig = s; seLgRender().catch(() => {}); } }, 700); }

/* editar el logo desde el panel: tamaño, transparencia, giro y en qué esquina va (también se puede arrastrar en el vídeo) */
let seLgOpen = false;   // los ajustes del logo solo se ven al pulsar el lápiz
function seLgEdit() {
  const box = $('seLg'); if (!box) return; let ed = $('seLgEd');
  if (!ed) {
    ed = document.createElement('div'); ed.id = 'seLgEd'; ed.className = 'se-lged';
    const row = (lab, id, unit) => `<label><span>${lab}</span><input type="range" data-for="${id}" min="${$(id).min}" max="${$(id).max}" step="1"><em data-u="${unit}"></em></label>`;
    ed.innerHTML = row('Tamaño', 'logoSize', ' %') + row('Visible', 'logoOp', ' %') + row('Giro', 'logoRot', '°') +
      '<div class="se-lgpos"><span>Sitio</span><div role="group" aria-label="Esquina del logo">' +
      [['tl', 'Arriba a la izquierda', '↖'], ['tr', 'Arriba a la derecha', '↗'], ['bl', 'Abajo a la izquierda', '↙'], ['br', 'Abajo a la derecha', '↘']].map(([k, t, a]) => `<button type="button" data-c="${k}" title="${t}" aria-label="${t}">${a}</button>`).join('') +
      '</div><small>o arrástralo en el vídeo</small></div>';
    box.after(ed);
    ed.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => { setRange(r.dataset.for, +r.value); seLgEdSync(); }));
    ed.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const bx = boxes && boxes.logo, w = bx ? bx.w : 160, h = bx ? bx.h : 160, m = 60, c = b.dataset.c;
      logoPos.x = c[1] === 'l' ? m + w / 2 : W - m - w / 2; logoPos.y = c[0] === 't' ? 180 + h / 2 : H - 260 - h / 2;
      setRange('logoSize', +$('logoSize').value); pushHistory(); saveLogoCfg(); seLgEdSync();
    });
  }
  ed.hidden = !seLgOpen || !logo || trk.logo.hide; seLgEdSync();
}
function seLgEdSync() {
  const ed = $('seLgEd'); if (!ed) return;
  ed.querySelectorAll('input[type=range]').forEach(r => { const v = $(r.dataset.for).value; if (r.value !== v) r.value = v; const e = r.nextElementSibling, t = v + e.dataset.u; if (e.textContent !== t) e.textContent = t; });
}
{ const p0 = seLgPaint; seLgPaint = function () { p0(); try { seLgEdit(); } catch (e) { console.warn('logo', e); } }; }
setInterval(() => { const ed = $('seLgEd'); if (ed && ed.offsetParent) seLgEdSync(); }, 600);
