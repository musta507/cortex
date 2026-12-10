// Prueba de «Música viral» sin TikTok: un Centro Creativo y un TikTok de mentira que se comportan como los de verdad
// (lista por país y periodo con peticiones firmadas, «ver más», hojas que piden iniciar sesión, búsqueda, ficha de un sonido y audio).
// Se lanza con: xvfb-run -a node_modules/.bin/electron --no-sandbox test/musica-harness.js
const { app, BrowserWindow, session } = require('electron'), path = require('path');
const musica = require(path.join(__dirname, '..', 'musica.js')), F = require('./falso-tiktok'), srv = F.srv;
let bad = 0, n = 0; const check = (name, ok, extra) => { n++; console.log((ok ? '  ✔ ' : '  ✘ ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if (!ok) bad++; };
app.whenReady().then(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { partition: 'persist:musica-prueba', backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  const logs = []; const o = { base, log: (...a) => logs.push(a.join(' ')), slow: 0.2 };
  const brief = r => ({ ...r, items: (r.items || []).length });

  F.modo('caso');
  let r = await musica.ccRun(w.webContents, { country: 'es', period: 7, max: 50 }, o);
  check('la página hace caso del país: salen las 30 canciones de España (20 de la página y 10 de la hoja siguiente), en orden', r.ok && r.items.length === 30 && r.country === 'ES' && r.items[0].rank === 1 && r.items[29].rank === 30 && r.items.every(x => x.country === 'ES'), { r: brief(r), logs });
  const s1 = r.items[0], s2 = r.items[1], s3 = r.items[2], s4 = r.items[3];
  check('cada canción trae título, artista, portada, enlace, audio para oírla, un vídeo que la usa y su tendencia', s1.title === 'Canción ES 1' && s1.artist === 'Artista 1' && /ES1\.jpeg$/.test(s1.cover) && /^https:\/\/www\.tiktok\.com\/music\//.test(s1.link) && /ES1\.mp3$/.test(s1.audio) && /^https:\/\/www\.tiktok\.com\/@\/video\/\d+$/.test(s1.vids[0]) && s1.trend.join() === '0.2,0.9', s1);
  check('sube, baja, igual y nueva en la lista', s1.mov === 'igual' && s2.mov === 'baja' && s2.diff === 2 && s3.mov === 'nuevo' && s4.mov === 'sube', [s1, s2, s3, s4].map(x => [x.rank, x.mov, x.diff]));
  check('la hoja que pide iniciar sesión se apunta (y no rompe nada); lo que no son canciones no entra', r.login === true && !r.items.some(x => x.title === 'no es una canción') && logs.some(l => /la hoja 3 contesta 40101/.test(l)), { login: r.login, logs });

  F.modo('sordo');
  r = await musica.ccRun(w.webContents, { country: 'MX', period: 30, max: 20 }, o);
  check('la página no hace caso del país: se repite su petición (con su firma) para México y 30 días', r.ok && r.country === 'MX' && r.items.length === 20 && r.items.every(x => x.country === 'MX') && r.via === 'repetida' && F.vistas().some(v => /country_code=MX/.test(v) && /period=30/.test(v)), { r: brief(r), logs: logs.slice(-3) });
  check('si la lista no trae audio, queda sin él (se buscará en la ficha del sonido)', r.items.every(x => !x.audio), r.items[0]);

  F.modo('vermas');
  r = await musica.ccRun(w.webContents, { country: 'CO', period: 7, max: 40 }, o);
  check('la página no pide nada hasta pulsar «ver más»: se pulsa y, con esa petición, se lee Colombia', r.ok && r.country === 'CO' && r.items.length === 30, { r: brief(r), logs: logs.slice(-3) });

  F.modo('escrito');
  r = await musica.ccRun(w.webContents, { country: 'AR', period: 7 }, o);
  check('si TikTok solo escribe la lista en la página, se usa esa', r.ok && r.items.length === 3 && r.via === 'escrito' && r.items[0].title === 'Canción AR 1' && /AR1\.mp3$/.test(r.items[0].audio) && r.items[1].mov === 'baja', { r: brief(r), i: r.items[0] });

  F.modo('nada');
  r = await musica.ccRun(w.webContents, { country: 'ES', period: 7 }, o);
  check('verificación de TikTok: no se inventa nada, se avisa y queda apuntado qué había en pantalla', r.ok && !r.items.length && r.captcha === true && logs.some(l => /música sin canciones · título: Security check/.test(l)), { r, logs: logs.slice(-2) });
  check('país o periodo raros: se usa España y 7 días', (await musica.ccRun(w.webContents, { country: '<script>', period: 999 }, o)).pedido === 'ES');

  // ---- la web nueva de TikTok (dic. 2026): la dirección de siempre redirige y sin cuenta no hay canciones ----
  check('se reconoce una canción con cualquier nombre de campo; un hashtag, un vídeo o un anuncio no lo son', musica.ccId({ music_id: 5, music_name: 'x', singer: 'y' }) === '5' && musica.ccId({ sound_id: 'a1', title: 't', cover: 'c' }) === 'a1' && musica.ccId({ id: 9, name: 'n', artist: 'a', play_url: 'u' }) === '9'
    && !musica.ccId({ hashtag_id: 1, hashtag_name: 'h', title: 'h', rank: 1, cover: 'c' }) && !musica.ccId({ id: 3, item_id: 3, title: 'vídeo', author: 'a', play_url: 'u' }) && !musica.ccId({ id: 'anuncio', title: 'no es una canción' }) && !musica.ccId({ music_id: 5 }));
  F.modo('nuevo'); logs.length = 0;
  r = await musica.ccRun(w.webContents, { country: 'ES', period: 7, max: 50 }, o);
  const L = () => logs.join('\n');
  check('web nueva sin sesión: no se inventa nada (los hashtags no son canciones) y se dice que TikTok pide iniciar sesión', r.ok && r.gen === 2 && !r.items.length && r.login === true && r.logged === false && r.movida === true && !r.captcha, { r, logs });
  check('sin sesión no se recorre nada más: solo la dirección de siempre y las tres nuevas', F.vistas().filter(v => /creatormarketplace|creativecenter\/music$/.test(v)).length === 0 && ['music', 'song', 'sound'].every(k => F.vistas().some(v => v.startsWith('/creative/creativeCenter/trends/' + k + '?countryCode=ES&period=7'))), F.vistas());
  check('queda apuntado el camino: adónde lleva cada dirección, que hay «Log in», las pestañas, los enlaces de música y lo que pidió TikTok', /música · camino: \/business\/creativecenter\/inspiration\/popular\/music\/pc\/en\?countryCode=ES&period=7 → \/creative\/creativeCenter\/trends\/hashtag\?countryCode=ES&period=7&region=US «TikTok One Creative Suite»/.test(L()) && /música · sesión: sin iniciar \(la página enseña «Log in»\) · pestañas: Hashtag, Creator, Video/.test(L())
    && /enlaces y pestañas de música: .*«Commercial Music Library» \/business\/creativecenter\/music/.test(L()) && /TikTok pidió: .*user\/info/.test(L()) && /TikTok pidió: .*GetHashtagList/.test(L()) && /listas de canciones recibidas: ninguna/.test(L()), logs);
  check('«Log in» se pulsa por ti al enseñarte la ventana (la cuenta y la contraseña las pones tú)', (await w.loadURL(base + '/creative/creativeCenter/trends/hashtag'), await musica.ccLoginClick(w.webContents)) === true && w.webContents.getTitle() === 'Log in');
  // «iniciar sesión» en la prueba: la galleta que deja el TikTok de mentira cuando entras (en la de verdad la pone TikTok cuando entras tú)
  await session.fromPartition('persist:musica-prueba').cookies.set({ url: base, name: 'sid', value: '1' });
  logs.length = 0; F.modo('nuevo');
  r = await musica.ccRun(w.webContents, { country: 'ES', period: 7, max: 50 }, o);
  check('web nueva con la sesión iniciada: se encuentra el ranking dentro de TikTok One (pestaña «Songs») y se lee España, las 30, en orden', r.ok && r.items.length === 30 && r.country === 'ES' && /explorada/.test(r.via) && /repetida/.test(r.via) && r.items[0].title === 'Tema ES 1' && r.items[0].rank === 1 && r.items[29].title === 'Tema ES 30' && !F.vistas().some(v => /creativecenter\/music$/.test(v)) && r.logged === true && r.login === false, { r: brief(r), i: r.items[0], logs });
  const t1 = r.items[0] || {};
  check('con otros nombres de campo (music_id, music_name, singer, { url_list })) sale igual: título, artista, portada, audio, enlace y usos', t1.id === '7100000000000000001' && t1.artist === 'Cantante 1' && /t\/1\.jpeg$/.test(t1.cover) && /obj\/t1\.mp3$/.test(t1.audio) && t1.link === 'https://www.tiktok.com/music/x-7100000000000000001' && t1.usos === 1000, t1);
  check('la biblioteca de música comercial no se toma por el ranking; lo que la página pidió para EE. UU. no se mezcla', !r.items.some(x => /De biblioteca|Tema US/.test(x.title)), r.items.map(x => x.title).slice(0, 5));
  check('queda apuntado por dónde se encontró y con qué campos', /camino: .*creatormarketplace\?aioChannel=creative_center → .*«TikTok One».*pestaña «Songs» → pulsada/.test(L()) && /listas de canciones recibidas: \/cc_portal_api\/api\/trendsSongs \(20, ranking, US, 7 d\) campos: music_id,music_name,singer/.test(L()) && /sesión: iniciada/.test(L()), logs);
  await session.fromPartition('persist:musica-prueba').cookies.remove(base, 'sid');
  F.modo('caso');

  // buscador: los sonidos de los vídeos que salen al buscar
  r = await musica.ttSounds(w.webContents, { q: 'la morocha', scrolls: 3 }, { ...o, slow: 0.7 });
  const ids = (r.items || []).map(x => x.id).join();
  check('buscar: cada sonido una vez; primero el que se llama como lo buscado, los «sonido original» al final', r.ok && ids === '7111,7333,7222', { ids, logs: logs.slice(-2) });
  const a = (r.items || [])[0] || {};
  check('cada sonido trae título, artista, audio, cuántos vídeos lo usan y sus vídeos más vistos', a.title === 'La Morocha' && a.artist === 'Luck Ra' && /morocha\.mp3$/.test(a.audio) && a.n === 3 && a.views === 115000 && a.vids[0] === 'https://www.tiktok.com/@dos/video/2' && a.dur === 58 && a.link === 'https://www.tiktok.com/music/x-7111', a);
  check('si un vídeo trae el audio del sonido y otro no, se queda el que lo trae', /otra\.mp3$/.test(r.items[1].audio), r.items[1]);
  r = await musica.ttSounds(w.webContents, { q: 'sinsesion' }, o);
  check('buscar sin sesión iniciada: se avisa para que inicies sesión tú', r.ok && r.login === true && !r.items.length, r);
  check('buscar sin escribir nada no abre TikTok', !(await musica.ttSounds(w.webContents, { q: '  ' }, o)).ok);

  // ficha de un sonido
  r = await musica.ttSound(w.webContents, { id: '7111' }, o);
  check('ficha de un sonido: su audio y cuántos vídeos lo usan', r.ok && /morocha\.mp3$/.test(r.audio) && r.usos === 123456 && r.title === 'La Morocha', r);
  r = await musica.ttSound(w.webContents, { id: '7999' }, o);
  check('ficha con verificación de TikTok: se avisa', r.ok && !r.audio && r.captcha === true, r);
  check('un número de sonido que no lo es no abre nada', !(await musica.ttSound(w.webContents, { id: '../../x' }, o)).ok);

  // audio
  const ses = session.fromPartition('persist:musica-prueba');
  check('el audio solo se baja de TikTok', musica.audioUrlOk('https://sf16-ies-music-sg.tiktokcdn.com/obj/x.mp3') && musica.audioUrlOk('https://v16-webapp.tiktok.com/a.mp3') && !musica.audioUrlOk('http://sf16.tiktokcdn.com/x.mp3') && !musica.audioUrlOk('https://tiktokcdn.com.evil.com/x.mp3') && !musica.audioUrlOk('https://evil.com/?tiktokcdn.com') && !musica.audioUrlOk('file:///C:/x'));
  const no = await musica.audioGet(ses, 'https://example.com/x.mp3', o);
  check('una dirección de fuera no se pide', !no.ok && /no es de TikTok/.test(no.error), no);
  const si = await musica.audioGet(ses, base + '/audio/buena.mp3', { ...o, extra: [base] });
  check('audio bueno: llega entero y se sabe que es mp3', si.ok && si.ext === 'mp3' && si.bytes.length === 20003, { ok: si.ok, ext: si.ext, n: si.bytes && si.bytes.length, e: si.error });
  const mal = await musica.audioGet(ses, base + '/audio/mala.mp3', { ...o, extra: [base] });
  check('si TikTok manda una página en vez del audio, no se guarda', !mal.ok && /no parece un audio/.test(mal.error), mal);
  console.log(`  ${n - bad} bien, ${bad} mal`); srv.close(); app.exit(bad ? 1 : 0);
});
