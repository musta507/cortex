// Deja listo lo que va dentro del instalador y no está en el repositorio:
//   recursos/python     el Python de Windows con todo lo del grabador (lo monta tools/python_windows.py, igual que en Railway)
//   recursos/grabador   el grabador (cortex_grabador.py), el mismo que lleva la página
// Uso:  node scripts/preparar.js [--zip ruta/python-windows.zip]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const RAIZ = path.join(__dirname, '..'), REC = path.join(RAIZ, 'recursos');
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ''; };
const primero = l => l.find(p => p && fs.existsSync(p));
// el grabador: de la carpeta de Cortex que haya al lado (repositorio: ../app-files; carpeta suelta: ../cortex/app-files)
const grab = primero([arg('--grabador'), path.join(RAIZ, '..', 'app-files', 'cortex_grabador.py'), path.join(RAIZ, '..', 'cortex', 'app-files', 'cortex_grabador.py')]);
if (!grab) { console.error('✘ no encuentro cortex_grabador.py (pásalo con --grabador)'); process.exit(1); }
fs.mkdirSync(path.join(REC, 'grabador'), { recursive: true });
fs.copyFileSync(grab, path.join(REC, 'grabador', 'cortex_grabador.py'));
console.log('grabador:', grab, '· versión', (/GRABADOR_VERSION = (\d+)/.exec(fs.readFileSync(grab, 'utf8')) || [])[1]);
// el Python de Windows
const py = path.join(REC, 'python');
if (fs.existsSync(path.join(py, 'python.exe')) && !arg('--zip')) console.log('python: ya está en', py);
else {
  let zip = arg('--zip');
  if (!zip) {
    const tool = primero([path.join(RAIZ, '..', 'tools', 'python_windows.py'), path.join(RAIZ, '..', 'cortex', 'tools', 'python_windows.py')]);
    if (!tool) { console.error('✘ no encuentro tools/python_windows.py'); process.exit(1); }
    zip = path.join(RAIZ, 'build-tmp', 'python-windows.zip'); fs.mkdirSync(path.dirname(zip), { recursive: true });
    console.log('montando el Python de Windows (tarda unos minutos)…');
    execFileSync('python3', [tool, zip], { stdio: 'inherit' });
  }
  fs.rmSync(py, { recursive: true, force: true });
  execFileSync('unzip', ['-q', '-o', zip, '-d', REC], { stdio: 'inherit' });
  if (!fs.existsSync(path.join(py, 'python.exe'))) { console.error('✘ el zip no trae python/python.exe'); process.exit(1); }
  console.log('python: listo en', py);
}
