/* ---------- panel del agente dentro de cada cliente ---------- */
async function renderAgentBox(cl) {
  const A = await getAgent(cl);
  $('agRules').value = A.general || ''; agChatRender(cl);
  const manInfo = () => { $('agManInfo').textContent = $('agManual').value.trim() ? '· activo' : '· sin criterio'; };
  $('agManual').value = A.manual || ''; $('agTitleGuide').value = A.titleGuide || ''; manInfo();
  const saveMan = async () => { const a = await getAgent(cl); a.manual = $('agManual').value.trim(); a.titleGuide = $('agTitleGuide').value.trim(); await saveAgent(cl, a); manInfo(); };
  ['agManual', 'agTitleGuide'].forEach(id => $(id).oninput = () => { clearTimeout(saveMan.t); saveMan.t = setTimeout(saveMan, 400); });
  $('agManReset').onclick = async () => { $('agManual').value = WESTCOL_MANUAL; $('agTitleGuide').value = WESTCOL_TITLE_GUIDE; await saveMan(); toast('Criterio del informe puesto'); };
  $('agManOff').onclick = async () => { $('agManual').value = ''; $('agTitleGuide').value = ''; await saveMan(); toast('Criterio quitado'); }; $('agChatGo').onclick = () => agChatSend(cl);
  $('agChatIn').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); agChatSend(cl); } };
  $('agChatClear').onclick = async () => { const a = await getAgent(cl); a.chat = []; await saveAgent(cl, a); agChatRender(cl); };
  $('agSubs').checked = A.subs; $('agSilence').checked = A.silence; $('agCensor').checked = A.censor; $('agCensorLvl').value = A.censorLvl || 'tiktok'; $('agBad').value = A.bad;
  const save = async () => { const a = await getAgent(cl); Object.assign(a, { general: $('agRules').value, subs: $('agSubs').checked, silence: $('agSilence').checked, censor: $('agCensor').checked, censorLvl: $('agCensorLvl').value, bad: $('agBad').value }); await saveAgent(cl, a); };
  ['agRules', 'agBad'].forEach(id => $(id).oninput = () => { clearTimeout(save.t); save.t = setTimeout(save, 400); });
  ['agSubs', 'agSilence', 'agCensor', 'agCensorLvl'].forEach(id => $(id).onchange = save);
  $('agRun').onclick = async () => { await save(); const rg = agRange(); if (rg === false) return; const r = await pickStream(); if (r) runAgent(cl, r.file, r.handle, null, rg); };
  $('agLinkGo').onclick = async () => { await save(); agFromLink(cl); };
  $('agCancel').onclick = () => { if (agentJob) agentJob.cancel = true; };
  if (!agentJob) $('agProg').hidden = true;
  await loadBatches();
  agHeroWire();
  agBatchesRender(cl);
}
/* el cuadro de arriba (diseño A): de dónde (enlace o directo del PC), opciones en una fila, trozo y criterio a mano */
function agHeroWire() {
  const pref = v => { try { if (v === undefined) return localStorage.getItem('cortex-agSrc'); localStorage.setItem('cortex-agSrc', v); } catch {} return null; };
  const src = k => { pref(k); const pc = k === 'pc';
    $('agSrcLink').classList.toggle('on', !pc); $('agSrcPc').classList.toggle('on', pc);
    $('agSrcLink').setAttribute('aria-selected', String(!pc)); $('agSrcPc').setAttribute('aria-selected', String(pc));
    $('agGoLink').hidden = pc; $('agGoPc').hidden = !pc;
    $('agFoot').textContent = pc ? 'Lo analiza Cortex en tu PC: no hace falta subir nada.' : 'Lo descarga el Grabador Cortex de tu PC (tiene que estar abierto).'; };
  $('agSrcLink').onclick = () => src('link'); $('agSrcPc').onclick = () => src('pc'); src(pref() === 'pc' ? 'pc' : 'link');
  $('agUrl').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('agLinkGo').click(); } };
  const lvl = () => { $('agCensorLvl').hidden = !$('agCensor').checked; }; lvl(); $('agCensor').onchange = lvl;   // (onchange: no se acumula una escucha nueva cada vez)
  const rangeT = () => { const a = $('agFrom').value.trim(), b = $('agTo').value.trim();
    $('agRangeT').textContent = !a && !b ? 'Todo el directo' : `Del minuto ${a || '0'} ${b ? 'al ' + b : 'al final'}`; $('agRangeB').classList.toggle('on', !!(a || b)); };
  ['agFrom', 'agTo'].forEach(id => $(id).oninput = rangeT); rangeT();
  $('agRangeB').onclick = () => { const p = $('agRangePop'); p.hidden = !p.hidden; $('agRangeB').setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) $('agFrom').focus(); };
  const crit = () => $('agCritB').setAttribute('aria-expanded', String($('agCfg').open));
  $('agCritB').onclick = () => { const d = $('agCfg'); d.open = !d.open; crit(); if (d.open) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $('agCfg').ontoggle = crit; crit();
}
// los clips de cada directo como tarjetas: nota viral, título, duración y si está por revisar
function agBatchesRender(cl) {
  const B = $('agBatches'); B.innerHTML = '';
  for (const b of batches.filter(x => x.client === cl.id)) {
    const cs = projIndex.filter(x => x.batch === b.id).sort((x, y) => (y.score || 0) - (x.score || 0));
    const pend = cs.filter(x => x.status === 'pending').length, ok = cs.filter(x => x.status === 'approved').length;
    const sec = document.createElement('section'); sec.className = 'ag-batch';
    const h = document.createElement('div'); h.className = 'ag-bh';
    h.innerHTML = '<strong></strong><span class="hint"></span><button class="primary">Revisar uno a uno</button>';
    h.querySelector('strong').textContent = b.name;
    h.querySelector('.hint').textContent = `${new Date(b.time).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${cs.length} clip${cs.length === 1 ? '' : 's'} · ${pend} por revisar · ${ok} aprobado${ok === 1 ? '' : 's'} · ordenados por nota viral`;
    h.querySelector('button').onclick = () => enterReview(b.id);
    const g = document.createElement('div'); g.className = 'ag-grid';
    for (const c of cs) g.append(agClipCard(b, c));
    sec.append(h, g); B.append(sec);
  }
}
function agClipCard(b, c) {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'ag-clip' + (c.status === 'approved' ? ' ok' : c.status === 'discarded' ? ' off' : '');
  const sc = Math.round(c.score || 0), col = sc >= 90 ? 'var(--ok)' : sc >= 80 ? 'var(--warn)' : 'var(--muted)';
  const d = Math.round(c.dur || 0), st = c.status === 'approved' ? ['ok', 'Aprobado'] : c.status === 'discarded' ? ['off', 'Descartado'] : ['todo', 'Por revisar'];
  el.innerHTML = '<span class="ag-th"><span class="ag-sc"></span><span class="ag-t"></span><span class="ag-d"></span></span><span class="ag-cm"><strong></strong><span class="ag-row"><span class="ag-st"></span><span class="ag-why"></span></span></span>';
  const th = el.querySelector('.ag-th');
  if (c.thumb) { const im = document.createElement('img'); im.src = c.thumb; im.alt = ''; th.prepend(im); th.classList.add('img'); }
  const s = el.querySelector('.ag-sc'); if (sc) { s.textContent = sc + '/100'; s.style.color = col; s.style.borderColor = col; } else s.remove();
  el.querySelector('.ag-t').textContent = icStrip(c.name || '');
  el.querySelector('.ag-d').textContent = d ? Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0') : '';
  el.querySelector('strong').textContent = icStrip(c.name || 'Clip');
  const e = el.querySelector('.ag-st'); e.className = 'ag-st ' + st[0]; e.textContent = st[1];
  el.querySelector('.ag-why').textContent = c.reason || '';
  el.title = c.reason ? icStrip(c.name || '') + ' — ' + c.reason : '';
  el.onclick = () => agOpenClip(b.id, c);
  return el;
}
// abrir un clip concreto del lote (en la revisión, empezando por ese)
async function agOpenClip(bid, c) {
  reviewBatch = bid; await loadBatches();
  ezLeave(); $('app').classList.add('review'); $('revBack').hidden = true;
  if ((await openAgentClip(c)) === false) { $('app').classList.remove('review'); reviewBatch = null; toast('No encuentro el vídeo del directo de este clip'); }
}

