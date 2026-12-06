// El grabador dentro de la app: lo arranca escondido (sin ventana negra) con el Python que trae la app, en una carpeta fija del
// usuario; lo vuelve a arrancar si se cae; lo cambia por la versión nueva cuando la página deja una; y lo para al salir.
// No depende de Electron: así se puede probar solo (test/grabador.test.js).
const path = require('path'), fs = require('fs'), { spawn, execFile } = require('child_process');

const verOf = t => +((/GRABADOR_VERSION = (\d+)/.exec(t || '') || [])[1] || 0);
const read = p => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };

/* o = { dir: carpeta del grabador, python: python.exe de la app, incluido: cortex_grabador.py que trae la app,
         log, espera: ms entre reintentos (pruebas), ponerAlDia: si se actualiza lo que lee Kick/TikTok antes de arrancar } */
function crear(o) {
  const log = o.log || (() => {}), script = path.join(o.dir, 'cortex_grabador.py');
  let proc = null, parado = true, fallos = 0, version = 0, tReinicio = null, tVigia = null, arrancando = false, arranques = 0;

  // el grabador de la carpeta: el que dejó la página (el más nuevo) o, si no hay o es más viejo, el que trae la app
  function poner() {
    fs.mkdirSync(o.dir, { recursive: true });
    const mio = read(o.incluido), suyo = read(script);
    if (mio && verOf(mio) > verOf(suyo)) { fs.writeFileSync(script, mio); log('grabador: pongo el que trae la app (versión ' + verOf(mio) + ')'); }
    return verOf(read(script));
  }
  function grabando() {
    try {
      const d = path.join(o.dir, 'directos');
      for (const x of fs.readdirSync(d)) { try { const st = JSON.parse(fs.readFileSync(path.join(d, x, 'status.json'), 'utf8')); if (st.live && Date.now() / 1000 - st.updated < 90) return true; } catch {} }
    } catch {}
    return false;
  }
  function rotar(p) { try { if (fs.statSync(p).size > 2 * 1024 * 1024) fs.renameSync(p, p.replace(/\.log$/, '.old.log')); } catch {} }
  const entorno = () => { const e = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', PYTHONNOUSERSITE: '1' }; delete e.PYTHONHOME; delete e.PYTHONPATH; return e; };

  // una vez al día, antes de arrancar: al día lo que lee Kick, Twitch y TikTok (cambian a menudo). Si no hay internet o tarda, se sigue sin ello.
  function alDia() {
    return new Promise(done => {
      const marca = path.join(o.dir, '.al-dia');
      try { if (!o.ponerAlDia || Date.now() - fs.statSync(marca).mtimeMs < 24 * 3600e3) return done(false); } catch { if (!o.ponerAlDia) return done(false); }
      let p, t;
      const fin = ok => { clearTimeout(t); if (ok) { try { fs.writeFileSync(marca, new Date().toISOString()); } catch {} } done(ok); };
      try {
        p = spawn(o.python, ['-m', 'pip', 'install', '--upgrade', '--quiet', '--disable-pip-version-check', '--no-warn-script-location', 'streamlink', 'curl_cffi', 'yt-dlp[default,curl-cffi]'], { cwd: o.dir, windowsHide: true, stdio: 'ignore', env: entorno() });
      } catch (e) { log('grabador: no se pudo poner al día: ' + e.message); return done(false); }
      t = setTimeout(() => { log('grabador: ponerse al día tarda demasiado, sigo sin ello'); try { p.kill(); } catch {} }, o.alDiaMax || 120000);
      p.on('error', e => { log('grabador: no se pudo poner al día: ' + e.message); fin(false); });
      p.on('exit', c => { log('grabador: puesto al día (' + c + ')'); fin(c === 0); });
    });
  }

  async function arrancar() {
    if (proc || arrancando) return false;
    parado = false; arrancando = true;
    try {
      if (!fs.existsSync(o.python)) { log('grabador: falta el Python de la app en ' + o.python); return false; }
      version = poner();
      if (!version) { log('grabador: no hay cortex_grabador.py'); return false; }
      await alDia();
      if (parado || proc) return false;
      rotar(path.join(o.dir, 'grabador-app.log'));
      const out = fs.openSync(path.join(o.dir, 'grabador-app.log'), 'a');
      const p = spawn(o.python, ['-u', script], { cwd: o.dir, windowsHide: true, stdio: ['ignore', out, out], env: entorno() });
      try { fs.closeSync(out); } catch {}
      proc = p; arranques++; const t0 = Date.now();
      log('grabador arrancado (versión ' + version + '), pid ' + p.pid);
      p.on('error', e => { log('grabador: no arranca: ' + e.message); if (proc === p) { proc = null; caido(1); } });
      p.on('exit', code => {
        if (proc !== p) return; proc = null; log('grabador terminó (' + code + ')');
        if (Date.now() - t0 > 60000) fallos = 0;   // si aguantó un rato, el siguiente reintento vuelve a ser rápido
        caido(code);
      });
      return true;
    } finally { arrancando = false; }
  }
  // se cayó: se vuelve a arrancar, cada vez con un poco más de espera (3 s, 6 s… hasta 1 min).
  // Si se cerró él solo sin fallo (código 0) es porque se abrió otro grabador en el ordenador: no se pelea con él, se mira más tarde.
  function caido(code) {
    if (parado) return;
    const espera = code === 0 ? (o.esperaOtro || 60000) : Math.min(60000, (o.espera || 3000) * Math.pow(2, Math.min(fallos++, 5)));
    clearTimeout(tReinicio); tReinicio = setTimeout(() => { if (!parado && !proc) arrancar(); }, espera);
  }
  function matar() {
    const p = proc; proc = null; if (!p) return;
    try { if (process.platform === 'win32') execFile('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }, () => {}); else p.kill('SIGKILL'); } catch {}
  }
  function parar() { parado = true; clearTimeout(tReinicio); clearInterval(tVigia); tVigia = null; matar(); }
  // la página deja en la carpeta el grabador nuevo cuando lo hay: se cambia a él en cuanto no se está grabando un directo
  function vigilar() {
    if (parado || !proc) return;
    const v = verOf(read(script));
    if (v > version && !grabando()) { log('grabador: hay versión nueva (' + v + '), lo reinicio'); matar(); clearTimeout(tReinicio); tReinicio = setTimeout(() => { if (!parado && !proc) arrancar(); }, o.espera || 3000); }
  }
  function iniciar() { if (!tVigia) tVigia = setInterval(vigilar, o.vigia || 60000); return arrancar(); }
  return { iniciar, parar, vigilar, activo: () => !!proc, pid: () => (proc ? proc.pid : 0), version: () => version, arranques: () => arranques, grabando };
}
module.exports = { crear, verOf };
