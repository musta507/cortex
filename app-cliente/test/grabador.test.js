// El grabador dentro de la app, sin Electron ni Python: un «python» de mentira que apunta cada arranque.
// Se lanza con: node test/grabador.test.js
const fs = require('fs'), path = require('path'), os = require('os');
const { crear, verOf } = require('../grabador');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-grab-')), DIR = path.join(T, 'Grabador'), INC = path.join(T, 'incluido.py'), PY = path.join(T, 'python');
const wait = ms => new Promise(r => setTimeout(r, ms));
const hasta = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await wait(50); } return false; };
let bad = 0; const check = (name, ok, extra) => { console.log((ok ? '  ✔ ' : '  ✘ ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if (!ok) bad++; };
const viva = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
// «python -u cortex_grabador.py»: apunta el arranque; si en la carpeta hay «falla», se cae; si no, se queda abierto
fs.writeFileSync(PY, '#!/bin/sh\nd="$(dirname "$2")"\necho "$$" >> "$d/arranques.txt"\nif [ "$1" = "-m" ]; then echo pip >> "$(pwd)/pip.txt"; exit 0; fi\nif [ -f "$d/falla" ]; then exit 3; fi\nif [ -f "$d/sale-bien" ]; then exit 0; fi\nexec sleep 600\n', { mode: 0o755 });
const arr = () => { try { return fs.readFileSync(path.join(DIR, 'arranques.txt'), 'utf8').trim().split('\n').filter(Boolean).length; } catch { return 0; } };
(async () => {
  console.log('Grabador dentro de la app');
  const logs = [], log = (...a) => logs.push(a.join(' '));
  fs.writeFileSync(INC, '# grabador\nGRABADOR_VERSION = 41\n');
  check('lee la versión del grabador', verOf('x\nGRABADOR_VERSION = 41   # nota') === 41 && verOf('') === 0);
  // sin Python no arranca (y lo dice), pero no revienta
  const sin = crear({ dir: DIR, python: path.join(T, 'no-existe'), incluido: INC, log });
  check('sin el Python de la app no arranca y lo apunta', (await sin.iniciar()) === false && !sin.activo() && logs.some(l => /falta el Python/.test(l))); sin.parar();

  const g = crear({ dir: DIR, python: PY, incluido: INC, log, espera: 150, esperaOtro: 700, vigia: 100 });
  check('arranca', (await g.iniciar()) === true && g.activo() && g.version() === 41, logs.slice(-3));
  check('crea la carpeta y deja en ella el grabador que trae la app', verOf(fs.readFileSync(path.join(DIR, 'cortex_grabador.py'), 'utf8')) === 41);
  check('guarda lo que dice el grabador en «grabador-app.log»', fs.existsSync(path.join(DIR, 'grabador-app.log')));
  await hasta(() => arr() === 1);
  // se cae → vuelve a arrancar solo
  const p1 = g.pid(); process.kill(p1, 'SIGKILL');
  check('si se cae, vuelve a arrancar solo', await hasta(() => g.activo() && g.pid() !== p1) && await hasta(() => arr() === 2), { arr: arr() });
  // falla una y otra vez → sigue intentándolo, cada vez con más espera (no en bucle a lo loco)
  fs.writeFileSync(path.join(DIR, 'falla'), '1'); process.kill(g.pid(), 'SIGKILL');
  await wait(2600); const n1 = arr();   // esperas de 0,3 s, 0,6 s, 1,2 s…: en 2,6 s caben 3 o 4 intentos, no cientos
  check('si falla al arrancar, lo reintenta espaciando los intentos', n1 >= 4 && n1 <= 6, n1);
  fs.unlinkSync(path.join(DIR, 'falla'));
  check('…y en cuanto puede, se queda arrancado', await hasta(() => g.activo() && viva(g.pid()), 8000));
  await wait(300);
  // la página deja una versión más nueva en la carpeta → se cambia a ella
  const p2 = g.pid(), n2 = arr();
  fs.mkdirSync(path.join(DIR, 'directos', 'canal'), { recursive: true });
  fs.writeFileSync(path.join(DIR, 'directos', 'canal', 'status.json'), JSON.stringify({ live: true, updated: Date.now() / 1000 }));
  fs.writeFileSync(path.join(DIR, 'cortex_grabador.py'), '# nuevo\nGRABADOR_VERSION = 42\n');
  await wait(700);
  check('con un directo grabándose NO se reinicia aunque haya versión nueva', g.pid() === p2 && arr() === n2 && g.grabando());
  fs.writeFileSync(path.join(DIR, 'directos', 'canal', 'status.json'), JSON.stringify({ live: false, updated: Date.now() / 1000 }));
  check('al acabar el directo se cambia a la versión nueva', await hasta(() => g.activo() && g.pid() !== p2 && g.version() === 42) && !viva(p2), { v: g.version() });
  check('nunca pone encima una versión más vieja (la de la app es la 41 y en la carpeta está la 42)', verOf(fs.readFileSync(path.join(DIR, 'cortex_grabador.py'), 'utf8')) === 42);
  // se cierra él solo sin fallo (se abrió otro grabador en el ordenador): no se pelea, espera más
  await hasta(() => arr() === n2 + 1); const n3 = arr();
  fs.writeFileSync(path.join(DIR, 'sale-bien'), '1'); process.kill(g.pid(), 'SIGKILL'); await wait(250);   // (el siguiente arranque sale con 0)
  await hasta(() => arr() === n3 + 1, 12000); await wait(350);
  check('si se cierra solo sin fallo (hay otro grabador), no insiste enseguida', arr() === n3 + 1 && !g.activo(), { arr: arr(), n3 });
  fs.unlinkSync(path.join(DIR, 'sale-bien'));
  check('…y lo vuelve a intentar más tarde', await hasta(() => g.activo(), 4000));
  // al salir se para y no vuelve
  const p3 = g.pid(); g.parar();
  check('al salir de la app se para', await hasta(() => !viva(p3)) && !g.activo());
  const n4 = arr(); await wait(900);
  check('…y no vuelve a arrancar', arr() === n4 && !g.activo());
  // ponerse al día antes de arrancar: una vez al día
  const D2 = path.join(T, 'G2'), g2 = crear({ dir: D2, python: PY, incluido: INC, log, ponerAlDia: true });
  await g2.iniciar(); g2.parar();
  const g3 = crear({ dir: D2, python: PY, incluido: INC, log, ponerAlDia: true }); await g3.iniciar(); g3.parar();
  const pip = fs.existsSync(path.join(D2, 'pip.txt')) ? fs.readFileSync(path.join(D2, 'pip.txt'), 'utf8').trim().split('\n').length : 0;
  check('lo que lee Kick y TikTok se pone al día antes de arrancar, una vez al día', pip === 1 && fs.existsSync(path.join(D2, '.al-dia')), pip);
  console.log(bad ? `  ✘ ${bad} mal` : '  todo bien');
  fs.rmSync(T, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
})();
