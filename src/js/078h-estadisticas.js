@@solo-pc
/* ---------- Estadísticas: una cuenta de TikTok por dentro, como Social Blade ----------
   Escribes una cuenta y el grabador lee (con yt-dlp, gratis y sin sesión) sus vídeos de los últimos 30 días y los del mes anterior.
   Con eso se pintan las cifras, las gráficas y la lista de vídeos. Cada lectura guarda además una «foto» del día (seguidores,
   me gusta y vídeos totales, vistas del mes): así se va haciendo el historial día a día, que TikTok no da hacia atrás.
   Las cuentas «Seguidas» se leen solas una vez al día. Lo leído vale unas horas (no se vuelve a pedir cada vez que entras). */
const SB_GRAB = 47;            // versión del grabador que sabe leer estadísticas
const SB_DIAS = 30, SB_CACHE_H = 6, SB_AUTO_H = 20, SB_REC = 12, SB_SEG = 40;
const SB = { loaded: false, rec: [], seg: [], cur: '', data: null, busy: false, sort: 'reciente', more: 0, ro: null };
const SB_ERR = { cuenta: 'Esa cuenta no parece de TikTok. Escribe @usuario o pega el enlace del perfil.', privada: 'Esa cuenta es privada: TikTok no deja ver sus vídeos.',
  noexiste: 'TikTok dice que esa cuenta no existe (o la han cerrado). Revisa el nombre.', noleo: 'TikTok no me deja leer esa cuenta: o no existe, o es privada, o TikTok está bloqueando las consultas. Prueba otra vez en unos minutos.',
  bloqueo: 'TikTok no ha contestado bien (a veces bloquea un rato las consultas). Prueba otra vez en unos minutos.', tarde: 'TikTok ha tardado demasiado en contestar. Prueba otra vez en unos minutos.' };
