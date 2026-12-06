// Lo que el servidor hace para la app de Windows de los clientes: a un navegador normal le enseña la descarga (a la app, Cortex),
// sirve el instalador, y guarda él las instrucciones de la IA (la página solo manda su número y los datos).
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { ROOT, check, result } = require('./comun');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cortex-datos-')); process.env.DATA_DIR = DATA;
const PORT = 4130 + Math.floor(Math.random() * 50), U = 'http://localhost:' + PORT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const NAV = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', APP = NAV + ' CortexApp/1.0.0';
const A = '', S = '', Z = '';
(async () => {
  console.log('Servidor · app de clientes');
  await require(path.join(ROOT, 'cuentas')).addUser('prueba', 'clave1234'); await wait(700);
  const G = { got: [] };
  const gem = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { try { G.got.push(JSON.parse(b)); } catch { G.got.push(null); } r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] })); }); });
  await new Promise(r => gem.listen(0, r));
  const EXE = path.join(DATA, 'Cortex-Setup.exe');
  const env = { ...process.env, DATA_DIR: DATA, PORT, YTDLP: 'true', GEMINI_KEY: 'x', GEMINI_URL: 'http://localhost:' + gem.address().port, ELEVENLABS_KEY: '', ADMIN_PASSWORD: 'panel-prueba-123', INSTALADOR: EXE, INSTALADOR_URL: '', WEB_ABIERTA: '' };
  const arranca = async extra => { const s = spawn('node', [path.join(ROOT, 'server.js')], { env: { ...env, ...(extra || {}) }, stdio: 'ignore' }); for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/healthz')).ok) break; } catch {} await wait(100); } return s; };
  const para = async s => { s.kill(); await new Promise(r => s.on('exit', r)); };
  const get = (p, ua, h = {}) => fetch(U + p, { redirect: 'manual', headers: { 'User-Agent': ua, ...h } });
  let srv = await arranca();
  try {
    // ---------- navegador normal: la página de descarga ----------
    const d = await get('/', NAV), dt = await d.text();
    check('un navegador normal ve «Descarga Cortex para Windows» en vez de Cortex', d.status === 200 && /<h1>Descarga Cortex para Windows<\/h1>/.test(dt) && !/cortex-build/.test(dt) && !/name="pass"/.test(dt));
    check('la página de descarga va con Inter, fondo oscuro, botón blanco y sin azul ni morado', /family=Inter/.test(dt) && /--bg:#0A0A0D/.test(dt) && /\.btn\{[^}]*background:#fff/.test(dt) && !/Figtree|Poppins/.test(dt) && !/#[0-9a-f]{0,2}(3b6ef6|6e97ff|8fb1ff|9dbbff)|purple|violet|rgba\(59,110,246|rgba\(110,151,255/i.test(dt));
    check('sin instalador todavía: lo dice y no deja un enlace roto', /Disponible muy pronto/.test(dt) && !/href="\/descargas\/Cortex-Setup\.exe"/.test(dt) && (await get('/descargas/Cortex-Setup.exe', NAV)).status === 404);
    const login = await fetch(U + '/entrar', { method: 'POST', redirect: 'manual', body: 'pass=clave1234', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': APP } });
    const ck = (login.headers.get('set-cookie') || '').split(';')[0];
    check('…aunque tenga la sesión iniciada', login.status === 303 && /Descarga Cortex para Windows/.test(await (await get('/', NAV, { Cookie: ck })).text()));
    // ---------- la app: entrar y Cortex ----------
    const a1 = await (await get('/', APP)).text();
    check('la app (CortexApp/x.y) ve la pantalla para entrar', /name="pass"/.test(a1) && !/Descarga Cortex/.test(a1));
    const a2 = await get('/', APP, { Cookie: ck }), a2t = await a2.text();
    check('…y, tras entrar, Cortex', a2.status === 200 && /<meta name="cortex-build"/.test(a2t) && a2t.length > 1e6);
    check('«CortexApp» suelto o en otro sitio no cuela como la app', /Descarga Cortex/.test(await (await get('/', NAV + ' CortexApp')).text()) && /Descarga Cortex/.test(await (await get('/', NAV, { 'X-App': 'CortexApp/1.0.0' })).text()));
    // ---------- lo demás sigue igual ----------
    const pn = await get('/panel', NAV), pnt = await pn.text();
    check('el panel sigue abriendo en el navegador', pn.status === 200 && /Contraseña de administrador/.test(pnt));
    const pl = await fetch(U + '/panel/entrar', { method: 'POST', redirect: 'manual', body: 'pass=panel-prueba-123', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': NAV } });
    const cka = (pl.headers.get('set-cookie') || '').split(';')[0];
    check('…y se entra en él con su contraseña', pl.status === 303 && /<title>[^<]*Panel/i.test(await (await get('/panel', NAV, { Cookie: cka })).text()));
    const av = (await (await get('/api/admin/resumen', NAV, { Cookie: cka })).json()).avisos.map(x => x.titulo);
    check('mientras falte el instalador, el panel lo avisa', av.some(x => /instalador de la app/.test(x)), av);
    check('las APIs siguen igual desde cualquier programa (con sesión)', (await (await get('/api/yo', NAV, { Cookie: ck })).json()).name === 'prueba' && (await get('/api/yo', NAV)).status === 401 && (await get('/healthz', NAV)).ok);
    check('«/descargar» enseña la descarga también a la app', /Descarga Cortex para Windows/.test(await (await get('/descargar', APP)).text()));

    // ---------- el instalador ----------
    const exe = Buffer.alloc(2 * 1024 * 1024 + 123); for (let i = 0; i < exe.length; i++) exe[i] = i % 251; exe.write('MZ', 0);
    fs.writeFileSync(EXE, exe);
    const dt2 = await (await get('/', NAV)).text();
    check('con el instalador puesto, la página enlaza a él y dice lo que pesa', /<a class="btn" id="bajar" href="\/descargas\/Cortex-Setup\.exe" download>Descargar para Windows<\/a>/.test(dt2) && /64 bits · 2 MB/.test(dt2) && !/Disponible muy pronto/.test(dt2));
    check('…y el aviso del panel desaparece', !(await (await get('/api/admin/resumen', NAV, { Cookie: cka })).json()).avisos.some(x => /instalador de la app/.test(x.titulo)));
    const i1 = await get('/descargas/Cortex-Setup.exe', NAV), ib = Buffer.from(await i1.arrayBuffer());
    check('el instalador se descarga entero, sin sesión y como archivo', i1.status === 200 && ib.equals(exe) && +i1.headers.get('content-length') === exe.length && /attachment; filename="Cortex-Setup\.exe"/.test(i1.headers.get('content-disposition')));
    const i2 = await get('/descargas/Cortex-Setup.exe', NAV, { Range: 'bytes=1000-1999' }), i2b = Buffer.from(await i2.arrayBuffer());
    check('una descarga cortada se puede seguir (por trozos)', i2.status === 206 && i2b.equals(exe.subarray(1000, 2000)) && i2.headers.get('content-range') === `bytes 1000-1999/${exe.length}`);
    const i3 = await fetch(U + '/descargas/Cortex-Setup.exe', { method: 'HEAD' });
    check('se puede preguntar cuánto pesa sin bajarlo', i3.status === 200 && +i3.headers.get('content-length') === exe.length);
    check('el Python del grabador sigue pidiendo sesión', (await get('/descargas/python-windows.zip', NAV)).status === 404 || (await get('/descargas/python-windows.zip', NAV)).status === 401);

    // ---------- las instrucciones de la IA viven en el servidor ----------
    const page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8'), pc = fs.readFileSync(path.join(ROOT, 'app-files', 'Cortex.html'), 'utf8');
    const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'prompts.json'), 'utf8')), ids = Object.keys(P);
    const frases = ['Eres un clipper profesional', 'Eres un editor profesional de clips virales', 'Transcribe EXACTAMENTE', 'Escribe UN título que DESCRIBA', 'Eres analista de clips virales', 'You are given', 'potencial viral del 1 al 10', 'Eres el agente de clips de Cortex', 'UN CLIP = UN SOLO TEMA'];
    const enPagina = frases.filter(f => page.includes(f)), enPc = frases.filter(f => pc.includes(f)), enTabla = frases.filter(f => ids.some(k => P[k].join('').includes(f)));
    check('la página de la web/app no lleva las instrucciones de la IA', !enPagina.length, enPagina);
    check('…están en el servidor (prompts.json) y en la versión del PC', enTabla.length === frases.length && enPc.length === frases.length && ids.length >= 30, { tabla: enTabla.length, pc: enPc.length, ids: ids.length });
    const usados = [...new Set([...page.matchAll(/cxP\(\s*"([0-9a-f]{10})"/g)].map(m => m[1]).concat([...page.matchAll(/"([0-9a-f]{10})"/g)].map(m => m[1]).filter(k => P[k])))];
    const marcas = [...page.matchAll(/cxP\(/g)].length;
    check('todos los números que usa la página están en la tabla del servidor', usados.length >= 30 && ids.every(k => usados.includes(k)) && marcas >= 20 && !/cxP`/.test(page), { usados: usados.length, ids: ids.length, marcas });
    check('prompts.json no se sirve por la web', (await get('/prompts.json', APP, { Cookie: ck })).status === 404 && !fs.existsSync(path.join(ROOT, 'public', 'prompts.json')));
    check('la página compactada: sin comentarios y con los nombres de arriba intactos', (() => { const a = page.lastIndexOf('<script>\n'), js = page.slice(a, page.indexOf('</script>', a)); return js.length < 1.6e6 && js.split('\n').length < 60 && !/\n\s*\/\/ /.test(js) && /function getLiveDir\(/.test(js) && /async function geminiJSON\(/.test(js) && pc.length - page.length > 2e5; })());
    check('el nombre antiguo del programa no aparece entero en la página (ni al compactarla)', !new RegExp('clip' + 'zi', 'i').test(page) && !new RegExp('clip' + 'zi', 'i').test(pc));
    // el servidor pone el texto
    const ia = body => fetch(U + '/api/gemini/gemini-2.5-flash', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ck, Origin: U, 'User-Agent': APP }, body: JSON.stringify(body) });
    const con2 = ids.find(k => P[k].length === 3), suelto = ids.find(k => P[k].length === 1);
    const txt = 'antes ' + A + con2 + S + 'UNO' + S + 'dos ' + A + suelto + Z + ' fin' + Z + ' después';
    const r1 = await ia({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: 'AAAA' } }, { text: txt }] }], generationConfig: { temperature: 0 } });
    const t1 = (((G.got[0] || {}).contents || [])[0] || { parts: [] }).parts;
    const esperado = 'antes ' + P[con2][0] + 'UNO' + P[con2][1] + 'dos ' + P[suelto][0] + ' fin' + P[con2][2] + ' después';
    check('el servidor cambia cada número por su texto, con los datos en su sitio (también uno dentro de otro)', r1.status === 200 && t1.length === 2 && t1[1].text === esperado && t1[0].inline_data.data === 'AAAA', (t1[1] || {}).text && t1[1].text.slice(0, 200));
    check('…y a la IA no le llega ninguna marca', !/[-]/.test(JSON.stringify(G.got[0])));
    const r2 = await ia({ contents: [{ role: 'user', parts: [{ text: 'hola, sin instrucciones marcadas' }] }] });
    check('un texto sin números pasa tal cual', r2.status === 200 && G.got[1].contents[0].parts[0].text === 'hola, sin instrucciones marcadas');
    const n0 = G.got.length, r3 = await ia({ contents: [{ role: 'user', parts: [{ text: A + 'ffffffffff' + S + 'x' + Z }] }] }), j3 = await r3.json();
    check('un número que el servidor no conoce (página antigua): no se llama a la IA y se pide abrir Cortex de nuevo', r3.status === 409 && j3.error.cortex === 'version' && /versión nueva/.test(j3.error.message) && G.got.length === n0, r3.status);
    const r4 = await ia({ contents: [{ role: 'user', parts: [{ text: A + '__proto__' + Z + A + 'constructor' + Z }] }] });
    check('…tampoco cuelan nombres raros como número', r4.status === 409 && G.got.length === n0);
    const r5 = await ia({ contents: [{ role: 'user', parts: [{ text: 'suelto ' + S + ' y ' + Z + ' ' + A + suelto + S + 'sobra' + S + 'sobra2' }] }] });
    check('marcas sueltas o sin cerrar no rompen nada', r5.status === 200 && G.got[G.got.length - 1].contents[0].parts[0].text === 'suelto  y  ' + P[suelto][0]);
    const hondo = A.repeat(60) + suelto + Z.repeat(60), r6 = await ia({ contents: [{ role: 'user', parts: [{ text: hondo }] }] });
    check('demasiadas marcas una dentro de otra: se rechaza sin tumbar el servidor', r6.status === 400 && (await get('/healthz', NAV)).ok, r6.status);
    check('la página trata «versión nueva» como respuesta definitiva (no reintenta con otros modelos)', /"version"===\w+\)|\w+==="version"|'version'===|==='version'/.test(page));

    // ---------- interruptores ----------
    await para(srv); srv = await arranca({ WEB_ABIERTA: '1' });
    check('WEB_ABIERTA=1 vuelve a dejar entrar con el navegador', /name="pass"/.test(await (await get('/', NAV)).text()) && /Descarga Cortex/.test(await (await get('/descargar', NAV)).text()));
    await para(srv); srv = await arranca({ INSTALADOR: path.join(DATA, 'no-esta.exe'), INSTALADOR_URL: 'https://ejemplo.invalid/Cortex-Setup.exe' });
    const red = await get('/descargas/Cortex-Setup.exe', NAV);
    check('INSTALADOR_URL: si el instalador vive en otro sitio, la descarga manda allí', red.status === 303 && red.headers.get('location') === 'https://ejemplo.invalid/Cortex-Setup.exe' && /href="\/descargas\/Cortex-Setup\.exe"/.test(await (await get('/', NAV)).text()));
    // ---------- el Dockerfile monta y copia lo necesario ----------
    const dk = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
    check('Railway: el Dockerfile lleva prompts.json y monta el instalador sin wine', /COPY package\.json server\.js cuentas\.js prompts\.json/.test(dk) && /COPY --from=app \/out\/ \.\/descargas\//.test(dk) && /npm run montar/.test(dk) && !/apt-get install[^\n]*\bwine\b/.test(dk) && fs.existsSync(path.join(ROOT, 'app-cliente', 'package-lock.json')) && fs.existsSync(path.join(ROOT, 'app-cliente', 'build', 'sin-wine', 'wine.js')));
  } finally { try { srv.kill(); } catch {} gem.close(); }
  const r = result(); console.log(`  ${r.oks} bien, ${r.fails} mal`); process.exit(r.fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
