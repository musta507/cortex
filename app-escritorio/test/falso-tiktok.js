// Un Centro Creativo y un TikTok de mentira para las pruebas de «Música viral»: se comportan como los de verdad
// (lista por país y periodo con peticiones firmadas, «ver más», hojas que piden iniciar sesión, búsqueda, ficha de un sonido y audio).
const http = require('http'), path = require('path');
const musica = require(path.join(__dirname, '..', 'musica.js'));
let modo = 'caso', vistas = [], audioBase = '';
const song = (c, i, o = {}) => ({ clip_id: 'c' + c + i, song_id: String(7000000000000000000n + BigInt(c.charCodeAt(0) * 1000 + i)), title: `Canción ${c} ${i}`, author: 'Artista ' + i, cover: `https://p16-sg.tiktokcdn.com/c/${c}${i}.jpeg`, duration: 60,
  rank: i, rank_diff: i % 4 === 0 ? 0 : i, rank_diff_type: (i % 4) + 1, country_code: c, link: 'https://www.tiktok.com/music/x-' + i, related_items: [{ item_id: 7300000000000000000n.toString().slice(0, 15) + i, cover_uri: 'x' }],
  trend: [{ time: 1, value: 0.2 }, { time: 2, value: 0.9 }], ...(o.audio === false ? {} : { music_url: audioBase ? audioBase + '/audio/buena.mp3?c=' + c + i : `https://sf16-ies-music-sg.tiktokcdn.com/obj/${c}${i}.mp3` }) });
