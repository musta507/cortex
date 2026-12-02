/* ---------- Radar de clips: lo que está petando de tus streamers, lo suba quien lo suba ----------
   TikTok (búsqueda por nombre y por hashtag) lo mira la app de Cortex con una ventana escondida y tu cuenta secundaria de TikTok.
   Las cuentas de clippers, YouTube y los clips de Kick los mira el grabador. Todo gratis. Se ordena por visitas por hora. */
const RD_SRCS = [
  ['tt', 'TikTok · búsqueda', 'Busca el nombre del streamer en TikTok'],
  ['tag', 'TikTok · #hashtag', 'Los vídeos del hashtag del streamer'],
  ['accs', 'Cuentas de clippers', 'Las cuentas que pusiste en Ajustes → Directo'],
  ['yt', 'YouTube Shorts', 'Lo más nuevo en YouTube con su nombre'],
  ['kick', 'Clips de Kick', 'Los clips que hacen sus espectadores en Kick'],
  ['x', 'X · comunidad', 'Los últimos vídeos subidos a la comunidad de X que pongas abajo'],
];
const RD = { busy: false, st: {}, items: [], at: 0, xBusy: false, xNew: new Set() };
const rdPref = (k, d) => { try { return JSON.parse(ezPref(k) || 'null') ?? d; } catch { return d; } };
const rdOn = () => ({ tt: true, tag: true, accs: true, yt: true, kick: true, x: true, ...rdPref('radarSrcs', {}) });
// comunidad de X: la mira la app con una ventana escondida y la cuenta de X en la que tú inicies sesión
const RD_X = '@x';   // el filtro «Comunidad de X» de la fila de streamers
const rdXApp = () => !!(window.cortexApp && window.cortexApp.xcom);
const rdXUrls = () => String(ezPref('radarXUrl') || '').split(/[\s,;]+/).filter(s => /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/i\/communities\/\d{5,25}/i.test(s)).slice(0, 5);
const rdXEvery = () => { const v = ezPref('radarXEvery'); return v == null || v === '' ? 15 : Math.max(0, +v || 0); };
const rdApp = () => !!(window.cortexApp && window.cortexApp.radar);
async function rdWho() {
  const extra = rdPref('radarWho', []), mine = await lsMineSlugs(), all = [];
  // el nombre a secas: «tw.ibai» (Twitch) se busca como «ibai»
  for (const x of [...mine, ...extra]) { const k = lvNick(String(x).trim().toLowerCase()); if (k && !all.includes(k)) all.push(k); }
  return all;
}
const rdSel = () => ezPref('radarSel') || '';
async function rdAccs() { const o = []; for (const c of clients) { for (const a of String((await getLive(c)).clippers || '').split(/[\s,;]+/)) { const x = a.trim(); if (x && !o.includes(x)) o.push(x); } } return o; }
// pedir al grabador algo de «descargas» (cuentas de TikTok) y leer lo que deja
async function dlAsk(body, ms = 240000, onMsg) {
  const d = await getLiveDir(false); if (!d) return { err: 'dir' };
  try { const v = JSON.parse((await rtext(d, 'descargas/vivo.json')) || 'null'); if (!v || Date.now() / 1000 - v.t > 20) return { err: 'grab' }; } catch { return { err: 'grab' }; }
  const id = 'r' + Date.now().toString(36), dd = await d.getDirectoryHandle('descargas', { create: true });
  await wfile(await dd.getDirectoryHandle('req', { create: true }), id + '.json', JSON.stringify(body));
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(1500);
    let o = null; try { o = JSON.parse((await rtext(dd, 'out/' + id + '.json')) || 'null'); } catch {}
    if (o && o.msg && onMsg) onMsg(o.msg);
    if (o && o.status === 'done') return { items: rjsonl((await rtext(d, o.file)) || ''), errors: o.errors };
    if (o && o.status === 'error') return { err: o.error || 'error' };
  }
  return { err: 'tarde' };
}
function rdStatus(k, txt, kind) { RD.st[k] = { txt, kind }; rdSrcsRender(); }
function rdSrcsRender() {
  const box = $('rdSrcs'); if (!box) return; box.innerHTML = ''; const on = rdOn();
  for (const [k, t, d] of RD_SRCS) {
    const s = RD.st[k] || {}, b = document.createElement('button'); b.type = 'button'; b.className = 'rd-src' + (on[k] ? ' on' : '') + (s.kind ? ' ' + s.kind : ''); b.title = d;
    b.innerHTML = '<i></i><b></b><em></em>'; b.children[1].textContent = t; b.children[2].textContent = on[k] ? (s.txt || '') : 'apagado';
    b.onclick = () => { const o = rdOn(); o[k] = !o[k]; ezPref('radarSrcs', JSON.stringify(o)); rdSrcsRender(); };
    box.append(b);
  }
  if (RD.st.x && RD.st.x.kind === 'login' && rdXApp()) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'primary rd-login'; b.textContent = 'Iniciar sesión en X';
    b.title = 'Se abre una ventana de X: inicia sesión tú (mejor con una cuenta secundaria) y ciérrala. Cortex no ve tu contraseña.';
    b.onclick = () => window.cortexApp.xShow('login'); box.append(b);
  }
  const need = Object.entries(RD.st).find(([k, s]) => k !== 'x' && (s.kind === 'login' || s.kind === 'captcha'));
  if (need && rdApp()) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'primary rd-login';
    b.textContent = need[1].kind === 'captcha' ? 'Resolver la verificación de TikTok' : 'Iniciar sesión en TikTok';
    b.onclick = () => window.cortexApp.radarShow(need[1].kind === 'captcha' ? '' : 'https://www.tiktok.com/login'); box.append(b);
  }
}
async function rdWhoRender() {
  const box = $('rdWho'); if (!box) return; const who = await rdWho(), sel = rdSel(); box.innerHTML = '';
  const chip = (k, t) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lv-chip' + (sel === k ? ' on' : ''); b.textContent = t; b.onclick = () => { ezPref('radarSel', k); rdWhoRender(); rdListRender(); }; box.append(b); };
  chip('', 'Todos'); for (const w of who) chip(w, w);
  if (rdXUrls().length) chip(RD_X, 'Comunidad de X'); else if (sel === RD_X) ezPref('radarSel', '');
  const add = document.createElement('button'); add.type = 'button'; add.className = 'lv-chip add'; add.textContent = '＋'; add.title = 'Añadir un streamer al radar';
  add.onclick = () => {
    const old = document.querySelector('.lv-addpop'); if (old) { old.remove(); return; }
    const p = document.createElement('div'); p.className = 'lv-addpop'; p.innerHTML = '<input type="text" placeholder="Nombre del streamer, por ejemplo: westcol" autocomplete="off" spellcheck="false"><button type="button" class="primary">Añadir</button>';
    const r = add.getBoundingClientRect(); p.style.left = Math.max(12, Math.min(innerWidth - 340, r.left)) + 'px'; p.style.top = (r.bottom + 8) + 'px'; document.body.append(p);
    const inp = p.firstChild, close = () => { p.remove(); document.removeEventListener('pointerdown', out, true); }, out = e => { if (!p.contains(e.target) && e.target !== add) close(); };
    document.addEventListener('pointerdown', out, true); inp.focus();
    const save = () => { const v = inp.value.trim().toLowerCase().replace(/^@/, '').replace(/^https?:\/\/(www\.)?kick\.com\//, '').split(/[/?#]/)[0]; if (!v) { inp.focus(); return; } const x = rdPref('radarWho', []); if (!x.includes(v)) x.push(v); ezPref('radarWho', JSON.stringify(x)); ezPref('radarSel', v); close(); rdWhoRender(); rdListRender(); };
    p.lastChild.onclick = save; inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') close(); });
  };
  box.append(add);
}
const rdFmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' M' : n >= 1000 ? Math.round(n / 1000) + ' mil' : String(Math.round(n));
const rdAgo = ts => { const h = (Date.now() / 1000 - ts) / 3600; return h < 1 ? `hace ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `hace ${Math.round(h)} h` : `hace ${Math.round(h / 24)} días`; };
function rdListRender() {
  const box = $('rdList'); if (!box) return; box.innerHTML = '';
  const hrs = +$('rdHours').value || 24, sel = rdSel(), now = Date.now() / 1000;
  const com = sel === RD_X;   // «Comunidad de X»: lo último que se ha subido, lo más nuevo primero
  let list = RD.items.filter(x => x.ts && now - x.ts <= hrs * 3600 && (com ? x.src === 'x' : !sel || x.who === sel));
  list.forEach(x => x.vph = x.views / Math.max(0.5, (now - x.ts) / 3600));
  list.sort(com ? (a, b) => b.ts - a.ts : (a, b) => b.vph - a.vph);
  if (!list.length) { const e = document.createElement('div'); e.className = 'ls-empty'; e.textContent = RD.busy || (com && RD.xBusy) ? 'Buscando…' : com && RD.st.x && RD.st.x.kind !== 'ok' && RD.st.x.txt ? 'Comunidad de X: ' + RD.st.x.txt + '.' : RD.at || com ? 'No hay clips en este tiempo. Prueba con 48 h o 7 días.' : 'Pulsa «Buscar ahora» para ver qué está petando.'; box.append(e); return; }
  const SRC = { tiktok: 'TikTok', youtube: 'YouTube', kick: 'Kick', x: 'X' };
  const t = document.createElement('p'); t.className = 'hint rd-count'; t.textContent = `${list.length} clip${list.length > 1 ? 's' : ''} de ${hrs <= 24 ? 'las últimas 24 h' : hrs <= 48 ? 'las últimas 48 h' : 'esta semana'}, ${com ? 'el más nuevo primero' : 'el que más rápido sube primero'}`; box.append(t);
  for (const x of list.slice(0, 80)) {
    const c = document.createElement('div'); c.className = 'rd-card' + (RD.xNew.has(x.url) ? ' new' : '');
    c.innerHTML = `<div class="rd-th"><span class="rd-src-b ${x.src}"></span><span class="rd-vph"></span></div><div class="rd-in"><b class="rd-v"></b><span class="rd-d"></span><span class="rd-m"></span><div class="rd-act"><button type="button" class="primary rd-mk">Hacer mi versión</button><button type="button" class="rd-see">Ver</button></div></div>`;
    c.querySelector('.rd-src-b').textContent = SRC[x.src] || x.src;
    c.querySelector('.rd-vph').textContent = rdFmt(x.vph) + '/h';
    c.querySelector('.rd-v').textContent = rdFmt(x.views) + ' visitas';
    c.querySelector('.rd-d').textContent = x.desc || '(sin texto)';
    c.querySelector('.rd-m').textContent = `@${x.acc || '?'} · ${rdAgo(x.ts)}${x.who && (!sel || com) ? ' · ' + x.who : ''}${RD.xNew.has(x.url) ? ' · nuevo' : ''}`;
    if (x.thumb) { const i = new Image(); i.alt = ''; i.referrerPolicy = 'no-referrer'; i.onload = () => c.querySelector('.rd-th').prepend(i); i.src = x.thumb; }
    c.querySelector('.rd-see').onclick = () => window.open(x.url, '_blank', 'noopener');
    c.querySelector('.rd-mk').onclick = () => { setHomeSec('replicar'); $('repVirUrl').value = x.url; repLink('vir'); toast('Descargando el clip viral. Elige el directo o vídeo en crudo de donde sale'); };
    box.append(c);
  }
}
function rdLastRender() { const e = $('rdLast'); if (e) e.textContent = RD.busy ? 'Buscando…' : RD.at ? 'Última búsqueda: ' + rdAgo(RD.at / 1000).replace('hace ', 'hace ') : ''; }
async function rdRun(quiet) {
  if (RD.busy) return; RD.busy = true; RD.st = {}; rdLastRender(); rdListRender();
  const hrs = +$('rdHours').value || 24, on = rdOn(), who = await rdWho(), sel = rdSel(), soloX = sel === RD_X, targets = soloX ? [] : sel ? [sel] : who, found = new Map(), before = new Set(RD.items.map(x => x.url));
  const add = (arr, w) => { for (const x of arr || []) if (x && x.url) { const o = found.get(x.url); found.set(x.url, { ...(o || {}), ...x, who: (o && o.who) || w }); } };
  const conX = on.x && rdXUrls().length;
  if (!targets.length && !(conX && (soloX || !who.length))) { toast('Añade primero un streamer con «＋»'); RD.busy = false; rdLastRender(); return; }
  const jobs = [];
  // la comunidad de X va por su cuenta (también se mira sola cada cierto tiempo)
  if (on.x) jobs.push(rdXRun(false));
  if (!targets.length) on.tt = on.tag = on.yt = on.kick = on.accs = false;
  // TikTok, por la app (una búsqueda detrás de otra, sin prisa)
  if (on.tt || on.tag) {
    if (!rdApp()) { if (on.tt) rdStatus('tt', 'solo en la app de Cortex', 'off'); if (on.tag) rdStatus('tag', 'solo en la app de Cortex', 'off'); }
    else jobs.push((async () => {
      for (const [k, kind] of [['tt', 'search'], ['tag', 'tag']]) {
        if (!on[k]) continue; let n = 0, nr = 0; rdStatus(k, 'buscando…', 'busy');
        const lim = Date.now() / 1000 - hrs * 3600;
        stop: for (const w of targets) {
          // la búsqueda con varias formas de decirlo (TikTok mezcla vídeos viejos y nuevos: cuantos más se miran, más nuevos salen); el hashtag, tal cual
          const qs = kind === 'tag' ? [w.replace(/\s+/g, '')] : [w, w + ' clip', w + ' hoy', w + ' en vivo'];
          for (const qq of qs) {
            const r = await window.cortexApp.radar({ kind, q: qq, max: 150, scrolls: 12 }).catch(e => ({ ok: false, error: e.message }));
            if (r.captcha) { rdStatus(k, 'TikTok pide una verificación', 'captcha'); break stop; }
            if (r.login || (r.ok && !(r.items || []).length && kind === 'search')) { rdStatus(k, 'TikTok no enseña resultados sin iniciar sesión', 'login'); break stop; }
            if (!r.ok) { rdStatus(k, 'no ha ido: ' + (r.error || ''), 'bad'); continue; }
            add(r.items, w); n += (r.items || []).length; nr += (r.items || []).filter(x => x.ts >= lim).length;
            rdStatus(k, `${n} vistos · ${nr} de ${hrs <= 24 ? 'las últimas 24 h' : hrs <= 48 ? 'las últimas 48 h' : 'esta semana'}`, 'ok'); rdListRender();
          }
        }
      }
    })());
  }
  // YouTube y Kick, por el grabador
  for (const [k, kind] of [['yt', 'radar_yt'], ['kick', 'radar_kick']]) {
    if (!on[k]) continue;
    jobs.push((async () => {
      let n = 0; rdStatus(k, 'buscando…', 'busy');
      for (const w of targets) {
        const r = await ksAsk({ kind, q: w, hours: hrs }, 260000);
        if (r.err === 'mal' || (r.status === 'error')) { rdStatus(k, 'no ha ido: ' + (r.error || ''), 'bad'); continue; }
        if (r.err) { rdStatus(k, r.err === 'grab' ? 'abre el grabador (versión 34 o más nueva)' : r.err === 'dir' ? 'falta la carpeta del grabador' : 'no contesta', 'off'); return; }
        add(r.items, w); n += (r.items || []).length; rdStatus(k, n === 1 ? '1 vídeo' : n + ' vídeos', 'ok'); rdListRender();
      }
    })());
  }
  // cuentas de clippers (el grabador ya sabe leerlas)
  if (on.accs) jobs.push((async () => {
    const accs = await rdAccs(); if (!accs.length) { rdStatus('accs', 'no hay cuentas puestas', 'off'); return; }
    rdStatus('accs', 'leyendo ' + accs.length + ' cuentas…', 'busy');
    const r = await dlAsk({ kind: 'perfil', accounts: accs, max: 15 }, 300000, m => rdStatus('accs', m, 'busy'));
    if (r.err) { rdStatus('accs', r.err === 'grab' ? 'abre el grabador' : 'no ha ido', 'off'); return; }
    const arr = r.items.map(x => ({ id: x.id, url: x.url, acc: x.acc, desc: x.desc, ts: x.ts, views: x.views || 0, likes: x.likes || 0, dur: x.dur, thumb: '', src: /youtu/.test(x.url) ? 'youtube' : 'tiktok' }));
    // de quién habla cada vídeo: si el texto nombra a un streamer, va con él
    for (const x of arr) { const d = (x.desc || '').toLowerCase(); x.who = targets.find(w => d.includes(w)) || ''; }
    add(arr.filter(x => !sel || x.who === sel), ''); rdStatus('accs', arr.length === 1 ? '1 vídeo' : arr.length + ' vídeos', 'ok'); rdListRender();
  })());
  await Promise.all(jobs.map(j => j.catch(e => console.warn('radar', e))));
  // se juntan con lo anterior (las visitas se actualizan) y se guardan
  const m = new Map(RD.items.map(x => [x.url, x])); for (const [u, x] of found) m.set(u, { ...(m.get(u) || {}), ...x });
  const cut = Date.now() / 1000 - 8 * 86400; RD.items = [...m.values()].filter(x => x.ts > cut).slice(-1500); RD.at = Date.now();
  try { await kv.set('radar', { at: RD.at, items: RD.items }); } catch {}
  RD.busy = false; rdLastRender(); rdListRender();
  const fresh = [...found.values()].filter(x => !before.has(x.url) && x.ts && x.views / Math.max(0.5, (Date.now() / 1000 - x.ts) / 3600) > 5000);
  if (quiet && fresh.length) toast(`Radar: ${fresh.length} clip${fresh.length > 1 ? 's' : ''} nuevo${fresh.length > 1 ? 's' : ''} petando`);
}
/* ---------- comunidad de X: los últimos clips que se han subido, cada cierto tiempo ---------- */
async function rdXRun(auto) {
  if (RD.xBusy) return; const urls = rdXUrls();
  if (!urls.length) { rdStatus('x', 'pon abajo el enlace de la comunidad', 'off'); return; }
  if (!rdXApp()) { rdStatus('x', window.cortexApp ? 'actualiza la app de Cortex (1.0.9)' : 'solo en la app de Cortex', 'off'); return; }
  RD.xBusy = true; rdStatus('x', 'mirando…', 'busy'); rdXLast();
  try {
    const who = await rdWho(), known = new Set(RD.items.map(x => x.url)), got = [], names = []; let fail = '';
    for (const url of urls) {
      const r = await window.cortexApp.xcom({ url, scrolls: 6, auto: !!auto }).catch(e => ({ ok: false, error: e.message }));
      if (r.espera) { fail = fail || 'espera'; continue; }
      if (r.login) { fail = 'login'; break; }
      if (!r.ok) { fail = fail || ('no ha ido: ' + (r.error || '')); continue; }
      if (r.name) names.push(r.name);
      for (const x of r.items || []) { const d = (x.desc || '').toLowerCase(); got.push({ ...x, who: who.find(w => d.includes(w)) || '', com: r.name || '' }); }
      if (!(r.items || []).length && r.vacio) fail = fail || 'X no enseña posts de esa comunidad (¿es privada y la cuenta no es miembro?)';
    }
    ezPref('radarXAt', String(Date.now()));
    if (got.length) {
      const m = new Map(RD.items.map(x => [x.url, x])), fresh = got.filter(x => !known.has(x.url));
      for (const x of got) m.set(x.url, { ...(m.get(x.url) || {}), ...x });
      const cut = Date.now() / 1000 - 8 * 86400; RD.items = [...m.values()].filter(x => x.ts > cut).slice(-1500);
      try { await kv.set('radar', { at: RD.at, items: RD.items }); } catch {}
      // lo nuevo de esta pasada se marca; la primera vez no avisa (sería todo «nuevo»)
      const first = ezPref('radarXSeen') !== '1'; ezPref('radarXSeen', '1');
      if (auto && !first) { RD.xNew = new Set(fresh.map(x => x.url)); if (fresh.length) toast(`Comunidad de X: ${fresh.length} clip${fresh.length > 1 ? 's' : ''} nuevo${fresh.length > 1 ? 's' : ''}`); }
      const n24 = got.filter(x => Date.now() / 1000 - x.ts < 86400).length;
      rdStatus('x', `${got.length} vídeo${got.length > 1 ? 's' : ''} · ${n24} de las últimas 24 h${names[0] ? ' · ' + names[0] : ''}`, 'ok');
    }
    else if (fail === 'login') rdStatus('x', 'X pide iniciar sesión', 'login');
    else if (fail === 'espera') rdStatus('x', 'tienes abierta la ventana de X: ciérrala y se mira sola', 'off');
    else rdStatus('x', fail || 'no he visto vídeos en la comunidad', fail ? 'bad' : 'off');
  } catch (e) { console.warn('radar x', e); rdStatus('x', 'no ha ido', 'bad'); }
  RD.xBusy = false; rdXLast(); rdListRender();
}
function rdXLast() {
  const e = $('rdXLast'); if (!e) return; const at = +ezPref('radarXAt') || 0, ev = rdXEvery();
  e.textContent = !rdXUrls().length ? '' : RD.xBusy ? 'Mirando la comunidad…' : !rdXApp() ? 'Solo funciona en la app de Cortex' : (at ? 'Última vez: ' + rdAgo(at / 1000) : 'Aún no se ha mirado') + (ev && rdOn().x ? ` · se mira sola cada ${ev >= 60 ? 'hora' : ev + ' min'} con Cortex abierto` : '');
}
async function rdRender() { rdWhoRender(); rdSrcsRender(); rdLastRender(); rdXLast(); rdListRender(); }
setTimeout(async () => {
  if (!$('rd')) return;
  try { const s = await kv.get('radar'); if (s) { RD.items = s.items || []; RD.at = s.at || 0; } } catch {}
  $('rdGo').onclick = () => rdRun(false);
  $('rdHours').value = ezPref('radarHours') || '24'; $('rdHours').onchange = () => { ezPref('radarHours', $('rdHours').value); rdListRender(); };
  $('rdAuto').checked = ezPref('radarAuto') === '1'; $('rdAuto').onchange = () => ezPref('radarAuto', $('rdAuto').checked ? '1' : '0');
  // comunidad de X: el enlace y cada cuánto se mira
  const xu = $('rdXUrl'), xe = $('rdXEvery');
  if (xu) {
    xu.value = ezPref('radarXUrl') || ''; xe.value = String(rdXEvery()); if (xe.value === '') xe.value = '15';
    xu.addEventListener('keydown', e => e.stopPropagation());
    xu.onchange = () => {
      const v = xu.value.trim(); ezPref('radarXUrl', v); ezPref('radarXSeen', '0'); RD.xNew = new Set();
      if (v && !rdXUrls().length) toast('Ese enlace no es de una comunidad de X. Tiene que ser como x.com/i/communities/1234567890');
      rdWhoRender(); rdXLast(); if (rdXUrls().length && rdOn().x) rdXRun(false);
    };
    xe.onchange = () => { ezPref('radarXEvery', xe.value); rdXLast(); };
    $('rdXSee').onclick = () => { const u = rdXUrls()[0]; if (!rdXApp()) toast('La ventana de X solo está en la app de Cortex'); else window.cortexApp.xShow(u || 'login'); };
  }
  setInterval(() => {
    if (ezPref('radarAuto') === '1' && !RD.busy && Date.now() - RD.at > 45 * 60000) rdRun(true);
    const ev = rdXEvery(); if (ev && rdXApp() && rdOn().x && rdXUrls().length && !RD.xBusy && !RD.busy && Date.now() - (+ezPref('radarXAt') || 0) > ev * 60000) rdXRun(true);
    if (!$('home').hidden && homeSec === 'radar') { rdLastRender(); rdXLast(); }
  }, 60000);
}, 0);
