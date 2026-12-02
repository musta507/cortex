// Prueba de «Comunidad de X» sin X: una página de mentira que se comporta como la comunidad (pestañas, respuestas, scroll).
// Se lanza con: xvfb-run -a node_modules/.bin/electron --no-sandbox test/x-harness.js
const { app, BrowserWindow } = require('electron'), http = require('http'), path = require('path');
const xcom = require(path.join(__dirname, '..', 'xcom.js'));
const COM = '1493446837214187523';
const tw = (id, acc, text, o = {}) => ({ __typename: 'Tweet', rest_id: id, core: { user_results: { result: o.newUser ? { core: { screen_name: acc, name: acc.toUpperCase() } } : { legacy: { screen_name: acc, name: acc.toUpperCase() } } } },
  views: { count: String(o.views || 0) }, community_results: { result: { id_str: o.com || COM } },
  legacy: { created_at: new Date(o.ts || Date.now() - 3600e3).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+) GMT$/, '$1 $3 $2 $5 +0000 $4'), full_text: text + ' https://t.co/abc123', favorite_count: o.likes || 0, reply_count: 2, retweet_count: 3, quote_count: 1,
    extended_entities: o.video === false ? undefined : { media: [{ type: 'video', media_url_https: 'https://pbs.twimg.com/x/' + id + '.jpg', video_info: { duration_millis: 31500, variants: [] } }] } },
  ...(o.quoted ? { quoted_status_result: { result: tw('900', 'citado', 'vídeo citado de fuera') } } : {}) });
const entry = (t, extra = {}) => ({ entryId: 'tweet-' + t.rest_id, content: { itemContent: { itemType: 'TimelineTweet', tweet_results: { result: t }, ...extra } } });
const timeline = arr => JSON.stringify({ data: { communityResults: { result: { ranked_community_timeline: { timeline: { instructions: [{ type: 'TimelineAddEntries', entries: arr }] } } } } } });
const TOP = timeline([entry(tw('101', 'clipper_uno', 'WESTCOL se enfada en directo', { views: 48000, likes: 900, ts: Date.now() - 20 * 3600e3 })), entry(tw('102', 'solo_texto', 'hola comunidad', { video: false }))]);
const LATEST = timeline([entry(tw('201', 'clipper_dos', 'el momento de absi', { views: 1200, ts: Date.now() - 6 * 60e3, newUser: true, quoted: true })),
  entry({ __typename: 'TweetWithVisibilityResults', tweet: tw('202', 'clipper_tres', 'lasapaaaaa cenando', { views: 300, ts: Date.now() - 2 * 60e3 }) }),
  entry(tw('203', 'anuncio', 'compra esto', { views: 9e6 }), { promotedMetadata: { advertiser: 1 } }), entry(tw('204', 'otra_com', 'post de otra comunidad', { com: '777777777777' }))]);
