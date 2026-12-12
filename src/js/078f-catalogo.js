/* ---------- Catálogo: tus cuentas y los clips que les están petando ----------
   Pones las cuentas que quieres vigilar (TikTok o YouTube). Cortex (con el grabador) lee lo último que ha subido cada una
   y compara cada vídeo con lo normal de ESA cuenta: si tiene muchas más visitas de las que suele, sale aquí con su «×N».
   Desde cada clip: «Editar del directo» busca ese momento en el directo original del streamer y abre ESE trozo (sin la edición del clipper);
   «Editar este clip» abre el vídeo del clipper tal cual. Se guarda en este ordenador; se puede revisar sola cada hora. */
const CT = { busy: false, items: [], at: 0, loaded: false, seen: [], nuevos: [], mine: [], job: null, errs: new Map(), clips: new Map(), ready: new Map(), wait: new Map() };   // seen: los que ya salieron alguna vez · nuevos: los que salieron por primera vez en la última revisión
const CT_T = [['6', '6 h'], ['12', '12 h'], ['24', '24 h'], ['72', '3 días'], ['168', '7 días'], ['all', 'Todo'], ['c', 'Personalizado']];
const ctWin = () => { const v = ezPref('ctWin'); return CT_T.some(x => x[0] === v) ? v : 'all'; };
const ctHrs = () => Math.min(24 * 21, Math.max(1, Math.round(+ezPref('ctHrs') || 48)));   // «Personalizado»: las últimas N horas
const ctWinH = () => { const w = ctWin(); return w === 'all' ? 0 : w === 'c' ? ctHrs() : +w; };
const ctInWin = x => { const h = ctWinH(); return !h || (x.ts && Date.now() / 1000 - x.ts <= h * 3600); };
const ctWinTxt = () => { const h = ctWinH(); return !h ? '' : h < 48 ? `las últimas ${h} h` : `los últimos ${Math.round(h / 24)} días`; };
const ctSort = () => ezPref('ctSort') === 'reciente' ? 'reciente' : 'viral';
const ctAccs = () => { try { return JSON.parse(ezPref('ctAccs') || '[]').filter(Boolean); } catch { return []; } };
const CT_X = [0, 1.5, 2, 3, 4];   // 0 = «Todos»: se ven todos los clips; el ×N es solo un filtro
const ctThr = () => { const v = ezPref('ctThr'); return v != null && v !== '' && CT_X.includes(+v) ? +v : 0; };
// «@usuario», «usuario», tiktok.com/@usuario, youtube.com/@canal → lo que se guarda
function ctNorm(v) {
  v = String(v || '').trim(); if (!v) return '';
  let m = /tiktok\.com\/@([\w.]{2,40})/i.exec(v); if (m) return '@' + m[1].toLowerCase();
  m = /youtube\.com\/(@[\w.-]{2,60}|channel\/UC[\w-]{20,})/i.exec(v); if (m) return 'https://www.youtube.com/' + m[1] + '/shorts';
  if (/^https?:\/\//i.test(v)) return v;
  m = /^@?([\w.]{2,40})$/.exec(v); return m ? '@' + m[1].toLowerCase() : '';
}
const ctName = a => a.startsWith('@') ? a : (/youtube\.com\/(@[\w.-]+)/i.exec(a) || [, a])[1];
const ctAccOf = x => { const u = String(x.url || ''), a = String(x.acc || '');
  let m = /tiktok\.com\/@([\w.]+)/i.exec(u); if (m) return '@' + m[1].toLowerCase();
  m = /youtube\.com\/(@[\w.-]+)/i.exec(a); if (m) return m[1].toLowerCase();
  return a ? '@' + a.replace(/^@/, '').toLowerCase() : '?'; };
const ctMed = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
// lo normal de cada cuenta: la MEDIA de visitas de sus vídeos con al menos un día (los de hoy aún están subiendo);
// si tiene pocos, la de todos. Cada vídeo: visitas ÷ la media de la cuenta (sin contarse a sí mismo).
function ctScore(items) {
  const now = Date.now() / 1000, by = new Map();
  for (const x of items) { const k = ctAccOf(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const out = [];
  for (const [acc, arr] of by) {
    for (const x of arr) {
      const others = arr.filter(y => y !== x), old = others.filter(y => y.ts && now - y.ts > 86400);
      const L = (old.length >= 4 ? old : others).map(y => +y.views || 0), base = L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0;
      out.push({ ...x, acc, base, x: base > 0 ? (+x.views || 0) / base : 0, n: arr.length });
    }
  }
  return out;
}
// los que van por encima de lo normal (con el umbral elegido)
const ctHot = () => { const t = ctThr(); return ctScore(CT.items).filter(x => !t || (x.x >= t && (+x.views || 0) >= 1000 && x.n >= 4)); };
function ctFmt(n) { n = +n || 0; return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : String(n); }
function ctAge(ts) { const h = (Date.now() / 1000 - (+ts || 0)) / 3600; return !ts ? '' : h < 1 ? 'hace menos de 1 h' : h < 24 ? 'hace ' + Math.round(h) + ' h' : 'hace ' + Math.round(h / 24) + ' d'; }
function ctSay(t, kind) { const s = $('ctSt'); if (!s) return; s.textContent = t || ''; s.dataset.k = kind || ''; }
async function ctLoad() { if (CT.loaded) return; CT.loaded = true; try { const o = await kv.get('catalogo'); if (o && Array.isArray(o.items)) { CT.items = o.items; CT.at = o.at || 0; CT.seen = o.seen || []; CT.nuevos = o.nuevos || []; } } catch {} }
function ctAccsRender() {
  const box = $('ctAccs'); if (!box) return; box.innerHTML = '';
  const accs = ctAccs();
  if (!accs.length) { box.innerHTML = '<span class="hint">Aún no hay cuentas. Añade las cuentas de clippers o de streamers que quieras vigilar.</span>'; return; }
  for (const a of accs) {
    const c = document.createElement('span'); c.className = 'ct-acc';
    c.innerHTML = '<b></b><button type="button" aria-label="Quitar">×</button>'; c.querySelector('b').textContent = ctName(a);
    c.querySelector('button').onclick = () => { ezPref('ctAccs', JSON.stringify(ctAccs().filter(x => x !== a))); ctAccsRender(); ctListRender(); };
    box.append(c);
  }
}
function ctListRender() {
  const box = $('ctList'); if (!box) return; box.innerHTML = ''; ctListTok++;
  const accs = new Set(ctAccs().map(a => ctName(a).toLowerCase())), thr = ctThr();
  const nw = new Set(CT.nuevos);
  const hot = ctHot().filter(x => accs.has(String(x.acc).toLowerCase()) && ctInWin(x)).sort(ctSort() === 'reciente' ? (a, b) => (b.ts || 0) - (a.ts || 0) : (a, b) => (nw.has(b.url) - nw.has(a.url)) || b.x - a.x);   // más virales (los nuevos primero) o más recientes
  if (!CT.items.length) { box.innerHTML = '<p class="hint ct-empty">Pulsa «Revisar ahora» para leer lo último de tus cuentas.</p>'; return; }
  if (!hot.length) { box.innerHTML = `<p class="hint ct-empty">${thr ? `Ningún clip de tus cuentas ${ctWinH() ? 'subido en ' + ctWinTxt() + ' ' : ''}está por encima de ×${String(thr).replace('.', ',')} de su media.` : `Ningún clip de tus cuentas ${ctWinH() ? 'subido en ' + ctWinTxt() : 'todavía'}.`}</p>`; return; }
  // por tandas: los 48 primeros ya; el resto (hasta 200) se añade enseguida, de 48 en 48, sin parar la página (antes, los 200 de golpe: tirón al abrir el Catálogo)
  const tok = ctListTok, all = hot.slice(0, 200);
  const add = from => {
    if (tok !== ctListTok) return; const fr = document.createDocumentFragment();
    for (const x of all.slice(from, from + 48)) fr.append(mk(x));
    box.append(fr); if (from + 48 < all.length) setTimeout(() => add(from + 48), 40);
  };
  const mk = x => {
    const c = document.createElement('article'); c.className = 'ct-c';
    if (nw.has(x.url)) c.classList.add('nuevo');
    c.dataset.url = x.url; c._x = x;
    c.innerHTML = `<div class="ct-th">${x.thumb ? '<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : ''}${nw.has(x.url) ? '<span class="ct-new">Nuevo</span>' : ''}${x.base > 0 && x.n >= 2 ? `<span class="ct-x${x.x < 1.5 ? ' lo' : ''}" title="Veces su media de visitas">×${x.x >= 10 ? Math.round(x.x) : x.x.toFixed(1).replace('.', ',')}</span>` : ''}${x.dur ? `<span class="ct-d">${Math.round(x.dur)} s</span>` : ''}</div>
      <div class="ct-b"><span class="ct-acc2"></span><span class="ct-v"><b>${ctFmt(x.views)}</b> visitas · media ${ctFmt(x.base)}</span><span class="ct-ds"></span><span class="ct-ag">${ctAge(x.ts)}</span>
      <div class="ct-ft"></div></div>`;
    if (x.thumb) c.querySelector('img').src = x.thumb;
    c.querySelector('.ct-acc2').textContent = x.acc; c.querySelector('.ct-ds').textContent = String(x.desc || '').slice(0, 110);
    ctFoot(c, x);
    return c;
  };
  add(0);
}
let ctListTok = 0;
// «Editar este clip»: el vídeo del clipper se abre en el editor como si pegaras el enlace en el Inicio
async function ctEdit(x) { if (!x || !x.url) return; await newClip(); $('ezLinkUrl').value = x.url; $('ezLinkGo').click(); }

/* ---------- «Editar del directo»: del clip del clipper al trozo del directo original ----------
   1) de qué streamer es (por el nombre de la cuenta o el texto; si no se sabe, se pregunta y se recuerda para esa cuenta);
   2) el grabador busca ese momento en lo que grabó este ordenador o, si no, en el directo guardado de Kick/Twitch/YouTube (por el sonido);
   3) se abre ese trozo del directo, ya recortado donde lo cortó el clipper y con margen para ajustar. */
const CT_GRAB = 46;   // versión del grabador que sabe buscar el directo original y decir «sigue en directo»
const ctWhoMap = () => { try { const o = JSON.parse(ezPref('ctWho') || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
function ctWhoSet(acc, slug) { const m = ctWhoMap(); if (slug) m[acc] = slug; else delete m[acc]; ezPref('ctWho', JSON.stringify(m)); }
const ctFlat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// el canal del streamer de un clip: lo que elegiste para esa cuenta; si no, el canal tuyo que sale en el nombre de la cuenta o en el texto
function ctWhoOf(x) {
  const saved = ctWhoMap()[x.acc]; if (saved) return saved;
  const hit = t => CT.mine.filter(s => { const n = ctFlat(lvNick(s)); return n.length >= 3 && t.includes(n); });
  const a = hit(ctFlat(x.acc)); if (a.length === 1) return a[0];
  const d = hit(ctFlat(x.desc)); return d.length === 1 ? d[0] : '';
}
const ctWhoName = s => lvNick(s) + (lvPlat(s) === 'kick' ? '' : ' · ' + LV_PLAT[lvPlat(s)]);
function ctErr(code, msg, extra) { const e = new Error(msg || code); e.code = code; e.extra = extra || null; return e; }
// ventanita: ¿de qué streamer es este clip? → el canal elegido (o null). Se recuerda para esa cuenta.
function ctAskWho(x) {
  return new Promise(res => {
    const prev = document.activeElement, bk = document.createElement('div'); bk.className = 'ok-bk';
    bk.innerHTML = '<div class="ok-card ct-ask" role="dialog" aria-modal="true" aria-labelledby="ctAskT"><strong id="ctAskT">¿De qué streamer es este clip?</strong><p></p><div class="ct-ask-l"></div><div class="ct-ask-o"><input type="text" autocomplete="off" spellcheck="false" aria-label="Otro canal" placeholder="Otro: nombre o enlace de Kick, Twitch o YouTube"><button type="button" class="primary">Usar</button></div><div class="ok-btns"><button type="button" class="ok-no">Cancelar</button></div></div>';
    bk.querySelector('p').textContent = `Busco el momento en su directo. Lo recuerdo para los próximos clips de ${x.acc}.`;
    const done = v => { document.removeEventListener('keydown', key, true); bk.remove(); try { prev && prev.focus && prev.focus(); } catch {} if (v) { ctWhoSet(x.acc, v); ctListRender(); } res(v || null); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
    const L = bk.querySelector('.ct-ask-l'), cur = ctWhoOf(x);
    for (const s of CT.mine) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ct-ask-b' + (s === cur ? ' on' : ''); b.innerHTML = '<b></b><em></em>'; b.firstChild.textContent = lvNick(s); b.lastChild.textContent = LV_PLAT[lvPlat(s)]; b.onclick = () => done(s); L.append(b); }
    if (!CT.mine.length) { const h = document.createElement('span'); h.className = 'hint'; h.textContent = 'Aún no sigues a ningún canal en «En directo». Escribe aquí abajo el canal del streamer.'; L.append(h); }
    const inp = bk.querySelector('input'), use = () => { const v = lvSlug(inp.value); if (!v || !lvSlugOk(v)) { toast('Escribe el nombre del canal o pega su enlace'); inp.focus(); return; } done(v); };
    bk.querySelector('.ct-ask-o button').onclick = use; inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') use(); if (e.key === 'Escape') done(null); });
    bk.querySelector('.ok-no').onclick = () => done(null); bk.addEventListener('pointerdown', e => { if (e.target === bk) done(null); });
    document.addEventListener('keydown', key, true); document.body.append(bk); (L.querySelector('button') || inp).focus();
  });
}
// el pie de cada tarjeta: los botones; mientras se busca, el progreso con «Cancelar»; si no ha ido, el motivo y qué puedes hacer
function ctFoot(c, x) {
  const ft = c.querySelector('.ct-ft'); if (!ft) return; ft.innerHTML = '';
  const J = CT.job && CT.job.url === x.url ? CT.job : null, E = J ? null : CT.errs.get(x.url);
  const btn = (cls, txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = txt; b.onclick = fn; return b; };
  if (J) {
    const pg = document.createElement('div'); pg.className = 'ct-pg'; pg.setAttribute('role', 'status');
    pg.innerHTML = '<span class="ct-pm"></span><div class="ct-pb"><i></i></div>'; pg.firstChild.textContent = J.msg || 'Preparando…';
    const bar = pg.querySelector('.ct-pb'); if (J.p > 0) bar.firstChild.style.width = Math.round(Math.min(1, J.p) * 100) + '%'; else bar.classList.add('run');
    pg.append(btn('ct-stop', 'Cancelar', () => ctStop())); ft.append(pg); return;
  }
  const W = J ? null : CT.wait.get(x.url);
  if (W) {   // el directo sigue en marcha y ese trozo aún no se puede bajar: se dice tal cual y se reintenta solo
    const wt = document.createElement('div'); wt.className = 'ct-er ct-wt'; wt.setAttribute('role', 'status');
    const m = document.createElement('span'); m.textContent = W.msg; wt.append(m);
    const bt = document.createElement('div'); bt.className = 'ct-bt col';
    bt.append(btn('ct-re', 'Reintentar ahora', () => ctEditLive(x)), btn('ct-pick', 'Elegir el vídeo del directo', () => ctPickRaw(x)), btn('ct-cls', 'Dejar de esperar', () => { ctWaitDel(x.url); ctFootPaint(x.url); }));
    wt.append(bt); ft.append(wt); return;
  }
  if (E) {
    const er = document.createElement('div'); er.className = 'ct-er'; er.setAttribute('role', 'alert');
    const m = document.createElement('span'); m.textContent = E.msg; er.append(m);
    const bt = document.createElement('div'); bt.className = 'ct-bt col';
    if (E.code !== 'dir') bt.append(btn('primary ct-pick', 'Elegir el vídeo del directo', () => ctPickRaw(x)));
    bt.append(btn('ct-re', 'Reintentar', () => ctEditLive(x)));
    if (E.code === 'nodirecto' || E.code === 'nomomento') bt.append(btn('ct-chg', 'Es de otro streamer', async () => { if (await ctAskWho(x)) ctEditLive(x); }));
    bt.append(btn('ct-cls', 'Cerrar', () => { CT.errs.delete(x.url); ctFootPaint(x.url); }));
    er.append(bt); ft.append(er); return;
  }
  const R = CT.ready.get(x.url);
  if (R) {   // se encontró mientras estabas en otra cosa: se abre cuando tú quieras
    const ok = document.createElement('div'); ok.className = 'ct-er ct-ok'; ok.setAttribute('role', 'status');
    const m = document.createElement('span'); m.textContent = 'Encontrado: el trozo del directo está listo.'; ok.append(m);
    const bt = document.createElement('div'); bt.className = 'ct-bt col';
    bt.append(btn('primary ct-open', 'Abrir en el editor', () => { CT.ready.delete(x.url); ctFootPaint(x.url); ctOpen(x, R); }), btn('ct-cls', 'Cerrar', () => { CT.ready.delete(x.url); ctFootPaint(x.url); }));
    ok.append(bt); ft.append(ok); return;
  }
  const who = ctWhoOf(x), w = btn('ct-who', '', async () => { await ctAskWho(x); });
  w.title = 'De qué streamer es este clip (se recuerda para esta cuenta)';
  if (who) { w.innerHTML = 'Directo de <b></b> · <u>cambiar</u>'; w.querySelector('b').textContent = ctWhoName(who); } else w.innerHTML = '<u>¿De qué streamer es?</u>';
  const bt = document.createElement('div'); bt.className = 'ct-bt';
  const dir = btn('primary ct-dir', 'Editar del directo', () => ctEditLive(x)); dir.title = 'Busca este momento en el directo original del streamer y abre ese trozo, sin la edición del clipper';
  const ed = btn('ct-ed', 'Editar este clip', () => ctEdit(x)); ed.title = 'Abre el vídeo del clipper tal cual';
  bt.append(dir, ed, btn('ct-see', 'Ver', () => window.open(x.url, '_blank', 'noopener')));
  ft.append(w, bt);
}
function ctFootPaint(url) { for (const c of document.querySelectorAll('#ctList .ct-c')) if (c.dataset.url === url && c._x) ctFoot(c, c._x); }
function ctStop() { const J = CT.job; if (!J) return; J.stop = true; try { J.halt && J.halt(); } catch {} CT.job = null; ctFootPaint(J.url); }
async function ctWait(J, ms) { await sleep(ms); if (J.stop) throw ctErr('cancelado'); }
// el clip del clipper, descargado por el grabador (los últimos se guardan por si reintentas)
async function ctClip(x, say) {
  if (CT.clips.has(x.url)) return CT.clips.get(x.url);
  let r; try { r = await grabFetch(x.url, null, null, (m, p) => say(/grabador|cola/i.test(m) ? m : 'Descargando el clip…', p || null)); }
  catch (e) { throw ctErr('clip', 'No he podido descargar el clip: ' + String(e.message || e).replace(/^no se pudo descargar:?\s*/i, '')); }
  const c = { file: r.file, path: (r.out && r.out.file) || '' };
  CT.clips.set(x.url, c); if (CT.clips.size > 6) CT.clips.delete(CT.clips.keys().next().value);
  return c;
}
// pedir al grabador que busque el clip en el directo y esperar a que conteste (va diciendo por dónde va)
async function ctAskOrig(body, J, say) {
  const d = await getLiveDir(true); if (!d) throw ctErr('dir', 'Elige la carpeta del grabador en Ajustes → Directo.');
  const viv = async () => { try { return JSON.parse((await rtext(d, 'descargas/vivo.json')) || 'null'); } catch { return null; } };
  for (let i = 0; ; i++) {
    const v = await viv(), on = v && Date.now() / 1000 - v.t < 20;
    if (on && (v.v || 0) >= CT_GRAB) break;
    if (J.auto) throw ctErr('luego');   // reintento solo: si el grabador no está, se prueba en la siguiente vuelta
    say(on ? 'Hay una versión nueva del Grabador Cortex: cierra su ventana negra y vuelve a abrir «Grabador Cortex.bat». Yo espero…' : 'Abre el Grabador Cortex y deja su ventana abierta. Yo espero…');
    if (i >= 300) throw ctErr('grab', 'El grabador no se ha abierto. Ábrelo y prueba otra vez.');
    await ctWait(J, 2000);
  }
  const id = 'o' + Date.now().toString(36), dd = await d.getDirectoryHandle('descargas', { create: true }), rq = await dd.getDirectoryHandle('req', { create: true });
  J.halt = () => { wfile(rq, id + '.stop', '1').catch(() => {}); };
  await wfile(rq, id + '.json', JSON.stringify({ kind: 'original', ...body }));
  const t0 = Date.now(); let seen = false;
  for (;;) {
    await ctWait(J, 1200);
    let o = null; try { o = JSON.parse((await rtext(dd, 'out/' + id + '.json')) || 'null'); } catch {}
    if (!o) { if (!seen && Date.now() - t0 > 60000) throw ctErr('tarde', 'El grabador no responde. ¿Sigue abierta su ventana?'); continue; }
    seen = true;
    if (o.status === 'done') return o;
    if (o.status === 'error') throw ctErr(o.code || 'fallo', o.error || 'No ha ido', o);
    if (o.msg) say(o.msg, o.p);
    if (Date.now() - t0 > 45 * 60000) { J.halt(); throw ctErr('tarde', 'Está tardando demasiado y lo he parado. Prueba otra vez o elige el vídeo del directo.'); }
  }
}
// dónde empieza y acaba el clip dentro de «raw», afinado con la huella del audio (la misma de «Replicar un viral»).
// hint = {off, dur}: dónde dijo el grabador; sin hint (vídeo elegido a mano), si no se encuentra es un error.
async function ctRange(raw, clip, hint, say) {
  let m = null;
  try {
    const R = await fpOfFile(raw, p => say(hint ? 'Ajustando el principio y el final…' : `Escuchando el vídeo del directo… ${Math.round(p * 100)} %`, hint ? null : p));
    const C = await fpOfClip(clip);
    m = await fpMatch(R, C, p => say(hint ? 'Ajustando el principio y el final…' : 'Buscando el momento…', hint ? null : p));
  } catch (e) {
    if (!hint) throw ctErr('archivo', e.message === 'NOFOUND' ? 'El clip no está en ese vídeo. ¿Es el directo de ese día? Si el clip va acelerado o con la voz cambiada, no se puede encontrar por el sonido.'
      : e.message === 'SHORT' ? 'El clip es demasiado corto para buscarlo por el sonido.' : e.message === 'SILENT' ? 'El clip casi no tiene sonido: no puedo buscarlo.' : 'No puedo leer ese vídeo: ' + e.message);
    console.warn('catálogo: afinar', e);
  }
  if (m && m.pieces.length && m.cover >= 0.3) {
    const a = Math.min(...m.pieces.map(g => g.s)), b = Math.max(...m.pieces.map(g => g.e));
    if (!hint || b - a >= 0.5 * hint.dur) return [a, b];
  }
  if (!hint) throw ctErr('archivo', 'El clip no está en ese vídeo. ¿Es el directo de ese día? Si el clip va acelerado o con la voz cambiada, no se puede encontrar por el sonido.');
  return [Math.max(0, hint.off), hint.off + hint.dur];
}
const CT_WHY = {
  nodirecto: (n, e) => `No encuentro el directo de ${n} de ese día: ni grabado en este ordenador ni guardado en su canal. Si lo tienes en un archivo, elígelo.`,
  nomomento: (n, e) => `El clip no está en lo que he escuchado de ${n}${e && e.visto && e.visto.length ? ' (' + e.visto.slice(0, 3).join(', ') + ')' : ''}. Puede ser de otro streamer, de un directo más antiguo o llevar la voz cambiada o acelerada.`,
};
/* ---------- el directo sigue en marcha ----------
   Kick no deja bajar lo ya emitido hasta que el directo termina. Si el trozo no está grabado en este ordenador, la tarjeta lo dice
   y Cortex vuelve a probar él solo cada pocos minutos (también si cierras y vuelves a abrir), hasta que la plataforma publique el directo. */
const CT_RETRY = 4 * 60 * 1000, CT_WAIT_MAX = 36 * 3600 * 1000;
const ctRecOn = () => ezPref('ctRec') !== '0';
const ctRecH = () => Math.min(72, Math.max(1, Math.round(+ezPref('ctRecH') || 24)));
const ctRecGb = () => Math.min(2000, Math.max(2, Math.round(+ezPref('ctRecGb') || 40)));
function ctWaitMsg(slug, extra) {
  const pl = LV_PLAT[(extra && extra.plat) || lvPlat(slug)] || 'La plataforma';
  return `Ese trozo pasó antes de que Cortex empezara a grabar a ${lvNick(slug)}. ${pl} no deja bajarlo hasta que termine el directo; cuando termine, Cortex lo reintentará solo.`
    + (ctRecOn() ? '' : ' Para tenerlo al momento la próxima vez, enciende en Ajustes «Grabar solos los directos de los streamers del Catálogo».');
}
function ctWaitSave() { ezPref('ctWait', JSON.stringify([...CT.wait].slice(-6).map(([url, W]) => ({ url, slug: W.slug, t0: W.t0, plat: W.plat })))); }
function ctWaitSet(x, slug, extra) {
  const old = CT.wait.get(x.url), plat = (extra && extra.plat) || (old && old.plat) || lvPlat(slug);
  CT.wait.set(x.url, { slug, plat, t0: old ? old.t0 : Date.now(), next: Date.now() + CT_RETRY, n: old ? old.n : 0, msg: ctWaitMsg(slug, { plat }) });
  ctWaitSave();
}
function ctWaitDel(url) { if (CT.wait.delete(url)) ctWaitSave(); }
function ctWaitLoad() {
  let L = []; try { L = JSON.parse(ezPref('ctWait') || '[]'); } catch {}
  for (const w of Array.isArray(L) ? L : []) if (w && w.url && w.slug && Date.now() - w.t0 < CT_WAIT_MAX && CT.items.some(x => x.url === w.url))
    CT.wait.set(w.url, { slug: w.slug, plat: w.plat || lvPlat(w.slug), t0: w.t0, next: Date.now() + 60000, n: 0, msg: ctWaitMsg(w.slug, { plat: w.plat }) });
}
// cada poco: si a algún clip en espera le toca, se vuelve a buscar (de uno en uno y sin quitarte lo que estés haciendo)
async function ctWaitTick() {
  if (CT.job || exporting || !CT.wait.size) return;
  const now = Date.now();
  for (const [url, W] of [...CT.wait]) {
    const x = ctScore(CT.items.filter(i => i.url === url))[0];
    if (!x || now - W.t0 > CT_WAIT_MAX) { ctWaitDel(url); ctFootPaint(url); continue; }
    if (now < W.next) continue;
    W.next = now + CT_RETRY; W.n++;
    return ctEditLive(x, true);
  }
}
// a quién graba solo el grabador: los streamers de los clips de tu Catálogo (el que elegiste para cada cuenta o el que Cortex reconoce), los de más clips primero
let ctStrMemo = ['', []];
function ctStreamers() {
  const key = [CT.at, CT.items.length, ezPref('ctWho'), ezPref('ctAccs'), CT.mine.join()].join('|');
  if (ctStrMemo[0] === key) return ctStrMemo[1];
  const accs = new Set(ctAccs().map(a => ctName(a).toLowerCase())), who = ctWhoMap(), n = new Map();
  for (const a of accs) if (who[a]) n.set(who[a], 0);
  for (const x of CT.items) { const acc = ctAccOf(x); if (!accs.has(String(acc).toLowerCase())) continue; const s = ctWhoOf({ acc, desc: x.desc }); if (s) n.set(s, (n.get(s) || 0) + 1); }
  ctStrMemo = [key, [...n].sort((a, b) => b[1] - a[1]).map(e => e[0]).filter(s => lvSlugOk(s)).slice(0, 12)];
  return ctStrMemo[1];
}
// lo que se le dice al grabador (en su config.json): si graba solo, a quién, cuántas horas guarda y cuánto disco como mucho
async function ctAutoCfg() {
  await ctLoad(); if (!CT.mine.length) { try { CT.mine = await lsMineSlugs(); } catch {} }
  return { grabar: ctRecOn(), canales: ctStreamers(), horas: ctRecH(), gb: ctRecGb() };
}
// Ajustes → Catálogo: el interruptor, las horas y el tope de disco (y qué se está grabando ahora)
function ctSetRender() {
  const host = $('setLiveHost'); if (!host) return;
  let c = $('setCat');
  if (!c) {
    c = document.createElement('div'); c.className = 'agent set-card'; c.id = 'setCat';
    c.innerHTML = '<div class="agent-h"><strong>Catálogo</strong><span class="hint">Para que «Editar del directo» tenga el trozo al momento, aunque el directo siga en marcha.</span></div>'
      + '<label class="toggle"><input type="checkbox" id="ctRec"><span></span>Grabar solos los directos de los streamers del Catálogo</label>'
      + '<div class="ct-rec"><label class="f">Horas que se guardan de cada streamer<input type="number" id="ctRecH" min="1" max="72" step="1"></label><label class="f">Tope en el disco (GB)<input type="number" id="ctRecGb" min="2" max="2000" step="1"></label></div>'
      + '<p class="hint" id="ctRecSt"></p>';
    host.after(c);
    $('ctRec').onchange = () => { ezPref('ctRec', $('ctRec').checked ? '1' : '0'); ctSetRender(); };
    for (const [id, k] of [['ctRecH', 'ctRecH'], ['ctRecGb', 'ctRecGb']]) { $(id).onkeydown = e => e.stopPropagation(); $(id).onchange = () => { const v = Math.round(+$(id).value); if (v >= 1) ezPref(k, String(v)); ctSetRender(); }; }
  }
  $('ctRec').checked = ctRecOn(); c.querySelector('.ct-rec').classList.toggle('off', !ctRecOn());
  if (document.activeElement !== $('ctRecH')) $('ctRecH').value = ctRecH();
  if (document.activeElement !== $('ctRecGb')) $('ctRecGb').value = ctRecGb();
  ctSetState();
}
async function ctSetState() {
  const st = $('ctRecSt'); if (!st) return;
  const base = 'Se graba a 720p como mucho (más o menos 1–1,5 GB por hora y streamer) mientras Cortex o el grabador estén abiertos, tres directos a la vez como mucho. Lo más viejo se borra solo; tus grabaciones de «En directo» no se tocan.';
  let a = null; try { const d = await getLiveDir(false); if (d) a = JSON.parse((await rtext(d, 'descargas/auto.json')) || 'null'); } catch {}
  let now = '';
  if (ctRecOn() && a && Date.now() / 1000 - a.t < 90) {
    const rec = (a.rec || []).map(r => lvNick(r.slug)), n = (a.canales || []).length;
    now = (rec.length ? 'Grabando ahora: ' + rec.join(', ') + '. ' : n ? `Vigilando ${n} ${n === 1 ? 'streamer' : 'streamers'}; ahora ninguno está en directo. ` : 'Aún no hay streamers: salen de los clips de tu Catálogo («Directo de…» en cada tarjeta). ')
      + (a.gb ? `Ocupa ${String(a.gb).replace('.', ',')} GB. ` : '');
  }
  st.textContent = now + base;
}

// un trabajo de «Editar del directo» sobre una tarjeta: progreso, cancelar y, si falla, el motivo en la tarjeta
async function ctJob(x, slug, work, auto) {
  if (CT.job) { toast('Ya estoy buscando otro clip en su directo: espera a que acabe o cancélalo'); return; }
  CT.errs.delete(x.url);
  const J = CT.job = { url: x.url, msg: '', p: null, stop: false, auto: !!auto };
  const say = (m, p) => { if (CT.job !== J) return; J.msg = m; J.p = p == null ? null : p; ctFootPaint(x.url); };
  try {
    const r = await work(J, say);
    if (J.stop || CT.job !== J) return;
    CT.job = null; ctWaitDel(x.url);
    // si mientras tanto te has ido a otra cosa (editando otro clip, otra sección), no se te quita de las manos: queda listo en la tarjeta
    // (y lo que Cortex ha reintentado él solo nunca te cambia de pantalla)
    const here = !auto && !$('home').hidden && homeSec === 'catalogo' && !exporting;
    if (!here) { CT.ready.set(x.url, r); if (CT.ready.size > 4) CT.ready.delete(CT.ready.keys().next().value); ctFootPaint(x.url); toastLong(auto ? `Ya está el trozo del directo de ${lvNick(slug || '')}: ábrelo desde el Catálogo.` : 'El trozo del directo ya está listo: ábrelo desde el Catálogo.', auto ? 15000 : 8000); return; }
    ctFootPaint(x.url);
    await ctOpen(x, r);
  } catch (e) {
    if (CT.job !== J) return;   // se canceló: la tarjeta ya está como antes
    CT.job = null;
    if (e.code === 'endirecto') ctWaitSet(x, slug, e.extra);   // sigue en directo: se queda esperando y se reintenta solo
    else if (auto && !['nodirecto', 'nomomento', 'bajar'].includes(e.code)) { /* reintento solo que no ha podido ni preguntar (grabador cerrado…): se prueba en la siguiente vuelta */ }
    else if (e.code !== 'cancelado') { ctWaitDel(x.url); console.warn('catálogo: directo', e); const f = CT_WHY[e.code]; CT.errs.set(x.url, { code: e.code || 'fallo', msg: f ? f(lvNick(slug || ''), e.extra) : String(e.message || e) }); }
    ctFootPaint(x.url);
  }
}
async function ctOpen(x, r) {
  await newClip();
  await ezInsertFile(r.raw, r.rng);
  try { clipMeta.catalogo = { url: x.url, acc: x.acc, ...(r.info || {}) }; } catch {}
}
async function ctEditLive(x, auto) {
  if (!x || !x.url) return;
  if (CT.job && CT.job.auto && !auto) ctStop();   // lo que tú pides va antes que un reintento de Cortex
  if (CT.job) { if (!auto) toast('Ya estoy buscando otro clip en su directo: espera a que acabe o cancélalo'); return; }
  let slug = (auto && CT.wait.get(x.url) || {}).slug || ctWhoOf(x);
  if (!slug) { if (auto) return; slug = await ctAskWho(x); if (!slug) return; }
  return ctJob(x, slug, async (J, say) => {
    say('Descargando el clip…');
    const clip = await ctClip(x, say); if (J.stop) throw ctErr('cancelado');
    say(`Buscando el directo de ${lvNick(slug)}…`);
    const o = await ctAskOrig({ clip: clip.path, slug, ts: x.ts || 0, url: x.url }, J, say);
    const f = await fileAt(await getLiveDir(false), o.file);
    const raw = new File([f], `${lvNick(slug)}_directo_${clockOf(o.en || 0).replace(/:/g, '-')}.mp4`, { type: 'video/mp4' });
    say('Ajustando el principio y el final…', 0.95);
    const rng = await ctRange(raw, clip.file, { off: +o.offset || 0, dur: +o.dur || x.dur || 20 }, say);
    return { raw, rng, info: { slug, donde: o.donde, en: o.en, inicio: o.inicio, vod: o.vod || '' } };
  }, auto);
}
// «Elegir el vídeo del directo»: si tienes el directo en un archivo, se busca el clip dentro (en este ordenador, sin el grabador)
function ctPickRaw(x) {
  let inp = $('ctRawFile'); if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = 'ctRawFile'; inp.accept = 'video/*,.mkv,.mp4,.mov,.webm'; inp.hidden = true; document.body.append(inp); }
  inp.value = ''; inp.onchange = () => { const f = inp.files[0]; if (f) ctFromFile(x, f); }; inp.click();
}
async function ctFromFile(x, raw) {
  return ctJob(x, ctWhoOf(x), async (J, say) => {
    say('Descargando el clip…');
    const clip = await ctClip(x, say); if (J.stop) throw ctErr('cancelado');
    const rng = await ctRange(raw, clip.file, null, say);
    return { raw, rng, info: { donde: 'archivo' } };
  });
}
async function ctRun(auto) {
  if (CT.busy) return; const accs = ctAccs(); if (!accs.length) { if (!auto) { ctSay('Añade al menos una cuenta', 'off'); $('ctIn').focus(); } return; }
  CT.busy = true; $('ctGo').disabled = true; ctSay('Leyendo lo último de ' + accs.length + (accs.length === 1 ? ' cuenta…' : ' cuentas…'), 'busy');
  try {
    const r = await dlAsk({ kind: 'perfil', accounts: accs.map(a => a.startsWith('@') ? a.slice(1) : a), max: 30 }, 420000, m => ctSay(m, 'busy'));
    if (r.err) { ctSay(r.err === 'grab' ? 'Abre el grabador de Cortex para revisar las cuentas' : r.err === 'dir' ? 'Elige la carpeta del grabador en Ajustes → Directo' : 'No ha ido. Prueba otra vez en un rato', 'off'); return; }
    const got = (r.items || []).map(x => ({ id: String(x.id), url: x.url, acc: x.acc, desc: x.desc, ts: +x.ts || 0, views: +x.views || 0, likes: +x.likes || 0, dur: x.dur, thumb: x.thumb || '' })).filter(x => x.url);
    // el sonido de cada vídeo leído va a «Música viral → De tu Catálogo» (sea viral o no)
    try { await mcFeed((r.items || []).filter(x => x && x.url).map(x => ({ id: String(x.id), url: x.url, acc: x.acc, ts: +x.ts || 0, views: +x.views || 0, nick: x.nick || '', mu: x.mu || (x.track ? { title: x.track } : null) }))); } catch (e) { console.warn('catálogo: canciones', e); }
    // se juntan con lo anterior (las visitas se actualizan); se guarda lo de las últimas 3 semanas
    const prevAt = CT.at; const m = new Map(CT.items.map(x => [x.url, x])); for (const x of got) m.set(x.url, { ...(m.get(x.url) || {}), ...x });
    const cut = Date.now() / 1000 - 21 * 86400; CT.items = [...m.values()].filter(x => !x.ts || x.ts > cut).slice(-3000); CT.at = Date.now();
    // nuevos: los que ahora pasan de lo normal y nunca habían salido (la primera revisión no marca nada: todo sería «nuevo»)
    const first = !CT.seen.length && !prevAt, seen = new Set(CT.seen), hotNow = ctHot();
    CT.nuevos = first ? [] : hotNow.filter(x => !seen.has(x.url)).map(x => x.url);
    for (const x of hotNow) seen.add(x.url); CT.seen = [...seen].slice(-5000);
    try { await kv.set('catalogo', { at: CT.at, items: CT.items, seen: CT.seen, nuevos: CT.nuevos }); } catch {}
    const n = hotNow.length, nn = CT.nuevos.length, t0 = ctThr(), n2 = ctScore(CT.items).filter(x => x.x >= 2 && (+x.views || 0) >= 1000 && x.n >= 4).length;
    ctSay(`${got.length} vídeos leídos · ${t0 ? (n ? n + (n === 1 ? ' clip por encima de su media' : ' clips por encima de su media') : 'ninguno por encima de su media') : (n2 ? n2 + (n2 === 1 ? ' va' : ' van') + ' a ×2 o más de su media' : 'ninguno a ×2 de su media')}${nn ? ' · ' + nn + (nn === 1 ? ' nuevo' : ' nuevos') : prevAt ? ' · nada nuevo' : ''} · ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`, 'ok');
    const nnHot = ctScore(CT.items).filter(x => CT.nuevos.includes(x.url) && x.x >= Math.max(2, t0) && x.n >= 4).length;   // el aviso, solo si lo nuevo está petando
    if (auto && nnHot) toast('Catálogo: ' + nnHot + (nnHot === 1 ? ' clip nuevo está petando' : ' clips nuevos están petando'));
    ctListRender();
  } catch (e) { console.warn('catálogo', e); ctSay('No ha ido. Prueba otra vez en un rato', 'off'); }
  finally { CT.busy = false; $('ctGo').disabled = false; }
}
async function ctRender() {
  await ctLoad(); try { CT.mine = await lsMineSlugs(); } catch {} ctAccsRender(); ctListRender(); ctSetRender();
  const t = $('ctThr'); if (t && !t.childElementCount) {
    t.innerHTML = CT_X.map(v => `<button type="button" data-v="${v}">${v ? '×' + String(v).replace('.', ',') : 'Todos'}</button>`).join('');
    t.onclick = e => { const b = e.target.closest('button'); if (!b) return; ezPref('ctThr', b.dataset.v); ctRender(); };
  }
  if (t) for (const b of t.querySelectorAll('button')) { const on = +b.dataset.v === ctThr(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  const w = $('ctWin'); if (w && !w.childElementCount) { w.innerHTML = CT_T.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join(''); w.onclick = e => { const b = e.target.closest('button'); if (!b) return; ezPref('ctWin', b.dataset.v); ctRender(); }; }
  if (w) for (const b of w.querySelectorAll('button')) { const on = b.dataset.v === ctWin(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  const h = $('ctHrs'); if (h) { h.closest('.ct-hrs').hidden = ctWin() !== 'c'; if (document.activeElement !== h) h.value = ctHrs(); }
  const so = $('ctSort'); if (so && !so.childElementCount) { so.innerHTML = '<button type="button" data-v="viral">Más virales</button><button type="button" data-v="reciente">Recientes</button>'; so.onclick = e => { const b = e.target.closest('button'); if (!b) return; ezPref('ctSort', b.dataset.v); ctRender(); }; }
  if (so) for (const b of so.querySelectorAll('button')) { const on = b.dataset.v === ctSort(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  $('ctAuto').checked = ezPref('ctAuto') === '1';
  if (!$('ctSt').textContent && CT.at) ctSay('Última revisión: ' + new Date(CT.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), 'ok');
}
setTimeout(() => {
  if (!$('ctAdd')) return;
  const add = () => { const a = ctNorm($('ctIn').value); if (!a) { toast('Pon una cuenta: @usuario o el enlace del perfil'); return; }
    const L = ctAccs(); if (!L.includes(a)) { L.push(a); ezPref('ctAccs', JSON.stringify(L.slice(0, 60))); } $('ctIn').value = ''; ctAccsRender(); ctListRender(); };
  $('ctAdd').onclick = add; $('ctIn').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') add(); };
  $('ctGo').onclick = () => ctRun(false);
  $('ctHrs').oninput = () => { const v = Math.round(+$('ctHrs').value); if (v >= 1) { ezPref('ctHrs', String(v)); ctListRender(); } };
  $('ctHrs').onkeydown = e => e.stopPropagation();
  $('ctAuto').onchange = () => ezPref('ctAuto', $('ctAuto').checked ? '1' : '0');
  // revisión sola: cada hora, si está encendida (aunque no estés en el Catálogo)
  setInterval(async () => { if (ezPref('ctAuto') !== '1' || CT.busy || exporting) return; await ctLoad(); if (Date.now() - CT.at > 55 * 60 * 1000) ctRun(true); }, 5 * 60 * 1000);
  // los clips que esperan a que termine el directo: se recuperan al abrir y se reintentan solos
  ctLoad().then(() => { ctWaitLoad(); ctSetRender(); }).catch(() => {});
  setInterval(() => { ctWaitTick().catch(e => console.warn('catálogo: reintento', e)); if ($('setCat') && !$('home').hidden && homeSec === 'ajustes') ctSetState(); }, 20000);
}, 0);
