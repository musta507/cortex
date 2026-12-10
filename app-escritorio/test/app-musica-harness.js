// Prueba de la app ENTERA con «Música viral»: la Cortex de verdad (main.js + la página) contra un TikTok de mentira.
// La página pide la lista a la app, la app la lee con su ventana escondida y «Usar en mi clip» baja el audio y lo guarda.
// Se lanza con: xvfb-run -a node_modules/.bin/electron --no-sandbox test/app-musica-harness.js
const { app, BrowserWindow } = require('electron'), fs = require('fs'), os = require('os'), path = require('path');
const F = require('./falso-tiktok');
const HTML = [process.env.CORTEX_HTML, path.join(__dirname, '..', '..', 'app-files', 'Cortex.html'), '/home/claude/cortex/app-files/Cortex.html', path.join(__dirname, '..', 'app', 'Cortex.html')].find(f => f && fs.existsSync(f));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-app-musica-')), GRAB = path.join(tmp, 'grabador'); fs.mkdirSync(GRAB);
fs.copyFileSync(HTML, path.join(GRAB, 'Cortex.html'));
app.setPath('userData', path.join(tmp, 'datos'));
let bad = 0, n = 0; const check = (name, ok, extra) => { n++; console.log((ok ? '  ✔ ' : '  ✘ ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if (!ok) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
F.srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + F.srv.address().port; F.audioBase(base); F.modo('caso');
  Object.assign(process.env, { CORTEX_GRABADOR: GRAB, CORTEX_CC_BASE: base, CORTEX_TT_BASE: base, CORTEX_UPDATES: base + '/app/' });
  require('../main.js');
  await app.whenReady();
  let w = null; for (let i = 0; i < 100 && !w; i++) { await wait(200); w = BrowserWindow.getAllWindows().find(x => /Cortex\.html$/.test(x.webContents.getURL()) && !x.webContents.isLoading()); }
  if (!w) { console.log('  ✘ la ventana de Cortex no se ha abierto'); app.exit(1); return; }
  const js = (code, ms = 90000) => Promise.race([w.webContents.executeJavaScript(code, true), wait(ms).then(() => ({ tarde: true }))]);
  await wait(1500);
  const api = await js(`({ musica: typeof window.cortexApp.musica, audio: typeof window.cortexApp.musicaAudio, show: typeof window.cortexApp.musicaShow })`);
  check('la app le da a la página las tres cosas de la música', api.musica === 'function' && api.audio === 'function' && api.show === 'function', api);
  const top = await js(`(async () => { setHomeSec('musica'); for (let i = 0; i < 300 && !document.querySelector('#mvHost .mv-r'); i++) await sleep(200);
    const r = [...document.querySelectorAll('#mvHost .mv-r')]; return { n: r.length, t: r[0] && r[0].querySelector('.mv-tx b').textContent, info: document.querySelector('#mvHost .mv-info').textContent, st: document.querySelector('#mvHost .mv-st').textContent, via: (MV.lists['ES|7'] || {}).via }; })()`);
  check('de la página a TikTok y vuelta: al entrar en «Música viral» salen las 30 canciones de España', top.n === 30 && top.t === 'Canción ES 1' && top.via === 'app' && /^30 canciones · España/.test(top.info), top);
  const use = await js(`(async () => { document.querySelector('#mvHost .mv-r .mv-use').click(); for (let i = 0; i < 200 && (MV.jobs.size || !music.lib.length) && !MV.errs.size; i++) await sleep(200);
    const it = music.lib[0]; return { err: [...MV.errs.values()][0] || '', id: it && it.id, name: it && it.name, size: it && it.blob.size, tipo: it && it.blob.type, ext: it && it.ext, next: ezPref('mvNext') }; })()`);
  check('«Usar en mi clip»: la app baja el audio (diciendo que viene de TikTok) y queda guardado en Tu música', !use.err && /^tt:\d+$/.test(use.id || '') && use.name === 'Canción ES 1 · Artista 1' && use.size === 20003 && use.tipo === 'audio/mpeg' && use.next === use.id, use);
  const bus = await js(`(async () => { await mvSearch('la morocha'); return { via: MV.res.via, n: MV.res.items.length, t: (MV.res.items[0] || {}).title, a: (MV.res.items[0] || {}).audio, note: MV.res.note }; })()`);
  check('buscar desde la página: salen los sonidos de TikTok', bus.via === 'tiktok' && bus.n === 3 && bus.t === 'La Morocha' && /morocha\.mp3$/.test(bus.a || ''), bus);
  const log = fs.readFileSync(path.join(tmp, 'datos', 'cortex-app.log'), 'utf8');
  check('queda apuntado en cortex-app.log qué se ha leído y por dónde', /música ES 7 d: 30 canciones · vía pagina\+repetida/.test(log) && /música · campos de una canción: .*song_id/.test(log) && /música audio: bajado, \d+ KB, mp3/.test(log) && /música buscar «la morocha»: \d+ vídeos · 3 sonidos/.test(log), log.split('\n').filter(l => /música/.test(l)).slice(-8));
  console.log(`  ${n - bad} bien, ${bad} mal`); F.srv.close(); app.exit(bad ? 1 : 0);
});
