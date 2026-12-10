/* ---------- plantillas de subtítulos y letra, en el panel del clip y en la pestaña Subtítulos ----------
   Arriba, las plantillas (las de serie y las tuyas): se pulsa una y el clip la lleva al momento.
   Debajo, la letra: fuente, tamaño, color y color de la palabra que suena. Todo se guarda con el clip y sale igual al exportar,
   porque lo que se cambia son los mismos ajustes de siempre (los que lee el motor que pinta los subtítulos). */
const SUB_KEYS = [...Object.keys(SUB_BASE), 'wpc'];
let subTpls = {}, subDef = null;   // tus plantillas de subtítulos y la que se pone sola en los clips nuevos
const subTplGet = n => subTpls[n] || SUB_BUILTIN[n] || null;
function subNow() { const o = {}; for (const k of SUB_KEYS) { const e = $(k); if (e) o[k] = e.type === 'checkbox' ? e.checked : e.value; } return o; }
// pone esos ajustes de subtítulos (solo los que cambian); devuelve cuántos ha cambiado
function subTplSet(vals) {
  let n = 0;
  for (const [id, v] of Object.entries(vals || {})) {
    if (!SUB_KEYS.includes(id)) continue; const el = $(id); if (!el) continue;
    if (el.type === 'checkbox') { const on = v === true || v === 'true'; if (el.checked === on) continue; el.checked = on; }
    else { if (String(el.value) === String(v)) continue; if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === String(v))) continue; el.value = v; }
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); n++;
  }
  if (n) { try { checkFonts(); syncTiles(); } catch {} try { mtDirty(); } catch {} }
  return n;
}
const subSame = tp => { const f = tp.wpc == null ? subTplFull(tp) : { ...subTplFull(tp), wpc: tp.wpc }, n = subNow(); return Object.keys(f).every(k => !(k in n) || String(f[k]).toLowerCase() === String(n[k]).toLowerCase()); };
const subTplNames = () => [...Object.keys(SUB_BUILTIN), ...Object.keys(subTpls)];
const subTplCur = () => { const m = clipMeta && clipMeta.subTpl; if (m && subTplGet(m) && subSame(subTplGet(m))) return m; return subTplNames().find(n => subSame(subTplGet(n))) || ''; };
async function subTplLoad() { try { const g = await kv.get('subtpls'); if (g && typeof g === 'object') { subTpls = g.tpls || {}; subDef = g.def && subTplGet(g.def) ? g.def : null; } } catch {} stpRender(); }
async function subTplStore() { try { await kv.set('subtpls', { tpls: subTpls, def: subDef }); return true; } catch { return false; } }
const subTouched = () => { try { clipMeta.subMine = true; } catch {} try { stCommit(); } catch {} try { mtDirty(); } catch {} };
function subTplPick(n) {
  const tp = subTplGet(n); if (!tp) return false;
  subTplSet(tp.wpc == null ? subTplFull(tp) : { ...subTplFull(tp), wpc: tp.wpc }); clipMeta.subTpl = n; subTouched(); stpSync(); return true;
}
async function subTplSave(name) {
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) return 'Ponle un nombre';
  if (SUB_BUILTIN[name]) return 'Ya hay una de serie con ese nombre';
  subTpls[name] = subNow(); clipMeta.subTpl = name; clipMeta.subMine = true;
  if (!await subTplStore()) return 'No se ha podido guardar';
  stpRender(); toast(`Plantilla de subtítulos «${name}» guardada`); return '';
}
async function subTplDel(n, ask = true) {
  if (!subTpls[n]) return false;
  if (ask && !await askOk(`¿Borrar tu plantilla de subtítulos «${n}»?`)) return false;
  delete subTpls[n]; if (subDef === n) subDef = null; await subTplStore(); stpRender(); return true;
}
async function subTplFix(n) {
  subDef = subDef === n ? null : n; await subTplStore(); stpRender();
  toast(subDef ? `«${n}» se pondrá sola en los clips nuevos` : 'Los clips nuevos vuelven a los subtítulos de cada formato');
}
// en un clip nuevo: tu plantilla por defecto (si tienes). Al cambiar de formato, el clip conserva los subtítulos que le hayas puesto
function subTplApplyDef() { if (subDef && subTplGet(subDef)) { const tp = subTplGet(subDef); subTplSet(tp.wpc == null ? subTplFull(tp) : { ...subTplFull(tp), wpc: tp.wpc }); try { clipMeta.subTpl = subDef; } catch {} stpSync(); return true; } return false; }
{ const f0 = ezApplyFormat;
  ezApplyFormat = async function (...a) { const keep = clipMeta && clipMeta.subMine ? subNow() : null, r = await f0.apply(this, a); try { if (keep) { subTplSet(keep); clipMeta.subMine = true; } else subTplApplyDef(); } catch (e) { console.warn('subtítulos', e); } return r; }; }

