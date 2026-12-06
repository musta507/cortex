// Cortex · versión de prueba en la web.
// Sirve la página (solo a quien tiene contraseña), hace de puente con Gemini (la clave vive solo aquí, variable GEMINI_KEY),
// descarga vídeos por enlace y guarda los clips que exporta cada clipper para verlos en /panel.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os'), crypto = require('crypto'), { spawn } = require('child_process');

const K = require('./cuentas');
const KEY = (process.env.GEMINI_KEY || '').trim();
const EL_KEY = (process.env.ELEVENLABS_KEY || '').trim();
const ADMIN = (process.env.ADMIN_PASSWORD || '').trim();
const PORT = process.env.PORT || 3000;
const PER_IP = +process.env.LIMITE_POR_PERSONA || 150;   // peticiones a la IA por persona y día
const TOTAL = +process.env.LIMITE_TOTAL || 5000;          // peticiones a la IA de todos, por día
const MAX_BODY = 32 * 1024 * 1024;
// techo de gasto de la IA (además del número de peticiones): megas que se mandan a Gemini y minutos de audio a ElevenLabs
const IA_MB_PER = +process.env.MB_IA_POR_PERSONA || 400;       // megas a Gemini por persona y día
const IA_MB_TOTAL = +process.env.MB_IA_TOTAL || 3000;          // megas a Gemini de todos, por día
const VOZ_MIN_PER = +process.env.MIN_VOZ_POR_PERSONA || 60;    // minutos de subtítulos por persona y día
const VOZ_MIN_TOTAL = +process.env.MIN_VOZ_TOTAL || 600;       // minutos de subtítulos de todos, por día
// lista CERRADA de modelos: solo los «flash» de texto, audio y vídeo que usa la página (GEM_MODELS y GEM_LITE en src/js/038-…).
// Los «pro», los de imagen y cualquier otro nombre se contestan como «no existe». Si la página estrena un modelo, hay que añadirlo aquí.
const MODELOS = new Set(['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-flash-preview', 'gemini-3-flash', 'gemini-2.5-flash',
  'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-2.5-flash-lite']);
const MODEL_OK = m => MODELOS.has(m);
const GEM_BASE = (process.env.GEMINI_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');   // (solo se cambia en las pruebas)
// de lo que manda la página solo se reenvía a Gemini lo que la página usa de verdad: el contenido, la temperatura, «responde en JSON»
// y la búsqueda de Google (la opción «Buscar contexto en Google»). Nada más: así nadie usa el puente como un Gemini gratis a su gusto.
// ---------- las instrucciones de la IA viven aquí, no en la página ----------
// La página manda, en vez del texto, el número de cada instrucción con sus datos (lo monta build.js: prompts.json).
// Forma:  \uE000 número \uE001 dato \uE001 dato … \uE002   (un dato puede llevar dentro otra instrucción)
const PROMPTS = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'prompts.json'), 'utf8')); } catch (e) { console.warn('sin prompts.json: la IA de la web no tendrá instrucciones (' + e.message + ')'); return {}; } })();
function ponerPrompts(s, falta) {
  if (s.indexOf('\uE000') < 0) return s;
  const re = /[\uE000-\uE002]/g; let i = 0;
  function seq(dentro, nivel) {   // lee hasta el cierre (si está dentro de una instrucción) o hasta el final; devuelve los trozos separados
    const partes = [''];
    while (i < s.length) {
      re.lastIndex = i; const m = re.exec(s);
      if (!m) { partes[partes.length - 1] += s.slice(i); i = s.length; break; }
      partes[partes.length - 1] += s.slice(i, m.index); i = m.index + 1;
      if (m[0] === '\uE000') { if (nivel > 40) throw new Error('demasiado anidado'); partes[partes.length - 1] += una(nivel + 1); }
      else if (!dentro) continue;   // un separador o un cierre sueltos: se quitan
      else if (m[0] === '\uE001') partes.push('');
      else return partes;
    }
    return partes;
  }
  function una(nivel) {
    const p = seq(true, nivel), q = Object.prototype.hasOwnProperty.call(PROMPTS, p[0]) ? PROMPTS[p[0]] : null;
    if (!q) { falta.push(p[0].slice(0, 20)); return ''; }
    let o = ''; for (let k = 0; k < q.length; k++) o += q[k] + (k < q.length - 1 ? (p[k + 1] == null ? '' : p[k + 1]) : '');
    return o;
  }
  return seq(false, 0).join('');
}
function cleanGemini(j, falta) {
  if (!j || typeof j !== 'object' || !Array.isArray(j.contents) || !j.contents.length) return null;
  if (falta) for (const c of j.contents) if (c && Array.isArray(c.parts)) for (const p of c.parts) if (p && typeof p.text === 'string') p.text = ponerPrompts(p.text, falta);
  const g = j.generationConfig && typeof j.generationConfig === 'object' ? j.generationConfig : {}, cfg = {};
  if (typeof g.temperature === 'number' && isFinite(g.temperature)) cfg.temperature = Math.min(2, Math.max(0, g.temperature));
  if (g.responseMimeType === 'application/json') cfg.responseMimeType = 'application/json';
  const out = { contents: j.contents, generationConfig: cfg };
  if (Array.isArray(j.tools) && j.tools.some(t => t && typeof t === 'object' && t.google_search)) { out.tools = [{ google_search: {} }]; delete cfg.responseMimeType; }
  return out;
}
const UP_MB_PER = +process.env.SUBIDAS_MB_POR_PERSONA || 3000;   // megas de vídeo que puede subir cada persona al día (originales + exportados)
const REG_PER = +process.env.CLIPS_POR_PERSONA || 300;          // fichas nuevas (clips abiertos o exportados) por persona y día
const REG_EST_PER = 4000;                                        // avisos de «cómo va el clip» por persona y día (no crean ficha)
const DL_PER_IP = +process.env.DESCARGAS_POR_PERSONA || 40;   // enlaces por persona y día
const DL_AT_ONCE = +process.env.DESCARGAS_A_LA_VEZ || 3;      // descargas a la vez en el servidor
const DL_MAX_MIN = +process.env.MINUTOS_MAX || 15;            // duración máxima (minutos) del vídeo de un enlace, o del trozo que se pide de un vídeo largo
const PYWIN = process.env.PYWIN || path.join(__dirname, 'descargas', 'python-windows.zip');
const YTDLP = (process.env.YTDLP || 'python3 -m yt_dlp').split(' ');
const TMP = path.join(os.tmpdir(), 'cortex-dl'); fs.mkdirSync(TMP, { recursive: true });

