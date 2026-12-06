// La app de clientes entera, sin Windows: el servidor de verdad (en este ordenador), la página de verdad y el grabador de verdad
// (con el python3 del sistema en vez del Python de Windows que va dentro del instalador).
// Se lanza con: xvfb-run -a node_modules/.bin/electron --no-sandbox test/cliente-harness.js
const electron = require('electron'), { app, BrowserWindow, Menu, shell, session } = electron;
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), { spawn, spawnSync } = require('child_process');
const AQUI = path.join(__dirname, '..');
const CORTEX = [path.join(AQUI, '..'), path.join(AQUI, '..', 'cortex')].find(p => fs.existsSync(path.join(p, 'server.js')) && fs.existsSync(path.join(p, 'cuentas.js')));
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-cliente-')), GRAB = path.join(T, 'Grabador con espacios'), DATOS = path.join(T, 'datos'), LOG = path.join(DATOS, 'cortex-app.log');
const wait = ms => new Promise(r => setTimeout(r, ms));
const hasta = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await wait(150); } return false; };
let bad = 0; const check = (name, ok, extra) => { console.log((ok ? '  ✔ ' : '  ✘ ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if (!ok) bad++; };
const viva = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const pids = () => { try { return [...fs.readFileSync(LOG, 'utf8').matchAll(/grabador arrancado \(versión \d+\), pid (\d+)/g)].map(m => +m[1]); } catch { return []; } };
const PORT = 4300 + Math.floor(Math.random() * 200), U = 'http://localhost:' + PORT;
const abiertos = []; shell.openExternal = async u => { abiertos.push(u); };   // los enlaces de fuera no se abren de verdad en la prueba

console.log('App de clientes');
if (!CORTEX) { console.log('  ✘ no encuentro la carpeta de Cortex (server.js)'); app.exit(1); }
// Antes de que arranque la app (tiene que cargarse antes de que Electron esté listo): el servidor de verdad, con un clipper de prueba
// y una IA de mentira. Se prepara esperando aquí mismo, para que cuando la app abra su ventana el servidor ya conteste.
const ENV = { ...process.env, DATA_DIR: path.join(T, 'servidor'), PORT: String(PORT), GEMINI_KEY: 'x', GEMINI_URL: 'http://127.0.0.1:9', YTDLP: 'true', ELEVENLABS_KEY: '', WEB_ABIERTA: '' };
spawnSync('node', ['-e', `require(${JSON.stringify(path.join(CORTEX, 'cuentas'))}).addUser('prueba', 'clave1234').then(() => setTimeout(() => process.exit(0), 700))`], { env: ENV });
const srv = spawn('node', [path.join(CORTEX, 'server.js')], { env: ENV, stdio: 'ignore' });
spawnSync('node', ['-e', `(async () => { for (let i = 0; i < 80; i++) { try { if ((await fetch(${JSON.stringify(U)} + '/healthz')).ok) process.exit(0); } catch {} await new Promise(r => setTimeout(r, 150)); } process.exit(1); })()`]);
let fin = false;
const salir = () => { if (fin) return; fin = true; try { srv.kill(); } catch {} for (const p of pids()) { try { process.kill(p, 'SIGKILL'); } catch {} } console.log(bad ? `  ✘ ${bad} mal` : '  todo bien'); try { fs.rmSync(T, { recursive: true, force: true }); } catch {} app.exit(bad ? 1 : 0); };
setTimeout(() => { check('la prueba termina a tiempo', false); salir(); }, 170000);
Object.assign(process.env, { CORTEX_URL: U + '/', CORTEX_GRABADOR: GRAB, CORTEX_DATOS: DATOS, CORTEX_PYTHON: spawnSync('which', ['python3']).stdout.toString().trim() || 'python3', CORTEX_PRUEBA: '1',
  CORTEX_GRABADOR_INCLUIDO: path.join(CORTEX, 'app-files', 'cortex_grabador.py') });   // (en el instalador va en «resources/grabador»)
const segundas = []; app.on('second-instance', () => segundas.push(Date.now()));
require(path.join(AQUI, 'main.js'));

(async () => {
  await app.whenReady();
  await hasta(() => BrowserWindow.getAllWindows().length > 0);
  const win = BrowserWindow.getAllWindows()[0], wc = win.webContents, js = (c, g) => wc.executeJavaScript(c, !!g);
  try {
    // ---------- se abre en el servidor y se presenta como la app ----------
    await hasta(() => js('document.title').then(t => /Entrar/.test(t)));
    const ua = await js('navigator.userAgent');
    check('se presenta al servidor como «CortexApp/versión» (y no como Electron)', /CortexApp\/\d+\.\d+\.\d+/.test(ua) && !/Electron\//.test(ua), ua);
    check('al abrir sale la pantalla para entrar del servidor', /Entrar/.test(await js('document.title')) && wc.getURL().startsWith(U), wc.getURL());
    const nav = await (await fetch(U + '/', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36' } })).text();
    check('…mientras que a un navegador normal el servidor le enseña la descarga', /Descarga Cortex para Windows/.test(nav) && !/cortex-build/.test(nav));
    await js(`document.getElementById('p').value = 'clave1234'; document.querySelector('form').submit()`);
    check('tras entrar, se ve Cortex (la versión web, del servidor)', await hasta(() => js(`!!document.querySelector('meta[name="cortex-build"]') && typeof getLiveDir === 'function'`)), wc.getURL());
    check('la página sabe que está en la app de clientes', await js('!!(window.cortexApp && cortexApp.isApp && cortexApp.cliente) && CX_CLIENTE === true && CORTEX_PROXY === true'));
    const info = await js('cortexApp.info()');
    check('la app le dice su versión y la carpeta del grabador', info && info.cliente && info.carpeta === GRAB && /^\d+\.\d+\.\d+$/.test(info.version), info);

    // ---------- cerrada: sin menú, sin herramientas de desarrollador ----------
    check('sin menú', Menu.getApplicationMenu() === null);
    wc.openDevTools(); await wait(600);
    check('las herramientas de desarrollador no se abren', !wc.isDevToolsOpened());
    for (const k of [{ keyCode: 'F12' }, { keyCode: 'I', modifiers: ['control', 'shift'] }, { keyCode: 'J', modifiers: ['control', 'shift'] }]) { wc.sendInputEvent({ type: 'keyDown', ...k }); wc.sendInputEvent({ type: 'keyUp', ...k }); }
    await wait(500);
    check('…tampoco con F12 ni Ctrl+Mayús+I', !wc.isDevToolsOpened());

    // ---------- los enlaces de fuera se abren en el navegador del ordenador ----------
    const antes = wc.getURL();
    await js(`window.open('https://example.com/fuera')`, true); await wait(400);
    check('un enlace que abre ventana nueva va al navegador y no crea ventanas', abiertos.includes('https://example.com/fuera') && BrowserWindow.getAllWindows().length === 1, abiertos);
    await js(`location.href = 'https://example.org/otra'`); await wait(700);
    check('navegar a otra web tampoco: Cortex sigue en su sitio', abiertos.includes('https://example.org/otra') && wc.getURL() === antes, wc.getURL());
    await js(`window.open('file:///etc/passwd'); window.open('javascript:alert(1)')`, true).catch(() => {}); await wait(300);
    check('lo que no es una web (archivos del ordenador…) no se abre', abiertos.length === 2 && BrowserWindow.getAllWindows().length === 1, abiertos);

    // ---------- el grabador va dentro: arranca solo en su carpeta ----------
    check('el grabador arranca solo, escondido, en la carpeta fija', await hasta(() => pids().length >= 1 && viva(pids()[0])) && fs.existsSync(path.join(GRAB, 'cortex_grabador.py')), { pids: pids(), log: fs.existsSync(LOG) && fs.readFileSync(LOG, 'utf8').slice(-400) });
    check('…y da señales de vida', await hasta(() => { const v = JSON.parse(fs.readFileSync(path.join(GRAB, 'kick', 'vivo.json'), 'utf8')); return Date.now() / 1000 - v.t < 15; }, 30000), fs.existsSync(path.join(GRAB, 'grabador-app.log')) && fs.readFileSync(path.join(GRAB, 'grabador-app.log'), 'utf8').slice(-500));

    // ---------- la página tiene la carpeta sin elegir nada ----------
    await js(`window.__pide = 0; { const s = window.showDirectoryPicker; window.showDirectoryPicker = function () { window.__pide++; return s.apply(this, arguments); }; } 0`);
    const dir = await js(`(async () => { const d = await getLiveDir(false); return d ? { name: d.name, kind: d.kind, perm: await d.queryPermission({ mode: 'readwrite' }) } : { why: liveDiag.slice(-4) }; })()`);
    check('la página recibe la carpeta del grabador sin abrir ningún selector', dir && dir.kind === 'directory' && dir.name === path.basename(GRAB) && dir.perm === 'granted' && (await js('window.__pide')) === 0, dir);
    await js(`(async () => { const d = await getLiveDir(false); await wfile(d, 'prueba-app.txt', 'hola'); })()`);
    check('…y puede escribir en ella', fs.existsSync(path.join(GRAB, 'prueba-app.txt')) && fs.readFileSync(path.join(GRAB, 'prueba-app.txt'), 'utf8') === 'hola');
    check('«Elegir la carpeta» tampoco abre el selector: devuelve la de la app', (await js(`pickLiveDir(true).then(d => d && d.name)`, true)) === path.basename(GRAB) && (await js('window.__pide')) === 0);
    check('la página deja en la carpeta la configuración del directo', await hasta(() => fs.existsSync(path.join(GRAB, 'cortex-live.json')) || fs.readdirSync(GRAB).some(n => /\.json$/.test(n))), fs.readdirSync(GRAB));
    check('no se baja el Python desde la web (la app ya lo trae)', !fs.readdirSync(GRAB).some(n => /^python-windows/.test(n)), fs.readdirSync(GRAB));
    const vivo = await js(`ksAsk({ kind: 'nada' }, 300).then(r => r.err || 'ok')`);
    check('la página habla con el grabador de la app', vivo !== 'dir' && vivo !== 'grab', vivo);
    // «En directo»: sin la guía de la web
    await js(`(() => { const b = [...document.querySelectorAll('[data-sec], [data-go], button, a')].find(x => x.dataset && (x.dataset.go === 'directo' || x.dataset.sec === 'directo') && !x.classList.contains('hsec')); if (b) b.click(); const s = document.querySelector('.hsec[data-sec="directo"]'); if (s && s.hidden) { document.querySelectorAll('.hsec').forEach(x => x.hidden = true); s.hidden = false; } })()`, true);
    await js('lsWebSync()'); await wait(2600);
    const guia = await js(`({ sec: !document.querySelector('.hsec[data-sec="directo"]').hidden, web: document.getElementById('lsWeb').hidden, no: document.getElementById('lsWebNo').hidden, ls: document.getElementById('ls').hidden, txt: document.querySelector('.hsec[data-sec="directo"]').innerText.slice(0, 300) })`);
    check('en «En directo» no sale la guía «Para clipear en directo desde la web»', guia.sec && guia.web && guia.no && !guia.ls && !/desde la web|Elegir la carpeta|Grabador Cortex\.bat/.test(guia.txt), guia);

    // ---------- si el grabador se cae, vuelve ----------
    const p1 = pids()[pids().length - 1]; process.kill(p1, 'SIGKILL');
    check('si el grabador se cae, la app lo vuelve a arrancar', await hasta(() => { const p = pids(); return p[p.length - 1] !== p1 && viva(p[p.length - 1]); }, 20000), pids());

    // ---------- recargar no pierde la carpeta ni vuelve a pedirla ----------
    wc.reload(); await hasta(() => js(`typeof getLiveDir === 'function' && document.readyState === 'complete'`)); await wait(800);
    const dir2 = await js(`(async () => { const d = await getLiveDir(false); return d ? d.name + ':' + await d.queryPermission({ mode: 'readwrite' }) : String(liveDiag.slice(-3)); })()`);
    check('al recargar, la carpeta sigue puesta sin preguntar', dir2 === path.basename(GRAB) + ':granted', dir2);

    // ---------- una sola Cortex ----------
    const otra = spawn(process.execPath, ['--no-sandbox', path.join(AQUI, 'main.js')], { env: process.env, stdio: 'ignore' });
    const cod = await new Promise(r => { const t = setTimeout(() => { try { otra.kill('SIGKILL'); } catch {} r('sigue abierta'); }, 15000); otra.on('exit', c => { clearTimeout(t); r(c); }); });
    await wait(300);
    check('una segunda Cortex se cierra sola y avisa a la primera', cod === 0 && segundas.length === 1 && BrowserWindow.getAllWindows().length === 1, { cod, segundas: segundas.length });

    // ---------- sin conexión ----------
    srv.kill(); await wait(400);
    wc.reload();
    check('sin conexión sale la pantalla propia «No hay conexión»', await hasta(() => js('document.title + "|" + document.body.innerText').then(t => /No hay conexión con Cortex/.test(t)), 12000), wc.getURL());
    check('…y desde ahí no se le puede pedir a la app más que reintentar', (await js('cortexApp.info()')) === null && (await js('cortexApp.carpeta()')) === null);

    // ---------- al salir, el grabador se para ----------
    const p2 = pids()[pids().length - 1];
    app.once('will-quit', async e => {
      e.preventDefault();
      check('al cerrar Cortex, el grabador se para', await hasta(() => !viva(p2), 8000), p2);
      salir();
    });
    win.close();
  } catch (e) { check('la prueba no revienta', false, String(e && e.stack || e)); salir(); }
})();
