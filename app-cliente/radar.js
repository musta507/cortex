// Radar: las dos ventanas escondidas de la app (TikTok y comunidad de X), cada una con su propia sesión, aparte de Cortex.
// Es lo mismo que hace la app personal (app-escritorio/main.js), puesto aquí como pieza suelta.
const { BrowserWindow, session } = require('electron');
const path = require('path');
const xcom = require('./xcom');
const wait = ms => new Promise(r => setTimeout(r, ms));
const TT = process.env.CORTEX_TT_BASE || 'https://www.tiktok.com';   // para probarlo sin TikTok
const XB = process.env.CORTEX_X_BASE || 'https://x.com';             // para probarlo sin X
const ICON = path.join(__dirname, 'icon.png');

/* o = { log, principal: () => ventana de Cortex, saliendo: () => true si la app se está cerrando } */
function crear(o) {
  const log = o.log || (() => {});
  let rw = null, xw = null, rwQueue = Promise.resolve(), xwQueue = Promise.resolve();
  const viva = () => { const w = o.principal(); return !o.saliendo() && w && !w.isDestroyed(); };
  const limpio = ses => { try { ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?cortex(app)?\/\S+/ig, '')); } catch {} };

  function radarWin() {
    if (rw && !rw.isDestroyed()) return rw;
    limpio(session.fromPartition('persist:tiktok'));
    rw = new BrowserWindow({ show: false, width: 1280, height: 900, title: 'TikTok · Cortex', autoHideMenuBar: true, icon: ICON,
      webPreferences: { partition: 'persist:tiktok', backgroundThrottling: false, contextIsolation: true, sandbox: true, devTools: false } });
    rw.webContents.setAudioMuted(true);
    rw.on('close', e => { if (viva()) { e.preventDefault(); rw.hide(); rw.webContents.setAudioMuted(true); } });
    rw.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    return rw;
  }
  function ttCollect(x, out, d = 0) {
    if (!x || d > 14 || typeof x !== 'object') return;
    if (Array.isArray(x)) { for (const y of x) ttCollect(y, out, d + 1); return; }
    if (x.id && x.createTime && x.author && (x.stats || x.statsV2)) out.set(String(x.id), x);
    for (const k in x) { const v = x[k]; if (v && typeof v === 'object') ttCollect(v, out, d + 1); }
  }
  function ttNorm(x) {
    const st = Object.assign({}, x.stats || {}, x.statsV2 || {}), n = y => +String(y == null ? 0 : y).replace(/\D/g, '') || 0;
    const a = x.author || {}, uid = typeof a === 'string' ? a : (a.uniqueId || x.authorId || ''), v = x.video || {};
    return { id: String(x.id), url: `https://www.tiktok.com/@${uid}/video/${x.id}`, acc: uid, name: (a.nickname || uid), desc: String(x.desc || '').slice(0, 300), ts: +x.createTime || 0,
      views: n(st.playCount), likes: n(st.diggCount), comments: n(st.commentCount), shares: n(st.shareCount), dur: +v.duration || 0, thumb: v.cover || v.originCover || v.dynamicCover || '', src: 'tiktok' };
  }
  async function radarRun(q) {
    const w = radarWin(), wc = w.webContents, items = new Map(), reqs = new Set();
    const term = String(q.q || '').trim().replace(/^[#@]/, '');
    const url = q.kind === 'tag' ? `${TT}/tag/${encodeURIComponent(term)}` : q.kind === 'user' ? `${TT}/@${encodeURIComponent(term)}` : `${TT}/search/video?q=${encodeURIComponent(term)}`;
    const onMsg = async (ev, method, p) => {
      try {
        if (method === 'Network.responseReceived' && /\/api\/(search|challenge|post|recommend|creator|user)\//.test(p.response.url)) reqs.add(p.requestId);
        if (method === 'Network.loadingFinished' && reqs.has(p.requestId)) {
          reqs.delete(p.requestId);
          const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId });
          ttCollect(JSON.parse(r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body), items);
        }
      } catch {}
    };
    try {
      if (!wc.getURL()) await wc.loadURL('about:blank').catch(() => {});
      try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await Promise.race([wc.debugger.sendCommand('Network.enable'), wait(4000)]); } catch (e) { log('radar: ' + e.message); }
      wc.debugger.on('message', onMsg);
      await wc.loadURL(url);
      await wait(4000);
      try { const ssr = await wc.executeJavaScript(`(()=>{const s=document.querySelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__,#SIGI_STATE');return s?s.textContent:''})()`); if (ssr) ttCollect(JSON.parse(ssr), items); } catch {}
      let still = 0;   // bajar la página como una persona hasta tener bastantes vídeos (o hasta que no salgan más)
      for (let i = 0; i < Math.min(q.scrolls || 8, 20) && items.size < Math.min(q.max || 120, 300) && still < 3; i++) {
        const before = items.size;
        await wc.executeJavaScript('window.scrollBy(0, document.documentElement.scrollHeight)').catch(() => {}); await wait(1700 + Math.random() * 1000);
        still = items.size === before ? still + 1 : 0;
      }
      await wait(800);
      const st = await wc.executeJavaScript(`(()=>{const t=(document.body&&document.body.innerText)||'';return {captcha:!!document.querySelector('[id*="captcha" i],[class*="captcha" i]'),login:/iniciar sesi[oó]n|inicia sesi[oó]n|log in to|sign up/i.test(t)}})()`).catch(() => ({}));
      const list = [...items.values()].map(ttNorm);
      log('radar', q.kind, term, list.length, 'vídeos');
      return { ok: true, items: list, captcha: !list.length && !!st.captcha, login: !list.length && !!st.login };
    } catch (e) { log('radar fallo: ' + e.message); return { ok: false, error: e.message }; }
    finally { try { wc.debugger.removeListener('message', onMsg); } catch {} }
  }

  function xWin() {
    if (xw && !xw.isDestroyed()) return xw;
    limpio(session.fromPartition('persist:x'));
    xw = new BrowserWindow({ show: false, width: 1280, height: 900, title: 'X · Cortex', autoHideMenuBar: true, icon: ICON,
      webPreferences: { partition: 'persist:x', backgroundThrottling: false, contextIsolation: true, sandbox: true, devTools: false } });
    xw.webContents.setAudioMuted(true);
    xw.on('close', e => { if (viva()) { e.preventDefault(); xw.hide(); xw.webContents.setAudioMuted(true); xw.webContents.loadURL('about:blank').catch(() => {}); } });
    // «Continuar con Google / Apple» abre una ventanita: se deja abrir, con la misma sesión de X; lo demás no
    xw.webContents.setWindowOpenHandler(({ url }) => /^https:\/\/(accounts\.google\.com|appleid\.apple\.com|([\w-]+\.)?(x|twitter)\.com)\//i.test(url)
      ? { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, autoHideMenuBar: true, parent: xw, webPreferences: { partition: 'persist:x', contextIsolation: true, sandbox: true, devTools: false } } }
      : { action: 'deny' });
    return xw;
  }
  async function xRun(q) {
    const w = xWin();
    if (q && q.auto && w.isVisible()) return { ok: true, items: [], espera: true };   // la tienes abierta: la búsqueda automática no te la quita
    const r = await xcom.xcRun(w.webContents, q || {}, { base: XB, log });
    if (!w.isVisible()) w.webContents.loadURL('about:blank').catch(() => {});   // escondida no se queda en X gastando
    return r;
  }
  return {
    radar: q => (rwQueue = rwQueue.then(() => radarRun(q || {}), () => radarRun(q || {}))),
    radarShow: u => { const w = radarWin(); if (u && /^https:\/\/(www\.)?tiktok\.com\//.test(u)) w.loadURL(u); w.webContents.setAudioMuted(false); w.show(); w.focus(); return true; },
    xcom: q => (xwQueue = xwQueue.then(() => xRun(q), () => xRun(q))),
    xShow: u => { const w = xWin(), c = xcom.xcUrl(u, XB); log('x: se enseña la ventana (' + (c ? 'comunidad' : 'iniciar sesión') + ')'); w.loadURL(c ? c.url : XB + '/i/flow/login').catch(() => {}); w.webContents.setAudioMuted(false); w.show(); w.focus(); return true; },
    cerrar: () => { for (const w of [rw, xw]) { try { if (w && !w.isDestroyed()) w.destroy(); } catch {} } },
  };
}
module.exports = { crear };
