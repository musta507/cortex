// Cortex como aplicación de Windows.
// - Abre el Cortex de la carpeta del grabador (C:\Cortex Grabador\Cortex.html): así se actualiza solo, igual que ahora.
//   Si no está, usa la copia que viene dentro de la app.
// - Arranca el grabador escondido (sin ventana negra) y lo cierra al salir.
// - Quita los límites del navegador: sin pestañas dormidas, tarjeta gráfica para vídeo (también HEVC), carpetas sin pedir permiso cada vez.
const { app, BrowserWindow, session, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto'), { spawn, spawnSync, execFile } = require('child_process');

// La carpeta del grabador. El programa tuvo otro nombre al principio y la carpeta y varios archivos lo llevaban:
// al arrancar se renombran (ver «renameOld», más abajo). Si no se puede en ese momento, se sigue con la de antes y se reintenta otro día.
const VIEJO = 'Clip' + 'zi';   // partido a propósito: ese nombre ya no se escribe entero en ningún sitio
const GRAB_NEW = 'C:\\Cortex Grabador', GRAB_OLD = 'C:\\' + VIEJO + ' Grabador';
let GRAB = process.env.CORTEX_GRABADOR || GRAB_NEW;
const LOG = path.join(app.getPath('userData'), 'cortex-app.log');
const log = (...a) => { try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {} };
const modelos = require('./modelos'); modelos.registerScheme();   // los modelos de IA se guardan en el disco para siempre
// registros que no crecen sin fin: al pasar de 2 MB se guardan como «.old» y se empieza otro
function rotate(p) { try { if (fs.statSync(p).size > 2 * 1024 * 1024) fs.renameSync(p, p.replace(/\.log$/, '.old.log')); } catch {} }
rotate(LOG);

// tarjeta gráfica para todo lo de vídeo (también HEVC, como CapCut) y sin frenar lo que está en segundo plano
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCEncoderSupport,PlatformHEVCDecoderSupport,MediaFoundationD3D11VideoCapture,FileSystemAccessPersistentPermissions');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Una sola Cortex a la vez. Si ya hay otra, se le pide que se muestre; la buena contesta escribiendo «vivo.txt».
// Si en 4 s no contesta, es una Cortex colgada (sin ventana): se cierra entera y esta arranca de nuevo.
const PING = path.join(app.getPath('userData'), 'vivo.txt');
const SECOND = !app.requestSingleInstanceLock();
// Quitar el nombre antiguo del disco: la carpeta del grabador, los archivos del programa que lo llevaban y los clips exportados con él.
// No se toca nada más. Todo queda apuntado en el registro de la app.
function renameOld() {
  const low = VIEJO.toLowerCase(), has = n => n.toLowerCase().includes(low), nn = n => n.replace(new RegExp(VIEJO, 'ig'), m => (m[0] === 'C' ? 'Cortex' : 'cortex'));
  if (!process.env.CORTEX_GRABADOR) {
    try { if (fs.existsSync(GRAB_OLD) && !fs.existsSync(GRAB_NEW)) { fs.renameSync(GRAB_OLD, GRAB_NEW); log('carpeta del grabador renombrada a', GRAB_NEW); } }
    catch (e) { log('no pude renombrar la carpeta del grabador (' + (e.code || e.message) + '): sigo con la de antes y lo intento la próxima vez'); }
    GRAB = fs.existsSync(GRAB_NEW) ? GRAB_NEW : fs.existsSync(GRAB_OLD) ? GRAB_OLD : GRAB_NEW;
  }
  const sweep = (dir, only) => {
    let names = []; try { names = fs.readdirSync(dir); } catch { return; }
    for (const n of names) {
      if (!has(n) || (only && !only.test(n))) continue;
      const from = path.join(dir, n), to = path.join(dir, nn(n));
      try {
        if (!fs.statSync(from).isFile()) continue;
        if (/\.(anterior|nuevo)$/i.test(n) || (fs.existsSync(to) && /\.(html|py|bat)$/i.test(n))) { fs.unlinkSync(from); log('quitado (nombre antiguo):', from); }
        else if (!fs.existsSync(to)) { fs.renameSync(from, to); log('renombrado:', from, '→', nn(n)); }
      } catch (e) { log('no pude renombrar', from, e.code || e.message); }
    }
  };
  sweep(GRAB); sweep(path.join(GRAB, 'exportados')); sweep(path.join(GRAB, 'descargas'));
  try { sweep(app.getPath('downloads'), new RegExp('^' + VIEJO + '[_-].*\\.(mp4|mov|webm|json)$', 'i')); } catch {}   // los clips que exportaste a Descargas con el nombre antiguo delante
  // dos utilidades viejas de una sola vez que llevaban escrita la carpeta antigua (ya no sirven)
  for (const n of ['Vaciar directos y descargas.bat', 'probar-gemini.html']) { const f = path.join(GRAB, n); try { if (fs.existsSync(f) && has(fs.readFileSync(f, 'utf8'))) { fs.unlinkSync(f); log('quitado (utilidad vieja):', f); } } catch {} }
}
if (!SECOND) { try { renameOld(); } catch (e) { log('renameOld', e && e.message); } }
// En ordenadores con dos gráficas (la del procesador y la potente) se pide la potente, como hacen los editores de vídeo:
// sin esto Windows suele dar la floja, y dibujar y comprimir el vídeo va mucho más despacio.
// Con seguro: si así la gráfica se cae o la app no llega a arrancar bien dos veces seguidas, se deja de pedir sola.
const GPUF = path.join(app.getPath('userData'), 'grafica.json');
let gpuState = {}; try { gpuState = JSON.parse(fs.readFileSync(GPUF, 'utf8')) || {}; } catch {}
const gpuSave = o => { try { fs.writeFileSync(GPUF, JSON.stringify(o)); } catch {} };
const gpuOff = fs.existsSync(path.join(app.getPath('userData'), 'sin-grafica-potente.txt')) || (gpuState.fallos || 0) >= 2;
let gpuCrashes = 0;
if (!gpuOff) { app.commandLine.appendSwitch('force_high_performance_gpu'); if (!SECOND) gpuSave({ fallos: (gpuState.fallos || 0) + 1 }); }
else if (!SECOND) log('gráfica potente: no se pide (' + ((gpuState.fallos || 0) >= 2 ? 'dio problemas al arrancar' : 'desactivada a mano') + ')');
app.on('child-process-gone', (e, d) => { if (d && d.type === 'GPU') { gpuCrashes++; log('la gráfica se cayó:', d.reason, d.exitCode); } });
// a los pocos segundos de abrir bien: se apunta que ha ido bien y qué gráfica se está usando de verdad (para diagnosticar la velocidad)
function gpuReport() {
  setTimeout(async () => {
    try {
      if (!gpuOff) gpuSave({ fallos: gpuCrashes ? 2 : 0 });
      const f = app.getGPUFeatureStatus(); log('gráfica · funciones:', JSON.stringify(f));
      const g = await app.getGPUInfo('basic');
      log('gráfica · tarjetas:', JSON.stringify((g.gpuDevice || []).map(d => ({ fabricante: '0x' + (d.vendorId || 0).toString(16), modelo: '0x' + (d.deviceId || 0).toString(16), activa: !!d.active, driver: d.driverVersion || '' }))), '· potente pedida:', !gpuOff);
    } catch (e) { log('gráfica:', e.message); }
  }, 7000);
}
function killStuck() {
  if (process.platform !== 'win32') return;
  const me = process.pid;
  const ps = `Get-CimInstance Win32_Process -Filter "Name='Cortex.exe'" | Where-Object { $_.ProcessId -ne ${me} -and $_.ParentProcessId -ne ${me} } | ForEach-Object { taskkill /PID $_.ProcessId /T /F | Out-Null }`;
  try { spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { windowsHide: true, timeout: 15000 }); } catch {}
}
if (SECOND) {
  const t0 = Date.now();
  const answered = () => { try { return fs.statSync(PING).mtimeMs >= t0 - 1000; } catch { return false; } };
  const iv = setInterval(() => {
    if (answered()) { clearInterval(iv); app.exit(0); }
    else if (Date.now() - t0 > 4000) {
      clearInterval(iv);
      if (process.argv.includes('--cx-otra-vez')) {
        log('otra Cortex sigue colgada tras cerrarla');
        app.whenReady().then(() => { dialog.showErrorBox('Cortex', 'Hay una Cortex antigua colgada que no se deja cerrar. Reinicia el ordenador y vuelve a abrir Cortex.'); app.exit(0); });
        return;
      }
      log('otra Cortex colgada: la cierro y arranco de nuevo'); killStuck();
      app.relaunch({ args: process.argv.slice(1).concat('--cx-otra-vez') }); app.exit(0);
    }
  }, 250);
}

