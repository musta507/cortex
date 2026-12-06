// Cortex para Windows (la app de los clientes).
// - Abre el Cortex del servidor: primero la pantalla para entrar y, después, Cortex con tu cuenta, tus límites y la IA del servidor.
//   Como la página viene del servidor, las mejoras llegan solas, sin reinstalar.
// - Trae dentro el grabador con su Python: lo arranca escondido en una carpeta fija, lo reinicia si se cae y lo para al salir.
// - Cerrada: sin menú ni herramientas de desarrollador, una sola ventana, y los enlaces de fuera se abren en tu navegador.
const { app, BrowserWindow, session, ipcMain, shell, Menu } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');

const DIR_URL = (process.env.CORTEX_URL || 'https://cortex-production-6b29971d.up.railway.app/').replace(/\/*$/, '/');
const ORIGEN = new URL(DIR_URL).origin;
// los datos de esta app van aparte de los de la app personal (que también se llama Cortex)
app.setPath('userData', process.env.CORTEX_DATOS || path.join(app.getPath('appData'), 'Cortex App'));
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const GRAB = process.env.CORTEX_GRABADOR || path.join(LOCAL, 'Cortex', 'Grabador');
const RECURSOS = app.isPackaged ? process.resourcesPath : path.join(__dirname, 'recursos');
const PYTHON = process.env.CORTEX_PYTHON || path.join(RECURSOS, 'python', 'python.exe');
const LOG = path.join(app.getPath('userData'), 'cortex-app.log');
try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); if (fs.statSync(LOG).size > 2 * 1024 * 1024) fs.renameSync(LOG, LOG.replace(/\.log$/, '.old.log')); } catch {}
const log = (...a) => { try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {} };

const modelos = require('./modelos'); modelos.registerScheme();   // los modelos de IA se guardan en el disco para siempre

// tarjeta gráfica para todo lo de vídeo (también HEVC) y sin frenar lo que está en segundo plano
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCEncoderSupport,PlatformHEVCDecoderSupport,MediaFoundationD3D11VideoCapture,FileSystemAccessPersistentPermissions');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// en ordenadores con dos gráficas se pide la potente; si así la app no arranca bien dos veces seguidas, se deja de pedir sola
const GPUF = path.join(app.getPath('userData'), 'grafica.json');
let gpuState = {}; try { gpuState = JSON.parse(fs.readFileSync(GPUF, 'utf8')) || {}; } catch {}
const gpuSave = o => { try { fs.writeFileSync(GPUF, JSON.stringify(o)); } catch {} };
const gpuOff = (gpuState.fallos || 0) >= 2;
let gpuCrashes = 0;

// una sola Cortex a la vez: si ya hay una abierta, se trae delante y esta se cierra
const PRIMERA = app.requestSingleInstanceLock();
if (!PRIMERA) app.quit();
else {
  if (!gpuOff) { app.commandLine.appendSwitch('force_high_performance_gpu'); gpuSave({ fallos: (gpuState.fallos || 0) + 1 }); }
  app.on('child-process-gone', (e, d) => { if (d && d.type === 'GPU') { gpuCrashes++; log('la gráfica se cayó:', d.reason, d.exitCode); } });
  arrancar();
}

function arrancar() {
  let win = null, saliendo = false, tReintento = null;
  const grab = require('./grabador').crear({ dir: GRAB, python: PYTHON, incluido: process.env.CORTEX_GRABADOR_INCLUIDO || path.join(RECURSOS, 'grabador', 'cortex_grabador.py'), log, ponerAlDia: process.platform === 'win32' && !process.env.CORTEX_PYTHON });
  const radar = require('./radar').crear({ log, principal: () => win, saliendo: () => saliendo });
  const delServidor = u => { try { return new URL(u).origin === ORIGEN; } catch { return false; } };
  const esLocal = u => { try { const x = new URL(u); return x.protocol === 'file:' && path.normalize(decodeURIComponent(x.pathname)).endsWith('sin-conexion.html'); } catch { return false; } };
  const fuera = u => { if (/^https?:\/\//i.test(u)) shell.openExternal(u).catch(() => {}); };
  const cargar = () => { if (win && !win.isDestroyed()) win.loadURL(DIR_URL).catch(() => {}); };

  function ventana() {
    win = new BrowserWindow({
      width: 1600, height: 960, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#0A0A0D', title: 'Cortex',
      icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: false },
    });
    win.removeMenu();
    win.once('ready-to-show', () => { if (!process.env.CORTEX_PRUEBA) win.maximize(); win.show(); });
    win.on('closed', () => { win = null; saliendo = true; radar.cerrar(); app.quit(); });
    const wc = win.webContents;
    // solo se navega dentro del Cortex del servidor; cualquier otro enlace se abre en el navegador del ordenador
    wc.setWindowOpenHandler(({ url }) => { fuera(url); return { action: 'deny' }; });
    const frena = (e, url) => { if (!delServidor(url) && !esLocal(url)) { e.preventDefault(); fuera(url); } };
    wc.on('will-navigate', frena); wc.on('will-redirect', frena);
    wc.on('will-attach-webview', e => e.preventDefault());
    // sin herramientas de desarrollador: ni con el teclado ni de ninguna otra forma. F5 recarga.
    wc.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown') return;
      const k = String(i.key || '').toLowerCase(), ctl = i.control || i.meta;
      if (k === 'f12' || (ctl && i.shift && (k === 'i' || k === 'j' || k === 'c')) || (ctl && k === 'u')) { e.preventDefault(); return; }
      if (k === 'f5') { e.preventDefault(); if (delServidor(wc.getURL())) (i.control ? wc.reloadIgnoringCache() : wc.reload()); else cargar(); }
    });
    wc.on('devtools-opened', () => { try { wc.closeDevTools(); } catch {} });
    // sin conexión (o el servidor caído): pantalla propia que reintenta sola
    wc.on('did-fail-load', (e, code, desc, url, principal) => {
      if (!principal || code === -3) return;   // (-3: carga cancelada por otra)
      log('no carga', url, code, desc);
      if (!esLocal(url)) win.loadFile(path.join(__dirname, 'sin-conexion.html')).catch(() => {});
      clearTimeout(tReintento); tReintento = setTimeout(() => { if (win && !win.isDestroyed() && esLocal(wc.getURL())) cargar(); }, 15000);
    });
    wc.on('render-process-gone', (e, d) => { log('la página se cayó:', d.reason); if (!saliendo && d.reason !== 'clean-exit') setTimeout(cargar, 800); });
    wc.once('did-finish-load', () => setTimeout(async () => {
      try { if (!gpuOff) gpuSave({ fallos: gpuCrashes ? 2 : 0 }); const g = await app.getGPUInfo('basic'); log('gráfica:', JSON.stringify((g.gpuDevice || []).map(d => ({ fabricante: '0x' + (d.vendorId || 0).toString(16), activa: !!d.active }))), '· potente pedida:', !gpuOff); } catch {}
    }, 7000));
    wc.on('console-message', (e, level, message) => { try { if (typeof message === 'string' && /^\[(tiempos|exportar)\]/.test(message)) log(message.slice(0, 2500)); } catch {} });
    cargar();
  }

  // la app le entrega a la página la carpeta del grabador «soltándola» encima, como si la arrastrara el usuario: así la página
  // la tiene sin abrir ninguna ventana para elegirla. La página la espera (ver «cxAppDir» en la página).
  async function darCarpeta() {
    if (!win || win.isDestroyed()) return { ok: false, error: 'sin ventana' };
    const wc = win.webContents, dbg = wc.debugger; let mia = false; const [w, h] = win.getContentSize();
    try {
      fs.mkdirSync(GRAB, { recursive: true });
      if (!dbg.isAttached()) { dbg.attach('1.3'); mia = true; }
      const data = { items: [], files: [GRAB], dragOperationsMask: 1 }, x = Math.round(w / 2), y = Math.round(h / 2);
      // (con la ventana aún sin enseñar, «soltar» no llega nunca: se espera a que esté a la vista, y nada se queda esperando para siempre)
      for (let i = 0; i < 40 && !win.isVisible(); i++) await new Promise(r => setTimeout(r, 100));
      if (!win.isVisible()) return { ok: false, error: 'la ventana aún no está a la vista' };
      for (const type of ['dragEnter', 'dragOver', 'drop']) {
        const ok = await Promise.race([dbg.sendCommand('Input.dispatchDragEvent', { type, x, y, data }).then(() => true), new Promise(r => setTimeout(() => r(false), 3000))]);
        if (!ok) { log('carpeta: «' + type + '» no ha llegado a la página'); return { ok: false, error: 'la página no ha recibido la carpeta' }; }
      }
      return { ok: true, nombre: path.basename(GRAB) };
    } catch (e) { log('carpeta: ' + e.message); return { ok: false, error: e.message }; }
    finally { if (mia) { try { dbg.detach(); } catch {} } }
  }

  app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.on('web-contents-created', (e, c) => { c.on('will-attach-webview', ev => ev.preventDefault()); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    try { modelos.setup(path.join(app.getPath('userData'), 'modelos'), log); } catch (e) { log('modelos: ' + e.message); }
    const ses = session.defaultSession;
    // la app se presenta al servidor: «CortexApp/versión»
    ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?cortex[\w-]*\/\S+/ig, '') + ' CortexApp/' + app.getVersion());
    // permisos (carpeta del grabador, portapapeles, pantalla completa…): solo para el Cortex del servidor
    ses.setPermissionRequestHandler((wc, perm, cb, d) => cb(delServidor((d && d.requestingUrl) || (wc && wc.getURL()) || '')));
    ses.setPermissionCheckHandler((wc, perm, origin) => delServidor(origin || (wc && wc.getURL()) || ''));
    // La carpeta del grabador está dentro de los datos de programa del usuario, una zona que el navegador no deja tocar a las páginas.
    // Aquí se permite SOLO esa carpeta y solo al Cortex del servidor; cualquier otra carpeta protegida se sigue negando.
    ses.on('file-system-access-restricted', (e, d, cb) => {
      const p = path.resolve(String((d && d.path) || '')), g = path.resolve(GRAB), min = s => (process.platform === 'win32' ? s.toLowerCase() : s), igual = min(p) === min(g) || min(p).startsWith(min(g) + path.sep);
      const ok = igual && delServidor((d && d.origin) || '');
      log('carpeta protegida', ok ? 'permitida' : 'NEGADA', p, (d && d.origin) || '');
      cb(ok ? 'allow' : 'deny');
    });
    // lo que Cortex descarga (clips exportados…) va directo a Descargas, sin ventana de «Guardar como»
    ses.on('will-download', (e, item) => {
      const dir = app.getPath('downloads'), name = path.basename(item.getFilename() || 'clip.mp4'), ext = path.extname(name), base = name.slice(0, name.length - ext.length);
      let p = path.join(dir, name), n = 1;
      while (fs.existsSync(p)) p = path.join(dir, `${base} (${n++})${ext}`);
      item.setSavePath(p);
    });
    // solo la página del servidor puede pedirle cosas a la app
    const pide = (canal, fn, local) => ipcMain.handle(canal, (e, a) => {
      const u = (e.senderFrame && e.senderFrame.url) || '';
      if (!(delServidor(u) || (local && esLocal(u))) || (e.senderFrame && e.senderFrame.parent)) { log('petición rechazada', canal, u.slice(0, 80)); return null; }
      return fn(a);
    });
    pide('cx:info', () => ({ version: app.getVersion(), grabador: grab.activo(), versionGrabador: grab.version(), carpeta: GRAB, cliente: true }));
    pide('cx:openFolder', p => shell.openPath(p === 'descargas' ? app.getPath('downloads') : GRAB));
    pide('cx:carpeta', darCarpeta);
    pide('cx:permiso', () => win.webContents.executeJavaScript('window.cxCarpetaPermiso ? window.cxCarpetaPermiso() : "sin página"', true).catch(e => 'error: ' + e.message));
    pide('cx:reintentar', () => { cargar(); return true; }, true);
    pide('cx:radar', q => radar.radar(q));
    pide('cx:radarShow', u => radar.radarShow(u));
    pide('cx:xcom', q => radar.xcom(q));
    pide('cx:xShow', u => radar.xShow(u));
    log('Cortex', app.getVersion(), '·', DIR_URL, '· grabador en', GRAB);
    ventana();
    grab.iniciar().catch(e => log('grabador: ' + e.message));
  });
  app.on('before-quit', () => { saliendo = true; grab.parar(); });
  app.on('window-all-closed', () => app.quit());
  process.on('exit', () => { try { grab.parar(); } catch {} });
}
