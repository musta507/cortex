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
  const top = await js(`(async () => { setHomeSec('musica'); for (let i = 0; i < 50 && !document.querySelector('#mvHost .mv-tabs button'); i++) await sleep(100); const abre = document.querySelector('#mvHost .mv-tabs .on').textContent; [...document.querySelectorAll('#mvHost .mv-tabs button')].find(b => b.textContent === 'En tendencia').click(); for (let i = 0; i < 300 && !document.querySelector('#mvHost .mv-r'); i++) await sleep(200);
    const r = [...document.querySelectorAll('#mvHost .mv-r')]; return { abre, n: r.length, t: r[0] && r[0].querySelector('.mv-tx b').textContent, info: document.querySelector('#mvHost .mv-info').textContent, st: document.querySelector('#mvHost .mv-st').textContent, via: (MV.lists['ES|7'] || {}).via }; })()`);
  check('de la página a TikTok y vuelta: «Música viral» se abre en «De tu Catálogo» y, al abrir «En tendencia», salen las 30 canciones de España', top.abre === 'De tu Catálogo' && top.n === 30 && top.t === 'Canción ES 1' && top.via === 'app' && /^30 canciones · España/.test(top.info), top);
  const use = await js(`(async () => { document.querySelector('#mvHost .mv-r .mv-use').click(); for (let i = 0; i < 200 && (MV.jobs.size || !music.lib.length) && !MV.errs.size; i++) await sleep(200);
    const it = music.lib[0]; return { err: [...MV.errs.values()][0] || '', id: it && it.id, name: it && it.name, size: it && it.blob.size, tipo: it && it.blob.type, ext: it && it.ext, next: ezPref('mvNext') }; })()`);
  check('«Usar en mi clip»: la app baja el audio (diciendo que viene de TikTok) y queda guardado en Tu música', !use.err && /^tt:\d+$/.test(use.id || '') && use.name === 'Canción ES 1 · Artista 1' && use.size === 20003 && use.tipo === 'audio/mpeg' && use.next === use.id, use);
  const bus = await js(`(async () => { await mvSearch('la morocha'); return { via: MV.res.via, n: MV.res.items.length, t: (MV.res.items[0] || {}).title, a: (MV.res.items[0] || {}).audio, note: MV.res.note }; })()`);
  check('buscar desde la página: salen los sonidos de TikTok', bus.via === 'tiktok' && bus.n === 3 && bus.t === 'La Morocha' && /morocha\.mp3$/.test(bus.a || ''), bus);
  const log = fs.readFileSync(path.join(tmp, 'datos', 'cortex-app.log'), 'utf8');
  check('queda apuntado en cortex-app.log qué se ha leído y por dónde', /música ES 7 d: 30 canciones · vía pagina\+repetida/.test(log) && /música · campos de una canción: .*song_id/.test(log) && /música audio: bajado, \d+ KB, mp3/.test(log) && /música buscar «la morocha»: \d+ vídeos · 3 sonidos/.test(log), log.split('\n').filter(l => /música/.test(l)).slice(-8));
  // la web nueva de TikTok: sin cuenta no hay lista. Al pulsar «Actualizar» la app enseña su ventana (con su propia sesión guardada) y Cortex dice qué hacer
  const { session } = require('electron'), cc = () => BrowserWindow.getAllWindows().find(x => x.webContents.session === session.fromPartition('persist:tiktok-cc'));
  const antes = cc() ? cc().isVisible() : false;
  F.modo('nuevo');
  const nv = await js(`(async () => { [...document.querySelectorAll('#mvHost .mv-tabs button')].find(b => b.textContent === 'En tendencia').click(); await sleep(300); document.querySelector('#mvHost .mv-go').click(); await sleep(300); for (let i = 0; i < 400 && MV.busy; i++) await sleep(200);
    return { need: document.querySelector('#mvHost .mv-need').textContent, n: document.querySelectorAll('#mvHost .mv-r').length, mvneed: MV.need }; })()`, 150000);
  await wait(2500);
  const v = cc();
  check('web nueva de TikTok sin cuenta: al pulsar «Actualizar» se abre la ventana de TikTok (antes escondida) con su propia sesión, y la lista de antes sigue', !antes && !!v && v.isVisible() && nv.mvneed === 'cc-login' && nv.n === 30, { antes, vis: v && v.isVisible(), nv });
  check('Cortex dice justo qué hacer', /^TikTok ya no enseña la lista sin cuenta\. Inicia sesión en la ventana que se ha abierto \(cuenta de empresa de TikTok, gratis\) y vuelve a pulsar Actualizar\./.test(nv.need), nv.need);
  check('en la ventana ya se ha pulsado «Log in» por ti (el formulario lo rellenas tú)', v.webContents.getTitle() === 'Log in', v.webContents.getTitle());
  // «iniciar sesión» en la prueba: la galleta que deja el TikTok de mentira al entrar. Con la ventana aún abierta, «Actualizar» encuentra la lista y la ventana se esconde sola
  await session.fromPartition('persist:tiktok-cc').cookies.set({ url: base, name: 'sid', value: '1' });
  const ya = await js(`(async () => { document.querySelector('#mvHost .mv-go').click(); await sleep(300); for (let i = 0; i < 500 && MV.busy; i++) await sleep(200);
    const r = [...document.querySelectorAll('#mvHost .mv-r')]; return { n: r.length, t: r[0] && r[0].querySelector('.mv-tx b').textContent, need: document.querySelector('#mvHost .mv-need').hidden, st: document.querySelector('#mvHost .mv-st').textContent }; })()`, 200000);
  check('con la sesión iniciada, «Actualizar» encuentra el ranking (dentro de TikTok One), salen las 30 de España y la ventana se esconde sola', ya.n === 30 && ya.t === 'Tema ES 1' && ya.need && !cc().isVisible(), { ya, vis: cc().isVisible() });
  const log2 = fs.readFileSync(path.join(tmp, 'datos', 'cortex-app.log'), 'utf8');
  check('en cortex-app.log queda el camino: adónde lleva cada dirección, la sesión, los enlaces de música y las listas recibidas', /música · camino: .*popular\/music\/pc\/en\?countryCode=ES&period=7 → \/creative\/creativeCenter\/trends\/hashtag/.test(log2) && /música · sesión: sin iniciar/.test(log2) && /TikTok pide iniciar sesión: se enseña la ventana del Centro Creativo/.test(log2) && /música · listas de canciones recibidas: \/cc_portal_api\/api\/trendsSongs/.test(log2) && /ya hay lista: se esconde la ventana/.test(log2), log2.split('\n').filter(l => /música/.test(l)).slice(-12));
  console.log(`  ${n - bad} bien, ${bad} mal`); F.srv.close(); app.exit(bad ? 1 : 0);
});