let win = null, grab = null, quitting = false;

function pageToOpen() {
  const local = path.join(GRAB, 'Cortex.html');
  if (fs.existsSync(local)) return local;
  return path.join(__dirname, 'app', 'Cortex.html');
}

function findPython() {
  for (const [cmd, args] of [['py', ['-3']], ['python', []]]) {
    try { const r = spawnSync(cmd, [...args, '--version'], { windowsHide: true, timeout: 8000 }); if (r.status === 0) return [cmd, args]; } catch {}
  }
  return null;
}

// el grabador, escondido; la primera vez (sin instalar) se abre el .bat de siempre para que instale lo necesario
function startGrabador() {
  if (process.platform !== 'win32') return;
  const py = findPython(), script = path.join(GRAB, 'cortex_grabador.py');
  if (!fs.existsSync(script)) { log('sin grabador en', GRAB); return; }
  if (!py || !fs.existsSync(path.join(GRAB, '.instalado'))) {
    log('primera vez: abro el .bat'); shell.openPath(path.join(GRAB, 'Grabador Cortex.bat')); return;
  }
  const [cmd, pre] = py;
  // al día lo que lee Kick y TikTok (cambian a menudo), sin esperar
  try { spawn(cmd, [...pre, '-m', 'pip', 'install', '--upgrade', '--quiet', 'streamlink', 'curl_cffi'], { windowsHide: true, cwd: GRAB, stdio: 'ignore' }).unref(); } catch {}
  // yt-dlp: siempre la versión estable (las de prueba se rompen más)
  try { spawn(cmd, [...pre, '-m', 'pip', 'install', '--upgrade', '--quiet', 'yt-dlp[default,curl-cffi]'], { windowsHide: true, cwd: GRAB, stdio: 'ignore' }).unref(); } catch {}
  rotate(path.join(GRAB, 'grabador-app.log'));
  const out = fs.openSync(path.join(GRAB, 'grabador-app.log'), 'a');
  grab = spawn(cmd, [...pre, '-u', script], { cwd: GRAB, windowsHide: true, stdio: ['ignore', out, out], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  log('grabador arrancado, pid', grab.pid);
  grab.on('exit', code => { log('grabador terminó', code); grab = null; if (!quitting && code !== 0) setTimeout(() => { if (!quitting && !grab) startGrabador(); }, 5000); });
}
function stopGrabador() {
  if (!grab) return;
  try { execFile('taskkill', ['/pid', String(grab.pid), '/T', '/F'], { windowsHide: true }); } catch {}
  grab = null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#0A0A0D', title: 'Cortex',
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // al cerrar Cortex se cierra todo (también la ventana escondida del radar): si no, la app se quedaba abierta sin ventana
  win.on('closed', () => { win = null; quitting = true; try { if (rw && !rw.isDestroyed()) rw.destroy(); } catch {} try { if (xw && !xw.isDestroyed()) xw.destroy(); } catch {} try { if (mw && !mw.isDestroyed()) mw.destroy(); } catch {} app.quit(); });
  win.loadFile(pageToOpen());
  win.webContents.once('did-finish-load', gpuReport);
  // lo que la página apunta sobre tiempos (cambio de formato, exportación) se guarda también en el registro de la app
  win.webContents.on('console-message', (e, level, message) => { try { if (typeof message === 'string' && /^\[(tiempos|exportar)\]/.test(message)) log(message.slice(0, 2500)); } catch {} });
  // enlaces externos: en el navegador normal
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) { shell.openExternal(url); return { action: 'deny' }; } return { action: 'allow' }; });
  // F5 / Ctrl+F5 recargan; F12 abre las herramientas por si hay que mirar un fallo
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F5') { e.preventDefault(); i.control ? win.webContents.reloadIgnoringCache() : win.webContents.reload(); }
    if (i.key === 'F12') { e.preventDefault(); win.webContents.toggleDevTools(); }
  });
}

