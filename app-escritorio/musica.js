/* ---------- Música viral: las canciones en tendencia en TikTok y el buscador de sonidos ----------
   Tres lecturas, todas con ventanas escondidas de la app (cada una con su propia sesión, aparte de tu navegador):
   - ccRun:    la lista «canciones en tendencia» del Centro Creativo de TikTok, por país y periodo.
               TikTok cambió su web (dic. 2026): la dirección de siempre ahora lleva a «TikTok One Creative Suite» y sin cuenta no
               enseña canciones. Por eso ya no se depende de una dirección ni de una petición concretas: se escucha TODO lo que
               TikTok le manda a la página y se reconoce cualquier lista de canciones, venga con los nombres que venga.
               1) la dirección de siempre y las nuevas, sin sesión; 2) si pide iniciar sesión, se avisa (la sesión la inicias tú
               en su ventana); 3) con sesión, se recorren los enlaces y pestañas de música buscando el ranking;
               4) todo lo visto queda apuntado en el registro para saber el camino aunque falle.
   - ttSounds: buscar un sonido por nombre: se busca en TikTok y se juntan los sonidos de los vídeos que salen.
   - ttSound:  la ficha de un sonido (su audio y cuántos vídeos lo usan).
   Cortex no toca contraseñas ni cookies ni resuelve verificaciones: si TikTok pide algo, se te enseña la ventana a ti. */
const wait = ms => new Promise(r => setTimeout(r, ms));
const num = x => +String(x == null ? 0 : x).replace(/[^\d.-]/g, '') || 0;
const str = x => (typeof x === 'string' ? x : x == null ? '' : String(x));
const CC_PAGE = '/business/creativecenter/inspiration/popular/music/pc/en';   // la de siempre (ahora redirige)
const CC_TRENDS = '/creative/creativeCenter/trends';                             // la nueva (hashtags, creadores, vídeos)
const CC_NEW = ['/creative/creativeCenter/trends/music', '/creative/creativeCenter/trends/song', '/creative/creativeCenter/trends/sound'];
const CC_ONE = '/creative/creatormarketplace?aioChannel=creative_center';       // TikTok One
const PERIODS = [7, 30, 120];
const MUS_RE = /music|song|sound|audio|canci[oó]n|m[uú]sica|sonido/i;
const TAB_RE = /^(trending |popular |top )?(songs?|music|sounds?|canciones|m[uú]sica|sonidos?)$/i;
const SI_RANK = /rank|trend|popular|hot|top|chart/i, NO_RANK = /librar|commercial|search|suggest|favorit|collect|playlist/i;
const AQUI_NO = /creativecenter\/music|librar|commercial/i;   // la «Commercial Music Library» es un catálogo de música, no un ranking

