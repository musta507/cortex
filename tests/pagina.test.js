// Cortex del PC (app-files/Cortex.html), sin internet: lo que más se ha roto o lo que más importa.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { TMP, PC, tone, reac, check, result, openWithClip } = require('./comun');

const exportBlob = p => p.evaluate(async () => {
  const o = await doExport(); if (!o) return { err: $('eStatus').textContent };
  const u = new Uint8Array(await o.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return { b64: btoa(s), mode: o.mode, size: o.blob.size };
});

(async () => {
  console.log('Página (versión del PC)');
  const b = await chromium.launch();
  try {
    // carga
    {
      const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort());
      await p.goto(PC); await p.waitForTimeout(1500);
      check('carga sin errores y sin internet', !errs.length, errs[0]);
      const fonts = await p.evaluate(async () => { const o = []; for (const f of ['Figtree', 'Inter', 'Montserrat', 'Anton', 'Poppins', 'Bebas Neue', 'Archivo', 'TikTok Sans', 'Cortex Sans']) { const l = await document.fonts.load('700 20px "' + f + '"'); if (!l.length) o.push(f); } return o; });
      check('todas las letras van dentro (sin Google Fonts)', !fonts.length, fonts.join(', '));
      check('lleva su número de versión', await p.evaluate(() => +document.querySelector('meta[name=cortex-build]').content > 0));
      await ctx.close();
    }
    // vista previa: no trabaja en reposo y se pinta cuando algo cambia
    {
      const p = await openWithClip(b); await p.evaluate(() => vid.pause()); await p.waitForTimeout(800);
      const n = await p.evaluate(async () => { let n = 0; const d0 = draw; draw = function (...a) { n++; return d0.apply(this, a); }; await new Promise(r => setTimeout(r, 2000)); draw = d0; return n; });
      check('en pausa casi no repinta (antes 60 veces por segundo)', n <= 8, n + ' veces en 2 s');
      const px = () => p.evaluate(() => { const d = ctx.getImageData(0, 0, W, H).data; let h = 0; for (let i = 0; i < d.length; i += 4099) h = (h * 31 + d[i]) | 0; return h; });
      const a = await px(); await p.evaluate(() => { $('title').value = 'CAMBIO DESDE EL PROGRAMA'; }); await p.waitForTimeout(700);
      check('un cambio hecho por el programa se ve', a !== await px());
      await p.evaluate(() => { vid.currentTime = 4; }); await p.waitForTimeout(700);
      check('un salto en el vídeo se ve', await p.evaluate(() => $('time').textContent.startsWith('00:04')));
      check('sin errores en el editor', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // rendimiento: la vista previa no se pinta más de 30 veces por segundo al reproducir, el panel no copia la imagen si no cambia,
    // y con el editor abierto encima del directo el directo baja de calidad y lo de detrás se queda quieto (y vuelve al cerrarlo)
    {
      const p = await openWithClip(b); await p.evaluate(() => vid.pause()); await p.waitForTimeout(600);
      const play = await p.evaluate(async () => { let n = 0; const d0 = draw; draw = function (...a) { n++; return d0.apply(this, a); }; vid.currentTime = 0.5; await sleep(300); await vid.play(); n = 0; const t0 = performance.now(); await sleep(2000); const el = (performance.now() - t0) / 1000; vid.pause(); draw = d0; return { porSeg: +(n / el).toFixed(1), tope: pvFps(), modo: perfMode() }; });
      check('al reproducir, la vista previa se pinta como mucho 30 veces por segundo (no tantas como dé la pantalla)', play.porSeg > 2 && play.porSeg <= 32 && play.tope <= 30 && play.modo === 'auto', play);
      const modos = await p.evaluate(() => { const g = () => [perfMode(), pvFps()].join(':'); const o = [g()]; localStorage.setItem('cortex-perf', 'alto'); o.push(g()); localStorage.setItem('cortex-perf', 'bajo'); o.push(g() + ':' + perfLow()); localStorage.removeItem('cortex-perf'); PERF.slow = true; o.push(g() + ':' + perfLow()); PERF.slow = false; return o.join(' | ') + ' | ' + !!$('setPerfSel'); });
      check('ajuste «Rendimiento»: automático 30, alto 60, bajo 24; y en automático baja solo si el ordenador va justo', modos === 'auto:30 | alto:60 | bajo:24:true | auto:24:true | true', modos);
      const pan = await p.evaluate(async () => {
        await sleep(600); stPend = null; $('stEd').hidden = false; cancelAnimationFrame(stEdRaf); stEdLoop(); await sleep(900);
        const x = $('seCv').getContext('2d'), d0 = x.drawImage; let n = 0; x.drawImage = function (...a) { n++; return d0.apply(this, a); };
        let dn = 0; const dr = draw; draw = function (...a) { dn++; return dr.apply(this, a); };
        await sleep(2000); const quieto = n, pintado = dn; $('title').value = 'OTRO TÍTULO'; $('title').dispatchEvent(new Event('input', { bubbles: true })); await sleep(700); x.drawImage = d0; draw = dr;
        return { quieto, pintado, conCambio: n - quieto };
      });
      check('el panel del clip, en pausa y sin cambios, no repinta la vista previa (y con un cambio, sí)', pan.quieto <= 6 && pan.pintado <= 8 && pan.conCambio >= 1, pan);
      const lv = await p.evaluate(async () => {
        const o = {}; $('home').hidden = true; $('livePage').hidden = false; stPend = null; $('stEd').hidden = false;
        lvHls = { levels: [{ height: 160 }, { height: 360 }, { height: 480 }, { height: 720 }, { height: 1080 }], nextLevel: -1 };
        o.abierto = [edOnLive(), edCovered(), lvEditCap(), lvHls.nextLevel];
        localStorage.setItem('cortex-perf', 'bajo'); o.bajo = [lvEditCap(), lvHls.nextLevel]; localStorage.setItem('cortex-perf', 'alto'); o.alto = [lvEditCap(), lvHls.nextLevel]; localStorage.removeItem('cortex-perf'); lvEditCap();
        // la línea de tiempo del editor de detrás (que no se ve) no se rehace mientras el panel está abierto
        tlSig = ''; await sleep(500); o.detras = tlSig === '';
        stPend = 'prep'; o.vacio = [edOnLive(), lvEditCap(), lvHls.nextLevel]; stPend = null; lvEditCap();
        $('stEd').hidden = true; o.cerrado = [edOnLive(), lvEditCap(), lvHls.nextLevel];
        $('livePage').hidden = true; await sleep(500); o.vuelve = tlSig !== '' && !edCovered();
        lvHls = null; return o;
      });
      check('con el editor abierto encima del directo, el directo baja a 720p (360p en «bajo»; en «alto» no se toca) y lo de detrás se queda quieto',
        JSON.stringify(lv.abierto) === '[true,true,3,3]' && JSON.stringify(lv.bajo) === '[1,1]' && JSON.stringify(lv.alto) === '[null,-1]' && lv.detras, lv);
      check('con el editor vacío o al cerrarlo, el directo vuelve a su calidad y la línea de tiempo de detrás vuelve a funcionar', JSON.stringify(lv.vacio) === '[false,null,-1]' && JSON.stringify(lv.cerrado) === '[false,null,-1]' && lv.vuelve, lv);
      const px = await p.evaluate(() => {
        const sr = srcRange; Object.defineProperty(vid, 'duration', { value: 150, configurable: true }); srcRange = () => [45, 105];
        const r = pxRange(); PX.a = r[0]; PX.b = r[1]; const dentro = pxCovers(); srcRange = () => [30, 105]; const fuera = pxCovers();
        srcRange = sr; delete vid.duration; const corto = pxRange(); PX.a = 0; PX.b = 1e9;
        return { r, dentro, fuera, corto: corto[0] === 0 && Math.abs(corto[1] - vid.duration) < 0.01 };
      });
      check('la copia ligera para arrastrar solo cubre el trozo del clip (con margen), se rehace si lo alargas, y en clips cortos es entera', px.r[0] === 41 && px.r[1] === 109 && px.dentro && !px.fuera && px.corto, px);
      const jl = await p.evaluate(async () => {
        let txt = '{"a":1}\n{"a":2}\n', mod = 1, leidas = 0;
        const fake = { getFileHandle: async () => ({ getFile: async () => ({ size: txt.length, lastModified: mod, text: async () => { leidas++; return txt; } }) }) };
        const fa = fileAt; fileAt = async () => (await fake.getFileHandle()).getFile();
        const S = { h: fake }; const r1 = await lvJsonl(S, 'segments.jsonl'), r2 = await lvJsonl(S, 'segments.jsonl');
        txt += '{"a":3}\n'; mod = 2; const r3 = await lvJsonl(S, 'segments.jsonl'); fileAt = fa;
        return [r1.length, r2 === r1, r3.length, leidas].join(',');
      });
      check('con varios directos, los archivos de cada grabación solo se vuelven a leer si han cambiado', jl === '2,true,3,2', jl);
      check('sin errores con los cambios de rendimiento', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // toda la web fluida: sin efecto cristal salvo en «Alto», la vista previa no se pinta si no se ve, listas por tandas,
    // el panel del directo no se rehace si no cambia nada y el vídeo del directo no sigue por detrás
    {
      const p = await openWithClip(b); await p.evaluate(() => vid.pause()); await p.waitForTimeout(600);
      const fx = await p.evaluate(async () => {
        const bf = () => { $('home').hidden = false; const els = [...document.querySelectorAll('.hnav,.hbento>*,.rcard,.agent,header,.rail,.insp')]; const n = els.filter(e => { const c = getComputedStyle(e); return (c.backdropFilter && c.backdropFilter !== 'none') || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none'); }).length; $('home').hidden = true; return [els.length > 5, n]; };
        const cls = () => document.documentElement.className.split(/\s+/).filter(x => x.startsWith('fx-')).sort().join(',');
        const o = {}; PERF_UI.low = false; localStorage.removeItem('cortex-perf'); perfFx(); o.auto = [cls(), ...bf()];
        localStorage.setItem('cortex-perf', 'alto'); perfFx(); o.alto = [cls(), ...bf()];
        localStorage.setItem('cortex-perf', 'bajo'); perfFx(); $('home').hidden = false; o.bajo = [cls(), getComputedStyle(document.querySelector('.hnav .hi')).transitionDuration, getComputedStyle(document.querySelector('.hsec:not([hidden])')).animationName]; $('home').hidden = true;
        localStorage.removeItem('cortex-perf'); PERF_UI.low = true; perfFx(); o.justo = cls(); PERF_UI.low = false; perfFx(); o.fin = cls();
        return o;
      });
      check('efecto cristal: en «Automático» ninguna superficie desenfoca lo de detrás; en «Alto» vuelve', fx.auto[0] === '' && fx.auto[1] && fx.auto[2] === 0 && fx.alto[0] === 'fx-alto' && fx.alto[2] > 3, fx);
      check('«Bajo» (o «Automático» con el ordenador justo): sin transiciones ni animaciones de entrada', fx.bajo[0] === 'fx-bajo' && fx.bajo[1] === '0s' && fx.bajo[2] === 'none' && fx.justo === 'fx-bajo' && fx.fin === '', fx);
      const un = await p.evaluate(async () => {
        const cuenta = async () => { let n = 0; const d0 = draw; draw = function (...a) { n++; return d0.apply(this, a); }; const t0 = performance.now(); while (performance.now() - t0 < 1300) { document.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 40 })); document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Shift' })); await sleep(40); } draw = d0; return n; };
        await sleep(1700); $('home').hidden = false; await sleep(200); const inicio = await cuenta();
        $('home').hidden = true; await sleep(100); const editor = await cuenta();
        return { inicio, editor, oculto: [pvUnseen()], visto: (() => { $('home').hidden = false; const a = pvUnseen(); $('livePage').hidden = false; $('home').hidden = true; const b2 = pvUnseen(); $('stEd').hidden = false; const c = pvUnseen(); $('stEd').hidden = true; $('livePage').hidden = true; return [a, b2, c]; })() };
      });
      check('con el inicio (o el directo) delante, la vista previa del editor no se repinta con cada tecla o vuelta de rueda', un.inicio <= 2 && un.editor >= 8 && un.oculto[0] === false && JSON.stringify(un.visto) === '[true,true,false]', un);
      const rec = await p.evaluate(async () => {
        const cl = clients[0], px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', old = projIndex;
        projIndex = []; for (let i = 0; i < 100; i++) projIndex.push({ id: 'pf' + i, client: cl.id, name: 'Clip ' + i, time: Date.now() - i * 1000, thumb: px });
        $('home').hidden = false; renderHome(); setHomeSec('inicio'); const n1 = $('recents').querySelectorAll('.rcard:not(.rnew)').length, bt = $('recents').querySelector('.rec-more'), txt = bt && bt.textContent;
        const im = $('recents').querySelector('.rcard:not(.rnew) img'), lazy = im && im.loading === 'lazy' && im.decoding === 'async';
        bt.click(); const n2 = $('recents').querySelectorAll('.rcard:not(.rnew)').length;
        $('home').scrollTop = $('home').scrollHeight; await sleep(700); $('home').scrollTop = $('home').scrollHeight; await sleep(700); $('home').scrollTop = $('home').scrollHeight; await sleep(700);
        const n3 = $('recents').querySelectorAll('.rcard:not(.rnew)').length, fin = !$('recents').querySelector('.rec-more');
        recQ = 'clip 99'; renderHome(); const busca = $('recents').querySelectorAll('.rcard:not(.rnew)').length; recQ = ''; projIndex = old; renderHome(); $('home').hidden = true;
        return { n1, txt, lazy, n2, n3, fin, busca };
      });
      check('«Tus clips» se pinta por tandas: 30 al abrir, más con el botón o al llegar al final, y el buscador busca en todos', rec.n1 === 30 && /Ver más clips \(70\)/.test(rec.txt || '') && rec.lazy && rec.n2 === 54 && rec.n3 === 100 && rec.fin && rec.busca === 1, rec);
      const cat = await p.evaluate(async () => {
        const now = Date.now() / 1000, it0 = CT.items, pa = ezPref('ctAccs'), pt = ezPref('ctThr'), pw = ezPref('ctWin');
        CT.items = []; for (let i = 0; i < 130; i++) CT.items.push({ id: 'k' + i, url: 'https://www.tiktok.com/@cuenta/video/' + i, acc: 'cuenta', desc: 'd', ts: now - i * 600, views: 1000 + i * 10, likes: 1, dur: 20, thumb: '' });
        ezPref('ctAccs', JSON.stringify(['@cuenta'])); ezPref('ctThr', '0'); ezPref('ctWin', 'all');
        ctListRender(); const n1 = document.querySelectorAll('#ctList .ct-c').length; await sleep(400); const n2 = document.querySelectorAll('#ctList .ct-c').length;
        ctListRender(); CT.items = []; ctListRender(); await sleep(250); const vacio = document.querySelectorAll('#ctList .ct-c').length;
        CT.items = it0; ezPref('ctAccs', pa || '[]'); ezPref('ctThr', pt || '0'); ezPref('ctWin', pw || 'all'); return { n1, n2, vacio };
      });
      check('el Catálogo se pinta por tandas (48 al momento y el resto enseguida) y una lista nueva corta la anterior', cat.n1 === 48 && cat.n2 === 130 && cat.vacio === 0, cat);
      const lv = await p.evaluate(async () => {
        const now = Date.now() / 1000, mk = () => ({ getFileHandle: async () => { throw new Error('no'); }, getDirectoryHandle: async () => { throw new Error('no'); } });
        const mom = i => ({ id: 'mm' + i, src: 'clipper', t0: now - 500 + i * 30, t1: now - 480 + i * 30, at: now - 470 + i * 30, conf: 0.7, who: 'c' + i, info: 'c' + i + ': algo', url: 'https://www.tiktok.com/@c/video/73' + String(1e15 + i) });
        ezPref('critOff', '[]'); liveSessions = { w: { name: 'w', h: mk(), on: true, segs: [{ t0: now - 600, t1: now }], moments: [mom(1), mom(2), mom(3)], clippers: [], status: { slug: 'westcol', started: now - 600, updated: now, live: true } } };
        liveWant = ['westcol']; lvFocus = 'westcol'; livePoll = async () => {}; liveMini = () => {};
        $('home').hidden = true; $('livePage').hidden = false; stMode.full('tr'); liveRender(); await sleep(50);
        const c1 = document.querySelector('#lvMoments .lv-card'), n1 = document.querySelectorAll('#lvMoments .lv-card').length;
        liveRender(); liveRender(); const mismo = document.querySelector('#lvMoments .lv-card') === c1;
        liveSessions.w.moments = [...liveSessions.w.moments, mom(4)]; liveRender(); const n2 = document.querySelectorAll('#lvMoments .lv-card').length, otro = document.querySelector('#lvMoments .lv-card') !== c1;
        // escondido: queda pendiente y se pinta al volver
        $('livePage').hidden = true; liveSessions.w.moments = [...liveSessions.w.moments, mom(5)]; liveRender(); const n3 = document.querySelectorAll('#lvMoments .lv-card').length, due = liveRenderDue;
        $('livePage').hidden = false; await sleep(80); const n4 = document.querySelectorAll('#lvMoments .lv-card').length;
        // en «Manual» las tarjetas no se ven: no se montan; al pasar a «Con IA» salen al momento
        stMode.full('stage'); liveSessions.w.moments = [...liveSessions.w.moments, mom(6)]; liveRender(); const n5 = document.querySelectorAll('#lvMoments .lv-card').length;
        stMode.full('tr'); const n6 = document.querySelectorAll('#lvMoments .lv-card').length; stMode.full('stage');
        // el vídeo del directo no sigue por detrás: a los 4 s de salir del panel se suelta; en «Alto» no; al volver se reconecta
        let dest = 0; const hls = () => ({ destroy() { dest++; }, levels: [] });
        lvHls = hls(); lvHlsUrl = 'x'; $('livePage').hidden = true; lvBg.since = 0; lvBg.off = false; lvBgTick(); const aun = dest; lvBg.since = Date.now() - 5000;
        localStorage.setItem('cortex-perf', 'alto'); lvBgTick(); const alto = dest; localStorage.removeItem('cortex-perf'); lvBgTick(); const fuera = [dest, lvHls === null, lvHlsUrl === '', lvBg.off];
        let mini = 0; liveMini = () => { mini++; }; $('livePage').hidden = false; await sleep(80); const vuelve = [lvBg.off, mini >= 1];
        $('livePage').hidden = true; lvLoadOff(); liveSessions = {}; return { n1, mismo, n2, otro, n3, due, n4, n5, n6, aun, alto, fuera, vuelve };
      });
      check('el panel del directo no rehace las tarjetas si no ha cambiado nada, y sí cuando llega un momento nuevo', lv.n1 === 3 && lv.mismo && lv.n2 === 4 && lv.otro, lv);
      check('con el panel escondido queda pendiente y se pinta al volver; en «Manual» las tarjetas no se montan hasta pasar a «Con IA»', lv.n3 === 4 && lv.due && lv.n4 === 5 && lv.n5 === 5 && lv.n6 === 6, lv);
      check('el vídeo del directo se suelta a los 4 s de salir del panel (en «Alto» no) y al volver se conecta otra vez', lv.aun === 0 && lv.alto === 0 && JSON.stringify(lv.fuera) === '[1,true,true,true]' && JSON.stringify(lv.vuelve) === '[false,true]', lv);
      const ph = await p.evaluate(async () => { $('home').hidden = true; $('livePage').hidden = true; $('stEd').hidden = true; tlSig = ''; vid.currentTime = 3; await sleep(700); const e = $('playhead'); return { tr: e.style.transform, left: e.style.left, x: Math.round(e.getBoundingClientRect().left - e.parentNode.getBoundingClientRect().left), want: Math.round(tlPad + 3 * pps()) }; });
      check('la aguja de la línea de tiempo se mueve con transform y cae en su sitio', /translateX\(/.test(ph.tr) && !ph.left && Math.abs(ph.x + 1 - ph.want) <= 2, ph);
      check('sin errores con la web fluida', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // exportar: normal y con el compresor atascado
    {
      const p = await openWithClip(b);
      const r = await exportBlob(p);
      check('exporta un clip', !!r.b64 && r.size > 100000, r.mode || r.err);
      fs.writeFileSync(path.join(TMP, 'export.mp4'), Buffer.from(r.b64 || '', 'base64'));
      await p.context().close();
      const p2 = await openWithClip(b, { init: () => { let n = 0; const of = VideoEncoder.prototype.flush; VideoEncoder.prototype.flush = function () { return ++n === 1 ? new Promise(() => {}) : of.call(this); }; } });
      const t = Date.now(); const r2 = await exportBlob(p2);
      check('si el compresor se atasca, termina con otro intento', !!r2.b64, ((Date.now() - t) / 1000).toFixed(0) + ' s, ' + (r2.mode || r2.err));
      await p2.context().close();
    }
    // ajustes de exportación: ventana con tamaño, fotogramas, formato, calidad y sonido; lo elegido se usa de verdad y se recuerda
    {
      const { execFileSync } = require('child_process');
      const probe = (r, name) => { const f = path.join(TMP, name); fs.writeFileSync(f, Buffer.from(r.b64 || '', 'base64'));
        try { const [codec, w, h, fr, n] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,nb_read_frames', '-of', 'csv=p=0', f]).toString().trim().split(','); return { codec, w: +w, h: +h, fps: Math.round(eval(fr)), n: +n }; } catch (e) { return { err: String(e.message).slice(0, 80) }; } };
      const corto = p => p.evaluate(() => { window.EXD = { secs: 2 }; });   // exportaciones de 2 s: se comprueba el archivo, no la paciencia
      const p = await openWithClip(b); await corto(p);
      const d0 = await p.evaluate(() => ({ cfg: JSON.stringify(expCfg), def: JSON.stringify(EXP_DEF), br: expBitrate(), fps: expFps(30), z: expSize(), viejos: !!($('quality') || $('fps') || $('seQ')) }));
      check('sin tocar nada se exporta como siempre: 1080×1920, 30 fps, H.264 a 22 Mb/s', d0.cfg === d0.def && d0.br === 22e6 && d0.fps === 30 && d0.z.w === 1080 && d0.z.h === 1920 && !d0.viejos, d0);
      await p.click('#expCfg'); await p.waitForFunction(() => window.__expSup && expSrc.fps > 0); await p.waitForTimeout(150);
      const ui = await p.evaluate(async () => {
        const bk = $('xpBk'), on = n => (bk.querySelector(`input[name="${n}"]:checked`) || {}).value, r = (n, v) => bk.querySelector(`input[name="${n}"][value="${v}"]`);
        const real = {}; for (const [k, list] of [['hevc', ['hvc1.1.6.L123.B0', 'hev1.1.6.L123.B0']], ['av1', ['av01.0.09M.08', 'av01.0.08M.08']]]) { real[k] = false; for (const codec of list) for (const hw of [1, 0]) { const c = { codec, width: 1080, height: 1920, framerate: 30, bitrate: 16e6 }; if (hw) c.hardwareAcceleration = 'prefer-hardware'; try { if ((await VideoEncoder.isConfigSupported(c)).supported) real[k] = true; } catch {} } }
        return { abierta: !bk.hidden && $('xpCard').getAttribute('role') === 'dialog' && $('xpCard').getAttribute('aria-modal') === 'true' && bk.contains(document.activeElement),
          marcado: [on('xpRes'), on('xpFps'), on('xpCodec'), on('xpQ'), on('xpAud'), on('xpSpd')].join(' '), pre: [...bk.querySelectorAll('[data-pre].on')].map(x => x.dataset.pre).join(),
          f60: r('xpFps', 60).disabled, f50: r('xpFps', 50).disabled, f24: r('xpFps', 24).disabled, fH: $('xpFpsH').textContent,
          real, hevcOff: r('xpCodec', 'hevc').disabled, av1Off: r('xpCodec', 'av1').disabled, codecH: $('xpCodecH').textContent,
          peso: $('xpSize').textContent, sum: $('xpSum').textContent, letra: getComputedStyle($('xpCard')).fontFamily, may: [...bk.querySelectorAll('legend,b,small,span,p,strong')].some(e => getComputedStyle(e).textTransform === 'uppercase') };
      });
      check('el engranaje abre la ventana de ajustes con lo de siempre marcado', ui.abierta && ui.marcado === '1080 30 auto rec 320 fast' && ui.pre === 'tiktok' && /1080 × 1920 · 30 fps · H\.264/.test(ui.sum), ui);
      check('60 y 50 fps no se pueden elegir si el vídeo va a 30 (y se dice por qué)', ui.f60 && ui.f50 && !ui.f24 && /va a 30 fps/.test(ui.fH), ui.fH);
      check('solo se ofrecen los formatos que este ordenador puede comprimir', ui.hevcOff === !ui.real.hevc && ui.av1Off === !ui.real.av1 && (ui.real.hevc || /H\.265.*no lo.* admite/.test(ui.codecH)), { real: ui.real, hevcOff: ui.hevcOff, av1Off: ui.av1Off });
      check('la ventana va con Inter y sin rótulos en mayúsculas', /Inter/.test(ui.letra) && !ui.may, ui.letra);
      // el peso cambia al momento; 720p pesa la mitad
      await p.click('label.xp-c:has(input[name="xpRes"][value="720"])'); await p.waitForTimeout(100);
      const u2 = await p.evaluate(() => ({ peso: $('xpSize').textContent, sum: $('xpSum').textContent, btn: $('expCfgT').textContent, se: $('seCfgT').textContent, pre: [...$('xpBk').querySelectorAll('[data-pre].on')].length }));
      const mb = t => parseFloat(String(t).replace(/[^\d,]/g, '').replace(',', '.'));
      check('al elegir 720p baja el peso estimado y el botón lo dice', mb(u2.peso) < mb(ui.peso) * 0.6 && /720 × 1280/.test(u2.sum) && /^720p/.test(u2.btn) && u2.btn === u2.se, u2);
      // teclado: las flechas cambian la opción, el tabulador no se sale y Esc cierra y devuelve el foco
      await p.focus('input[name="xpAud"]:checked'); await p.keyboard.press('ArrowLeft');
      let dentro = true; for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); if (!await p.evaluate(() => $('xpBk').contains(document.activeElement))) dentro = false; }
      await p.keyboard.press('Escape');
      const k = await p.evaluate(() => ({ cerrada: $('xpBk').hidden, foco: document.activeElement && document.activeElement.id, audio: expCfg.audio }));
      check('se maneja con el teclado: flechas, tabulador dentro de la ventana y Esc para cerrar', dentro && k.cerrada && k.foco === 'expCfg' && k.audio === 192, { dentro, ...k });
      const r7 = await exportBlob(p), v7 = probe(r7, 'export-720.mp4');
      check('a 720p sale un MP4 de 720×1280', v7.w === 720 && v7.h === 1280 && v7.codec === 'h264', v7.err || r7.err || v7);
      const a7 = await p.evaluate(async () => { const a = await pickAudioEncoder(); return a && a.cfg.bitrate; });
      check('el sonido no pasa de lo elegido (192 kb/s)', a7 > 0 && a7 <= 192000, a7);
      // fotogramas
      await p.evaluate(() => expSet({ fps: 24 }));
      const r24 = await exportBlob(p), v24 = probe(r24, 'export-24.mp4');
      check('a 24 fps sale a 24 (2 s = 48 fotogramas)', v24.fps === 24 && Math.abs(v24.n - 48) <= 2 && v24.w === 720, v24.err || r24.err || v24);
      await p.evaluate(() => expSet({ fps: 60, res: '1080' }));
      const r60 = await exportBlob(p), v60 = probe(r60, 'export-60.mp4');
      check('nunca más fotogramas que el original: 60 sobre un vídeo de 30 sale a 30', v60.fps === 30 && Math.abs(v60.n - 60) <= 2 && v60.w === 1080 && v60.h === 1920, v60.err || r60.err || v60);
      // calidad a mano y ajustes rápidos
      await p.evaluate(() => expOpen('top')); await p.click('label.xp-c:has(input[name="xpQ"][value="custom"])'); await p.fill('#xpMb', '6'); await p.waitForTimeout(100);
      const cu = await p.evaluate(() => ({ br: expBitrate(), visible: !$('xpMbW').hidden, peso: $('xpSize').textContent }));
      await p.click('[data-pre="light"]'); const lg = await p.evaluate(() => JSON.stringify([expCfg.res, expCfg.fps, expCfg.q, expBitrate()]));
      await p.click('[data-pre="max"]'); const mx = await p.evaluate(() => JSON.stringify([expCfg.res, expCfg.fps, expCfg.q, expBitrate()]));
      check('calidad personalizada en Mb/s y ajustes rápidos (ligero y máxima)', cu.br === 6e6 && cu.visible && lg === '["720",30,"rec",11000000]' && mx === '["1080",30,"max",45000000]', { cu, lg, mx });
      // se recuerda al volver a abrir Cortex
      await p.click('[data-pre="light"]'); await p.click('#xpOk'); await p.reload(); await p.waitForTimeout(1200);
      const rec = await p.evaluate(() => ({ cfg: [expCfg.res, expCfg.fps, expCfg.q, expCfg.audio].join(' '), btn: $('expCfgT').textContent, guardado: !!localStorage.getItem('cortex-expCfg') }));
      check('lo elegido se recuerda al volver a abrir', rec.cfg === '720 30 rec 192' && /^720p · 30 fps/.test(rec.btn) && rec.guardado, rec);
      await p.evaluate(() => { $('home').hidden = true; expOpen('top'); $('xpDef').click(); });
      check('«Restablecer» vuelve a lo de siempre', await p.evaluate(() => JSON.stringify(expCfg) === JSON.stringify(EXP_DEF) && expBitrate() === 22e6));
      check('sin errores en los ajustes de exportación', !p.errs.length, p.errs[0]);
      await p.context().close();
      // un ordenador que no comprime ni H.265 ni AV1: no se ofrecen, y si venían elegidos de otro ordenador se vuelve a H.264
      const p2 = await openWithClip(b, { init: () => { try { localStorage.setItem('cortex-expCfg', JSON.stringify({ res: '720', codec: 'hevc' })); } catch {} const of = VideoEncoder.isConfigSupported.bind(VideoEncoder); VideoEncoder.isConfigSupported = c => /^(hvc1|hev1|av01)/.test(c.codec) ? Promise.resolve({ supported: false, config: c }) : of(c); } });
      await corto(p2); await p2.evaluate(() => expOpen('top')); await p2.waitForFunction(() => window.__expSup); await p2.waitForTimeout(150);
      const no = await p2.evaluate(() => { const r = v => $('xpBk').querySelector(`input[name="xpCodec"][value="${v}"]`); return { hevc: r('hevc').disabled, av1: r('av1').disabled, cfg: expCfg.codec, res: expCfg.res, marcado: $('xpBk').querySelector('input[name="xpCodec"]:checked').value, h: $('xpCodecH').textContent }; });
      check('formatos que el ordenador no admite: apagados, con su motivo, y lo elegido vuelve a H.264', no.hevc && no.av1 && no.cfg === 'auto' && no.res === '720' && no.marcado === 'auto' && /H\.265 y AV1: tu ordenador no los admite/.test(no.h), no);
      await p2.keyboard.press('Escape'); await p2.evaluate(() => { expCfg.codec = 'hevc'; });   // aunque se colara, la exportación no se rompe
      const rh = await exportBlob(p2), vh = probe(rh, 'export-sin-hevc.mp4');
      check('si se pide un formato que no hay, exporta en H.264 en vez de fallar', vh.codec === 'h264' && vh.w === 720, vh.err || rh.err || vh);
      await p2.context().close();
      // el panel sencillo («Tu clip») tiene el mismo botón
      const p3 = await openWithClip(b);
      const se = await p3.evaluate(() => { const b = $('seCfg'); if (!b) return { falta: true }; b.click(); const ok = !$('xpBk').hidden; $('xpX').click(); return { ok, cerrada: $('xpBk').hidden, txt: $('seCfgT').textContent }; });
      check('«Tu clip» abre los mismos ajustes', se.ok && se.cerrada && /1080p · 30 fps/.test(se.txt), se);
      await p3.context().close();
    }
    // palabras malas: silencio corto en el centro de la palabra
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); });
      await p.evaluate(() => { allWords = [{ text: 'hola', start: 1, end: 1.3 }, { text: 'mierda', start: 2.0, end: 2.4 }]; clipMeta.wordMode = 'word'; $('seAdv').open = true; renderFlags(); });
      await p.evaluate(() => { try { seTabSet('mas'); } catch {} });
      await p.click('#seFlags .fl-scan'); await p.waitForFunction(() => clipMeta.flagsDone && !flagsMsg, null, { timeout: 30000 });
      await p.evaluate(() => { for (const f of clipMeta.flags) { f.on = true; flagMuteSync(f); } });
      const m = await p.evaluate(() => mutes.map(x => [x.s, x.e]));
      check('encuentra la palabra y la silencia solo por el centro', m.length === 1 && m[0][0] > 2.0 && m[0][1] < 2.4 && m[0][1] - m[0][0] < 0.3, m);
      await p.context().close();
    }
    // palabras malas: cómo se escucha el clip (por internet si hay clave; el modelo de voz del PC solo de respaldo, una sola descarga, sin colgarse)
    {
      // una IA de voz de mentira que se porta como la de verdad: pide los archivos del modelo, los guarda en el almacén del navegador y avisa del progreso (también al leerlos ya guardados)
      const TJS_FALSO = `
        export const env = {};
        export async function pipeline(task, model, o) {
          if (globalThis.__colgar) return new Promise(() => {});
          const suf = o.dtype === 'q8' ? '_quantized' : '', cb = o.progress_callback || (() => {});
          const c = await caches.open('transformers-cache');
          for (const f of ['config.json', 'onnx/encoder_model' + suf + '.onnx', 'onnx/decoder_model_merged' + suf + '.onnx']) {
            const u = 'https://huggingface.co/' + model + '/resolve/main/' + f;
            let r = await c.match(u);
            if (!r) { r = await fetch(u); if (!r.ok) throw new Error('Could not locate file: "' + u + '".'); await c.put(u, r.clone()); }
            const b = new Uint8Array(await r.arrayBuffer());
            for (const k of [0.3, 0.6, 1]) { cb({ status: 'progress', name: model, file: f, loaded: Math.round(b.length * k), total: b.length }); await new Promise(z => setTimeout(z, 60)); }
          }
          const fn = async (audio, q) => audio.length < 16000 * 5 ? { text: '', chunks: [] } : ({ text: ' hola mierda', chunks: [{ text: ' hola', timestamp: [1, 1.3] }, { text: ' mierda', timestamp: [2, 2.4] }] });   // (solo «oye» el clip entero, no los trozos de repaso)
          fn.dispose = async () => {}; return fn;
        }`;
      const abrir = async (p) => {
        await p.evaluate(() => { $('home').hidden = true; ezPref('antiRot', '0'); });
        await p.setInputFiles('#file', tone()); await p.waitForTimeout(2500);
        await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); $('seAdv').open = true; window.__msgs = []; const f0 = flagsBusy; flagsBusy = m => { if (m) window.__msgs.push(m); return f0(m); }; renderFlags(); });
      };
      const buscar = async (p, ms = 30000) => { await p.evaluate(() => { try { seTabSet('mas'); } catch {} }); await p.click('#seFlags .fl-scan'); await p.waitForFunction(() => !flagsMsg && (clipMeta.flagsDone || flagsErr), null, { timeout: ms }); };
      const estado = p => p.evaluate(() => ({ msgs: window.__msgs.slice(), err: flagsErr, flags: (clipMeta.flags || []).map(f => ({ w: f.w, s: f.s, e: f.e, on: f.on, ws: f.ws })), filas: document.querySelectorAll('#seFlags .fl-row').length, tapado: !$('ezBusy').hidden, boton: !document.querySelector('#seFlags .fl-scan').disabled, mem: whMem() }));
      // pulsar el altavoz de la palabra la silencia; volver a pulsarlo la deja oír
      const silenciar = async p => { await p.click('#seFlags .fl-row .fl-tg'); const on = await p.evaluate(() => mutes.map(x => [x.s, x.e])); await p.click('#seFlags .fl-row .fl-tg'); const off = await p.evaluate(() => mutes.length); return { on, off }; };
      const red = async (ctx, o = {}) => {   // internet de mentira: cuenta lo que se pide
        const n = { tjs: 0, hf: 0, onnx: 0, grande: 0, gem: 0, el: 0 }, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
        await ctx.route(/cdn\.jsdelivr\.net\/npm\/@huggingface/, r => { n.tjs++; return o.sinRed ? r.abort() : r.fulfill({ status: 200, headers: cors, contentType: 'text/javascript', body: TJS_FALSO }); });
        await ctx.route(/huggingface\.co/, r => { n.hf++; const u = r.request().url(); if (/\.onnx/.test(u)) n.onnx++; if (/large/.test(u)) n.grande++; return o.sinRed ? r.abort() : r.fulfill({ status: 200, headers: cors, contentType: /json$/.test(u) ? 'application/json' : 'application/octet-stream', body: /json$/.test(u) ? '{}' : Buffer.alloc(200000, 1) }); });
        await ctx.route(/generativelanguage\.googleapis\.com/, r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); n.gem++;
          return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ words: [{ w: 'mierda', s: 2.0, e: 2.4, cat: 'palabrota', lvl: 'alta' }], risky: [] }) }] } }] }) }); });
        await ctx.route(/api\.elevenlabs\.io/, r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); n.el++;
          return o.elMal ? r.fulfill({ status: 401, headers: cors, contentType: 'application/json', body: JSON.stringify({ detail: { status: 'quota_exceeded', message: 'quota exceeded' } }) })
            : r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ words: [{ text: 'hola', start: 1, end: 1.3, type: 'word' }, { text: ' ', start: 1.3, end: 2, type: 'spacing' }, { text: 'mierda', start: 2.0, end: 2.4, type: 'word' }, ...(o.dos ? [{ text: 'puta', start: 2.4, end: 2.8, type: 'word' }] : [])] }) }); });
        return n;
      };
      // 1) sin claves: la primera vez descarga el modelo de voz (uno pequeño), encuentra la palabra y deja silenciarla
      {
        const p = await openWithClip(b), n = await red(p.context());
        await abrir(p); await buscar(p);
        const e1 = await estado(p), s1 = await silenciar(p);
        check('sin claves: la primera vez descarga un modelo de voz pequeño (nunca el grande) y lo dice', n.onnx >= 2 && n.grande === 0 && e1.msgs.some(m => /Descargando el modelo de voz \(solo esta vez\)/.test(m)) && e1.msgs.some(m => /guardado en tu PC \(ya no se vuelve a descargar\)/.test(m)), { n, msgs: e1.msgs.slice(0, 8) });
        check('sin claves: encuentra la palabra, sale en la lista y se puede silenciar y volver a dejar', e1.flags.length === 1 && e1.flags[0].w === 'mierda' && e1.filas === 1 && !e1.tapado && s1.on.length === 1 && s1.on[0][0] >= 1.9 && s1.on[0][1] <= 2.6 && s1.off === 0, { flags: e1.flags, s1 });
        check('el modelo que ha funcionado queda apuntado para la próxima vez', Object.keys(e1.mem.ok).length === 1 && !Object.keys(e1.mem.no).length, e1.mem);
        // 2) se cierra y se vuelve a abrir Cortex: el modelo ya no se descarga
        const antes = { ...n };
        await p.reload(); await p.waitForTimeout(1200); await abrir(p); await buscar(p);
        const e2 = await estado(p);
        check('la segunda vez (tras cerrar y abrir) no se descarga el modelo: sale del PC y el mensaje lo dice', n.hf === antes.hf && n.onnx === antes.onnx && n.tjs === antes.tjs + 1 && !e2.msgs.some(m => /Descargando/.test(m)) && e2.msgs.some(m => /guardado en tu PC \(no se descarga nada\)/.test(m)) && e2.flags.length === 1, { antes, n, msgs: e2.msgs.slice(0, 8) });
        // y en la misma sesión, pulsar otra vez no vuelve ni a leerlo
        await p.evaluate(() => { window.__msgs = []; allWords = []; clipMeta.subR = null; });
        await p.evaluate(() => { try { seTabSet('mas'); } catch {} });
        await p.click('#seFlags .fl-scan'); await p.waitForFunction(() => window.__msgs.length && !flagsMsg && clipMeta.flagsDone, null, { timeout: 30000 });
        const e3 = await estado(p);
        check('pulsar otra vez en la misma sesión no vuelve a cargar el modelo', n.hf === antes.hf && n.tjs === antes.tjs + 1 && e3.msgs.some(m => /Transcribiendo/.test(m)) && !e3.msgs.some(m => /Descargando|Cargando el modelo/.test(m)) && e3.flags.length === 1, e3.msgs.slice(0, 6));
        check('sin errores buscando palabras con la IA del ordenador', !p.errs.length, p.errs[0]);
        await p.context().close();
      }
      // 3) con clave de Gemini: se escucha por internet y no se descarga ningún modelo
      {
        const p = await openWithClip(b, { init: () => { try { localStorage.setItem('cortex-gemini', 'CLAVE-DE-PRUEBA'); } catch {} } }), n = await red(p.context());
        await abrir(p); await buscar(p);
        const e = await estado(p), s = await silenciar(p);
        check('con clave de Gemini no se descarga ningún modelo: lo escucha la IA por internet', n.tjs === 0 && n.hf === 0 && n.gem >= 1 && !e.msgs.some(m => /modelo de voz/.test(m)), { n, msgs: e.msgs });
        check('con Gemini: encuentra la palabra y deja silenciarla', e.flags.length === 1 && e.flags[0].w === 'mierda' && e.filas === 1 && s.on.length === 1 && s.on[0][0] < 2.4 && s.on[0][1] > 2.0 && s.off === 0, { flags: e.flags, s });
        await p.context().close();
      }
      // 4) con clave de ElevenLabs: lo mismo, con el momento exacto de cada palabra
      {
        const p = await openWithClip(b, { init: () => { try { localStorage.setItem('cortex-eleven', 'CLAVE-DE-PRUEBA'); } catch {} } }), n = await red(p.context());
        await abrir(p); await buscar(p);
        const e = await estado(p), s = await silenciar(p);
        check('con clave de ElevenLabs no se descarga ningún modelo', n.tjs === 0 && n.hf === 0 && n.el === 1, n);
        check('con ElevenLabs: encuentra la palabra con su momento exacto y la silencia por el centro', e.flags.length === 1 && e.flags[0].w === 'mierda' && e.flags[0].ws != null && s.on.length === 1 && s.on[0][0] > 1.95 && s.on[0][1] < 2.45 && s.on[0][1] - s.on[0][0] < 0.35 && s.off === 0, { flags: e.flags, s });
        await p.context().close();
      }
      // 5) ElevenLabs sin saldo y con clave de Gemini: pasa a Gemini, sin modelo
      {
        const p = await openWithClip(b, { init: () => { try { localStorage.setItem('cortex-eleven', 'CLAVE-DE-PRUEBA'); localStorage.setItem('cortex-gemini', 'CLAVE-DE-PRUEBA'); } catch {} } }), n = await red(p.context(), { elMal: true });
        await abrir(p); await buscar(p);
        const e = await estado(p);
        check('si ElevenLabs no tiene saldo se pasa a Gemini (tampoco descarga modelo) y no se insiste con ElevenLabs', n.tjs === 0 && n.hf === 0 && n.el === 1 && n.gem >= 1 && e.flags.length === 1 && await p.evaluate(() => !elReady()), { n, e });
        await p.context().close();
      }
      // dos palabras malas seguidas son dos (antes la segunda se perdía por «ya estaba»)
      {
        const p = await openWithClip(b, { init: () => { try { localStorage.setItem('cortex-eleven', 'CLAVE-DE-PRUEBA'); } catch {} } }); await red(p.context(), { dos: true });
        await abrir(p); await buscar(p);
        const e = await estado(p); await p.locator('#seFlags .fl-tools button', { hasText: 'Silenciar todas' }).click();
        const m = await p.evaluate(() => mutes.map(x => [x.s, x.e]));
        check('dos palabras malas seguidas salen las dos y «Silenciar todas» silencia las dos', e.flags.length === 2 && e.filas === 2 && e.flags[1].w === 'puta' && m.length === 2 && m[1][0] > 2.4 && m[1][1] < 2.85, { flags: e.flags, m });
        await p.context().close();
      }
      // 6) sin claves y sin internet: mensaje claro enseguida, nada se queda cargando
      {
        const p = await openWithClip(b), n = await red(p.context(), { sinRed: true });
        await abrir(p); const t0 = Date.now(); await buscar(p, 20000);
        const e = await estado(p);
        check('sin internet: sale el motivo y qué hacer, y no se queda cargando', Date.now() - t0 < 15000 && n.tjs === 1 && /No he podido escuchar el clip/.test(e.err || '') && /internet/.test(e.err) && !/\.\./.test(e.err) && !e.tapado && e.boton && /No he podido escuchar/.test(await p.evaluate(() => document.querySelector('#seFlags .fl-err').textContent)) && !Object.keys(e.mem.no).length, { ms: Date.now() - t0, e });
        await p.context().close();
      }
      // 7) el modelo de voz se queda colgado al arrancar: se corta, se dice y no se repite sin fin
      {
        const p = await openWithClip(b), n = await red(p.context());
        await abrir(p); await p.evaluate(() => { window.__colgar = true; WH_LIM.prep = 1500; });
        // (el modelo consta como ya guardado: así lo que se vigila es que arranque, no la descarga)
        await p.evaluate(async () => { const c = await caches.open('transformers-cache'); for (const m of ['onnx-community/whisper-base_timestamped', 'Xenova/whisper-base', 'onnx-community/whisper-small_timestamped']) for (const f of ['encoder_model_quantized.onnx', 'encoder_model.onnx']) await c.put('https://huggingface.co/' + m + '/resolve/main/onnx/' + f, new Response('x')); });
        const t0 = Date.now(); await buscar(p, 30000);
        const e = await estado(p);
        check('si el modelo de voz se cuelga al arrancar: se corta solo, lo dice y queda apuntado para no repetirlo', Date.now() - t0 < 20000 && /no arranca/.test(e.err || '') && !e.tapado && e.boton && Object.keys(e.mem.no).length === 2, { ms: Date.now() - t0, e });
        await p.context().close();
      }
      // 8) generar subtítulos sigue el mismo orden: ElevenLabs → Gemini → modelo pequeño del PC (nunca el grande, ni con tarjeta gráfica)
      {
        const frases = async (ctx, n) => ctx.route(/generativelanguage\.googleapis\.com/, r => { const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); n.frases = (n.frases || 0) + 1;
          return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ frases: [{ s: 1.0, e: 2.4, t: 'hola qué tal' }, { s: 3.0, e: 4.5, t: 'esto es Gemini' }] }) }] } }] }) }); });
        const subs = p => p.evaluate(async () => { const ok = await doTranscribe(); return { ok, n: captions.length, txt: captions.map(c => c.words.map(w => w.text.trim()).join(' ')).join(' | '), stt: clipMeta.stt || '', err: trErr }; });
        const GPU = () => { try { Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => ({}) }, configurable: true }); } catch {} };
        // a) con clave de ElevenLabs: solo ElevenLabs
        { const p = await openWithClip(b, { init: GPU }), n = await red(p.context()); await frases(p.context(), n);
          await p.evaluate(() => { localStorage.setItem('cortex-eleven', 'sk_prueba'); localStorage.setItem('cortex-gemini', 'AIza_prueba'); });
          const r = await subs(p);
          check('subtítulos con clave de ElevenLabs: los hace ElevenLabs y no se carga ningún modelo en el PC', r.ok && r.n > 0 && /hola/.test(r.txt) && r.stt === 'elevenlabs' && n.el === 1 && !n.frases && n.hf === 0, { r, n });
          await p.context().close(); }
        // b) sin ElevenLabs (o si falla) y con Gemini: los hace Gemini, sin modelo en el PC
        { const p = await openWithClip(b, { init: GPU }), n = await red(p.context(), { elMal: true }); await frases(p.context(), n);
          await p.evaluate(() => { localStorage.setItem('cortex-gemini', 'AIza_prueba'); });
          const r = await subs(p);
          await p.evaluate(() => { localStorage.setItem('cortex-eleven', 'sk_prueba'); elOff = 0; captions = []; allWords = []; });
          const r2 = await subs(p);
          check('subtítulos sin ElevenLabs y con Gemini: los hace Gemini y no se carga ningún modelo en el PC', r.ok && /esto es Gemini/.test(r.txt) && r.stt === 'gemini' && n.frases >= 1 && n.hf === 0, { r, n });
          check('si ElevenLabs falla, los subtítulos pasan a Gemini (tampoco carga modelo)', r2.ok && /esto es Gemini/.test(r2.txt) && r2.stt === 'gemini' && n.el >= 1 && n.hf === 0, { r2, n });
          await p.context().close(); }
        // c) sin ninguna clave y con tarjeta gráfica: el modelo pequeño, nunca el enorme
        { const p = await openWithClip(b, { init: GPU }), n = await red(p.context());
          const r = await subs(p); const gpu = await p.evaluate(() => hasWebGPU());
          check('subtítulos sin claves (con tarjeta gráfica): modelo pequeño del PC, nunca el enorme', gpu && r.ok && r.n > 0 && /hola/.test(r.txt) && n.onnx >= 1 && n.grande === 0 && n.gem === 0, { r, n, gpu });
          check('la lista de modelos para subtítulos no lleva el grande', await p.evaluate(() => WH_SUBS.length >= 2 && !WH_SUBS.some(m => /large/.test(m.id)) && /small/.test(WH_SUBS[0].id)));
          await p.context().close(); }
      }
    }
    // subtítulos: ya sin «Pronto»; plantillas, «la mía» y la letra (se ve en el vídeo y sale en la exportación)
    {
      const p = await openWithClip(b);
      await p.click('#rail [data-tab="subs"]'); await p.waitForTimeout(400);
      const tab = await p.evaluate(() => ({ abierta: !document.querySelector('.tabp[data-tab="subs"]').hidden, arriba: document.querySelector('.tabp[data-tab="subs"]').firstElementChild.id, cartas: document.querySelectorAll('#stpTab .stp-c').length, letras: document.querySelectorAll('#stpTab .stp-f').length,
        pronto: /pronto|próximamente/i.test(document.querySelector('#rail [data-tab="subs"]').textContent + $('seSubsOn').closest('label').textContent) || !!document.querySelector('[data-tab="subs"].pronto, [data-tab="subs"] .hpro, .se-subt.pronto'), aviso: /llegan pronto/.test(document.body.innerText), pref: ezPref('stAutoS') }));
      check('la pestaña Subtítulos se abre (sin «Pronto», y sin apagar los subtítulos a la fuerza) con las plantillas y la letra arriba del todo', tab.abierta && tab.arriba === 'stpTab' && tab.cartas >= 10 && tab.letras >= 10 && !tab.pronto && !tab.aviso && tab.pref !== '0', tab);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); }); await p.waitForTimeout(800);
      const sw = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
        allWords = [{ text: ' hola', start: 0, end: 2 }, { text: ' qué', start: 2, end: 3 }, { text: ' tal', start: 3, end: 4 }, { text: ' mundo', start: 4, end: 5.5 }]; buildCaptions(); trk.caps.hide = false; clipMeta.noSubs = false;
        const c = $('seSubsOn'), dis = c.disabled; await w(900);
        c.click(); await w(300); const off = [ezPref('stAutoS'), trk.caps.hide]; c.click(); await w(500); const on = [ezPref('stAutoS'), trk.caps.hide, captions.length];
        ezPref('stAutoS', '1'); return { dis, off, on }; });
      check('el interruptor de subtítulos se puede apagar y encender', !sw.dis && sw.off[0] === '0' && sw.off[1] === true && sw.on[0] === '1' && sw.on[1] === false && sw.on[2] > 0, sw);
      await p.evaluate(async () => { await document.fonts.load('900 40px "TikTok Sans"'); await document.fonts.load('900 40px "Montserrat"'); window.__px = () => { draw(1, true); const d = ctx.getImageData(0, Math.round(H * .25), W, Math.round(H * .55)).data; let h = 0; for (let i = 0; i < d.length; i += 28) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; }; });
      const h0 = await p.evaluate(() => (subTplPick('Blanco con sombra'), window.__px()));
      await p.evaluate(() => { try { seTabSet('subs'); } catch {} });
      await p.click('#stpBox .stp-c[data-n="Hormozi"]'); await p.waitForTimeout(300);
      const ap = await p.evaluate(() => { const s = S0(), c = document.querySelector('#stpBox .stp-c[data-n="Hormozi"]'); return { upper: s.upper, hl: s.hl, hlColor: s.hlColor, stroke: s.strokeOn, wpc: $('wpc').value, caps: captions.length, on: c.classList.contains('on'), unica: document.querySelectorAll('#stpBox .stp-c.on').length, meta: clipMeta.subTpl, h: window.__px() }; });
      check('al pulsar una plantilla de subtítulos se pone en el clip al momento y queda marcada', ap.upper && ap.hl && ap.hlColor === '#ffe600' && ap.stroke && ap.wpc === '2' && ap.caps === 2 && ap.on && ap.unica === 1 && ap.meta === 'Hormozi' && ap.h !== h0, { ap, h0 });
      const todas = await p.evaluate(() => { const mal = [], hs = new Set(); for (const n of Object.keys(SUB_BUILTIN)) { subTplPick(n); if (subTplCur() !== n) mal.push(n); hs.add(window.__px()); } return { n: Object.keys(SUB_BUILTIN).length, mal, distintas: hs.size }; });
      check('las plantillas de serie (10 o más) se aplican enteras y cada una se ve distinta en el vídeo', todas.n >= 10 && !todas.mal.length && todas.distintas === todas.n, todas);
      // la letra: fuente, tamaño, color y color de la palabra que suena
      const h1 = await p.evaluate(() => (subTplPick('Blanco con sombra'), window.__px()));
      await p.click('#stpBox .stp-f[data-v="TikTok Sans|900"]'); await p.waitForTimeout(200);
      const f1 = await p.evaluate(() => ({ font: S0().subFont, on: document.querySelector('#stpBox .stp-f[data-v="TikTok Sans|900"]').classList.contains('on'), tab: document.querySelector('#stpTab .stp-f[data-v="TikTok Sans|900"]').classList.contains('on'), h: window.__px(), cur: subTplCur() }));
      check('cambiar la letra se ve al instante en el vídeo (y en lo que se exporta)', f1.font === 'TikTok Sans' && f1.on && f1.tab && f1.h !== h1 && f1.cur === '', { f1, h1 });
      const l2 = await p.evaluate(async () => { const r = document.querySelector('#stpBox .stp-size'); r.value = 120; r.dispatchEvent(new Event('input', { bubbles: true })); const hs = window.__px();
        document.querySelector('#stpBox .stp-sw[data-k="subColor"] button[data-c="#ffe600"]').click(); const hc = window.__px();
        document.querySelector('#stpBox .stp-sw[data-k="hlColor"] button[data-c="#4ade80"]').click(); const hh = window.__px();
        await new Promise(z => setTimeout(z, 900)); const s = S0(), pj = JSON.stringify(getProject());
        return { size: s.subSize, color: s.subColor, hl: s.hl, hlColor: s.hlColor, hs, hc, hh, guardado: /"subFont":"TikTok Sans\|900"/.test(pj) && /"subSize":"120"/.test(pj) && /"subColor":"#ffe600"/.test(pj) && /"hlColor":"#4ade80"/.test(pj), mine: clipMeta.subMine === true }; });
      check('tamaño, color y color de la palabra que suena: se ven en el vídeo y se guardan con el clip', l2.size === 120 && l2.color === '#ffe600' && l2.hl && l2.hlColor === '#4ade80' && new Set([f1.h, l2.hs, l2.hc, l2.hh]).size === 4 && l2.guardado && l2.mine, l2);
      const ex = await exportBlob(p);
      check('el clip con esos subtítulos se exporta', !ex.err && ex.size > 20000, ex.err || ex.size);
      // guardar como mi plantilla, dejarla por defecto y borrarla
      await p.click('#stpBox .stp-new'); await p.fill('#stpBox .stp-save input', 'La mía'); await p.click('#stpBox .stp-save .primary'); await p.waitForTimeout(500);
      const sv = await p.evaluate(async () => { const g = await kv.get('subtpls'), c = document.querySelector('#stpBox .stp-c[data-n="La mía"]'); return { mem: !!subTpls['La mía'], kv: !!(g && g.tpls['La mía'] && g.tpls['La mía'].subFont === 'TikTok Sans|900' && g.tpls['La mía'].subSize === '120'), carta: !!c, borrar: !!(c && c.querySelector('.stp-del')), on: !!(c && c.classList.contains('on')), serie: !!document.querySelector('#stpBox .stp-c[data-n="Hormozi"] .stp-del'), tab: !!document.querySelector('#stpTab .stp-c[data-n="La mía"]') }; });
      check('«Guardar la mía» guarda el estilo actual con su nombre y sale junto a las de serie (solo las tuyas se pueden borrar)', sv.mem && sv.kv && sv.carta && sv.borrar && sv.on && !sv.serie && sv.tab, sv);
      const rep = await p.evaluate(async () => { document.querySelector('#stpBox .stp-new').click(); const i = document.querySelector('#stpBox .stp-save input'); i.value = 'Hormozi'; document.querySelector('#stpBox .stp-save .primary').click(); await new Promise(z => setTimeout(z, 300)); return document.querySelector('#stpBox .stp-msg').textContent; });
      check('no deja guardar la tuya con el nombre de una de serie', /Ya hay una de serie/.test(rep), rep);
      await p.evaluate(() => document.querySelector('#stpBox .stp-c[data-n="La mía"] .stp-fix').click()); await p.waitForTimeout(400);
      const df = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const fijo = subDef, estrella = document.querySelector('#stpBox .stp-c[data-n="La mía"]').classList.contains('fix');
        subTplPick('Caja negra'); await ezApplyFormat('horizontal'); await w(300); const conserva = subTplCur();   // cambio de formato en el mismo clip: se quedan los subtítulos que le pusiste
        clipMeta = {}; subTplSet(subTplFull(SUB_BUILTIN['Pequeño y limpio'])); await ezApplyFormat('horizontal'); await w(300); const nuevo = subTplCur();   // clip nuevo: tu plantilla por defecto
        return { fijo, estrella, conserva, nuevo, font: S0().subFont, size: S0().subSize }; });
      check('una plantilla se puede dejar por defecto: los clips nuevos salen con ella, y cambiar de formato no te quita la que elegiste', df.fijo === 'La mía' && df.estrella && df.conserva === 'Caja negra' && df.nuevo === 'La mía' && df.font === 'TikTok Sans' && df.size === 120, df);
      await p.reload(); await p.waitForTimeout(1500);
      const rl = await p.evaluate(() => ({ mem: !!subTpls['La mía'], def: subDef, carta: !!document.querySelector('#stpBox .stp-c[data-n="La mía"].fix') }));
      check('tus plantillas de subtítulos y la de por defecto siguen ahí al volver a abrir Cortex', rl.mem && rl.def === 'La mía' && rl.carta, rl);
      await p.evaluate(() => document.querySelector('#stpBox .stp-c[data-n="La mía"] .stp-del').click()); await p.waitForTimeout(200); await p.click('.ok-card .ok-yes'); await p.waitForTimeout(500);
      const dl = await p.evaluate(async () => { const g = await kv.get('subtpls'); return { mem: !!subTpls['La mía'], def: subDef, kv: !!(g && g.tpls['La mía']), carta: !!document.querySelector('.stp .stp-c[data-n="La mía"]'), serie: document.querySelectorAll('#stpBox .stp-c').length }; });
      check('borrar la tuya la quita (y deja de ser la de por defecto); las de serie siguen', !dl.mem && dl.def === null && !dl.kv && !dl.carta && dl.serie >= 10, dl);
      check('sin errores en las plantillas de subtítulos', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // plantilla guardada con todo colocado
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); await applyPreset(PRESETS.find(x => x.name === 'Título y subtítulos')); });
      await p.evaluate(() => { setRange('zoom', +$('zoom').value + 25); logoPos.x = 200; logoPos.y = 1500; });
      const snap = () => p.evaluate(() => JSON.stringify([$('zoom').value, Math.round(logoPos.x), Math.round(logoPos.y)]));
      await p.evaluate(() => { try { seTabSet('formato'); } catch {} });
      const mine = await snap(); await p.click('#seFmtSave'); await p.waitForTimeout(400);
      await p.evaluate(async () => { await applyPreset(PRESETS.find(x => x.name === 'Podcast')); logoPos.x = 900; await applyPreset(PRESETS.find(x => x.name === 'Título y subtítulos')); });
      check('la plantilla guardada vuelve igual (zoom y logo)', mine === await snap());
      await p.context().close();
    }
    // el editor avanzado ya no existe: ni botón ni atajo
    {
      const p = await openWithClip(b); await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); });
      const hid = await p.evaluate(() => getComputedStyle($('seFull')).display === 'none');
      await p.keyboard.press('Control+Shift+E'); await p.waitForTimeout(800);
      check('sin editor avanzado: ni botón, ni Ctrl+Mayús+E, ni en el clic derecho', hid && await p.evaluate(() => !$('stEd').hidden && !document.querySelector('.set-adv') && getComputedStyle($('modeBtn')).display === 'none'), hid);
      await p.context().close();
    }
    // al volver al inicio no asoma el editor avanzado por detrás
    {
      const p = await openWithClip(b);
      await p.evaluate(() => { window.__vis = []; const q = ['#app>.center', '#insp', '#lpanel', '#tl', '.wrap>header']; const ob = () => { if (!$('home').hidden) { const v = q.filter(s => { const e = document.querySelector(s); return e && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length; }); if (v.length) window.__vis.push(v.join()); } if (window.__vis.length < 50) requestAnimationFrame(ob); }; ob(); $('homeBtn').click(); });
      await p.waitForTimeout(1200);
      const v = await p.evaluate(() => [...new Set(window.__vis)]);
      check('al volver al inicio no se ve el editor avanzado detrás', !v.length, v);
      await p.context().close();
    }
    // girar el vídeo: el recorte tapa las esquinas en los dos sentidos
    {
      const p = await openWithClip(b);
      const ok = await p.evaluate(() => { ezPref('antiRot', '1'); const res = []; for (const g of ['1', '3', '-3']) { ezPref('antiRotDeg', g); draw(2, false); const L = lastLayout, v = L.video, pl = rotPlan(v.x, v.y, v.w, v.h, { x: 0, y: 0, w: W, h: H }); const c = Math.cos(pl.th), sn = Math.sin(pl.th); let ok = true; for (const [x, y] of [[pl.C.x, pl.C.y], [pl.C.x + pl.C.w, pl.C.y], [pl.C.x, pl.C.y + pl.C.h], [pl.C.x + pl.C.w, pl.C.y + pl.C.h]]) { const X = x - pl.cx, Y = y - pl.cy; if (Math.abs(X * c + Y * sn) > pl.s * v.w / 2 + 0.01 || Math.abs(-X * sn + Y * c) > pl.s * v.h / 2 + 0.01) ok = false; } res.push(ok); } ezPref('antiRot', '0'); return res; });
      check('girar 1°, 3° y −3° no deja ver esquinas', ok.every(Boolean), ok);
      await p.context().close();
    }
    // varias cámaras: lo que ven en grande y 2–5 cámaras abajo, en tira o arriba
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); await applyPreset(PRESETS.find(x => x.name === 'Varias cámaras')); });
      await p.waitForFunction(() => !$('aiov') || $('aiov').hidden !== false, null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(3000);
      const g = await p.evaluate(() => { crops.mcT = [0, 1, 2].map(i => ({ t: { x: 0.2 + 0.22 * i, y: 0.82, w: 0.16, h: 0.16 }, fx: 0.28 + 0.22 * i, fy: 0.9 })); crops.mcC = { x: 0, y: 0, w: 1, h: 0.8 }; mcSet(3, true);
        const o = {}; for (const l of ['A', 'B', 'C']) { mcSetLay(l); draw(1, false); const L = lastLayout; o[l] = { n: 1 + L.more.length, camY: L.ir.y, seam: L.seam }; } return { o, fmt: curFmtOf() }; });
      check('varias cámaras: 3 cámaras abajo, en tira y arriba', g.fmt === 'varias' && ['A', 'B', 'C'].every(l => g.o[l].n === 3) && g.o.A.camY > 800 && g.o.B.camY > g.o.A.camY && g.o.C.camY === 0, g);
      await p.evaluate(() => { mcSetLay('A'); mcSet(5, true); });
      check('con 5 cámaras salen 5', await p.evaluate(() => { draw(1, false); return 1 + lastLayout.more.length; }) === 5);
      const r = await exportBlob(p);
      check('exporta con varias cámaras', !!r.b64, r.mode || r.err);
      check('sin errores con varias cámaras', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // un solo espacio: los antiguos clientes se juntan sin perder clips ni plantillas
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(async () => {
        await kv.set('clients', [{ id: 'ca', name: 'Pablo' }, { id: 'cb', name: 'Arz', tg: 'ca' }, { id: 'cw', name: 'WestCOL' }]);
        await kv.set('projects', [{ id: 'p1', client: 'cw', name: 'w1', time: 3 }, { id: 'p2', client: 'cw', name: 'w2', time: 2 }, { id: 'p3', client: 'ca', name: 'pablo1', time: 1 }]);
        await kv.set('tplg:cw', { overrides: { Podcast: { c: { zoom: '120' } } }, templates: { 'Mía': { c: { zoom: '111' } } } });
        await kv.set('tplg:ca', { overrides: { Podcast: { c: { zoom: '150' } } }, templates: { 'Mía': { c: { zoom: '199' } }, Otra: { c: { zoom: '101' } } } });
        await kv.set('client:ca', { live: { kick: 'pablo', clippers: '', ai: false } });
        await kv.del('mig-un-espacio'); await kv.set('mig-link-pablo-arz', 1);
      });
      await p.reload(); await p.waitForTimeout(2200);
      const o = await p.evaluate(() => ({ main: clients[0].name, cur: curClient, clips: $('recents').querySelectorAll('.rcard').length - 1, tpl: Object.keys(templates).sort(), ov: presetOverrides.Podcast.c.zoom, lista: !$('homeClients').hidden, grupos: new Set(clients.map(c => groupOf(c.id))).size }));
      check('sin clientes: todos los clips juntos y un solo juego de plantillas', o.main === 'WestCOL' && o.cur === 'cw' && o.clips === 3 && !o.lista && o.grupos === 1 && o.ov === '120' && ['Mía', 'Mía · Pablo', 'Otra', 'Podcast · Pablo'].every(n => o.tpl.includes(n)), o);
      await p.click('#hnav .hi[data-sec=ajustes]'); await p.waitForTimeout(700);
      check('los canales de Kick están en Ajustes', await p.evaluate(() => [...$('lvChans').querySelectorAll('.lv-chip')].map(x => x.textContent).join('|')).then(t => t.includes('westcol') && t.includes('pablo')));
      await p.evaluate(() => setHomeSec('reacciones')); await p.waitForTimeout(400);
      check('Marca tiene las fuentes y los logos; el agente enseña primero la acción', await p.evaluate(() => { setHomeSec('marca'); const m = !$('fnBox').closest('.hsec').hidden && $('lgBox').closest('.hsec').dataset.sec === 'marca'; setHomeSec('agente'); return m && $('agLinkGo').offsetParent === null && !!document.querySelector('.cia').offsetParent; }));   // versión de pruebas: el agente es «Próximamente»
      await p.evaluate(() => setHomeSec('reacciones')); await p.waitForTimeout(300);
      check('Reacciones es una sección del menú', await p.evaluate(() => !$('rxHome').closest('.hsec').hidden && !!$('rxHome').querySelector('#rxAdd')));
      await p.evaluate(() => setHomeSec('inicio')); await p.keyboard.press('Control+k'); await p.keyboard.type('pablo1'); await p.waitForTimeout(300);
      const found = await p.evaluate(() => [...document.querySelectorAll('.cmdk-i')].map(x => x.textContent).join('|'));
      await p.keyboard.press('Escape'); await p.keyboard.press('Control+k'); await p.keyboard.type('plantillas'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      check('el buscador (Ctrl+K) encuentra clips y lleva a las secciones', found.includes('pablo1') && await p.evaluate(() => homeSec === 'plantillas' && $('cmdk').hidden), found);
      await p.click('#hnav .hi[data-sec=ajustes]'); await p.evaluate(() => document.body.classList.remove('cx-beta')); await p.fill('#setGem', 'CLAVE-DE-PRUEBA');   // en la versión de pruebas las claves no se ven: se prueban igual
      check('versión de pruebas: en Ajustes no salen las claves de la IA', await p.evaluate(() => { document.body.classList.add('cx-beta'); const o = !$('setKeys').offsetParent; document.body.classList.remove('cx-beta'); return o; }));
      check('Ajustes: la clave puesta ahí vale para toda la app', await p.evaluate(() => getGemKey() === 'CLAVE-DE-PRUEBA' && $('gemKey').value === 'CLAVE-DE-PRUEBA' && /puesta/.test($('setGemSt').textContent)));
      await p.evaluate(() => { localStorage.removeItem('cortex-gemini'); document.body.classList.add('cx-beta'); });
      await p.click('#hnav .hmin'); check('el menú se encoge y se recuerda', await p.evaluate(() => $('home').classList.contains('navmin') && localStorage.getItem('cortex-navmin') === '1'));
      check('sin errores al juntar', !errs.length, errs[0]);
      await ctx.close();
    }
    // «¿A quién clipeas hoy?»: buscar un streamer, ver quién está en directo y entrar en su panel
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(() => { const mk = (slug, v, cat) => ({ slug, name: slug, live: true, viewers: v, title: 't', cat, started: new Date(Date.now() - 6e5).toISOString() });
        const L = [mk('westcol', 48200, 'Just Chatting'), mk('spreen', 18400, 'Minecraft'), mk('roshtein', 12200, 'Slots')];
        ksAsk = async q => q.kind === 'live' ? { items: L } : q.kind === 'canales' ? { items: q.slugs.map(s => L.find(x => x.slug === s) || { slug: s, name: s, live: false, viewers: 0 }) } : { items: L.filter(x => x.slug.includes(lvSlug(q.q))) };
        openLive = async () => { window.__opened = 1; }; });
      await p.click('#hnav .hi[data-sec=directo]'); await p.waitForTimeout(500);
      const v = await p.evaluate(() => ({ live: $('lsLive').children.length, cats: $('lsCats').children.length, home: !$('home').hidden }));
      await p.click('#lsQ'); await p.keyboard.type('spr'); await p.waitForTimeout(500); const dd = await p.evaluate(() => $('lsDd').hidden ? '' : $('lsDd').textContent);
      await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const r = await p.evaluate(async () => [window.__opened, lvFocus, (await lsMineSlugs()).includes('spreen')]);
      check('«¿A quién clipeas hoy?»: lista de directos, buscador y entrar en el panel', v.live === 3 && v.cats === 4 && v.home && /spreen/.test(dd) && r[0] === 1 && r[1] === 'spreen' && r[2], { v, dd: dd.slice(0, 60), r });
      check('sin errores en «¿A quién clipeas hoy?»', !errs.length, errs[0]);
      await ctx.close();
    }
    // Kick, Twitch y YouTube juntos: filtros por plataforma, nombres con su plataforma y un grabador antiguo que solo sabe de Kick
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      const sl = await p.evaluate(() => [lvSlug('WestCOL'), lvSlug('@westcol'), lvSlug('https://kick.com/westcol?a=1'), lvSlug('https://www.twitch.tv/Ibai'), lvSlug('twitch.tv/ibai/videos'), lvSlug('tw.ibai'), lvSlug('https://www.youtube.com/@AuronPlay/live'),
        lvUrl('westcol'), lvUrl('tw.ibai'), lvUrl('yt.auronplay'), lvShow('tw.ibai'), lvShow('westcol'), lvSlugOk('yt.auron.play'), lvSlugOk('tw.'), lvSlugOk('hola que tal')].join(' '));
      check('canales con su plataforma: nombre o enlace de Kick, Twitch y YouTube', sl === 'westcol westcol westcol tw.ibai tw.ibai tw.ibai yt.auronplay https://kick.com/westcol https://www.twitch.tv/ibai https://www.youtube.com/@auronplay/live ibai · Twitch westcol true false false', sl);
      await p.evaluate(() => { const mk = (slug, v, cat, plat) => ({ slug, name: lvNick(slug), live: true, viewers: v, title: 't', cat, plat, started: new Date(Date.now() - 6e5).toISOString() });
        const K = [mk('westcol', 48200, 'Just Chatting', 'kick'), mk('spreen', 18400, 'Minecraft', 'kick')], T = [mk('tw.ibai', 52000, 'Just Chatting', 'tw'), mk('tw.rubius', 21000, 'Minecraft', 'tw'), mk('tw.illojuan', 30100, 'GTA V', 'tw')], Y = [mk('yt.auronplay', 31000, '', 'yt')];
        window.__asked = []; ksAsk = async q => { window.__asked.push(q.kind + ':' + (q.plat || '')); return q.kind === 'live' ? (q.plat === 'yt' && window.__ytDown ? { items: [], nota: 'YouTube no contesta ahora.' } : window.__viejo ? { items: K.map(x => ({ ...x, plat: undefined })) } : { items: q.plat === 'tw' ? T : q.plat === 'yt' ? Y : K }) : q.kind === 'canales' ? { items: [] } : { items: T.filter(x => lvNick(x.slug).includes(lvNick(lvSlug(q.q)))) }; };
        openLive = async () => { window.__opened = 1; }; });
      await p.click('#hnav .hi[data-sec=directo]'); await p.waitForTimeout(600);
      const all = await p.evaluate(() => ({ n: $('lsLive').children.length, first: $('lsLive').firstChild.querySelector('strong').textContent, chips: $('lsPlats').textContent, asked: window.__asked.filter(x => x.startsWith('live')).sort().join(' '), msg: $('lsMsg').hidden }));
      await p.click('#lsPlats .tw'); await p.waitForTimeout(200);
      const tw = await p.evaluate(() => ({ n: $('lsLive').children.length, c: $('lsLive').firstChild.querySelector('.c').textContent, dots: $('lsLive').querySelectorAll('.ls-pd.tw').length, saved: localStorage.getItem('cortex-lsPlat') }));
      check('«En directo ahora»: Kick, Twitch y YouTube juntos por espectadores, y el filtro de plataforma', all.n === 6 && all.first === 'ibai' && all.chips === 'Todas6Kick2Twitch3YouTube1' && all.asked === 'live:kick live:tw live:yt' && all.msg && tw.n === 3 && tw.c === 'Twitch · Just Chatting' && tw.dots === 3 && tw.saved === 'tw', { all, tw });
      // buscar un nombre suelto: lo que encuentra el grabador y, además, usarlo tal cual en las otras plataformas
      await p.click('#lsQ'); await p.keyboard.type('rubius'); await p.waitForTimeout(600);
      const dd = await p.evaluate(() => [...$('lsDd').querySelectorAll('.ls-r small')].map(x => x.textContent.split(' · ')[0]).join(' '));
      await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const pk = await p.evaluate(async () => [window.__opened, lvFocus, (await lsMineSlugs()).join(',')]);
      check('buscador: el canal en Twitch y el mismo nombre en Kick y YouTube; se entra en el elegido', dd === 'twitch.tv/rubius kick.com/rubius youtube.com/@rubius' && pk[0] === 1 && pk[1] === 'yt.rubius' && pk[2].split(',').includes('yt.rubius'), { dd, pk });
      // YouTube no contesta: se dice en su filtro y lo demás sigue; grabador antiguo: se avisa y no se mezclan los de Kick como si fueran de Twitch
      const dn = await p.evaluate(async () => { window.__ytDown = 1; LS.by = {}; LS.live = null; await lsRender(true); await sleep(200); $('lsPlats').querySelector('.yt').click(); return [$('lsLive').textContent, $('lsPlats').querySelector('.yt em').textContent]; });
      const old = await p.evaluate(async () => { window.__ytDown = 0; window.__viejo = 1; LS.plat = ''; LS.by = {}; LS.live = null; await lsRender(true); await sleep(200); return [$('lsLive').children.length, !$('lsMsg').hidden && /grabador nuevo/.test($('lsMsg').textContent), [...$('lsLive').querySelectorAll('.ls-pd.tw')].length]; });
      check('si YouTube no contesta se dice y, con un grabador antiguo, se avisa y solo salen los de Kick', /YouTube no contesta/.test(dn[0]) && dn[1] === '!' && old[0] === 2 && old[1] && old[2] === 0, { dn, old });
      check('sin errores con las tres plataformas', !errs.length, errs[0]);
      await ctx.close();
    }
    // el panel con varios canales: se lee la grabación más nueva de CADA canal (antes solo las 6 primeras carpetas por orden alfabético,
    // y un canal que iba antes en el abecedario salía como «no está en directo» aunque se estuviera grabando)
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      const r = await p.evaluate(async () => {
        const now = Date.now() / 1000, files = {}, reads = { n: 0 };
        const dir = (name, st) => { files[name] = { 'status.json': JSON.stringify(st), 'segments.jsonl': JSON.stringify({ f: 'seg/r1_00001.mp4', t0: st.started, t1: st.started + 20 }) + '\n' }; };
        for (let i = 1; i <= 5; i++) dir('zelika_2026112' + i + '_2100', { slug: 'zelika', started: now - 86400 * (9 - i), updated: now - 86400 * (9 - i) + 3600, live: false });
        for (let i = 1; i <= 4; i++) dir('westcol_2026112' + i + '_2200', { slug: 'westcol', started: now - 86400 * (9 - i), updated: now - 86400 * (9 - i) + 3600, live: false });
        dir('absi_20261202_0045', { slug: 'absi', started: now - 600, updated: now - 5, live: true });
        dir('tw.ibai_20261202_0050', { slug: 'tw.ibai', plat: 'tw', started: now - 300, updated: now - 5, live: true });
        const fh = (d, n) => ({ kind: 'file', getFile: async () => { reads.n++; return new File([files[d][n]], n); } });
        const dh = d => ({ kind: 'directory', name: d, getFileHandle: async n => { if (!(n in files[d])) throw new DOMException('no', 'NotFoundError'); return fh(d, n); }, getDirectoryHandle: async () => { throw new DOMException('no', 'NotFoundError'); } });
        const root = { kind: 'directory', getFileHandle: async () => { throw new DOMException('no', 'NotFoundError'); }, getDirectoryHandle: async n => { if (n !== 'directos') throw new DOMException('no', 'NotFoundError');
          return { kind: 'directory', entries: async function* () { for (const d of Object.keys(files).sort().reverse()) yield [d, dh(d)]; }, getDirectoryHandle: async d => dh(d) }; } };
        getLiveDir = async () => root; liveAI = () => {}; critOff = () => new Set(['ia', 'chat', 'clipper', 'kick']);
        for (const s of ['absi', 'westcol', 'zelika', 'tw.ibai']) { const c = { id: 'c' + s, name: lvNick(s), created: 1, chan: true }; clients.push(c); await kv.set('client:' + c.id, { live: { kick: s, clippers: '', ai: false } }); }
        $('home').hidden = true; $('livePage').hidden = false; liveWant = [];
        await livePoll(); const on = Object.values(liveSessions).filter(x => x.on).map(x => x.status.slug).sort().join(',');
        const chips = [...document.querySelectorAll('.lv-cbar .lv-chip.live span')].map(x => x.textContent).sort().join(',');
        const n1 = reads.n; await livePoll(); const n2 = reads.n - n1;
        // solo un directo a la vez: del que sigues se leen sus trozos; del otro, nada hasta que lo eliges (y entonces sale «Cargando…»)
        const segsOf = sl => Object.values(liveSessions).filter(x => x.status.slug === sl).map(x => x.segs.length).join('');
        const foco = lvFocusSlug(), otro = foco === 'absi' ? 'tw.ibai' : 'absi', antes = [segsOf(foco), segsOf(otro)].join('/');
        const pr = lvFocusSet(otro); await sleep(30); const carga = !$('lvLoad').hidden && /Cargando el directo de/.test($('lvLoad').textContent); await pr;
        const despues = segsOf(otro), chatUno = (() => { const F = lvTrSess(); return F && F.status.slug === otro; })();
        return { on, chips, total: Object.keys(liveSessions).length, n2, antes, carga, despues, chatUno };
      });
      check('solo un directo a la vez: del otro canal no se lee nada; al cambiar sale «Cargando el directo de…» y se lee el nuevo', r.antes === '1/0' && r.carga && r.despues === '1' && r.chatUno, r);
      check('varios canales: el que está en directo sale en directo aunque haya muchas grabaciones de otros', r.on === 'absi,tw.ibai' && r.chips === 'absi,ibai · Twitch' && r.total === 2 && r.n2 <= 10, r);
      check('sin errores con varios canales', !errs.length, errs[0]);
      await ctx.close();
    }
    // la cabecera del panel con seis canales: nada se pisa ni se parte, ni a pantalla completa ni con el editor abierto al lado
    {
      const ctx = await b.newContext({ viewport: { width: 1536, height: 816 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(() => { $('home').hidden = true; $('livePage').hidden = false; ezPref('critOff', '[]');
        const mk = () => ({ getFileHandle: async () => { throw new Error('no'); }, getDirectoryHandle: async () => { throw new Error('no'); } });
        const now = Date.now() / 1000, S = {}; const add = (slug, min) => { S[slug] = { name: slug + '_x', h: mk(), on: true, segs: [{ t0: now - min * 60, t1: now }], moments: [], status: { slug, started: now - min * 60, updated: now, live: true } }; };
        add('absi', 4); add('fontinnelerj', 28); add('lasapaaaaa', 28);
        liveSessions = S; liveWant = ['westcol', 'absi', 'sxb', 'zelika', 'fontinnelerj', 'lasapaaaaa']; lvFocus = 'lasapaaaaa'; livePoll = async () => {}; liveRender(); $('lvModeSt').click(); });
      await p.waitForTimeout(500);
      const look = () => p.evaluate(() => { liveRender(); const head = document.querySelector('#livePage .lv-head'), H = head.getBoundingClientRect();
        const rowR = (head.querySelector('.lv-crow') || head).getBoundingClientRect(), clipR = r => ({ left: Math.max(r.left, rowR.left), right: Math.min(r.right, rowR.right), top: r.top, bottom: r.bottom, width: Math.min(r.right, rowR.right) - Math.max(r.left, rowR.left), height: r.height });
        const vis = [...head.querySelectorAll(':scope>button,:scope>.lv-modes,.lv-cbar .lv-chip')].filter(e => e.offsetParent && e.getBoundingClientRect().width).map(e => { const row = !!e.closest('.lv-crow'), r0 = e.getBoundingClientRect(); return { e, r: row ? clipR(r0) : r0, row }; }).filter(x => x.r.width > 1);
        let pisa = 0; for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) { if (vis[i].row && vis[j].row) continue; const a = vis[i].r, c = vis[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) pisa++; }
        const chips = vis.filter(x => x.e.classList.contains('lv-chip')), tops = new Set(chips.map(x => Math.round(x.r.top + x.r.height / 2)));
        const modes = head.querySelector('.lv-modes'), mini = $('lvMini').getBoundingClientRect(), page = $('livePage').getBoundingClientRect();
        return { pisa, fuera: vis.filter(x => !x.row && (x.r.left < H.left - 1 || x.r.right > H.right + 1)).length, filas: tops.size, modoEntero: modes.scrollWidth <= modes.clientWidth + 1, plegado: !!head.querySelector('.lv-cbar.folded'),
          vivos: chips.filter(x => x.e.classList.contains('live')).length, unaFila: Math.max(...vis.map(x => x.r.top + x.r.height / 2)) - Math.min(...vis.map(x => x.r.top + x.r.height / 2)) < 6, canalesAbajo: head.querySelector('.lv-cbar').getBoundingClientRect().top > modes.getBoundingClientRect().bottom - 2, videoDentro: mini.right <= page.right + 1 }; });
      const ancho = await look();
      let menu = '';
      if (ancho.plegado) { await p.click('.lv-cbar .more'); menu = await p.evaluate(() => [...document.querySelectorAll('.lv-morepop button')].map(x => x.textContent).join(',')); await p.keyboard.press('Escape'); }
      await p.evaluate(() => $('lvPrepH').click()); await p.waitForTimeout(900);
      const lado = await look();
      check('cabecera del directo con seis canales: una fila ordenada, los que no están en directo recogidos en un menú', ancho.pisa === 0 && ancho.fuera === 0 && ancho.filas === 1 && ancho.unaFila && ancho.modoEntero && ancho.vivos === 3 && ancho.videoDentro && (!ancho.plegado || menu === 'westcol,sxb,zelika'), { ancho, menu });
      check('con el editor abierto al lado: sigue en UNA fila (nada baja a otra), nada se pisa y el directo no queda tapado', lado.pisa === 0 && lado.fuera === 0 && lado.filas === 1 && lado.unaFila && !lado.canalesAbajo && lado.videoDentro && lado.vivos >= 1, lado);
      const anchos = [];
      for (const w of [1918, 1366, 1100, 900]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(350); const r = await look(); anchos.push(w + ':' + (r.unaFila && r.pisa === 0 && r.fuera === 0 ? 'ok' : JSON.stringify(r))); }
      await p.setViewportSize({ width: 1536, height: 816 }); await p.waitForTimeout(300);
      check('la cabecera del directo nunca baja a dos filas, en ningún ancho y con el editor abierto', anchos.every(x => x.endsWith(':ok')), anchos);
      // con el chat abierto y el editor al lado, el chat queda entre los dos (no tapado por el editor)
      const ch = await p.evaluate(async () => { if (!$('livePage').classList.contains('chat-on')) $('lvChatB').click(); await sleep(400); const c = $('lvChat').getBoundingClientRect(), e = $('stEd').getBoundingClientRect(), m = $('lvMini').getBoundingClientRect(); return { chatR: Math.round(c.right), edL: Math.round(e.left), miniR: Math.round(m.right), chatL: Math.round(c.left), w: Math.round(c.width) }; });
      check('chat abierto con el editor al lado: el chat se ve entre el directo y el editor', ch.w > 200 && ch.chatR <= ch.edL + 1 && ch.miniR <= ch.chatL + 1, ch);
      const sm = await p.evaluate(async () => { const real = stRef; stRef = () => { const t = Date.now() / 1000; return Math.floor(t * 4) / 4 - 7 + Math.sin(t * 3) * 0.4; };
        stSm = null; const v = []; for (let i = 0; i < 90; i++) { await new Promise(r => requestAnimationFrame(r)); v.push(stRefSm()); } stRef = real;
        const d = v.slice(1).map((x, i) => x - v[i]); return { atras: d.filter(x => x < -0.0005).length, max: Math.max(...d) }; });
      check('la línea del directo se desliza: aunque el reloj del directo dé saltos, no retrocede ni salta', sm.atras === 0 && sm.max < 0.12, sm);
      const hush = await p.evaluate(async () => { const before = lvMiniQuiet(); $('mtCv').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); const after = lvMiniQuiet(); $('seX') && $('seX').click(); await sleep(300); return [before, after, lvMiniQuiet(), $('stEd').hidden]; });
      check('al tocar la línea de tiempo del clip, el directo sigue sonando (ya no se calla)', hush[0] === false && hush[1] === false, hush);
      check('sin errores en la cabecera del directo', !errs.length, errs[0]);
      await ctx.close();
    }
    // Radar · comunidad de X: se pone el enlace, se ven los últimos clips (el más nuevo primero), se mira sola cada cierto tiempo y avisa de los nuevos
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(() => { const now = Date.now() / 1000, mk = (id, acc, desc, min, views) => ({ id, url: `https://x.com/${acc}/status/${id}`, acc, name: acc, desc, ts: now - min * 60, views, likes: 1, comments: 0, shares: 0, dur: 30, thumb: '', src: 'x' });
        window.__x = { calls: [], shown: [], items: [mk('1', 'uno', 'westcol se enfada', 300, 90000), mk('2', 'dos', 'momento random', 5, 40)], mk };
        window.cortexApp = { isApp: true, xcom: async q => { window.__x.calls.push(q); return window.__x.login ? { ok: true, items: [], login: true } : { ok: true, items: window.__x.items, name: 'Clips ES' }; }, xShow: async u => { window.__x.shown.push(u); return true; } };
        lsMineSlugs = async () => ['westcol', 'tw.ibai']; });
      await p.evaluate(() => setHomeSec('radar')); await p.waitForTimeout(300);
      const antes = await p.evaluate(() => [[...$('rdWho').children].map(x => x.textContent).join('|'), $('rdXEvery').value, [...$('rdSrcs').children].map(x => x.children[1] ? x.children[1].textContent : x.textContent).join('|')]);
      await p.fill('#rdXUrl', 'https://x.com/elonmusk'); await p.dispatchEvent('#rdXUrl', 'change'); await p.waitForTimeout(200);
      const malo = await p.evaluate(() => [window.__x.calls.length, [...$('rdWho').children].some(x => x.textContent === 'Comunidad de X')]);
      await p.fill('#rdXUrl', 'https://x.com/i/communities/1493446837214187523'); await p.dispatchEvent('#rdXUrl', 'change'); await p.waitForTimeout(400);
      await p.evaluate(() => [...$('rdWho').children].find(x => x.textContent === 'Comunidad de X').click()); await p.waitForTimeout(200);
      const lista = await p.evaluate(() => ({ calls: window.__x.calls.map(q => q.url + '|' + !!q.auto).join(), cards: [...document.querySelectorAll('#rdList .rd-card .rd-m')].map(x => x.textContent.split(' · ')[0]).join(), cuenta: document.querySelector('#rdList .rd-count').textContent, st: [...$('rdSrcs').children].find(x => /comunidad/.test(x.textContent)).textContent, who: RD.items.find(x => x.id === '1').who, last: $('rdXLast').textContent, nuevos: document.querySelectorAll('#rdList .rd-card.new').length }));
      check('radar · comunidad de X: con el enlace puesto salen sus clips, el más nuevo primero, y se ve de qué streamer hablan', antes[0] === 'Todos|westcol|ibai|＋' && antes[1] === '15' && /X · comunidad/.test(antes[2]) && malo[0] === 0 && !malo[1] && lista.calls === 'https://x.com/i/communities/1493446837214187523|false' && lista.cards === '@dos,@uno' && /2 clips.*el más nuevo primero/.test(lista.cuenta) && /2 vídeos · 2 de las últimas 24 h · Clips ES/.test(lista.st) && lista.who === 'westcol' && /cada 15 min/.test(lista.last) && lista.nuevos === 0, { antes, malo, lista });
      // pasa el tiempo: se mira sola, lo nuevo se marca y se avisa; si X pide sesión, sale el botón para iniciarla tú
      const auto = await p.evaluate(async () => { window.__x.items = [window.__x.mk('3', 'tres', 'absi llorando', 1, 10), ...window.__x.items]; await rdXRun(true); await sleep(100);
        return { calls: window.__x.calls.length, auto: window.__x.calls[1].auto, cards: [...document.querySelectorAll('#rdList .rd-card .rd-m')].map(x => x.textContent.split(' · ')[0]).join(), nuevos: [...document.querySelectorAll('#rdList .rd-card.new .rd-m')].map(x => x.textContent.split(' · ')[0]).join(), toast: /Comunidad de X: 1 clip nuevo/.test(document.body.innerText) }; });
      const login = await p.evaluate(async () => { window.__x.login = 1; RD.items = RD.items.filter(x => x.src !== 'x'); await rdXRun(false); const b = [...$('rdSrcs').querySelectorAll('button')].find(x => x.textContent === 'Iniciar sesión en X'); if (b) b.click(); await sleep(50); return [!!b, window.__x.shown.join(), [...$('rdSrcs').children].find(x => /comunidad/.test(x.textContent)).textContent]; });
      check('se mira sola, marca y avisa de lo nuevo; y si X pide iniciar sesión, la inicias tú en su ventana', auto.calls === 2 && auto.auto === true && auto.cards === '@tres,@dos,@uno' && auto.nuevos === '@tres' && auto.toast && login[0] && login[1] === 'login' && /X pide iniciar sesión/.test(login[2]), { auto, login });
      check('sin errores en el radar de X', !errs.length, errs[0]);
      // Replicar un viral: varios enlaces de clips a la vez
      const rep = await p.evaluate(async () => {
        const urls = repUrls('https://x.com/a/status/1 https://www.tiktok.com/@b/video/2,https://youtu.be/3https://x.com/a/status/1\nhola');
        const got = []; grabFetch = async u => { got.push(u); if (/fallo/.test(u)) throw new Error('no'); return { file: new File(['x'], u.split('/').pop() + '.mp4'), title: u }; };
        $('repVirUrl').value = 'https://x.com/a/status/1 https://fallo.com/v/9 https://www.tiktok.com/@b/video/2'; await repLink('vir');
        return { urls: urls.join(' '), got: got.join(' '), n: repVir.length, queda: $('repVirUrl').value };
      });
      const modo = await p.evaluate(async () => { const a = [repCopyAll(), $('repModeSolo').checked, $('repGo').textContent]; $('repModeAll').click(); const b = [repCopyAll(), $('repGo').textContent]; $('repModeSolo').click(); return [...a, ...b, repCopyAll()]; });
      check('replicar: por defecto solo encuentra los trozos; copiar la edición es una opción que se recuerda', modo[0] === false && modo[1] === true && /Buscar los trozos/.test(modo[2]) && modo[3] === true && /Replicar/.test(modo[4]) && modo[5] === false, modo);
      check('replicar: se pegan varios enlaces de clips a la vez y se descargan uno tras otro', rep.urls === 'https://x.com/a/status/1 https://www.tiktok.com/@b/video/2 https://youtu.be/3' && rep.n === 2 && rep.queda === 'https://fallo.com/v/9' && rep.got.split(' ').length === 3, rep);
      await ctx.close();
    }
    // iconos en vez de emojis (sin tocar lo que escribe la gente)
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      const r = await p.evaluate(async () => {
        const seen = []; for (const s of ['inicio', 'plantillas', 'marca', 'agente', 'viral', 'ajustes']) { setHomeSec(s); await new Promise(r => setTimeout(r, 150));
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement; if (e && IC_RE.test(n.data) && e.getClientRects().length && !e.closest(IC_SKIP)) seen.push(n.data.trim().slice(0, 30)); } }
        const d = document.createElement('div'); d.innerHTML = '<button>🗑️ Borrar</button><span class="rinfo"><strong>🔥 MI TÍTULO</strong></span><select><option>⚡ Rápida</option></select>'; document.body.append(d); await new Promise(r => setTimeout(r, 30));
        const out = { seen, btn: d.querySelector('button').innerHTML.startsWith('<svg'), user: d.querySelector('strong').textContent === '🔥 MI TÍTULO', opt: d.querySelector('option').textContent === 'Rápida' }; d.remove(); return out; });
      check('sin emojis en la interfaz (iconos), pero los títulos de la gente intactos', !r.seen.length && r.btn && r.user && r.opt, r);
      await p.evaluate(() => setHomeSec('replicar')); await p.waitForTimeout(300);
      check('Replicar un viral se abre con el menú lateral a la vista', await p.evaluate(() => !$('home').hidden && homeSec === 'replicar' && !!$('repHomeBox').querySelector('#ezRep') && !$('ezRep').hidden));
      check('sin errores con los iconos', !errs.length, errs[0]);
      await ctx.close();
    }
    // Radar de clips: junta TikTok (app), YouTube y Kick (grabador) y ordena por visitas por hora
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(async () => { const now = Date.now() / 1000, it = (src, id, h, v) => ({ id, url: 'https://x/' + id, acc: 'a', desc: 'd', ts: now - h * 3600, views: v, src });
        window.cortexApp = { isApp: true, radar: async q => ({ ok: true, items: q.kind === 'tag' ? [] : [it('tiktok', 't1', 2, 180000), it('tiktok', 'viejo', 30, 900000)] }), radarShow: async () => true };
        ksAsk = async q => ({ items: q.kind === 'radar_yt' ? [it('youtube', 'y1', 1, 100000)] : [it('kick', 'k1', 3, 3000)] }); dlAsk = async () => ({ items: [] }); await saveLive(clients[0], { kick: 'westcol' }); });
      await p.evaluate(() => setHomeSec('radar')); await p.click('#rdGo'); await p.waitForFunction(() => !RD.busy, null, { timeout: 10000 });
      const r = await p.evaluate(() => [...$('rdList').querySelectorAll('.rd-card')].map(c => c.querySelector('.rd-src-b').textContent));
      check('Radar: junta TikTok, YouTube y Kick, sin lo de hace más de 24 h, y el que más sube primero', r.join() === 'YouTube,TikTok,Kick', r);
      check('sin errores en el radar', !errs.length, errs[0]);
      await ctx.close();
    }
    // el programa cambió de nombre: lo guardado con el nombre antiguo pasa al nuevo y el antiguo no queda en ningún sitio
    {
      const p = await openWithClip(b, { init: () => { try { const v = 'clip' + 'zi'; if (!sessionStorage.getItem('ya')) { sessionStorage.setItem('ya', '1'); localStorage.setItem(v + '-gemini', 'clave-de-prueba'); localStorage.setItem(v + '-seW', '512'); localStorage.setItem(v + '-streamers:x', '["a"]'); } } catch {} } });
      const r = await p.evaluate(() => { const v = 'clip' + 'zi', keys = Object.keys(localStorage); return { gem: localStorage.getItem('cortex-gemini'), seW: localStorage.getItem('cortex-seW'), st: localStorage.getItem('cortex-streamers:x'), viejas: keys.filter(k => k.toLowerCase().includes(v)).length,
        enPagina: document.documentElement.outerHTML.toLowerCase().includes(v), bat: $('grabBat').textContent.includes('cortex_grabador.py') && /Grabador de Cortex/.test($('grabBat').textContent) }; });
      check('lo guardado con el nombre antiguo pasa al nuevo (clave de la IA, ajustes) y no queda rastro en la página', r.gem === 'clave-de-prueba' && r.seW === '512' && r.st === '["a"]' && r.viejas === 0 && !r.enPagina && r.bat, { ...r, gem: r.gem ? 'ok' : r.gem });
      await p.context().close();
    }
    // vista previa ágil: mientras mueves algo se pinta más pequeña; al soltar vuelve a calidad completa; al exportar no se toca
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); $('title').value = 'TÍTULO DE PRUEBA'; $('title').dispatchEvent(new Event('input', { bubbles: true })); vid.pause(); }); await p.waitForTimeout(900);
      const sz = () => p.evaluate(() => { const c = document.createElement('canvas'); c.width = 54; c.height = 96; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 54, 96); const d = x.getImageData(0, 0, 54, 96).data; let lit = 0; for (let i = 0; i < d.length; i += 4) lit += d[i] + d[i + 1] + d[i + 2]; return { w: cv.width, h: cv.height, q: PVQ.q, lit, st: JSON.stringify([$('offX').value, $('offY').value, pos, crops]) }; });
      const r0 = await sz();
      const g = await p.evaluate(() => { const r = $('seCv').getBoundingClientRect(), m = $('mtCv').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, my: m.top + ML.ruler[0] + ML.ruler[1] / 2 }; });
      // arrastrar el vídeo en el reproductor del panel
      await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x + 30, g.y + 8, { steps: 6 }); await p.waitForTimeout(150); const r1 = await sz();
      await p.mouse.up(); await p.waitForTimeout(700); const r2 = await sz();
      check('modo ágil: al arrastrar el vídeo la vista previa se pinta más pequeña (y se sigue viendo lo mismo)', r0.w === 1080 && r0.h === 1920 && r1.w < 1080 && r1.w >= 360 && r1.h * 9 === r1.w * 16 && r1.st !== r0.st && r1.lit > 0 && Math.abs(r1.lit - r2.lit) < r2.lit * 0.08, { r0, r1, r2 });
      check('modo ágil: al soltar vuelve a 1080×1920 con un fotograma a calidad completa', r2.w === 1080 && r2.h === 1920 && r2.q === 1 && r2.lit > 0 && r2.st === r1.st, r2);
      // arrastrar la línea blanca y la rueda: se anota cada cambio de tamaño
      await p.evaluate(() => { window.__qs = []; const a0 = pvApply; pvApply = q => { const r = a0(q); if (r) __qs.push(q); return r; }; });
      const X = t => p.evaluate(t => $('mtCv').getBoundingClientRect().left + mtX(t), t), D = await p.evaluate(() => totalDur());
      // (mientras el vídeo salta solo hay imagen nueva si la copia ligera está hecha: se espera a que lo esté)
      const px = await p.evaluate(async () => { if (!PX.ready && !PX.busy) pxBuild(); const t0 = performance.now(); while (!PX.ready && performance.now() - t0 < 25000) await sleep(250); return PX.ready; });
      await p.mouse.move(await X(D * 0.2), g.my); await p.mouse.down(); for (let i = 1; i <= 12; i++) { await p.mouse.move(await X(D * (0.2 + 0.04 * i)), g.my); await p.waitForTimeout(60); } await p.mouse.up(); await p.waitForTimeout(900);
      const s1 = await p.evaluate(() => ({ qs: __qs.splice(0), w: cv.width, T: curT() })); s1.px = px;
      check('modo ágil: al arrastrar la línea blanca baja y, al parar, vuelve a calidad completa', (px ? s1.qs.length >= 2 && s1.qs[0] < 1 && s1.qs[s1.qs.length - 1] === 1 : true) && s1.w === 1080 && Math.abs(s1.T - D * 0.68) < 0.5, { ...s1, D });
      await p.mouse.move(g.x, g.y); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(30); } await p.waitForTimeout(800);
      const s2 = await p.evaluate(() => ({ qs: __qs.splice(0), w: cv.width, zoom: +$('zoom').value }));
      check('modo ágil: la rueda (zoom) también baja y luego vuelve', s2.qs.length >= 2 && s2.qs[0] < 1 && s2.qs[s2.qs.length - 1] === 1 && s2.w === 1080, s2);
      // al reproducir: al tamaño al que se ve (nunca menos de la mitad); en pausa, entera
      await p.evaluate(() => { vid.muted = true; vid.play(); }); await p.waitForTimeout(700); const pl = await sz(); await p.evaluate(() => vid.pause()); await p.waitForTimeout(600); const pa = await sz();
      check('al reproducir se pinta al tamaño al que se ve (como mínimo la mitad) y en pausa vuelve entera', pl.w >= 540 && pl.w <= 1080 && pa.w === 1080 && pa.lit > 0, { pl, pa });
      // exportar justo después de mover algo: todos los fotogramas a 1080×1920 y el vídeo sale a ese tamaño
      const ex = await p.evaluate(async () => {
        const fr = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        pvTouch(); await fr(); const antes = cv.width;
        const seen = new Set(), d0 = draw; draw = function (t, fe) { const r = d0.apply(this, arguments); if (fe) seen.add(cv.width + 'x' + cv.height + '@' + PVQ.k); return r; };
        const o = await doExport(); draw = d0; if (!o) return { antes, err: $('eStatus').textContent };
        const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(o.blob); await new Promise(r => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 5000); });
        await fr(); await sleep(400);
        return { antes, seen: [...seen], vw: v.videoWidth, vh: v.videoHeight, size: o.blob.size, despues: cv.width };
      });
      check('exportar justo después de mover algo: todos los fotogramas a 1080×1920 y el vídeo sale a 1080×1920', ex.antes < 1080 && ex.seen && ex.seen.length === 1 && ex.seen[0] === '1080x1920@1' && ex.vw === 1080 && ex.vh === 1920 && ex.size > 20000 && ex.despues === 1080, ex);
      // se apaga entero
      const off = await p.evaluate(async () => { const fr = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); window.__off = 'agil'; pvTouch(); await fr(); const w = cv.width; window.__off = ''; return w; });
      check('modo ágil apagado (__off): no se toca el tamaño', off === 1080, off);
      check('sin errores con el modo ágil', !p.errs.length, p.errs[0]);
      // vertical, horizontal o los dos
      const hz = await p.evaluate(async () => {
        const dims = async o => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(o.blob); await new Promise(r => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 5000); }); return [v.videoWidth, v.videoHeight]; };
        const clicks = []; const c0 = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { clicks.push(this.download); };
        try {
          expSet({ fmt: 'h' }); const h = await doExport(); if (!h) return { err: $('eStatus').textContent };
          const hd = await dims(h), hn = $('result').querySelector('a').download;
          expSet({ fmt: 'vh' }); const v = await doExport(); const links = [...$('result').querySelectorAll('a')].map(a => a.download);
          const vd = await dims(v);
          return { hd, hn, vd, links, clicks, ui: document.querySelectorAll('.xfmt').length };
        } finally { HTMLAnchorElement.prototype.click = c0; expSet({ fmt: 'v' }); }
      });
      check('exportar en horizontal: 1920×1080 y «(horizontal)» en el nombre', hz.hd && hz.hd[0] === 1920 && hz.hd[1] === 1080 && /\(horizontal\)\.mp4$/.test(hz.hn), hz);
      check('«Los dos»: se descargan el vertical y el horizontal', hz.vd && hz.vd[0] === 1080 && hz.links.length === 2 && hz.clicks.length === 2 && hz.clicks.some(n => /horizontal/.test(n)) && hz.clicks.some(n => !/horizontal/.test(n)) && hz.ui >= 1, hz);
      await p.context().close();
    }
    // línea de tiempo del panel, como la de CapCut (vídeo de referencia de Mustapha, dic 2026)
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); }); await p.waitForTimeout(900);
      const g0 = await p.evaluate(() => { const r = $('mtCv').getBoundingClientRect(); return { y: r.top, vid: ML.vid[0] + ML.vid[1] / 2, sub: ML.sub[0] + ML.sub[1] / 2, D: totalDur(), caps: captions.length, txt: [mtRulerTxt(65, 5, 30), mtRulerTxt(0.5, 1 / 3, 30), mtRulerTxt(3725, 60, 30), mtTC(1)] }; });
      const X = t => p.evaluate(t => $('mtCv').getBoundingClientRect().left + mtX(t), t), D = g0.D, yv = g0.y + g0.vid, ys = g0.y + g0.sub, st = () => p.evaluate(() => ({ T: curT(), n: segs.length, s1: segs[1] ? segs[1].s : null, t0: segs[0] && MT.disp.get(segs[0].id) ? MT.disp.get(segs[0].id).t0 : null, ph: MT.phD, sel: MT.sel && MT.sel.t, ms: MT.msel.size, cur: $('mtCv').style.cursor, paused: vid.paused }));
      check('regla como la de CapCut: 00:00 en las marcas, fotogramas muy de cerca; y cada trozo dice lo que dura', g0.txt[0] === '01:05' && g0.txt[1] === '15f' && g0.txt[2] === '01:02:05' && /^\d\d:\d\d:\d\d:\d\d$/.test(g0.txt[3]) && !g0.caps, g0.txt);
      await p.mouse.click(await X(D * 0.4), ys); await p.waitForTimeout(500); const a = await st();
      check('un clic en un hueco lleva la línea blanca ahí', Math.abs(a.T - D * 0.4) < 0.4 && !a.sel, a);
      await p.keyboard.press('Control+b'); await p.waitForTimeout(400); const xc = await X(a.T);
      await p.mouse.move(xc + 4, yv); await p.waitForTimeout(150); const hv = await st();
      await p.mouse.down(); await p.mouse.move(xc + 60, yv, { steps: 5 }); await p.waitForTimeout(200); const mid = await st();
      await p.mouse.up(); await p.waitForTimeout(900); const end = await st();
      check('recortar por la izquierda: el trozo de antes va pegado al borde, la línea blanca no se mueve y al soltar todo vuelve a su sitio sin reproducir solo',
        hv.n === 2 && /^url\(/.test(hv.cur) && mid.t0 > 0.2 && Math.abs(mid.ph - a.T) < 0.05 && end.s1 > a.T + 0.2 && Math.abs(end.t0) < 0.05 && end.paused && Math.abs(end.T - a.T) < 0.3, { hv, mid, end });
      const T1 = end.T; await p.mouse.move(await X(T1), ys); await p.waitForTimeout(150); const hp = await st();
      await p.mouse.down(); await p.mouse.move(await X(T1 * 0.5), ys, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(500); const mv = await st();
      check('la línea blanca se coge por cualquier punto y se arrastra', hp.cur === 'move' && Math.abs(mv.T - T1 * 0.5) < 0.4, { hp, mv });
      await p.mouse.move(await X(T1 * 0.8), ys); await p.mouse.down(); await p.mouse.move(await X(T1 * 1.2), yv, { steps: 4 }); await p.waitForTimeout(150); const mq = await st(); await p.mouse.up(); await p.waitForTimeout(200); const mq2 = await st();
      check('arrastrar desde un hueco saca el marco y elige todo lo que toca; la línea no se mueve', mq.ms === 2 && mq2.ms === 2 && Math.abs(mq2.T - mv.T) < 0.05, { mq, mq2 });
      await p.mouse.click(await X(T1 * 0.3), yv); await p.waitForTimeout(250); const ck = await st();
      check('un clic en un trozo lo elige sin mover la línea', ck.sel === 'seg' && ck.ms === 0 && Math.abs(ck.T - mv.T) < 0.05, ck);
      // sin animaciones al cortar o borrar: cada trozo está ya en su sitio en el siguiente fotograma
      const an = await p.evaluate(async () => { const fr = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); MT.sel = null; seekOut(totalDur() * 0.25); await new Promise(r => setTimeout(r, 400)); const n0 = segs.length; mtCut(); await fr();
        const ok = () => { let acc = 0; return segs.every(g => { const q = MT.disp.get(g.id), good = q && Math.abs(q.t0 - acc) < 1e-6 && Math.abs(q.d - (g.e - g.s)) < 1e-6 && q.a === 1; acc += g.e - g.s; return good; }); };
        const cut = segs.length === n0 + 1 && ok() && !MT.fx.length && !MT.ghosts.length; mtTrimSide('s'); await fr(); const trim = ok(); MT.sel = { t: 'seg', id: segs[0].id }; mtDel(); await fr(); return { cut, trim, del: ok() && !MT.ghosts.length, n: segs.length }; });
      check('dividir, borrar a la izquierda y eliminar: sin animación, todo en su sitio al instante', an.cut && an.trim && an.del, an);
      // el panel a pantalla completa cabe entero: la rueda encima de la línea de tiempo no baja la página
      const sc = await p.evaluate(() => { const e = $('stEd'); return { full: e.classList.contains('full'), sh: e.scrollHeight, ch: e.clientHeight }; });
      await p.mouse.move(await X(1), yv); for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, 240); await p.waitForTimeout(40); } await p.waitForTimeout(300);
      const sc2 = await p.evaluate(() => $('stEd').scrollTop);
      check('el panel del clip cabe entero en la pantalla y la rueda sobre la línea de tiempo no lo baja', sc.sh <= sc.ch + 1 && sc2 === 0, { sc, sc2 });
      // casilla «Fondo desenfocado» del panel: pone y quita el fondo, y se mantiene al cambiar de formato
      const bl = await p.evaluate(async () => { try { seTabSet('formato'); } catch {} const c = $('seBlur'), px = () => { draw(vid.currentTime || 0, false); const d = ctx.getImageData(W / 2 - 40, 30, 80, 80).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s; };
        await ezSetFormat('horizontal'); if (c.checked) c.click(); const negro = px(), v0 = $('bg').value; c.click(); const v1 = $('bg').value, borroso = px(); await ezSetFormat('podcast'); await ezSetFormat('horizontal'); const v2 = $('bg').value, on2 = c.checked; c.click(); await ezSetFormat('horizontal');
        return { visible: !!c.offsetParent, v0, v1, v2, on2, v3: $('bg').value, negro, borroso }; });
      check('casilla «Fondo desenfocado»: rellena las bandas con el vídeo desenfocado y se mantiene al cambiar de formato', bl.visible && bl.v0 === 'black' && bl.v1 === 'blur3' && bl.v2 === 'blur3' && bl.on2 && bl.v3 === 'black' && bl.negro < 2000 && bl.borroso > bl.negro + 5000, bl);
      // el logo desde el panel: elegir uno de tus logos, ninguno en este clip, y volver a ponerlo
      await p.evaluate(() => { try { seTabSet('formato'); } catch {} });
      const lg = await p.evaluate(async () => {
        const mk = col => { const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 40, 40); return c.toDataURL(); };
        const A = mk('#f00'), B = mk('#0f0'); await lgAdd(A, 'Rojo'); await lgAdd(B, 'Verde'); await setLogo(A); await seLgRender();
        const box = $('seLg'), imgs = () => [...box.querySelectorAll('img')].map(i => i.alt).join(','), on = () => { const b = box.querySelector('button.on'); return b ? (b.querySelector('img') ? b.querySelector('img').alt : 'Ninguno') : ''; };
        const r = { visible: !!box.offsetParent, imgs: imgs(), on0: on() };
        [...box.querySelectorAll('button')].find(b => b.title === 'Verde').click(); await sleep(300); r.src1 = logo.src === B; r.on1 = on();
        box.querySelector('button.txt').click(); await sleep(100); r.hide = trk.logo.hide; r.on2 = on();
        [...box.querySelectorAll('button')].find(b => b.title === 'Rojo').click(); await sleep(300); r.back = !trk.logo.hide && logo.src === A; r.on3 = on();
        r.subir = !!box.querySelector('button[title^="Subir otro logo"]'); try { syncTrackUI(); } catch (e) { r.err = e.message + ' ' + (e.stack || '').split('\n')[1]; } return r; });
      const sb = await p.evaluate(async () => { vid.pause(); await new Promise(r => { mtSeekOut(2); setTimeout(r, 400); });
        const t0 = mtPhNow(), down = (b, sh) => { const o = { button: b, shiftKey: !!sh, bubbles: true, cancelable: true }; window.dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mouseup', o)); };
        down(4); await sleep(400); const t1 = mtPhNow(); down(3); await sleep(400); down(3); await sleep(400); const t2 = mtPhNow(); down(4, true); await sleep(400); const t3 = mtPhNow(); return [t0, t1, t2, t3].map(x => +x.toFixed(3)); });
      check('botones laterales del ratón: 1 segundo adelante / atrás, y con Shift un fotograma', Math.abs(sb[1] - sb[0] - 1) < 0.05 && Math.abs(sb[2] - (sb[1] - 2)) < 0.05 && sb[3] - sb[2] > 0.01 && sb[3] - sb[2] < 0.05, sb);
      const xr = await p.evaluate(async () => { xrStart(); xrProg(0.0); await sleep(900); xrProg(0.25); await sleep(500); xrProg(0.5); await sleep(700); const o = document.querySelector('.se-pv .xr') || document.querySelector('#phone .xr'); const t = [o && !o.hidden, o.querySelector('b').textContent, o.querySelector('span').textContent]; xrEnd(true); await sleep(1300); return [...t, o.hidden]; });
      check('al exportar se ve un círculo con el % y cuánto queda, y se quita al terminar', xr[0] && /^\d+ %$/.test(xr[1]) && /quedan \d+ s|Terminando|Calculando/.test(xr[2]) && xr[3] === true, xr);
      const fn = await p.evaluate(() => [clipFileBase('el robot salta'), clipFileBase('¿QUÉ LE PASA?\nA WESTCOL 😂🔥'), clipFileBase('a/b:c*d'), clipFileBase('   '), clipFileBase('hola.')]);
      const le = await p.evaluate(async () => { await seLgRender(); await sleep(100); const hid0 = $('seLgEd').hidden; document.querySelector('.se-lgi.on .se-lgpen').click(); await sleep(150); const ed = $('seLgEd'), r = ed.querySelector('[data-for=logoSize]'); r.value = 30; r.dispatchEvent(new Event('input')); const s1 = $('logoSize').value;
        ed.querySelector('[data-c=bl]').click(); const pos = [logoPos.x < W / 2, logoPos.y > H / 2]; return { hid0, vis: !ed.hidden, s1, pos, txt: r.nextElementSibling.textContent }; });
      check('editar el logo desde el panel: el lápiz abre tamaño y esquina', le.hid0 && le.vis && le.s1 === '30' && le.pos[0] && le.pos[1] && le.txt === '30 %', le);
      const ok = await p.evaluate(async () => { const a = askOk('¿Borrar esta nota?'); await sleep(50); const vis = !!document.querySelector('.ok-card'); document.querySelector('.ok-yes').click(); const r1 = await a;
        const b = askOk('¿Borrar?'); await sleep(50); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); const r2 = await b; return [vis, r1, r2, !!document.querySelector('.ok-card')]; });
      check('borrar pide confirmación en una ventana (Aceptar / Cancelar)', ok.join() === 'true,true,false,false', ok);
      check('el archivo se llama como el título, con espacios', fn.join('|') === 'el robot salta|¿QUÉ LE PASA A WESTCOL|a b c d|Clip de Cortex|hola', fn);
      await p.evaluate(() => { try { seTabSet('formato'); } catch {} });
      const vol = await p.evaluate(async () => {
        const rms = async () => { const out = await doExport(); const ab = await out.blob.arrayBuffer(); const ac = new OfflineAudioContext(1, 48000, 48000); const buf = await ac.decodeAudioData(ab); const d = buf.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 7) s += d[i] * d[i]; return Math.sqrt(s / (d.length / 7)); };
        MT.sel = null; MT.msel.clear(); const r1 = await rms();
        MT.sel = { t: 'seg', id: segs[0].id }; for (const g of segs) MT.msel.add('s' + g.id); $('tlVol').click(); const pop = $('mtVolPop'); const lab = pop.querySelector('.mvp-h span').textContent; pop.querySelector('.mvp-m').click(); const v0 = segs.every(g => g.vol === 0) ? 0 : -1; document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        const r0 = await rms(); segs.forEach(g => delete g.vol); MT.msel.clear();
        MT.sel = null; $('tlVol').click(); const lab2 = $('mtVolPop').querySelector('.mvp-h span').textContent; const rg = $('mtVolPop').querySelector('input'); rg.value = 50; rg.dispatchEvent(new Event('input')); const vv = $('vVol').value; document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); setRange('vVol', 100);
        return { r1: +r1.toFixed(4), r0: +r0.toFixed(5), lab, v0, lab2, vv }; });
      check('volumen: «Silenciar» el trozo elegido lo exporta sin sonido; sin nada elegido cambia el de todo el clip', vol.r1 > 0.01 && vol.r0 < vol.r1 / 20 && /trozo/.test(vol.lab) && vol.v0 === 0 && vol.lab2 === 'todo el clip' && vol.vv === '50', vol);
      check('logo en el panel del clip: eliges uno de tus logos, «Ninguno» lo quita de este clip y se vuelve a poner', lg.visible && lg.imgs === 'Rojo,Verde' && lg.on0 === 'Rojo' && lg.src1 && lg.on1 === 'Verde' && lg.hide && lg.on2 === 'Ninguno' && lg.back && lg.on3 === 'Rojo' && lg.subir, lg);
      check('sin errores en la línea de tiempo', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // cambiar de formato: al volver a uno ya visto no se busca otra vez
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); });
      const r = await p.evaluate(async () => { await ezSetFormat('varias'); crops.cam.x = 0.123; let n = 0; const d0 = mcDetect; mcDetect = async () => { n++; return d0(); }; await ezSetFormat('horizontal'); const t = performance.now(); await ezSetFormat('varias'); return { n, ms: Math.round(performance.now() - t), x: crops.cam.x, fmt: curFmtOf() }; });
      check('volver a un formato es inmediato y conserva tus ajustes', r.n === 0 && r.ms < 1500 && r.x === 0.123 && r.fmt === 'varias', r);
      await p.context().close();
    }
    // exportar rápido: la capa de título y subtítulos da la misma imagen que pintarlos en cada fotograma, y solo se rehace cuando cambia algo
    {
      const p = await openWithClip(b);
      const r = await p.evaluate(async () => {
        const D = vid.duration; allWords = []; const ws = 'esto es una prueba 😂 de subtítulos para exportar rápido'.split(' ');
        for (let t = 0.2, i = 0; t < D - 0.4; t += 0.32, i++) allWords.push({ text: ws[i % ws.length], start: t, end: t + 0.3 });
        buildCaptions(); trk.caps.hide = false; clipMeta.noSubs = false;
        const ti = $('title'); ti.value = 'TÍTULO DE PRUEBA 🔥 EN DOS LÍNEAS LARGAS'; ti.dispatchEvent(new Event('input', { bubbles: true }));
        await preloadEmojis(); vid.pause(); await new Promise(r => setTimeout(r, 300));
        const grab = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, W, H).data; };
        let worst = 0, n = 0; OV.key = null; const made0 = OV.made;
        for (let t = 0.21; t < 4; t += 0.05) {
          ovOn = false; draw(t, true, undefined, t); const a = grab(); ovOn = true; draw(t, true, undefined, t); const c = grab();
          for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - c[i]), Math.abs(a[i + 1] - c[i + 1]), Math.abs(a[i + 2] - c[i + 2])); if (d > worst) worst = d; } n++;
        }
        return { n, capas: OV.made - made0, peor: worst, caps: captions.length };
      });
      check('al exportar, la capa de título y subtítulos da la misma imagen y se reutiliza entre fotogramas', r.caps > 3 && r.peor <= 12 && r.capas < r.n * 0.6 && r.capas >= 3, r);
      const e = await p.evaluate(async () => { localStorage.removeItem(OV_KEY); const o = await doExport(); const P = window.__expProf || {}; ovPrefSet('capa', [2, 1]); const o2 = await doExport(); const P2 = window.__expProf || {}; return { ok: !!o && !!o2, n: P.n, modo: P.capaModo, capa: P.ov, modo2: P2.capaModo, capa2: P2.ov, audio: P.audEnc > 0, apagada: ovOn === false }; });
      check('exporta con el audio a la vez; la capa se prueba sola y luego se usa la forma más rápida de ese ordenador', e.ok && e.n > 100 && e.capa[1] > 20 && e.capa[1] < e.n && e.modo2 === 'capa' && e.capa2[1] === e.n && e.capa2[0] < e.n && e.audio && e.apagada, e);
      // las miniaturas de la línea de tiempo se sacaban saltando por un vídeo oculto, también durante una exportación: en el PC de
      // Mustapha eso dejaba la exportación a 30 fotogramas por segundo (en vez de 130) los primeros 12 s tras abrir un clip
      const th = await p.evaluate(async () => {
        const MP = HTMLMediaElement.prototype, ct = Object.getOwnPropertyDescriptor(MP, 'currentTime'); let seeks = 0;
        Object.defineProperty(MP, 'currentTime', { get: ct.get, set(v) { if (/buildThumbs/.test(new Error().stack || '')) seeks++; ct.set.call(this, v); }, configurable: true });
        try {
          thumbs = []; thumbsFor = null; exporting = true; buildThumbs(); await sleep(1500); const during = seeks, antes = thumbs.filter(Boolean).length;
          exporting = false; const t0 = performance.now(); while (performance.now() - t0 < 20000 && thumbs.filter(Boolean).length < 3) await sleep(200);
          return { during, antes, hechas: thumbs.filter(Boolean).length };
        } finally { Object.defineProperty(MP, 'currentTime', ct); exporting = false; }
      });
      check('mientras se exporta, las miniaturas de la línea de tiempo esperan (no saltan por el vídeo) y luego se completan', th.during === 0 && th.antes === 0 && th.hechas >= 3, th);
      check('sin errores al exportar rápido', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // rapidez al cambiar de formato: el buscador de caras funciona, el clip se estudia una sola vez por detrás y Gemini afina sin hacer esperar
    {
      const p = await openWithClip(b, { init: () => { try { localStorage.setItem('cortex-perf', 'alto'); } catch {} } });   // rendimiento «alto»: las caras se buscan por adelantado (en automático, un ordenador que va justo —como el de las pruebas— no las adelanta)
      await p.route(/generativelanguage/, async r => { await new Promise(z => setTimeout(z, 700)); const many = /small webcam rectangle/.test(r.request().postData() || '');
        const ans = many ? { cams: [{ box_2d: [800, 100, 980, 300], face_box_2d: [830, 160, 930, 240] }, { box_2d: [800, 400, 980, 600], face_box_2d: [830, 460, 930, 540] }], content_box_2d: [0, 0, 780, 1000] }
          : { frames: [1, 2].map(() => ({ found: true, webcam_box_2d: [20, 20, 320, 320], face_box_2d: [80, 120, 220, 220], content_type: 'game', content_box_2d: [0, 0, 1000, 1000], framing: 'fill', zoom: 1 })) };
        r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] } }] }) }); });
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); });
      const a = await p.evaluate(async () => {
        const patch = /createCanvasElement/.test(String(loadFaceApi0));   // sin esto, la librería de caras falla siempre (fallo del 24 nov)
        // una librería que falla «a su manera» (su promesa propia no avisa): faceDet tiene que devolver el fallo, no quedarse esperando
        const real = faceapi; faceapi = { detectAllFaces: () => ({ then() { return new Promise(() => {}); }, run: async () => { throw new Error('rota'); } }) };
        const cv = document.createElement('canvas'); cv.width = cv.height = 32;
        const noHang = await Promise.race([faceDet(cv).then(() => 'bien', () => 'fallo'), new Promise(r => setTimeout(() => r('colgado'), 1500))]); faceapi = real;
        // IA de caras de mentira (rápida) para probar el resto sin internet
        let looks = 0; window.loadFaceApi = async () => { faceapi = faceapi || { SsdMobilenetv1Options: function () {}, tf: { getBackend: () => 'prueba' } }; return faceapi; }; window.faceDet = async () => { looks++; await new Promise(r => setTimeout(r, 5)); return []; };
        if (clipScan) scanDrop(clipScan);   // el estudio que arrancó solo al abrir pudo toparse con la librería de caras de verdad (sin internet falla, y ahora llega antes): se repite con la de mentira
        const S = scanGet() || scanStart(); const okF = await S.framesP, okP = await S.pass;
        const f3 = await sampleFrames(3), f6 = await sampleFrames(6);
        for (let i = 0; i < 100 && !(S.frames.every(c => c._facesP) && S.trackP && S.frames[4]._midP); i++) await new Promise(r => setTimeout(r, 100));
        await Promise.all(S.frames.map(c => c._facesP)); await S.trackP; await S.frames[4]._midP; const before = looks;
        const t0 = performance.now(); await ezSetFormat('duo'); const duo = performance.now() - t0, after = looks;
        const t1 = performance.now(); await ezSetFormat('podcast'); const pod = performance.now() - t1;
        return { patch, noHang, okF, okP, n: S.frames.filter(Boolean).length, sig: S.sigOk, tk: S.tkOk, shared: f3.every(c => f6.includes(c)) && f6.every((c, i) => c === S.frames[i]), duo: Math.round(duo), again: after - before, pod: Math.round(pod), ov: !$('aiov').hidden };
      });
      check('el buscador de caras no se rompe ni deja a Cortex esperando', a.patch && a.noHang === 'fallo', a);
      check('el clip se estudia una vez por detrás (fotos, cortes y cara) y los formatos lo comparten', a.okF && a.okP && a.n === 6 && a.sig && a.tk && a.shared, a);
      check('con el clip ya estudiado, cambiar de formato no vuelve a mirar nada y es inmediato', a.again === 0 && a.duo < 1200 && a.pod < 1500 && !a.ov, a);
      const g = await p.evaluate(async () => {
        localStorage.setItem('cortex-gemini', 'clave-de-prueba'); const key = !!getGemKey();
        const t0 = performance.now(); await ezSetFormat('horizontal_cam'); const ms = performance.now() - t0, pend = !!fmtRef, chip = !$('bgChip').hidden, cam0 = !!clipMeta.cam;
        for (let i = 0; i < 80 && fmtRef; i++) await new Promise(r => setTimeout(r, 100));
        const cam1 = !!clipMeta.cam, chip1 = !$('bgChip').hidden;
        // «varias»: si tocas el encuadre antes de que conteste la IA, lo tuyo manda
        await ezSetFormat('varias'); const pend2 = !!fmtRef; crops.cam = { ...crops.cam, x: 0.321 }; const mc0 = JSON.stringify(crops.mcT || []);
        for (let i = 0; i < 80 && fmtRef; i++) await new Promise(r => setTimeout(r, 100));
        const kept = crops.cam.x === 0.321 && JSON.stringify(crops.mcT || []) === mc0;
        // y sin tocar nada, la respuesta de la IA sí se aplica (ya la tiene guardada: no vuelve a preguntar)
        await ezSetFormat('horizontal'); fmtMemo.clear(); await ezSetFormat('varias');
        for (let i = 0; i < 80 && fmtRef; i++) await new Promise(r => setTimeout(r, 100));
        return { key, ms: Math.round(ms), pend, chip, cam0, cam1, chip1, pend2, kept, cams: (crops.mcT || []).length };
      });
      check('con Gemini, el formato sale al momento y la IA afina después sin bloquear', g.key && g.ms < 1200 && g.pend && g.chip && !g.cam0 && g.cam1 && !g.chip1, g);
      check('si tocas el encuadre mientras la IA afina, lo tuyo manda; si no, se aplica', g.pend2 && g.kept && g.cams === 2, g);
      check('sin errores con el cambio rápido de formato', !p.errs.length, p.errs[0]);
      await p.context().close();
    }
    // vídeo de abajo (biblioteca de reacciones)
    {
      const p = await openWithClip(b);
      await p.evaluate(async () => { setAutoOff(true); await stQuickOpen(true); });
      const ok = await p.evaluate(async (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return rxUse(new File([u], 'reaccion.mp4', { type: 'video/mp4' }), 'reaccion'); }, fs.readFileSync(reac()).toString('base64')).catch(e => 'ERROR ' + e.message);
      check('pone un vídeo abajo en Pantalla dividida', ok === true && await p.evaluate(() => layoutMode === 'split' && img === rxVid), ok);
      const r = await exportBlob(p);
      check('exporta con el vídeo de abajo', !!r.b64, r.mode || r.err);
      await p.context().close();
    }
    // cambios de diciembre: editor del directo por pestañas, ajustes de plantilla, caras a mano, título en el tiempo, chat y botones dentro del editor
    {
      const ctx = await b.newContext({ viewport: { width: 1600, height: 950 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(() => { $('home').hidden = true; $('livePage').hidden = false; liveSessions = {}; livePoll = async () => {}; ezPref('chatOpen', '1'); liveRender(); $('lvModeSt').click(); lcUI(); });
      const ch0 = await p.evaluate(() => lcOpen());
      await p.evaluate(() => $('lvPrepH').click()); await p.waitForTimeout(600);
      const ch1 = await p.evaluate(() => ({ chat: lcOpen(), hist: !!$('seHist') && $('seHist').offsetParent !== null, up: !!$('seUp') && $('seUp').offsetParent !== null, headUp: $('lvUpB').offsetParent !== null }));
      check('al abrir el editor del directo el chat se apaga solo, y Historial y Subir vídeo están dentro del editor', ch0 === true && ch1.chat === false && ch1.hist && ch1.up && !ch1.headUp, { ch0, ch1 });
      await p.evaluate(() => { $('lvChatB').click(); }); const ch2 = await p.evaluate(() => lcOpen());
      await p.evaluate(() => $('seX').click()); await p.waitForTimeout(300);
      check('con el editor abierto se puede volver a abrir el chat', ch2 === true, ch2);
      await p.evaluate(() => { ezPref('chatOpen', '0'); lcUI(); $('lvPrepH').click(); }); await p.waitForTimeout(500);
      await p.setInputFiles('#lvUpF', tone()); await p.waitForTimeout(6000);
      const tabs = await p.evaluate(() => { const c = document.querySelector('#stEd .se-ctl'), vis = () => [...c.children].filter(e => e.dataset.sec && getComputedStyle(e).display !== 'none').map(e => e.dataset.sec); const o = {};
        for (const b of $('seTabs').children) { b.click(); o[b.dataset.k] = [...new Set(vis())].join(','); } seTabSet('texto'); return { o, n: $('seTabs').children.length, bib: $('seRx').hidden }; });
      check('editor del directo por pestañas: cada pestaña enseña solo lo suyo (Texto, Formato, Subtítulos, Más…)', tabs.n >= 4 && tabs.o.texto === 'texto' && tabs.o.formato === 'formato' && tabs.o.subs === 'subs' && tabs.o.mas === 'mas' && tabs.bib, tabs);
      const sw = await p.evaluate(async () => { seTabSet('formato'); document.querySelector('#seFmts [data-id=reaccion]').click(); await sleep(3500); seTplSig = ''; seTplTick();
        const segs = [...$('seTplB').querySelectorAll('.se-tplseg button')].map(b => b.textContent).join(','); const L0 = layout(S(), 1920, 1080, 0);
        [...$('seTplB').querySelectorAll('.se-tplseg button')].find(b => b.textContent === 'Abajo').click(); await sleep(100); const L1 = layout(S(), 1920, 1080, 0);
        const ok = L0.ir.y < L0.vr.y && L1.ir.y > L1.vr.y && Math.abs(L1.seam - L1.ir.y) < 1; $('rxSwap').checked = false; $('rxSwap').dispatchEvent(new Event('input', { bubbles: true }));
        return { segs, ok, rangos: $('seTplB').querySelectorAll('input[type=range]').length }; });
      check('Reacción: en los ajustes de la plantilla la cámara se pone arriba o abajo, y hay bandas de arriba y abajo', sw.ok && /Arriba,Abajo/.test(sw.segs) && sw.rangos === 2, sw);
      const band = await p.evaluate(async () => { document.querySelector('#seFmts [data-id=podcast]').click(); await sleep(3000); setRange('edgeT', 200); setRange('edgeB', 300); const L = layout(S(), 1920, 1080, 0); setRange('edgeT', 0); setRange('edgeB', 0); const L2 = layout(S(), 1920, 1080, 0); return { band: !!L.band, top: L.top, bot: L.bot, sin: !L2.band }; });
      check('Primer plano: bandas de arriba y abajo (el vídeo se ve solo entre las dos)', band.band && band.top === 200 && band.bot === 1920 - 300 && band.sin, band);
      const fm = await p.evaluate(async () => { document.querySelector('#seFmts [data-id=varias]').click(); await sleep(4500); if (!$('fmBk') || $('fmBk').hidden) fmOpen(); await sleep(200);
        const n0 = FM.m.length; $('fmAdd').click(); FM.m[FM.m.length - 1].x = 1500; FM.m[FM.m.length - 1].y = 300; $('fmOk').click(); await sleep(100);
        const c = [crops.cam, ...(crops.more || [])], last = c[c.length - 1]; return { n0, n: crops.n, cerr: $('fmBk').hidden, cx: last.x + last.w / 2, cy: last.y + last.h / 2, vw: vid.videoWidth, vh: vid.videoHeight }; });
      check('Varias cámaras: la ventana para marcar cada cara con fichas redondas coloca las cámaras donde las pones', fm.n === fm.n0 + 1 && fm.cerr && Math.abs(fm.cx * fm.vw - 1500 * fm.vw / 1920) < fm.vw * 0.2, fm);
      const tt = await p.evaluate(async () => { seTabSet('texto'); $('seTitle').value = 'HOLA QUE TAL'; $('seTitle').dispatchEvent(new Event('input', { bubbles: true })); await sleep(200);
        trk.title.a = 1; trk.title.b = 4; trk.title.ain = 'pop'; trk.title.aout = 'fade';
        const o = [0.5, 1.05, 2, 3.9, 4.5].map(T => { const a = ttAnimAt(T); return a ? (a.key === '1' ? 'quieto' : 'anima') : 'oculto'; }).join(',');
        draw(0.5, false, null, 0.5); const fuera = boxes.title == null; draw(2, false, null, 2); const dentro = !!boxes.title;
        seTtUI(); const ui = $('seTtAB').querySelectorAll('.se-ttseg').length; trk.title = { hide: false, lock: false }; return { o, fuera, dentro, ui }; });
      check('el título puede salir solo un rato (no todo el clip) y con animación de entrada y de salida', tt.o === 'oculto,anima,quieto,anima,oculto' && tt.fuera && tt.dentro && tt.ui === 2, tt);
      const pop = await p.evaluate(async () => { const bi = (MT.blocks[0] || {}).i; mtInsp(bi == null ? -1 : bi); await sleep(150); const a = !$('mtPop').hidden; $('seT').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await sleep(80); return [a, $('mtPop').hidden]; });
      check('el desplegable de la plantilla se cierra al pulsar fuera de él', pop[0] && pop[1], pop);
      const lg = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(80, 30, 40, 40);
        const img = new Image(); img.src = c.toDataURL(); return new Promise(ok => { img.onload = () => { boxes.logoT = { cx: 500, cy: 500, lw: 200, lh: 100, rot: 0, img }; boxes.logo = { x: 400, y: 450, w: 200, h: 100 };
          ok({ centro: hit({ x: 500, y: 500 }), borde: hit({ x: 410, y: 460 }) }); }; }); });
      check('el logo solo se coge encima del dibujo, no en su parte transparente', lg.centro === 'logo' && lg.borde !== 'logo', lg);
      const lab = await p.evaluate(async () => { $('seX').click(); await sleep(200); const now = Date.now() / 1000, mk = () => ({ getFileHandle: async () => { throw new Error('no'); }, getDirectoryHandle: async () => { throw new Error('no'); } });
        liveSessions = { w: { name: 'w', h: mk(), on: true, segs: [{ t0: now - 600, t1: now }], status: { slug: 'westcol', started: now - 600, updated: now, live: true },
          moments: [{ id: 'a1', src: 'chat', t0: now - 60, t1: now - 50, x: 3.6 }, { id: 'a2', src: 'chat', t0: now - 58, t1: now - 40, x: 4.3 }, { id: 'a3', src: 'chat', t0: now - 100, t1: now - 95, x: 5 }] } };
        lvFocus = 'westcol'; stRef = () => Date.now() / 1000; stSm = null; stTlW = 0; stTick(); await sleep(50);
        const bs = [...document.querySelectorAll('#stItems .st-m')]; return { n: bs.length, sin: bs.filter(b => b.classList.contains('nolab')).map(b => b.textContent).join(','), con: bs.filter(b => !b.classList.contains('nolab')).map(b => b.textContent).join(',') }; });
      check('las cifras del chat en la línea del directo no se pisan (se queda la más fuerte)', lab.n === 3 && lab.sin === '×3,6chat' && /×4,3/.test(lab.con) && /×5/.test(lab.con), lab);
      const vw = await p.evaluate(() => { LV_VW.westcol = { n: 12345, at: Date.now() }; lvVwShow('westcol', 'westcol'); return $('lvMiniT').textContent; });
      check('los espectadores del directo salen en el reproductor', /westcol · 12,3 mil espectadores/.test(vw), vw);
      check('sin errores con los cambios del editor del directo', !errs.length, errs[0]);
      await ctx.close();
    }
    // directo: columna del chat con dos canales
    {
      const ctx = await b.newContext({ viewport: { width: 1500, height: 860 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(() => { $('home').hidden = true; $('livePage').hidden = false; ezPref('critOff', '[]'); ezPref('chatHide', '[]'); lvFocus = 'westcol';
        window.__f = { a: '', b: '' }; const mk = k => ({ getFileHandle: async n => { if (n !== 'chat.jsonl') throw new Error('no'); return { getFile: async () => new File([window.__f[k]], 'chat.jsonl') }; }, getDirectoryHandle: async () => { throw new Error('no'); } });
        const now = Date.now() / 1000; liveSessions = { w: { name: 'w', h: mk('a'), on: true, segs: [], status: { slug: 'westcol', started: now - 600, updated: now } }, x: { name: 'x', h: mk('b'), on: true, segs: [], status: { slug: 'otro', started: now - 500, updated: now } } };
        for (let i = 0; i < 260; i++) window.__f[i % 3 ? 'a' : 'b'] += JSON.stringify({ t: now - 260 + i, u: 'u' + (i % 9), m: i === 259 ? 'hola [emote:1:KEKW]' : 'mensaje ' + i }) + '\n'; });
      await p.click('#lvChatB'); await p.waitForTimeout(2200);
      const c = await p.evaluate(() => ({ filas: $('lcList').children.length, chips: $('lcCh').children.length, emote: !!$('lcList').lastChild.querySelector('img,.lc-e') || /KEKW/.test($('lcList').lastChild.textContent), otro: [...$('lcList').children].some(d => /mensaje (\d+)/.test(d.textContent) && +/mensaje (\d+)/.exec(d.textContent)[1] % 3 === 0) }));
      check('un solo chat: el del directo que sigues, nunca mezclado con el de otro canal (máximo 100)', c.filas === 100 && c.chips === 0 && c.emote && !c.otro, c);
      const cb = await p.evaluate(() => { liveWant = ['westcol', 'otro']; liveRender(); const chips = [...document.querySelectorAll('.lv-cbar .lv-chip')]; const o = chips.find(b => b.classList.contains('live') && !b.classList.contains('on')); const want = o.querySelector('span').textContent; o.click(); return [chips.filter(b => b.classList.contains('live')).length, lvTrSess().status.slug === want, !!document.querySelector('.lv-cbar .add')]; });
      check('barra de canales: se ve quién está en directo y se elige cuál seguir', cb[0] === 2 && cb[1] && cb[2], cb);
      const md = await p.evaluate(() => { $('lvModeSt').click(); const a = stOn() && $('livePage').classList.contains('stage'); $('lvModeTr').click(); const blq = stOn(); stMode.full('tr'); return [a && blq, !stOn(), $('lvModeSt').textContent.includes('Manual'), $('lvModeTr').textContent.includes('Con IA'), getComputedStyle($('lvTrBox')).display === 'none', lvTrOn() === false]; });
      check('directo: Manual (la pantalla) y Con IA (los momentos), sin transcripción', md.every(Boolean), md);
      const ia = await p.evaluate(async () => { localStorage.setItem('cortex-gemini', 'x'); lvFocusSet('westcol'); stMode.full('tr'); await lvIaBar(); const hid = getComputedStyle($('lvCrit')).display === 'none' && getComputedStyle($('lvAuto')).display === 'none';
        const b = [...$('lvIa').querySelectorAll('button')].find(x => /escuche/.test(x.textContent)); b.click(); await new Promise(r => setTimeout(r, 400)); const on = (await getLive(await lvClientOf('westcol'))).ai;
        ezPref('lvExtra', '1'); lvSoloSync(); const back = getComputedStyle($('lvCrit')).display !== 'none'; ezPref('lvExtra', '0'); lvSoloSync(); localStorage.removeItem('cortex-gemini'); return [hid, on, back]; });
      check('Con IA: solo lo de la IA (lo demás escondido) y se enciende desde ahí', ia.every(Boolean), ia);
      const ly = await p.evaluate(() => { $('lvModeSt').click(); const o = []; for (const l of ['below', 'over', 'side']) { ezPref('lvLay', l); lvLaySync(); o.push($('livePage').classList.contains('lay-' + l)); } const st = getComputedStyle($('lvStage')).display; ezPref('lvLay', 'below'); lvLaySync(); o.push(getComputedStyle($('lvStage')).position === 'static', st === 'contents'); $('lvModeTr').click(); return o; });
      check('Manual: botones debajo, encima o al lado (lo elige el clipper)', ly.every(Boolean), ly);
      const cp = await p.evaluate(async () => { const save = liveDir; let asked = 0, picked = 0; const fake = { kind: 'directory', name: 'Cortex Grabador', st: 'prompt', queryPermission: async () => fake.st, requestPermission: async () => { asked++; fake.st = 'granted'; return 'granted'; } };
        liveDir = fake; const sp = window.showDirectoryPicker; window.showDirectoryPicker = async () => { picked++; throw Object.assign(new Error('x'), { name: 'AbortError' }); };
        const noAct = await getLiveDir(false); window.cortexApp = window.cortexApp || {}; window.__fake = fake; const d = await pickLiveDir(); window.showDirectoryPicker = sp; return [noAct === null, d === fake, asked === 1, picked === 0]; });
      await p.evaluate(() => { window.__fake.st = 'prompt'; }); await p.mouse.click(5, 5);
      const cp2 = await p.evaluate(async () => { const d = await getLiveDir(false); return d === window.__fake; });
      check('la carpeta del grabador ya guardada no se vuelve a pedir (sin selector; en la app vale un clic cualquiera)', cp.every(Boolean) && cp2, [cp, cp2]);
      const ag = await p.evaluate(() => { $('livePage').hidden = true; $('home').hidden = false; setHomeSec('agente'); const cl = clients[0]; batches = [{ id: 'bt', client: cl.id, name: 'Directo de prueba', time: Date.now(), n: 2 }];
        projIndex = [{ id: 'q1', client: cl.id, batch: 'bt', name: 'Clip flojo', score: 70, status: 'pending', dur: 20 }, { id: 'q2', client: cl.id, batch: 'bt', name: 'Clip bueno', score: 95, status: 'approved', dur: 18 }].concat(projIndex);
        agBatchesRender(cl); const cards = [...document.querySelectorAll('#agBatches .ag-clip')];
        $('agSrcPc').click(); const pc = !$('agGoPc').hidden && $('agGoLink').hidden; $('agSrcLink').click();
        $('agCritB').click(); const crit = $('agCfg').open; $('agCritB').click();
        $('agFrom').value = '90'; $('agFrom').dispatchEvent(new Event('input')); const rg = /90/.test($('agRangeT').textContent); $('agFrom').value = ''; $('agFrom').dispatchEvent(new Event('input'));
        return [cards.length === 2, /Clip bueno/.test(cards[0].textContent) && /95\/100/.test(cards[0].textContent), /Aprobado/.test(cards[0].textContent), pc, crit, rg, $('hSecName').hidden]; });
      check('Agente de clips: cuadro de arriba (enlace o PC) y los clips en tarjetas, el mejor primero', ag.every(Boolean), ag);
      const lgf = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64); await setLogo(c.toDataURL());
        const w = ms => new Promise(r => setTimeout(r, ms)), P = n => PRESETS.find(x => x.name === n);
        await applyPreset(P('Podcast')); await w(300); logoPos.x = 300; logoPos.y = 1500; saveLogoCfg(); await w(300);
        await applyPreset(P('Reacción')); await w(300); logoPos.x = 800; logoPos.y = 400; saveLogoCfg(); await w(300);
        await applyPreset(P('Podcast')); await w(400); const a = [logoPos.x, logoPos.y]; await applyPreset(P('Reacción')); await w(400); const b2 = [logoPos.x, logoPos.y];
        const saved = logoCfgNow().byFmt; clearLogo(false); return [a[0] === 300 && a[1] === 1500, b2[0] === 800 && b2[1] === 400, !!(saved.podcast && saved.reaccion)]; });
      check('el logo recuerda su sitio en cada formato (y se guarda con el creador)', lgf.every(Boolean), lgf);
      const ld = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); lvLoadOn(); const a = !$('lvLoad').hidden; lvLoadDone(); await w(4600); return [a, $('lvLoad').hidden]; });
      check('al entrar en el directo sale «Cargando el directo…» y se quita sola', ld.every(Boolean), ld);
      const mth = await p.evaluate(async () => { const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
        const s1 = lsMineSlugs, s2 = ksAsk, l0 = LS.live, m0 = LS.mine; lsMineSlugs = async () => ['samulx']; ksAsk = async () => ({ items: [{ slug: 'samulx', name: 'Samulx', live: true, viewers: 5, thumb: '' }] });
        await lsRenderMine(true); const a = !$('lsMine').querySelector('.ls-img'); LS.live = [{ slug: 'samulx', name: 'Samulx', live: true, viewers: 5, thumb: px }]; lsRenderLive();
        await new Promise(r => setTimeout(r, 400)); const b2 = !!$('lsMine').querySelector('.ls-img'); lsMineSlugs = s1; ksAsk = s2; LS.live = l0; LS.mine = m0; return [a, b2]; });
      check('tus canales en directo sin portada cogen la de la lista de directos', mth.every(Boolean), mth);
      const beta = await p.evaluate(() => { const secs = [...document.querySelectorAll('#hnav .hi[data-sec]')].map(b => b.dataset.sec), nav = $('hnav').innerText;
        return { fuera: ['radar', 'viral', 'replicar', 'reacciones'].filter(k => secs.includes(k)), notas: /Notas/.test(nav), pronto: !!document.querySelector('#hnav .hi[data-sec="agente"] .hpro'), ia: $('lvModeTr').classList.contains('pronto') }; });
      check('versión de pruebas: sin Radar, Qué peta, Replicar, Reacciones ni Notas; el clipping con IA, «Pronto»', !beta.fuera.length && !beta.notas && beta.pronto && beta.ia, beta);
      const beta2 = await p.evaluate(() => { const v = id => { const e = $(id); return !!e && getComputedStyle(e).display !== 'none'; };
        return { wipe: !!$('setWipe'), cc: v('ccBtn') || v('seCC'), ai: v('ezGo') || !!document.querySelector('.se-ai') && getComputedStyle(document.querySelector('.se-ai')).display !== 'none', subs: !$('seSubsOn').disabled && !document.querySelector('[data-tab="subs"] .hpro') && !document.querySelector('.se-subt.pronto'), mant: getComputedStyle(document.querySelector('.set-mant')).display };  });
      check('versión de pruebas: sin CapCut ni «Editar con IA», subtítulos ya sin «Pronto» y un botón para borrar todo', beta2.wipe && !beta2.cc && !beta2.ai && beta2.subs && beta2.mant === 'none', beta2);
      const cx3 = await p.evaluate(async () => { const S0 = liveSessions, w0 = liveWant, f0 = lvFocus, pl = livePoll; const mk = () => ({ getFileHandle: async () => { throw new Error('no'); }, getDirectoryHandle: async () => { throw new Error('no'); } }); const now = Date.now() / 1000;
        liveSessions = { zz: { name: 'zz_x', h: mk(), on: true, segs: [{ t0: now - 600, t1: now }], status: { slug: 'zz', started: now - 600, updated: now, live: true }, moments: [{ id: 'c1', src: 'chat', t0: now - 150, t1: now - 120, x: 2.4 }, { id: 'c2', src: 'chat', t0: now - 60, t1: now - 30, x: 3.4 }] } };
        const co = ezPref('critOff'), xe = ezPref('lvExtra'); $('home').hidden = true; $('livePage').hidden = false; ezPref('critOff', '[]'); ezPref('lvExtra', '1'); liveWant = ['zz']; lvFocus = 'zz'; livePoll = async () => {}; liveRender(); $('lvModeSt').click(); await new Promise(r => setTimeout(r, 600)); stTick();
        const n = document.querySelectorAll('#stItems .st-m').length; let t = 0; const t0 = toast; toast = () => t++; liveNotify(liveSessions.zz, { src: 'chat', x: 2.5 }); const low = t; liveNotify(liveSessions.zz, { src: 'chat', x: 3.5 }); toast = t0;
        ezPref('critOff', co || ''); ezPref('lvExtra', xe || '0'); liveSessions = S0; liveWant = w0; lvFocus = f0; livePoll = pl; return { n, low, high: t - low }; });
      check('el chat solo avisa desde ×3 (bandas y avisos)', cx3.n === 1 && cx3.low === 0 && cx3.high === 1, cx3);
      // Catálogo: lee las cuentas, saca lo que va por encima de lo normal y «Editar» lo abre en el editor
      const ct = await p.evaluate(async () => { const now = Date.now() / 1000, it = [];
        for (let i = 0; i < 8; i++) it.push({ id: 'a' + i, url: 'https://www.tiktok.com/@clipero/video/10' + i, acc: 'clipero', views: i === 3 ? 90000 : 10000 + i * 500, ts: now - (i + 2) * 86400, desc: 'clip ' + i });
        const d0 = dlAsk, n0 = newClip; let asked = null, opened = null; dlAsk = async b => { asked = b; return { items: it }; };
        newClip = async () => {}; const g0 = $('ezLinkGo').onclick; $('ezLinkGo').onclick = () => { opened = $('ezLinkUrl').value; };
        ezPref('ctAccs', '[]'); ezPref('ctThr', '2'); setHomeSec('catalogo'); $('ctIn').value = 'https://www.tiktok.com/@Clipero'; $('ctAdd').click(); await ctRun(false);
        const cards = [...document.querySelectorAll('#ctList .ct-c')]; const x = cards[0] && cards[0].querySelector('.ct-x').textContent;
        cards[0] && cards[0].querySelector('.ct-ed').click(); await new Promise(r => setTimeout(r, 50));
        const nuevo1 = document.querySelectorAll('#ctList .ct-new').length;   // primera revisión: nada «nuevo»
        it.push({ id: 'b', url: 'https://www.tiktok.com/@clipero/video/200', acc: 'clipero', views: 150000, ts: now - 3 * 3600, desc: 'otro' });
        await ctRun(false); const nuevos = [...document.querySelectorAll('#ctList .ct-c.nuevo')].map(c => c.querySelector('.ct-acc2').textContent), first = document.querySelector('#ctList .ct-c').classList.contains('nuevo');
        ezPref('ctWin', '24'); await ctRender(); const en24 = document.querySelectorAll('#ctList .ct-c').length; ezPref('ctWin', 'all');
        await ctRun(false); const nuevo3 = document.querySelectorAll('#ctList .ct-new').length;   // otra revisión sin cambios: ya no son nuevos
        // ordenar por recientes y «Personalizado»: las últimas N horas
        ezPref('ctSort', 'reciente'); await ctRender(); const rec = [...document.querySelectorAll('#ctList .ct-c .ct-ds')].map(e => e.textContent);
        ezPref('ctSort', 'viral'); ezPref('ctWin', 'c'); ezPref('ctHrs', '5'); await ctRender(); const c5 = document.querySelectorAll('#ctList .ct-c').length, hrsVis = !$('ctHrs').closest('.ct-hrs').hidden;
        ezPref('ctHrs', '200'); await ctRender(); const c200 = document.querySelectorAll('#ctList .ct-c').length; ezPref('ctWin', 'all'); await ctRender();
        const umb = [...document.querySelectorAll('#ctThr button')].map(b => b.textContent).join(' '), media = /media/.test(document.querySelector('#ctList .ct-v').textContent);
        ezPref('ctThr', '0'); await ctRender(); const todos = document.querySelectorAll('#ctList .ct-c').length; ezPref('ctThr', '2');
        dlAsk = d0; newClip = n0; $('ezLinkGo').onclick = g0; ezPref('ctAccs', '[]'); try { await kv.set('catalogo', { at: 0, items: [] }); } catch {} CT.items = []; setHomeSec('inicio');
        return { accs: asked && asked.accounts, n: cards.length, x, opened, nuevo1, nuevos: nuevos.length, first, en24, nuevo3, rec, c5, hrsVis, c200, umb, media, todos }; });
      check('Catálogo: detecta el clip que va ×N por encima de lo normal y «Editar» lo abre', ct.n === 1 && /^×\d/.test(ct.x) && ct.accs && ct.accs[0] === 'clipero' && /video\/103$/.test(ct.opened || ''), ct);
      check('Catálogo: al revisar otra vez, lo recién detectado sale como «Nuevo» y primero; el filtro de tiempo funciona', ct.nuevo1 === 0 && ct.nuevos === 1 && ct.first && ct.en24 === 1 && ct.nuevo3 === 0, ct);
      check('Catálogo: ordenar por recientes, últimas N horas a mano, ×1,5–×4 frente a la media de la cuenta', ct.rec[0] === 'otro' && ct.c5 === 1 && ct.hrsVis && ct.c200 === 2 && ct.umb === 'Todos ×1,5 ×2 ×3 ×4' && ct.media, ct);
      check('Catálogo: con «Todos» salen todos los clips (el ×N es solo un filtro)', ct.todos === 9, ct);
      check('sin errores en el directo', !errs.length, errs[0]);
      await ctx.close();
    }
    // Catálogo → «Editar del directo»: del clip del clipper al trozo del directo original (con un grabador de mentira)
    {
      const { execFileSync } = require('child_process');
      const mk = (name, args) => { const f = path.join(TMP, name); if (!fs.existsSync(f)) execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, f]); return f; };
      // el trozo que devuelve el grabador (50 s del directo; cada instante suena distinto) y el clip del clipper (del 18 al 30, vertical y recomprimido)
      const trozo = mk('ct-directo.mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=50', '-f', 'lavfi', '-i', 'anoisesrc=d=50:c=pink:r=44100:a=0.5:seed=5', '-filter:a', 'tremolo=f=0.7:d=0.9', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '30', '-c:a', 'aac', '-b:a', '128k', '-shortest']);
      const clip = mk('ct-clipper.mp4', ['-ss', '18', '-t', '12', '-i', trozo, '-vf', 'crop=202:360,scale=360:640', '-af', 'volume=0.6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k']);
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort()); await p.goto(PC); await p.waitForTimeout(1200);
      await p.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.id = 'ctTestIn'; i.hidden = true; document.body.append(i); });
      await p.setInputFiles('#ctTestIn', [trozo, clip]);
      await p.evaluate(async () => {
        const [trozo, clip] = $('ctTestIn').files; const G = window.__g = { mode: 'ok', reqs: [], stops: 0, bajadas: 0, trozo, clip };
        // la carpeta del grabador, de mentira (en memoria), con un grabador que contesta a lo que Cortex le deja en descargas/req
        const mkDir = () => { const files = new Map(), dirs = new Map(); return { kind: 'directory', _f: files, _d: dirs,
          getDirectoryHandle: async (n, o) => { if (!dirs.has(n)) { if (!(o && o.create)) throw new DOMException('no está', 'NotFoundError'); dirs.set(n, mkDir()); } return dirs.get(n); },
          getFileHandle: async (n, o) => { if (!files.has(n)) { if (!(o && o.create)) throw new DOMException('no está', 'NotFoundError'); files.set(n, new Blob([])); }
            return { kind: 'file', getFile: async () => new File([files.get(n)], n), createWritable: async () => ({ write: async v => { files.set(n, v instanceof Blob ? v : new Blob([v])); }, close: async () => {} }) }; } }; };
        const root = mkDir(), dl = await root.getDirectoryHandle('descargas', { create: true }), rq = await dl.getDirectoryHandle('req', { create: true }), out = await dl.getDirectoryHandle('out', { create: true });
        const put = (d, n, v) => d._f.set(n, v instanceof Blob ? v : new Blob([JSON.stringify(v)]));
        put(dl, 'vivo.json', { t: Date.now() / 1000 + 1e6, v: 46 }); put(dl, 'orig_x.mp4', trozo); G.root = root;
        getLiveDir = async () => root; writeGrabadorFiles = async () => {};
        grabFetch = async (url, a, b2, say) => { G.bajadas++; say('Descargando el vídeo…', 0.5); await sleep(50); return { file: clip, handle: null, title: 'clip', out: { file: 'descargas/clip.mp4' } }; };
        const done = new Set();
        setInterval(async () => { for (const [n, blob] of rq._f) {
          if (n.endsWith('.stop') && !done.has(n)) { done.add(n); G.stops++; put(out, n.replace('.stop', '.json'), { status: 'error', code: 'cancelado', error: 'Cancelado' }); }
          if (!n.endsWith('.json') || done.has(n)) continue; done.add(n);
          const q = JSON.parse(await blob.text()); G.reqs.push(q);
          put(out, n, { status: 'working', msg: 'Buscando el momento en el directo del 08/12 20:00… (minuto 50)' });
          if (G.mode === 'ok') setTimeout(() => put(out, n, { status: 'done', file: 'descargas/orig_x.mp4', offset: 16.5, dur: 12, donde: 'vod', plat: 'kick', en: 3016.5, inicio: 1, slug: q.slug }), 1500);   // el grabador acierta «más o menos»: la página afina
          if (G.mode === 'endirecto') setTimeout(() => put(out, n, { status: 'error', code: 'endirecto', error: 'westcol sigue en directo y Kick no deja bajar ese trozo hasta que termine', plat: 'kick', inicio: 1, grabado: 0, grabando: false, visto: [] }), 300);
          if (G.mode === 'nodirecto') setTimeout(() => put(out, n, { status: 'error', code: 'nodirecto', error: 'No encuentro ningún directo', visto: [] }), 300);
        } }, 100);
        // tres clips que petan: uno nombra al streamer en el texto, otro es de una cuenta que lleva su nombre y otro no dice nada
        const now = Date.now() / 1000, it = [];
        for (const [acc, desc] of [['clipero', 'lo que dijo WESTCOL en directo #westcol'], ['ibaiclips_', 'tremendo'], ['random99', 'jajaja mira esto']])
          for (let i = 0; i < 8; i++) it.push({ id: acc + i, url: `https://www.tiktok.com/@${acc}/video/10${i}`, acc, views: i === 3 ? 90000 : 10000 + i * 500, ts: now - (i + 2) * 3600, desc: i === 3 ? desc : 'clip ' + i, dur: 12 });
        dlAsk = async () => ({ items: it }); lsMineSlugs = async () => ['westcol', 'tw.ibai'];
        ezPref('ctAccs', JSON.stringify(['@clipero', '@ibaiclips_', '@random99'])); ezPref('ctWho', '{}'); ezPref('ctThr', '3'); ezPref('ctWin', 'all'); ezPref('stAutoOff', '1'); ezPref('quickEd', '1');
        setHomeSec('catalogo'); await ctRender(); await ctRun(false);
      });
      const card = acc => p.locator('#ctList .ct-c', { has: p.locator('.ct-acc2', { hasText: acc }) });
      const c0 = await p.evaluate(() => [...document.querySelectorAll('#ctList .ct-c')].map(c => ({ acc: c.querySelector('.ct-acc2').textContent, who: c.querySelector('.ct-who').textContent, bt: [...c.querySelectorAll('.ct-bt button')].map(b => b.textContent) })));
      const who = Object.fromEntries(c0.map(c => [c.acc, c.who]));
      check('Catálogo: cada tarjeta lleva «Editar del directo», «Editar este clip» y «Ver»', c0.length === 3 && c0.every(c => c.bt.join('|') === 'Editar del directo|Editar este clip|Ver'), c0);
      check('Catálogo: sabe de qué streamer es por el texto o por el nombre de la cuenta; si no, lo pregunta', /westcol/.test(who['@clipero']) && /ibai · Twitch/.test(who['@ibaiclips_']) && /¿De qué streamer es\?/.test(who['@random99']), who);
      await p.screenshot({ path: path.join(TMP, 'ct-1-tarjetas.png') });
      // 1) todo va bien: progreso en la tarjeta y se abre el trozo del directo, recortado donde lo cortó el clipper
      await card('@clipero').locator('.ct-dir').click();
      await p.waitForFunction(() => /Buscando el momento/.test((document.querySelector('#ctList .ct-pm') || {}).textContent || ''), null, { timeout: 8000 });
      const prog = await p.evaluate(() => ({ msg: document.querySelector('#ctList .ct-pm').textContent, stop: !!document.querySelector('#ctList .ct-stop'), otros: document.querySelectorAll('#ctList .ct-dir').length }));
      await p.screenshot({ path: path.join(TMP, 'ct-2-progreso.png') });
      await p.waitForFunction(() => loaded && !$('stEd').hidden && !$('seExp').disabled, null, { timeout: 30000 });
      await p.waitForTimeout(400);
      const ed = await p.evaluate(() => ({ req: window.__g.reqs[0], name: file && file.name, dur: Math.round(vid.duration), r: srcRange().map(v => +v.toFixed(2)), home: $('home').hidden, tl: [+$('seA').min, +$('seA').max], t: $('seT').textContent, job: CT.job, meta: clipMeta.catalogo }));
      await p.screenshot({ path: path.join(TMP, 'ct-3-editor.png') });
      check('«Editar del directo»: pide al grabador el directo de ese streamer con el clip y la hora de subida, y enseña por dónde va (con «Cancelar»)',
        ed.req && ed.req.kind === 'original' && ed.req.slug === 'westcol' && ed.req.clip === 'descargas/clip.mp4' && ed.req.ts > 1e9 && /video\/103$/.test(ed.req.url) && /Buscando el momento en el directo/.test(prog.msg) && prog.stop && prog.otros === 2, { req: ed.req, prog });
      check('«Editar del directo»: abre en el editor el trozo del directo original, recortado justo donde lo cortó el clipper y con margen para ajustar',
        ed.home && /^westcol_directo_50-16\.mp4$/.test(ed.name || '') && ed.dur === 50 && Math.abs(ed.r[0] - 18) < 0.35 && Math.abs(ed.r[1] - 30) < 0.35 && ed.tl[0] === 0 && ed.tl[1] >= 49 && /12 s/.test(ed.t) && !ed.job && ed.meta && ed.meta.slug === 'westcol', ed);
      // 2) no se sabe de quién es: se pregunta, se recuerda para esa cuenta y se puede cambiar
      await p.evaluate(async () => { await stEdClose(); setHomeSec('catalogo'); await ctRender(); window.__g.reqs.length = 0; });
      await p.waitForSelector('#ctList .ct-c');
      await card('@random99').locator('.ct-dir').click();
      await p.waitForSelector('.ct-ask'); await p.screenshot({ path: path.join(TMP, 'ct-4-pregunta.png') });
      const ask = await p.evaluate(() => ({ t: document.querySelector('.ct-ask strong').textContent, ops: [...document.querySelectorAll('.ct-ask-b')].map(b => b.textContent) }));
      await p.evaluate(() => { window.__g.mode = 'lento'; }); await p.locator('.ct-ask-b', { hasText: 'ibai' }).click();
      await p.waitForFunction(() => window.__g.reqs.length === 1 && document.querySelector('#ctList .ct-stop'), null, { timeout: 8000 });
      // 3) cancelar: la tarjeta vuelve a como estaba y al grabador se le dice que pare
      await p.locator('#ctList .ct-stop').click(); await p.waitForTimeout(600);
      const can = await p.evaluate(() => ({ slug: window.__g.reqs[0].slug, mem: JSON.parse(ezPref('ctWho'))['@random99'], who: [...document.querySelectorAll('#ctList .ct-c')].find(c => c.dataset.url.includes('random99')).querySelector('.ct-who').textContent, stops: window.__g.stops, job: CT.job, pg: document.querySelectorAll('#ctList .ct-pg, #ctList .ct-er').length, bajadas: window.__g.bajadas }));
      check('si no se sabe de qué streamer es, lo pregunta con tus canales y lo recuerda para esa cuenta', /De qué streamer/.test(ask.t) && ask.ops.length === 2 && /westcol/.test(ask.ops[0]) && /ibai.*Twitch/.test(ask.ops[1]) && can.slug === 'tw.ibai' && can.mem === 'tw.ibai' && /ibai · Twitch · cambiar/.test(can.who), { ask, can });
      check('«Cancelar» para la búsqueda: avisa al grabador y la tarjeta vuelve a sus botones', can.stops === 1 && !can.job && can.pg === 0, can);
      // se puede cambiar el streamer recordado desde la tarjeta
      await card('@random99').locator('.ct-who').click(); await p.waitForSelector('.ct-ask');
      await p.fill('.ct-ask-o input', 'https://kick.com/Zelika'); await p.click('.ct-ask-o button'); await p.waitForTimeout(200);
      const chg = await p.evaluate(() => JSON.parse(ezPref('ctWho'))['@random99']);
      check('el streamer de una cuenta se puede cambiar (también escribiendo otro canal o pegando su enlace)', chg === 'zelika', chg);
      // 4) no hay directo de ese día: mensaje claro en la tarjeta y «Elegir el vídeo del directo» lo busca en el archivo que elijas
      await p.evaluate(() => { window.__g.mode = 'nodirecto'; });
      await card('@random99').locator('.ct-dir').click();
      await p.waitForSelector('#ctList .ct-er', { timeout: 8000 }); await p.screenshot({ path: path.join(TMP, 'ct-5-error.png') });
      const er = await p.evaluate(() => ({ msg: document.querySelector('#ctList .ct-er > span').textContent, bt: [...document.querySelectorAll('#ctList .ct-er button')].map(b => b.textContent), job: CT.job }));
      check('sin directo de ese día: lo dice claro en la tarjeta y ofrece elegir el vídeo, reintentar o cambiar de streamer', /No encuentro el directo de zelika de ese día/.test(er.msg) && er.bt.join('|') === 'Elegir el vídeo del directo|Reintentar|Es de otro streamer|Cerrar' && !er.job, er);
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#ctList .ct-pick')]);
      await fc.setFiles(trozo);
      await p.waitForFunction(() => loaded && !$('stEd').hidden && !$('seExp').disabled && file && /ct-directo/.test(file.name), null, { timeout: 30000 });
      await p.waitForTimeout(300);
      const man = await p.evaluate(() => ({ name: file.name, r: srcRange().map(v => +v.toFixed(2)), reqs: window.__g.reqs.length, errs: CT.errs.size }));
      check('«Elegir el vídeo del directo»: busca el clip dentro del archivo elegido y lo abre recortado ahí', Math.abs(man.r[0] - 18) < 0.35 && Math.abs(man.r[1] - 30) < 0.35 && man.errs === 0, man);
      // si mientras busca te vas a otra sección, no te cambia de pantalla: el trozo queda listo en la tarjeta
      await p.evaluate(async () => { await stEdClose(); setHomeSec('catalogo'); await ctRender(); window.__g.mode = 'ok'; ezPref('ctWho', '{}'); });
      await card('@clipero').locator('.ct-dir').click(); await p.evaluate(() => setHomeSec('inicio'));
      await p.waitForFunction(() => CT.ready.size === 1, null, { timeout: 30000 });
      const lst = await p.evaluate(async () => { const quieto = !$('home').hidden && homeSec === 'inicio'; setHomeSec('catalogo'); await ctRender(); const c = [...document.querySelectorAll('#ctList .ct-c')].find(c => c.dataset.url.includes('clipero')); return { quieto, txt: c.querySelector('.ct-ok span').textContent, bt: !!c.querySelector('.ct-open') }; });
      await p.click('#ctList .ct-open'); await p.waitForFunction(() => loaded && !$('stEd').hidden && !$('seExp').disabled && file && /westcol_directo/.test(file.name), null, { timeout: 30000 });
      const lst2 = await p.evaluate(() => srcRange().map(v => +v.toFixed(2)));
      check('si te vas a otra pantalla mientras busca, no te la cambia: queda «listo» en la tarjeta y lo abres cuando quieras', lst.quieto && /listo/.test(lst.txt) && lst.bt && Math.abs(lst2[0] - 18) < 0.35 && Math.abs(lst2[1] - 30) < 0.35, { lst, lst2 });
      // 5) «Editar este clip» sigue abriendo el vídeo del clipper
      const este = await p.evaluate(async () => { await stEdClose(); setHomeSec('catalogo'); await ctRender(); let opened = null; const n0 = newClip, g0 = $('ezLinkGo').onclick; newClip = async () => {}; $('ezLinkGo').onclick = () => { opened = $('ezLinkUrl').value; };
        [...document.querySelectorAll('#ctList .ct-c')].find(c => c.dataset.url.includes('clipero')).querySelector('.ct-ed').click(); await sleep(60); newClip = n0; $('ezLinkGo').onclick = g0; return opened; });
      check('«Editar este clip» sigue abriendo el vídeo del clipper', /@clipero\/video\/103$/.test(este || ''), este);
      // 6) el directo sigue en marcha y ese trozo no está grabado: se dice la verdad, se queda esperando y se reintenta solo hasta que aparece
      await p.evaluate(async () => { setHomeSec('catalogo'); await ctRender(); window.__g.mode = 'endirecto'; window.__g.reqs.length = 0; });
      await card('@clipero').locator('.ct-dir').click();
      await p.waitForSelector('#ctList .ct-wt', { timeout: 10000 }); await p.screenshot({ path: path.join(TMP, 'ct-6-espera.png') });
      const w1 = await p.evaluate(() => ({ msg: document.querySelector('#ctList .ct-wt > span').textContent, bt: [...document.querySelectorAll('#ctList .ct-wt button')].map(b => b.textContent), wait: CT.wait.size, saved: JSON.parse(ezPref('ctWait')).map(w => w.slug), errs: CT.errs.size, job: CT.job }));
      check('directo en marcha y sin grabar: lo dice tal cual (Kick no deja bajarlo hasta que termine) y se queda esperando, sin pedirte nada',
        w1.msg === 'Ese trozo pasó antes de que Cortex empezara a grabar a westcol. Kick no deja bajarlo hasta que termine el directo; cuando termine, Cortex lo reintentará solo.' && w1.bt.join('|') === 'Reintentar ahora|Elegir el vídeo del directo|Dejar de esperar' && w1.wait === 1 && w1.saved.join() === 'westcol' && !w1.errs && !w1.job, w1);
      const w2 = await p.evaluate(async () => { const G = window.__g; await ctWaitTick(); const pronto = G.reqs.length; [...CT.wait.values()][0].next = 0; await ctWaitTick(); const sigue = { n: G.reqs.length, wait: CT.wait.size, wt: !!document.querySelector('#ctList .ct-wt'), err: CT.errs.size };
        // se recupera al volver a abrir Cortex; y si el grabador está cerrado, el reintento espera a la siguiente vuelta sin dar error
        CT.wait.clear(); ctWaitLoad(); const vuelve = CT.wait.size; const v0 = G.root._d.get('descargas')._f.get('vivo.json'); G.root._d.get('descargas')._f.set('vivo.json', new Blob(['{"t":1,"v":46}']));
        [...CT.wait.values()][0].next = 0; await ctWaitTick(); const cerrado = { n: G.reqs.length, wait: CT.wait.size, err: CT.errs.size }; G.root._d.get('descargas')._f.set('vivo.json', v0);
        // el directo termina: el siguiente reintento lo encuentra, avisa y lo deja listo en la tarjeta (sin cambiarte de pantalla)
        G.mode = 'ok'; [...CT.wait.values()][0].next = 0; await ctWaitTick();
        const c = [...document.querySelectorAll('#ctList .ct-c')].find(c => c.dataset.url.includes('clipero'));
        return { pronto, sigue, vuelve, cerrado, n: G.reqs.length, wait: CT.wait.size, saved: ezPref('ctWait'), ready: CT.ready.size, toast: $('toast').textContent, open: !!c.querySelector('.ct-open'), enCat: !$('home').hidden && homeSec === 'catalogo' && $('stEd').hidden }; });
      await p.screenshot({ path: path.join(TMP, 'ct-7-listo.png') });
      check('se reintenta solo cada pocos minutos (no antes de tiempo), sigue esperando mientras dure el directo y se recupera al reabrir Cortex',
        w2.pronto === 1 && w2.sigue.n === 2 && w2.sigue.wait === 1 && w2.sigue.wt && !w2.sigue.err && w2.vuelve === 1 && w2.cerrado.n === 2 && w2.cerrado.wait === 1 && !w2.cerrado.err, w2);
      check('cuando el directo guardado aparece, lo encuentra él solo: avisa y lo deja listo en la tarjeta sin cambiarte de pantalla',
        w2.n === 3 && w2.wait === 0 && w2.saved === '[]' && w2.ready === 1 && /Ya está el trozo del directo de westcol/.test(w2.toast) && w2.open && w2.enCat, w2);
      // Ajustes → Catálogo: el interruptor, las horas y el tope; y lo que se le dice al grabador (a qué streamers graba solo)
      const aj = await p.evaluate(async () => { const G = window.__g, cfg = async () => { await writeLiveConfig(); return JSON.parse(await G.root._f.get('config.json').text()).catalogo; };
        setHomeSec('ajustes'); await sleep(50); const card = $('setCat'), o = { card: !!card, lab: card && card.querySelector('.toggle').textContent, on: $('ctRec').checked, h: $('ctRecH').value, gb: $('ctRecGb').value, hint: $('ctRecSt').textContent };
        o.c1 = await cfg(); $('ctRecH').value = '12'; $('ctRecH').onchange(); $('ctRecGb').value = '25'; $('ctRecGb').onchange(); $('ctRec').click(); o.c2 = await cfg(); o.msgOff = ctWaitMsg('westcol', { plat: 'kick' }); $('ctRec').click(); o.c3 = await cfg(); return o; });
      await p.screenshot({ path: path.join(TMP, 'ct-8-ajustes.png') });
      check('Ajustes → Catálogo: «Grabar solos los directos de los streamers del Catálogo» (encendido), 24 h y 40 GB de serie, y se pueden cambiar',
        aj.card && aj.lab === 'Grabar solos los directos de los streamers del Catálogo' && aj.on && aj.h === '24' && aj.gb === '40' && /720p/.test(aj.hint) && aj.c2.grabar === false && aj.c2.horas === 12 && aj.c2.gb === 25 && aj.c3.grabar === true && /enciende en Ajustes/.test(aj.msgOff), aj);
      check('al grabador se le dice a quién grabar solo: los streamers de los clips del Catálogo (los de más clips primero)', aj.c1 && aj.c1.grabar === true && aj.c1.canales.join() === 'tw.ibai,westcol' && aj.c1.horas === 24 && aj.c1.gb === 40, aj.c1);
      check('sin errores en «Editar del directo»', !errs.length, errs[0]);
      await ctx.close();
    }
    // Música viral: canciones en tendencia por país (app o grabador, de mentira), buscador, «Usar en mi clip» y la música en el panel del clip
    {
      const { execFileSync, spawnSync } = require('child_process');
      // la canción de prueba: 10 s a 1000 Hz y luego 10 s a 2500 Hz (así se sabe desde qué segundo suena en el clip exportado)
      const song = path.join(TMP, 'mv-cancion.mp3');
      if (!fs.existsSync(song)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=1000:d=10', '-f', 'lavfi', '-i', 'sine=f=2500:d=10', '-filter_complex', '[0][1]concat=n=2:v=0:a=1', '-c:a', 'libmp3lame', '-b:a', '64k', song]);
      const band = (f, hz) => { const r = spawnSync('ffmpeg', ['-v', 'info', '-i', f, '-af', `bandpass=f=${hz}:width_type=h:w=200,volumedetect`, '-f', 'null', '-']); const m = /mean_volume: ([-\d.]+) dB/.exec(String(r.stderr)); return m ? +m[1] : -99; };
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort());
      await p.addInitScript(mp3 => {
        const M = window.__mv = { calls: [], top: 'ok', search: 'ok', audio: 'ok', sound: '', shows: [], bytes: Uint8Array.from(atob(mp3), c => c.charCodeAt(0)) };
        const song = (c, i) => ({ id: '70000000000000000' + (10 + i), title: `Canción ${c} ${i}`, artist: 'Artista ' + i, cover: '', audio: `https://sf16.tiktokcdn.com/${c}${i}.mp3`, rank: i, diff: i, mov: ['igual', 'sube', 'baja', 'nuevo'][i % 4], usos: i === 1 ? 152000 : 0, trend: [1, 2, 3],
          vids: ['https://www.tiktok.com/@/video/730000000000000000' + i], link: 'https://www.tiktok.com/music/x-' + i });
        window.cortexApp = { isApp: true, info: async () => ({ version: '1.0.13' }), readDatos: async () => null, onUpdate: () => {}, openFolder: async () => {},
          musica: async q => { M.calls.push(q); await new Promise(r => setTimeout(r, 30));
            if (q.kind === 'top') return M.top === 'ok' ? { ok: true, country: q.country, login: true, items: [1, 2, 3, 4, 5].map(i => song(q.country, i)) } : M.top === 'captcha' ? { ok: true, items: [], captcha: true } : M.top === 'otro' ? { ok: true, country: 'US', items: [1, 2].map(i => song('US', i)) } : { ok: false, error: 'sin red' };
            if (q.kind === 'search') return M.search === 'ok' ? { ok: true, items: [{ id: '7111', title: 'La Morocha', artist: 'Luck Ra', audio: 'https://sf16.tiktokcdn.com/m.mp3', n: 3, dur: 58, vids: ['https://www.tiktok.com/@dos/video/2'], link: 'https://www.tiktok.com/music/x-7111' }] } : { ok: true, items: [], login: true };
            return M.sound === 'ok' ? { ok: true, audio: 'https://sf16.tiktokcdn.com/ficha.mp3', usos: 999 } : { ok: true, audio: '' }; },
          musicaAudio: async u => { M.calls.push({ kind: 'audio', u }); return M.audio === 'ok' ? { ok: true, bytes: M.bytes, ext: 'mp3' } : { ok: false, error: 'TikTok contesta 403' }; },
          musicaShow: async c => { M.shows.push(c); return true; }, radarShow: async u => { M.shows.push(u); return true; } };
      }, fs.readFileSync(song).toString('base64'));
      await p.goto(PC); await p.waitForTimeout(1200);
      // el grabador de mentira: una carpeta en memoria que contesta a lo que Cortex le deja en descargas/req
      await p.evaluate(() => {
        const G = window.__g = { reqs: [], on: true, v: 44 };
        const mkDir = () => { const files = new Map(), dirs = new Map(); return { kind: 'directory', _f: files, _d: dirs,
          getDirectoryHandle: async (n, o) => { if (!dirs.has(n)) { if (!(o && o.create)) throw new DOMException('no está', 'NotFoundError'); dirs.set(n, mkDir()); } return dirs.get(n); },
          getFileHandle: async (n, o) => { if (!files.has(n)) { if (!(o && o.create)) throw new DOMException('no está', 'NotFoundError'); files.set(n, new Blob([])); }
            return { kind: 'file', getFile: async () => new File([files.get(n)], n), createWritable: async () => ({ write: async v => { files.set(n, v instanceof Blob ? v : new Blob([v])); }, close: async () => {} }) }; } }; };
        const root = mkDir(); let dl, rq, out, mus;
        const put = (d, n, v) => d._f.set(n, v instanceof Blob ? v : new Blob([JSON.stringify(v)]));
        (async () => { dl = await root.getDirectoryHandle('descargas', { create: true }); rq = await dl.getDirectoryHandle('req', { create: true }); out = await dl.getDirectoryHandle('out', { create: true }); mus = await dl.getDirectoryHandle('musica', { create: true }); })();
        getLiveDir = async () => root; writeGrabadorFiles = async () => {};
        const done = new Set();
        setInterval(() => { if (!dl) return; put(dl, 'vivo.json', { t: G.on ? Date.now() / 1000 + 1e6 : 1, v: G.v });
          for (const [n, blob] of rq._f) { if (!n.endsWith('.json') || done.has(n)) continue; done.add(n);
            blob.text().then(t => { const q = JSON.parse(t); G.reqs.push(q); const id = n.slice(0, -5);
              if (q.kind === 'musica' && q.modo === 'top') { mus._f.set(id + '.jsonl', new Blob([[1, 2, 3].map(i => JSON.stringify({ id: '8' + i, title: 'Del grabador ' + i, artist: 'G' + i, rank: i, mov: 'sube', diff: 1, audio: '', vids: ['https://www.tiktok.com/@/video/9' + i], country: q.country })).join('\n')])); put(out, n, { status: 'done', file: 'descargas/musica/' + id + '.jsonl', country: q.country, via: 'lista', n: 3 }); }
              else if (q.kind === 'musica') { mus._f.set(id + '.jsonl', new Blob([JSON.stringify({ id: 'yt:abcDEF12345', title: 'La Morocha (Video Oficial)', artist: 'Luck Ra', dur: 172, yt: 'https://www.youtube.com/watch?v=abcDEF12345', link: 'https://www.youtube.com/watch?v=abcDEF12345', src: 'youtube' })])); put(out, n, { status: 'done', file: 'descargas/musica/' + id + '.jsonl', via: 'youtube', n: 1 }); }
              else if (q.kind === 'musica_audio') { put(out, n, { status: 'working', msg: 'Descargando el sonido de un vídeo que la usa…' }); setTimeout(() => { mus._f.set('a_' + id + '.mp3', new Blob([window.__mv.bytes])); put(out, n, { status: 'done', file: 'descargas/musica/a_' + id + '.mp3', via: 'video', ext: 'mp3' }); }, 300); }
            }); } }, 80);
        ezPref('stAutoOff', '1'); ezPref('quickEd', '1'); ezPref('mvPais', ''); ezPref('mvPer', ''); ezPref('mvNext', '');
      });
      const rows = sel => p.evaluate(s => [...document.querySelectorAll(s + ' .mv-r')].map(r => ({ n: (r.querySelector('.mv-n') || {}).textContent || '', t: r.querySelector('.mv-tx b').textContent, a: r.querySelector('.mv-tx em').textContent, mv: ((r.querySelector('.mv-mv') || {}).className || '').replace('mv-mv', '').trim(), us: r.querySelector('.mv-us').textContent, bt: [...r.querySelectorAll('.mv-bt button')].map(b => b.textContent || b.getAttribute('aria-label')) })), sel);
      const tops = n => p.evaluate(n => window.__mv.calls.filter(c => c.kind === 'top').slice(n || 0).map(c => c.country + c.period), n);
      // 1) la sección, en el menú junto a Plantillas y Marca; al entrar lee España, últimos 7 días
      const menu = await p.evaluate(() => { const n = [...document.querySelectorAll('#hnav .hlbl, #hnav .hi[data-sec]')].map(e => e.textContent.trim()); return n.slice(n.indexOf('Biblioteca'), n.indexOf('Biblioteca') + 4).join('|'); });
      await p.evaluate(() => { MV.tab = 'top'; setHomeSec('musica'); }); await p.waitForSelector('#mvHost .mv-r');   // (la sección se abre en «De tu Catálogo»: su prueba va más abajo)
      const r1 = await rows('#mvHost'), i1 = await p.evaluate(() => ({ info: document.querySelector('#mvHost .mv-info').textContent, h: $('hSecName').textContent, soft: document.querySelector('#mvHost .mv-need').textContent }));
      check('Música viral: está en el menú, en «Biblioteca», y al entrar lee las canciones en tendencia de España (7 días)', menu === 'Biblioteca|Plantillas|Marca|Música viral' && i1.h === 'Música viral' && (await tops()).join() === 'ES7' && r1.length === 5 && /^5 canciones · España · últimos 7 días · actualizado hoy/.test(i1.info), { menu, i1, tops: await tops() });
      check('cada canción: puesto, título, artista, si sube o baja, cuántos vídeos la usan y sus botones', r1[0].n === '1' && r1[0].t === 'Canción ES 1' && r1[0].a === 'Artista 1' && r1.map(x => x.mv).join() === 'sube,baja,nuevo,igual,sube' && r1[0].us === '152 mil vídeos' && r1[0].bt.join('|') === 'Usar en mi clip|Ver en TikTok' && /Centro Creativo/.test(i1.soft), r1.slice(0, 2));
      // 2) otro país; al volver no se vuelve a pedir (está guardada); se guarda en este ordenador
      await p.locator('#mvHost .mv-pais button', { hasText: 'México' }).click(); await p.waitForFunction(() => /Canción MX 1/.test(document.querySelector('#mvHost .mv-list').textContent));
      await p.locator('#mvHost .mv-pais button', { hasText: 'España' }).click(); await p.waitForTimeout(400);
      const kv1 = await p.evaluate(async () => Object.keys((await kv.get('musica')).lists).sort().join());
      check('otro país (México) se pide y se guarda; al volver a España no se vuelve a pedir', (await tops()).join() === 'ES7,MX7' && kv1 === 'ES|7,MX|7' && (await rows('#mvHost'))[0].t === 'Canción ES 1', { tops: await tops(), kv1 });
      // 3) se refresca sola: al entrar si tiene más de 6 h; si es reciente, no
      await p.evaluate(async () => { MV.lists['ES|7'].at = Date.now() - 7 * 3600e3; setHomeSec('inicio'); setHomeSec('musica'); }); await p.waitForFunction(() => window.__mv.calls.filter(c => c.kind === 'top').length === 3 && !MV.busy);
      await p.evaluate(() => { setHomeSec('inicio'); setHomeSec('musica'); }); await p.waitForTimeout(400);
      const t3 = await tops(); await p.evaluate(async () => { MV.lists['ES|7'].at = Date.now() - 23 * 3600e3; await mvAuto(false); }); const t3b = await tops();
      check('se actualiza sola: al entrar con más de 6 h, y cada día con Cortex abierto; si es reciente, no se pide', t3.join() === 'ES7,MX7,ES7' && t3b.join() === 'ES7,MX7,ES7,ES7' && t3b.length === 4 && (await p.evaluate(() => window.__mv.calls[3].auto === true)), { t3, t3b });
      await p.locator('#mvHost .mv-per button', { hasText: '30 días' }).click(); await p.waitForFunction(() => window.__mv.calls.filter(c => c.kind === 'top').length === 5 && !MV.busy);
      check('periodo de 30 días', (await tops(4)).join() === 'ES30' && /últimos 30 días/.test(await p.textContent('#mvHost .mv-info')), await tops());
      await p.locator('#mvHost .mv-per button', { hasText: '7 días' }).click(); await p.waitForTimeout(200);
      // 4) si la app no puede, el grabador; si ninguno puede, se dice por qué y la lista de antes sigue ahí
      await p.evaluate(() => { window.__mv.top = 'fallo'; }); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => /Del grabador 1/.test(document.querySelector('#mvHost .mv-list').textContent));
      const g4 = await p.evaluate(() => ({ req: window.__g.reqs[0], via: MV.lists['ES|7'].via, n: document.querySelectorAll('#mvHost .mv-r').length }));
      check('si la app no trae la lista, se pide al grabador (mismo país y periodo)', g4.req.kind === 'musica' && g4.req.modo === 'top' && g4.req.country === 'ES' && g4.req.period === 7 && g4.via === 'grabador' && g4.n === 3, g4);
      await p.evaluate(() => { window.__g.on = false; }); await p.waitForTimeout(250); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && document.querySelector('#mvHost .mv-st').textContent);
      const f4 = await p.evaluate(() => ({ st: document.querySelector('#mvHost .mv-st').textContent, n: document.querySelectorAll('#mvHost .mv-r').length }));
      check('si no puede ninguno de los dos, lo dice claro y la lista de antes sigue', /No he podido actualizar la lista: la app no ha podido \(sin red\)\. Abre el grabador de Cortex/.test(f4.st) && f4.n === 3, f4);
      await p.evaluate(() => { window.__g.v = 43; window.__g.on = true; }); await p.waitForTimeout(250); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && /grabador nuevo/.test(document.querySelector('#mvHost .mv-st').textContent));
      await p.evaluate(() => { window.__g.v = 44; window.__g.on = false; window.__mv.top = 'captcha'; }); await p.waitForTimeout(250); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && !document.querySelector('#mvHost .mv-need').hidden && /verificación/.test(document.querySelector('#mvHost .mv-need').textContent));
      await p.click('#mvHost .mv-need button');
      check('grabador antiguo: se avisa; verificación de TikTok: se te pide que la pases tú en su ventana (Cortex no la resuelve)', (await p.evaluate(() => window.__mv.shows.join())) === 'cc' && /Abrir la ventana de TikTok/.test(await p.textContent('#mvHost .mv-need')));
      await p.evaluate(() => { window.__mv.top = 'otro'; }); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && /Canción US 1/.test(document.querySelector('#mvHost .mv-list').textContent));
      const o4 = await p.evaluate(() => ({ st: document.querySelector('#mvHost .mv-st').textContent, pais: document.querySelector('#mvHost .mv-pais .on').textContent, es: MV.lists['ES|7'].items[0].title }));
      check('si TikTok da la lista de otro país, se enseña diciendo de cuál es (y no se guarda como si fuera la pedida)', /solo me ha dado la lista de EE\. UU\. \(no la de España\)/.test(o4.st) && o4.pais === 'EE. UU.' && o4.es === 'Del grabador 1', o4);
      await p.evaluate(() => { window.__mv.top = 'ok'; window.__g.on = true; }); await p.locator('#mvHost .mv-pais button', { hasText: 'España' }).click(); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && /Canción ES 1/.test(document.querySelector('#mvHost .mv-list').textContent));
      // 5) buscador: sonidos de TikTok (app); si TikTok pide iniciar sesión, se te pide a ti y mientras busca el grabador (YouTube)
      await p.fill('#mvHost .mv-q', 'la morocha'); await p.press('#mvHost .mv-q', 'Enter'); await p.waitForFunction(() => MV.res && !MV.res.busy);
      const s5 = { rows: await rows('#mvHost'), info: await p.textContent('#mvHost .mv-info'), tab: await p.textContent('#mvHost .mv-tabs .on'), q: await p.evaluate(() => window.__mv.calls.filter(c => c.kind === 'search').map(c => c.q).join()) };
      check('buscar: salen los sonidos de TikTok con ese nombre', s5.q === 'la morocha' && s5.tab === 'Búsqueda' && s5.rows.length === 1 && s5.rows[0].t === 'La Morocha' && s5.rows[0].a === 'Luck Ra' && /en 3 vídeos de la búsqueda · 0:58/.test(s5.rows[0].us) && /1 resultado de «la morocha» · sonidos de TikTok/.test(s5.info), s5);
      await p.evaluate(() => { window.__mv.search = 'login'; }); await p.click('#mvHost .mv-qgo'); await p.waitForFunction(() => MV.res && !MV.res.busy && MV.res.via === 'youtube');
      const s5b = { rows: await rows('#mvHost'), need: await p.textContent('#mvHost .mv-need'), info: await p.textContent('#mvHost .mv-info') }; await p.click('#mvHost .mv-need button');
      check('si TikTok pide iniciar sesión: botón para que lo hagas tú, y mientras se busca en YouTube con el grabador', s5b.rows.length === 1 && /YouTube/.test(s5b.rows[0].a) && /Iniciar sesión en TikTok/.test(s5b.need) && /en YouTube/.test(s5b.info) && (await p.evaluate(() => window.__mv.shows.join())) === 'cc,https://www.tiktok.com/login', s5b);
      await p.evaluate(() => { window.__mv.search = 'ok'; }); await p.locator('#mvHost .mv-tabs button', { hasText: 'En tendencia' }).click();
      // 6) oír un trozo
      await p.locator('#mvHost .mv-r .mv-cv').first().click(); await p.waitForFunction(() => MV.playing && !mvAud.paused, null, { timeout: 15000 });
      const pl = await p.evaluate(() => ({ k: MV.playing, on: document.querySelector('#mvHost .mv-cv.on') && document.querySelector('#mvHost .mv-cv.on').getAttribute('aria-label') })); await p.locator('#mvHost .mv-r .mv-cv').first().click();
      check('«oír un trozo»: suena (si TikTok no la da directa, se baja por la app) y al pulsar otra vez para', pl.k === 'tt:7000000000000000011' && pl.on === 'Parar' && (await p.evaluate(() => mvAud.paused && !MV.playing)), pl);
      // 7) «Usar en mi clip» desde la sección: se baja, se guarda en Tu música con título y artista y queda para el próximo clip
      await p.locator('#mvHost .mv-r', { hasText: 'Canción ES 2' }).locator('.mv-use').click(); await p.waitForFunction(() => music.lib.length === 1 && !MV.jobs.size);
      const u7 = await p.evaluate(async () => { const it = music.lib[0], saved = (await db.all())[0]; return { id: it.id, name: it.name, title: it.title, artist: it.artist, size: it.blob.size, saved: saved && saved.id === it.id && saved.title === it.title && saved.blob.size === it.blob.size, next: ezPref('mvNext'),
        bt: [...document.querySelectorAll('#mvHost .mv-r')].find(r => /Canción ES 2/.test(r.textContent)).querySelector('.mv-use').textContent, tab: [...document.querySelectorAll('#mvHost .mv-tabs button')].map(b => b.textContent).join('|'), cur: !!music.cur }; });
      check('«Usar en mi clip»: baja el audio y lo guarda en Tu música con su título y artista; queda para el próximo clip', u7.id === 'tt:7000000000000000012' && u7.name === 'Canción ES 2 · Artista 2' && u7.title === 'Canción ES 2' && u7.artist === 'Artista 2' && u7.size > 50000 && u7.saved && u7.next === u7.id && u7.bt === 'En tu próximo clip' && /Tu música · 1/.test(u7.tab) && !u7.cur, u7);
      // 8) al abrir un clip, la canción se pone sola y en el panel se elige desde qué segundo empieza y el volumen
      await p.evaluate(async () => { await newClip(); }); await p.setInputFiles('#ezFile', tone());
      await p.waitForFunction(() => loaded && !$('stEd').hidden && !$('seExp').disabled && music.cur && !$('seMu1').hidden, null, { timeout: 30000 });
      const e8 = await p.evaluate(() => ({ cur: music.cur.id, keep: music.keep, t: $('seMuT').textContent, a: $('seMuA').textContent, st: $('seMuStartV').textContent, vol: $('seMuVolV').textContent, max: $('seMuStart').max, next: ezPref('mvNext'), pick: $('seMu0').hidden }));
      check('al abrir el clip la canción ya está puesta: se ve en «Música» con su título, artista, inicio y volumen', e8.cur === 'tt:7000000000000000012' && e8.keep && e8.t === 'Canción ES 2' && e8.a === 'Artista 2' && e8.st === '0:00 de 0:20' && e8.vol === '30 %' && +e8.max === 19 && e8.next === '' && e8.pick, e8);
      await p.evaluate(() => { const s = $('seMuStart'), v = $('seMuVol'); s.value = 12; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); v.value = 80; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(200);
      const e8b = await p.evaluate(async () => { const before = [$('mStart').value, $('mVol').value, $('seMuStartV').textContent];
        await applyStyle(cleanForPreset(effectivePreset(PRESETS[0]))); await applyStyle({ music: null, c: { mStart: '0', mVol: '10' } }); await sleep(50);   // cambiar de formato o aplicar una plantilla sin música
        return { before, after: [$('mStart').value, $('mVol').value], cur: music.cur && music.cur.id, start: (await db.all())[0].start }; });
      check('desde qué segundo empieza y el volumen se cambian en el panel; un cambio de formato o una plantilla no quitan ni mueven la canción', e8b.before.join('|') === '12|80|0:12 de 0:20' && e8b.after.join() === '12,80' && e8b.cur === 'tt:7000000000000000012' && e8b.start === 12, e8b);
      await p.click('#sePlay'); await p.waitForTimeout(900);
      const e8c = await p.evaluate(() => ({ sonando: !musicEl.paused, t: +musicEl.currentTime.toFixed(1), g: +musicGain.gain.value.toFixed(2) })); await p.evaluate(() => vid.pause());
      check('al reproducir el clip en el panel la canción suena desde ese segundo', e8c.sonando && e8c.t >= 12 && e8c.t < 14.5 && e8c.g > 0.3, e8c);
      // 9) se exporta con la canción, desde el segundo elegido; al quitarla, el clip sale sin ella
      await p.evaluate(() => { window.EXD = { secs: 3 }; });
      const x1 = await exportBlob(p); const f1 = path.join(TMP, 'mv-con.mp4'); fs.writeFileSync(f1, Buffer.from(x1.b64 || '', 'base64'));
      const con = { hi: band(f1, 2500), lo: band(f1, 1000), voz: band(f1, 330) };
      await p.evaluate(() => { try { seTabSet('musica'); } catch {} });
      await p.click('#seMuX'); await p.waitForTimeout(150); const sin0 = await p.evaluate(() => ({ cur: !!music.cur, pick: !$('seMu0').hidden }));
      const x2 = await exportBlob(p); const f2 = path.join(TMP, 'mv-sin.mp4'); fs.writeFileSync(f2, Buffer.from(x2.b64 || '', 'base64'));
      const sin = { hi: band(f2, 2500), voz: band(f2, 330) };
      check('el clip se exporta con la canción (el trozo desde el segundo 12) y con la voz del clip', !!x1.b64 && con.hi > -32 && con.hi - con.lo > 15 && con.voz > -40, con);
      check('«Quitar»: el clip se exporta sin la canción', !sin0.cur && sin0.pick && !!x2.b64 && sin.hi < con.hi - 25 && sin.voz > -40, { sin, con });
      // 10) elegir canción desde el panel del clip: ventana con las virales, el buscador y Tu música; «Usar» la pone al momento
      await p.evaluate(() => { try { seTabSet('musica'); } catch {} });
      await p.click('#seMuPick'); await p.waitForSelector('#mvPickBk .mv-r');
      const m10 = { tab: await p.textContent('#mvPickBk .mv-tabs .on'), bt: (await rows('#mvPickBk'))[0].bt.join('|') };
      // sin audio directo ni en la ficha del sonido: el grabador baja el sonido de un vídeo que la usa (y se avisa)
      await p.evaluate(() => { window.__mv.audio = 'fallo'; window.__g.reqs.length = 0; });
      await p.locator('#mvPickBk .mv-r', { hasText: 'Canción ES 3' }).locator('.mv-use').click();
      await p.waitForFunction(() => !$('mvPickBk') && music.cur && music.cur.id === 'tt:7000000000000000013', null, { timeout: 20000 });
      const m10b = await p.evaluate(() => ({ req: window.__g.reqs[0], via: music.cur.via, t: $('seMuT').textContent, toast: $('toast').textContent, start: $('mStart').value, vol: $('mVol').value, sound: window.__mv.calls.some(c => c.kind === 'sound' && c.id === '7000000000000000013'), lib: music.lib.length }));
      check('en el panel, «Elegir canción» abre las virales y «Usar» la pone al momento en el clip', m10.tab === 'En tendencia' && m10.bt === 'Usar|Ver en TikTok' && m10b.t === 'Canción ES 3' && m10b.start === '0' && m10b.vol === '80' && m10b.lib === 2, { m10, m10b });
      check('si TikTok no da el audio (ni directo ni en la ficha), el grabador baja el sonido de un vídeo que la usa, y se avisa', m10b.sound && m10b.req && m10b.req.kind === 'musica_audio' && m10b.req.id === '7000000000000000013' && /video\/7300000000000000003$/.test(m10b.req.vids[0]) && m10b.via === 'video' && /puede llevar voces/.test(m10b.toast), m10b);
      await p.evaluate(() => { window.__mv.audio = 'ok'; });
      // Tu música: lo guardado, usar otra y quitar una
      await p.evaluate(() => { try { seTabSet('musica'); } catch {} });
      await p.click('#seMuChg'); await p.waitForSelector('#mvPickBk .mv-r'); await p.locator('#mvPickBk .mv-tabs button', { hasText: 'Tu música' }).click();
      const l10 = await rows('#mvPickBk');
      await p.locator('#mvPickBk .mv-r', { hasText: 'Canción ES 2' }).locator('.mv-use').click(); await p.waitForFunction(() => !$('mvPickBk') && music.cur && music.cur.id === 'tt:7000000000000000012');
      const l10b = await p.evaluate(() => ({ start: $('mStart').value, st: $('seMuStartV').textContent }));
      check('«Tu música»: las canciones guardadas; al usar una, empieza donde la dejaste la última vez', l10.length === 2 && l10.map(x => x.t).join() === 'Canción ES 2,Canción ES 3' && l10[1].bt.join('|') === 'En este clip|Quitar de Tu música' && l10b.start === '12' && l10b.st === '0:12 de 0:20', { l10, l10b });
      // 11) cada clip tiene su música: al cerrar y abrir otro, empieza sin ella; al volver al primero, sigue con la suya
      const pid = await p.evaluate(async () => { const id = curProj; await stEdClose(); await sleep(300); return id; });
      await p.evaluate(async () => { await newClip(); $('ezFile').value = ''; }); await p.setInputFiles('#ezFile', tone()); await p.waitForFunction(() => loaded && !$('stEd').hidden && !$('seExp').disabled, null, { timeout: 30000 });
      const c11 = await p.evaluate(() => ({ cur: !!music.cur, pick: !$('seMu0').hidden }));
      const c11b = await p.evaluate(async id => { await stEdClose(); await sleep(300); const e = projIndex.find(x => x.id === id); if (!e) return { e: false }; await openProject(e); await sleep(600); return { e: true, cur: music.cur && music.cur.id, start: $('mStart').value, vol: $('mVol').value, t: $('seMuT').textContent, keep: music.keep }; }, pid);
      check('un clip nuevo empieza sin música; al volver a abrir el anterior sigue con su canción, su inicio y su volumen', !c11.cur && c11.pick && c11b.e && c11b.cur === 'tt:7000000000000000012' && c11b.start === '12' && c11b.vol === '80' && c11b.t === 'Canción ES 2' && c11b.keep, { c11, c11b });
      await p.evaluate(async () => { await stEdClose(); await sleep(200); setHomeSec('musica'); }); await p.locator('#mvHost .mv-tabs button', { hasText: 'Tu música' }).click();
      await p.locator('#mvHost .mv-r', { hasText: 'Canción ES 3' }).locator('.mv-del').click(); await p.click('.ok-card .ok-yes'); await p.waitForFunction(() => music.lib.length === 1);
      const d11 = await p.evaluate(async () => ({ db: (await db.all()).map(x => x.title).join(), rows: document.querySelectorAll('#mvHost .mv-r').length, add: !!document.querySelector('#mvHost .mv-add') }));
      check('en «Tu música» de la sección se puede quitar una canción (con confirmación) y añadir las tuyas', d11.db === 'Canción ES 2' && d11.rows === 1 && d11.add, d11);
      check('sin errores en Música viral', !errs.length, errs[0]);
      await ctx.close();
    }
    // Música viral → «De tu Catálogo»: el sonido de cada vídeo que lee el Catálogo; y «En tendencia» cuando TikTok pide iniciar sesión
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort());
      await p.addInitScript(() => {
        const M = window.__mv = { calls: [], top: 'login', shows: [], opened: [] };
        window.open = u => { M.opened.push(u); return null; };
        window.cortexApp = { isApp: true, info: async () => ({ version: '1.0.14' }), readDatos: async () => null, onUpdate: () => {}, openFolder: async () => {},
          musica: async q => { M.calls.push(q); await new Promise(r => setTimeout(r, 30));
            if (q.kind === 'top') return M.top === 'login' ? { ok: true, gen: 2, items: [], login: true, logged: false, movida: true, shown: !!q.show && !q.auto } : M.top === 'perdida' ? { ok: true, gen: 2, items: [], login: false, logged: true, movida: true } : M.top === 'vieja' ? { ok: true, items: [] }
              : { ok: true, gen: 2, country: q.country, items: [{ id: '7100000000000000001', title: 'Tema ES 1', artist: 'Cantante 1', rank: 1, audio: 'https://sf16.tiktokcdn.com/t1.mp3' }] };
            if (q.kind === 'sound') return { ok: true, audio: 'https://sf16.tiktokcdn.com/ficha-' + q.id + '.mp3', usos: 5 };
            return { ok: true, items: [] }; },
          musicaAudio: async u => { M.calls.push({ kind: 'audio', u }); return /caducada/.test(u) ? { ok: false, error: 'TikTok contesta 403' } : { ok: true, bytes: new Uint8Array(9000).fill(7), ext: 'mp3' }; },
          musicaShow: async c => { M.shows.push(c); return true; }, radarShow: async u => { M.shows.push(u); return true; } };
      });
      await p.goto(PC); await p.waitForTimeout(1200);
      // 1) la cuenta de las canciones, sin pantalla: qué se guarda de cada una y en qué orden salen
      const L = await p.evaluate(() => {
        const v = (id, acc, views, mu, ts) => ({ id: String(id), url: `https://www.tiktok.com/@${acc}/video/${id}`, acc, views, ts: ts || 1700000000, mu });
        const A = { id: '7111', title: 'La Morocha', artist: 'Luck Ra', cover: 'https://p16.tiktokcdn.com/m.jpeg', audio: 'https://sf16.tiktokcdn.com/m.mp3', dur: 58 };
        const B = { id: '7222', title: 'sonido original - clipero', artist: 'clipero', audio: 'https://sf16.tiktokcdn.com/o.mp3', orig: true };
        const C = { id: '7333', title: 'Una sola vez', artist: 'Alguien' };
        const S = {}, t1 = 1e12;
        const n1 = mcMerge(S, [v(1, 'clipero', 5000, A), v(2, 'clipero', 90000, A), v(3, 'otro', 20000, A), v(4, 'clipero', 700000, B), v(5, 'clipero', 100, B), v(6, 'clipero', 50, B), v(7, 'otro', 9000000, C),
          v(8, 'otro', 10, { title: 'Sin número' }), v(9, 'clipero', 10, { title: 'original sound' }), v(10, 'otro', 10, { title: 'original sound' }), v(11, 'otro', 10, null), { id: '12', acc: 'x', views: 5, mu: A }, v(13, 'clipero', 10, { id: '7555', title: 'Clipero en directo', artist: 'Clipero' }), v(14, 'otro', 10, { id: '7556', title: 'audio de otro', artist: 'x', orig: true })], t1);
        const l1 = mcList(S, '', t1);
        // otra revisión una hora después: las visitas se actualizan (no se cuentan dos veces) y sale una canción que no estaba
        const n2 = mcMerge(S, [v(2, 'clipero', 150000, { ...A, audio: 'https://sf16.tiktokcdn.com/m2.mp3' }), v(20, 'otro', 300, { id: '7444', title: 'Recién llegada', artist: 'Nueva' })], t1 + 3600e3);
        const l2 = mcList(S, '', t1 + 3600e3), a = l2.find(x => x.id === '7111');
        return { n1: n1.length, ids: l1.map(x => x.id), a1: l1[0], b1: l1[1], sin: l1.find(x => /^n:sin numero/.test(x.id)), os: l1.filter(x => /^n:original sound/.test(x.id)).map(x => x.id + '>' + x.accs.join()), n2, a2: { n: a.n, views: a.views, audio: a.audio, first: S.songs['7111'].first, last: S.songs['7111'].last }, nuevas: l2.filter(x => x.nueva).map(x => x.id),
          f: [mcList(S, 'luck', t1).map(x => x.id).join(), mcList(S, '@otro', t1).length, mcList(S, 'sonido original', t1).length, mcList(S, 'zzz', t1).length], caduca: mcList(S, '', t1 + 20 * 3600e3).find(x => x.id === '7111').audio, vacio: mcMerge({}, [], t1).length };
      });
      check('De tu Catálogo: cada canción con su número, título, artista, portada, audio, cuántos vídeos la usan, sus visitas sumadas, en qué cuentas y un vídeo que la usa', L.n1 === 3 && L.a1.id === '7111' && L.a1.title === 'La Morocha' && L.a1.artist === 'Luck Ra' && /m\.jpeg$/.test(L.a1.cover) && /m\.mp3$/.test(L.a1.audio) && L.a1.n === 3 && L.a1.views === 115000 && L.a1.accs.join() === '@clipero,@otro' && L.a1.vid === 'https://www.tiktok.com/@clipero/video/2' && L.a1.link === 'https://www.tiktok.com/music/x-7111' && L.a1.vids.length === 3, L);
      check('orden: primero las que suenan en más vídeos, luego por visitas; sin música (sonido original o con el nombre del clipper) no entra', L.ids.join() === '7111,7333,n:sin numero|' && L.b1.id === '7333', L.ids);
      check('sin número (grabador antiguo) se junta por el nombre; «original sound» no entra; un vídeo sin sonido o sin enlace no cuenta', L.sin && L.sin.n === 1 && L.sin.link === 'https://www.tiktok.com/@otro/video/8' && L.os.length === 0, { sin: L.sin, os: L.os });
      check('otra revisión: las visitas se actualizan sin contarse dos veces, se guarda el audio más reciente, la primera y la última vez que se vio, y solo lo que no estaba sale como «Nueva»', L.n2.join() === '7444' && L.a2.n === 3 && L.a2.views === 175000 && /m2\.mp3$/.test(L.a2.audio) && L.a2.first === 1e12 && L.a2.last === 1e12 + 3600e3 && L.nuevas.join() === '7444', L);
      check('filtrar la lista por título, artista, cuenta o «sonido original»; la dirección del audio se da por caducada a las 12 h', L.f.join('|') === '7111|4|0|0' && L.caduca === '' && L.vacio === 0, { f: L.f, c: L.caduca });
      // 2) de verdad: el Catálogo revisa las cuentas (grabador de mentira) y las canciones salen solas en Música viral
      await p.evaluate(() => {
        const v = (id, acc, views, mu, extra) => ({ id: String(id), url: `https://www.tiktok.com/@${acc}/video/${id}`, acc, views, ts: Math.round(Date.now() / 1000) - 7200, desc: 'clip ' + id, dur: 20, ...(mu ? { mu } : {}), ...(extra || {}) });
        const A = { id: '7111', title: 'La Morocha', artist: 'Luck Ra', cover: '', audio: 'https://sf16.tiktokcdn.com/m.mp3', dur: 58, orig: false };
        const B = { id: '7222', title: 'Otra canción', artist: 'Bad Bunny', audio: 'https://sf16.tiktokcdn.com/caducada.mp3', orig: false };
        const O = { id: '7888', title: 'sonido original - clipero', artist: 'clipero', audio: 'https://sf16.tiktokcdn.com/o.mp3', orig: true }, P = { id: '7999', title: 'Clipero hablando', artist: 'Clipero' };
        window.__ct = { n: 0, items: [v(1, 'clipero', 5000, A), v(2, 'clipero', 90000, A), v(3, 'otro', 20000, A), v(4, 'clipero', 700000, B), v(5, 'otro', 100, null, { track: 'Solo el nombre' }), v(7, 'clipero', 50, O), v(8, 'clipero', 60, P, { nick: 'Clipero' })], extra: v(6, 'otro', 400, { id: '7444', title: 'Recién llegada', artist: 'Nueva', audio: '' }) };
        dlAsk = async q => { window.__ct.n++; window.__ct.q = q; return { items: window.__ct.items.concat(window.__ct.n > 1 ? [window.__ct.extra] : []) }; };
        ezPref('ctAccs', JSON.stringify(['@clipero', '@otro'])); ezPref('ctThr', '0'); ezPref('mvNext', '');
      });
      await p.evaluate(() => setHomeSec('musica')); await p.waitForSelector('#mvHost .mv-tabs');
      const e2 = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#mvHost .mv-tabs button')].map(b => b.textContent).join('|'), on: document.querySelector('#mvHost .mv-tabs .on').textContent, vacio: document.querySelector('#mvHost .mv-list').textContent, top: window.__mv.calls.length, f: document.querySelector('#mvHost .mv-f').hidden, cf: document.querySelector('#mvHost .mv-cf').hidden }));
      check('Música viral se abre en «De tu Catálogo» (la primera pestaña); sin canciones dice qué hacer y no se llama a TikTok', e2.tabs === 'De tu Catálogo|En tendencia|Tu música' && e2.on === 'De tu Catálogo' && /Pulsa «Revisar el Catálogo»/.test(e2.vacio) && e2.top === 0 && e2.f && !e2.cf, e2);
      await p.click('#mvHost .mv-cgo'); await p.waitForFunction(() => !CT.busy && document.querySelectorAll('#mvHost .mv-r').length === 3);
      const rows = () => p.evaluate(() => [...document.querySelectorAll('#mvHost .mv-r')].map(r => ({ t: r.querySelector('.mv-tx b').textContent, a: r.querySelector('.mv-tx em').textContent, us: r.querySelector('.mv-us').textContent, nv: !!r.querySelector('.mv-mv.nuevo'), bt: [...r.querySelectorAll('.mv-bt button')].map(b => b.textContent).join('|') })));
      const r2 = await rows(), i2 = await p.evaluate(async () => ({ info: document.querySelector('#mvHost .mv-info').textContent, kv: Object.keys((await kv.get('musicaCat')).songs).sort().join(), tab: document.querySelector('#mvHost .mv-tabs .on').textContent, q: window.__ct.q, cat: CT.items.length, st: document.querySelector('#mvHost .mv-st').hidden }));
      check('«Revisar el Catálogo» lee tus cuentas y salen las canciones de todos sus vídeos (también los que no son virales), guardadas en este ordenador', i2.q.kind === 'perfil' && i2.cat === 7 && i2.kv === '7111,7222,n:solo el nombre|' && /^3 canciones en los vídeos de 2 cuentas de tu Catálogo · actualizado hoy/.test(i2.info) && /De tu Catálogo · 3/.test(i2.tab) && i2.st, i2);
      check('cada fila: título, artista y cuentas, en cuántos vídeos y sus visitas, y sus botones; sin «sonido original» ni sonidos con el nombre del clipper', r2.map(x => x.t).join('|') === 'La Morocha|Otra canción|Solo el nombre' && r2[0].a === 'Luck Ra · @clipero, @otro' && r2[0].us === 'en 3 vídeos · 115 mil visitas' && r2[1].a === 'Bad Bunny · @clipero' && r2[1].us === 'en 1 vídeo · 700 mil visitas' && r2[0].bt === 'Usar en mi clip|Ver en TikTok|Ver un vídeo' && r2[2].bt === 'Usar en mi clip|Ver un vídeo' && !r2.some(x => x.nv), r2);
      // el Catálogo vuelve a revisar (como cada hora): la lista se actualiza sola y lo que no estaba sale como «Nueva»
      await p.evaluate(() => ctRun(true)); await p.waitForFunction(() => !CT.busy && document.querySelectorAll('#mvHost .mv-r').length === 4);
      const r3 = await rows();
      check('se actualiza sola cada vez que el Catálogo revisa; la canción recién vista sale marcada como «Nueva»', r3.find(x => x.t === 'Recién llegada').nv === true && r3.filter(x => x.nv).length === 1 && /4 canciones .* · 1 nueva · /.test(await p.textContent('#mvHost .mv-info')), r3);
      await p.fill('#mvHost .mv-cq', 'morocha'); await p.waitForFunction(() => document.querySelectorAll('#mvHost .mv-r').length === 1);
      const f3 = { info: await p.textContent('#mvHost .mv-info'), foco: await p.evaluate(() => document.activeElement.classList.contains('mv-cq')) };
      await p.fill('#mvHost .mv-cq', 'nada de nada'); const f3b = await p.textContent('#mvHost .mv-list'); await p.fill('#mvHost .mv-cq', '');
      check('buscador dentro de la lista: filtra mientras escribes (sin perder el cursor) y dice si no hay ninguna', /^1 de 4 canciones/.test(f3.info) && f3.foco && /Ninguna canción de tu Catálogo con «nada de nada»/.test(f3b), { f3, f3b });
      // «Usar en mi clip»: con el audio del sonido; si ha caducado, la ficha del sonido en TikTok; «Ver» abre TikTok
      await p.locator('#mvHost .mv-r', { hasText: 'La Morocha' }).locator('.mv-use').click(); await p.waitForFunction(() => music.lib.length === 1 && !MV.jobs.size);
      await p.locator('#mvHost .mv-r', { hasText: 'Otra canción' }).locator('.mv-use').click(); await p.waitForFunction(() => music.lib.length === 2 && !MV.jobs.size);
      await p.locator('#mvHost .mv-r', { hasText: 'La Morocha' }).locator('.mv-see').first().click(); await p.locator('#mvHost .mv-r', { hasText: 'La Morocha' }).locator('.mv-see').last().click();
      const u3 = await p.evaluate(() => ({ lib: music.lib.map(m => m.id + '=' + m.name).sort(), calls: window.__mv.calls.map(c => c.kind + ':' + (c.u || c.id || '')), next: ezPref('mvNext'), opened: window.__mv.opened }));
      check('«Usar en mi clip» baja el audio del sonido y lo guarda en Tu música; si su dirección ha caducado, se pide la ficha del sonido a TikTok', u3.lib.join('|') === 'tt:7111=La Morocha · Luck Ra|tt:7222=Otra canción · Bad Bunny' && u3.calls.join('|') === 'audio:https://sf16.tiktokcdn.com/m.mp3|audio:https://sf16.tiktokcdn.com/caducada.mp3|sound:7222|audio:https://sf16.tiktokcdn.com/ficha-7222.mp3' && u3.next === 'tt:7222', u3);
      check('«Ver en TikTok» abre la ficha del sonido y «Ver un vídeo» el vídeo más visto de tu Catálogo que lo usa', u3.opened.join('|') === 'https://www.tiktok.com/music/x-7111|https://www.tiktok.com/@clipero/video/2', u3.opened);
      // 3) «En tendencia» con la web nueva de TikTok: sola no abre ventanas; al pulsar «Actualizar» se abre la de TikTok y se dice qué hacer
      await p.locator('#mvHost .mv-tabs button', { hasText: 'En tendencia' }).click(); await p.waitForFunction(() => !MV.busy && !document.querySelector('#mvHost .mv-need').hidden);
      const t1 = await p.evaluate(() => ({ q: window.__mv.calls.filter(c => c.kind === 'top').map(c => [c.auto, c.show].join()), need: document.querySelector('#mvHost .mv-need span').textContent, bt: document.querySelector('#mvHost .mv-need button').textContent, vacio: document.querySelector('#mvHost .mv-list').textContent, st: document.querySelector('#mvHost .mv-st').textContent }));
      await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && window.__mv.calls.filter(c => c.kind === 'top').length === 2);
      const t2 = await p.evaluate(() => ({ q: window.__mv.calls.filter(c => c.kind === 'top').map(c => [c.auto, c.show].join())[1], need: document.querySelector('#mvHost .mv-need span').textContent }));
      await p.click('#mvHost .mv-need button');
      check('al abrir «En tendencia» se lee sola sin abrir ninguna ventana y, si TikTok pide cuenta, se dice con su botón', t1.q.join('|') === 'true,false' && /^TikTok ya no enseña la lista sin cuenta\. Abre su ventana, inicia sesión/.test(t1.need) && t1.bt === 'Abrir la ventana de TikTok' && /TikTok ya no enseña esta lista sin iniciar sesión\. Mientras tanto tienes «De tu Catálogo», el buscador y «Tu música»/.test(t1.vacio) && !t1.st, t1);
      check('al pulsar «Actualizar» la app abre la ventana de TikTok y el aviso dice justo qué hacer', t2.q === 'false,true' && t2.need === 'TikTok ya no enseña la lista sin cuenta. Inicia sesión en la ventana que se ha abierto (cuenta de empresa de TikTok, gratis) y vuelve a pulsar Actualizar.' && (await p.evaluate(() => window.__mv.shows.join())) === 'cc', t2);
      await p.evaluate(() => { window.__mv.top = 'perdida'; window.__g = null; getLiveDir = async () => null; }); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && document.querySelector('#mvHost .mv-st').textContent);
      const t3 = await p.evaluate(() => ({ st: document.querySelector('#mvHost .mv-st').textContent, need: document.querySelector('#mvHost .mv-need').hidden, vacio: document.querySelector('#mvHost .mv-list').textContent }));
      await p.evaluate(() => { window.__mv.top = 'vieja'; }); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && /1\.0\.14/.test(document.querySelector('#mvHost .mv-st').textContent));
      check('con sesión y sin lista: se dice claro por qué (y con una app antigua, que hace falta la 1.0.14)', /No he podido leer la lista: TikTok ha cambiado su web y, con la sesión iniciada, aún no encuentro dónde tiene la lista de canciones/.test(t3.st) && t3.need && /No tengo la lista de TikTok: TikTok ha cambiado su web.*Mientras tanto tienes «De tu Catálogo»/.test(t3.vacio), t3);
      await p.locator('#mvHost .mv-tabs button', { hasText: 'De tu Catálogo' }).click();
      const t4 = await p.evaluate(() => ({ n: document.querySelectorAll('#mvHost .mv-r').length, st: document.querySelector('#mvHost .mv-st').hidden, need: document.querySelector('#mvHost .mv-need').hidden }));
      await p.locator('#mvHost .mv-tabs button', { hasText: 'Tu música' }).click(); const t4b = await p.evaluate(() => document.querySelectorAll('#mvHost .mv-r').length);
      check('aunque TikTok no dé su lista, «De tu Catálogo» y «Tu música» siguen igual (sin avisos de TikTok encima)', t4.n === 4 && t4.st && t4.need && t4b === 2, { t4, t4b });
      // cuando TikTok vuelve a dar la lista (con la sesión iniciada), sale
      await p.evaluate(() => { window.__mv.top = 'ok'; }); await p.locator('#mvHost .mv-tabs button', { hasText: 'En tendencia' }).click(); await p.click('#mvHost .mv-go'); await p.waitForFunction(() => !MV.busy && /Tema ES 1/.test(document.querySelector('#mvHost .mv-list').textContent));
      check('cuando TikTok vuelve a dar la lista, sale y se quita el aviso', (await p.evaluate(() => document.querySelector('#mvHost .mv-need').hidden && !MV.need)));
      // la ventana de elegir música del clip se abre también en «De tu Catálogo»
      const pk = await p.evaluate(async () => { mvPick(); for (let i = 0; i < 50 && !document.querySelector('#mvPickBk .mv-r'); i++) await sleep(100); const on = document.querySelector('#mvPickBk .mv-tabs .on').textContent, bt = [...document.querySelector('#mvPickBk .mv-r').querySelectorAll('.mv-bt button')].map(b => b.textContent).join('|'); document.querySelector('#mvPickBk .mv-x').click(); return { on, bt }; });
      check('la ventana «Música para tu clip» se abre en «De tu Catálogo»', /^De tu Catálogo/.test(pk.on) && /Ver un vídeo$/.test(pk.bt), pk);
      check('sin errores en «De tu Catálogo»', !errs.length, errs[0]);
      await ctx.close();
    }
    // Estadísticas: una cuenta de TikTok por dentro (como Social Blade), con un grabador de mentira
    {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await ctx.route(/^https?:/, r => r.abort());
      await p.goto(PC); await p.waitForTimeout(1200);
      const web = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
      const menu = await p.evaluate(() => { const b = document.querySelector('#hnav .hi[data-sec=estadisticas]'); return { hay: !!b, txt: b && b.textContent.trim(), ico: !!(b && b.querySelector('svg')), tras: b && b.previousElementSibling && b.previousElementSibling.dataset.sec, beta: document.body.classList.contains('cx-beta') }; });
      check('Estadísticas: está en el menú del PC (también en la versión para clippers), detrás del Catálogo; en la web de clientes no', menu.hay && menu.txt === 'Estadísticas' && menu.ico && menu.tras === 'catalogo' && menu.beta && !/sbRender|data-sec="estadisticas"/.test(web), menu);
      // cálculos
      const c = await p.evaluate(() => {
        const now = new Date(2026, 11, 11, 18, 0, 0).getTime(), t = now / 1000, D = 86400;
        const v = (id, dias, views, likes = 0, comments = 0, shares = 0) => ({ id: String(id), url: 'https://www.tiktok.com/@a/video/' + id, ts: Math.round(t - dias * D), views, likes, comments, shares, saves: null });
        const vids = [v(1, 0.1, 100, 10, 2, 3), v(2, 1.2, 1000, 50, 5, 5), v(3, 5, 400, 40, 0, 0), v(4, 5.01, 600, 60, 0, 0), v(5, 29.5, 10000, 900, 50, 50), v(6, 31, 500, 5), v(7, 45, 1500, 5), v(8, 59, 1000, 5), v(9, 61, 99999)];
        const k = sbCalc(vids, now, 30, { completo: true }), k2 = sbCalc(vids.slice(0, 5), now, 30, { completo: false, hasta: t - 29.5 * D }), k3 = sbCalc([], now, 30, { completo: true });
        const d5 = k.days.find(x => x.d === sbDay(now - 5 * D * 1000));
        return { n: k.n, views: k.views, mean: k.mean, median: k.median, likes: k.likes, inter: +k.inter.toFixed(3), perDay: +k.perDay.toFixed(4), best: k.best.id, days: k.days.length, d0: k.days[29].d, hoy: sbDay(now), d5, sum: k.days.reduce((s, x) => s + x.views, 0),
          serie: k.serie.map(x => x.id).join(), x5: +k.vids.find(x => x.id === '5').x.toFixed(2), prev: k.prev && [k.prev.n, k.prev.views, k.prev.mean], dv: +sbDelta(k.views, k.prev.views).toFixed(1), dn: +sbDelta(k.n, k.prev.n).toFixed(1), sinPrev: k2.prev, vacio: [k3.n, k3.views, k3.mean, k3.median, k3.inter, k3.best], d00: sbDelta(5, 0),
          norm: ['@Clipero.TV', 'clipero', 'https://www.tiktok.com/@Clip_1?lang=es', 'https://www.youtube.com/@canal', 'dos palabras', ''].map(sbNorm), num: [sbNum(1234), sbNum(48642), sbNum(8123456), sbFull(1903442), sbPct(10.66)] };
      });
      check('Estadísticas · cálculos de 30 días: vídeos, vistas, media, mediana, me gusta, % de interacción, vídeos al día y mejor vídeo', c.n === 5 && c.views === 12100 && c.mean === 2420 && c.median === 600 && c.likes === 1060 && c.inter === 9.711 && c.perDay === 0.1667 && c.best === '5', c);
      check('Estadísticas · vistas por día de publicación (30 días, hoy el último) y la serie de vídeos en orden, con su ×media', c.days === 30 && c.d0 === c.hoy && c.d5.views === 1000 && c.d5.n === 2 && c.sum === 12100 && c.serie === '5,4,3,2,1' && c.x5 === 0.67, c);
      check('Estadísticas · se compara con los 30 días de antes solo si la lectura llegó hasta allí; sin vídeos no rompe', c.prev.join() === '3,3000,1000' && c.dv === 303.3 && c.dn === 66.7 && c.sinPrev === null && c.vacio.join() === '0,0,0,0,0,' && c.d00 === null, c);
      check('Estadísticas · la cuenta se escribe como quieras (@usuario, usuario o el enlace) y solo vale TikTok; cifras con puntos y comas', c.norm.join('|') === '@clipero.tv|@clipero|@clip_1|||' && c.num.join('|') === '1.234|48.642|8,1 M|1.903.442|10,7 %', c);
      const h = await p.evaluate(() => {
        const d = n => sbDay(new Date(2026, 11, n, 12).getTime());
        let H = []; H = sbHistAdd(H, { d: d(8), seg: 1000, likesTot: 50000, videosTot: 10, vistas30: 9000 }); H = sbHistAdd(H, { d: d(10), seg: 1100, likesTot: 50500, videosTot: 12, vistas30: 8000 });
        H = sbHistAdd(H, { d: d(9), seg: 990, likesTot: null, videosTot: 10, vistas30: 9500 }); H = sbHistAdd(H, { d: d(10), seg: 1150, likesTot: 50600, videosTot: 12, vistas30: 8000 });
        const R = sbHistRows(H), now = new Date(2026, 11, 10, 18).getTime();
        const vids = []; for (let i = 0; i < 28; i++) vids.push({ id: 'v' + i, ts: now / 1000 - i * 43200 - 600, views: 1000, likes: 1 });
        const rec = { acc: '@a', cuenta: { followers: 1150, hearts: 50600, videos: 12 }, vids, hist: H, completo: true }, k = sbCalc(vids, now, 30, rec), f = sbForecast(rec, k, now), f0 = sbForecast({ hist: H.slice(0, 1) }, sbCalc([], now), now);
        const snap = sbSnap(rec, now), m = sbMerge({ acc: '@a', vids: [{ id: 'v0', ts: vids[0].ts, views: 5 }, { id: 'viejo', ts: now / 1000 - 200 * 86400, views: 9 }, { id: 'otro', ts: now / 1000 - 50 * 86400, views: 7 }], cuenta: { nick: 'A', followers: 1 }, hist: H }, { acc: '@a', vids: vids.slice(0, 2), cuenta: { followers: 1200, nick: '' }, completo: true }, now + 86400000);
        return { n: H.length, dias: R.map(r => r.d.slice(-2)).join(), seg: R.map(r => r.seg).join(), dif: R.map(r => r.dif.seg).join(), likes: R.map(r => r.dif.likesTot).join(), salto: R.map(r => r.salto).join(), v30: R.map(r => r.dif.vistas30).join(),
          fseg: f.seg, fv: f.vistas, f0, snap, m: { ids: m.vids.map(x => x.id).join(), v0: m.vids.find(x => x.id === 'v0').views, nick: m.cuenta.nick, seg: m.cuenta.followers, hist: m.hist.length, ult: m.hist[m.hist.length - 1].seg },
          fresco: [sbFresh({ at: now - 5 * 3600000 }, now), sbFresh({ at: now - 7 * 3600000 }, now), sbFresh(null, now), sbFresh({ at: now - 7 * 3600000 }, now, 20)] };
      });
      check('Estadísticas · historial: una foto por día (la última del día manda) y la diferencia con el día anterior, con su signo', h.n === 3 && h.dias === '10,09,08' && h.seg === '1150,990,1000' && h.dif === '160,-10,' && h.likes === ',,' && h.salto === '1,1,0' && h.v30 === '-1500,500,', h);
      check('Estadísticas · la foto del día guarda seguidores, me gusta y vídeos totales y las vistas de 30 días; al releer se juntan los vídeos y manda lo nuevo', h.snap.seg === 1150 && h.snap.likesTot === 50600 && h.snap.videosTot === 12 && h.snap.n30 === 28 && h.snap.vistas30 === 28000 && h.m.ids === 'v0,v1,otro' && h.m.v0 === 1000 && h.m.nick === 'A' && h.m.seg === 1200 && h.m.hist === 4 && h.m.ult === 1200, h);
      check('Estadísticas · previsión a 30 días según la tendencia (con un solo día no hay) y caché de 6 horas', h.fseg.val === 3400 && h.fseg.porDia === 75 && h.fv.vids === 60 && h.fv.val === 60000 && h.f0.seg === null && h.f0.vistas === null && h.fresco.join() === 'true,false,false,true', h);
      // de principio a fin, con un grabador de mentira que contesta a lo que Cortex deja en descargas/req
      await p.evaluate(async () => {
        const G = window.__sb = { reqs: [], modo: 'ok', seg: 48213, v: 47 };
        const mkDir = () => { const files = new Map(), dirs = new Map(); return { kind: 'directory', _f: files, _d: dirs,
          getDirectoryHandle: async (n, o) => { if (!dirs.has(n)) { if (!(o && o.create)) throw new DOMException('no está', 'NotFoundError'); dirs.set(n, mkDir()); } return dirs.get(n); },
          getFileHandle: async (n, o) => { if (!files.has(n)) { if (!(o && o.create)) throw new DOMException('no está', 'NotFoundError'); files.set(n, new Blob([])); }
            return { kind: 'file', getFile: async () => new File([files.get(n)], n), createWritable: async () => ({ write: async v => { files.set(n, v instanceof Blob ? v : new Blob([v])); }, close: async () => {} }) }; } }; };
        const root = mkDir(), dl = await root.getDirectoryHandle('descargas', { create: true }), rq = await dl.getDirectoryHandle('req', { create: true }), out = await dl.getDirectoryHandle('out', { create: true }), pf = await dl.getDirectoryHandle('perfiles', { create: true });
        const put = (d, n, v) => d._f.set(n, v instanceof Blob ? v : new Blob([typeof v === 'string' ? v : JSON.stringify(v)]));
        const vivo = () => put(dl, 'vivo.json', { t: Date.now() / 1000 + 1e6, v: G.v }); vivo(); G.vivo = vivo; G.escritos = 0;
        getLiveDir = async () => root; writeGrabadorFiles = async () => { G.escritos++; };
        window.open = u => { G.abierto = u; return null; };
        const done = new Set();
        setInterval(async () => { for (const [n, blob] of rq._f) { if (done.has(n)) continue; done.add(n); const q = JSON.parse(await blob.text()), id = n.replace('.json', ''); if (q.kind !== 'stats') continue; G.reqs.push(q);
          if (G.modo !== 'ok') { put(out, n, { status: 'error', error: G.modo, txt: 'x' }); continue; }
          const t = Math.floor(Date.now() / 1000), L = []; const user = q.account.replace('@', '');
          for (let i = 0; i < 70; i++) L.push({ id: String(100 + i), url: 'https://www.tiktok.com/@' + user + '/video/' + (100 + i), ts: t - 3600 - i * 80000, views: i === 4 ? 90000 : 1000 + i * 10, likes: 100, comments: 10, shares: 5, saves: 3, dur: 20, desc: i === 4 ? 'EL PELOTAZO' : 'vídeo ' + i, thumb: '' });
          put(pf, id + '.jsonl', L.map(x => JSON.stringify(x)).join('\n'));
          put(out, n, { status: 'done', file: 'descargas/perfiles/' + id + '.jsonl', n: L.length, completo: true, hasta: L[L.length - 1].ts, dias: 30, cuenta: { user, nick: 'El Clipero', avatar: '', verified: true, followers: G.seg, hearts: 1903442, videos: 412 } }); } }, 150);
        setHomeSec('estadisticas');
      });
      await p.waitForFunction(() => $('sbQuick').textContent);
      const vacio = await p.evaluate(() => ({ sec: !document.querySelector('.hsec[data-sec=estadisticas]').hidden, tit: $('hSecName').textContent, btn: $('sbGo').textContent, ayuda: $('sbQuick').textContent, panel: $('sbPanel').children.length }));
      await p.fill('#sbIn', 'dos palabras'); await p.click('#sbGo'); const mal = await p.evaluate(() => [$('sbSt').textContent, $('sbSt').dataset.k, window.__sb.reqs.length]);
      await p.fill('#sbIn', 'https://www.tiktok.com/@Clipero?lang=es'); await p.click('#sbGo'); await p.waitForSelector('#sbPanel .sb-kpis', { timeout: 15000 }); await p.waitForFunction(() => !SB.busy);
      const s1 = await p.evaluate(async () => { const q = s => document.querySelector('#sbPanel ' + s), all = s => [...document.querySelectorAll('#sbPanel ' + s)], r = await kv.get('stats:@clipero'), i = await kv.get('stats');
        return { req: window.__sb.reqs.map(x => [x.kind, x.account, x.dias].join()).join('|'), nick: q('.sb-nick').textContent, ver: !!q('.sb-ver'), user: q('.sb-user').textContent, tot: all('.sb-tot b').map(x => x.textContent).join('|'),
          kl: all('.sb-kl').map(x => x.textContent).join('|'), kv: all('.sb-kv').map(x => x.textContent), d0: q('.sb-k .sb-ks').textContent, best: q('.sb-best .sb-lnk').textContent, bars: all('[data-ch=dias] .sb-b').length, vbars: all('[data-ch=vids] .sb-b').length, hot: all('[data-ch=vids] .sb-b.hot').length, mean: !!q('.sb-mean'),
          rows: all('.sb-rows .sb-tr').length, r0: q('.sb-rows .sb-tr .sb-vd b').textContent, bt: all('.sb-rows .sb-tr:first-child .sb-bt button').map(x => x.textContent).join('|'), more: q('.sb-more').textContent, sorts: all('.sb-vids .xfmt button').map(x => x.textContent).join('|'),
          hist: all('.sb-ht .sb-tr').length - 1, nota: q('.sb-hist .sb-sub').textContent, segCh: !!q('[data-ch=seg]'), guardado: r && [r.vids.length, r.hist.length, r.hist[0].seg, r.cuenta.nick].join(), idx: i && [i.rec.join(), i.seg.join()].join('|'), mayus: all('*').filter(e => getComputedStyle(e).textTransform === 'uppercase').length,
          fuente: getComputedStyle(q('.sb-kv')).fontFamily.includes('Inter') && getComputedStyle(q('.sb-kv')).fontVariantNumeric.includes('tabular-nums') && getComputedStyle(q('.sb-kv')).fontWeight === '600', ancho: document.documentElement.scrollWidth <= innerWidth && $('sb').scrollWidth <= $('sb').clientWidth }; });
      check('Estadísticas · buscador: al entrar explica qué hacer; algo que no es una cuenta de TikTok se dice sin llamar al grabador', vacio.sec && vacio.tit === 'Estadísticas' && vacio.btn === 'Ver estadísticas' && /estrella/.test(vacio.ayuda) && vacio.panel === 0 && /no parece de TikTok/.test(mal[0]) && mal[1] === 'off' && mal[2] === 0, { vacio, mal });
      check('Estadísticas · «Ver estadísticas» pide al grabador los últimos 30 días y sale la cabecera: nombre, verificado, @, seguidores, me gusta y vídeos totales', s1.req === 'stats,@clipero,30' && s1.nick === 'El Clipero' && s1.ver && /^@clipero · leída ahora mismo/.test(s1.user) && s1.tot === '48.213|1,9 M|412', s1);
      check('Estadísticas · las ocho cifras de 30 días con su comparación y el mejor vídeo', s1.kl === 'Vídeos en 30 días|Vistas de esos vídeos|Media por vídeo|Mediana por vídeo|Me gusta|Interacción|Vídeos al día|Mejor vídeo' && s1.kv[0] === '33' && s1.kv[7] === '90.000' && /%$/.test(s1.kv[5]) && /frente a los 30 días de antes/.test(s1.d0) && s1.best === 'EL PELOTAZO', s1);
      check('Estadísticas · gráficas propias: barras por día y una barra por vídeo (el pelotazo destacado) con la línea de la media', s1.bars >= 28 && s1.bars <= 30 && s1.vbars === 33 && s1.hot === 1 && s1.mean, s1);
      check('Estadísticas · lista de vídeos: 25 de entrada y «Ver más», con «Editar» y «Abrir», y cuatro formas de ordenarla', s1.rows === 25 && s1.r0 === 'vídeo 0' && s1.bt === 'Editar|Abrir' && /^Ver 8 más/.test(s1.more) && s1.sorts === 'Recientes|Más vistas|Más interacción|×media', s1);
      check('Estadísticas · se guarda en este ordenador con la foto del día; el historial dice desde cuándo cuenta', s1.guardado === '70,1,48213,El Clipero' && s1.idx === '@clipero|' && s1.hist === 1 && !s1.segCh && /empieza el día que la sigues/.test(s1.nota), s1);
      check('Estadísticas · diseño: Inter seminegrita con números de ancho fijo, sin rótulos en mayúsculas y sin desplazamiento de lado', s1.fuente && s1.mayus === 0 && s1.ancho, s1);
      // ordenar, tooltip, abrir
      await p.locator('#sbPanel .sb-vids .xfmt button', { hasText: 'Más vistas' }).click(); const o1 = await p.evaluate(() => document.querySelector('#sbPanel .sb-rows .sb-vd b').textContent);
      await p.locator('#sbPanel .sb-vids .xfmt button', { hasText: '×media' }).click(); const o2 = await p.evaluate(() => [document.querySelector('#sbPanel .sb-rows .sb-vd b').textContent, document.querySelector('#sbPanel .sb-rows .sb-x').textContent, document.querySelector('#sbPanel .sb-rows .sb-x').classList.contains('hot')]);
      await p.click('#sbPanel .sb-more'); const o3 = await p.evaluate(() => [document.querySelectorAll('#sbPanel .sb-rows .sb-tr').length, document.querySelector('#sbPanel .sb-more').hidden]);
      await p.click('#sbPanel .sb-rows .sb-tr:first-child .sb-op'); const ab1 = await p.evaluate(() => window.__sb.abierto); await p.click('#sbPanel .sb-tt'); const ab2 = await p.evaluate(() => window.__sb.abierto);
      const bx = await p.locator('#sbPanel [data-ch=dias] svg').boundingBox(); await p.locator('#sbPanel [data-ch=dias]').scrollIntoViewIfNeeded(); const bx2 = await p.locator('#sbPanel [data-ch=dias] svg').boundingBox();
      await p.mouse.move(bx2.x + bx2.width - 14, bx2.y + 100); await p.waitForTimeout(150);
      const tp = await p.evaluate(() => { const t = document.querySelector('#sbPanel [data-ch=dias] .sb-tip'); return t && !t.hidden ? t.textContent : ''; });
      check('Estadísticas · ordenar por más vistas y por ×media, «Ver más», «Abrir» el vídeo y «Abrir en TikTok»', o1 === 'EL PELOTAZO' && o2[0] === 'EL PELOTAZO' && /^×\d/.test(o2[1]) && o2[2] && o3[0] === 33 && o3[1] && /video\/104$/.test(ab1) && ab2 === 'https://www.tiktok.com/@clipero', { o1, o2, o3, ab1, ab2 });
      check('Estadísticas · al pasar el ratón por la gráfica sale el día con sus vistas y sus vídeos', /vistas · \d+ vídeos?$/.test(tp) || /No subió nada$/.test(tp), tp);
      // caché, «Actualizar», seguir e historial con diferencias
      await p.evaluate(() => sbOpen('@clipero')); const n1 = await p.evaluate(() => window.__sb.reqs.length);
      await p.click('#sbPanel .sb-star'); await p.waitForFunction(() => document.querySelector('#sbPanel .sb-star.on'));
      const st = await p.evaluate(async () => ({ seg: SB.seg.join(), txt: document.querySelector('#sbPanel .sb-star').textContent, chip: [...document.querySelectorAll('#sbQuick .sb-qg')].map(g => g.textContent).join('|'), guard: (await kv.get('stats')).seg.join(), nota: document.querySelector('#sbPanel .sb-hist .sb-sub').textContent }));
      // ayer tenía menos seguidores: se cambia la foto guardada a ayer y se vuelve a leer con «Actualizar»
      await p.evaluate(async () => { const r = await kv.get('stats:@clipero'); r.hist = [{ ...r.hist[0], d: sbDay(Date.now() - 86400000), seg: 48000, likesTot: 1903000, videosTot: 415 }]; await kv.set('stats:@clipero', r); SB.data = r; window.__sb.seg = 48213; });
      await p.click('#sbPanel .sb-upd'); await p.waitForFunction(() => window.__sb.reqs.length === 2 && !SB.busy && document.querySelectorAll('#sbPanel .sb-ht .sb-tr').length === 3);
      const h2 = await p.evaluate(() => { const R = [...document.querySelectorAll('#sbPanel .sb-ht .sb-tr')].slice(1).map(r => [...r.children].map(c => c.textContent)), df = [...document.querySelectorAll('#sbPanel .sb-ht .sb-tr:nth-child(2) .sb-df')];
        return { R, cls: df.map(e => e.className.replace('sb-df', '').trim()).join(), verde: getComputedStyle(df[0]).color, rojo: getComputedStyle(df[2]).color, ch: document.querySelectorAll('#sbPanel [data-ch=seg] .sb-pt').length, fc: (document.querySelector('#sbPanel .sb-fc') || {}).textContent || '' }; });
      check('Estadísticas · lo leído vale unas horas (no se vuelve a pedir) y «Actualizar» sí lo vuelve a leer', n1 === 1 && h2.R.length === 2, { n1 });
      check('Estadísticas · la estrella sigue la cuenta: sale en «Seguidas», se guarda y avisa de que se lee sola cada día', st.seg === '@clipero' && st.txt === 'Siguiendo' && /^Seguidas@clipero/.test(st.chip) && st.guard === '@clipero' && /sola una vez al día/.test(st.nota), st);
      check('Estadísticas · historial día a día: diferencia con el día anterior en verde si sube y en rojo si baja, gráfica de seguidores con 2 días y previsión', /^48\.213\+213$/.test(h2.R[0][1]) && /\+442$/.test(h2.R[0][2]) && /^412−3$/.test(h2.R[0][3]) && h2.R[1][1] === '48.000' && h2.cls === 'up,up,dn,' && h2.verde === 'rgb(52, 211, 153)' && h2.rojo === 'rgb(248, 113, 113)' && h2.ch === 2 && /54\.603seguidores/.test(h2.fc.replace(/\s+/g, '')), h2);
      // las seguidas se leen solas cuando su lectura tiene más de 20 h; si es reciente, no
      const au = await p.evaluate(async () => { const a = await sbAuto(), n0 = window.__sb.reqs.length; const r = await kv.get('stats:@clipero'); r.at = Date.now() - 21 * 3600000; await kv.set('stats:@clipero', r); const b = await sbAuto(); const r2 = await kv.get('stats:@clipero'); return { a, n0, b, n1: window.__sb.reqs.length, fresca: Date.now() - r2.at < 60000 }; });
      check('Estadísticas · las cuentas seguidas se leen solas una vez al día (y no antes)', au.a === false && au.n0 === 2 && au.b === true && au.n1 === 3 && au.fresca, au);
      // errores: privada (se sigue viendo lo guardado), cuenta nueva que no existe, grabador antiguo y grabador cerrado
      await p.evaluate(() => { window.__sb.modo = 'privada'; }); await p.click('#sbPanel .sb-upd'); await p.waitForFunction(() => !SB.busy && $('sbSt').dataset.k === 'off');
      const e1 = await p.evaluate(() => [$('sbSt').textContent, !!document.querySelector('#sbPanel .sb-kpis')]);
      await p.evaluate(() => { window.__sb.modo = 'noexiste'; }); await p.fill('#sbIn', '@fantasma'); await p.click('#sbGo'); await p.waitForFunction(() => !SB.busy && /no existe/.test($('sbSt').textContent));
      const e2 = await p.evaluate(async () => [$('sbSt').textContent, $('sbPanel').children.length, (await kv.get('stats')).rec.join(), $('sbGo').disabled]);
      await p.evaluate(() => { window.__sb.modo = 'ok'; window.__sb.v = 46; window.__sb.vivo(); }); await p.fill('#sbIn', '@otra'); await p.click('#sbGo'); await p.waitForFunction(() => !SB.busy && /grabador nuevo/.test($('sbSt').textContent));
      const e3 = await p.evaluate(() => [$('sbSt').textContent, window.__sb.escritos, window.__sb.reqs.length]);
      await p.evaluate(() => { getLiveDir = async () => null; }); await p.fill('#sbIn', '@otra'); await p.click('#sbGo'); await p.waitForFunction(() => !SB.busy && /carpeta del grabador/.test($('sbSt').textContent));
      check('Estadísticas · errores claros: cuenta privada (se sigue viendo lo guardado), cuenta que no existe, grabador antiguo (se actualiza solo) y sin carpeta', /privada/.test(e1[0]) && /lo último que tenía guardado/.test(e1[0]) && e1[1] && /no existe/.test(e2[0]) && e2[1] === 0 && e2[2] === '@clipero' && !e2[3] && e3[1] === 1 && e3[2] === 5, { e1, e2, e3 });
      // estrecho: nada se sale de lado
      await p.evaluate(() => sbOpen('@clipero')); await p.waitForSelector('#sbPanel .sb-kpis'); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
      const mv = await p.evaluate(() => ({ sb: $('sb').scrollWidth <= $('sb').clientWidth, fuera: [...document.querySelectorAll('#sb *')].filter(e => e.getBoundingClientRect().width && e.getBoundingClientRect().right > $('sb').getBoundingClientRect().right + 1).length, svg: document.querySelector('#sbPanel [data-ch=dias] svg').getBoundingClientRect().width <= $('sb').clientWidth }));
      check('Estadísticas · en una pantalla estrecha (390 px) nada se sale de lado y las gráficas se ajustan', mv.sb && mv.fuera === 0 && mv.svg, mv);
      check('sin errores en Estadísticas', !errs.length, errs[0]);
      await ctx.close();
    }
  } finally { await b.close(); }
  const r = result(); console.log(`  ${r.oks} bien, ${r.fails} mal`); process.exit(r.fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