/* ---------- Radar: buscar en TikTok lo que está petando ----------
   Una ventana escondida con su propia sesión de TikTok (la cuenta que pongas, aparte de todo lo demás). Abre la búsqueda,
   el hashtag o la cuenta, baja un poco la página como harías tú y lee lo que TikTok le manda a la propia página.
   Si TikTok pide iniciar sesión o un captcha, Cortex enseña la ventana para que lo hagas tú. */
let rw = null, rwQueue = Promise.resolve();
const wait = ms => new Promise(r => setTimeout(r, ms));
const TT = process.env.CORTEX_TT_BASE || 'https://www.tiktok.com';   // para probarlo sin TikTok
function radarWin() {
  if (rw && !rw.isDestroyed()) return rw;
  const ses = session.fromPartition('persist:tiktok');
  try { ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?cortex\/\S+/i, '')); } catch {}
  rw = new BrowserWindow({ show: false, width: 1280, height: 900, title: 'TikTok · Cortex', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { partition: 'persist:tiktok', backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  rw.webContents.setAudioMuted(true);
  rw.on('close', e => { if (!quitting && win && !win.isDestroyed()) { e.preventDefault(); rw.hide(); rw.webContents.setAudioMuted(true); } });
  rw.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return rw;
}
function ttCollect(o, out, d = 0) {
  if (!o || d > 14 || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) ttCollect(x, out, d + 1); return; }
  if (o.id && o.createTime && o.author && (o.stats || o.statsV2)) out.set(String(o.id), o);
  for (const k in o) { const v = o[k]; if (v && typeof v === 'object') ttCollect(v, out, d + 1); }
}
function ttNorm(o) {
  const st = Object.assign({}, o.stats || {}, o.statsV2 || {}), n = x => +String(x == null ? 0 : x).replace(/\D/g, '') || 0;
  const a = o.author || {}, uid = typeof a === 'string' ? a : (a.uniqueId || o.authorId || ''), v = o.video || {};
  return { id: String(o.id), url: `https://www.tiktok.com/@${uid}/video/${o.id}`, acc: uid, name: (a.nickname || uid), desc: String(o.desc || '').slice(0, 300), ts: +o.createTime || 0,
    views: n(st.playCount), likes: n(st.diggCount), comments: n(st.commentCount), shares: n(st.shareCount), dur: +v.duration || 0, thumb: v.cover || v.originCover || v.dynamicCover || '', src: 'tiktok' };
}
/* ---------- Radar: los últimos clips de una comunidad de X (la lectura está en xcom.js) ----------
   Otra ventana escondida, con su propia sesión de X: la cuenta en la que tú inicies sesión, aparte de TikTok y de todo lo demás. */
const xcom = require('./xcom');
const XB = process.env.CORTEX_X_BASE || 'https://x.com';   // para probarlo sin X
let xw = null, xwQueue = Promise.resolve();
function xWin() {
  if (xw && !xw.isDestroyed()) return xw;
  const ses = session.fromPartition('persist:x');
  try { ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?cortex\/\S+/i, '')); } catch {}
  xw = new BrowserWindow({ show: false, width: 1280, height: 900, title: 'X · Cortex', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { partition: 'persist:x', backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  xw.webContents.setAudioMuted(true);
  xw.on('close', e => { if (!quitting && win && !win.isDestroyed()) { e.preventDefault(); xw.hide(); xw.webContents.setAudioMuted(true); xw.webContents.loadURL('about:blank').catch(() => {}); } });
  // «Continuar con Google / Apple» abre una ventanita: se deja abrir, con la misma sesión de X; lo demás no
  xw.webContents.setWindowOpenHandler(({ url }) => /^https:\/\/(accounts\.google\.com|appleid\.apple\.com|([\w-]+\.)?(x|twitter)\.com)\//i.test(url)
    ? { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, autoHideMenuBar: true, parent: xw, webPreferences: { partition: 'persist:x', contextIsolation: true, sandbox: true } } }
    : { action: 'deny' });
  return xw;
}
async function xRun(q) {
  const w = xWin();
  if (q && q.auto && w.isVisible()) return { ok: true, items: [], espera: true };   // la tienes abierta (iniciando sesión, mirando): la búsqueda automática no te la quita
  const r = await xcom.xcRun(w.webContents, q || {}, { base: XB, log });
  // escondida no se queda en X gastando: se vacía hasta la próxima vez (si la tienes a la vista, se deja como está)
  if (!w.isVisible()) w.webContents.loadURL('about:blank').catch(() => {});
  return r;
}
/* ---------- Música viral: canciones en tendencia (Centro Creativo de TikTok) y buscador de sonidos (la lectura está en musica.js) ----------
   La lista en tendencia se lee con otra ventana escondida, con SU PROPIA sesión guardada (aparte de la de TikTok del radar y de tu navegador):
   TikTok ya no enseña la lista sin cuenta, así que ahí es donde inicias sesión tú (una vez; se queda guardada).
   El buscador y la ficha de un sonido usan la ventana de TikTok del radar, una cosa detrás de otra. */
const musica = require('./musica');
const CC = process.env.CORTEX_CC_BASE || 'https://ads.tiktok.com';   // para probarlo sin TikTok
const CC_PART = 'persist:tiktok-cc';
let mw = null, mwQueue = Promise.resolve();
function musicaWin() {
  if (mw && !mw.isDestroyed()) return mw;
  const ses = session.fromPartition(CC_PART);
  try { ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?cortex\/\S+/i, '')); } catch {}
  mw = new BrowserWindow({ show: false, width: 1280, height: 900, title: 'Centro Creativo de TikTok · Cortex', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { partition: CC_PART, backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  mw.webContents.setAudioMuted(true);
  mw.on('close', e => { if (!quitting && win && !win.isDestroyed()) { e.preventDefault(); mw.hide(); mw.webContents.setAudioMuted(true); mw.webContents.loadURL('about:blank').catch(() => {}); } });
  // «Continuar con Google / Apple / Facebook» abre una ventanita: se deja abrir, con la misma sesión; lo demás no
  mw.webContents.setWindowOpenHandler(({ url }) => /^https:\/\/(accounts\.google\.com|appleid\.apple\.com|(www|m)\.facebook\.com|([\w-]+\.)*tiktok\.com)\//i.test(url)
    ? { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 700, autoHideMenuBar: true, parent: mw, webPreferences: { partition: CC_PART, contextIsolation: true, sandbox: true } } }
    : { action: 'deny' });
  return mw;
}
// enseñarte la ventana del Centro Creativo para que inicies sesión (o pases la verificación) tú
async function musicaShowCC() {
  const w = musicaWin();
  await w.webContents.loadURL(CC + musica.CC_TRENDS).catch(() => {});   // la página nueva del Centro Creativo, que es la que tiene el botón «Log in»
  w.show(); w.focus();
  setTimeout(() => { try { if (!w.isDestroyed() && w.isVisible()) musica.ccLoginClick(w.webContents); } catch {} }, 1500);
  return true;
}
async function musicaTop(q) {
  const w = musicaWin();
  if (q.auto && w.isVisible()) return { ok: true, items: [], espera: true };   // la tienes abierta (iniciando sesión): la lectura automática no te la quita
  const r = await musica.ccRun(w.webContents, q, { base: CC, log });
  if (r && r.ok && (r.items || []).length && w.isVisible()) { log('música: ya hay lista: se esconde la ventana del Centro Creativo'); w.hide(); }
  // TikTok pide iniciar sesión (o una verificación) y lo has pedido tú: se te enseña la ventana. Sola, en segundo plano, nunca.
  if (r && r.ok && !(r.items || []).length && (r.login || r.captcha) && q.show && !q.auto) { log('música: TikTok pide ' + (r.captcha ? 'una verificación' : 'iniciar sesión') + ': se enseña la ventana del Centro Creativo'); await musicaShowCC(); r.shown = true; }
  if (!w.isVisible()) w.webContents.loadURL('about:blank').catch(() => {});   // escondida no se queda gastando
  return r;
}
function musicaRun(q) {
  q = q || {};
  if (q.kind === 'search') return (rwQueue = rwQueue.then(() => musica.ttSounds(radarWin().webContents, q, { base: TT, log }), () => musica.ttSounds(radarWin().webContents, q, { base: TT, log })));
  if (q.kind === 'sound') return (rwQueue = rwQueue.then(() => musica.ttSound(radarWin().webContents, q, { base: TT, log }), () => musica.ttSound(radarWin().webContents, q, { base: TT, log })));
  return (mwQueue = mwQueue.then(() => musicaTop(q), () => musicaTop(q)));
}
// el audio de un sonido: solo se baja de los servidores de TikTok, con la sesión aparte de la app
const musicaAudio = u => musica.audioGet(session.fromPartition('persist:tiktok'), String(u || ''), { log, extra: [process.env.CORTEX_TT_BASE, process.env.CORTEX_CC_BASE].filter(Boolean).map(x => { try { return new URL(x).origin; } catch { return ''; } }) });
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
    // bajar la página como una persona hasta tener bastantes vídeos (o hasta que no salgan más)
    let still = 0;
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

app.on('second-instance', () => {
  try { fs.writeFileSync(PING, String(Date.now())); } catch {}
  try { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } else if (app.isReady()) createWindow(); } catch (e) { log('second-instance: ' + e.message); }
});