// ---- Centro Creativo ----
// ¿esto es una canción? Vale con cualquiera de los nombres que usa TikTok (song_id, clip_id, music_id, sound_id… · title, song_name, music_name…)
const ID_K = ['song_id', 'songId', 'clip_id', 'clipId', 'music_id', 'musicId', 'sound_id', 'soundId', 'audio_id', 'audioId', 'track_id', 'trackId'];
const T_K = ['title', 'song_name', 'songName', 'music_name', 'musicName', 'sound_name', 'soundName', 'track_name', 'trackName', 'name'];
const AR_K = ['author', 'artist', 'singer', 'artist_name', 'artistName', 'author_name', 'authorName', 'singer_name', 'singerName'];
const CV_K = ['cover', 'cover_url', 'coverUrl', 'cover_medium', 'coverMedium', 'cover_large', 'coverLarge', 'cover_thumb', 'coverThumb'];
const AU_K = ['music_url', 'musicUrl', 'play_url', 'playUrl', 'audio_url', 'audioUrl', 'preview_url', 'previewUrl'];
const NO_K = ['hashtag_id', 'hashtagId', 'hashtag_name', 'hashtagName'], VID_K = ['item_id', 'itemId', 'video_id', 'videoId', 'aweme_id', 'awemeId', 'item_url', 'itemUrl'];
const pick = (o, ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return null; };
const has = (o, ks) => ks.some(k => k in o);
// una dirección que puede venir como texto o como { url_list: [...] }
const urlOf = v => { if (v && typeof v === 'object') v = v.url_list || v.urlList || v.uri || ''; if (Array.isArray(v)) v = v.find(x => typeof x === 'string' && x) || ''; return typeof v === 'string' ? v : ''; };
function ccId(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o) || has(o, NO_K)) return '';
  const t = pick(o, T_K); if (typeof t !== 'string' || !t) return '';
  const id = pick(o, ID_K);
  if (id && (typeof id === 'string' || typeof id === 'number') && (has(o, AR_K) || has(o, CV_K) || has(o, AU_K) || 'rank' in o || 'duration' in o)) return String(id);
  // sin un número «de canción»: vale si trae su audio y su autor y no es un vídeo
  if (o.id && (typeof o.id === 'string' || typeof o.id === 'number') && has(o, AU_K) && has(o, AR_K) && !has(o, VID_K)) return String(o.id);
  return '';
}
// las canciones que vienen en una respuesta, estén donde estén
function ccCollect(o, out, d = 0) {
  if (!o || d > 40 || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) ccCollect(x, out, d + 1); return; }
  const id = ccId(o);
  if (id) { if (!out.has(id)) out.set(id, o); return; }
  for (const k in o) { const v = o[k]; if (v && typeof v === 'object') ccCollect(v, out, d + 1); }
}
function ccNorm(o) {
  const g = (...ks) => pick(o, ks);
  const id = ccId(o) || String(g('song_id', 'songId', 'clip_id', 'clipId'));
  const rt = num(g('rank_diff_type', 'rankDiffType')), rd = num(g('rank_diff', 'rankDiff'));
  // 1 sube · 2 igual · 3 baja · 4 nueva en la lista; si no viene el tipo, el signo del cambio
  const mov = rt === 4 ? 'nuevo' : rt === 1 ? 'sube' : rt === 3 ? 'baja' : rt === 2 ? 'igual' : rd > 0 ? 'sube' : rd < 0 ? 'baja' : '';
  const rel = g('related_items', 'relatedItems') || [];
  const vids = (Array.isArray(rel) ? rel : []).map(x => x && (x.item_id || x.itemId)).filter(Boolean).slice(0, 4).map(v => 'https://www.tiktok.com/@/video/' + String(v));
  const tr = g('trend') || [];
  const st = (o.stats && typeof o.stats === 'object') ? o.stats : {};
  const sid = String(g('song_id', 'songId', 'music_id', 'musicId', 'sound_id', 'soundId') || id);
  return { id, clip: str(g('clip_id', 'clipId')), title: str(pick(o, T_K)).slice(0, 160), artist: str(pick(o, AR_K)).slice(0, 120), cover: urlOf(pick(o, CV_K)),
    dur: num(g('duration')), rank: num(g('rank')), diff: Math.abs(rd), mov, rt,
    link: str(g('link')) || (/^\d{6,}$/.test(sid) ? 'https://www.tiktok.com/music/x-' + sid : ''),
    audio: urlOf(pick(o, AU_K)),
    country: str(g('country_code', 'countryCode')).toUpperCase(), vids,
    usos: num(g('video_count', 'videoCount', 'user_count', 'userCount', 'publish_cnt', 'publishCnt', 'video_cnt', 'videoCnt') || st.videoCount),
    trend: (Array.isArray(tr) ? tr : []).map(x => +(x && x.value != null ? x.value : x) || 0).slice(-30), src: 'tiktok' };
}
const HDR_NO = /^(:|sec-|proxy-)|^(user-agent|referer|cookie|host|origin|content-length|connection|accept-encoding|accept-charset|keep-alive|te|trailer|upgrade|via|dnt|date|expect)$/i;
const C_K = ['country_code', 'countryCode', 'country', 'region'], P_K = ['period', 'days', 'date_range', 'dateRange'], PG_K = ['page', 'page_num', 'pageNum', 'page_no', 'pageNo', 'current'];
// lo que se ve en la página: si pide iniciar sesión, si hay verificación y los enlaces y pestañas que hablan de música
const CC_STATE = `(() => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const tx = e => (e.innerText || e.textContent || '').replace(/\\s+/g, ' ').trim();
  const t = (document.body && document.body.innerText) || '';
  const els = [...document.querySelectorAll('a,button,[role="button"],[role="tab"],[role="menuitem"]')];
  const login = els.some(e => vis(e) && /^(log ?in|sign in|iniciar sesi[oó]n|inicia sesi[oó]n|acceder)$/i.test(tx(e)));
  const re = ${MUS_RE}, tab = ${TAB_RE}, links = [], seen = new Set();
  const add = (x, h) => { x = x.slice(0, 60); const k = x + '|' + h; if (seen.has(k) || links.length >= 40) return; seen.add(k); links.push({ t: x, h }); };
  for (const e of els) { const x = tx(e), h = e.tagName === 'A' ? (e.href || '') : ''; if (x.length <= 60 && (re.test(x) || re.test(h))) add(x, /^https?:/.test(h) ? h : ''); }
  for (const e of document.querySelectorAll('div,span,li,p')) { if (e.childElementCount || !vis(e)) continue; const x = tx(e); if (x.length <= 24 && tab.test(x) && !e.closest('a[href]')) add(x, ''); }
  const tabs = [...document.querySelectorAll('[role="tab"]')].map(tx).filter(Boolean).slice(0, 20);
  return { url: location.href, title: document.title || '', txt: t.replace(/\\s+/g, ' ').slice(0, 300), captcha: !!document.querySelector('[id*="captcha" i],[class*="captcha" i],iframe[src*="captcha" i]'), login, links, tabs };
})()`;
// pulsar la pestaña o el botón que se llama así (sin dirección propia)
const ccClick = t => `(() => { const tx = e => (e.innerText || e.textContent || '').replace(/\\s+/g, ' ').trim(), want = ${JSON.stringify(t)};
  const e = [...document.querySelectorAll('[role="tab"],button,[role="button"],[role="menuitem"],a,div,span,li,p')].filter(e => tx(e) === want).sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
  if (!e) return false; try { e.scrollIntoView({ block: 'center' }); } catch {} e.click(); return true; })()`;