const page = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
const pageGz = zlib.gzipSync(page, { level: 9 });
const pageTag = '"' + crypto.createHash('sha256').update(page).digest('base64url').slice(0, 22) + '"';   // huella de la página: el navegador la guarda y solo la vuelve a bajar si cambia
// protecciones normales de cualquier web: que no se pueda meter dentro de otra página, ni adivinar tipos de archivo
const SAFE = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
const hsts = req => String(req.headers['x-forwarded-proto'] || '').includes('https') ? { 'Strict-Transport-Security': 'max-age=15552000' } : {};
const panelPage = fs.readFileSync(path.join(__dirname, 'public', 'panel.html'));
// ---------- actualizaciones de la app de escritorio: la app baja de aquí el Cortex del PC y el grabador cuando hay versión nueva ----------
const APP_TOKEN = (process.env.CORTEX_APP_TOKEN || 'cortex-app-7f3c91d2a8').trim();
const appFiles = (() => {
  const dir = path.join(__dirname, 'app-files'), o = {};
  try {
    const h = fs.readFileSync(path.join(dir, 'Cortex.html')), g = fs.readFileSync(path.join(dir, 'cortex_grabador.py'));
    const sha = b => crypto.createHash('sha256').update(b).digest('hex');
    o['Cortex.html'] = h; o['cortex_grabador.py'] = g;
    o['version.json'] = Buffer.from(JSON.stringify({
      html: { build: +((/<meta name="cortex-build" content="(\d+)"/.exec(h.toString('utf8')) || [])[1] || 0), sha256: sha(h), size: h.length },
      grabador: { version: +((/GRABADOR_VERSION = (\d+)/.exec(g.toString('utf8')) || [])[1] || 0), sha256: sha(g), size: g.length } }));
  } catch (e) { console.warn('sin archivos de la app para actualizar:', e.message); }
  return o;
})();
// ---------- Cortex se usa desde su aplicación de Windows ----------
// La app se presenta con «CortexApp/1.2.3» en su identificación. A un navegador normal, en vez de Cortex, se le enseña la página
// para descargar la app (el panel /panel sigue abriendo en el navegador). WEB_ABIERTA=1 vuelve a dejar entrar con el navegador.
const WEB_ABIERTA = /^(1|si|sí|true)$/i.test((process.env.WEB_ABIERTA || '').trim());
const esApp = req => /\bCortexApp\/[\w.-]+/.test(String(req.headers['user-agent'] || ''));
const INSTALADOR = process.env.INSTALADOR || path.join(__dirname, 'descargas', 'Cortex-Setup.exe');
const INSTALADOR_URL = (process.env.INSTALADOR_URL || '').trim();   // si el instalador se guarda en otro sitio (un enlace https), se manda allí
const instalador = () => { try { const st = fs.statSync(INSTALADOR); return st.isFile() && st.size > 1e6 ? st : null; } catch { return null; } };
const descargaPage = () => {
  const st = instalador(), hay = !!st || /^https:\/\//.test(INSTALADOR_URL);
  return fs.readFileSync(path.join(__dirname, 'public', 'descarga.html'), 'utf8')
    .replace('<!--boton-->', hay ? '<a class="btn" id="bajar" href="/descargas/Cortex-Setup.exe" download>Descargar para Windows</a>' : '<span class="btn off" id="bajar" aria-disabled="true">Disponible muy pronto</span>')
    .replace('<!--peso-->', st ? ' · ' + Math.round(st.size / 1048576) + ' MB' : '');
};
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function loginPage(o) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap">
<style>:root{color-scheme:dark}*{box-sizing:border-box}html{-webkit-font-smoothing:antialiased}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(900px 520px at 50% -10%,rgba(59,110,246,.2),transparent 70%),radial-gradient(600px 400px at 100% 100%,rgba(110,151,255,.08),transparent 70%),#08080A;font:15px/1.5 Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;color:#F5F5F7;padding:16px;overflow:hidden}
body::before{content:"";position:fixed;width:520px;height:520px;border-radius:50%;background:radial-gradient(closest-side,rgba(110,151,255,.14),transparent);top:-160px;left:50%;margin-left:-260px;animation:f 10s ease-in-out infinite;pointer-events:none}
@keyframes f{0%,100%{transform:translate(0,0)}50%{transform:translate(-60px,40px)}}
@keyframes up{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
@keyframes sh{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-4px)}40%,60%{transform:translateX(4px)}}
.c{position:relative;width:min(410px,100%);background:rgba(20,20,24,.72);backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:32px 28px;box-shadow:0 40px 100px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06);animation:up .5s cubic-bezier(.2,.8,.2,1) backwards}
.b{display:flex;align-items:center;gap:11px;font-weight:800;font-size:21px;letter-spacing:-.3px;margin-bottom:22px}.b i{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,#fff 30%,#8FB1FF);color:#08080A;font-style:normal;font-size:14px;box-shadow:0 8px 22px rgba(110,151,255,.35)}
h1{font-size:24px;letter-spacing:-.5px;margin:0 0 6px}p{color:#A1A1AA;margin:0 0 20px;font-size:14px}label{display:block;font-size:13px;font-weight:700;color:#D4D4D8;margin-bottom:7px}
input{width:100%;padding:13px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(0,0,0,.4);color:#fff;font-size:16px;outline:none;transition:border-color .15s,box-shadow .2s}input:focus{border-color:rgba(110,151,255,.75);box-shadow:0 0 0 3px rgba(110,151,255,.25)}
button{width:100%;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#fff;color:#08080A;font:800 15px Figtree,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(255,255,255,.08);transition:transform .1s,box-shadow .2s}button:hover{box-shadow:0 10px 30px rgba(157,187,255,.3)}button:active{transform:scale(.98)}
.e{background:rgba(248,113,113,.1);border:1px solid rgba(248,113,113,.4);color:#FCA5A5;padding:10px 12px;border-radius:12px;font-size:13px;margin-bottom:16px;animation:sh .45s}.n{margin-top:18px;font-size:12px;color:#71717A}
@media (prefers-reduced-motion:reduce){*,*::before{animation:none!important}}</style></head>
<body><form class="c" method="post" action="${o.action}"><div class="b"><i>▶</i>Cortex</div><h1>${esc(o.h)}</h1><p>${esc(o.sub)}</p>${o.msg ? `<div class="e">${esc(o.msg)}</div>` : ''}
<label for="p">Contraseña</label><input id="p" name="pass" type="password" autocomplete="current-password" autofocus required><button>Entrar</button>${o.note ? `<div class="n">${esc(o.note)}</div>` : ''}</form></body></html>`;
}
const USER_LOGIN = msg => loginPage({ title: 'Entrar · Cortex', action: '/entrar', h: 'Versión de prueba', sub: 'Escribe la contraseña que te hemos dado para entrar.', msg, note: 'Los clips que exportes se guardan en tu cuenta para que podamos revisarlos y mejorar Cortex.' });
// el panel solo abre con la variable ADMIN_PASSWORD: si falta, se dice (no hay contraseña de reserva en ningún sitio)
const SIN_ADMIN = 'Falta la variable ADMIN_PASSWORD en Railway → Variables. Hasta que no la pongas, el panel no abre.';
const ADMIN_LOGIN = msg => loginPage({ title: 'Panel · Cortex', action: '/panel/entrar', h: 'Panel', sub: 'Contraseña de administrador.', msg: K.adminSet(ADMIN) ? msg : SIN_ADMIN });
// intentos de contraseña: 20 fallos por dirección cada 15 min. Cada dirección lleva su cuenta: que alguien falle mucho
// no deja fuera a los demás (antes había además un tope entre todos, y cualquiera podía bloquear la entrada de todo el mundo).
// El intento se apunta ANTES de comprobar la contraseña (así no vale lanzar muchos a la vez) y se borra si era buena.
const TRY_MAX = 20, TRY_MS = 15 * 60000;
const tries = new Map();
function tooMany(ip) {
  const now = Date.now(), t = (tries.get(ip) || []).filter(x => now - x < TRY_MS);
  if (t.length) tries.set(ip, t); else tries.delete(ip);
  if (tries.size > 20000) for (const [k, v] of tries) { if (tries.size <= 10000) break; if (v.length < TRY_MAX) tries.delete(k); }
  return t.length >= TRY_MAX;
}
const attempt = ip => { const t = tries.get(ip) || []; t.push(Date.now()); tries.set(ip, t); };
const forgive = ip => { const t = tries.get(ip); if (t) { t.pop(); if (!t.length) tries.delete(ip); } };
const html = (res, code, body, extra) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SAFE, ...(extra || {}) }); res.end(body); };
const go = (res, to, extra) => { res.writeHead(303, { Location: to, ...(extra || {}) }); res.end(); };
async function readBody(req, max) { const ch = []; let n = 0; for await (const c of req) { n += c.length; if (n > max) throw new Error('grande'); ch.push(c); } return Buffer.concat(ch).toString('utf8'); }
const formPass = b => new URLSearchParams(b).get('pass') || '';

const iaErrs = []; const iaErr = (m, txt) => { iaErrs.push({ at: Date.now(), modelo: m, error: String(txt).replace(/AIza[\w-]{20,}|sk_[\w]{16,}/g, '…').slice(0, 300) }); if (iaErrs.length > 20) iaErrs.shift(); };
let day = '', total = 0, perIp = new Map(), dlIp = new Map(), mbIa = new Map(), mbIaAll = 0, minVoz = new Map(), minVozAll = 0, upMb = new Map(), regN = new Map(), regEst = new Map();
function rollDay() { const d = new Date().toISOString().slice(0, 10); if (d !== day) { day = d; total = 0; perIp = new Map(); dlIp = new Map(); mbIa = new Map(); mbIaAll = 0; minVoz = new Map(); minVozAll = 0; upMb = new Map(); regN = new Map(); regEst = new Map(); } }
function iaBytes(who, bytes) {   // megas mandados a Gemini: se apuntan y se comprueban antes de la siguiente
  rollDay(); const mb = bytes / 1048576; mbIa.set(who, (mbIa.get(who) || 0) + mb); mbIaAll += mb;
}
function iaBytesLeft(who) {
  rollDay();
  if (mbIaAll >= IA_MB_TOTAL) return 'Cortex ha llegado al límite de uso de la IA de hoy. Vuelve mañana.';
  if ((mbIa.get(who) || 0) >= IA_MB_PER) return 'Has llegado al límite de IA de hoy (vídeo analizado). Vuelve mañana.';
  return '';
}
function vozMinutes(buf) {   // duración de un WAV mirando su cabecera (si no se entiende, se calcula como 16 kHz, mono, 16 bits)
  try {
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
      const ch = buf.readUInt16LE(22) || 1, rate = buf.readUInt32LE(24) || 16000, bits = buf.readUInt16LE(34) || 16;
      return Math.max(0, buf.length - 44) / (rate * ch * bits / 8) / 60;
    }
  } catch {}
  return buf.length / 32000 / 60;
}
function vozLeft(who, mins) {
  rollDay();
  if (minVozAll + mins > VOZ_MIN_TOTAL) return 'Cortex ha llegado al límite de subtítulos de hoy. Vuelve mañana.';
  if ((minVoz.get(who) || 0) + mins > VOZ_MIN_PER) return `Has llegado al límite de subtítulos de hoy (${VOZ_MIN_PER} min). Vuelve mañana.`;
  return '';
}
// peticiones a la IA: primero se mira si queda cupo y SOLO se apunta la petición si la IA ha contestado bien
// (antes un fallo de la IA gastaba cupo: una ronda fallida se comía 5 peticiones, una por modelo)
function quotaLeft(ip) {
  rollDay();
  if (total >= TOTAL) return 'Cortex ha llegado al límite de uso de hoy. Vuelve mañana.';
  if ((perIp.get(ip) || 0) >= PER_IP) return 'Has llegado al límite gratis de hoy. Vuelve mañana.';
  return '';
}
function quotaAdd(ip) { rollDay(); perIp.set(ip, (perIp.get(ip) || 0) + 1); total++; }
// respuestas propias del servidor que la página debe tomar como definitivas (no sirve reintentar): llevan «cortex»
const LIMITE = msg => ({ error: { message: msg, cortex: 'limite' } }), NO_DISP = msg => ({ error: { message: msg, cortex: 'nodisponible' } });
function dlQuota(ip) {
  rollDay();
  const n = dlIp.get(ip) || 0; if (n >= DL_PER_IP) return 'Has llegado al límite de enlaces de hoy. Vuelve mañana o sube el vídeo desde tu ordenador.';
  dlIp.set(ip, n + 1); return '';
}
// ---------- descargar un clip por enlace (Kick, Twitch, YouTube, TikTok…) con yt-dlp ----------
const jobs = new Map(); let running = 0; const queue = [];
function badHost(u) {
  let h; try { const x = new URL(u); if (!/^https?:$/.test(x.protocol)) return true; h = x.hostname.toLowerCase(); } catch { return true; }
  return h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.includes(':') || /^\d+$/.test(h) || h.endsWith('railway.app');
}
function runJob(job) {
  running++; job.status = 'downloading';
  const out = path.join(TMP, job.id + '.%(ext)s');
  const args = [...YTDLP.slice(1), '--no-playlist', '--newline', '--no-part', '--no-mtime', '--restrict-filenames',
    '-f', 'bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080][ext=mp4]/bv*[height<=1080]+ba/b[height<=1080]/b',
    '--merge-output-format', 'mp4', '--max-filesize', '700M',
    '--print', 'before_dl:TITLE:%(title)s', '--print', 'after_move:FILE:%(filepath)s', '--no-simulate', '-o', out];
  if (job.from != null && job.to != null) args.push('--download-sections', `*${job.from}-${job.to}`, '--force-keyframes-at-cuts');
  else args.push('--match-filter', 'duration <=? ' + Math.round(DL_MAX_MIN * 60));   // enlace entero: como mucho MINUTOS_MAX (si la web no dice cuánto dura, se deja pasar: lo frenan los 700 MB y los 6 min)
  if (job.imp) args.unshift('--impersonate', 'chrome');
  args.push('--', job.url);
  const p = spawn(YTDLP[0], args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '', stop = setTimeout(() => { job.why = 'tardó demasiado'; p.kill('SIGKILL'); }, 6 * 60000);
  p.stdout.on('data', d => { for (const l of String(d).split('\n')) {
    let m; if ((m = l.match(/^TITLE:(.*)$/))) job.title = m[1].trim();
    else if ((m = l.match(/^FILE:(.*)$/))) job.file = m[1].trim();
    else if ((m = l.match(/\[download\]\s+([\d.]+)%/))) job.p = Math.min(0.99, +m[1] / 100);
    else if (/does not pass filter/i.test(l)) job.long = true;
  } });
  p.stderr.on('data', d => { err = (err + d).slice(-4000); });
  p.on('close', code => {
    clearTimeout(stop); running--;
    if (code !== 0 && !job.imp && /impersonat|cloudflare|403|forbidden/i.test(err) && !job.retried) { job.retried = true; job.imp = true; job.p = 0; queue.unshift(job); return next(); }
    if (code === 0 && job.file && fs.existsSync(job.file)) { job.status = 'done'; job.p = 1; job.size = fs.statSync(job.file).size; }
    else {
      job.status = 'error'; const e = (err.match(/ERROR:.*$/m) || [''])[0];
      job.error = job.why ? 'La descarga ' + job.why + ' (¿es un directo entero? Pega el enlace de un clip).' : job.long || /does not pass filter/i.test(err) ? `Ese vídeo dura más de ${DL_MAX_MIN} minutos. Pega el enlace de un clip o sube el vídeo desde tu ordenador.` : /File is larger|max-filesize/i.test(err) ? 'El vídeo es demasiado grande.' : /Unsupported URL|is not a valid URL/i.test(err) ? 'Ese enlace no es de un vídeo que pueda abrir.' : /private|login|sign in|cookies/i.test(err) ? 'Ese vídeo es privado o pide iniciar sesión.' : /404|not found|does not exist/i.test(err) ? 'No encuentro ese vídeo: ¿el enlace está bien?' : 'No se pudo descargar' + (e ? ': ' + e.replace(/^ERROR:\s*/, '').slice(0, 160) : '.');
      console.warn('descarga fallida', job.url, err.slice(-500));
    }
    next();
  });
}
function next() { while (running < DL_AT_ONCE && queue.length) runJob(queue.shift()); }
// limpieza: los vídeos descargados se borran a los 20 min (o al entregarlos)
setInterval(() => { const now = Date.now(); for (const [id, j] of jobs) if (now - j.at > 20 * 60000) { if (j.file) fs.rm(j.file, () => {}); jobs.delete(id); } }, 60000);
// yt-dlp al día (las webs cambian a menudo)
if (!process.env.YTDLP) { const u = spawn('python3', ['-m', 'pip', 'install', '-q', '-U', '--break-system-packages', 'yt-dlp'], { stdio: 'ignore' }); u.on('error', () => {}); }

// lo que el dueño tiene que arreglar en Railway: sale arriba del todo en /panel
function avisos() {
  const a = [];
  if (K.sinVolumen) a.push({ nivel: 'grave', titulo: 'Los datos no están en un volumen: se borrarán en la próxima actualización', texto: 'Los clippers, sus contraseñas y sus clips se están guardando en «' + K.DATA + '», que Railway vacía cada vez que la web se actualiza. En Railway: el servicio → Settings → Volumes → «Add Volume», montado en /data. Después vuelve a entrar aquí: este aviso tiene que desaparecer.' });
  if (!KEY) a.push({ nivel: 'grave', titulo: 'Falta GEMINI_KEY', texto: 'Sin esa variable la IA no funciona: ni formato, ni título, ni recorte.' });
  if (!EL_KEY) a.push({ nivel: 'aviso', titulo: 'Falta ELEVENLABS_KEY', texto: 'Sin ella los subtítulos se hacen en el navegador de cada clipper: tiene que descargar un programa grande la primera vez y en el móvil no va bien.' });
  if (!instalador() && !/^https:\/\//.test(INSTALADOR_URL)) a.push({ nivel: 'aviso', titulo: 'El instalador de la app no está en el servidor', texto: 'La página de descarga dice «Disponible muy pronto». El instalador se monta solo en cada despliegue de Railway: mira en Railway → Deployments → Build Logs si pone «AVISO: no se pudo montar…». Mientras, con la variable WEB_ABIERTA=1 se vuelve a poder entrar con el navegador.' });
  if (WEB_ABIERTA) a.push({ nivel: 'aviso', titulo: 'La web está abierta a los navegadores (WEB_ABIERTA)', texto: 'Cualquiera con contraseña entra desde el navegador, sin la app. Quita la variable WEB_ABIERTA en Railway para que solo se entre con la app.' });
  if (!process.env.CORTEX_APP_TOKEN) a.push({ nivel: 'aviso', titulo: 'CORTEX_APP_TOKEN sin poner', texto: 'Las actualizaciones de la app de escritorio usan la clave de serie, que está escrita en el código. Si la cambias aquí, hay que cambiarla también en la app.' });
  return a;
}
const json = (res, code, obj) => { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b); };
// la dirección de quien entra: en Railway la pone su propia entrada (X-Real-IP); si no está, la ÚLTIMA de la lista (la primera la puede inventar cualquiera)
// (solo se hace caso a esas cabeceras si la petición llega a través de un proxy de la red interna; si no, cualquiera podría inventarlas)
const viaProxy = a => /^(::ffff:)?(10\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)|^f[cd]/i.test(a);
const ipOf = req => {
  const sock = String(req.socket.remoteAddress || ''); if (!viaProxy(sock)) return sock;
  const r = String(req.headers['x-real-ip'] || '').trim(); if (r) return r;
  const f = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean); return f.length ? f[f.length - 1] : sock;
};
// solo se atienden peticiones hechas desde la propia página (no desde otras webs)
function sameSite(req) {
  const host = req.headers.host || '', from = req.headers.origin || req.headers.referer || '';
  try { return !!from && new URL(from).host === host; } catch { return false; }
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    // ---------- entrar / salir ----------
    if (req.method === 'POST' && url.pathname === '/entrar') {
      const ip = ipOf(req); if (tooMany(ip)) return html(res, 429, USER_LOGIN('Demasiados intentos. Espera unos minutos.'));
      attempt(ip);
      const u = await K.findByPass(formPass(await readBody(req, 2000)));
      if (!u) return html(res, 401, USER_LOGIN('Esa contraseña no es correcta.'));
      forgive(ip);
      return go(res, '/', { 'Set-Cookie': K.cookieHeader(req, 'cx', K.makeCookie('u', u.name, 60, u.ver), 60) });
    }
    if (url.pathname === '/salir') return go(res, '/', { 'Set-Cookie': K.cookieHeader(req, 'cx', '', 0) });
    if (req.method === 'GET' && url.pathname === '/api/yo') { const u = K.sessionUser(req); return json(res, u ? 200 : 401, { name: u ? u.name : '' }); }
    // ---------- panel ----------
    if (req.method === 'POST' && url.pathname === '/panel/entrar') {
      if (!K.adminSet(ADMIN)) return html(res, 503, ADMIN_LOGIN());
      const ip = ipOf(req); if (tooMany(ip)) return html(res, 429, ADMIN_LOGIN('Demasiados intentos. Espera unos minutos.'));
      attempt(ip);
      const p = formPass(await readBody(req, 2000));
      if (!K.adminOk(p, ADMIN)) return html(res, 401, ADMIN_LOGIN('Contraseña incorrecta.'));
      forgive(ip);
      return go(res, '/panel', { 'Set-Cookie': K.cookieHeader(req, 'cxa', K.makeCookie('a', 'admin', 14, K.adminVer(ADMIN)), 14) });
    }
    if (url.pathname === '/panel/salir') return go(res, '/panel', { 'Set-Cookie': K.cookieHeader(req, 'cxa', '', 0) });
    if (req.method === 'GET' && url.pathname === '/panel') return K.isAdmin(req, ADMIN) ? html(res, 200, panelPage, hsts(req)) : html(res, 200, ADMIN_LOGIN());
    if (url.pathname.startsWith('/api/admin/')) {
      if (!K.isAdmin(req, ADMIN)) return json(res, 401, { error: 'Entra en el panel.' });
      if (req.method !== 'GET' && !sameSite(req)) return json(res, 403, { error: 'origen no permitido' });
      const p = url.pathname.slice(11);
      if (req.method === 'GET' && p === 'resumen') { rollDay(); return json(res, 200, { users: K.stats(), sin_volumen: K.sinVolumen, avisos: avisos(), hoy: total, ia_mb_hoy: Math.round(mbIaAll), voz_min_hoy: Math.round(minVozAll), limites: { ia_mb_persona: IA_MB_PER, ia_mb_total: IA_MB_TOTAL, voz_min_persona: VOZ_MIN_PER, voz_min_total: VOZ_MIN_TOTAL } }); }
      // probar la IA desde el panel: dice si la clave funciona y, si no, por qué
      if (req.method === 'GET' && p === 'ia') {
        if (!KEY) return json(res, 200, { ok: false, msg: 'Falta la variable GEMINI_KEY en Railway.' });
        const out = [];
        for (const mod of ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']) {
          try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Responde solo: ok' }] }] }), signal: AbortSignal.timeout(20000) });
            const t = await r.text(); let msg = ''; try { msg = (JSON.parse(t).error || {}).message || ''; } catch {}
            out.push({ modelo: mod, estado: r.status, ok: r.ok, error: msg.replace(/AIza[\w-]{20,}/g, '…').slice(0, 300) });
            if (r.ok) break;
          } catch (e) { out.push({ modelo: mod, ok: false, error: String(e.message || e) }); }
        }
        const good = out.some(x => x.ok);
        return json(res, 200, { ok: good, pruebas: out, errores_recientes: iaErrs.slice(-8).reverse(), clave: KEY.slice(0, 4) + '…' + KEY.slice(-4) + ` (${KEY.length} caracteres)` });
      }
      if (req.method === 'GET' && p === 'sugerencias') return json(res, 200, { sugerencias: K.suggestions() });
      if (req.method === 'POST' && p === 'sugerencia') { let b; try { b = JSON.parse(await readBody(req, 4000)); } catch { return json(res, 400, { error: 'petición no válida' }); } return json(res, K.suggestionSet(b.id, b) ? 200 : 404, { ok: true }); }
      let sm = p.match(/^sugerencia\/([\w-]{6,30})\.jpg$/);
      if (req.method === 'GET' && sm) { const f = K.suggestionImg(sm[1]); if (!fs.existsSync(f)) return json(res, 404, { error: 'no está' }); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' }); return fs.createReadStream(f).pipe(res); }
      if (req.method === 'GET' && p === 'proyectos') return json(res, 200, { proyectos: K.projects(url.searchParams.get('user') || '') });
      if (req.method === 'POST' && p === 'clippers') { let b; try { b = JSON.parse(await readBody(req, 4000)); } catch { return json(res, 400, { error: 'petición no válida' }); } const e = await K.addUser(b.name, b.pass); return json(res, e ? 400 : 200, e ? { error: e } : { ok: true }); }
      if (req.method === 'POST' && p === 'contrasena') { let b; try { b = JSON.parse(await readBody(req, 4000)); } catch { return json(res, 400, { error: 'petición no válida' }); } const e = await K.setPass(b.name, b.pass); return json(res, e ? 400 : 200, e ? { error: e } : { ok: true }); }
      if (req.method === 'POST' && p === 'quitar') { let b; try { b = JSON.parse(await readBody(req, 4000)); } catch { return json(res, 400, { error: 'petición no válida' }); } K.removeUser(b.name); return json(res, 200, { ok: true }); }
      let fm = p.match(/^archivo\/([\w-]{6,30})\.(mp4|jpg)$/);
      if (req.method === 'GET' && fm) {
        const c = K.clipOf(fm[1]); const f = fm[2] === 'mp4' ? K.videoPath(fm[1]) : path.join(K.FILES, fm[1] + '.jpg');
        if (!c || !fs.existsSync(f)) return json(res, 404, { error: 'no está' });
        const size = fs.statSync(f).size, type = fm[2] === 'mp4' ? 'video/mp4' : 'image/jpeg', range = req.headers.range;
        const dl = url.searchParams.has('descargar') ? { 'Content-Disposition': `attachment; filename="${(c.user + '_' + (c.meta.titulo || 'clip')).replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]+/g, '').slice(0, 80) || 'clip'}.mp4"` } : {};
        if (range && fm[2] === 'mp4') {   // para poder saltar dentro del vídeo
          const m2 = range.match(/bytes=(\d*)-(\d*)/); let a = m2[1] ? +m2[1] : 0, z = m2[2] ? +m2[2] : size - 1; z = Math.min(z, size - 1);
          if (a > z) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
          res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${z}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': z - a + 1, ...dl });
          return fs.createReadStream(f, { start: a, end: z }).pipe(res);
        }
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', ...dl });
        return fs.createReadStream(f).pipe(res);
      }
      return json(res, 404, { error: 'no existe' });
    }
    if (req.method === 'GET' && url.pathname === '/healthz') return json(res, 200, { ok: true });
    // el instalador de la app: lo baja cualquiera (hay que tenerla antes de poder entrar)
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/descargas/Cortex-Setup.exe') {
      if (/^https:\/\//.test(INSTALADOR_URL)) return go(res, INSTALADOR_URL);
      const st = instalador(); if (!st) return json(res, 404, { error: 'El instalador aún no está disponible.' });
      const head = { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="Cortex-Setup.exe"', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
      const rg = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
      if (rg && (rg[1] || rg[2])) {   // para poder seguir una descarga que se cortó
        let a = rg[1] ? +rg[1] : Math.max(0, st.size - +rg[2]), z = rg[1] && rg[2] ? Math.min(+rg[2], st.size - 1) : st.size - 1;
        if (a > z) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
        res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${z}/${st.size}`, 'Content-Length': z - a + 1 });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(INSTALADOR, { start: a, end: z }).on('error', () => res.destroy()).pipe(res);
      }
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(INSTALADOR).on('error', () => res.destroy()).pipe(res);
    }
    // un navegador normal no ve Cortex: ve la página para descargar la app
    if ((req.method === 'GET' || req.method === 'HEAD') && (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/descargar') && (url.pathname === '/descargar' || (!WEB_ABIERTA && !esApp(req))))
      return html(res, 200, req.method === 'HEAD' ? '' : descargaPage(), hsts(req));
    if (req.method === 'GET' && url.pathname.startsWith('/app/')) {
      const name = url.pathname.slice(5), tok = String(req.headers['x-cortex-app'] || '');
      if (!appFiles[name] || tok.length !== APP_TOKEN.length || !crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(APP_TOKEN))) return json(res, 404, { error: 'no existe' });
      const b = appFiles[name];
      res.writeHead(200, { 'Content-Type': name.endsWith('.json') ? 'application/json; charset=utf-8' : name.endsWith('.py') ? 'text/x-python; charset=utf-8' : 'text/html; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', ...SAFE });
      return res.end(b);
    }
    // ---------- a partir de aquí, solo con sesión de clipper ----------
    const me = K.sessionUser(req);
    if (!me) { if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return html(res, 200, USER_LOGIN()); if (url.pathname.startsWith('/api/')) return json(res, 401, { error: { message: 'Tu sesión ha caducado: vuelve a entrar.', cortex: 'sesion' } }); }
    if ((req.method === 'GET' || req.method === 'HEAD') && (url.pathname === '/' || url.pathname === '/index.html')) {
      // si el navegador ya tiene esta misma versión, no se vuelve a mandar (antes eran ~800 KB en cada visita)
      const head = { 'Cache-Control': 'private, no-cache', ETag: pageTag, Vary: 'Accept-Encoding, Cookie', ...SAFE, ...hsts(req) };
      if (String(req.headers['if-none-match'] || '').split(',').map(x => x.trim().replace(/^W\//, '')).includes(pageTag)) { res.writeHead(304, head); return res.end(); }
      const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...head, ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
      return res.end(req.method === 'HEAD' ? undefined : gz ? pageGz : page);
    }
    // el Python de Windows con todo lo del grabador (lo monta el Dockerfile): la página lo deja en la carpeta del grabador
    if (me && (req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/descargas/python-windows.zip') {   // solo con sesión: son 150 MB
      let st; try { st = fs.statSync(PYWIN); } catch { return json(res, 404, { error: 'no existe' }); }
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': st.size, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(PYWIN).on('error', () => res.destroy()).pipe(res);
    }
    const m = url.pathname.match(/^\/api\/gemini\/([\w.-]{3,60})$/);
    if (req.method === 'POST' && m) {
      if (!KEY) return json(res, 503, NO_DISP('La IA no está disponible ahora mismo.'));
      // un modelo caro se contesta como «no existe»: la página pasa sola al siguiente de su lista
      if (!MODEL_OK(m[1])) return json(res, 404, { error: { code: 404, status: 'NOT_FOUND', message: 'models/' + m[1] + ' is not available here' } });
      if (!sameSite(req)) return json(res, 403, { error: { message: 'origen no permitido' } });
      const why = iaBytesLeft(me.name) || quotaLeft(me.name); if (why) return json(res, 429, LIMITE(why));
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > MAX_BODY) { iaErr(m[1], 'petición demasiado grande (' + Math.round(size / 1048576) + ' MB)'); return json(res, 413, { error: { message: 'El clip es demasiado grande para la IA.' } }); } chunks.push(c); }
      const falta = [];
      let body; try { const j = cleanGemini(JSON.parse(Buffer.concat(chunks).toString('utf8')), falta); if (!j) throw 0; body = Buffer.from(JSON.stringify(j)); } catch { return json(res, 400, { error: { message: 'petición no válida' } }); }
      // la página pide una instrucción que este servidor no tiene: es una página antigua (o más nueva) que la del servidor
      if (falta.length) { iaErr(m[1], 'instrucción desconocida: ' + falta.join(', ')); return json(res, 409, { error: { message: 'Hay una versión nueva de Cortex. Cierra y vuelve a abrir Cortex para usar la IA.', cortex: 'version' } }); }
      let r;
      try { r = await fetch(`${GEM_BASE}/v1beta/models/${m[1]}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body, signal: AbortSignal.timeout(180000) }); }
      catch (e) { iaErr(m[1], 'sin respuesta: ' + (e.message || e)); return json(res, 502, { error: { message: 'No se pudo hablar con la IA. Inténtalo otra vez.' } }); }
      let txt = await r.text();
      if (r.ok) { quotaAdd(me.name); iaBytes(me.name, body.length); }   // solo cuenta lo que la IA ha contestado bien
      else iaErr(m[1], r.status + ' ' + txt);
      // un fallo de la clave del servidor no es cosa de quien usa la web: no se le enseña como «clave incorrecta»
      if (r.status === 401 || r.status === 403 || (r.status === 400 && /api key/i.test(txt))) { console.error('GEMINI_KEY rechazada:', txt.slice(0, 200)); return json(res, 503, NO_DISP('La IA no está disponible ahora mismo.')); }
      res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(txt);
    }
    // ---------- subtítulos: el audio del clip va a ElevenLabs Scribe (la clave vive solo aquí, variable ELEVENLABS_KEY) ----------
    if (req.method === 'POST' && url.pathname === '/api/voz') {
      if (!EL_KEY) return json(res, 503, { error: { message: 'Los subtítulos en la nube no están configurados (falta ELEVENLABS_KEY).' } });
      if (!sameSite(req)) return json(res, 403, { error: { message: 'origen no permitido' } });
      const why = quotaLeft(me.name); if (why) return json(res, 429, LIMITE(why));
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > 60 * 1024 * 1024) return json(res, 413, { error: { message: 'El audio es demasiado largo.' } }); chunks.push(c); }
      const audio = Buffer.concat(chunks), mins = vozMinutes(audio);
      const whyV = vozLeft(me.name, mins); if (whyV) return json(res, 429, LIMITE(whyV));
      let charged = false; const charge = () => { if (charged) return; charged = true; quotaAdd(me.name); minVoz.set(me.name, (minVoz.get(me.name) || 0) + mins); minVozAll += mins; };
      const lc = String(req.headers['x-lang'] || '').replace(/[^a-z]/g, '').slice(0, 3);
      let last = '';
      for (const model of ['scribe_v3', 'scribe_v2', 'scribe_v1']) {
        const fd = new FormData(); fd.append('file', new Blob([audio], { type: 'audio/wav' }), 'clip.wav'); fd.append('model_id', model); fd.append('timestamps_granularity', 'word'); fd.append('tag_audio_events', 'false'); if (lc) fd.append('language_code', lc);
        let r; try { r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': EL_KEY }, body: fd, signal: AbortSignal.timeout(180000) }); }
        catch (e) { iaErr('elevenlabs', 'sin respuesta: ' + (e.message || e)); return json(res, 502, { error: { message: 'No se pudo hablar con el servicio de subtítulos.' } }); }
        const txt = await r.text();
        if (r.ok) { charge(); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(txt); }
        last = r.status + ' ' + txt.slice(0, 300); iaErr('elevenlabs ' + model, last);
        if (r.status === 401 || r.status === 403) { console.error('ELEVENLABS_KEY rechazada:', txt.slice(0, 200)); return json(res, 503, { error: { message: 'Los subtítulos en la nube no están disponibles ahora mismo.' } }); }
        if (r.status === 429 || r.status >= 500) break;   // si este modelo no está disponible, se prueba el anterior
      }
      return json(res, 502, { error: { message: 'El servicio de subtítulos ha fallado: ' + last.slice(0, 120) } });
    }
    if (req.method === 'POST' && url.pathname === '/api/clip') {
      if (!sameSite(req)) return json(res, 403, { error: 'origen no permitido' });
      let b = ''; for await (const c of req) { b += c; if (b.length > 4000) return json(res, 413, { error: 'petición demasiado grande' }); }
      let q; try { q = JSON.parse(b); } catch { return json(res, 400, { error: 'petición no válida' }); }
      const link = String(q.url || '').trim(); if (badHost(link)) return json(res, 400, { error: 'Ese enlace no vale. Pega el enlace de un clip de Kick, Twitch, YouTube o TikTok.' });
      const why = dlQuota(me.name); if (why) return json(res, 429, { error: why });
      const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      const num = v => (v == null || v === '' || !isFinite(+v)) ? null : Math.max(0, +v);
      const job = { id, url: link, from: num(q.from), to: num(q.to), status: 'queued', p: 0, at: Date.now(), ip: me.name };
      if (job.from != null && job.to != null && job.to - job.from > DL_MAX_MIN * 60) return json(res, 400, { error: `Ese trozo dura más de ${DL_MAX_MIN} minutos.` });
      jobs.set(id, job); queue.push(job); next();
      return json(res, 200, { id });
    }
    // ---------- registro de lo que hace cada clipper ----------
    if (req.method === 'POST' && url.pathname === '/api/registro') {
      if (!sameSite(req)) return json(res, 403, { error: 'origen no permitido' });
      let b; try { b = JSON.parse(await readBody(req, 600000)); } catch { return json(res, 400, { error: 'petición no válida' }); }
      if (!b || typeof b !== 'object') return json(res, 400, { error: 'petición no válida' });
      // tope por persona y día: fichas nuevas (cada una guarda una miniatura) y avisos de «cómo va»
      rollDay();
      const nueva = !(b.tipo === 'estado' && K.openOf(me, b.proyecto)), cnt = nueva ? regN : regEst, n = cnt.get(me.name) || 0;
      if (n >= (nueva ? REG_PER : REG_EST_PER)) return json(res, 429, { error: 'Has llegado al límite de clips de hoy.' });
      cnt.set(me.name, n + 1);
      const c = K.addClip(me, b); return json(res, 200, { id: c.id });
    }
    if (req.method === 'POST' && url.pathname === '/api/sugerencia') {
      if (!sameSite(req)) return json(res, 403, { error: 'origen no permitido' });
      let b; try { b = JSON.parse(await readBody(req, 1600000)); } catch { return json(res, 400, { error: 'petición no válida' }); }
      const o = K.addSuggestion(me, b); return json(res, o ? 200 : 400, o ? { ok: true } : { error: 'Escribe tu sugerencia' });
    }
    let um = url.pathname.match(/^\/api\/subir\/([\w-]{6,30})$/);
    if (req.method === 'PUT' && um) {
      if (!sameSite(req)) return json(res, 403, { error: 'origen no permitido' });
      const c = K.clipOf(um[1]); if (!c || c.user !== me.name || c.video) return json(res, 404, { error: 'no existe' });
      // tope de megas por persona y día (para que uno solo no llene el disco y se borren los vídeos de los demás)
      rollDay();
      const left = UP_MB_PER * 1048576 - (upMb.get(me.name) || 0) * 1048576, decl = +req.headers['content-length'] || 0;
      if (left <= 0 || decl > left) { req.resume(); return json(res, 429, { error: 'Has llegado al límite de vídeo subido de hoy.' }); }
      const f = K.videoPath(c.id), tmp = f + '.part', out = fs.createWriteStream(tmp); let n = 0, bad = false;
      for await (const ch of req) { n += ch.length; if (n > 500 * 1024 * 1024 || n > left) { bad = true; break; } if (!out.write(ch)) await new Promise(r => out.once('drain', r)); }
      await new Promise(r => out.end(r));
      upMb.set(me.name, (upMb.get(me.name) || 0) + n / 1048576);
      if (bad || n < 1000) { fs.rm(tmp, () => {}); return json(res, 413, { error: 'vídeo no válido' }); }
      fs.renameSync(tmp, f); K.videoDone(c, n); return json(res, 200, { ok: true });
    }
    let jm = url.pathname.match(/^\/api\/clip\/(\w{8,40})(\/file)?$/);
    if (req.method === 'GET' && jm) {
      const job = jobs.get(jm[1]); if (!job || job.ip !== me.name) return json(res, 404, { error: 'No encuentro esa descarga.' });
      if (!jm[2]) return json(res, 200, { status: job.status, p: job.p, title: job.title || '', error: job.error || '', size: job.size || 0, queue: job.status === 'queued' ? queue.indexOf(job) + 1 : 0 });
      if (job.status !== 'done') return json(res, 409, { error: 'Aún no está lista.' });
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': job.size, 'Cache-Control': 'no-store' });
      const st = fs.createReadStream(job.file); st.pipe(res);
      const done = () => { fs.rm(job.file, () => {}); jobs.delete(job.id); };
      res.on('finish', done); res.on('close', done);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('No encontrado');
  } catch (e) { console.error(e); try { json(res, 500, { error: { message: 'error del servidor' } }); } catch {} }
}).listen(PORT, () => console.log(`Cortex en el puerto ${PORT} · IA ${KEY ? 'configurada' : 'SIN CLAVE (pon GEMINI_KEY)'} · ${PER_IP}/persona/día · ${TOTAL}/día en total · enlaces: ${DL_PER_IP}/persona/día, ${DL_AT_ONCE} a la vez`));
