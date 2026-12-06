/* ---------- los modelos de IA (Whisper para subtítulos y palabras malas, voz aislada) se guardan en el disco para siempre ----------
   La página los pide a huggingface.co; aquí esas peticiones se desvían a cxmodel://, que los sirve del disco si ya están
   o los descarga una vez y los guarda (en la carpeta de datos de Cortex, «modelos»). Así no se vuelven a bajar cada vez que se abre. */
const { protocol, session, net } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const SCHEME = 'cxmodel';
// qué se guarda: los archivos de los modelos (no la página ni nada más)
const BASE = process.env.CORTEX_MODEL_BASE || 'https://huggingface.co';   // otra dirección solo para las pruebas
const WANT = new RegExp('^' + BASE.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\/[^?#]+\\/resolve\\/[^?#]+\\.(onnx|onnx_data|json|txt|model|bin)(\\?|$)', 'i');
function registerScheme() { protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, bypassCSP: true } }]); }
function setup(dir, log = () => {}) {
  fs.mkdirSync(dir, { recursive: true });
  const dl = session.fromPartition('cx-modelos');   // descargas aparte: así no vuelven a pasar por el desvío
  const busy = new Map();
  const fileOf = url => path.join(dir, crypto.createHash('sha1').update(url).digest('hex') + path.extname(new URL(url).pathname).slice(0, 12));
  const head = (len, type) => ({ 'content-type': type || 'application/octet-stream', 'content-length': String(len), 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  const serve = f => { const st = fs.statSync(f), type = /\.json$/i.test(f) ? 'application/json' : /\.txt$/i.test(f) ? 'text/plain' : 'application/octet-stream';
    const { Readable } = require('stream'); return new Response(Readable.toWeb(fs.createReadStream(f)), { status: 200, headers: head(st.size, type) }); };
  protocol.handle(SCHEME, async req => {
    let url = ''; try { url = decodeURIComponent(new URL(req.url).pathname.slice(1)); } catch {}
    if (!WANT.test(url)) return new Response('no', { status: 404, headers: { 'access-control-allow-origin': '*' } });
    const f = fileOf(url);
    try { if (fs.existsSync(f) && fs.statSync(f).size > 0) return serve(f); } catch {}
    // primera vez: se descarga a un archivo temporal mientras se le va pasando a la página, y al terminar se guarda
    if (busy.has(f)) { try { await busy.get(f); if (fs.existsSync(f)) return serve(f); } catch {} }
    let done; busy.set(f, new Promise(r => { done = r; }));
    try {
      const r = await dl.fetch(url);
      if (!r.ok || !r.body) { done(); busy.delete(f); return new Response(r.body, { status: r.status, headers: { 'access-control-allow-origin': '*' } }); }
      const tmp = f + '.parte', out = fs.createWriteStream(tmp), len = r.headers.get('content-length');
      const [a, b] = r.body.tee();
      (async () => { try { const rd = b.getReader(); for (;;) { const { done: d, value } = await rd.read(); if (d) break; if (!out.write(Buffer.from(value))) await new Promise(k => out.once('drain', k)); }
          await new Promise(k => out.end(k)); fs.renameSync(tmp, f); log('modelo guardado: ' + url.split('/').slice(-3).join('/') + ' (' + (fs.statSync(f).size / 1048576).toFixed(0) + ' MB)'); }
        catch (e) { try { out.destroy(); fs.unlinkSync(tmp); } catch {} log('modelo: no se pudo guardar ' + url + ' · ' + e.message); }
        finally { done(); busy.delete(f); } })();
      const h = head(len || 0, r.headers.get('content-type')); if (!len) delete h['content-length'];
      return new Response(a, { status: 200, headers: h });
    } catch (e) { done(); busy.delete(f); log('modelo: descarga fallida ' + url + ' · ' + e.message); return new Response('error', { status: 502, headers: { 'access-control-allow-origin': '*' } }); }
  });
  session.defaultSession.webRequest.onBeforeRequest({ urls: [BASE + '/*'] }, (d, cb) => {
    if (WANT.test(d.url) && d.method === 'GET') cb({ redirectURL: SCHEME + '://m/' + encodeURIComponent(d.url) }); else cb({});
  });
}
module.exports = { registerScheme, setup, WANT, SCHEME };
