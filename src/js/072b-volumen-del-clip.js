/* ---------- volumen en el panel del clip (como en CapCut) ----------
   Con un trozo elegido, cambia el de ese trozo (o los elegidos); sin nada elegido, el de todo el clip.
   0 % = trozo silenciado: se exporta así (sin sonido), no solo se deja de oír mientras editas. */
function mtVolTargets() {
  const ids = new Set(); if (MT.sel && MT.sel.t === 'seg' && MT.sel.id != null) ids.add(MT.sel.id);
  for (const k of MT.msel) if (k[0] === 's') ids.add(isNaN(+k.slice(1)) ? k.slice(1) : +k.slice(1));
  return segs.filter(g => ids.has(g.id));
}
function mtVolOpen(btn) {
  let pop = $('mtVolPop'); if (pop) { pop.remove(); return; }
  const T = mtVolTargets(), all = !T.length;
  const cur = all ? +$('vVol').value : Math.round((T[0].vol == null ? 1 : T[0].vol) * 100);
  pop = document.createElement('div'); pop.id = 'mtVolPop'; pop.className = 'mt-volpop'; pop.setAttribute('role', 'dialog');
  pop.innerHTML = `<div class="mvp-h"><b></b><span></span></div><div class="mvp-r"><button type="button" class="mvp-m"></button><input type="range" min="0" max="200" step="1" aria-label="Volumen"><em></em></div>`;
  pop.querySelector('b').textContent = 'Volumen'; pop.querySelector('.mvp-h span').textContent = all ? 'todo el clip' : T.length > 1 ? `${T.length} trozos elegidos` : 'trozo elegido';
  const r = pop.querySelector('input'), em = pop.querySelector('em'), mb = pop.querySelector('.mvp-m');
  let last = cur || 100;
  const show = v => { r.value = v; em.textContent = v + ' %'; mb.textContent = v ? 'Silenciar' : 'Activar sonido'; mb.classList.toggle('on', !v); r.style.setProperty('--p', (v / 2) + '%'); };
  const apply = (v, hist) => { v = Math.max(0, Math.min(200, Math.round(v))); if (v) last = v;
    if (all) setRange('vVol', v); else for (const g of T) { if (v === 100) delete g.vol; else g.vol = v / 100; }
    show(v); try { mtDirty(); } catch {} tlSig = ''; if (hist) pushHistory(); };
  r.addEventListener('input', () => apply(+r.value, false)); r.addEventListener('change', () => pushHistory());
  mb.onclick = () => apply(+r.value ? 0 : last, true);
  show(cur);
  const b = btn.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - 300, b.left - 120)) + 'px'; pop.style.top = (b.top - 8) + 'px';
  document.body.append(pop);
  const close = e => { if (e && (pop.contains(e.target) || e.target.closest('#tlVol'))) return; pop.remove(); document.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', esc, true); };
  const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('pointerdown', close, true); document.addEventListener('keydown', esc, true);
}
setTimeout(() => { const b = $('tlVol'); if (b) b.onclick = () => mtVolOpen(b); }, 0);
