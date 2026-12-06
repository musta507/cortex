/* ---------- Radar: los últimos clips de una comunidad de X ----------
   Una ventana escondida con su propia sesión de X (la cuenta en la que TÚ inicies sesión, aparte de todo lo demás).
   Abre la comunidad, pasa a «Más reciente», baja un poco la página como harías tú y lee lo que X le manda a la propia página.
   Cortex no toca tu contraseña ni las cookies: solo lee los posts que la página ya está enseñando.
   Si lo que X manda cambia de forma, queda lo que se ve en pantalla (más pobre: sin «me gusta» ni duración). */
const wait = ms => new Promise(r => setTimeout(r, ms));

// el enlace de una comunidad → su número y la dirección que se abre
function xcUrl(u, base = 'https://x.com') {
  const m = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/i\/communities\/(\d{5,25})(?![\w])/i.exec(String(u || '').trim());
  return m ? { id: m[1], url: `${base}/i/communities/${m[1]}` } : null;
}

// los posts que vienen en una respuesta de X. No se entra en los citados ni en los reposteados (no son de la comunidad),
// ni en los anuncios.
function xcCollect(o, out, d = 0) {
  if (!o || d > 60 || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) xcCollect(x, out, d + 1); return; }
  if (o.promotedMetadata) return;
  for (const k in o) {
    if (k === 'quoted_status_result' || k === 'retweeted_status_result' || k === 'quotedRefResult') continue;
    const v = o[k]; if (!v || typeof v !== 'object') continue;
    if (k === 'tweet_results' && v.result) { const t = v.result.tweet || v.result; if (t && t.rest_id && t.legacy) out.set(String(t.rest_id), t); }
    xcCollect(v, out, d + 1);
  }
}

// un post con vídeo, con la misma forma que los clips de TikTok del radar (o nada si no lleva vídeo)
function xcNorm(t, comId) {
  const L = t.legacy || {}, u = ((t.core || {}).user_results || {}).result || {}, ul = u.legacy || {}, uc = u.core || {};
  const acc = uc.screen_name || ul.screen_name || '';
  const media = [...((L.extended_entities || {}).media || []), ...((L.entities || {}).media || [])].find(m => m && m.type === 'video');
  if (!media || !acc) return null;
  const cr = (t.community_results || {}).result || {}, cid = cr.id_str || cr.rest_id || '';
  if (comId && cid && String(cid) !== String(comId)) return null;       // un post de otra comunidad que X ha colado
  const n = x => +String(x == null ? 0 : x).replace(/\D/g, '') || 0;
  const note = (((t.note_tweet || {}).note_tweet_results || {}).result || {}).text;
  const desc = String(note || L.full_text || '').replace(/\s*https:\/\/t\.co\/\w+\s*$/g, '').trim();
  return { id: String(t.rest_id), url: `https://x.com/${acc}/status/${t.rest_id}`, acc, name: uc.name || ul.name || acc, desc: desc.slice(0, 300),
    ts: Math.round(Date.parse(L.created_at) / 1000) || 0, views: n((t.views || {}).count), likes: n(L.favorite_count), comments: n(L.reply_count),
    shares: n(L.retweet_count) + n(L.quote_count), dur: Math.round(((media.video_info || {}).duration_millis || 0) / 1000), thumb: media.media_url_https || '', src: 'x' };
}

// «12,3 mil reproducciones», «1.234 views», «2.1M» → número
function xcCount(txt) {
  const m = /(\d[\d.,]*)\s*(mil(?:lones|l[oó]n)?|[kmb])?(?![a-z])/i.exec(String(txt || '')); if (!m) return 0;
  const suf = (m[2] || '').toLowerCase();
  if (!suf) return +m[1].replace(/[.,]/g, '') || 0;
  const mult = suf === 'k' || suf === 'mil' ? 1e3 : suf === 'b' ? 1e9 : 1e6;
  return Math.round((parseFloat(m[1].replace(',', '.')) || 0) * mult);
}

