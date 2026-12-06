// El servidor de la web: contraseñas, límites de la IA, caché de la página, panel y actualizaciones de la app.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { ROOT, check, result } = require('./comun');
const PORT = 3990 + Math.floor(Math.random() * 50), U = 'http://localhost:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cortex-datos-'));
process.env.DATA_DIR = DATA;   // las cuentas de prueba van a una carpeta aparte (nunca a las de verdad)
const wait = ms => new Promise(r => setTimeout(r, ms));
// una petición desde una dirección concreta de este mismo ordenador (127.0.0.x), para probar los límites por dirección
const from = (ip, p, body) => new Promise((ok, no) => {
  const q = http.request({ host: '127.0.0.1', port: PORT, path: p, method: 'POST', localAddress: ip, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) } }, r => { r.resume(); r.on('end', () => ok(r.statusCode)); });
  q.on('error', no); q.end(body);
});
// una IA de mentira: contesta lo que se le diga y apunta lo que le llega
function fakeGemini() {
  const g = { status: 200, got: [] };
  g.srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
    try { g.got.push({ url: q.url, body: JSON.parse(b) }); } catch { g.got.push({ url: q.url, body: null }); }
    r.writeHead(g.status, { 'Content-Type': 'application/json' });
    r.end(g.status === 200 ? JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }) : '{"error":{"message":"Internal error"}}');
  }); });
  return new Promise(ok => g.srv.listen(0, () => { g.url = 'http://localhost:' + g.srv.address().port; ok(g); }));
}
(async () => {
  console.log('Servidor');
  const K = require(path.join(ROOT, 'cuentas'));   // (usa DATA_DIR)
  check('no deja crear contraseñas de menos de 8', /8 caracteres/.test(await K.addUser('corto', '1234')));
  check('crea un clipper con contraseña larga', await K.addUser('prueba', 'clave1234') === '');
  check('no deja repetir la contraseña de otro clipper', /otro clipper/.test(await K.addUser('otro', 'clave1234')));
  // la contraseña del panel: solo la variable ADMIN_PASSWORD (antes había una fija escrita en el código, que valía siempre)
  const src = fs.readFileSync(path.join(ROOT, 'cuentas.js'), 'utf8');
  check('no hay contraseña del panel escrita en el código', !/ADMIN_FIJA|ab9741f3c92a3c02|adminCreate/.test(src) && !fs.existsSync(path.join(DATA, 'admin.json')));
  check('sin ADMIN_PASSWORD ninguna contraseña abre el panel', !K.adminSet('') && !K.adminOk('lo-que-sea', '') && !K.adminOk('', ''));
  check('con ADMIN_PASSWORD solo vale esa', K.adminOk('panel-prueba-123', 'panel-prueba-123') && !K.adminOk('panel-prueba-124', 'panel-prueba-123') && !K.adminOk('panel', 'panel-prueba-123'));
  await wait(700);
  const G = await fakeGemini();
  const args = path.join(DATA, 'ytdlp-args.txt'), fake = path.join(DATA, 'ytdlp.js');
  fs.writeFileSync(fake, `require('fs').writeFileSync(${JSON.stringify(args)}, JSON.stringify(process.argv.slice(2)));`);   // un yt-dlp de mentira que apunta con qué se le llama
  const env = { ...process.env, DATA_DIR: DATA, PORT, YTDLP: 'node ' + fake, GEMINI_KEY: 'x', GEMINI_URL: G.url, ELEVENLABS_KEY: 'y', MIN_VOZ_POR_PERSONA: '2', ADMIN_PASSWORD: 'panel-prueba-123',
    LIMITE_POR_PERSONA: '3', CLIPS_POR_PERSONA: '2', SUBIDAS_MB_POR_PERSONA: '1', MINUTOS_MAX: '4', RAILWAY_ENVIRONMENT: '', RAILWAY_ENVIRONMENT_NAME: '', RAILWAY_PROJECT_ID: '', RAILWAY_SERVICE_ID: '', RAILWAY_VOLUME_MOUNT_PATH: '' };
  const srv = spawn('node', [path.join(ROOT, 'server.js')], { env, stdio: 'ignore' });
  try {
    await wait(1500);
    const post = (p, body, h = {}) => fetch(U + p, { method: 'POST', body, redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...h } });
    let last = 0;
    for (let i = 0; i < 22; i++) last = (await post('/entrar', 'pass=mala' + i, { 'X-Forwarded-For': '1.2.3.' + i, 'X-Real-IP': '5.5.5.' + i })).status;
    check('bloquea tras 20 intentos aunque se inventen direcciones', last === 429, last);
    srv.kill(); await wait(300);
    const srv2 = spawn('node', [path.join(ROOT, 'server.js')], { env, stdio: 'ignore' }); await wait(1500);
    try {
      // ---- intentos de contraseña: cada dirección lleva su cuenta ----
      let st = [];
      for (let i = 0; i < 21; i++) st.push(await from('127.0.0.2', '/entrar', 'pass=mala' + i));
      check('una dirección que falla 20 veces queda bloqueada', st[19] === 401 && st[20] === 429, st.slice(18));
      check('…y los demás siguen pudiendo entrar', await from('127.0.0.3', '/entrar', 'pass=clave1234') === 303);
      check('…también al panel', await from('127.0.0.3', '/panel/entrar', 'pass=panel-prueba-123') === 303);
      check('la bloqueada sigue bloqueada aunque ponga la buena', await from('127.0.0.2', '/entrar', 'pass=clave1234') === 429);
      // antes, 300 fallos entre todos dejaban fuera a todo el mundo (cualquiera podía tumbar la entrada): 16 direcciones × 19 fallos = 304
      const t0 = Date.now();
      await Promise.all(Array.from({ length: 16 }, async (_, k) => { for (let i = 0; i < 19; i++) await from('127.0.1.' + (k + 1), '/entrar', 'pass=otra' + i); }));
      check('304 fallos repartidos entre 16 direcciones no bloquean a nadie más', await from('127.0.0.4', '/entrar', 'pass=clave1234') === 303, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
      st = await Promise.all(Array.from({ length: 30 }, (_, i) => from('127.0.2.1', '/entrar', 'pass=rafaga' + i)));
      check('una ráfaga de intentos a la vez no se salta el tope', st.filter(x => x === 401).length <= 20 && st.includes(429), st.filter(x => x === 401).length + ' pasaron');
      for (let i = 0; i < 3; i++) await from('127.0.3.1', '/entrar', 'pass=clave1234');
      st = []; for (let i = 0; i < 19; i++) st.push(await from('127.0.3.1', '/entrar', 'pass=mal' + i));
      check('entrar bien no gasta intentos', st.every(x => x === 401) && await from('127.0.3.1', '/entrar', 'pass=clave1234') === 303);

      const r = await post('/entrar', 'pass=clave1234'); const ck = (r.headers.get('set-cookie') || '').split(';')[0];
      check('entra con su contraseña', r.status === 303 && ck.startsWith('cx='));
      const p1 = await fetch(U + '/', { headers: { Cookie: ck, 'User-Agent': 'Mozilla/5.0 CortexApp/1.0.0' } });
      const tag = p1.headers.get('etag');
      check('la página lleva protección contra meterla en otra web', p1.headers.get('x-frame-options') === 'DENY');
      const p2 = await fetch(U + '/', { headers: { Cookie: ck, 'If-None-Match': tag, 'User-Agent': 'Mozilla/5.0 CortexApp/1.0.0' } });
      check('la segunda visita no vuelve a bajar la página', p2.status === 304, p2.status);
      const h = { Cookie: ck, Origin: U, 'Content-Type': 'application/json' };
      // ---- la IA: lista cerrada de modelos y solo lo que usa la página ----
      const ia = (model, body) => fetch(U + '/api/gemini/' + model, { method: 'POST', headers: h, body: JSON.stringify(body || { contents: [{ role: 'user', parts: [{ text: 'hola' }] }] }) });
      const g = await ia('gemini-3.1-pro-preview');
      check('un modelo caro de la IA se contesta como «no existe»', g.status === 404, g.status);
      const n = 16000 * 2 * 180, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
      const v = await fetch(U + '/api/voz', { method: 'POST', headers: { ...h, 'Content-Type': 'audio/wav' }, body: b });
      check('los subtítulos tienen tope de minutos por persona', v.status === 429, v.status);
      const raros = []; for (const m of ['gemini-2.5-flash-image', 'gemini-2.0-flash', 'gemini-2.5-flash-preview-tts', 'gemini-9-flash', 'gemini-2.5-flash-lite-latest', 'imagen-4']) raros.push((await ia(m)).status);
      check('un modelo que la página no usa (imagen, voz, otros «flash») tampoco pasa', raros.every(x => x === 404) && !G.got.length, raros);
      const page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
      const usados = [...new Set(page.match(/gemini-[\d.]+-flash[\w.-]*/g) || [])], noEstan = [];
      for (const m of usados) if (fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8').indexOf("'" + m + "'") < 0) noEstan.push(m);
      check('todos los modelos «flash» que usa la página están en la lista del servidor', usados.length >= 5 && !noEstan.length, noEstan.join(', ') || usados.length + ' modelos');
      // fallos de la IA: no gastan cupo (antes cada ronda fallida se comía una petición por modelo)
      G.status = 500; const fallos = []; for (let i = 0; i < 6; i++) fallos.push((await ia('gemini-2.5-flash')).status);
      check('si la IA falla, la petición no gasta cupo', fallos.every(x => x === 500), fallos);
      G.status = 200; G.got.length = 0;
      const sucio = await ia('gemini-2.5-flash', { contents: [{ role: 'user', parts: [{ text: 'hola' }] }], tools: [{ code_execution: {} }, { google_search: {} }], systemInstruction: { parts: [{ text: 'x' }] }, generationConfig: { temperature: 0.4, responseMimeType: 'application/json', maxOutputTokens: 60000, responseModalities: ['IMAGE'] }, cachedContent: 'x' });
      const b1 = (G.got[0] || {}).body || {};
      check('a Gemini solo se le pasa lo que usa la página (y de «tools», solo la búsqueda de Google)', sucio.status === 200 && JSON.stringify(Object.keys(b1).sort()) === '["contents","generationConfig","tools"]' && JSON.stringify(b1.tools) === '[{"google_search":{}}]' && JSON.stringify(b1.generationConfig) === '{"temperature":0.4}', b1.tools ? Object.keys(b1) : G.got.length);
      await ia('gemini-2.5-flash', { contents: [{ role: 'user', parts: [{ text: 'hola' }] }], tools: [{ code_execution: {} }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } });
      const b2 = (G.got[1] || {}).body || {};
      check('sin búsqueda de Google no se pasa ningún «tools»', !('tools' in b2) && JSON.stringify(b2.generationConfig) === '{"temperature":0,"responseMimeType":"application/json"}', Object.keys(b2));
      check('una petición sin contenido no llega a Gemini', (await ia('gemini-2.5-flash', { contents: [] })).status === 400 && G.got.length === 2);
      await ia('gemini-2.5-flash');   // tercera buena: se acaba el cupo (LIMITE_POR_PERSONA = 3)
      const lim = await ia('gemini-2.5-flash'), lj = await lim.json();
      check('al acabarse el cupo contesta 429 y dice que es el límite del día (para que la página no reintente)', lim.status === 429 && lj.error.cortex === 'limite' && /mañana/.test(lj.error.message) && G.got.length === 3, lj.error);
      const sinS = await fetch(U + '/api/gemini/gemini-2.5-flash', { method: 'POST', headers: { Origin: U, 'Content-Type': 'application/json' }, body: '{}' }), sj = await sinS.json();
      check('sin sesión contesta 401 y dice que la sesión ha caducado', sinS.status === 401 && sj.error.cortex === 'sesion' && /sesión/.test(sj.error.message));
      // ---- enlaces: duración máxima (MINUTOS_MAX) ----
      const cl = await fetch(U + '/api/clip', { method: 'POST', headers: h, body: JSON.stringify({ url: 'https://example.com/v/1' }) }); await wait(900);
      let ya = []; try { ya = JSON.parse(fs.readFileSync(args, 'utf8')); } catch {}
      const mf = ya.indexOf('--match-filter');
      check('los enlaces se descargan con tope de duración (MINUTOS_MAX)', cl.status === 200 && mf >= 0 && ya[mf + 1] === 'duration <=? 240', mf >= 0 ? ya[mf + 1] : 'sin --match-filter');
      const largo = await fetch(U + '/api/clip', { method: 'POST', headers: h, body: JSON.stringify({ url: 'https://example.com/v/1', from: 0, to: 600 }) });
      check('un trozo más largo que el tope no se descarga', largo.status === 400, largo.status);
      // ---- registro y subidas: tope por persona y día ----
      const reg = body => fetch(U + '/api/registro', { method: 'POST', headers: h, body: JSON.stringify(body) });
      const r1 = await reg({ tipo: 'abierto', proyecto: 'p1', meta: {} }), id1 = (await r1.json()).id, r2 = await reg({ tipo: 'exportado', proyecto: 'p1', meta: {} }), id2 = (await r2.json()).id, r3 = await reg({ tipo: 'abierto', proyecto: 'p2', meta: {} });
      check('hay tope de clips registrados por persona y día (CLIPS_POR_PERSONA)', r1.status === 200 && r2.status === 200 && r3.status === 429, [r1.status, r2.status, r3.status]);
      check('…pero el «cómo va» de un clip ya abierto no cuenta', (await reg({ tipo: 'estado', proyecto: 'p1', meta: { titulo: 'x' } })).status === 200 && (await reg({ tipo: 'estado', proyecto: 'nuevo', meta: {} })).status === 429);
      const up = (id, mb) => fetch(U + '/api/subir/' + id, { method: 'PUT', headers: { Cookie: ck, Origin: U, 'Content-Type': 'video/mp4' }, body: Buffer.alloc(Math.round(mb * 1048576), 1) });
      const u1 = await up(id1, 0.6), u2 = await up(id2, 0.6);
      check('hay tope de megas subidos por persona y día (SUBIDAS_MB_POR_PERSONA)', u1.status === 200 && u2.status === 429, [u1.status, u2.status]);
      check('/healthz no enseña datos internos', JSON.stringify(await (await fetch(U + '/healthz')).json()) === '{"ok":true}');
      check('las actualizaciones de la app piden su clave', (await fetch(U + '/app/version.json')).status === 404);
      const vj = await fetch(U + '/app/version.json', { headers: { 'x-cortex-app': 'cortex-app-7f3c91d2a8' } });
      const vv = vj.ok ? await vj.json() : {};
      check('la app ve la versión nueva de Cortex y del grabador', vv.html && vv.html.build > 0 && vv.grabador && vv.grabador.version > 0, vv.html && { cortex: vv.html.build, grabador: vv.grabador.version });
      const a = await post('/panel/entrar', 'pass=panel-prueba-123'); const ack = (a.headers.get('set-cookie') || '').split(';')[0];
      const res = await fetch(U + '/api/admin/resumen', { headers: { Cookie: ack } }), rj = res.ok ? await res.json() : {};
      check('el panel entra con su contraseña', a.status === 303 && res.status === 200);
      check('con los datos en una carpeta normal (no Railway) el panel no avisa del volumen', rj.sin_volumen === false && !(rj.avisos || []).some(x => /volumen/.test(x.titulo)), rj.avisos && rj.avisos.map(x => x.titulo));
      check('la contraseña fija de antes ya no existe: «/panel/crear» no hace nada', (await post('/panel/crear', 'pass=nueva-clave-123')).status === 404 && !fs.existsSync(path.join(DATA, 'admin.json')));
      check('el panel enseña los avisos', /id="avisos"/.test(fs.readFileSync(path.join(ROOT, 'public', 'panel.html'), 'utf8')));
    } finally { srv2.kill(); }
    const srv3 = spawn('node', [path.join(ROOT, 'server.js')], { env: { ...env, ADMIN_PASSWORD: 'otra-clave-456', RAILWAY_ENVIRONMENT: 'production' }, stdio: 'ignore' }); await wait(1500);
    try {
      // sesión hecha con la contraseña vieja del panel → no vale con la nueva
      const K2 = require(path.join(ROOT, 'cuentas')); const old = K2.makeCookie('a', 'admin', 14, K2.adminVer('panel-prueba-123'));
      check('cambiar la contraseña del panel cierra las sesiones viejas', (await fetch(U + '/api/admin/resumen', { headers: { Cookie: 'cxa=' + old } })).status === 401);
      // en Railway y sin volumen: el panel lo avisa bien claro
      const a = await post('/panel/entrar', 'pass=otra-clave-456'); const ack = (a.headers.get('set-cookie') || '').split(';')[0];
      const rj = await (await fetch(U + '/api/admin/resumen', { headers: { Cookie: ack } })).json();
      check('en Railway sin volumen, el panel avisa de que los datos se van a borrar', rj.sin_volumen === true && (rj.avisos || []).some(x => x.nivel === 'grave' && /volumen/i.test(x.titulo)), rj.avisos && rj.avisos.map(x => x.titulo));
    } finally { srv3.kill(); }
    await wait(300);
    const srv4 = spawn('node', [path.join(ROOT, 'server.js')], { env: { ...env, ADMIN_PASSWORD: '', RAILWAY_ENVIRONMENT: 'production', RAILWAY_VOLUME_MOUNT_PATH: DATA }, stdio: 'ignore' }); await wait(1500);
    try {
      // sin ADMIN_PASSWORD el panel no abre con nada (ni con una sesión fabricada para «sin contraseña»)
      const K3 = require(path.join(ROOT, 'cuentas'));
      const tries = []; for (const p of ['', 'admin', 'cortex', 'panel-prueba-123']) tries.push((await post('/panel/entrar', 'pass=' + p)).status);
      const pg = await (await fetch(U + '/panel')).text();
      check('sin ADMIN_PASSWORD el panel no abre y dice qué falta', tries.every(x => x === 503) && /ADMIN_PASSWORD/.test(pg) && (await fetch(U + '/api/admin/resumen', { headers: { Cookie: 'cxa=' + K3.makeCookie('a', 'admin', 14, K3.adminVer('')) } })).status === 401, tries);
    } finally { srv4.kill(); }
    await wait(300);
    const srv5 = spawn('node', [path.join(ROOT, 'server.js')], { env: { ...env, RAILWAY_ENVIRONMENT: 'production', RAILWAY_VOLUME_MOUNT_PATH: DATA }, stdio: 'ignore' }); await wait(1500);
    try {
      const a = await post('/panel/entrar', 'pass=panel-prueba-123'); const ack = (a.headers.get('set-cookie') || '').split(';')[0];
      const rj = await (await fetch(U + '/api/admin/resumen', { headers: { Cookie: ack } })).json();
      check('en Railway con volumen, no avisa', rj.sin_volumen === false, rj.avisos && rj.avisos.map(x => x.titulo));
    } finally { srv5.kill(); }
  } finally { try { srv.kill(); } catch {} G.srv.close(); }
  const r = result(); console.log(`  ${r.oks} bien, ${r.fails} mal`); process.exit(r.fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
