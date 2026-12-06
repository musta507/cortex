/* ---------- exportar en vertical, en horizontal o los dos a la vez ----------
   El horizontal es el vídeo entero (16:9, con bandas negras si el original no lo es), los mismos cortes y el mismo sonido,
   y solo el logo: sin título ni subtítulos. El logo va al mismo sitio relativo que en el vertical y con el mismo tamaño.
   «Los dos»: primero el vertical y después el horizontal; se descargan los dos. */
function drawHz(t, src) {
  const { w: EW, h: EH } = expSize();
  if (!hzC || hzC.c.width !== EW || hzC.c.height !== EH) { const c = new OffscreenCanvas(EW, EH), x = c.getContext('2d', { alpha: false }); hzC = { c, x }; }
  const g = hzC.x, v = src || vid; g.fillStyle = '#000'; g.fillRect(0, 0, EW, EH);
  const sw = v.displayWidth || v.videoWidth || v.width || EW, sh = v.displayHeight || v.videoHeight || v.height || EH;
  const k = Math.min(EW / sw, EH / sh), dw = sw * k, dh = sh * k;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  try { g.drawImage(v, (EW - dw) / 2, (EH - dh) / 2, dw, dh); } catch {}
  if (logo && !trk.logo.hide && logo.img.naturalWidth) {
    const s = S(), sc = EH / W, lw = W * s.logoSize * sc, lh = lw * logo.img.naturalHeight / logo.img.naturalWidth;
    const cx = Math.max(lw / 2, Math.min(EW - lw / 2, logoPos.x / W * EW)), cy = Math.max(lh / 2, Math.min(EH - lh / 2, (logoPos.y + logoAuto.dy) / H * EH));
    const rot = (s.logoRot || 0) * Math.PI / 180;
    g.save(); g.globalAlpha = s.logoOp; g.translate(cx, cy); if (rot) g.rotate(rot); g.drawImage(logo.img, -lw / 2, -lh / 2, lw, lh); g.restore();
  }
}
{ const d0 = draw; draw = function (t, forExport, src, T) { if (expHz && forExport) return drawHz(t, src); return d0.apply(this, arguments); }; }
// exportar según el formato elegido
{ const ex0 = doExport;
  doExport = async function (opts = {}) {
    const f = expCfg.fmt || 'v';
    if (f === 'v' || exporting) return ex0.call(this, opts);
    const one = async hz => { expHz = hz; vencMemo = null; try { const o = await ex0.call(this, opts); if (o && hz) o.hz = true; return o; } finally { expHz = false; hzC = null; vencMemo = null; } };
    if (f === 'h') { const o = await one(true); hzRename(o); return o; }
    // los dos: el vertical, se guarda su enlace, y después el horizontal (que se descarga solo)
    const a = await one(false); if (!a) return a;
    const keep = [...$('result').childNodes];
    if (!opts.auto) { const l = keep.find(n => n.tagName === 'A'); if (l) l.click(); }
    const b = await one(true); hzRename(b);
    const hl = [...$('result').childNodes].find(n => n.tagName === 'A'); if (hl && !opts.auto) hl.click();
    $('result').prepend(...keep);
    return a;
  };
}
// el enlace de descarga de la versión horizontal lleva «(horizontal)» en el nombre
function hzRename(o) {
  if (!o) return; o.hz = true; const a = [...$('result').childNodes].find(n => n.tagName === 'A'); if (!a) return;
  const name = exportName(o); a.download = name; a.textContent = a.textContent.replace(/(Descargar(?:do)?:?\s)[^(]+?(\s\()/, '$1' + name + '$2');
}
// elegir el formato junto al botón de exportar (en el editor y en el panel del clip del directo)
function fmtSync() {
  for (const b of document.querySelectorAll('.xfmt button')) { const on = b.dataset.f === (expCfg.fmt || 'v'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
}
setTimeout(() => {
  const mk = () => { const w = document.createElement('span'); w.className = 'xfmt'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Formato del clip');
    w.innerHTML = [['v', 'Vertical'], ['h', 'Horizontal'], ['vh', 'Los dos']].map(([f, l]) => `<button type="button" data-f="${f}" title="${f === 'h' ? 'Vídeo entero en horizontal, solo con tu logo' : f === 'vh' ? 'Se exportan y descargan el vertical y el horizontal' : 'El clip en vertical, como siempre'}">${l}</button>`).join('');
    w.onclick = e => { const b = e.target.closest('button'); if (!b) return; expSet({ fmt: b.dataset.f }); fmtSync(); };
    return w; };
  const b = $('export'); if (b && !b.parentNode.querySelector('.xfmt')) b.before(mk());
  const sc = $('seCfg'); if (sc && !sc.parentNode.querySelector('.xfmt')) { const w = mk(); w.classList.add('se-xfmt'); sc.parentNode.after(w); }   // panel del clip: debajo de «Exportación»
  fmtSync();
}, 0);