const lista = (c, p, page) => page === 1 ? Array.from({ length: 20 }, (_, k) => song(c, k + 1, { audio: p !== 30 })) : page === 2 ? Array.from({ length: 10 }, (_, k) => song(c, k + 21)) : null;
const ssr = arr => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { dehydratedState: { queries: [{ state: { data: { pages: [{ soundList: arr.map(s => ({ clipId: s.clip_id, songId: s.song_id, title: s.title, author: s.author, cover: s.cover, rank: s.rank, rankDiff: s.rank_diff, rankDiffType: s.rank_diff_type, countryCode: s.country_code, musicUrl: s.music_url })) }] } } }] } } } })}</script>`;
const ccPage = u => {
  const c = u.searchParams.get('countryCode') || 'US', p = u.searchParams.get('period') || '7';
  const pide = (cc, pp, pg) => `fetch('/creative_radar_api/v1/popular_trend/sound/rank_list?period=${pp}&page=${pg}&limit=20&rank_type=popular&new_on_board=false&commercial_music=false&country_code=${cc}', { headers: { 'user-sign': 'firma-buena', 'anonymous-user-id': 'anon-1', timestamp: '1700000000', lang: 'en' } })`;
  if (modo === 'caso') return `<!doctype html><meta charset="utf-8"><title>Trending songs</title><body style="height:4000px"><script>${pide(c, p, 1)}; fetch('/creative_radar_api/v1/top_ads/v2/list');</script>`;
  if (modo === 'sordo') return `<!doctype html><meta charset="utf-8"><title>Trending songs</title><body style="height:4000px">${ssr(lista('US', 7, 1))}<script>${pide('US', 7, 1)};</script>`;   // no hace caso del país
  if (modo === 'vermas') return `<!doctype html><meta charset="utf-8"><title>Trending songs</title><body style="height:4000px">${ssr(lista('US', 7, 1))}<button id="vm">View More</button><script>document.getElementById('vm').onclick = () => { ${pide('US', 7, 2)}; };</script>`;
  if (modo === 'escrito') return `<!doctype html><meta charset="utf-8"><title>Trending songs</title><body>${ssr(lista(c, 7, 1).slice(0, 3))}`;   // solo lo escrito en la página
  return '<!doctype html><meta charset="utf-8"><title>Security check</title><body><div id="captcha-verify">Verify to continue</div>';
};
const vid = (id, acc, views, m) => ({ id: String(id), desc: 'x', createTime: 1700000000, author: { uniqueId: acc, nickname: acc }, stats: { playCount: views }, video: { duration: 20 }, music: m });
const M = { a: { id: '7111', title: 'La Morocha', authorName: 'Luck Ra', playUrl: 'https://sf16.tiktokcdn.com/obj/morocha.mp3', coverMedium: 'https://p16.tiktokcdn.com/m.jpeg', duration: 58, original: false },
  b: { id: '7222', title: 'sonido original', authorName: 'clipero', playUrl: 'https://sf16.tiktokcdn.com/obj/orig.mp3', duration: 12, original: true },
  c: { id: '7333', title: 'Otra canción', authorName: 'Alguien', playUrl: '', duration: 30, original: false } };
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x'); vistas.push(q.url);
  const html = t => { s.writeHead(200, { 'content-type': 'text/html' }); s.end(t); }, json = o => { s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
  // ---- la web nueva (dic. 2026): la dirección de siempre redirige a «trends/hashtag»; sin sesión no hay canciones ----
  if (modo === 'nuevo') {
    const dentro = /(^|;\s*)sid=1/.test(q.headers.cookie || ''), go = to => { s.writeHead(302, { location: to }); s.end(); };
    const hashtag = '/creative/creativeCenter/trends/hashtag?countryCode=' + (u.searchParams.get('countryCode') || 'ES') + '&period=' + (u.searchParams.get('period') || '7') + '&region=US';
    if (u.pathname === musica.CC_PAGE || /^\/creative\/creativeCenter\/trends(\/(music|song|sound))?$/.test(u.pathname)) return go(hashtag);
    if (u.pathname === '/creative/creativeCenter/trends/hashtag') return html(`<!doctype html><meta charset="utf-8"><title>TikTok One Creative Suite</title><body style="height:3000px">
      <nav><a href="/creative/creativeCenter/trends">Trends</a> <a href="/business/creativecenter/music">Commercial Music Library</a> ${dentro ? '<a href="/creative/creatormarketplace?aioChannel=creative_center">TikTok One</a> <span>Mi cuenta</span>' : '<button id="li">Log in</button>'}</nav>
      <div role="tab">Hashtag</div><div role="tab">Creator</div><div role="tab">Video</div><p>Go to TikTok One to view more rankings and data. Trending hashtags of the last days.</p>
      <script>fetch('/creative_radar_api/v1/user/info'); fetch('/cc_portal_api/api/trendsTcc'); fetch('/CreativeOne/KnowledgeAPI/GetHashtagList', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"country":"ES"}' });
      const b = document.getElementById('li'); if (b) b.onclick = () => { document.title = 'Log in'; };</script>`);
    if (u.pathname === '/creative_radar_api/v1/user/info') return json({ code: 0, data: { user: dentro ? { id: 'u1' } : null } });
    if (u.pathname === '/cc_portal_api/api/trendsTcc') return json({ code: 0, data: { tcc: [{ id: 1, title: 'Aviso', cover: 'x' }] } });
    if (u.pathname === '/CreativeOne/KnowledgeAPI/GetHashtagList') return json({ code: 0, data: { list: [1, 2, 3].map(i => ({ hashtag_id: '9' + i, hashtag_name: 'reto' + i, title: 'reto' + i, rank: i, cover: 'x', video_count: 5 })) } });
    // la biblioteca de música comercial: son canciones, pero NO es el ranking
    if (u.pathname === '/business/creativecenter/music') return html(`<!doctype html><meta charset="utf-8"><title>Commercial Music Library</title><body><p>Commercial Music Library: música libre para anuncios, lista larga de temas.</p><script>fetch('/creative_radar_api/v1/music_library/list?page=1');</script>`);
    if (u.pathname === '/creative_radar_api/v1/music_library/list') return json({ code: 0, data: { musics: [1, 2, 3, 4].map(i => ({ music_id: '55' + i, title: 'De biblioteca ' + i, author: 'Banco', cover_url: 'x', play_url: 'https://sf16.tiktokcdn.com/lib' + i + '.mp3' })) } });
    // TikTok One: el ranking de canciones está detrás de la pestaña «Songs» y va con otros nombres y por POST
    if (u.pathname === '/creative/creatormarketplace') return dentro ? html(`<!doctype html><meta charset="utf-8"><title>TikTok One</title><body style="height:3000px"><p>TikTok One: rankings and data for creators and brands, all in one place.</p>
      <div class="tabs"><div class="tb">Creators</div><div class="tb" id="sg">Songs</div></div>
      <script>document.getElementById('sg').onclick = () => fetch('/cc_portal_api/api/trendsSongs', { method: 'POST', headers: { 'content-type': 'application/json', 'x-firma': 'buena' }, body: JSON.stringify({ country: 'US', period: 7, page: 1, limit: 20 }) });</script>`) : go(hashtag);
    if (u.pathname === '/cc_portal_api/api/trendsSongs') {
      let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { let o = {}; try { o = JSON.parse(b); } catch {}
        if (!dentro || q.headers['x-firma'] !== 'buena') return json({ code: 40101, msg: 'please login' });
        const n = o.page === 1 ? 20 : o.page === 2 ? 10 : 0;
        json({ code: 0, data: { has_more: o.page < 2, list: Array.from({ length: n }, (_, k) => { const i = k + 1 + (o.page - 1) * 20; return { music_id: String(7100000000000000000n + BigInt(i)), music_name: `Tema ${o.country} ${i}`, singer: 'Cantante ' + i, cover_url: { url_list: [`https://p16-sg.tiktokcdn.com/t/${i}.jpeg`] }, play_url: { url_list: [`https://sf16-ies-music-sg.tiktokcdn.com/obj/t${i}.mp3`] }, video_cnt: 1000 * i }; }) } }); });
      return;
    }
    s.writeHead(404); return s.end();
  }
  if (u.pathname === musica.CC_PAGE) return html(ccPage(u));
  if (u.pathname.endsWith('/sound/rank_list')) {
    if (q.headers['user-sign'] !== 'firma-buena' || q.headers['anonymous-user-id'] !== 'anon-1') return json({ code: 40101, msg: 'no permission' });
    const l = lista(u.searchParams.get('country_code'), +u.searchParams.get('period'), +u.searchParams.get('page'));
    return json(l ? { code: 0, msg: 'OK', data: { pagination: { page: +u.searchParams.get('page'), has_more: true }, sound_list: l } } : { code: 40101, msg: 'no permission, please login' });
  }
  if (u.pathname.startsWith('/creative_radar_api/')) return json({ code: 0, data: { materials: [{ id: 'anuncio', title: 'no es una canción' }] } });
  if (u.pathname === '/search/video') {
    if (u.searchParams.get('q') === 'sinsesion') return html('<!doctype html><meta charset="utf-8"><body><p>Log in to TikTok</p>');
    return html(`<!doctype html><meta charset="utf-8"><body style="height:5000px"><script>fetch('/api/search/item/full/?keyword=x&offset=0'); let n = 0; addEventListener('scroll', () => { if (n++ === 0) fetch('/api/search/item/full/?keyword=x&offset=12'); });</script>`);
  }
  if (u.pathname === '/api/search/item/full/') return json(u.searchParams.get('offset') === '0'
    ? { item_list: [vid(1, 'uno', 5000, M.a), vid(2, 'dos', 90000, M.a), vid(3, 'tres', 700000, M.b), vid(4, 'cuatro', 100, M.c)] }
    : { item_list: [vid(5, 'cinco', 20000, M.a), vid(6, 'seis', 10, { id: '7333', title: 'Otra canción', authorName: 'Alguien', playUrl: 'https://sf16.tiktokcdn.com/obj/otra.mp3' })] });
  if (u.pathname === '/music/x-7111') return html(`<!doctype html><meta charset="utf-8"><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({ __DEFAULT_SCOPE__: { 'webapp.music-detail': { musicInfo: { music: M.a, stats: { videoCount: 123456 } } } } })}</script>`);
  if (u.pathname === '/music/x-7999') return html('<!doctype html><meta charset="utf-8"><body><div class="captcha_verify_container">Verify</div>');
  if (u.pathname === '/audio/buena.mp3' && !/tiktok/.test(q.headers.referer || '')) { s.writeHead(403); return s.end('sin permiso'); }   // como TikTok: sin decir que se viene de TikTok no lo da
  if (u.pathname === '/audio/buena.mp3') { s.writeHead(200, { 'content-type': 'audio/mpeg' }); return s.end(Buffer.concat([Buffer.from('ID3'), Buffer.alloc(20000, 1)])); }
  if (u.pathname === '/audio/mala.mp3') return html('<html>' + 'x'.repeat(20000));
  s.writeHead(404); s.end();
});
module.exports = { srv, M, modo: m => { modo = m; vistas = []; }, vistas: () => vistas, audioBase: b => { audioBase = b; } };
