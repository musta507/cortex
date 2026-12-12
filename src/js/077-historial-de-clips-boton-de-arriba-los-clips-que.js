/* ---------- historial de clips (botón de arriba): los clips que has sacado, del más nuevo al más antiguo ---------- */
let lhBtn = null;
async function lhOpen(btn) {
  btn = btn || $('lvHistB'); lhBtn = btn;
  const pop = $('lhPop'), r = btn.getBoundingClientRect();
  pop.style.top = (r.bottom + 8) + 'px'; pop.style.left = Math.max(12, Math.min(innerWidth - 372, r.left)) + 'px';
  const items = [];
  // de los canales que no estás siguiendo no se lee nada por detrás: sus clips se leen ahora, al abrir el historial
  for (const S of Object.values(liveSessions)) { let ms = S.moments || []; if (!ms.length && S.h) { try { ms = await lvJsonl(S, 'moments_agente.jsonl'); } catch {} } for (const m of ms) if (m.src === 'agente' && !liveHidden.has(m.id)) items.push({ S, m }); }
  items.sort((x, y) => (y.m.at || y.m.t1) - (x.m.at || x.m.t1));
  pop.innerHTML = '';
  if (!items.length) { const e = document.createElement('div'); e.className = 'lh-e'; e.textContent = 'Todavía no has sacado ningún clip. Los que saques aparecerán aquí para volver a abrirlos.'; pop.append(e); }
  let day = '';
  for (const { S, m } of items.slice(0, 80)) {
    const at = new Date((m.at || m.t1) * 1000), d = at.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    if (d !== day) { day = d; const h = document.createElement('div'); h.className = 'lh-d'; h.textContent = at.toDateString() === new Date().toDateString() ? 'Hoy' : d; pop.append(h); }
    const b = document.createElement('button'); b.className = 'lh-r'; b.type = 'button';
    const t = document.createElement('b'); t.textContent = `✂️ ${Math.round(m.t1 - m.t0)} s · ${at.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · ${S.status.slug || ''}`;
    const i = document.createElement('span'); i.textContent = `${m.info || m.req || 'Clip'} · minuto ${clockOf(m.t0 - S.status.started)} del directo`;
    b.append(t, i);
    b.onclick = () => { lhClose(); lhOpenClip(S, m); };
    pop.append(b);
  }
  pop.hidden = false;
}
function lhClose() { $('lhPop').hidden = true; for (const id of ['lvHistB', 'seHist']) { const b = $(id); if (b) b.classList.remove('on'); } }
// abre un clip del historial en el editor del directo (el de al lado). Si había otro abierto, se guarda y se cambia.
async function lhOpenClip(S, m) {
  try {
    if (!stOn() || $('livePage').hidden) { liveEdit(S, mergeMoments([m])[0], null); return; }
    if (stBusy || auBusy) { toast('Espera un momento: se está preparando otro clip'); return; }
    if (!stEdFree()) return;
    if (!S.segs || !S.segs.length) S.segs = await lvJsonl(S, 'segments.jsonl');
    stSeen.add(m.id); stEdPend(m);
    const g = mergeMoments([m])[0], c = await liveCutFile(S, g);
    if (stPend !== m.id) return;
    await stEdOpen(S, g, c);
  } catch (e) { toast('No se pudo abrir el clip: ' + (e.message || e)); }
}
setTimeout(() => {
  if (!$('lvHistB')) return;
  const close = lhClose;
  for (const id of ['lvHistB', 'seHist']) { const b = $(id); if (b) b.onclick = e => { e.stopPropagation(); if ($('lhPop').hidden || lhBtn !== b) { b.classList.add('on'); lhOpen(b); } else close(); }; }
  document.addEventListener('click', e => { if (!$('lhPop').hidden && !$('lhPop').contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('lhPop').hidden) close(); });
}, 0);