// lo que se ve en pantalla: los posts con vídeo que hay ahora mismo en la página
const DOM_SCAN = `(() => { const out = [];
  for (const a of document.querySelectorAll('article[data-testid="tweet"]')) {
    if (!a.querySelector('[data-testid="videoPlayer"],[data-testid="videoComponent"],video')) continue;
    const tm = a.querySelector('a[href*="/status/"] time'); if (!tm) continue;
    const m = /^\\/([^/]+)\\/status\\/(\\d+)/.exec(tm.closest('a').getAttribute('href') || ''); if (!m) continue;
    const tx = a.querySelector('[data-testid="tweetText"]'), an = a.querySelector('a[href$="/analytics"]'), v = a.querySelector('video'), im = a.querySelector('[data-testid="videoPlayer"] img,[data-testid="videoComponent"] img');
    out.push({ id: m[2], acc: m[1], ts: Math.round(Date.parse(tm.getAttribute('datetime')) / 1000) || 0, desc: tx ? tx.innerText : '', v: an ? (an.getAttribute('aria-label') || an.innerText || '') : '', thumb: (v && v.poster) || (im && im.src) || '' });
  }
  return out; })()`;
const TAB_LATEST = `(() => { const t = [...document.querySelectorAll('[role="tab"]')].find(e => /latest|recient|nuevo/i.test(e.innerText || '')); if (!t) return ''; t.click(); return (t.innerText || '').trim(); })()`;
// ¿hay una cuenta dentro? «dentro»: se ve el menú de tu cuenta. «fuera»: X ofrece iniciar sesión o registrarse.
const PAGE_STATE = `(() => { const t = (document.body && document.body.innerText) || '', q = s => !!document.querySelector(s);
  return { title: document.title || '', txt: t.slice(0, 400), arts: document.querySelectorAll('article').length, vis: document.visibilityState,
    dentro: q('[data-testid="SideNav_AccountSwitcher_Button"],[data-testid="AppTabBar_Profile_Link"],[data-testid="SideNav_NewTweet_Button"],[data-testid="AppTabBar_Home_Link"]'),
    fuera: q('[data-testid="loginButton"],[data-testid="login"],[data-testid="signupButton"],[data-testid="BottomBar"],a[href*="/i/flow/login"],a[href*="/i/flow/signup"],a[href="/login"],a[href="/signup"],input[autocomplete="username"]') }; })()`;