// «@usuario», «usuario» o tiktok.com/@usuario → «@usuario» (solo TikTok)
function sbNorm(v) {
  v = String(v || '').trim(); if (!v) return '';
  let m = /tiktok\.com\/@([\w.]{2,40})/i.exec(v); if (m) return '@' + m[1].toLowerCase().replace(/\.+$/, '');
  if (/^https?:\/\//i.test(v) || /\s/.test(v)) return '';
  m = /^@?([\w.]{2,40})$/.exec(v); return m ? '@' + m[1].toLowerCase().replace(/\.+$/, '') : '';
}
const sbDay = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const sbDayMs = d => { const [y, m, x] = String(d).split('-').map(Number); return new Date(y, m - 1, x, 12).getTime(); };
const sbDayTxt = (d, year) => new Date(sbDayMs(d)).toLocaleDateString('es-ES', year ? { day: 'numeric', month: 'short', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
const sbNum = n => { if (n == null || !isFinite(n)) return '–'; n = Math.round(n); return Math.abs(n) >= 100000 ? ctFmt(n) : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
const sbFull = n => n == null || !isFinite(n) ? '–' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const sbPct = (n, dec = 1) => n == null || !isFinite(n) ? '–' : n.toFixed(dec).replace('.', ',') + ' %';
const sbEsc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sbSum = (a, k) => a.reduce((s, x) => s + (+x[k] || 0), 0);
const sbInter = x => (+x.views || 0) > 0 ? ((+x.likes || 0) + (+x.comments || 0) + (+x.shares || 0)) / x.views * 100 : 0;

// las cifras de un tramo de vídeos
function sbTramo(v, dias) {
  const views = sbSum(v, 'views'), likes = sbSum(v, 'likes'), comments = sbSum(v, 'comments'), shares = sbSum(v, 'shares'), saves = sbSum(v, 'saves');
  return { n: v.length, views, likes, comments, shares, saves, mean: v.length ? views / v.length : 0, median: ctMed(v.map(x => +x.views || 0)),
    inter: views > 0 ? (likes + comments + shares) / views * 100 : 0, perDay: v.length / dias, haySaves: v.some(x => x.saves != null) };
}
// todo lo que se pinta de los últimos «dias»: cifras, lo mismo del periodo anterior, vistas por día y la serie de vídeos con su ×media
function sbCalc(vids, now = Date.now(), dias = SB_DIAS, rec = null) {
  const t = now / 1000, D = 86400, all = (vids || []).filter(x => x && x.ts);
  const sc = ctScore(all.map(x => ({ ...x, acc: 'x', url: '' }))).map((x, i) => ({ ...all[i], x: x.x, base: x.base }));
  const cur = sc.filter(x => x.ts > t - dias * D && x.ts <= t + 3600), prevV = sc.filter(x => x.ts > t - 2 * dias * D && x.ts <= t - dias * D);
  const o = sbTramo(cur, dias);
  o.dias = dias; o.vids = cur; o.best = cur.slice().sort((a, b) => (b.views || 0) - (a.views || 0))[0] || null;
  // el periodo anterior solo vale si la lectura llegó hasta allí (o la cuenta no tiene más vídeos)
  const cubre = rec ? !!rec.completo || (rec.hasta && rec.hasta <= t - 2 * dias * D) : all.some(x => x.ts <= t - 2 * dias * D);
  o.prev = cubre ? sbTramo(prevV, dias) : null;
  o.days = [];
  for (let i = dias - 1; i >= 0; i--) { const d = sbDay(now - i * D * 1000); o.days.push({ d, views: 0, n: 0 }); }
  const by = new Map(o.days.map(x => [x.d, x]));
  for (const x of cur) { const b = by.get(sbDay(x.ts * 1000)); if (b) { b.views += +x.views || 0; b.n++; } }
  o.serie = cur.slice().sort((a, b) => a.ts - b.ts);
  return o;
}
// cuánto ha cambiado (en %) frente al valor anterior; null si no hay con qué comparar
const sbDelta = (a, b) => b > 0 ? (a - b) / b * 100 : null;
// la «foto» del día: lo que se guarda en el historial cada vez que se lee la cuenta
function sbSnap(rec, now = Date.now()) {
  const c = rec.cuenta || {}, k = sbCalc(rec.vids, now, SB_DIAS, rec);
  return { d: sbDay(now), t: now, seg: c.followers == null ? null : +c.followers, likesTot: c.hearts == null ? null : +c.hearts, videosTot: c.videos == null ? null : +c.videos, n30: k.n, vistas30: k.views, likes30: k.likes };
}
// una foto por día (la última del día manda), ordenadas de antigua a nueva
function sbHistAdd(hist, row) { const m = new Map((hist || []).filter(h => h && h.d).map(h => [h.d, h])); m.set(row.d, row); return [...m.values()].sort((a, b) => a.d < b.d ? -1 : 1).slice(-400); }
// la tabla día a día, de nueva a antigua, con la diferencia frente a la foto anterior
function sbHistRows(hist) {
  const h = (hist || []).slice().sort((a, b) => a.d < b.d ? -1 : 1), K = ['seg', 'likesTot', 'videosTot', 'vistas30'];
  return h.map((r, i) => { const p = h[i - 1], dif = {}; for (const k of K) dif[k] = p && r[k] != null && p[k] != null ? r[k] - p[k] : null;
    return { ...r, dif, salto: p ? Math.round((sbDayMs(r.d) - sbDayMs(p.d)) / 86400000) : 0 }; }).reverse();
}
// previsión sencilla a 30 días: los seguidores siguen la tendencia del historial; las vistas, el ritmo de publicación de las 2 últimas semanas
function sbForecast(rec, k, now = Date.now()) {
  const h = (rec.hist || []).filter(r => r.seg != null).sort((a, b) => a.d < b.d ? -1 : 1), out = { seg: null, vistas: null };
  if (h.length >= 2) {
    const use = h.filter(r => sbDayMs(r.d) >= sbDayMs(h[h.length - 1].d) - 30 * 86400000), a = use[0], b = use[use.length - 1], dd = Math.round((sbDayMs(b.d) - sbDayMs(a.d)) / 86400000);
    if (dd >= 1) { const porDia = (b.seg - a.seg) / dd; out.seg = { porDia, val: Math.max(0, Math.round(b.seg + porDia * 30)), dias: dd }; }
  }
  const t = now / 1000, ult = k.vids.filter(x => x.ts > t - 14 * 86400), hechos = k.vids.filter(x => x.ts < t - 2 * 86400);   // los de hace menos de 2 días aún están subiendo
  if (ult.length >= 2 && hechos.length >= 3) { const porDia = ult.length / 14, media = sbSum(hechos, 'views') / hechos.length; out.vistas = { vids: Math.round(porDia * 30), val: Math.round(porDia * 30 * media), media }; }
  return out;
}
const sbFresh = (rec, now = Date.now(), h = SB_CACHE_H) => !!rec && !!rec.at && now - rec.at < h * 3600000 && now >= rec.at;
const sbAgo = ms => { const m = (Date.now() - ms) / 60000; return m < 2 ? 'ahora mismo' : m < 60 ? 'hace ' + Math.round(m) + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' d'; };

/* ---- lo guardado en este ordenador ---- */
async function sbLoad() { if (SB.loaded) return; SB.loaded = true; try { const o = await kv.get('stats'); if (o) { SB.rec = (o.rec || []).filter(Boolean); SB.seg = (o.seg || []).filter(Boolean); SB.cur = o.cur || ''; } } catch {} }
async function sbSaveIdx() { try { await kv.set('stats', { rec: SB.rec, seg: SB.seg, cur: SB.cur }); } catch (e) { console.warn('estadísticas: no se pudo guardar', e); } }
async function sbGet(acc) { try { const r = await kv.get('stats:' + acc); return r && r.acc === acc ? r : null; } catch { return null; } }
// se juntan los vídeos recién leídos con los que ya había (las cifras nuevas mandan) y se añade la foto de hoy
function sbMerge(old, got, now = Date.now()) {
  const m = new Map(((old && old.vids) || []).map(x => [String(x.id), x])); for (const x of got.vids || []) m.set(String(x.id), x);
  const cut = now / 1000 - 100 * 86400, vids = [...m.values()].filter(x => x.ts && x.ts > cut).sort((a, b) => b.ts - a.ts).slice(0, 1500);
  const c0 = (old && old.cuenta) || {}, c1 = got.cuenta || {}, cuenta = { ...c0 }; for (const k in c1) if (c1[k] != null && c1[k] !== '') cuenta[k] = c1[k];
  const rec = { acc: got.acc, cuenta, vids, at: now, completo: !!got.completo, hasta: got.hasta || 0, parcial: !!got.tarde, hist: (old && old.hist) || [] };
  rec.hist = sbHistAdd(rec.hist, sbSnap(rec, now));
  return rec;
}
async function sbPut(rec) { await kv.set('stats:' + rec.acc, rec); }
async function sbTouch(acc) {   // a la cabeza de «Recientes»; lo que ya no está ni en recientes ni en seguidas se borra
  const out = SB.rec.filter(a => a !== acc); SB.rec = [acc, ...out].slice(0, SB_REC);
  for (const a of out.slice(SB_REC - 1)) if (!SB.seg.includes(a)) try { await kv.del('stats:' + a); } catch {}
  await sbSaveIdx();
}

/* ---- el grabador ---- */
async function sbGrab() {
  const d = await getLiveDir(false); if (!d) return { err: 'dir' };
  let v = null; try { v = JSON.parse((await rtext(d, 'descargas/vivo.json')) || 'null'); } catch {}
  if (!v || Date.now() / 1000 - v.t > 20) return { err: 'grab' };
  if ((v.v || 0) < SB_GRAB) { try { await writeGrabadorFiles(); } catch {} return { err: 'viejo' }; }
  return { dir: d };
}
// lee la cuenta en TikTok (por el grabador) y la guarda. Devuelve { rec } o { err, txt }
async function sbFetch(acc, say) {
  const g = await sbGrab(); if (g.err) return { err: g.err, txt: g.err === 'grab' ? 'Abre el grabador de Cortex para leer la cuenta' : mvGrabWhy(g.err) };
  const o = await mvAsk(g.dir, { kind: 'stats', account: acc, dias: SB_DIAS }, 330000, say);
  if (o.status !== 'done') return { err: o.error || 'error', txt: SB_ERR[o.error] || o.txt || 'No he podido leer la cuenta. Prueba otra vez en un rato.' };
  const vids = rjsonl((await rtext(g.dir, o.file)) || '').filter(x => x && x.id).map(x => ({ id: String(x.id), url: String(x.url || ''), ts: +x.ts || 0, views: +x.views || 0, likes: +x.likes || 0, comments: +x.comments || 0, shares: +x.shares || 0,
    saves: x.saves == null ? null : +x.saves, dur: +x.dur || 0, desc: String(x.desc || '').slice(0, 300), thumb: /^https:\/\//.test(x.thumb || '') ? x.thumb : '', mu: x.mu && x.mu.title ? { title: String(x.mu.title), artist: String(x.mu.artist || ''), orig: !!x.mu.orig } : null }));
  const rec = sbMerge(await sbGet(acc), { acc, vids, cuenta: o.cuenta || {}, completo: o.completo, hasta: o.hasta, tarde: o.tarde });
  try { await sbPut(rec); } catch (e) { console.warn('estadísticas: no se pudo guardar la cuenta', e); }
  return { rec };
}
function sbSay(t, kind) { const s = $('sbSt'); if (!s) return; s.textContent = t || ''; s.dataset.k = kind || ''; }
// «Ver estadísticas»: lo guardado si es de hace poco; si no (o con «Actualizar»), se lee de TikTok
async function sbOpen(acc, force) {
  acc = sbNorm(acc); if (!acc) { sbSay(SB_ERR.cuenta, 'off'); return; }
  if (SB.busy) { toast('Espera a que termine la lectura en marcha'); return; }
  await sbLoad();
  const old = await sbGet(acc);
  SB.cur = acc; SB.more = 0;
  if (old) { SB.data = old; sbPaint(); }
  if (old && !force && sbFresh(old)) { sbSay('', ''); await sbTouch(acc); sbQuick(); return; }
  SB.busy = true; sbBusyUi(); sbSay('Leyendo ' + acc + ' en TikTok…', 'busy');
  if (!old) { SB.data = null; sbPaint(); }
  try {
    const r = await sbFetch(acc, m => { if (SB.cur === acc) sbSay(m, 'busy'); });
    if (r.err) { sbSay(r.txt + (old ? ' Te enseño lo último que tenía guardado.' : ''), 'off'); if (!old) { SB.cur = ''; sbPaint(); } return; }
    await sbTouch(acc);
    if (SB.cur === acc) { SB.data = r.rec; sbPaint(); sbSay(r.rec.parcial ? 'TikTok iba lento: he leído ' + r.rec.vids.length + ' vídeos, puede que falten los más antiguos.' : '', r.rec.parcial ? 'busy' : ''); }
  } catch (e) { console.warn('estadísticas', e); sbSay('No he podido leer la cuenta. Prueba otra vez en un rato.', 'off'); }
  finally { SB.busy = false; sbBusyUi(); sbQuick(); }
}
function sbBusyUi() { const b = $('sbGo'); if (b) b.disabled = SB.busy; const u = document.querySelector('#sbPanel .sb-upd'); if (u) { u.disabled = SB.busy; u.classList.toggle('busy', SB.busy); } }
async function sbFollow(acc, on) {
  SB.seg = SB.seg.filter(a => a !== acc); if (on) SB.seg = [acc, ...SB.seg].slice(0, SB_SEG);
  await sbSaveIdx(); sbQuick(); sbPaint();
  toast(on ? 'Siguiendo ' + acc + ': se leerá sola una vez al día' : 'Ya no sigues ' + acc);
}
// las seguidas se leen solas una vez al día (de una en una, para no cansar a TikTok); necesita Cortex y el grabador abiertos
async function sbAuto() {
  if (SB.busy || (typeof exporting !== 'undefined' && exporting)) return false;
  await sbLoad(); if (!SB.seg.length) return false;
  let acc = '';
  for (const a of SB.seg) { const r = await sbGet(a); if (!sbFresh(r, Date.now(), SB_AUTO_H)) { acc = a; break; } }
  if (!acc) return false;
  const g = await sbGrab(); if (g.err) return false;
  SB.busy = true; sbBusyUi();
  try { const r = await sbFetch(acc); if (r.rec && SB.cur === acc) { SB.data = r.rec; if ($('sb') && !$('home').hidden && homeSec === 'estadisticas') sbPaint(); } return !!r.rec; }
  catch (e) { console.warn('estadísticas: lectura diaria', e); return false; }
  finally { SB.busy = false; sbBusyUi(); try { sbQuick(); } catch {} }
}

/* ---- pintar ---- */
const SB_STAR = on => `<svg viewBox="0 0 24 24" aria-hidden="true"${on ? ' class="on"' : ''}><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z"/></svg>`;
async function sbQuick() {
  const box = $('sbQuick'); if (!box) return; box.innerHTML = '';
  const grupo = (titulo, accs, seg) => {
    if (!accs.length) return;
    const g = document.createElement('div'); g.className = 'sb-qg'; g.innerHTML = `<span class="ct-lb">${titulo}</span>`;
    for (const a of accs) { const b = document.createElement('button'); b.type = 'button'; b.className = 'sb-chip' + (a === SB.cur ? ' on' : ''); b.innerHTML = (seg ? SB_STAR(true) : '') + '<b></b>'; b.querySelector('b').textContent = a; b.onclick = () => sbOpen(a); g.append(b); }
    box.append(g);
  };
  grupo('Seguidas', SB.seg, true); grupo('Recientes', SB.rec.filter(a => !SB.seg.includes(a)), false);
  if (!SB.seg.length && !SB.rec.length) box.innerHTML = '<span class="hint">Busca una cuenta para ver sus últimos 30 días. Con la estrella la sigues: Cortex la lee sola una vez al día y va guardando su historial.</span>';
}
function sbDeltaHtml(p, txt) {
  if (p == null || !isFinite(p)) return `<span class="sb-d">${txt || ''}</span>`;
  const r = Math.abs(p) < 0.05 ? 0 : p, cls = r > 0 ? 'up' : r < 0 ? 'dn' : '';
  return `<span class="sb-d ${cls}">${r > 0 ? '▲ +' : r < 0 ? '▼ −' : '= '}${Math.abs(r) >= 100 ? Math.round(Math.abs(r)) : Math.abs(r).toFixed(1).replace('.', ',')} %</span><span class="sb-d"> frente a los 30 días de antes</span>`;
}
function sbDif(n, fmt = sbNum) { if (n == null) return '<em class="sb-df"></em>'; return `<em class="sb-df ${n > 0 ? 'up' : n < 0 ? 'dn' : ''}">${n > 0 ? '+' : n < 0 ? '−' : ''}${n === 0 ? '=' : fmt(Math.abs(n))}</em>`; }
const sbX = x => x.base > 0 ? '×' + (x.x >= 10 ? Math.round(x.x) : x.x.toFixed(1).replace('.', ',')) : '–';
const SB_SORTS = [['reciente', 'Recientes', (a, b) => b.ts - a.ts], ['vistas', 'Más vistas', (a, b) => b.views - a.views], ['inter', 'Más interacción', (a, b) => sbInter(b) - sbInter(a)], ['x', '×media', (a, b) => b.x - a.x]];

function sbPaint() {
  const box = $('sbPanel'); if (!box) return;
  if (SB.ro) { try { SB.ro.disconnect(); } catch {} SB.ro = null; }
  const rec = SB.data && SB.data.acc === SB.cur ? SB.data : null;
  if (!rec) { box.innerHTML = SB.busy && SB.cur ? '<div class="sb-card sb-wait"><i></i><span>Leyendo los vídeos de ' + sbEsc(SB.cur) + '. Suele tardar entre 10 y 40 segundos.</span></div>' : ''; return; }
  const c = rec.cuenta || {}, k = sbCalc(rec.vids, Date.now(), SB_DIAS, rec), p = k.prev, seg = SB.seg.includes(rec.acc), fc = sbForecast(rec, k), rows = sbHistRows(rec.hist);
  const user = rec.acc, url = 'https://www.tiktok.com/' + user;
  const kpi = (lab, val, sub, title) => `<div class="sb-k"${title ? ` title="${sbEsc(title)}"` : ''}><span class="sb-kl">${lab}</span><b class="sb-kv">${val}</b><span class="sb-ks">${sub || ''}</span></div>`;
  const cmp = (a, b) => p && p.n ? sbDeltaHtml(sbDelta(a, b)) : `<span class="sb-d">${p ? 'sin vídeos en los 30 días de antes' : 'sin datos del mes anterior'}</span>`;
  const best = k.best;
  box.innerHTML = `
    <section class="sb-card sb-head">
      <div class="sb-av">${c.avatar ? '<img alt="" decoding="async" referrerpolicy="no-referrer">' : ''}<span>${sbEsc((c.nick || user.slice(1)).trim().charAt(0).toUpperCase())}</span></div>
      <div class="sb-id"><strong><span class="sb-nick"></span>${c.verified ? '<svg class="sb-ver" viewBox="0 0 24 24" role="img" aria-label="Cuenta verificada"><title>Cuenta verificada</title><circle cx="12" cy="12" r="10"/><path d="M7.5 12.3l3 3 6-6.3"/></svg>' : ''}</strong>
        <span class="sb-user">${sbEsc(user)} · leída ${sbAgo(rec.at)}</span></div>
      <div class="sb-tot">
        <div><b>${c.followers == null ? '–' : sbNum(c.followers)}</b><span>seguidores</span></div>
        <div><b>${c.hearts == null ? '–' : sbNum(c.hearts)}</b><span>me gusta en total</span></div>
        <div><b>${c.videos == null ? '–' : sbNum(c.videos)}</b><span>vídeos en total</span></div>
      </div>
      <div class="sb-act">
        <button type="button" class="sb-star${seg ? ' on' : ''}" aria-pressed="${seg}" title="${seg ? 'Dejar de seguir' : 'Seguir: se lee sola una vez al día y guarda su historial'}">${SB_STAR(seg)}<span>${seg ? 'Siguiendo' : 'Seguir'}</span></button>
        <button type="button" class="sb-upd" title="Volver a leer la cuenta en TikTok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.3L20 15.5M20 20v-4.5h-4.5"/></svg><span>Actualizar</span></button>
        <button type="button" class="primary sb-tt">Abrir en TikTok</button>
      </div>
    </section>
    <section class="sb-kpis" aria-label="Últimos ${k.dias} días">
      ${kpi('Vídeos en 30 días', sbFull(k.n), cmp(k.n, p && p.n))}
      ${kpi('Vistas de esos vídeos', sbNum(k.views), cmp(k.views, p && p.views), sbFull(k.views) + ' vistas')}
      ${kpi('Media por vídeo', sbNum(k.mean), cmp(k.mean, p && p.mean))}
      ${kpi('Mediana por vídeo', sbNum(k.median), '<span class="sb-d">la mitad de sus vídeos pasa de aquí</span>')}
      ${kpi('Me gusta', sbNum(k.likes), cmp(k.likes, p && p.likes), sbFull(k.likes) + ' me gusta')}
      ${kpi('Interacción', sbPct(k.inter), `<span class="sb-d">${sbNum(k.comments)} comentarios · ${sbNum(k.shares)} compartidos${k.haySaves ? ' · ' + sbNum(k.saves) + ' guardados' : ''}</span>`, 'Me gusta + comentarios + compartidos, entre las vistas')}
      ${kpi('Vídeos al día', k.perDay.toFixed(k.perDay >= 10 ? 0 : 1).replace('.', ','), cmp(k.perDay, p && p.perDay))}
      ${best ? `<div class="sb-k sb-best"><span class="sb-kl">Mejor vídeo</span><b class="sb-kv">${sbNum(best.views)}</b><span class="sb-ks"><button type="button" class="sb-lnk"></button></span></div>` : kpi('Mejor vídeo', '–', '')}
    </section>
    ${k.n ? `<section class="sb-charts">
      <div class="sb-card"><h3>Vistas por día de publicación</h3><p class="sb-sub">Las vistas que llevan hoy los vídeos subidos cada día</p><div class="sb-ch" data-ch="dias"></div></div>
      <div class="sb-card"><h3>Vistas de cada vídeo</h3><p class="sb-sub">Del más antiguo al más nuevo. La línea es la media.</p><div class="sb-ch" data-ch="vids"></div></div>
    </section>` : `<div class="sb-card sb-none">Esta cuenta no ha subido ningún vídeo en los últimos ${k.dias} días.</div>`}
    ${fc.seg || fc.vistas ? `<section class="sb-card sb-fc"><h3>Previsión a 30 días</h3><div class="sb-fcs">
      ${fc.seg ? `<div><b>${sbNum(fc.seg.val)}</b><span>seguidores, si sigue como estos ${fc.seg.dias === 1 ? 'dos días' : fc.seg.dias + ' días'} (${fc.seg.porDia >= 0 ? '+' : '−'}${sbNum(Math.abs(fc.seg.porDia))} al día)</span></div>` : ''}
      ${fc.vistas ? `<div><b>${sbNum(fc.vistas.val)}</b><span>vistas nuevas con unos ${fc.vistas.vids} vídeos, al ritmo de las 2 últimas semanas</span></div>` : ''}
      </div><p class="sb-sub">Es una estimación sencilla: sirve de orientación, no acierta picos.</p></section>` : ''}
    ${k.n ? `<section class="sb-card sb-vids"><div class="sb-vh"><h3>Vídeos de los últimos ${k.dias} días</h3><span class="xfmt" role="group" aria-label="Ordenar">${SB_SORTS.map(s => `<button type="button" data-v="${s[0]}" class="${SB.sort === s[0] ? 'on' : ''}" aria-pressed="${SB.sort === s[0]}">${s[1]}</button>`).join('')}</span></div>
      <div class="sb-tb" role="table"><div class="sb-tr sb-th" role="row"><span></span><span>Vídeo</span><span class="c-v">Vistas</span><span class="c-l">Me gusta</span><span class="c-c">Coment.</span><span class="c-s">Compart.</span><span class="c-i">Interacción</span><span class="c-x">×media</span><span></span></div><div class="sb-rows"></div></div>
      <button type="button" class="sb-more" hidden></button></section>` : ''}
    <section class="sb-card sb-hist"><h3>Historial día a día</h3>
      <p class="sb-sub">${seg ? 'Cortex lee esta cuenta sola una vez al día.' : 'Pulsa la estrella para que Cortex la lea sola cada día.'} El historial empieza el día que la sigues: TikTok no da los seguidores de días pasados.</p>
      ${rows.filter(r => r.seg != null).length >= 2 ? '<div class="sb-ch" data-ch="seg"></div>' : ''}
      <div class="sb-tb sb-ht" role="table"><div class="sb-tr sb-th" role="row"><span>Día</span><span>Seguidores</span><span class="c-l">Me gusta en total</span><span class="c-c">Vídeos</span><span class="c-i">Vistas en 30 días</span></div>
      ${rows.slice(0, 60).map(r => `<div class="sb-tr" role="row"><span>${sbDayTxt(r.d)}</span><span><b>${r.seg == null ? '–' : sbFull(r.seg)}</b>${sbDif(r.dif.seg, sbFull)}</span><span class="c-l"><b>${r.likesTot == null ? '–' : sbNum(r.likesTot)}</b>${sbDif(r.dif.likesTot)}</span><span class="c-c"><b>${r.videosTot == null ? '–' : sbFull(r.videosTot)}</b>${sbDif(r.dif.videosTot, sbFull)}</span><span class="c-i"><b>${sbNum(r.vistas30)}</b>${sbDif(r.dif.vistas30)}</span></div>`).join('')}</div>
    </section>`;
  box.querySelector('.sb-nick').textContent = c.nick || user.slice(1);
  const av = box.querySelector('.sb-av img'); if (av) { av.onerror = () => av.remove(); av.src = c.avatar; }
  box.querySelector('.sb-star').onclick = () => sbFollow(rec.acc, !seg);
  box.querySelector('.sb-upd').onclick = () => sbOpen(rec.acc, true);
  box.querySelector('.sb-tt').onclick = () => window.open(url, '_blank', 'noopener');
  const bl = box.querySelector('.sb-best .sb-lnk'); if (bl) { bl.textContent = (best.desc || 'Abrir el vídeo').slice(0, 60); bl.title = 'Abrir en TikTok'; bl.onclick = () => window.open(best.url, '_blank', 'noopener'); }
  const so = box.querySelector('.sb-vids .xfmt'); if (so) so.onclick = e => { const b = e.target.closest('button'); if (!b) return; SB.sort = b.dataset.v; SB.more = 0; sbRows(k); for (const x of so.querySelectorAll('button')) { const on = x.dataset.v === SB.sort; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); } };
  const mo = box.querySelector('.sb-more'); if (mo) mo.onclick = () => { SB.more += 50; sbRows(k); };
  sbRows(k); sbBusyUi();
  const charts = () => { sbChartDias(box.querySelector('[data-ch=dias]'), k); sbChartVids(box.querySelector('[data-ch=vids]'), k); sbChartSeg(box.querySelector('[data-ch=seg]'), rows); };
  charts();
  if (window.ResizeObserver) { let w0 = box.clientWidth; SB.ro = new ResizeObserver(() => { if (Math.abs(box.clientWidth - w0) > 4) { w0 = box.clientWidth; charts(); } }); SB.ro.observe(box); }
}
function sbRows(k) {
  const host = document.querySelector('#sbPanel .sb-rows'); if (!host) return; host.innerHTML = '';
  const s = SB_SORTS.find(x => x[0] === SB.sort) || SB_SORTS[0], L = k.vids.slice().sort(s[2]), n = 25 + SB.more;
  for (const x of L.slice(0, n)) {
    const r = document.createElement('div'); r.className = 'sb-tr'; r.setAttribute('role', 'row'); r.dataset.id = x.id;
    r.innerHTML = `<span class="sb-mini">${x.thumb ? '<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : ''}</span>
      <span class="sb-vd"><b></b><i>${new Date(x.ts * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')} · ${ctAge(x.ts)}${x.dur ? ' · ' + Math.round(x.dur) + ' s' : ''}</i></span>
      <span class="c-v" data-l="vistas"><b>${sbNum(x.views)}</b></span><span class="c-l" data-l="me gusta">${sbNum(x.likes)}</span><span class="c-c" data-l="coment.">${sbNum(x.comments)}</span><span class="c-s" data-l="compart.">${sbNum(x.shares)}</span>
      <span class="c-i" data-l="interacción">${sbPct(sbInter(x))}</span><span class="c-x"><em class="sb-x${x.x >= 2 ? ' hot' : ''}" title="Veces la media de visitas de la cuenta">${sbX(x)}</em></span>
      <span class="sb-bt"><button type="button" class="sb-ed">Editar</button><button type="button" class="sb-op">Abrir</button></span>`;
    r.querySelector('.sb-vd b').textContent = x.desc || '(sin texto)';
    const im = r.querySelector('img'); if (im) { im.onerror = () => im.remove(); im.src = x.thumb; }
    r.querySelector('.sb-op').onclick = () => window.open(x.url, '_blank', 'noopener');
    r.querySelector('.sb-ed').onclick = () => ctEdit(x);
    host.append(r);
  }
  const mo = document.querySelector('#sbPanel .sb-more'); if (mo) { mo.hidden = L.length <= n; mo.textContent = 'Ver ' + Math.min(50, L.length - n) + ' más (' + (L.length - n) + ' sin enseñar)'; }
}

/* ---- gráficas (SVG propio) ---- */
function sbTip(host) {
  let t = host.querySelector('.sb-tip'); if (!t) { t = document.createElement('div'); t.className = 'sb-tip'; t.hidden = true; host.append(t); }
  return { show(html, x, y) { t.innerHTML = html; t.hidden = false; const w = host.clientWidth, tw = t.offsetWidth; t.style.left = Math.max(0, Math.min(w - tw, x - tw / 2)) + 'px'; t.style.top = Math.max(0, y - t.offsetHeight - 10) + 'px'; }, hide() { t.hidden = true; } };
}
// escala «redonda» para el eje: 3 líneas
function sbAxis(max) { if (max <= 0) return { top: 1, ticks: [0, 1] }; const raw = max / 3, p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || raw; const top = Math.ceil(max / step) * step, ticks = []; for (let v = 0; v <= top + step / 2; v += step) ticks.push(v); return { top, ticks }; }
const sbAxFmt = v => v >= 1e6 ? (v / 1e6).toFixed(v % 1e6 ? 1 : 0).replace('.', ',') + ' M' : v >= 1e3 ? (v / 1e3).toFixed(v % 1e3 ? 1 : 0).replace('.', ',') + ' mil' : String(Math.round(v));
function sbFrame(el, H, vals, opt = {}) {
  const W = Math.max(260, el.clientWidth || 600), L = 46, R = 8, T = 10, B = 24, ax = sbAxis(Math.max(...vals, opt.min || 0)), ph = H - T - B, pw = W - L - R;
  const y = v => T + ph - (v - (opt.base || 0)) / ((ax.top - (opt.base || 0)) || 1) * ph;
  let g = '';
  for (const v of ax.ticks) { if (v < (opt.base || 0)) continue; const yy = Math.round(y(v)) + .5; g += `<line class="sb-gl${v === (opt.base || 0) ? ' b' : ''}" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="sb-ax" x="${L - 8}" y="${yy + 4}" text-anchor="end">${sbAxFmt(v)}</text>`; }
  return { W, H, L, R, T, B, ph, pw, y, grid: g };
}
// barra con la punta redondeada, apoyada en la base
const sbBar = (x, y, w, h, cls, i) => { const r = Math.min(4, w / 2, h); return `<path class="${cls}" data-i="${i}" d="M${x},${y + h}V${y + r}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y + h}z"/>`; };
function sbHover(el, svg, n, slot, f, html, onClick) {
  const tip = sbTip(el), marks = svg.querySelectorAll('[data-i]');
  const at = e => { const b = svg.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - f.L) / slot); return i >= 0 && i < n ? i : -1; };
  svg.onmousemove = e => { const i = at(e); for (const m of marks) m.classList.toggle('hv', +m.dataset.i === i); if (i < 0) { tip.hide(); return; } const h = html(i); if (!h) { tip.hide(); return; } tip.show(h.html, f.L + slot * (i + .5), h.y); svg.style.cursor = onClick && h.click ? 'pointer' : ''; };
  svg.onmouseleave = () => { tip.hide(); for (const m of marks) m.classList.remove('hv'); };
  if (onClick) svg.onclick = e => { const i = at(e); if (i >= 0) onClick(i); };
}
function sbChartDias(el, k) {
  if (!el) return; const D = k.days, f = sbFrame(el, 220, D.map(d => d.views)), slot = f.pw / D.length, bw = Math.max(2, Math.min(24, slot - 2));
  let s = f.grid;
  D.forEach((d, i) => { if (d.views > 0) { const y = f.y(d.views), h = Math.max(2, f.T + f.ph - y); s += sbBar(f.L + slot * i + (slot - bw) / 2, f.T + f.ph - h, bw, h, 'sb-b', i); }
    if (i % Math.ceil(D.length / (f.W < 520 ? 4 : 7)) === 0) s += `<text class="sb-ax" x="${f.L + slot * (i + .5)}" y="${f.H - 6}" text-anchor="middle">${new Date(sbDayMs(d.d)).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')}</text>`; });
  el.innerHTML = `<svg width="${f.W}" height="${f.H}" viewBox="0 0 ${f.W} ${f.H}" role="img" aria-label="Vistas por día de publicación en los últimos ${D.length} días">${s}</svg>`;
  sbHover(el, el.firstChild, D.length, slot, f, i => ({ html: `<b>${sbDayTxt(D[i].d)}</b>${D[i].n ? sbFull(D[i].views) + ' vistas · ' + D[i].n + (D[i].n === 1 ? ' vídeo' : ' vídeos') : 'No subió nada'}`, y: D[i].views ? f.y(D[i].views) : f.T + f.ph - 12 }));
}
function sbChartVids(el, k) {
  if (!el) return; const V = k.serie, f = sbFrame(el, 220, V.map(x => +x.views || 0)), slot = f.pw / V.length, gap = slot >= 6 ? 2 : slot >= 3 ? 1 : 0, bw = Math.max(1, Math.min(24, slot - gap));
  let s = f.grid;
  V.forEach((x, i) => { const y = f.y(+x.views || 0), h = Math.max(2, f.T + f.ph - y); s += sbBar(f.L + slot * i + (slot - bw) / 2, f.T + f.ph - h, bw, h, 'sb-b' + (x.x >= 2 ? ' hot' : ''), i); });
  const my = Math.round(f.y(k.mean)) + .5; s += `<line class="sb-mean" x1="${f.L}" x2="${f.W - f.R}" y1="${my}" y2="${my}"/><text class="sb-ax sb-ml" x="${f.W - f.R - 2}" y="${my - 5}" text-anchor="end">media ${ctFmt(k.mean)}</text>`;
  const lab = (i, anchor) => `<text class="sb-ax" x="${anchor === 'start' ? f.L : f.W - f.R}" y="${f.H - 6}" text-anchor="${anchor}">${new Date(V[i].ts * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')}</text>`;
  s += lab(0, 'start') + (V.length > 1 ? lab(V.length - 1, 'end') : '');
  el.innerHTML = `<svg width="${f.W}" height="${f.H}" viewBox="0 0 ${f.W} ${f.H}" role="img" aria-label="Vistas de cada vídeo de los últimos ${k.dias} días, en orden">${s}</svg>`;
  sbHover(el, el.firstChild, V.length, slot, f, i => ({ html: `<b>${sbFull(V[i].views)} vistas${V[i].base > 0 ? ' · ' + sbX(V[i]) + ' su media' : ''}</b>${new Date(V[i].ts * 1000).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')} · ${sbEsc((V[i].desc || '').slice(0, 70))}`, y: f.y(+V[i].views || 0), click: true }), i => window.open(V[i].url, '_blank', 'noopener'));
}
function sbChartSeg(el, rows) {
  if (!el) return; const P = rows.filter(r => r.seg != null).slice(0, 90).reverse(); if (P.length < 2) { el.innerHTML = ''; return; }
  const vals = P.map(r => r.seg), mn = Math.min(...vals), mx = Math.max(...vals), pad = Math.max(1, (mx - mn) * .15), lo = Math.max(0, Math.floor(mn - pad)), hi = Math.ceil(mx + pad);
  const W = Math.max(260, el.clientWidth || 600), H = 200, L = 58, R = 14, T = 12, B = 24, ph = H - T - B, pw = W - L - R, t0 = sbDayMs(P[0].d), t1 = sbDayMs(P[P.length - 1].d);
  const x = r => L + (t1 > t0 ? (sbDayMs(r.d) - t0) / (t1 - t0) : .5) * pw, y = v => T + ph - (v - lo) / ((hi - lo) || 1) * ph;
  let s = ''; for (const v of [lo, (lo + hi) / 2, hi]) { const yy = Math.round(y(v)) + .5; s += `<line class="sb-gl" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="sb-ax" x="${L - 8}" y="${yy + 4}" text-anchor="end">${sbNum(v)}</text>`; }
  s += `<path class="sb-ln" d="${P.map((r, i) => (i ? 'L' : 'M') + x(r).toFixed(1) + ',' + y(r.seg).toFixed(1)).join('')}"/>`;
  if (P.length <= 40) P.forEach((r, i) => { s += `<circle class="sb-pt" data-i="${i}" cx="${x(r).toFixed(1)}" cy="${y(r.seg).toFixed(1)}" r="4"/>`; });
  s += `<text class="sb-ax" x="${L}" y="${H - 6}" text-anchor="start">${sbDayTxt(P[0].d).replace(/^\S+ /, '')}</text><text class="sb-ax" x="${W - R}" y="${H - 6}" text-anchor="end">${sbDayTxt(P[P.length - 1].d).replace(/^\S+ /, '')}</text>`;
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Seguidores día a día">${s}</svg>`;
  const svg = el.firstChild, tip = sbTip(el), pts = svg.querySelectorAll('.sb-pt');
  svg.onmousemove = e => { const b = svg.getBoundingClientRect(), mxp = e.clientX - b.left; let bi = 0, bd = 1e9; P.forEach((r, i) => { const d = Math.abs(x(r) - mxp); if (d < bd) { bd = d; bi = i; } });
    for (const p of pts) p.classList.toggle('hv', +p.dataset.i === bi); const r = P[bi], prev = P[bi - 1];
    tip.show(`<b>${sbFull(r.seg)} seguidores</b>${sbDayTxt(r.d)}${prev ? ' · ' + (r.seg - prev.seg >= 0 ? '+' : '−') + sbFull(Math.abs(r.seg - prev.seg)) : ''}`, x(r), y(r.seg)); };
  svg.onmouseleave = () => { tip.hide(); for (const p of pts) p.classList.remove('hv'); };
}

async function sbRender() {
  await sbLoad(); sbQuick();
  if (SB.cur && (!SB.data || SB.data.acc !== SB.cur)) SB.data = await sbGet(SB.cur);
  if (SB.cur && !SB.data && !SB.busy) SB.cur = '';
  sbPaint();
  // al entrar, si lo que se ve es de una cuenta seguida y ya tiene unas horas, se refresca sola
  if (SB.cur && SB.data && !SB.busy && SB.seg.includes(SB.cur) && !sbFresh(SB.data)) sbOpen(SB.cur, true);
}
setTimeout(() => {
  if (!$('sbForm')) return;
  $('sbForm').onsubmit = e => { e.preventDefault(); const a = sbNorm($('sbIn').value); if (!a) { sbSay(SB_ERR.cuenta, 'off'); $('sbIn').focus(); return; } $('sbIn').value = ''; sbOpen(a); };
  $('sbIn').onkeydown = e => e.stopPropagation();
  // las seguidas: una lectura al día cada una; se mira cada 10 minutos por si toca alguna
  setTimeout(() => sbAuto().catch(() => {}), 45000);
  setInterval(() => sbAuto().catch(() => {}), 10 * 60 * 1000);
}, 0);
@@fin
