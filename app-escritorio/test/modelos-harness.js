// Prueba: los modelos se descargan una vez y luego salen del disco (sin volver a pedirlos)
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
let hits = 0; const BODY = Buffer.alloc(3 * 1048576, 7);
const srv = http.createServer((q, s) => { if (/resolve\/main\/onnx\/m\.onnx/.test(q.url)) { hits++; s.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': BODY.length }); return s.end(BODY); } s.writeHead(404); s.end(); });
srv.listen(0, '127.0.0.1', () => {
  process.env.CORTEX_MODEL_BASE = 'http://127.0.0.1:' + srv.address().port;
  const { app, BrowserWindow } = require('electron'); const modelos = require('../modelos'); modelos.registerScheme();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cxm-'));
  app.whenReady().then(async () => {
    modelos.setup(dir, m => console.log('  log:', m));
    const w = new BrowserWindow({ show: false }); await w.loadURL('data:text/html,<p>x</p>');
    const url = process.env.CORTEX_MODEL_BASE + '/onnx-community/x/resolve/main/onnx/m.onnx';
    const get = () => w.webContents.executeJavaScript(`fetch(${JSON.stringify(url)}).then(async r => { const t = +r.headers.get('content-length'); const b = await r.arrayBuffer(); return [r.status, t, b.byteLength]; }).catch(e => String(e))`);
    const a = await get(); await new Promise(r => setTimeout(r, 500)); const b = await get(); const c = await get();
    const files = fs.readdirSync(dir);
    const ok = JSON.stringify(a) === JSON.stringify([200, BODY.length, BODY.length]) && JSON.stringify(b) === JSON.stringify(a) && JSON.stringify(c) === JSON.stringify(a) && hits === 1 && files.length === 1 && files[0].endsWith('.onnx');
    console.log((ok ? '  ✔' : '  ✘') + ' modelo: se baja una vez y luego sale del disco', JSON.stringify({ a, b, c, hits, files }));
    srv.close(); app.exit(ok ? 0 : 1);
  });
});