/* ---- lo que se ve ---- */
const STP_SW = ['#ffffff', '#ffe600', '#4ade80', '#ff3b30', '#39b8ff', '#ff2d95', '#111111'];
function stpPaint(host) {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  host.innerHTML = '';
  // plantillas
  const h1 = el('div', 'stp-l', 'Plantilla de subtítulos'); h1.append(el('span', 'hint', '(pulsa una y se pone en este clip)'));
  const grid = el('div', 'stp-grid'); grid.setAttribute('role', 'listbox'); grid.setAttribute('aria-label', 'Plantillas de subtítulos');
  for (const n of subTplNames()) {
    const tp = subTplGet(n), mine = !!subTpls[n];
    const c = el('div', 'se-ttc stp-c'); c.tabIndex = 0; c.dataset.n = n; c.setAttribute('role', 'option');
    const pv = el('div', 'se-ttpv'); pv.append(subPvStyle(el('span'), tp));
    const nm = el('div', 'se-ttn', n); nm.title = n;
    const st = el('button', 'stp-fix', '★'); st.type = 'button'; st.setAttribute('aria-label', `Usar «${n}» en los clips nuevos`);
    st.onclick = e => { e.stopPropagation(); subTplFix(n); };
    c.append(pv, nm, st);
    if (mine) { const d = el('button', 'stp-del', '✕'); d.type = 'button'; d.title = 'Borrar esta plantilla tuya'; d.setAttribute('aria-label', `Borrar «${n}»`); d.onclick = e => { e.stopPropagation(); subTplDel(n); }; c.append(d); }
    c.onclick = () => subTplPick(n); c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); subTplPick(n); } };
    grid.append(c);
  }
  const nw = el('button', 'se-ttnew stp-new', '＋ Guardar la mía'); nw.type = 'button'; nw.title = 'Guarda los subtítulos tal y como los ves ahora (letra, tamaño, colores, borde…) como una plantilla tuya';
  grid.append(nw);
  const sv = el('div', 'stp-save'); sv.hidden = true;
  const inp = el('input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = 'Nombre de tu plantilla'; inp.setAttribute('aria-label', 'Nombre de tu plantilla de subtítulos');
  const ok = el('button', 'primary', 'Guardar'); ok.type = 'button'; const no = el('button', null, 'Cancelar'); no.type = 'button'; const msg = el('span', 'hint stp-msg');
  sv.append(inp, ok, no, msg);
  nw.onclick = () => { sv.hidden = false; msg.textContent = ''; inp.value = ''; inp.focus(); };
  no.onclick = () => { sv.hidden = true; };
  const go = async () => { const err = await subTplSave(inp.value); if (err) { msg.textContent = err; inp.focus(); } };
  ok.onclick = go; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') { e.preventDefault(); sv.hidden = true; } };
  // letra
  const h2 = el('div', 'stp-l', 'Letra de los subtítulos');
  const fonts = el('div', 'stp-fonts'); fonts.setAttribute('role', 'listbox'); fonts.setAttribute('aria-label', 'Letra de los subtítulos');
  for (const o of $('subFont').options) {
    const [fam, wt] = o.value.split('|'), b = el('button', 'stp-f'); b.type = 'button'; b.dataset.v = o.value; b.title = o.textContent; b.setAttribute('role', 'option');
    const aa = el('span', 'aa', 'Aa'); aa.style.fontFamily = `"${fam}", system-ui, sans-serif`; aa.style.fontWeight = wt;
    b.append(aa, el('span', 'fn', o.textContent.replace(/\s*\(.*\)\s*$/, '')));
    b.onclick = () => { if (subTplSet({ subFont: o.value })) subTouched(); stpSync(); };
    fonts.append(b);
  }
  const rowS = el('label', 'stp-row'); rowS.append(el('span', 'stp-k', 'Tamaño'));
  const rg = el('input', 'stp-size'); rg.type = 'range'; rg.min = 30; rg.max = 140; rg.step = 1; rg.setAttribute('aria-label', 'Tamaño de los subtítulos'); const rv = el('em', 'stp-v');
  rg.oninput = () => { rv.textContent = rg.value; if (subTplSet({ subSize: rg.value })) subTouched(); stpSync(); };
  rowS.append(rg, rv);
  const sw = (key, label, onPick) => {
    const w = el('div', 'stp-sw'); w.dataset.k = key; w.setAttribute('role', 'group'); w.setAttribute('aria-label', label);
    for (const c of STP_SW) { const b = el('button'); b.type = 'button'; b.dataset.c = c; b.style.background = c; b.title = c; b.setAttribute('aria-label', label + ' ' + c); b.onclick = () => onPick(c); w.append(b); }
    const cu = el('label', 'stp-cu'); cu.title = 'Otro color'; const ci = el('input'); ci.type = 'color'; ci.setAttribute('aria-label', label + ': otro color'); ci.oninput = () => onPick(ci.value); cu.append(ci); w.append(cu);
    return w;
  };
  const rowC = el('div', 'stp-row'); rowC.append(el('span', 'stp-k', 'Color'), sw('subColor', 'Color de la letra', c => { if (subTplSet({ subColor: c })) subTouched(); stpSync(); }));
  const rowH = el('div', 'stp-row'); const hk = el('label', 'stp-k stp-hl'); const hc = el('input'); hc.type = 'checkbox'; hc.className = 'stp-hlon';
  hc.onchange = () => { if (subTplSet({ hl: hc.checked })) subTouched(); stpSync(); };
  hk.append(hc, el('span', null, 'Palabra que suena')); hk.title = 'La palabra que se está diciendo va en otro color';
  rowH.append(hk, sw('hlColor', 'Color de la palabra que suena', c => { if (subTplSet({ hl: true, hlColor: c })) subTouched(); stpSync(); }));
  host.append(h1, grid, sv, h2, fonts, rowS, rowC, rowH);
  stpSync();
}
// la muestra de cada plantilla cabe siempre en su tarjeta (se encoge si hace falta)
function stpFit() { for (const pv of document.querySelectorAll('.stp-c .se-ttpv')) { const t = pv.firstElementChild; if (!t || !pv.clientWidth) continue; t.style.transform = ''; const w = t.offsetWidth, m = pv.clientWidth - 10; t.style.transform = w > m ? `scale(${(m / w).toFixed(3)})` : ''; } }
function stpRender() { for (const h of document.querySelectorAll('.stp')) stpPaint(h); }
// marca lo que lleva ahora el clip (plantilla, letra, tamaño y colores), sin volver a pintar nada
function stpSync() {
  const now = subNow(), cur = subTplCur(), low = v => String(v || '').toLowerCase();
  for (const h of document.querySelectorAll('.stp')) {
    for (const c of h.querySelectorAll('.stp-c')) { const on = c.dataset.n === cur, fx = c.dataset.n === subDef; c.classList.toggle('on', on); c.setAttribute('aria-selected', on); c.classList.toggle('fix', fx);
      const s = c.querySelector('.stp-fix'); if (s) { s.title = fx ? 'Es la tuya por defecto: se pone sola en los clips nuevos (pulsa para quitarla)' : 'Usarla siempre: se pondrá sola en los clips nuevos'; s.setAttribute('aria-pressed', fx); } }
    for (const b of h.querySelectorAll('.stp-f')) { const on = b.dataset.v === now.subFont; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    const rg = h.querySelector('.stp-size'); if (rg && document.activeElement !== rg) { const v = +now.subSize || 72; if (v < +rg.min) rg.min = v; if (v > +rg.max) rg.max = v; rg.value = v; try { rangeFill(rg); } catch {} } const rv = h.querySelector('.stp-v'); if (rv) rv.textContent = now.subSize;
    for (const w of h.querySelectorAll('.stp-sw')) { const v = low(now[w.dataset.k]); let hit = false; for (const b of w.querySelectorAll('button')) { const on = low(b.dataset.c) === v; b.classList.toggle('on', on); hit = hit || on; }
      const cu = w.querySelector('.stp-cu'), ci = cu.querySelector('input'); cu.classList.toggle('on', !hit); if (document.activeElement !== ci && /^#[0-9a-f]{6}$/.test(v)) ci.value = v; cu.style.setProperty('--c', hit ? 'transparent' : v);
      if (w.dataset.k === 'hlColor') w.classList.toggle('off', !now.hl); }
    const hc = h.querySelector('.stp-hlon'); if (hc && document.activeElement !== hc) hc.checked = !!now.hl;
    h.classList.toggle('nosubs', !!(loaded && (clipMeta.noSubs || trk.caps.hide)));
  }
  stpFit();
}
setTimeout(() => {
  // en la pestaña Subtítulos del editor, arriba del todo
  const tab = document.querySelector('.tabp[data-tab="subs"]'); if (tab && !$('stpTab')) { const b = document.createElement('div'); b.className = 'stp stp-tab'; b.id = 'stpTab'; tab.prepend(b); }
  stpRender(); subTplLoad();
  let sig = '';
  setInterval(() => { if (![...document.querySelectorAll('.stp')].some(h => h.offsetParent)) return; let s = ''; try { s = JSON.stringify(subNow()) + '|' + (clipMeta.subTpl || '') + '|' + (clipMeta.noSubs ? 1 : 0) + (trk.caps.hide ? 1 : 0) + $('subFont').options.length + [...document.querySelectorAll('.stp')].map(h => h.clientWidth).join(); } catch {}
    if (s === sig) return; sig = s; const n = document.querySelector('.stp .stp-fonts'); if (n && n.children.length !== $('subFont').options.length) stpRender(); else stpSync(); }, 600);
}, 0);