const art = (id, acc, txt, views, min) => `<article data-testid="tweet"><a href="/${acc}/status/${id}"><time datetime="${new Date(Date.now() - min * 60e3).toISOString()}">x</time></a><div data-testid="tweetText">${txt}</div><div data-testid="videoPlayer"><video poster="https://pbs.twimg.com/x/${id}.jpg"></video></div><a href="/${acc}/status/${id}/analytics" aria-label="${views}. Ver estadísticas del post"></a></article>`;
const PAGE = `<!doctype html><meta charset="utf-8"><title>Clips de streamers / X</title><body style="height:6000px"><a data-testid="SideNav_AccountSwitcher_Button">yo</a><a role="tab">Destacados</a><a role="tab" id="lat">Más reciente</a><a role="tab">Multimedia</a><div id="tl"></div><script>
  fetch('/i/api/graphql/AbC/CommunityTweetsTimeline?v=top'); fetch('/i/api/graphql/XyZ/CommunityDiscoveryTimeline'); fetch('/i/api/graphql/XyZ/HomeTimeline');
  document.getElementById('lat').onclick = () => { fetch('/i/api/graphql/AbC/CommunityTweetsTimeline?v=latest'); document.getElementById('tl').innerHTML = ${JSON.stringify(art('202', 'clipper_tres', 'lasapaaaaa cenando', '300 reproducciones', 2))}; };
  let n = 0; addEventListener('scroll', () => { if (n++ === 0) document.getElementById('tl').insertAdjacentHTML('beforeend', ${JSON.stringify(art('301', 'solo_pantalla', 'clip que solo se ve en pantalla', '12,3 mil reproducciones', 9))}); });
</script>`;
const srv = http.createServer((q, s) => {
  if (q.url.startsWith('/i/communities/9999999999')) { s.writeHead(302, { location: '/i/flow/login' }); return s.end(); }
  // lo que pasó de verdad: X enseña la comunidad con sus pestañas, pero sin posts, a quien no ha iniciado sesión
  if (q.url.startsWith('/i/communities/8888888888')) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<!doctype html><meta charset="utf-8"><title>Clips / X</title><a role="tab">Destacados</a><a role="tab">Más reciente</a><div data-testid="BottomBar"><a href="/i/flow/login">Iniciar sesión</a></div>'); }
  if (q.url.startsWith('/i/communities/7777777777')) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<!doctype html><meta charset="utf-8"><title>Clips / X</title><a role="tab">Destacados</a><a role="tab">Más reciente</a><p>Algo salió mal</p>'); }
  if (q.url.startsWith('/i/flow/login')) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<title>Inicia sesión en X</title><input autocomplete="username">'); }
  if (q.url.startsWith('/i/communities/')) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end(PAGE); }
  if (/CommunityTweetsTimeline\?v=top/.test(q.url)) { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(TOP); }
  if (/CommunityTweetsTimeline\?v=latest/.test(q.url)) { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(LATEST); }
  if (/Discovery|HomeTimeline/.test(q.url)) { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(timeline([entry(tw('800', 'de_fuera', 'no es de la comunidad'))])); }
  s.writeHead(404); s.end();
});
let bad = 0; const check = (name, ok, extra) => { console.log((ok ? '  ✔ ' : '  ✘ ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if (!ok) bad++; };
app.whenReady().then(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { partition: 'persist:x-prueba', backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  const logs = []; const o = { base, log: (...a) => logs.push(a.join(' ')), slow: 0.25 };
  check('enlaces de comunidad: se aceptan los de x.com y twitter.com, y nada más', !!xcom.xcUrl('https://x.com/i/communities/' + COM) && xcom.xcUrl('twitter.com/i/communities/' + COM + '/members').id === COM && !xcom.xcUrl('https://x.com/elonmusk') && !xcom.xcUrl('https://evil.com/?x.com/i/communities/' + COM) && !xcom.xcUrl('https://x.com.evil.com/i/communities/' + COM));
  check('recuentos escritos', [xcom.xcCount('12,3 mil reproducciones'), xcom.xcCount('1.234 views'), xcom.xcCount('2.1M'), xcom.xcCount('987'), xcom.xcCount('1,5 millones de visualizaciones'), xcom.xcCount('Ver estadísticas')].join() === '12300,1234,2100000,987,1500000,0', [xcom.xcCount('12,3 mil reproducciones'), xcom.xcCount('1.234 views'), xcom.xcCount('2.1M'), xcom.xcCount('987'), xcom.xcCount('1,5 millones de visualizaciones')]);
  const r = await xcom.xcRun(w.webContents, { url: 'https://x.com/i/communities/' + COM, scrolls: 4 }, o);
  const ids = (r.items || []).map(x => x.id).join();
  check('comunidad: salen los vídeos de «Destacados» y de «Más reciente», el más nuevo primero', r.ok && ids === '202,201,301,101', { ids, r: { ...r, items: undefined }, logs });
  const by = Object.fromEntries((r.items || []).map(x => [x.id, x]));
  check('no entran el post sin vídeo, el anuncio, el citado, el de otra comunidad ni los de otras listas de X', !by['102'] && !by['203'] && !by['900'] && !by['204'] && !by['800'], ids);
  check('cada clip trae su enlace, cuenta, texto sin el enlace corto, visitas, duración y miniatura', by['101'] && by['101'].url === 'https://x.com/clipper_uno/status/101' && by['101'].desc === 'WESTCOL se enfada en directo' && by['101'].views === 48000 && by['101'].likes === 900 && by['101'].dur === 32 && /101\.jpg$/.test(by['101'].thumb) && by['101'].src === 'x' && by['201'].acc === 'clipper_dos' && Math.abs(by['202'].ts - (Date.now() / 1000 - 120)) < 30, by['101']);
  check('lo que solo se ve en pantalla también se recoge, con sus visitas', by['301'] && by['301'].views === 12300 && by['301'].acc === 'solo_pantalla' && by['301'].url === 'https://x.com/solo_pantalla/status/301', by['301']);
  check('nombre de la comunidad y pestaña «Más reciente»', r.name === 'Clips de streamers' && r.tab === 'Más reciente' && r.api === 2, { name: r.name, tab: r.tab, api: r.api });
  const l = await xcom.xcRun(w.webContents, { url: 'https://x.com/i/communities/9999999999' }, o);
  check('sin sesión iniciada: se avisa y no se inventa nada', l.ok && l.login === true && !l.items.length, l);
  const l2 = await xcom.xcRun(w.webContents, { url: 'https://x.com/i/communities/8888888888' }, o), l3 = await xcom.xcRun(w.webContents, { url: 'https://x.com/i/communities/7777777777', scrolls: 2 }, o);
  check('la comunidad se ve pero sin posts y sin tu cuenta dentro: también se pide iniciar sesión, y queda apuntado qué había', l2.login === true && l3.login === true && logs.some(x => /sin sesión iniciada/.test(x)) && logs.some(x => /x sin posts · cuenta: no se ve · artículos: 0 .*Algo salió mal/.test(x)), { l2, l3, logs: logs.slice(-3) });
  const e = await xcom.xcRun(w.webContents, { url: 'https://x.com/elonmusk' }, o);
  check('un enlace que no es de una comunidad no se abre', !e.ok && /comunidad/.test(e.error), e);
  console.log(`  ${10 - bad} bien, ${bad} mal`); srv.close(); app.exit(bad ? 1 : 0);
});
