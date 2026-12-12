/* ---------- editor del directo por secciones ----------
   Antes todas las opciones iban una debajo de otra en una sola columna larga. Ahora van en pestañas:
   Texto · Formato · Subtítulos · Música · Más. Arriba quedan siempre «Editar con IA» y los avisos. */
const SE_TABS = [['texto', 'Texto'], ['formato', 'Formato'], ['subs', 'Subtítulos'], ['musica', 'Música'], ['mas', 'Más']];
function seSecOf(el) {
  const has = s => el.matches(s) || !!el.querySelector(s);
  if (has('#seTitle') || has('#seHlW') || has('#seTTG') || el.classList.contains('se-tta')) return 'texto';
  if (has('#seFmts') || el.classList.contains('se-blur') || el.classList.contains('se-logo') || el.classList.contains('se-rxw') || el.classList.contains('se-tplx') || el.id === 'seMc') return 'formato';
  if (el.classList.contains('se-subt') || el.id === 'stpBox') return 'subs';
  if (el.id === 'seMus') return 'musica';
  if (has('.se-more') || el.classList.contains('se-q') || el.classList.contains('se-btns') || el.id === 'seCC' || el.id === 'seAdv') return 'mas';
  return '';
}
function seTabSet(k) {
  const c = document.querySelector('#stEd .se-ctl'), bar = $('seTabs'); if (!c || !bar) return;
  if (!SE_TABS.some(t => t[0] === k)) k = 'texto';
  c.dataset.tab = k; ezPref('seTab', k);
  for (const b of bar.children) { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }
  // la música no existe en la web: su pestaña no sale
}
function seTabsInit() {
  const c = document.querySelector('#stEd .se-ctl'); if (!c || $('seTabs')) return;
  for (const el of c.children) { const k = seSecOf(el); if (k) el.dataset.sec = k; }
  const bar = document.createElement('div'); bar.id = 'seTabs'; bar.className = 'se-tabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Secciones del editor');
  for (const [k, t] of SE_TABS) {
    if (!c.querySelector(`:scope>[data-sec="${k}"]`)) continue;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = t; b.setAttribute('role', 'tab');
    b.onclick = () => { seTabSet(k); c.scrollTop = 0; };
    bar.append(b);
  }
  const res = $('seRes'); (res && res.parentNode === c ? res : c.firstElementChild).after(bar);
  seTabSet(ezPref('seTab') || 'texto');
}
setTimeout(seTabsInit, 0);