// lo que la página trae escrito (por si TikTok no manda nada más)
const CC_SSR = `(() => [...document.querySelectorAll('#__NEXT_DATA__,script[type="application/json"]')].map(s => s.textContent || '').filter(t => t.length > 50 && t.length < 4e6).slice(0, 6))()`;
// pulsar «Log in» por ti (solo abre el formulario: la cuenta y la contraseña las pones tú)
const CC_LOGIN_CLICK = `(() => { const tx = e => (e.innerText || e.textContent || '').replace(/\\s+/g, ' ').trim();
  const e = [...document.querySelectorAll('a,button,[role="button"]')].find(e => /^(log ?in|sign in|iniciar sesi[oó]n)$/i.test(tx(e)) && e.getBoundingClientRect().width > 0); if (!e) return false; e.click(); return true; })()`;

/* q: { country: 'ES', period: 7, max: 50 } → { ok, items, country, period, via, login, logged, captcha, … }
   login: TikTok pide iniciar sesión (sin canciones: no enseña la lista sin cuenta; con canciones: solo enseña las primeras) */
async function ccRun(wc, q, { base = 'https://ads.tiktok.com', log = () => {}, slow = 1 } = {}) {
  const country = /^[A-Za-z]{2}$/.test(str(q && q.country)) ? str(q.country).toUpperCase() : 'ES';
  const period = PERIODS.includes(+(q && q.period)) ? +q.period : 7, max = Math.min(Math.max(+(q && q.max) || 50, 5), 100);
  const got = new Map(), otros = new Map(), ssr = new Map(), sueltas = new Map(), reqs = new Map(), sent = new Map(), vistas = new Map(), listas = [], visitas = [], enlaces = new Map();
  let tpl = null, apis = 0, bad = 0, code = null, msg = '', mas = false, claves = '', aqui = '', origin = '';
  try { origin = new URL(base).origin; } catch {}
  const t0 = Date.now(), fin = () => Date.now() - t0 > 110000 * Math.max(slow, 0.3);
  const okHost = u => { try { const x = new URL(u); return x.origin === origin || (x.protocol === 'https:' && /(^|\.)tiktok\.com$/i.test(x.hostname)); } catch { return false; } };
  const body = rq => { try { const j = JSON.parse((rq && rq.postData) || ''); return j && typeof j === 'object' ? j : null; } catch { return null; } };
  // de qué país y periodo es una petición (lo dice su dirección o lo que manda)
  const par = (u, rq) => { let c = '', p = 0; try { const sp = new URL(u).searchParams, b = body(rq) || {};
    for (const k of C_K) { const v = str(sp.get(k) || b[k]); if (/^[A-Za-z]{2}$/.test(v)) { c = v.toUpperCase(); break; } }
    for (const k of P_K) { const v = +(sp.get(k) || b[k]); if (v) { p = v; break; } } } catch {} return { c, p }; };
  // lo que trae una respuesta. Solo cuenta para la lista pedida si es un ranking y es de ESE país y ESE periodo
  const take = (j, url, rq, esRank) => {
    let path = ''; try { path = new URL(url).pathname; } catch {}
    if (j && typeof j === 'object' && 'code' in j && j.code !== 0 && j.code != null && MUS_RE.test(path)) { code = j.code; msg = str(j.msg).slice(0, 120); if (/login|log in|permission|40101/i.test(msg + ' ' + j.code)) mas = true; return 0; }
    const m = new Map(); ccCollect(j, m); if (!m.size) return 0;
    const raws = [...m.values()], u = par(url, rq);
    const rank = esRank || (!NO_RANK.test(path) && (raws.some(x => x.rank != null) || SI_RANK.test(path)) && !(AQUI_NO.test(aqui) && !raws.some(x => x.rank != null)));
    listas.push({ path, n: m.size, rank, c: u.c, p: u.p, k: Object.keys(raws[0]).slice(0, 30).join(',') });
    for (const raw of raws) {
      const n = ccNorm(raw), c = n.country || u.c; n.country = c;
      if (!rank) { sueltas.set(n.id, n); continue; }
      if (!claves) claves = Object.keys(raw).slice(0, 30).join(',');
      if ((!c || c === country) && (!u.p || u.p === period)) { if (!n.rank) n.rank = got.has(n.id) ? got.get(n.id).rank : got.size + 1; got.set(n.id, n); } else otros.set(n.id + '|' + c + '|' + u.p, { ...n, period: u.p });
    }
    if (rank && rq && rq.url && !tpl) tpl = rq;
    return m.size;
  };
  const onMsg = async (ev, method, p) => {
    try {
      if (method === 'Network.requestWillBeSent' && okHost(p.request.url) && /^(XHR|Fetch)$/i.test(p.type || 'XHR')) {
        const rq = { url: p.request.url, method: p.request.method || 'GET', headers: p.request.headers || {}, postData: p.request.postData || '' };
        sent.set(p.requestId, rq); if (sent.size > 400) sent.delete(sent.keys().next().value);
        if (/creative_radar_api\/v\d+\/popular_trend\/sound\/rank_list/.test(rq.url) && rq.method === 'GET') tpl = rq;
      }
      if (method === 'Network.responseReceived' && okHost(p.response.url) && (/json/i.test(p.response.mimeType || '') || /^(XHR|Fetch)$/i.test(p.type || ''))) {
        let k = ''; try { k = new URL(p.response.url).pathname.replace(/^\/creative_radar_api\/v\d+\//, ''); } catch {}
        if (k && (vistas.size < 60 || vistas.has(k))) vistas.set(k, (vistas.get(k) || 0) + 1);
        reqs.set(p.requestId, p.response.url);
      }
      if (method === 'Network.loadingFinished' && reqs.has(p.requestId)) {
        const url = reqs.get(p.requestId), rq = sent.get(p.requestId); reqs.delete(p.requestId);
        if (p.encodedDataLength > 6e6) return;
        try { const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId });
          const t = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body; if (!/^\s*[\[{]/.test(t)) return;
          take(JSON.parse(t), url, rq); apis++; } catch { bad++; }
      }
    } catch {}
  };
  // repetir la petición de la propia página (con sus mismas cabeceras), cambiando solo el país, el periodo y la hoja
  const pedir = async page => {
    const u = new URL(tpl.url), vieja = /popular_trend\/sound\/rank_list/.test(u.pathname), b = body(tpl); let hoja = vieja;
    if (vieja) { u.searchParams.set('country_code', country); u.searchParams.set('period', String(period)); u.searchParams.set('page', String(page)); u.searchParams.set('limit', '20'); }
    else for (const [ks, v] of [[C_K, country], [P_K, period], [PG_K, page]]) for (const k of ks) {
      if (u.searchParams.has(k)) { if (ks !== C_K || /^[A-Za-z]{2}$/.test(u.searchParams.get(k))) { u.searchParams.set(k, String(v)); if (ks === PG_K) hoja = true; } }
      if (b && k in b) { if (ks !== C_K || /^[A-Za-z]{2}$/.test(str(b[k]))) { b[k] = typeof b[k] === 'number' ? +v : String(v); if (ks === PG_K) hoja = true; } }
    }
    if (!hoja && page > 1) return -1;   // esa petición no va por hojas
    const hs = {}; for (const [k, v] of Object.entries(tpl.headers)) if (!HDR_NO.test(k) && typeof v === 'string') hs[k] = v;
    const ini = { headers: hs, credentials: 'include' }; if (tpl.method !== 'GET') { ini.method = tpl.method; ini.body = b ? JSON.stringify(b) : tpl.postData; }
    const r = await wc.executeJavaScript(`fetch(${JSON.stringify(u.toString())}, ${JSON.stringify(ini)}).then(async r => ({ s: r.status, t: await r.text() })).catch(e => ({ s: 0, t: String(e) }))`).catch(e => ({ s: 0, t: e.message }));
    let j = null; try { j = JSON.parse(r.t); } catch {}
    if (!j) { log('música: la petición repetida no ha ido (' + r.s + ') ' + str(r.t).replace(/\s+/g, ' ').slice(0, 120)); return -1; }
    const antes = got.size; take(j, u.toString(), { ...tpl, url: u.toString(), postData: b ? JSON.stringify(b) : tpl.postData }, true);
    if (j.code !== 0 && j.code != null) { msg = msg || str(j.msg).slice(0, 120); code = j.code; if (/login|log in|permission|40101/i.test(msg + ' ' + j.code)) mas = true; log('música: la hoja ' + page + ' contesta ' + j.code + ' ' + msg); return -1; }
    return got.size - antes;
  };
  const estado = async () => { const st = await wc.executeJavaScript(CC_STATE).catch(() => null) || {}; for (const l of st.links || []) if (!enlaces.has(l.t + '|' + l.h) && enlaces.size < 60) enlaces.set(l.t + '|' + l.h, l); return st; };
  const leerEscrito = async () => { if (AQUI_NO.test(aqui)) return; try { for (const t of await wc.executeJavaScript(CC_SSR)) { try { const m = new Map(); ccCollect(JSON.parse(t), m); for (const raw of m.values()) { if (!claves) claves = Object.keys(raw).slice(0, 30).join(','); const n = ccNorm(raw); ssr.set(n.id, n); } } catch {} } } catch {} };
  const hay = () => got.size || ssr.size || otros.size, hallado = () => got.size || otros.size;   // hallado: ya ha llegado un ranking (aunque sea de otro país: se repite su petición con el tuyo)
  // abrir una dirección y apuntar adónde lleva de verdad
  const ir = async (url, espera, blando) => {
    aqui = url;
    await wc.loadURL(url).catch(e => { if (!/ERR_ABORTED/.test(e.message) && !blando) throw e; });
    await wait(espera * slow);
    const final = wc.getURL(); aqui = final;
    visitas.push({ de: url.replace(origin, ''), a: final.replace(origin, ''), t: str(await wc.executeJavaScript('document.title').catch(() => '')).slice(0, 60) });
    return final;
  };
  const sinQ = u => { try { const x = new URL(u); return x.origin + x.pathname.replace(/\/$/, ''); } catch { return u; } };
  let via = '', st = {}, logged = false, explorado = 0;
  try {
    if (!wc.getURL()) await wc.loadURL('about:blank').catch(() => {});
    try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await Promise.race([wc.debugger.sendCommand('Network.enable'), wait(4000)]); } catch (e) { log('música: ' + e.message); }
    wc.debugger.on('message', onMsg);
    // 1) la dirección de siempre (TikTok ahora la manda a la web nueva)
    const qs = `?countryCode=${country}&period=${period}`;
    const f1 = await ir(`${base}${CC_PAGE}${qs}`, 5000);
    await leerEscrito();
    const movida = !f1.includes(CC_PAGE);
    // si la página aún no ha pedido nada, se baja y se pulsa «ver más» como harías tú: así pide la lista
    for (let i = 0; i < 3 && !tpl && !movida; i++) {
      await wc.executeJavaScript(`(() => { window.scrollBy(0, document.documentElement.scrollHeight); const b = [...document.querySelectorAll('button,[role="button"],a,div[class*="ViewMore" i],span[class*="ViewMore" i]')].find(e => /^(view more|ver m[aá]s|load more|see more)$/i.test((e.innerText || '').trim())); if (b) b.click(); })()`).catch(() => {});
      await wait(2200 * slow);
    }
    if (got.size) via = 'pagina';
    st = await estado();
    // 2) las direcciones nuevas, sin sesión: por si la lista de canciones está en alguna
    if (!hay() && movida && !st.captcha) {
      const vistasYa = new Set([sinQ(f1)]);
      for (const pth of CC_NEW) {
        if (hay() || fin()) break;
        const f = await ir(`${base}${pth}${qs}`, 3500, true); await leerEscrito(); st = await estado();
        if (vistasYa.has(sinQ(f))) continue;   // lleva a la misma de antes: esa dirección no existe
        vistasYa.add(sinQ(f));
        if (!hay()) { await wc.executeJavaScript('window.scrollBy(0, document.documentElement.scrollHeight)').catch(() => {}); await wait(1500 * slow); }
      }
      if (got.size) via = 'nueva';
    }
    if (movida && !st.login && str(st.txt).length < 40) { await wait(3000 * slow); st = await estado(); }   // aún no ha pintado nada: se espera un poco más
    logged = !st.login && str(st.txt).length >= 40;
    const cola = [], tarde = [], hechas = new Set(visitas.map(v => sinQ(origin + v.a))), pulsadas = new Set();   // tarde: la biblioteca de música comercial, lo último
    const meter = ls => { for (const l of ls || []) if (l.h && okHost(l.h) && !hechas.has(sinQ(l.h))) (AQUI_NO.test(l.h) ? tarde : cola).push({ h: l.h }); };
    // pulsar las pestañas de música (las que no tienen dirección propia) de la página en la que se está
    const probar = async donde => {
        const s = await estado();
        for (const l of (s.links || []).filter(l => !l.h)) {
          if (hallado() || fin() || pulsadas.has(donde + '|' + l.t) || pulsadas.size >= 8) continue;
          pulsadas.add(donde + '|' + l.t);
          const ok = await wc.executeJavaScript(ccClick(l.t)).catch(() => false);
          visitas.push({ de: 'pestaña «' + l.t + '»', a: ok ? 'pulsada' : 'no está', t: '' });
          if (ok) { await wait(3000 * slow); aqui = wc.getURL(); await leerEscrito(); }
        }
        meter((await estado()).links);
    };
    // si en la página nueva hay una pestaña de canciones a la vista (con o sin sesión), se pulsa
    if (!hay() && movida && !st.captcha) { await probar(sinQ(wc.getURL())); if (hallado()) via = 'pestaña'; }
    // 3) con la sesión iniciada: se recorren los enlaces de música (también dentro de TikTok One) buscando el ranking
    if (!hay() && movida && logged && !st.captcha) {
      cola.push({ h: base + CC_TRENDS + qs }, { h: base + CC_ONE });
      while ((cola.length || tarde.length) && !hallado() && explorado < 8 && !fin()) {
        const c = cola.shift() || tarde.shift(); if (hechas.has(sinQ(c.h))) continue;
        hechas.add(sinQ(c.h)); explorado++;
        const f = await ir(c.h, 4000, true); hechas.add(sinQ(f)); await leerEscrito();
        const s2 = await estado(); if (s2.captcha) { st = s2; break; }
        if (!hallado()) { await wc.executeJavaScript('window.scrollBy(0, document.documentElement.scrollHeight)').catch(() => {}); await wait(1200 * slow); await probar(sinQ(f)); }
      }
      if (hallado()) via = 'explorada';
      st = { ...(await estado()), login: false };
    }
    // las hojas siguientes: se repite la petición de la página
    if (tpl && got.size < max && !fin()) {
      const de = got.size;
      for (let page = got.size ? Math.floor(got.size / 20) + 1 : 1; page <= 5 && got.size < max; page++) { const n = await pedir(page); if (n <= 0) break; await wait((500 + Math.random() * 500) * slow); }
      if (got.size > de && !via) via = 'repetida'; else if (got.size > de) via += '+repetida';
    }
    // sin nada confirmado: lo escrito en la página, si es del país pedido (el periodo no se puede comprobar)
    let items = [...got.values()], real = country;
    if (!items.length) {
      const mine = [...ssr.values()].filter(x => !x.country || x.country === country);
      if (mine.length) { items = mine; via = 'escrito'; }
      else {   // TikTok solo ha dado la de otro país: se entrega diciendo de cuál es
        const rest = [...ssr.values(), ...[...otros.values()].filter(x => !x.period || x.period === period)];
        const c = (rest[0] || {}).country || '';
        if (c) { const seen = new Set(); items = rest.filter(x => x.country === c && !seen.has(x.id) && seen.add(x.id)); real = c; via = 'otro-pais'; }
      }
    }
    items.sort((a, b) => (a.rank || 999) - (b.rank || 999)); items = items.slice(0, max);
    const pide = !items.length && !!st.login;
    log('música', country, period + ' d:', items.length, 'canciones · vía', via || '-', '· respuestas', apis, bad ? '(' + bad + ' ilegibles)' : '', '· petición de la página:', tpl ? 'sí' : 'no', '· escritas:', ssr.size, '· de otra lista:', otros.size, code != null ? '· código ' + code + ' ' + msg : '', '· con audio:', items.filter(x => x.audio).length);
    // el camino, para la próxima vez: adónde lleva cada dirección, qué enlaces hablan de música y qué listas han llegado
    if (movida || !items.length) {
      log('música · camino:', visitas.map(v => v.de + ' → ' + v.a + (v.t ? ' «' + v.t + '»' : '')).join(' | ').slice(0, 1500));
      log('música · sesión:', st.captcha ? 'TikTok pide una verificación' : pide ? 'sin iniciar (la página enseña «Log in»)' : logged ? 'iniciada (no se ve «Log in»)' : '?', '· pestañas:', (st.tabs || []).join(', ') || '-');
      log('música · enlaces y pestañas de música:', [...enlaces.values()].map(l => '«' + l.t + '»' + (l.h ? ' ' + l.h.replace(origin, '') : ' (pestaña)')).join(' | ').slice(0, 1500) || 'ninguno');
      log('música · listas de canciones recibidas:', listas.map(l => l.path + ' (' + l.n + (l.rank ? ', ranking' : ', no es ranking') + (l.c ? ', ' + l.c : '') + (l.p ? ', ' + l.p + ' d' : '') + ') campos: ' + l.k).join(' | ').slice(0, 1500) || 'ninguna');
      log('música · TikTok pidió:', [...vistas].map(([k, n]) => k + (n > 1 ? '×' + n : '')).join(' ').slice(0, 1500) || 'nada');
    }
    if (!items.length) log('música sin canciones · título:', str(st.title).slice(0, 80), '· TikTok pidió:', [...vistas].map(([k, n]) => k + (n > 1 ? '×' + n : '')).join(' ').slice(0, 300) || 'nada', '· en pantalla:', str(st.txt).replace(/\s+/g, ' ').slice(0, 200));
    else if (claves) log('música · campos de una canción:', claves);
    return { ok: true, gen: 2, items, country: real, pedido: country, period, via, login: pide || (!!items.length && mas), logged: movida ? logged : null, movida, captcha: !items.length && !!st.captcha, code, sueltas: sueltas.size,
      vacio: items.length ? '' : str(st.txt).replace(/\s+/g, ' ').slice(0, 160) };
  } catch (e) { log('música fallo: ' + e.message); return { ok: false, error: e.message }; }
  finally { try { wc.debugger.removeListener('message', onMsg); } catch {} }
}
// al enseñarte la ventana: se pulsa «Log in» por ti para que salga el formulario (la cuenta y la contraseña las pones tú)
const ccLoginClick = wc => wc.executeJavaScript(CC_LOGIN_CLICK).catch(() => false);

// ---- TikTok: sonidos de los vídeos de una búsqueda ----
// vídeos con su sonido (music) dentro de una respuesta de TikTok
function ttMusicCollect(o, out, d = 0) {
  if (!o || d > 16 || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) ttMusicCollect(x, out, d + 1); return; }
  const m = o.music;
  if (o.id && m && typeof m === 'object' && m.id && typeof m.title === 'string' && (o.author || o.stats || o.statsV2)) out.set(String(o.id), o);
  for (const k in o) { const v = o[k]; if (v && typeof v === 'object') ttMusicCollect(v, out, d + 1); }
}
const flat = s => str(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// de los vídeos a los sonidos: cada sonido una vez, con cuántos vídeos de la búsqueda lo usan; primero los que se llaman como lo buscado
function ttGroup(vids, term) {
  const by = new Map(), q = flat(term), qs = q.split(' ').filter(w => w.length > 1);
  for (const v of vids) {
    const m = v.music, id = String(m.id), a = v.author || {}, uid = typeof a === 'string' ? a : (a.uniqueId || ''), st = Object.assign({}, v.stats || {}, v.statsV2 || {});
    let s = by.get(id);
    if (!s) by.set(id, s = { id, title: str(m.title).slice(0, 160), artist: str(m.authorName).slice(0, 120), cover: str(m.coverMedium || m.coverLarge || m.coverThumb), audio: str(m.playUrl), dur: num(m.duration), original: !!m.original,
      link: 'https://www.tiktok.com/music/x-' + id, n: 0, views: 0, _v: [], src: 'tiktok' });
    if (!s.audio && m.playUrl) s.audio = str(m.playUrl);
    s.n++; s.views += num(st.playCount); s._v.push([num(st.playCount), `https://www.tiktok.com/@${uid}/video/${v.id}`]);
  }
  const out = [...by.values()].map(s => {
    const t = flat(s.title + ' ' + s.artist), hit = q && t.includes(q) ? 2 : qs.length && qs.every(w => t.includes(w)) ? 1.5 : qs.filter(w => t.includes(w)).length / Math.max(1, qs.length);
    const vids2 = s._v.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]); delete s._v;
    return { ...s, vids: vids2, _s: hit * 1000 + (s.original ? 0 : 150) + Math.min(s.n, 30) * 12 + Math.log10(1 + s.views) };
  });
  out.sort((a, b) => b._s - a._s); for (const s of out) delete s._s;
  return out;
}
const TT_STATE = `(() => { const t = (document.body && document.body.innerText) || ''; return { captcha: !!document.querySelector('[id*="captcha" i],[class*="captcha" i]'), login: /iniciar sesi[oó]n|inicia sesi[oó]n|log in to|sign up/i.test(t), txt: t.slice(0, 200) }; })()`;
async function ttWatch(wc, re, onJson, log) {
  const reqs = new Set();
  const onMsg = async (ev, method, p) => {
    try {
      if (method === 'Network.responseReceived' && re.test(p.response.url)) reqs.add(p.requestId);
      if (method === 'Network.loadingFinished' && reqs.has(p.requestId)) { reqs.delete(p.requestId);
        const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId }); onJson(JSON.parse(r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body)); }
    } catch {}
  };
  if (!wc.getURL()) await wc.loadURL('about:blank').catch(() => {});
  try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await Promise.race([wc.debugger.sendCommand('Network.enable'), wait(4000)]); } catch (e) { log('música: ' + e.message); }
  wc.debugger.on('message', onMsg);
  return () => { try { wc.debugger.removeListener('message', onMsg); } catch {} };
}
const SSR = `(() => { const s = document.querySelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__,#SIGI_STATE'); return s ? s.textContent : ''; })()`;

