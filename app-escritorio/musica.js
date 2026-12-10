/* ---------- Música viral: las canciones en tendencia en TikTok y el buscador de sonidos ----------
   Tres lecturas, todas con ventanas escondidas de la app (cada una con su propia sesión, aparte de tu navegador):
   - ccRun:    la lista pública «canciones en tendencia» del Centro Creativo de TikTok, por país y periodo.
               Se abre la página y se lee lo que TikTok le manda a la propia página; si la página no hace caso del país,
               se repite SU MISMA petición cambiando solo el país, el periodo y la hoja.
   - ttSounds: buscar un sonido por nombre: se busca en TikTok y se juntan los sonidos de los vídeos que salen.
   - ttSound:  la ficha de un sonido (su audio y cuántos vídeos lo usan).
   Cortex no toca contraseñas ni cookies ni resuelve verificaciones: si TikTok pide algo, se te enseña la ventana a ti. */
const wait = ms => new Promise(r => setTimeout(r, ms));
const num = x => +String(x == null ? 0 : x).replace(/[^\d.-]/g, '') || 0;
const str = x => (typeof x === 'string' ? x : x == null ? '' : String(x));
const CC_PAGE = '/business/creativecenter/inspiration/popular/music/pc/en';
const PERIODS = [7, 30, 120];

// ---- Centro Creativo ----
// las canciones que vienen en una respuesta, venga con los nombres que venga (clip_id / clipId…)
function ccCollect(o, out, d = 0) {
  if (!o || d > 40 || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) ccCollect(x, out, d + 1); return; }
  const id = o.song_id || o.songId || o.clip_id || o.clipId;
  if (id && typeof o.title === 'string' && ('author' in o || 'rank' in o || 'cover' in o)) { const k = String(id); if (!out.has(k)) out.set(k, o); return; }
  for (const k in o) { const v = o[k]; if (v && typeof v === 'object') ccCollect(v, out, d + 1); }
}
function ccNorm(o) {
  const g = (...ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return null; };
  const id = String(g('song_id', 'songId', 'clip_id', 'clipId'));
  const rt = num(g('rank_diff_type', 'rankDiffType')), rd = num(g('rank_diff', 'rankDiff'));
  // 1 sube · 2 igual · 3 baja · 4 nueva en la lista; si no viene el tipo, el signo del cambio
  const mov = rt === 4 ? 'nuevo' : rt === 1 ? 'sube' : rt === 3 ? 'baja' : rt === 2 ? 'igual' : rd > 0 ? 'sube' : rd < 0 ? 'baja' : '';
  const rel = g('related_items', 'relatedItems') || [];
  const vids = (Array.isArray(rel) ? rel : []).map(x => x && (x.item_id || x.itemId)).filter(Boolean).slice(0, 4).map(v => 'https://www.tiktok.com/@/video/' + String(v));
  const tr = g('trend') || [];
  const st = o.stats || {};
  return { id, clip: str(g('clip_id', 'clipId')), title: str(o.title).slice(0, 160), artist: str(g('author', 'artist')).slice(0, 120), cover: str(g('cover', 'cover_url', 'coverUrl')),
    dur: num(g('duration')), rank: num(g('rank')), diff: Math.abs(rd), mov, rt,
    link: str(g('link')) || (/^\d+$/.test(id) ? 'https://www.tiktok.com/music/x-' + id : ''),
    audio: str(g('music_url', 'musicUrl', 'play_url', 'playUrl', 'audio_url', 'audioUrl', 'preview_url', 'previewUrl')),
    country: str(g('country_code', 'countryCode')).toUpperCase(), vids,
    usos: num(g('video_count', 'videoCount', 'user_count', 'userCount', 'publish_cnt', 'publishCnt') || st.videoCount),
    trend: (Array.isArray(tr) ? tr : []).map(x => +(x && x.value != null ? x.value : x) || 0).slice(-30), src: 'tiktok' };
}
const HDR_NO = /^(:|sec-|proxy-)|^(user-agent|referer|cookie|host|origin|content-length|connection|accept-encoding|accept-charset|keep-alive|te|trailer|upgrade|via|dnt|date|expect)$/i;