/* ==================== MODO FÁCIL ====================
   Insertar clip → recortar la duración → la IA lo edita → solo el clip vertical,
   y todo se cambia con el ratón (clic derecho = opciones de lo que tocas). */
var ezHold = false, lastMuted = [];            // mientras se inserta el clip: nada de IA automática
let ezMode = false, ezStep = 'edit', ezRetrim = false;
let ezA = 0, ezB = 0, ezDrag = null, ezThumbsFor = null;
const ezVid = $('ezVid');
const ezDur = () => vid.duration || 0;
const fmtS = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(1).padStart(4, '0'); };

function setEasy(on) {
  ezMode = on;
  $('app').classList.toggle('easy', on); document.body.classList.toggle('easy', on);
  $('modeBtn').hidden = true; $('modeBtn').classList.toggle('to-adv', on);   // sin editor avanzado: el botón no sale nunca
  $('modeBtn').innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>Editor avanzado' : '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>Modo fácil';
  $('modeBtn').title = on ? 'Abre el editor avanzado, con todas las herramientas' : 'Vuelve a la vista sencilla: solo el clip y clic derecho';
  if (!on) { ezShow('edit'); showLeft('media'); showInsp('video'); tlSig = ''; }
  ctxClose(); ezPopClose();
  setTimeout(fitCanvas, 0);
}
function ezLeave() { ezMode = false; $('app').classList.remove('easy'); document.body.classList.remove('easy'); $('modeBtn').hidden = true; ezShow('edit'); ctxClose(); ezPopClose(); }
$('modeBtn').onclick = () => {
  if (!ezMode) { setEasy(true); if (!loaded) ezShow('insert'); }
};
function ezShow(step) {
  ezStep = step;
  $('ezStage').hidden = step === 'edit';
  $('ezInsert').hidden = step !== 'insert';
  $('ezRep').hidden = step !== 'rep';
  $('ezTrim').hidden = step !== 'trim';
  if (step !== 'trim') { ezVid.pause(); }
  if (step === 'trim') ezTrimOpen();
  if (step !== 'edit') vid.pause();
  const fb = $('fmtBtn'); if (fb) fb.hidden = step !== 'edit';
  const tb = $('tplBtn'); if (tb) tb.hidden = step !== 'edit';
  const tt = $('ttBtn'); if (tt) tt.hidden = step !== 'edit';
}

