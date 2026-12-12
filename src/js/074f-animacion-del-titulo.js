/* ---------- pestaña «Texto»: animación de entrada y de salida del título, y cuándo se ve ---------- */
function seTtUI() {
  const box = $('seTtAB'); if (!box) return;
  const tr = trk.title || {}, row = (lbl, key) => {
    const w = document.createElement('div'); w.className = 'se-tplr';
    const l = document.createElement('span'); l.className = 'lbl'; l.textContent = lbl;
    const g = document.createElement('div'); g.className = 'seg se-tplseg se-ttseg'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', lbl);
    for (const [v, t] of TT_ANIMS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; const on = (tr[key] || 'none') === v; b.className = on ? 'on' : ''; b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.onclick = () => { if (!loaded) { toast('Abre primero un clip'); return; } trk.title[key] = v === 'none' ? undefined : v; try { pushHistory(); } catch {} seTtUI(); ttPreview(key); }; g.append(b); }
    w.append(l, g); return w;
  };
  const when = document.createElement('div'); when.className = 'se-tplr se-ttw';
  const wl = document.createElement('span'); wl.className = 'lbl';
  if (loaded) { const [a, b] = ttRange(); wl.textContent = ttWhole() ? 'Se ve todo el clip' : 'Se ve de ' + fmtS(a) + ' a ' + fmtS(b); } else wl.textContent = 'Se ve todo el clip';
  when.append(wl);
  if (loaded && !ttWhole()) { const r = document.createElement('button'); r.type = 'button'; r.className = 'se-def'; r.textContent = 'Todo el clip'; r.onclick = () => { trk.title.a = 0; trk.title.b = null; try { pushHistory(); mtDirty(); } catch {} seTtUI(); }; when.append(r); }
  const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = 'Para que el título salga solo un rato, arrástralo o acórtalo por los bordes en la línea de tiempo (la franja morada «T»).';
  box.replaceChildren(row('Entrada', 'ain'), row('Salida', 'aout'), when, hint);
}
// enseña la animación que acabas de elegir: el vídeo va al principio (o al final) del título y se reproduce un momento
function ttPreview(key) {
  if (!loaded || exporting) return; const [a, b] = ttRange();
  try { seekOut(key === 'aout' ? Math.max(a, b - 1.2) : a); vid.play().catch(() => {}); clearTimeout(ttPreview.t); ttPreview.t = setTimeout(() => { if (!vid.paused) vid.pause(); }, 1400); } catch {}
}
{ let sig = '';
  setInterval(() => { const ed = $('stEd'), c = document.querySelector('#stEd .se-ctl'); if (!ed || ed.hidden || (c && c.dataset.tab && c.dataset.tab !== 'texto')) return;
    const tr = trk.title || {}, s = [loaded ? 1 : 0, tr.a, tr.b, tr.ain, tr.aout, loaded ? totalDur().toFixed(1) : 0].join('|'); if (s !== sig) { sig = s; seTtUI(); } }, 700); }