/* q: { country: 'ES', period: 7, max: 50 } → { ok, items, country, period, via, login, … } */
async function ccRun(wc, q, { base = 'https://ads.tiktok.com', log = () => {}, slow = 1 } = {}) {
  const country = /^[A-Za-z]{2}$/.test(str(q && q.country)) ? str(q.country).toUpperCase() : 'ES';
  const period = PERIODS.includes(+(q && q.period)) ? +q.period : 7, max = Math.min(Math.max(+(q && q.max) || 50, 5), 100);
  const got = new Map(), otros = new Map(), ssr = new Map(), reqs = new Map(), vistas = new Map();
  let tpl = null, apis = 0, bad = 0, code = null, msg = '', login = false, claves = '';
  const par = u => { try { const p = new URL(u).searchParams; return { c: str(p.get('country_code')).toUpperCase(), p: +p.get('period') || 0 }; } catch { return { c: '', p: 0 }; } };
  // lo que trae una respuesta: solo cuenta para la lista pedida si es de ESE país y ESE periodo
  const take = (j, url) => {
    if (j && typeof j === 'object' && 'code' in j && j.code !== 0) { code = j.code; msg = str(j.msg).slice(0, 120); if (/login|log in|permission|40101/i.test(msg + ' ' + j.code)) login = true; return 0; }
    const m = new Map(); ccCollect(j, m); const u = par(url);
    for (const raw of m.values()) {
      if (!claves) claves = Object.keys(raw).slice(0, 30).join(',');
      const n = ccNorm(raw), c = n.country || u.c; n.country = c;
      if ((!c || c === country) && u.p === period) got.set(n.id, n); else otros.set(n.id + '|' + c + '|' + u.p, { ...n, period: u.p });
    }
    return m.size;
  };
  const onMsg = async (ev, method, p) => {
    try {
      if (method === 'Network.requestWillBeSent' && /creative_radar_api\/v\d+\/popular_trend\/sound\/rank_list/.test(p.request.url) && (p.request.method || 'GET') === 'GET') tpl = { url: p.request.url, headers: p.request.headers || {} };
      if (method === 'Network.responseReceived' && /creative_radar_api\//.test(p.response.url)) {
        const k = (/creative_radar_api\/v\d+\/([\w/]+)/.exec(p.response.url) || [, '?'])[1]; vistas.set(k, (vistas.get(k) || 0) + 1);
        if (/popular_trend\/sound\//.test(p.response.url)) reqs.set(p.requestId, p.response.url);
      }
      if (method === 'Network.loadingFinished' && reqs.has(p.requestId)) {
        const url = reqs.get(p.requestId); reqs.delete(p.requestId);
        try { const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId });
          take(JSON.parse(r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body), url); apis++; } catch { bad++; }
      }
    } catch {}
  };
  // repetir la petición de la propia página (con sus mismas cabeceras), cambiando solo el país, el periodo y la hoja
  const pedir = async page => {
    const u = new URL(tpl.url); u.searchParams.set('country_code', country); u.searchParams.set('period', String(period)); u.searchParams.set('page', String(page)); u.searchParams.set('limit', '20');
    const hs = {}; for (const [k, v] of Object.entries(tpl.headers)) if (!HDR_NO.test(k) && typeof v === 'string') hs[k] = v;
    const r = await wc.executeJavaScript(`fetch(${JSON.stringify(u.toString())}, { headers: ${JSON.stringify(hs)}, credentials: 'include' }).then(async r => ({ s: r.status, t: await r.text() })).catch(e => ({ s: 0, t: String(e) }))`).catch(e => ({ s: 0, t: e.message }));
    let j = null; try { j = JSON.parse(r.t); } catch {}
    if (!j) { log('música: la petición repetida no ha ido (' + r.s + ') ' + str(r.t).replace(/\s+/g, ' ').slice(0, 120)); return -1; }
    const antes = got.size; take(j, u.toString());
    if (j.code !== 0 && j.code != null) { log('música: la hoja ' + page + ' contesta ' + j.code + ' ' + msg); return -1; }
    return got.size - antes;
  };
  let via = '';
  try {
    if (!wc.getURL()) await wc.loadURL('about:blank').catch(() => {});
    try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await Promise.race([wc.debugger.sendCommand('Network.enable'), wait(4000)]); } catch (e) { log('música: ' + e.message); }
    wc.debugger.on('message', onMsg);
    await wc.loadURL(`${base}${CC_PAGE}?countryCode=${country}&period=${period}`).catch(e => { if (!/ERR_ABORTED/.test(e.message)) throw e; });
    await wait(5000 * slow);
    // lo que viene escrito en la propia página (sirve si TikTok no manda nada más)
    try { const t = await wc.executeJavaScript(`(() => { const s = document.querySelector('#__NEXT_DATA__'); return s ? s.textContent : ''; })()`); if (t) { const m = new Map(); ccCollect(JSON.parse(t), m); for (const raw of m.values()) { if (!claves) claves = Object.keys(raw).slice(0, 30).join(','); const n = ccNorm(raw); ssr.set(n.id, n); } } } catch {}
    // si la página aún no ha pedido nada, se baja y se pulsa «ver más» como harías tú: así pide la lista
    for (let i = 0; i < 3 && !tpl; i++) {
      await wc.executeJavaScript(`(() => { window.scrollBy(0, document.documentElement.scrollHeight); const b = [...document.querySelectorAll('button,[role="button"],a,div[class*="ViewMore" i],span[class*="ViewMore" i]')].find(e => /^(view more|ver m[aá]s|load more|see more)$/i.test((e.innerText || '').trim())); if (b) b.click(); })()`).catch(() => {});
      await wait(2200 * slow);
    }
    if (got.size) via = 'pagina';
    if (tpl && got.size < max) {
      const de = got.size;
      for (let page = got.size ? Math.floor(got.size / 20) + 1 : 1; page <= 5 && got.size < max; page++) { const n = await pedir(page); if (n <= 0) break; await wait((500 + Math.random() * 500) * slow); }
      if (got.size > de && !via) via = 'repetida'; else if (got.size > de) via = 'pagina+repetida';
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
    const st = await wc.executeJavaScript(`(() => { const t = (document.body && document.body.innerText) || ''; return { title: document.title || '', txt: t.slice(0, 300), captcha: !!document.querySelector('[id*="captcha" i],[class*="captcha" i],iframe[src*="captcha" i]') }; })()`).catch(() => ({}));
    log('música', country, period + ' d:', items.length, 'canciones · vía', via || '-', '· respuestas', apis, bad ? '(' + bad + ' ilegibles)' : '', '· petición de la página:', tpl ? 'sí' : 'no', '· escritas:', ssr.size, '· de otra lista:', otros.size, code != null ? '· código ' + code + ' ' + msg : '', '· con audio:', items.filter(x => x.audio).length);
    if (!items.length) log('música sin canciones · título:', str(st.title).slice(0, 80), '· TikTok pidió:', [...vistas].map(([k, n]) => k + (n > 1 ? '×' + n : '')).join(' ') || 'nada', '· en pantalla:', str(st.txt).replace(/\s+/g, ' ').slice(0, 200));
    else if (claves) log('música · campos de una canción:', claves);
    return { ok: true, items, country: real, pedido: country, period, via, login, captcha: !items.length && !!st.captcha, code, vacio: items.length ? '' : str(st.txt).replace(/\s+/g, ' ').slice(0, 160) };
  } catch (e) { log('música fallo: ' + e.message); return { ok: false, error: e.message }; }
  finally { try { wc.debugger.removeListener('message', onMsg); } catch {} }
}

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

module.exports = { ccCollect, ccNorm, ccRun, ttMusicCollect, ttGroup, ttSounds, ttFindSound, ttSound, audioUrlOk, audioKind, audioGet, CC_PAGE };
