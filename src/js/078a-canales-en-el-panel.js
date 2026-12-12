/* ---------- canales del directo dentro del panel: ver cuál está en directo, elegir cuál sigues y añadir uno ---------- */
let liveWant = [], lvFocus = '', lvChanBarOn = true;
try { lvFocus = localStorage.getItem('cortex-lvFocus') || ''; } catch {}
// Un canal se guarda con su plataforma delante: «westcol» es de Kick (como siempre), «tw.ibai» de Twitch y «yt.auronplay» de YouTube.
// Se puede escribir el nombre o pegar el enlace del canal.
function lvSlug(k) {
  const s = String(k || '').trim().replace(/^@/, ''); let m;
  if ((m = /^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([^/?#\s]+)/i.exec(s))) return 'tw.' + m[1].toLowerCase();
  if ((m = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(?:@|c\/|user\/|channel\/)([^/?#\s]+)/i.exec(s))) return 'yt.' + m[1].toLowerCase();
  return s.replace(/^(?:https?:\/\/)?(?:www\.)?kick\.com\//i, '').split(/[/?#\s]/)[0].toLowerCase();
}
const LV_PLAT = { kick: 'Kick', tw: 'Twitch', yt: 'YouTube' };
function lvPlat(s) { s = String(s || ''); return s.startsWith('tw.') ? 'tw' : s.startsWith('yt.') ? 'yt' : 'kick'; }
function lvNick(s) { return String(s || '').replace(/^(tw|yt)\./, ''); }
function lvSlugOk(s) { return /^[a-z0-9_.\-]{2,40}$/.test(lvNick(s)) && /[a-z0-9]/.test(lvNick(s)); }
// dónde se ve el canal: para abrirlo y para enseñarlo («twitch.tv/ibai»)
function lvHost(s) { const p = lvPlat(s), n = lvNick(s); return p === 'tw' ? 'twitch.tv/' + n : p === 'yt' ? 'youtube.com/' + (/^uc[\w-]{22}$/.test(n) ? 'channel/' : '@') + n : 'kick.com/' + n; }
function lvUrl(s) { return 'https://' + (lvPlat(s) === 'kick' ? '' : 'www.') + lvHost(s) + (lvPlat(s) === 'yt' ? '/live' : ''); }
function lvShow(s) { return lvNick(s) + (lvPlat(s) === 'kick' ? '' : ' · ' + LV_PLAT[lvPlat(s)]); }
async function lvFocusSet(slug) {
  const prev = lvFocus;
  lvFocus = slug; try { localStorage.setItem('cortex-lvFocus', slug); } catch {}
  if (prev !== slug) {
    // al cambiar de directo: «Cargando…» y se para todo lo del anterior (vídeo y chat) antes de cargar el nuevo
    try { lvLoadOn('Cargando el directo de ' + lvNick(slug)); } catch {}
    try { if (lvHls) { lvHls.destroy(); lvHls = null; } lvHlsUrl = ''; lvHlsCheck = 0; const v = $('lvMiniV'); if (v) { v.removeAttribute('src'); v.hidden = true; } } catch {}
    try { $('lcList').replaceChildren(); LC.sig = ''; } catch {}
    for (let i = 0; i < 40 && livePolling; i++) await sleep(100);
    try { await livePoll(true); } catch {}
  }
  liveRender(); try { const S = lvTrSess(); if (S) lvTrRender(S); } catch {} try { stMode(); } catch {} try { lcTick(); } catch {}
}
function lvChanBar(st, S) {
  const bar = document.createElement('div'); bar.className = 'lv-chans lv-cbar'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Canales');
  const cur = lvTrSess(), curSlug = cur ? String(cur.status.slug || '').toLowerCase() : lvFocus;
  const slugs = liveWant.length ? liveWant.slice() : [...new Set(S.map(s => String(s.status.slug || '').toLowerCase()))];
  // primero los que están en directo
  slugs.sort((a, b) => (S.some(s => s.on && String(s.status.slug).toLowerCase() === b) ? 1 : 0) - (S.some(s => s.on && String(s.status.slug).toLowerCase() === a) ? 1 : 0));
  // los canales van en una sola fila que no se parte nunca; el «+» y los ajustes quedan fijos a su derecha
  const row = document.createElement('div'); row.className = 'lv-crow'; bar.append(row);
  const offs = [];
  for (const slug of slugs) {
    const ss = S.filter(s => String(s.status.slug || '').toLowerCase() === slug), s = ss.find(x => x.on) || ss[0];
    const on = !!(s && s.on), b = document.createElement('button'); b.type = 'button';
    b.className = 'lv-chip' + (slug === curSlug ? ' on' : '') + (on ? ' live' : ' offc');
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', slug === curSlug ? 'true' : 'false');
    let info = '';
    if (s && on) { const mins = Math.round(((s.segs && s.segs.length ? s.segs[s.segs.length - 1].t1 : s.status.started) - s.status.started) / 60); info = mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`; }
    b.innerHTML = '<i class="lv-dot"></i><span></span><em></em>'; b.children[1].textContent = lvShow(slug); b.children[2].textContent = info;
    const nick = lvNick(slug);
    b.title = on ? `Seguir el directo de ${nick}: transcripción, pantalla y momentos` : `${nick} no está en directo ahora. El grabador empieza solo cuando entre.`;
    b.onclick = () => { if (!on && !s) { const c = lvTrSess(); toast(`${nick} no está en directo ahora${c && c.on ? ': sigues a ' + lvNick(c.status.slug) : ''}. Cuando entre, aparecerá en rojo y podrás pulsarlo.`); return; } lvFocusSet(slug); };
    row.append(b); if (!on && slug !== curSlug) offs.push(b);
  }
  // si no caben todos, los que no están en directo se recogen en «N sin directo»
  if (offs.length) {
    const more = document.createElement('button'); more.type = 'button'; more.className = 'lv-chip more'; more.setAttribute('aria-haspopup', 'menu');
    more.innerHTML = '<i class="lv-dot"></i><span></span><em>▾</em>'; more.children[1].textContent = offs.length + ' sin directo';
    more.title = 'Tus otros canales: ahora no están en directo';
    more.onclick = () => lvChanMore(more, offs); row.append(more);
  }
  const add = document.createElement('button'); add.type = 'button'; add.className = 'lv-chip add'; add.innerHTML = '＋<span> Añadir canal</span>'; add.title = 'Graba y sigue otro canal de Kick, Twitch o YouTube';
  add.onclick = () => lvChanAdd(add); bar.append(add);
  const cfg = document.createElement('button'); cfg.type = 'button'; cfg.className = 'lv-chip ghost'; cfg.innerHTML = '⚙<span> Ajustes del directo</span>'; cfg.title = 'Cuentas de clippers, IA que escucha, quitar canales y carpeta del grabador';
  cfg.onclick = () => $('lvCfg').click(); bar.append(cfg);
  // si la fila ya está pintada con los mismos canales, solo se cambian los minutos: los botones siguen siendo los mismos
  // (rehacerlos cada medio segundo cortaba la animación al pasar el ratón y hacía parpadear)
  const old = st.querySelector(':scope > .lv-cbar'), nb = [...bar.querySelectorAll('button')];
  if (old) {
    const ob = [...old.querySelectorAll('button')], sig = L => L.map(b => b.className + '|' + (b.querySelector('span') || {}).textContent).join('/');
    if (ob.length === nb.length && sig(ob) === sig(nb)) {
      let ch = false;
      nb.forEach((b, i) => { const o = ob[i], e = b.querySelector('em'), oe = o.querySelector('em'); if (e && oe && oe.textContent !== e.textContent) { oe.textContent = e.textContent; ch = true; } if (o.title !== b.title) o.title = b.title; o.onclick = b.onclick; });
      const om = old.querySelector('.lv-chip.more'); if (om) { const oo = offs.map(b => ob[nb.indexOf(b)]).filter(Boolean); om.onclick = () => lvChanMore(om, oo); }
      if (ch) lvChanFit();   // solo se vuelve a medir si ha cambiado algún texto (medir obliga a recolocar la página; si cambia el ancho ya avisa la propia cabecera)
      return;
    }
    old.replaceWith(bar);
  } else st.prepend(bar);
  lvChanFit();
  row.onscroll = () => { lvChanFit.x = row.scrollLeft; lvChanEdges(row); };
}
// ¿caben todos los canales en la fila? Si no, se recogen los que no están en directo; si aun así no caben, la fila se desliza con la rueda
function lvChanFit() {
  const bar = document.querySelector('#livePage .lv-cbar'), row = bar && bar.querySelector('.lv-crow'); if (!row) return;
  const head = bar.closest('.lv-head'), over = () => row.scrollWidth > row.clientWidth + 1;
  bar.classList.remove('folded'); row.classList.remove('ovf'); if (head) head.classList.remove('two', 'ic', 'ic2');
  if (!row.clientWidth && !(head && head.clientWidth)) return;
  // la cabecera va SIEMPRE en una sola fila (nunca baja nada a otra fila). Si no cabe, por orden:
  // 1) los canales sin directo se recogen en «N sin directo»; 2) los botones de arriba se quedan solo con su icono;
  // 3) se esconden los minutos de los canales no elegidos y el «Pronto»; 4) la fila de canales se desliza con la rueda
  const tight = () => over() || row.clientWidth < 140;
  if (tight() && row.querySelector('.more')) bar.classList.add('folded');
  if (tight() && head) head.classList.add('ic');
  if (tight() && head) head.classList.add('ic2');
  row.classList.toggle('ovf', row.scrollWidth > row.clientWidth + 1);
  if (row.classList.contains('ovf')) row.scrollLeft = lvChanFit.x || 0;   // la fila se vuelve a pintar cada poco: se queda donde la dejaste
  lvChanEdges(row);
}
// difuminado en el lado por el que aún quedan canales
function lvChanEdges(row) { row.classList.toggle('atl', row.scrollLeft > 2); row.classList.toggle('atr', row.scrollLeft >= row.scrollWidth - row.clientWidth - 2); }
function lvChanMore(btn, chips) {
  const old = document.querySelector('.lv-morepop'); if (old) { old.remove(); return; }
  const p = document.createElement('div'); p.className = 'lv-morepop'; p.setAttribute('role', 'menu');
  for (const c of chips) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.innerHTML = '<i class="lv-dot"></i><span></span>'; b.lastChild.textContent = c.children[1].textContent; b.title = c.title; b.onclick = () => { close(); c.onclick(); }; p.append(b); }
  const r = btn.getBoundingClientRect(); p.style.left = Math.max(12, Math.min(innerWidth - 260, r.left)) + 'px'; p.style.top = (r.bottom + 8) + 'px';
  document.body.append(p);
  const close = () => { p.remove(); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', esc, true); };
  const out = e => { if (!p.contains(e.target) && !e.target.closest('.lv-chip.more')) close(); };
  const esc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', esc, true);
}
setTimeout(() => {
  const head = document.querySelector('#livePage .lv-head'); if (!head) return;
  try { new ResizeObserver(() => lvChanFit()).observe(head); } catch {}
  // la rueda del ratón sobre los canales los desliza de lado (solo si no caben)
  head.addEventListener('wheel', e => { const row = e.target.closest && e.target.closest('.lv-crow'); if (!row || row.scrollWidth <= row.clientWidth + 1 || e.ctrlKey) return; e.preventDefault(); row.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY); lvChanFit.x = row.scrollLeft; lvChanEdges(row); }, { passive: false });
}, 0);
function lvChanAdd(btn) {
  const old = document.querySelector('.lv-addpop'); if (old) { old.remove(); return; }
  const p = document.createElement('div'); p.className = 'lv-addpop';
  p.innerHTML = '<input type="text" placeholder="westcol, o el enlace de Twitch o YouTube" autocomplete="off" spellcheck="false"><button type="button" class="primary">Añadir</button>';
  const r = btn.getBoundingClientRect(); p.style.left = Math.max(12, Math.min(innerWidth - 340, r.left)) + 'px'; p.style.top = (r.bottom + 8) + 'px';
  document.body.append(p); const inp = p.firstChild, go = p.lastChild; inp.focus();
  const close = () => { p.remove(); document.removeEventListener('pointerdown', out, true); };
  const out = e => { if (!p.contains(e.target) && e.target !== btn) close(); };
  document.addEventListener('pointerdown', out, true);
  const save = async () => {
    const slug = lvSlug(inp.value); if (!lvSlugOk(slug)) { inp.focus(); if (slug) toast('Escribe el nombre del canal de Kick, o pega el enlace del canal de Twitch o YouTube'); return; }
    if (liveWant.includes(slug)) { close(); lvFocusSet(slug); toast(`${lvNick(slug)} ya estaba en tus canales`); return; }
    go.disabled = true;
    try {
      await lvChanEnsure(slug);
      close(); liveRender(); livePoll();
      toast(`${lvShow(slug)} añadido: el grabador lo grabará en cuanto entre en directo`);
    } catch (e) { console.warn(e); go.disabled = false; toast('No se pudo añadir el canal'); }
  };
  go.onclick = save;
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') close(); });
}

// añadir un canal (si ya está, no hace nada) y quitarlo: el grabador graba todos los canales que tengas
async function lvChanEnsure(slug) {
  for (const c of clients) if (lvSlug((await getLive(c)).kick) === slug) { if (!liveWant.includes(slug)) liveWant.push(slug); return c; }
  let cl = null; for (const c of clients) { if (!lvSlug((await getLive(c)).kick)) { cl = c; break; } }   // si hay un hueco vacío se usa ese
  if (!cl) { cl = { id: 'c' + Date.now().toString(36), name: lvNick(slug), created: Date.now(), tg: groupOf(clients[0].id), chan: true }; clients.push(cl); }
  else if (cl !== clients[0]) cl.name = lvNick(slug);
  await saveClients();
  const L = await getLive(cl); await saveLive(cl, { ...L, kick: slug });
  if (!liveWant.includes(slug)) liveWant.push(slug);
  await writeLiveConfig();
  return cl;
}
async function lvChanDrop(slug) {
  for (const c of clients.slice()) {
    if (lvSlug((await getLive(c)).kick) !== slug) continue;
    if (c === clients[0]) { const L = await getLive(c); await saveLive(c, { ...L, kick: '' }); }
    else clients = clients.filter(x => x !== c);
  }
  await saveClients(); liveWant = liveWant.filter(x => x !== slug); if (lvFocus === slug) lvFocus = '';
  await writeLiveConfig();
}