/* q: { q: 'nombre de la canción', scrolls } → { ok, items, login, captcha } */
async function ttSounds(wc, q, { base = 'https://www.tiktok.com', log = () => {}, slow = 1 } = {}) {
  const term = str(q && q.q).trim().slice(0, 80); if (!term) return { ok: false, error: 'Escribe el nombre de la canción' };
  const vids = new Map(); let off = () => {};
  try {
    off = await ttWatch(wc, /\/api\/(search|recommend|challenge)\//, j => ttMusicCollect(j, vids), log);
    await wc.loadURL(`${base}/search/video?q=${encodeURIComponent(term)}`).catch(e => { if (!/ERR_ABORTED/.test(e.message)) throw e; });
    await wait(4000 * slow);
    try { const t = await wc.executeJavaScript(SSR); if (t) ttMusicCollect(JSON.parse(t), vids); } catch {}
    let still = 0;
    for (let i = 0; i < Math.min((q && q.scrolls) || 4, 10) && vids.size < 90 && still < 2; i++) {
      const before = vids.size;
      await wc.executeJavaScript('window.scrollBy(0, document.documentElement.scrollHeight)').catch(() => {}); await wait((1600 + Math.random() * 900) * slow);
      still = vids.size === before ? still + 1 : 0;
    }
    await wait(600 * slow);
    const st = await wc.executeJavaScript(TT_STATE).catch(() => ({}));
    const items = ttGroup([...vids.values()], term).slice(0, 30);
    log('música buscar «' + term + '»:', vids.size, 'vídeos ·', items.length, 'sonidos · con audio:', items.filter(x => x.audio).length, !vids.size ? '· en pantalla: ' + str(st.txt).replace(/\s+/g, ' ').slice(0, 160) : '');
    return { ok: true, items, captcha: !vids.size && !!st.captcha, login: !vids.size && !st.captcha && !!st.login };
  } catch (e) { log('música buscar fallo: ' + e.message); return { ok: false, error: e.message }; }
  finally { off(); }
}

/* La ficha de un sonido: q = { id } → { ok, audio, usos, … } */
function ttFindSound(o, id, d = 0) {
  if (!o || d > 16 || typeof o !== 'object') return null;
  if (Array.isArray(o)) { for (const x of o) { const r = ttFindSound(x, id, d + 1); if (r) return r; } return null; }
  if (o.music && typeof o.music === 'object' && String(o.music.id) === id && o.music.playUrl) return { m: o.music, st: o.stats || {} };
  if (String(o.id) === id && typeof o.playUrl === 'string' && o.playUrl && typeof o.title === 'string') return { m: o, st: {} };
  for (const k in o) { const v = o[k]; if (v && typeof v === 'object') { const r = ttFindSound(v, id, d + 1); if (r) return r; } }
  return null;
}
async function ttSound(wc, q, { base = 'https://www.tiktok.com', log = () => {}, slow = 1 } = {}) {
  const id = str(q && q.id); if (!/^\d{4,25}$/.test(id)) return { ok: false, error: 'Ese sonido no tiene número de TikTok' };
  let hit = null, off = () => {};
  try {
    off = await ttWatch(wc, /\/api\/(music|item)\//, j => { hit = hit || ttFindSound(j, id); }, log);
    await wc.loadURL(`${base}/music/x-${id}`).catch(e => { if (!/ERR_ABORTED/.test(e.message)) throw e; });
    for (let i = 0; i < 8 && !hit; i++) {
      await wait(1000 * slow);
      try { const t = await wc.executeJavaScript(SSR); if (t) hit = ttFindSound(JSON.parse(t), id); } catch {}
    }
    const st = hit ? {} : await wc.executeJavaScript(TT_STATE).catch(() => ({}));
    log('música sonido', id + ':', hit ? 'con audio' : 'sin audio' + (st.captcha ? ' (TikTok pide una verificación)' : st.login ? ' (TikTok pide iniciar sesión)' : '') + ' · en pantalla: ' + str(st.txt).replace(/\s+/g, ' ').slice(0, 120));
    if (!hit) return { ok: true, audio: '', captcha: !!st.captcha, login: !st.captcha && !!st.login };
    const m = hit.m;
    return { ok: true, id, audio: str(m.playUrl), title: str(m.title), artist: str(m.authorName), cover: str(m.coverMedium || m.coverLarge || m.coverThumb), dur: num(m.duration), usos: num(hit.st.videoCount) };
  } catch (e) { log('música sonido fallo: ' + e.message); return { ok: false, error: e.message }; }
  finally { off(); }
}

// ---- bajar el audio de un sonido (solo de los servidores de TikTok) ----
const HOSTS = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktokv\.com|tiktokv\.us|tiktokv\.eu|tiktok\.com|ibytedtos\.com|byteoversea\.com|muscdn\.com|ibyteimg\.com|byteimg\.com)$/i;
function audioUrlOk(u, extra = []) {
  try { const x = new URL(u); return (x.protocol === 'https:' && HOSTS.test(x.hostname)) || extra.includes(x.origin); } catch { return false; }
}
// «ID3…», mp3 sin etiqueta, m4a/mp4, ogg, wav → la extensión; '' si no parece audio
function audioKind(b) {
  if (!b || b.length < 12) return '';
  if (b.slice(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0)) return 'mp3';
  if (b.slice(4, 8).toString('latin1') === 'ftyp') return 'm4a';
  if (b.slice(0, 4).toString('latin1') === 'OggS') return 'ogg';
  if (b.slice(0, 4).toString('latin1') === 'RIFF') return 'wav';
  return '';
}
// se pide con la sesión aparte de la app y diciendo que se viene de TikTok (sin eso TikTok a veces no lo da)
function bajar(ses, url, referer, max) {
  return new Promise((res, rej) => {
    const { net } = require('electron');
    const rq = net.request({ url, session: ses, referrerPolicy: 'unsafe-url', redirect: 'follow' }), ch = []; let n = 0, fin = false;
    const t = setTimeout(() => { if (!fin) { fin = true; try { rq.abort(); } catch {} rej(new Error('tarda demasiado')); } }, 45000);
    const ok = v => { if (!fin) { fin = true; clearTimeout(t); res(v); } }, ko = e => { if (!fin) { fin = true; clearTimeout(t); rej(e); } };
    try { rq.setHeader('Referer', referer); } catch {}
    rq.on('response', r => {
      r.on('data', d => { n += d.length; if (n > max) { try { rq.abort(); } catch {} ko(new Error('pesa demasiado')); } else ch.push(d); });
      r.on('end', () => ok({ status: r.statusCode, type: String(r.headers['content-type'] || ''), body: Buffer.concat(ch) })); r.on('error', ko);
    });
    rq.on('error', ko); rq.end();
  });
}
async function audioGet(ses, url, { log = () => {}, extra = [], referer = 'https://www.tiktok.com/' } = {}) {
  if (!audioUrlOk(url, extra)) { log('música audio: dirección que no es de TikTok, no se baja'); return { ok: false, error: 'no es de TikTok' }; }
  try {
    try { ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?cortex\/\S+/i, '')); } catch {}
    const r = await bajar(ses, url, referer, 40 * 1048576);
    if (r.status < 200 || r.status > 299) { log('música audio: TikTok contesta ' + r.status); return { ok: false, error: 'TikTok contesta ' + r.status }; }
    const b = r.body, ext = audioKind(b);
    if (b.length < 8000 || !ext) { log('música audio: no parece un audio (' + b.length + ' bytes, ' + (r.type || '?') + ')'); return { ok: false, error: 'no parece un audio' }; }
    log('música audio: bajado,', Math.round(b.length / 1024), 'KB,', ext);
    return { ok: true, bytes: b, ext };
  } catch (e) { log('música audio fallo: ' + e.message); return { ok: false, error: e.message }; }
}

module.exports = { ccCollect, ccNorm, ccId, ccRun, ccLoginClick, CC_TRENDS, ttMusicCollect, ttGroup, ttSounds, ttFindSound, ttSound, audioUrlOk, audioKind, audioGet, CC_PAGE };