app.whenReady().then(() => {
  try { modelos.setup(path.join(app.getPath('userData'), 'modelos'), log); } catch (e) { log('modelos: ' + e.message); }
  if (SECOND) return;
  // permisos: cámara/micro, carpetas, portapapeles… todo permitido (es tu propia app)
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(true));
  session.defaultSession.setPermissionCheckHandler(() => true);
  // lo que Cortex descarga (clips exportados…) va directo a Descargas, sin ventana de «Guardar como»
  session.defaultSession.on('will-download', (e, item) => {
    const dir = app.getPath('downloads'), name = item.getFilename() || 'clip.mp4', ext = path.extname(name), base = name.slice(0, name.length - ext.length);
    let p = path.join(dir, name), n = 1;
    while (fs.existsSync(p)) p = path.join(dir, `${base} (${n++})${ext}`);
    item.setSavePath(p);
  });
  ipcMain.handle('cx:readDatos', () => { try { return fs.readFileSync(path.join(GRAB, 'cortex-datos.json'), 'utf8'); } catch { return null; } });
  ipcMain.handle('cx:info', () => ({ version: app.getVersion(), grabador: !!grab, carpeta: GRAB }));
  // solo abre Descargas o la carpeta del grabador (antes abría cualquier ruta, también un programa)
  ipcMain.handle('cx:openFolder', (e, p) => shell.openPath(p === 'descargas' ? app.getPath('downloads') : GRAB));
  ipcMain.handle('cx:radar', (e, q) => (rwQueue = rwQueue.then(() => radarRun(q || {}), () => radarRun(q || {}))));
  ipcMain.handle('cx:radarShow', (e, u) => { const w = radarWin(); if (u && /^https:\/\/(www\.)?tiktok\.com\//.test(u)) w.loadURL(u); w.webContents.setAudioMuted(false); w.show(); w.focus(); return true; });
  ipcMain.handle('cx:musica', (e, q) => musicaRun(q));
  ipcMain.handle('cx:musicaAudio', (e, u) => musicaAudio(u));
  // enseñar la ventana para que inicies sesión o pases la verificación tú: la del Centro Creativo o la de TikTok
  ipcMain.handle('cx:musicaShow', (e, cual) => {
    if (cual === 'tiktok') { const w = radarWin(); w.webContents.setAudioMuted(false); w.show(); w.focus(); return true; }
    log('música: se enseña la ventana del Centro Creativo'); return musicaShowCC();
  });
  ipcMain.handle('cx:xcom', (e, q) => (xwQueue = xwQueue.then(() => xRun(q), () => xRun(q))));
  // enseñar la ventana de X para que inicies sesión tú (o veas la comunidad): solo abre X
  ipcMain.handle('cx:xShow', (e, u) => { const w = xWin(), c = xcom.xcUrl(u, XB); log('x: se enseña la ventana (' + (c ? 'comunidad' : 'iniciar sesión') + ')'); w.loadURL(c ? c.url : XB + '/i/flow/login').catch(() => {}); w.webContents.setAudioMuted(false); w.show(); w.focus(); return true; });
  createWindow();
  startGrabador();
  setTimeout(checkUpdates, 20000); setInterval(checkUpdates, 30 * 60000);
});

/* ---------- actualizaciones automáticas ----------
   Cada 30 min mira en la web si hay un Cortex o un grabador más nuevos y los deja en la carpeta del grabador.
   Solo cambia a una versión MÁS NUEVA (nunca a una más vieja), comprueba que el archivo llega entero y guarda el anterior como «.anterior».
   Cortex nuevo: se usa al recargar (F5) o al volver a abrir la app. Grabador nuevo: se reinicia solo cuando no está grabando un directo. */
const UPD = process.env.CORTEX_UPDATES || 'https://cortex-production-6b29971d.up.railway.app/app/';
const UPD_TOKEN = process.env.CORTEX_APP_TOKEN || 'cortex-app-7f3c91d2a8';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const buildOf = t => +((/<meta name="cortex-build" content="(\d+)"/.exec(t) || [])[1] || 0);
const grabVerOf = t => +((/GRABADOR_VERSION = (\d+)/.exec(t) || [])[1] || 0);
let pendingGrab = false;
function recordingNow() {
  try {
    const d = path.join(GRAB, 'directos');
    for (const x of fs.readdirSync(d)) {
      try { const st = JSON.parse(fs.readFileSync(path.join(d, x, 'status.json'), 'utf8')); if (st.live && Date.now() / 1000 - st.updated < 90) return true; } catch {}
    }
  } catch {}
  return false;
}
async function getUpd(name) {
  const r = await fetch(UPD + name, { headers: { 'x-cortex-app': UPD_TOKEN }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(name + ' ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}
function replaceFile(p, buf) {
  const tmp = p + '.nuevo'; fs.writeFileSync(tmp, buf);
  try { if (fs.existsSync(p)) fs.copyFileSync(p, p + '.anterior'); } catch {}
  fs.renameSync(tmp, p);
}
async function checkUpdates() {
  if (process.platform !== 'win32' && !process.env.CORTEX_UPDATES) return;
  try {
    if (pendingGrab && grab && !recordingNow()) { pendingGrab = false; log('reinicio el grabador para usar la versión nueva'); stopGrabador(); setTimeout(startGrabador, 3000); }
    const v = JSON.parse((await getUpd('version.json')).toString('utf8'));
    // Cortex
    const hp = path.join(GRAB, 'Cortex.html'); let cur = ''; try { cur = fs.readFileSync(hp, 'utf8'); } catch {}
    if (v.html && v.html.build > buildOf(cur)) {
      const b = await getUpd('Cortex.html'), t = b.toString('utf8');
      if (sha(b) !== v.html.sha256 || buildOf(t) !== v.html.build || !t.includes('</html>')) throw new Error('Cortex nuevo llegó incompleto');
      replaceFile(hp, b); log('Cortex actualizado a', v.html.build);
      if (win) win.webContents.send('cx:update', { que: 'cortex', build: v.html.build });
    }
    // grabador
    const gp = path.join(GRAB, 'cortex_grabador.py'); let gcur = ''; try { gcur = fs.readFileSync(gp, 'utf8'); } catch {}
    if (v.grabador && v.grabador.version > grabVerOf(gcur)) {
      const b = await getUpd('cortex_grabador.py'), t = b.toString('utf8');
      if (sha(b) !== v.grabador.sha256 || grabVerOf(t) !== v.grabador.version) throw new Error('grabador nuevo llegó incompleto');
      replaceFile(gp, b); log('grabador actualizado a la versión', v.grabador.version);
      if (grab) { if (recordingNow()) pendingGrab = true; else { stopGrabador(); setTimeout(startGrabador, 3000); } }
    }
  } catch (e) { log('actualización: ' + (e.message || e)); }
}

app.on('before-quit', () => { quitting = true; stopGrabador(); });
app.on('window-all-closed', () => { if (!SECOND) app.quit(); });
