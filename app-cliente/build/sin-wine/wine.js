const path = require('path'), fs = require('fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('wine-9.0'); process.exit(0); }
const exe = args.find(a => /\.exe$/i.test(a));
if (!exe) { console.error('wine de mentira: no sé hacer esto: ' + args.join(' ')); process.exit(1); }
const pkg = require(path.join(__dirname, '..', '..', 'package.json'));
const nombre = String(pkg.name).replace(/[^\w.-]+/g, '-');
const { UninstallerReader } = require(path.join(__dirname, '..', '..', 'node_modules', 'app-builder-lib', 'out', 'targets', 'nsis', 'nsisUtil.js'));
// el instalador a medio hacer escribiría el desinstalador en la carpeta de salida con este nombre (ver NsisTarget.js de electron-builder)
const out = path.join(path.dirname(exe), `__uninstaller-nsis-${nombre}.exe`);
UninstallerReader.exec(exe, out).then(() => { if (!fs.existsSync(out)) throw new Error('no ha salido el desinstalador'); console.log('desinstalador sacado sin wine:', out); })
  .catch(e => { console.error('wine de mentira: ' + (e.stack || e)); process.exit(1); });
