// La versión web (public/index.html) servida por el servidor: entra un clipper, carga sin errores, el menú del móvil funciona
// y, si la IA falla o se acaba el cupo, el clip no se queda atascado: se puede exportar y se dice por qué.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { ROOT, tone, check, result } = require('./comun');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cortex-datos-')); process.env.DATA_DIR = DATA;
const PORT = 4060 + Math.floor(Math.random() * 50), U = 'http://localhost:' + PORT;
const wait = ms => new Promise(r => setTimeout(r, ms));
// la web solo se sirve a la app: las pruebas se presentan como ella
const UA_APP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 CortexApp/1.0.0';
(async () => {
  console.log('Web');
  await require(path.join(ROOT, 'cuentas')).addUser('prueba', 'clave1234'); await wait(700);
  // una IA de mentira: «ok» contesta bien, «500» falla siempre
  const G = { mode: '500', n: 0 };
  const gem = http.createServer((q, r) => { q.resume(); q.on('end', () => { G.n++;
    if (G.mode === '500') { r.writeHead(500, { 'Content-Type': 'application/json' }); return r.end('{"error":{"message":"Internal error"}}'); }
    r.writeHead(200, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ title: 'El streamer gana la partida en el último segundo', highlight: [1], emoji: '', streamer: '', format: 'horizontal' }) }] } }] }));
  }); });
  await new Promise(r => gem.listen(0, r));
  const PYZ = path.join(os.tmpdir(), 'cx-python-windows.zip'); fs.writeFileSync(PYZ, Buffer.alloc(3 * 1024 * 1024, 7));
  const env = { ...process.env, PYWIN: PYZ, PORT, YTDLP: 'true', GEMINI_KEY: 'x', GEMINI_URL: 'http://localhost:' + gem.address().port, ELEVENLABS_KEY: '', LIMITE_POR_PERSONA: '1' };
  let srv = spawn('node', [path.join(ROOT, 'server.js')], { env, stdio: 'ignore' });
  const b = await chromium.launch();
  const open = async (vp, extra) => {
    const ctx = await b.newContext({ viewport: vp, userAgent: UA_APP, ...(extra || {}) }); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await p.goto(U + '/'); await p.fill('#p', 'clave1234'); await Promise.all([p.waitForNavigation(), p.press('#p', 'Enter')]); await p.waitForTimeout(2500);
    return p;
  };
  try {
    await wait(1500);
    for (const [nm, vp] of [['PC', { width: 1440, height: 900 }], ['móvil', { width: 390, height: 844 }]]) {
      const p = await open(vp);
      const m = await p.evaluate(() => ({ dom: document.getElementsByTagName('*').length, ancho: document.documentElement.scrollWidth, vw: innerWidth }));
      check(`${nm}: entra y carga sin errores`, !p.errs.length && m.dom > 1000, p.errs[0]);
      check(`${nm}: sin desplazamiento de lado`, m.ancho <= m.vw, m);
      await p.context().close();
    }
    // ---------- «En directo» en la web: ya no es «Próximamente»; dice lo que hace falta y deja elegir la carpeta ----------
    {
      const p = await open({ width: 1440, height: 900 });
      await p.evaluate(() => setHomeSec('directo')); await p.waitForTimeout(2600);
      const d = await p.evaluate(() => { const v = id => { const e = document.getElementById(id); return !!e && !e.hidden && !!e.offsetParent; };
        return { guia: v('lsWeb'), buscador: v('ls'), no: v('lsWebNo'), boton: (document.getElementById('lsWebDir') || {}).textContent, pronto: !!document.querySelector('#hnav .hi[data-sec="directo"] .hpro'),
          prox: /Próximamente/.test(document.querySelector('.hsec[data-sec="directo"]').innerText), grab: document.getElementById('grabPy').textContent.includes('GRABADOR_VERSION') }; });
      check('web: «En directo» funciona (guía, buscador y botón de carpeta; sin «Próximamente»)', d.guia && d.buscador && !d.no && /carpeta/i.test(d.boton) && !d.pronto && !d.prox && d.grab, d);
      const sb = await p.evaluate(() => { const c = document.getElementById('seSubsOn'), t = document.querySelector('#rail [data-tab="subs"]'); subTplPick('Hormozi');
        return { dis: c.disabled, pronto: /pronto|próximamente/i.test(c.closest('label').textContent + t.textContent) || !!document.querySelector('[data-tab="subs"] .hpro, .se-subt.pronto'), cartas: document.querySelectorAll('#stpBox .stp-c').length, letras: document.querySelectorAll('#stpBox .stp-f').length, guardar: !!document.querySelector('#stpBox .stp-new'), pref: localStorage.getItem('cortex-stAutoS'), puesta: subTplCur() }; });
      check('web: los subtítulos ya no son «Pronto» y el panel del clip trae plantillas de subtítulos y la letra', !sb.dis && !sb.pronto && sb.cartas >= 10 && sb.letras >= 10 && sb.guardar && sb.pref !== '0' && sb.puesta === 'Hormozi', sb);
      await p.evaluate(() => setHomeSec('ajustes')); await p.waitForTimeout(300);
      check('web: en Ajustes están los canales y la carpeta del grabador', await p.evaluate(() => !!document.querySelector('#setLiveHost #liveBox') && !!document.getElementById('liveBox').offsetParent));
      const py = await p.evaluate(async () => { const d = await navigator.storage.getDirectory(); try { await d.removeEntry('python-windows.zip'); } catch {}
        await lsWebPy(d); const f = await (await d.getFileHandle('python-windows.zip')).getFile(); let tmp = true; try { await d.getFileHandle('python-windows.zip.descargando'); } catch { tmp = false; }
        const t0 = Date.now(); await lsWebPy(d); return { size: f.size, tmp, again: Date.now() - t0 < 300 }; });
      check('web: al elegir la carpeta se deja el grabador con Python dentro (sin instalar nada)', py.size === fs.statSync(PYZ).size && !py.tmp && py.again, py);
      check('web: «En directo» sin errores', !p.errs.length, p.errs[0]);
      await p.screenshot({ path: path.join(os.tmpdir(), 'cx-web-directo.png') });
      await p.context().close();
      const m = await open({ width: 375, height: 812 }, { isMobile: true, hasTouch: true });
      await m.evaluate(() => setHomeSec('directo')); await m.waitForTimeout(2600);
      check('web en el móvil: «En directo» explica que hace falta un ordenador', await m.evaluate(() => { const e = document.getElementById('lsWebNo'); return !e.hidden && !!e.offsetParent && document.getElementById('ls').hidden; }));
      await m.context().close();
    }
    // ---------- menú del móvil (375 px): no lo tapa el contenido y se llega a todas las secciones y a «Salir» ----------
    {
      const p = await open({ width: 375, height: 812 }, { isMobile: true, hasTouch: true });
      const vis = () => p.evaluate(() => {
        const n = document.getElementById('hnav'), r = n.getBoundingClientRect(), c = document.querySelector('#home .home-in').getBoundingClientRect();
        const seen = el => { if (!el || !el.offsetParent) return false; const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; if (y < 0 || y > innerHeight) return 'fuera'; const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); };
        return { navBottom: Math.round(r.bottom), contTop: Math.round(c.top), ancho: document.documentElement.scrollWidth, open: n.classList.contains('open'),
          items: [...n.querySelectorAll('.hi[data-sec]')].map(x => [x.dataset.sec, seen(x)]), salir: seen(n.querySelector('.hfoot a')), boton: seen(document.getElementById('hMenuBtn')), nuevo: seen(n.querySelector('.hnew')) };
      });
      let v = await vis();
      check('móvil: el contenido empieza debajo del menú (antes lo tapaba)', v.contTop >= v.navBottom - 1 && v.navBottom < 90, { menu: v.navBottom, contenido: v.contTop });
      check('móvil: arriba se ven «Nuevo clip» y el botón del menú', v.boton === true && v.nuevo === true && !v.open);
      await p.tap('#hMenuBtn'); await p.waitForTimeout(300); v = await vis();
      const need = ['inicio', 'plantillas', 'marca', 'ajustes'];   // versión de pruebas: sin Replicar, Reacciones ni Qué peta
      const llega = async sel => p.evaluate(s => { const el = document.querySelector(s); if (!el || !el.offsetParent) return false; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === el || el.contains(t)); }, sel);
      const ok = []; for (const k of need) ok.push([k, await llega(`#hnav .hi[data-sec="${k}"]`)]);
      check('móvil: al abrir el menú se llega a todas las secciones', v.open && ok.every(x => x[1] === true), ok.filter(x => x[1] !== true).map(x => x[0]).join(', ') || need.length + ' secciones');
      check('móvil: en el menú está «Salir»', await llega('#hnav .hfoot a') === true && await p.evaluate(() => document.querySelector('#hnav .hfoot a').getAttribute('href')) === '/salir');
      check('móvil: con el menú abierto no hay desplazamiento de lado', (await vis()).ancho <= 375, (await vis()).ancho);
      await p.tap('#hnav .hi[data-sec="ajustes"]'); await p.waitForTimeout(400); v = await vis();
      const aj = await p.evaluate(() => ({ sec: !document.querySelector('#homeClient .hsec[data-sec="ajustes"]').hidden, txt: document.querySelector('#homeClient .hsec[data-sec="ajustes"]').innerText, adv: document.querySelector('.set-adv') ? 'sí' : 'none', tog: document.querySelector('.set-adv') ? 'sí' : 'none' }));
      check('móvil: al elegir una sección va a ella y el menú se recoge', aj.sec && !v.open && v.contTop >= v.navBottom - 1);
      check('móvil: no hay editor avanzado (se quitó entero)', aj.tog === 'none' && !/Editor avanzado/.test(aj.txt));
      check('web: en Ajustes no salen cosas del PC (CapCut, claves, datos de clips)', !/CapCut|Claves de la IA|datos de clips|Gemini|ElevenLabs/i.test(aj.txt) && /Salir/.test(aj.txt), aj.txt.slice(0, 80));
      check('móvil: sin errores', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // ---------- lo que no es de la web no va en la web ----------
    {
      const page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8'), pc = fs.readFileSync(path.join(ROOT, 'app-files', 'Cortex.html'), 'utf8');
      // desde que el directo funciona en la web, el grabador va dentro de las dos (Cortex lo deja en la carpeta que elijas)
      check('web y PC: llevan el grabador (Python y .bat) para dejarlo en la carpeta', /GRABADOR_VERSION = \d+/.test(page) && page.includes('chcp 65001') && /GRABADOR_VERSION = \d+/.test(pc) && pc.includes('chcp 65001'));
      check('web: sin «Descargar datos de mis clips», «Limpiar CapCut» ni «Claves de la IA»', !/Descargar datos de mis clips|Descargar los datos de clips|Claves de la IA|t: 'Limpiar CapCut'/.test(page) && /Descargar datos de mis clips/.test(pc) && /Claves de la IA/.test(pc));
      check('web: Replicar un viral no habla del Grabador del PC', !/Los enlaces los descarga el Grabador Cortex/.test(page) && /Los enlaces los descarga el Grabador Cortex/.test(pc));
      check('se llama «Editor avanzado» en todas partes', !/Editor completo/.test(page.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')));
    }
    // ---------- la IA falla: el clip no se queda «preparándose» ----------
    {
      const p = await open({ width: 1440, height: 900 }); G.mode = '500';
      await p.evaluate(() => newClip()); await p.waitForTimeout(500);
      // un enlace que no se puede descargar: el motivo se queda escrito bajo el campo, una sola vez
      await p.fill('#ezLinkUrl', 'https://example.com/clip/1'); await p.click('#ezLinkGo');
      await p.waitForSelector('#ezLinkInfo .ez-linkerr', { timeout: 15000 }).catch(() => {});
      const le = await p.evaluate(() => { const e = document.querySelector('#ezLinkInfo .ez-linkerr'); return e ? e.textContent : null; });
      check('enlace que falla: el motivo queda escrito y no se repite', !!le && /No se pudo descargar/.test(le) && (le.match(/No se pudo descargar/gi) || []).length === 1, le);
      await p.setInputFiles('#ezFile', tone()); const t0 = Date.now();
      await p.waitForFunction(() => !document.getElementById('stEd').hidden && typeof stPend !== 'undefined' && stPend === 'quick', null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(2500);
      const mid = await p.evaluate(() => ({ pend: stPend, dis: $('seExp').disabled, txt: $('seExp').textContent.trim() }));
      check('IA caída: mientras la IA trabaja, «Exportar» ya se puede pulsar', mid.pend === 'quick' && !mid.dis && mid.txt === 'Exportar', mid);
      await p.waitForFunction(() => stPend == null, null, { timeout: 60000 }).catch(() => {});
      await p.waitForTimeout(1200);
      const end = await p.evaluate(() => ({ pend: stPend, dis: $('seExp').disabled, txt: $('seExp').textContent.trim(), s: $('seS').textContent.trim(), visto: (() => { const r = $('seS').getBoundingClientRect(), t = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return !!t && ($('seS') === t || $('seS').contains(t)); })(), cc: getComputedStyle($('seCC')).display }));
      const secs = (Date.now() - t0) / 1000;
      check('IA caída: deja de intentarlo en menos de un minuto (antes, más de 5)', end.pend == null && secs < 60, secs.toFixed(0) + ' s');
      check('IA caída: «Exportar» queda encendido', !end.dis && end.txt === 'Exportar', end);
      check('IA caída: el motivo se ve en el panel del clip', /La IA no está disponible/.test(end.s) && /exportar/.test(end.s) && end.visto, end.s);
      check('web: «Abrir en CapCut» no se ve', end.cc === 'none', end.cc);
      const gem = await p.evaluate(() => { const o = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const e = n.parentElement; if (/Gemini/.test(n.nodeValue) && e && !e.closest('script,style') && e.getClientRects().length) o.push(n.nodeValue.trim().slice(0, 60)); } return o; });
      check('web: en lo que se ve no pone «Gemini» (se dice «la IA»)', !gem.length, gem.slice(0, 3));
      // sin título: el relleno «Texto predeterminado» no se exporta ni da nombre al archivo
      const ex = await p.evaluate(() => { exporting = true; let t; try { t = S0().title; } finally { exporting = false; } return { enExport: t, enVista: S0().title, registro: clipLogSnap().titulo }; });
      check('sin título, el vídeo no lleva «Texto predeterminado» (ni la ficha del panel)', ex.enExport === '' && ex.enVista === 'Texto predeterminado' && ex.registro === '', ex);
      const dl = p.waitForEvent('download', { timeout: 90000 }).catch(() => null);
      await p.click('#seExp'); const d = await dl; await p.waitForTimeout(800);
      const post = await p.evaluate(() => ({ s: $('seS').textContent, toast: $('toast').hidden ? '' : $('toast').textContent }));
      check('se exporta aunque la IA haya fallado, y el archivo no se llama «Texto predeterminado»', !!d && /^Clip de Cortex\.\w+$/.test(d.suggestedFilename()), d ? d.suggestedFilename() : 'sin descarga');
      check('web: tras exportar no habla del directo y sale un solo aviso', /Exportado/.test(post.s) && !/directo/.test(post.s) && !/Exportado/.test(post.toast), post);
      check('IA caída: sin errores de la página', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // ---------- se acaba el cupo del día: lo dice y no reintenta ----------
    {
      G.mode = 'ok'; G.n = 0;
      const p = await open({ width: 1440, height: 900 });
      await p.evaluate(() => newClip()); await p.waitForTimeout(500);
      await p.setInputFiles('#ezFile', tone()); const t0 = Date.now();
      await p.waitForFunction(() => !document.getElementById('stEd').hidden && typeof stPend !== 'undefined' && stPend === 'quick', null, { timeout: 15000 }).catch(() => {});
      await p.waitForFunction(() => stPend == null, null, { timeout: 60000 }).catch(() => {});
      await p.waitForTimeout(1200);
      const end = await p.evaluate(() => ({ pend: stPend, dis: $('seExp').disabled, s: $('seS').textContent.trim() }));
      check('cupo agotado: no se queda esperando (antes reintentaba más de 10 min)', end.pend == null && (Date.now() - t0) / 1000 < 45, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
      check('cupo agotado: dice que es el límite de hoy y deja exportar', /límite/.test(end.s) && /mañana/i.test(end.s) && !end.dis, end.s);
      check('cupo agotado: a la IA solo llegó la petición que cabía', G.n === 1, G.n);
      await p.context().close();
    }
    // ---------- la sesión caduca: se dice y se ofrece volver a entrar (antes: «La clave de Gemini no es válida») ----------
    {
      const p = await open({ width: 1440, height: 900 });
      await p.context().clearCookies();
      const r = await p.evaluate(async () => { try { await geminiJSON([{ text: 'hola' }], 0); return 'respondió'; } catch (e) { return e.message; } });
      await p.waitForTimeout(300);
      const s = await p.evaluate(() => { const d = document.getElementById('cxSesion'); return d ? { txt: d.innerText, btn: d.querySelector('button').textContent } : null; });
      check('sesión caducada: lo dice y ofrece volver a entrar', /sesión ha caducado/.test(r) && !/clave|BADKEY/i.test(r) && s && /sesión ha caducado/.test(s.txt) && /Volver a entrar/.test(s.btn), r);
      await Promise.all([p.waitForNavigation(), p.click('#cxSesion button')]);
      check('…y el botón lleva a la pantalla de entrar', await p.evaluate(() => !!document.querySelector('form[action="/entrar"]')));
      await p.context().close();
    }
  } finally { await b.close(); srv.kill(); gem.close(); }
  const r = result(); console.log(`  ${r.oks} bien, ${r.fails} mal`); process.exit(r.fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
