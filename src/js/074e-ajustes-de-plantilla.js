/* ---------- ajustes de la plantilla en el editor del directo (pestaña «Formato») ----------
   Lo que se puede ajustar de cada formato, sin abrir el editor grande:
   - Primer plano / Horizontal: seguir la cara (sí/no) y bandas de arriba y abajo
   - Reacción: la cámara arriba o abajo, y bandas
   - Pantalla dividida: la imagen arriba o abajo, y bandas
   - Llamada / Varias cámaras: marcar a mano dónde está cada cara (si la IA se equivoca)
   Solo se rehace cuando cambia algo (se mira cada 0,6 s y solo con la pestaña «Formato» a la vista). */
let seTplSig = '';
function seTplKind() {
  if (!loaded || stPend) return '';
  if (layoutMode === 'react') return multiOn() ? 'varias' : callOn() ? 'llamada' : 'reaccion';
  if (layoutMode === 'split') return 'dividida';
  return clipMeta.cam ? 'cam' : 'single';
}
function seTplSeg(lbl, opts, cur, on) {
  const w = document.createElement('div'); w.className = 'se-tplr';
  const l = document.createElement('span'); l.className = 'lbl'; l.textContent = lbl; w.append(l);
  const g = document.createElement('div'); g.className = 'seg se-tplseg'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', lbl);
  for (const [v, t] of opts) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = v === cur ? 'on' : ''; b.setAttribute('aria-pressed', v === cur ? 'true' : 'false'); b.onclick = () => { on(v); seTplSig = ''; seTplTick(); }; g.append(b); }
  w.append(g); return w;
}
function seTplRange(lbl, id) {
  const w = document.createElement('label'); w.className = 'se-tplr se-tplrg';
  const l = document.createElement('span'); l.className = 'lbl'; l.textContent = lbl;
  const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 640; r.step = 4; r.value = +$(id).value || 0;
  r.oninput = () => setRange(id, r.value); r.onchange = () => { try { pushHistory(); } catch {} };
  w.append(l, r); return w;
}
function seTplRender() {
  const box = $('seTpl'), b = $('seTplB'); if (!box || !b) return;
  const k = seTplKind(); box.hidden = !k; if (!k) { b.innerHTML = ''; return; }
  b.replaceChildren();
  if (k === 'single' && +$('zoom').value > 120) {
    const tr = clipMeta.track && clipMeta.track.on;
    b.append(seTplSeg('Seguir la cara', [['1', 'Sí'], ['0', 'No']], tr ? '1' : '0', v => { if ((v === '1') !== !!tr) toggleTrack(); }));
  }
  if (k === 'reaccion') b.append(seTplSeg('La cámara', [['top', 'Arriba'], ['bottom', 'Abajo']], rxSwapOn() ? 'bottom' : 'top', v => { const e = $('rxSwap'); e.checked = v === 'bottom'; e.dispatchEvent(new Event('input', { bubbles: true })); try { pushHistory(); } catch {} }));
  if (k === 'dividida') b.append(seTplSeg('La imagen', [['top', 'Arriba'], ['bottom', 'Abajo']], imgPos === 'bottom' ? 'bottom' : 'top', v => { setImgPos(v); try { pushHistory(); } catch {} }));
  if (k === 'llamada' || k === 'varias') {
    const r = document.createElement('div'); r.className = 'se-tplr';
    const l = document.createElement('span'); l.className = 'lbl'; l.textContent = '¿La IA se ha equivocado de cara?';
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'se-def'; bt.id = 'seFaceMark'; bt.textContent = '🎯 Marcar las caras a mano';
    bt.onclick = () => fmOpen(); r.append(l, bt); b.append(r);
  }
  if (k !== 'varias' && k !== 'llamada') { b.append(seTplRange('Banda de arriba', 'edgeT'), seTplRange('Banda de abajo', 'edgeB')); }
}
function seTplTick() {
  const ed = $('stEd'), c = document.querySelector('#stEd .se-ctl');
  if (!ed || ed.hidden || document.hidden || (c && c.dataset.tab && c.dataset.tab !== 'formato')) return;
  const k = seTplKind();
  const sig = [k, +$('zoom').value > 120, k === 'single' && !!(clipMeta.track && clipMeta.track.on), rxSwapOn(), imgPos, +$('edgeT').value, +$('edgeB').value].join('|');
  if (sig === seTplSig) return; seTplSig = sig;
  const a = document.activeElement; if (a && a.closest && a.closest('#seTplB') && a.type === 'range') return;   // no se rehace mientras arrastras una barra
  seTplRender();
}
setInterval(seTplTick, 600);