/* Mira una comunidad. q: { url, scrolls }. Devuelve { ok, items, login, name, … } */
async function xcRun(wc, q, { base = 'https://x.com', log = () => {}, slow = 1 } = {}) {
  const c = xcUrl(q && q.url, base); if (!c) return { ok: false, error: 'Ese enlace no es de una comunidad de X (x.com/i/communities/…)' };
  const raw = new Map(), dom = new Map(), reqs = new Set(), ops = new Map(); let api = 0, bad = 0;
  const onMsg = async (ev, method, p) => {
    try {
      if (method === 'Network.responseReceived') {
        // las respuestas de la comunidad (X las sirve desde x.com/i/api/graphql o desde api.x.com/graphql)
        const m = /\/graphql\/[^/]+\/(\w+)/.exec(p.response.url); if (!m) return;
        ops.set(m[1], (ops.get(m[1]) || 0) + 1);
        if (/Communit/i.test(m[1]) && !/Discovery|Explore/i.test(m[1])) reqs.add(p.requestId);
      }
      if (method === 'Network.loadingFinished' && reqs.has(p.requestId)) {
        reqs.delete(p.requestId);
        try { const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId });
          xcCollect(JSON.parse(r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body), raw); api++; } catch { bad++; }
      }
    } catch {}
  };
  const scan = async () => { try { for (const x of await wc.executeJavaScript(DOM_SCAN)) if (x && x.id && !dom.has(x.id)) dom.set(x.id, x); } catch {} };
  try {
    if (!wc.getURL()) await wc.loadURL('about:blank').catch(() => {});
    try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await Promise.race([wc.debugger.sendCommand('Network.enable'), wait(4000)]); } catch (e) { log('x: ' + e.message); }
    wc.debugger.on('message', onMsg);
    await wc.loadURL(c.url).catch(e => { if (!/ERR_ABORTED/.test(e.message)) throw e; });   // X redirige al inicio de sesión: no es un fallo
    await wait(4500 * slow);
    let st = await wc.executeJavaScript(PAGE_STATE).catch(() => ({}));
    const url = wc.getURL();
    if (/\/(i\/flow\/login|login|account\/access)/.test(url) || (st.fuera && !st.dentro)) { log('x comunidad', c.id, 'sin sesión iniciada'); return { ok: true, items: [], login: true }; }
    await scan();
    const tab = await wc.executeJavaScript(TAB_LATEST).catch(() => '');
    if (tab) { await wait(3500 * slow); await scan(); }
    // bajar la página como una persona hasta que no salgan más
    let still = 0;
    for (let i = 0; i < Math.min((q && q.scrolls) || 6, 15) && still < 3; i++) {
      const before = raw.size + dom.size;
      await wc.executeJavaScript('window.scrollBy(0, Math.round(innerHeight * 1.8))').catch(() => {}); await wait((1500 + Math.random() * 900) * slow);
      await scan(); still = raw.size + dom.size === before ? still + 1 : 0;
    }
    await wait(600 * slow);
    st = await wc.executeJavaScript(PAGE_STATE).catch(() => st);
    const items = new Map();
    for (const t of raw.values()) { const n = xcNorm(t, c.id); if (n) items.set(n.id, n); }
    // lo que solo se ha visto en pantalla (X ha cambiado lo que manda, o no dio tiempo a leerlo)
    let solo = 0;
    for (const d of dom.values()) if (!raw.has(d.id) && d.ts) { solo++; items.set(d.id, { id: d.id, url: `https://x.com/${d.acc}/status/${d.id}`, acc: d.acc, name: d.acc, desc: String(d.desc || '').slice(0, 300), ts: d.ts, views: xcCount(d.v), likes: 0, comments: 0, shares: 0, dur: 0, thumb: d.thumb || '', src: 'x' }); }
    const list = [...items.values()].sort((a, b) => b.ts - a.ts);
    const name = String(st.title || '').replace(/\s*\/\s*X\s*$/, '').replace(/^\(\d+\+?\)\s*/, '').trim();
    log('x comunidad', c.id, list.length, 'vídeos ·', raw.size, 'posts de', api, 'respuestas ·', dom.size, 'en pantalla (' + solo + ' solo ahí) · pestaña:', tab || '-');
    // sin un solo post: se apunta lo que había para poder ver por qué, y si no se ve tu cuenta dentro, es que falta iniciar sesión
    if (!raw.size && !dom.size) {
      log('x sin posts ·', st.dentro ? 'con cuenta' : st.fuera ? 'sin cuenta' : 'cuenta: no se ve', '· artículos:', st.arts, '·', st.vis, '· respuestas ilegibles:', bad, '· X pidió:', [...ops].map(([k, n]) => k + (n > 1 ? '×' + n : '')).join(' ') || 'nada', '· en pantalla:', String(st.txt || '').replace(/\s+/g, ' ').slice(0, 220));
      if (!st.dentro) return { ok: true, items: [], login: true };
    }
    return { ok: true, items: list, name, com: c.id, posts: raw.size, api, dom: dom.size, tab, vacio: !raw.size && !dom.size ? String(st.txt || '').replace(/\s+/g, ' ').slice(0, 160) : '' };
  } catch (e) { log('x fallo: ' + e.message); return { ok: false, error: e.message }; }
  finally { try { wc.debugger.removeListener('message', onMsg); } catch {} }
}

module.exports = { xcUrl, xcCollect, xcNorm, xcCount, xcRun };