/* ---------- marcar las caras a mano (Llamada y Varias cámaras) ----------
   Una ventana con la imagen del clip y una ficha redonda por cámara: se arrastra cada ficha encima de una cara,
   la rueda (o el asa) la hace más grande o más pequeña, «＋ Añadir cámara» pone otra y la ✕ la quita.
   Al pulsar «Listo», cada cámara se recorta alrededor de su ficha. */
const FM = { m: [], vw: 1920, vh: 1080 };
function fmFromCrops() {
  const vw = vid.videoWidth || 1920, vh = vid.videoHeight || 1080, out = [];
  const list = multiOn() ? [crops.cam, ...(crops.more || [])] : [crops.cam, crops.content, ...(crops.more || [])];
  for (const c of list.slice(0, Math.max(2, Math.min(5, crops.n || list.length)))) if (c && c.w) out.push({ x: (c.x + c.w / 2) * vw, y: (c.y + c.h * 0.42) * vh, r: Math.max(vh * 0.05, Math.min(c.w * vw, c.h * vh) * 0.32) });
  return out.length >= 2 ? out : [{ x: vw * 0.3, y: vh * 0.8, r: vh * 0.07 }, { x: vw * 0.7, y: vh * 0.8, r: vh * 0.07 }];
}
function fmOpen() {
  if (!loaded) { toast('Abre primero un clip'); return; }
  try { vid.pause(); } catch {}
  FM.vw = vid.videoWidth || 1920; FM.vh = vid.videoHeight || 1080; FM.m = fmFromCrops();
  let bk = $('fmBk');
  if (!bk) {
    bk = document.createElement('div'); bk.id = 'fmBk'; bk.className = 'fm-bk';
    bk.innerHTML = `<div class="fm-pop" role="dialog" aria-modal="true" aria-labelledby="fmT"><div class="fm-h"><strong id="fmT">Marca dónde está cada cara</strong><button type="button" id="fmX" class="fm-x" title="Cerrar sin cambiar nada" aria-label="Cerrar">✕</button></div>
      <p class="hint">Arrastra cada ficha encima de una cara. Con la rueda del ratón (o el asa) la haces más grande o más pequeña. Cada cámara se recorta alrededor de su ficha.</p>
      <div class="fm-st" id="fmSt"><canvas id="fmCv"></canvas><div class="fm-ly" id="fmLy"></div></div>
      <div class="fm-f"><button type="button" id="fmAdd">＋ Añadir cámara</button><span class="hint" id="fmN"></span><button type="button" id="fmNo">Cancelar</button><button type="button" class="primary" id="fmOk">Listo</button></div></div>`;
    document.body.append(bk);
    const close = () => { bk.hidden = true; };
    $('fmX').onclick = close; $('fmNo').onclick = close;
    bk.addEventListener('pointerdown', e => { if (e.target === bk) close(); });
    bk.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    $('fmAdd').onclick = () => { if (FM.m.length >= 5) { toast('Como mucho 5 cámaras'); return; } FM.m.push({ x: FM.vw / 2, y: FM.vh / 2, r: FM.vh * 0.08 }); fmDraw(); };
    $('fmOk').onclick = () => { fmApply(); close(); };
  }
  const cv = $('fmCv'); cv.width = Math.min(1280, FM.vw); cv.height = Math.round(cv.width * FM.vh / FM.vw);
  try { cv.getContext('2d').drawImage(vid, 0, 0, cv.width, cv.height); } catch {}
  bk.hidden = false; fmDraw(); setTimeout(() => $('fmOk').focus(), 30);
}
function fmDraw() {
  const ly = $('fmLy'), cv = $('fmCv'); ly.replaceChildren();
  const sc = () => cv.getBoundingClientRect().width / FM.vw;
  FM.m.forEach((m, i) => {
    const d = document.createElement('div'); d.className = 'fm-c'; d.tabIndex = 0; d.setAttribute('aria-label', 'Cámara ' + (i + 1));
    const place = () => { const k = sc(); d.style.left = (m.x * k) + 'px'; d.style.top = (m.y * k) + 'px'; d.style.width = d.style.height = (m.r * 2 * k) + 'px'; };
    d.innerHTML = `<b>${i + 1}</b><button type="button" class="fm-del" title="Quitar esta cámara" aria-label="Quitar la cámara ${i + 1}">✕</button><i class="fm-rs" title="Más grande o más pequeña"></i>`;
    d.querySelector('.fm-del').onclick = e => { e.stopPropagation(); if (FM.m.length <= 2) { toast('Hacen falta al menos 2 cámaras'); return; } FM.m.splice(i, 1); fmDraw(); };
    d.addEventListener('pointerdown', e => {
      if (e.target.closest('.fm-del')) return; e.preventDefault(); d.setPointerCapture(e.pointerId);
      const k = sc(), rs = !!e.target.closest('.fm-rs'), x0 = e.clientX, y0 = e.clientY, m0 = { ...m };
      const mv = ev => { const dx = (ev.clientX - x0) / k, dy = (ev.clientY - y0) / k;
        if (rs) m.r = Math.max(14, Math.min(FM.vh * 0.45, m0.r + (dx + dy) / 2)); else { m.x = Math.max(0, Math.min(FM.vw, m0.x + dx)); m.y = Math.max(0, Math.min(FM.vh, m0.y + dy)); }
        place(); };
      const up = () => { d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up); };
      d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
    });
    d.addEventListener('wheel', e => { e.preventDefault(); m.r = Math.max(14, Math.min(FM.vh * 0.45, m.r * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); place(); }, { passive: false });
    d.addEventListener('keydown', e => { const st = e.shiftKey ? 20 : 6, mp = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key]; if (mp) { e.preventDefault(); m.x += mp[0] / sc(); m.y += mp[1] / sc(); place(); } else if (e.key === '+' || e.key === '-') { m.r *= e.key === '+' ? 1.08 : 1 / 1.08; place(); } });
    place(); ly.append(d);
  });
  $('fmN').textContent = FM.m.length + (FM.m.length === 1 ? ' cámara' : ' cámaras');
}
function fmApply() {
  const vw = FM.vw, vh = FM.vh;
  // cada ficha → un recuadro alrededor de la cara (algo más ancho que alto, con hueco para los hombros)
  const cams = FM.m.slice(0, 5).map(m => { const w = Math.min(vw, m.r * 3.2), h = Math.min(vh, m.r * 3.2);
    const x = Math.max(0, Math.min(vw - w, m.x - w / 2)), y = Math.max(0, Math.min(vh - h, m.y - h * 0.42));
    return { t: { x: x / vw, y: y / vh, w: w / vw, h: h / vh }, fx: m.x / vw, fy: m.y / vh }; });
  if (cams.length < 2) { toast('Hacen falta al menos 2 cámaras'); return; }
  if (multiOn()) { crops.mcT = cams; mcSet(cams.length, true); }
  else { crops.callT = cams.map(c => ({ ...c, t: { ...c.t } })); setCallN(cams.length, true); }
  try { mcOptsSync(); } catch {}
  try { pushHistory(); } catch {} seTplSig = ''; tlSig = '';
  toast(cams.length + ' cámaras colocadas donde las has marcado');
}
