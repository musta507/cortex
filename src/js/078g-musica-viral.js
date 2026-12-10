/* ---------- Música viral: las canciones de tu Catálogo, las que están en tendencia en TikTok, buscador de sonidos y «Usar en mi clip» ----------
   «De tu Catálogo» (lo primero que se ve): el sonido de cada vídeo que lee el Catálogo, sea viral o no. Se actualiza sola cada vez
   que el Catálogo revisa tus cuentas (el grabador saca el sonido de cada vídeo: su número, título, autor, portada y audio).
   «En tendencia» sale del Centro Creativo de TikTok, por país y periodo. TikTok cambió su web (dic. 2026) y ya no la enseña sin
   cuenta: la app de Cortex te abre su ventana para que inicies sesión tú y, con la sesión, busca la lista. Se guarda en este
   ordenador y se refresca sola. Se lee por dos caminos y, si uno falla, se prueba el otro:
     1) la app de Cortex, con una ventana escondida (su propia sesión, nunca la de tu navegador);
     2) el grabador de Cortex.
   «Usar en mi clip» baja el audio (la dirección del propio sonido; si no, el sonido de un vídeo que lo usa), lo guarda en «Tu música»
   con su título y artista y lo pone en la música del clip: en el panel del clip eliges desde qué segundo empieza y el volumen. */
const MV_PAISES = [['ES', 'España'], ['MX', 'México'], ['CO', 'Colombia'], ['AR', 'Argentina'], ['CL', 'Chile'], ['PE', 'Perú'], ['US', 'EE. UU.']];
const MV_PER = [[7, '7 días'], [30, '30 días']];
const MV_GRAB = 44;   // versión del grabador que sabe leer la música
const MC_GRAB = 45;   // versión del grabador que saca el sonido de cada vídeo del Catálogo
const MV_MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', aac: 'audio/aac', webm: 'audio/webm' };
const MV = { loaded: false, lists: {}, busy: false, st: { txt: '', k: '' }, tab: 'cat', catQ: '', topWhy: '', res: null, need: '', mas: false, blobs: new Map(), jobs: new Map(), errs: new Map(), hosts: new Set(), playing: '', loadingPlay: '' };
const mvPais = () => { const v = ezPref('mvPais'); return MV_PAISES.some(x => x[0] === v) ? v : 'ES'; };
const mvPer = () => { const v = +ezPref('mvPer'); return MV_PER.some(x => x[0] === v) ? v : 7; };
const mvKey = (c, p) => (c || mvPais()) + '|' + (p || mvPer());
const mvPaisName = c => (MV_PAISES.find(x => x[0] === c) || [, c])[1];
const mvApp = () => (window.cortexApp && window.cortexApp.musica ? window.cortexApp : null);
const mvLibId = x => x.k || (/^(yt|tt):/.test(String(x.id)) ? '' : 'tt:') + x.id;   // cómo se llama esa canción en «Tu música» (k: ya es de la biblioteca)
const mvNextId = () => ezPref('mvNext') || '';
const MV_IC = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  up: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2l5 8H1z" fill="currentColor" stroke="none"/></svg>',
  down: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10L1 2h10z" fill="currentColor" stroke="none"/></svg>',
};
async function mvLoad() { if (MV.loaded) return; MV.loaded = true; try { const o = await kv.get('musica'); if (o && o.lists && typeof o.lists === 'object') MV.lists = o.lists; } catch {} }
async function mvStore() { try { const ks = Object.keys(MV.lists).sort((a, b) => (MV.lists[b].at || 0) - (MV.lists[a].at || 0)); for (const k of ks.slice(14)) delete MV.lists[k]; await kv.set('musica', { lists: MV.lists }); } catch {} }
function mvSay(txt, k) { MV.st = { txt: txt || '', k: k || '' }; for (const h of MV.hosts) { const s = h.querySelector('.mv-st'); if (s) { s.textContent = MV.st.txt; s.dataset.k = MV.st.k; } } }
const mvWhen = at => { const d = new Date(at), hoy = new Date().toDateString() === d.toDateString(); return (hoy ? 'hoy a las ' : 'el ' + d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' a las ') + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };

/* ---- De tu Catálogo: el sonido de cada vídeo que lee el Catálogo ----
   Cada canción: { id, title, artist, cover, audio, audioAt, dur, orig, first, last, v: { idDelVídeo: [visitas, cuenta, enlace, subido] } }
   De «v» salen cuántos vídeos la usan, las visitas sumadas, en qué cuentas y un vídeo que la usa. */
const MC = { loaded: false, songs: {}, t0: 0, at: 0, viejo: false };
const MC_ORIG = /^\s*(original sound|sonido original|son original|som original|suono originale|originalton)(\s|$|-|–|:)/i;
const mcFlat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// cómo se llama una canción aquí: su número de TikTok; si no viene (grabador antiguo), su título y autor (un «sonido original» sin autor es de su cuenta)
function mcKey(m, acc) {
  const id = String(m.id || '').replace(/\D/g, ''); if (id.length >= 4) return id;
  const t = mcFlat(m.title); if (!t) return '';
  return 'n:' + (t + '|' + (mcFlat(m.artist) || (m.orig || MC_ORIG.test(m.title || '') ? mcFlat(acc) : ''))).slice(0, 140);
}
// sin música: un «sonido original» o un sonido con el nombre del propio clipper (su @ o su nombre) es su voz, no va a la lista
function mcOwn(m, x) {
  const acc = mcFlat(ctAccOf(x)), nick = mcFlat(x && x.nick), txt = mcFlat((m.title || '') + ' ' + (m.artist || ''));
  if (!txt) return true;
  const has = n => n && n.length >= 3 && (' ' + txt + ' ').includes(' ' + n + ' ');
  if (has(acc) || has(nick) || has(acc.replace(/ /g, '')) ) return true;
  const sq = txt.replace(/ /g, ''); if (acc.replace(/ /g, '').length >= 4 && sq.includes(acc.replace(/ /g, ''))) return true;
  return !!m.orig || MC_ORIG.test(m.title || '') || /\b(original sound|sonido original|son original|audio original|som original)\b/i.test(m.title || '');
}
// mete los vídeos leídos (cada uno con su sonido en «mu») en el almacén S. Devuelve las canciones vistas por primera vez.
function mcMerge(S, items, now = Date.now()) {
  if (!S.songs || typeof S.songs !== 'object') S.songs = {};
  const nuevas = []; let n = 0;
  for (const x of items || []) {
    const m = x && x.mu; if (!m || typeof m !== 'object' || !x.url) continue;
    if (mcOwn(m, x)) continue;
    const acc = ctAccOf(x), k = mcKey(m, acc); if (!k) continue;
    let s = S.songs[k];
    if (!s) { s = S.songs[k] = { id: k, title: '', artist: '', cover: '', audio: '', audioAt: 0, dur: 0, orig: false, first: now, last: now, v: {} }; nuevas.push(k); }
    if (m.title && !s.title) s.title = String(m.title).slice(0, 160);
    if (m.artist && !s.artist) s.artist = String(m.artist).slice(0, 120);
    if (m.cover && /^https:\/\//.test(m.cover)) s.cover = String(m.cover);
    if (m.audio && /^https:\/\//.test(m.audio)) { s.audio = String(m.audio); s.audioAt = now; }   // la dirección del audio caduca: se guarda la más reciente
    if (+m.dur > 0) s.dur = +m.dur;
    s.orig = !!m.orig || MC_ORIG.test(s.title); s.last = now;
    s.v[String(x.id || x.url)] = [+x.views || 0, acc, String(x.url), +x.ts || 0, x.nick ? String(x.nick).slice(0, 80) : '']; n++;
  }
  // tope: de cada canción, sus 300 vídeos más vistos; en total, las 4.000 canciones vistas más recientemente
  for (const k of nuevas.length || n ? Object.keys(S.songs) : []) { const e = Object.entries(S.songs[k].v); if (e.length > 300) S.songs[k].v = Object.fromEntries(e.sort((a, b) => b[1][0] - a[1][0]).slice(0, 300)); }
  const ks = Object.keys(S.songs); if (ks.length > 4000) for (const k of ks.sort((a, b) => S.songs[b].last - S.songs[a].last).slice(4000)) delete S.songs[k];
  if (n) { if (!S.t0) S.t0 = now; S.at = now; }
  return nuevas;
}
// la lista para pintar: más vídeos que la usan primero, luego más visitas; a igualdad de vídeos, las canciones antes que los «sonido original»
function mcList(S, q, now = Date.now()) {
  const f = mcFlat(q), out = [];
  for (const s of Object.values((S && S.songs) || {})) {
    const vs = Object.values(s.v || {}).filter(v => !mcOwn(s, { url: 'https://www.tiktok.com/' + v[1] + '/video/0', nick: v[4] })); if (!vs.length) continue;
    const accs = [...new Set(vs.map(v => v[1]))], top = vs.slice().sort((a, b) => b[0] - a[0]);
    if (f && !mcFlat(s.title + ' ' + s.artist + ' ' + accs.join(' ') + (s.orig ? ' sonido original' : '')).includes(f)) continue;
    const num = /^\d+$/.test(s.id);
    out.push({ id: s.id, title: s.title || (s.orig ? 'Sonido original' : '(sin título)'), artist: s.artist || '', cover: s.cover || '', audio: s.audio && now - (s.audioAt || 0) < 12 * 3600e3 ? s.audio : '', dur: s.dur || 0, original: !!s.orig,
      cat: true, n: vs.length, views: vs.reduce((a, v) => a + v[0], 0), accs, first: s.first, last: s.last, nueva: !!S.t0 && s.first > S.t0 && now - s.first < 48 * 3600e3,
      link: num ? 'https://www.tiktok.com/music/x-' + s.id : top[0][2], vid: top[0][2], vids: top.slice(0, 3).map(v => v[2]), src: 'tiktok' });
  }
  return out.sort((a, b) => b.n - a.n || a.original - b.original || b.views - a.views || b.last - a.last);
}
async function mcLoad() { if (MC.loaded) return; MC.loaded = true; try { const o = await kv.get('musicaCat'); if (o && o.songs && typeof o.songs === 'object') { MC.songs = o.songs; MC.t0 = o.t0 || 0; MC.at = o.at || 0; } } catch {} }
// lo llama el Catálogo cada vez que revisa tus cuentas
async function mcFeed(items) {
  await mcLoad();
  const nuevas = mcMerge(MC, items);
  MC.viejo = (items || []).length > 0 && !(items || []).some(x => x.mu && x.mu.id);   // grabador antiguo: solo da el nombre del sonido
  try { await kv.set('musicaCat', { t0: MC.t0, at: MC.at, songs: MC.songs }); } catch (e) { console.warn('música: no se pudo guardar las canciones del catálogo', e); }
  try { mvPaint(); } catch {}
  return nuevas;
}

/* ---- el grabador: se le deja la petición en descargas/req y se lee lo que contesta ---- */
async function mvGrab() {
  const d = await getLiveDir(false); if (!d) return { err: 'dir' };
  let v = null; try { v = JSON.parse((await rtext(d, 'descargas/vivo.json')) || 'null'); } catch {}
  if (!v || Date.now() / 1000 - v.t > 20) return { err: 'grab' };
  if ((v.v || 0) < MV_GRAB) { try { await writeGrabadorFiles(); } catch {} return { err: 'viejo' }; }
  return { dir: d };
}
const mvGrabWhy = e => e === 'dir' ? 'Elige la carpeta del grabador en Ajustes → Directo' : e === 'grab' ? 'Abre el grabador de Cortex' : e === 'viejo' ? (window.cortexApp ? 'Hay un grabador nuevo: cierra Cortex y vuelve a abrirlo' : 'Hay un grabador nuevo: cierra su ventana negra y vuelve a abrir «Grabador Cortex.bat»') : e === 'tarde' ? 'El grabador no contesta' : String(e || 'no ha ido');
async function mvAsk(dir, body, ms = 120000, onMsg) {
  const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), dd = await dir.getDirectoryHandle('descargas', { create: true });
  await wfile(await dd.getDirectoryHandle('req', { create: true }), id + '.json', JSON.stringify(body));
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(900);
    let o = null; try { o = JSON.parse((await rtext(dd, 'out/' + id + '.json')) || 'null'); } catch {}
    if (o && o.msg && onMsg) onMsg(o.msg);
    if (o && (o.status === 'done' || o.status === 'error')) return o;
  }
  return { status: 'error', error: 'tarde' };
}

/* ---- la lista en tendencia ---- */
// → { items, via, country, login } o { err: 'por qué' }
async function mvFetchTop(c, p, auto) {
  const app = mvApp(); let why = '', login = null;
  if (app) {
    const r = await app.musica({ kind: 'top', country: c, period: p, max: 60, auto: !!auto, show: !auto }).catch(e => ({ ok: false, error: e.message }));
    if (r && r.ok && (r.items || []).length) return { items: r.items, via: 'app', country: r.country || c, login: !!r.login };
    if (r && r.espera) return { err: 'Tienes abierta la ventana del Centro Creativo: ciérrala y se lee sola', espera: true };
    if (r && r.captcha) { MV.need = 'cc'; why = 'TikTok pide una verificación'; }
    else if (r && r.ok && r.login) login = { shown: !!r.shown };   // TikTok ya no enseña la lista sin cuenta: la sesión la inicias tú en su ventana
    else if (r && r.ok && r.movida) why = 'TikTok ha cambiado su web y, con la sesión iniciada, aún no encuentro dónde tiene la lista de canciones (queda apuntado en el registro de la app para arreglarlo)';
    else if (r && r.ok && !r.gen) why = 'TikTok ha cambiado su web: hace falta la app de Cortex 1.0.14 o más nueva';
    else why = r && r.ok ? 'TikTok no ha dado la lista' : 'la app no ha podido (' + ((r && r.error) || '?') + ')';
    console.warn('música: la app no trae la lista:', login ? 'TikTok pide iniciar sesión' : why, r && r.vacio);
  }
  const fin = e => login ? { pide: login } : { err: e };
  const g = await mvGrab();
  if (g.err) return fin(why ? why + '. ' + mvGrabWhy(g.err) + ' para probar por el otro camino' : mvGrabWhy(g.err) + ' para leer las canciones');
  const o = await mvAsk(g.dir, { kind: 'musica', modo: 'top', country: c, period: p }, 90000);
  if (o.status !== 'done') return fin((why ? why + '; ' : '') + 'el grabador: ' + mvGrabWhy(o.error));
  const items = rjsonl((await rtext(g.dir, o.file)) || '');
  if (!items.length) return fin((why ? why + '; ' : '') + 'el grabador tampoco ha podido leerla' + (app ? '' : ': TikTok ha cambiado su web y ya no enseña la lista sin cuenta (con la app de Cortex puedes iniciar sesión)') + (o.vacio ? ' (TikTok dice: ' + String(o.vacio).slice(0, 80) + ')' : ''));
  return { items, via: 'grabador', country: o.country || c, login: !!o.login };
}
async function mvRun(auto) {
  if (MV.busy) return; await mvLoad();
  const c = mvPais(), p = mvPer(); MV.busy = true; MV.need = /^cc/.test(MV.need) ? '' : MV.need; MV.topWhy = ''; mvPaint();
  mvSay(`Leyendo las canciones en tendencia de ${mvPaisName(c)}…`, 'busy');
  try {
    const r = await mvFetchTop(c, p, auto);
    if (r.pide) {   // TikTok pide iniciar sesión: se dice en el aviso (con su botón), no como un fallo
      if (auto) MV.failAt = Date.now(); MV.need = 'cc-login'; MV.ccShown = !!r.pide.shown; MV.topWhy = 'TikTok ya no enseña esta lista sin iniciar sesión.'; mvSay('', ''); return; }
    if (r.err) { if (auto) MV.failAt = Date.now(); if (!(auto && r.espera)) { MV.topWhy = r.err; mvSay((MV.lists[mvKey(c, p)] ? 'No he podido actualizar la lista: ' : 'No he podido leer la lista: ') + r.err + '.', 'off'); } return; }
    const prev = MV.lists[mvKey(r.country, p)], old = new Map(((prev && prev.items) || []).map(x => [x.id, x]));
    const items = r.items.map((x, i) => ({ id: String(x.id), title: x.title || '(sin título)', artist: x.artist || '', cover: x.cover || '', audio: x.audio || '', dur: +x.dur || 0, rank: +x.rank || i + 1, diff: +x.diff || 0, mov: x.mov || '',
      link: x.link || '', vids: (x.vids || []).slice(0, 4), usos: +x.usos || (old.get(String(x.id)) || {}).usos || 0, trend: (x.trend || []).slice(-30), src: 'tiktok' }));
    MV.lists[mvKey(r.country, p)] = { at: Date.now(), items, via: r.via, login: r.login };
    MV.mas = !!r.login; await mvStore();
    if (r.country !== c) {   // TikTok ha dado la de otro país: se enseña esa, diciéndolo
      if (MV_PAISES.some(x => x[0] === r.country)) ezPref('mvPais', r.country); else MV.lists[mvKey(c, p)] = MV.lists[mvKey(r.country, p)];
      mvSay(`TikTok solo me ha dado la lista de ${mvPaisName(r.country)} (no la de ${mvPaisName(c)}).`, 'off');
    } else mvSay('', '');
  } catch (e) { console.warn('música', e); mvSay('No he podido leer la lista. Prueba otra vez en un rato.', 'off'); }
  finally { MV.busy = false; mvPaint(); }
}

/* ---- buscar una canción o un sonido ---- */
async function mvSearch(q) {
  q = String(q || '').trim().slice(0, 80); if (!q) { toast('Escribe el nombre de la canción o del artista'); return; }
  if (MV.res && MV.res.busy) return;
  MV.tab = 'buscar'; MV.res = { q, items: [], busy: true, via: '', note: '' }; if (/^tt-/.test(MV.need)) MV.need = ''; mvPaint();
  const R = MV.res, app = mvApp(); let items = null, note = '';
  try {
    if (app) {
      const r = await app.musica({ kind: 'search', q }).catch(e => ({ ok: false, error: e.message }));
      if (r && r.captcha) { MV.need = 'tt-captcha'; note = 'TikTok pide una verificación para buscar sus sonidos'; }
      else if (r && r.login) { MV.need = 'tt-login'; note = 'TikTok no deja buscar sus sonidos sin iniciar sesión'; }
      else if (r && r.ok && (r.items || []).length) { items = r.items.map(x => ({ ...x, id: String(x.id), src: 'tiktok' })); R.via = 'tiktok'; }
      else note = r && r.ok ? 'TikTok no ha encontrado sonidos con ese nombre' : 'La búsqueda en TikTok no ha ido';
    } else if (window.cortexApp && !window.cortexApp.cliente) note = 'Para buscar los sonidos en TikTok hace falta la app de Cortex 1.0.13 o más nueva';
    if (!items) {   // el otro camino: el grabador busca la canción en YouTube
      const g = await mvGrab();
      if (g.err) note = (note ? note + '. ' : '') + (app ? mvGrabWhy(g.err) + ' para buscarla en YouTube' : 'Para buscar: ' + mvGrabWhy(g.err).replace(/^./, c => c.toLowerCase()) + ' (busca en YouTube) o usa la app de Cortex (busca en TikTok)');
      else {
        const o = await mvAsk(g.dir, { kind: 'musica', modo: 'buscar', q }, 100000);
        if (o.status === 'done') { items = rjsonl((await rtext(g.dir, o.file)) || ''); R.via = 'youtube'; if (items.length && note) note += '. Estas son de YouTube'; }
        else note = (note ? note + '. ' : '') + 'El grabador: ' + mvGrabWhy(o.error);
      }
    }
  } catch (e) { console.warn('música buscar', e); note = 'La búsqueda no ha ido. Prueba otra vez'; }
  R.items = items || []; R.note = note; R.busy = false; if (MV.res === R) mvPaint();
}

/* ---- el audio de una canción ---- */
function mvErr(msg) { return new Error(msg); }
async function mvAudioBlob(x, say = () => {}) {
  if (MV.blobs.has(x.id)) return MV.blobs.get(x.id);
  const lib = music.lib.find(m => m.id === mvLibId(x)); if (lib) return { blob: lib.blob, ext: lib.ext || 'mp3', via: lib.via || '' };
  const app = mvApp(); let out = null, why = '';
  const fromApp = async url => {
    const r = await app.musicaAudio(url).catch(e => ({ ok: false, error: e.message }));
    if (r && r.ok && r.bytes) return { blob: new Blob([r.bytes], { type: MV_MIME[r.ext] || 'audio/mpeg' }), ext: r.ext || 'mp3', via: 'directo' };
    why = (r && r.error) || 'no ha ido'; return null;
  };
  if (app && app.musicaAudio && x.audio) { say('Descargando la canción…'); out = await fromApp(x.audio); }
  if (!out && app && app.musicaAudio && x.src !== 'youtube' && /^\d+$/.test(String(x.id))) {   // la ficha del sonido en TikTok trae su audio
    say('Buscando el audio en TikTok…');
    const r = await app.musica({ kind: 'sound', id: String(x.id) }).catch(() => null);
    if (r && r.usos && !x.usos) x.usos = r.usos;
    if (r && r.audio) out = await fromApp(r.audio);
    else if (r && (r.captcha || r.login)) MV.need = r.captcha ? 'tt-captcha' : 'tt-login';
  }
  if (!out) {
    const g = await mvGrab();
    if (g.err) throw mvErr(app ? 'No he podido bajar el audio desde la app (' + (why || 'TikTok no lo da') + '). ' + mvGrabWhy(g.err) + ' para probar por el otro camino.' : mvGrabWhy(g.err) + ' para bajar la canción.');
    say('Descargando la canción con el grabador…');
    const o = await mvAsk(g.dir, { kind: 'musica_audio', id: String(x.id), title: x.title || '', audio: x.audio || '', vids: x.vids || [], link: x.link || '', yt: x.yt || '' }, 360000, say);
    if (o.status !== 'done') throw mvErr(o.code === 'sinaudio' ? 'No he podido bajar el audio de esta canción. Prueba con otra o búscala por su nombre.' : 'El grabador: ' + mvGrabWhy(o.error));
    const f = await fileAt(g.dir, o.file);
    out = { blob: new Blob([await f.arrayBuffer()], { type: MV_MIME[o.ext] || 'audio/mpeg' }), ext: o.ext || 'mp3', via: o.via || '' };
  }
  MV.blobs.set(x.id, out); if (MV.blobs.size > 12) MV.blobs.delete(MV.blobs.keys().next().value);
  return out;
}

/* ---- oír un trozo ---- */
const mvAud = new Audio(); mvAud.preload = 'none'; let mvAudUrl = '';
function mvStop() { try { mvAud.pause(); } catch {} if (MV.playing || MV.loadingPlay) { MV.playing = ''; MV.loadingPlay = ''; mvPaintPlay(); } }
mvAud.addEventListener('ended', mvStop);
function mvPaintPlay() {
  for (const b of document.querySelectorAll('.mv-cv')) { const id = b.dataset.id, on = id === MV.playing, ld = id === MV.loadingPlay; b.classList.toggle('on', on); b.classList.toggle('ld', ld); b.querySelector('i').innerHTML = on ? MV_IC.pause : MV_IC.play; b.setAttribute('aria-label', on ? 'Parar' : 'Oír un trozo'); }
  const p = $('seMuPlay'); if (p) { const on = MV.playing === '@clip'; p.innerHTML = on ? MV_IC.pause : MV_IC.play; p.setAttribute('aria-label', on ? 'Parar' : 'Oír la canción desde ese segundo'); }
}
async function mvPlayBlob(key, blob, from) {
  try { prevAudio.pause(); } catch {} if (!vid.paused) vid.pause();
  if (mvAudUrl) { try { URL.revokeObjectURL(mvAudUrl); } catch {} } mvAudUrl = URL.createObjectURL(blob); mvAud.src = mvAudUrl;
  if (from > 0) { await new Promise(r => { mvAud.onloadedmetadata = r; mvAud.onerror = r; setTimeout(r, 3000); }); try { mvAud.currentTime = from; } catch {} }
  MV.playing = key; MV.loadingPlay = ''; mvPaintPlay();
  try { await mvAud.play(); } catch (e) { if (MV.playing === key) { MV.playing = ''; mvPaintPlay(); } throw e; }
}
// la canción de una fila: primero directa de TikTok (al instante); si TikTok no deja, se baja (app o grabador) y se oye igual
async function mvPlay(x) {
  const key = mvLibId(x);
  if (MV.playing === key || MV.loadingPlay === key) { mvStop(); return; }
  mvStop(); MV.loadingPlay = key; mvPaintPlay();
  const lib = music.lib.find(m => m.id === key), got = MV.blobs.get(x.id);
  try {
    if (lib || got) { await mvPlayBlob(key, (lib || got).blob, 0); return; }
    if (x.audio) {
      try {
        try { prevAudio.pause(); } catch {} if (!vid.paused) vid.pause();
        mvAud.src = x.audio; await Promise.race([mvAud.play(), new Promise((_, rej) => setTimeout(() => rej(new Error('tarda')), 7000))]);
        if (MV.loadingPlay !== key) { mvAud.pause(); return; }
        MV.playing = key; MV.loadingPlay = ''; mvPaintPlay(); return;
      } catch (e) { if (MV.loadingPlay !== key) return; }
    }
    const a = await mvAudioBlob(x); if (MV.loadingPlay !== key) return;
    await mvPlayBlob(key, a.blob, 0);
  } catch (e) {
    if (MV.loadingPlay === key || MV.playing === key) { MV.loadingPlay = ''; MV.playing = ''; mvPaintPlay(); toastLong('No he podido reproducirla: ' + String(e.message || e).replace(/\.$/, '') + '.', 6000); mvPaint(); }
  }
}

/* ---- guardarla en «Tu música» y usarla ---- */
async function mvSave(x, say) {
  const id = mvLibId(x); let it = music.lib.find(m => m.id === id); if (it) return it;
  const a = await mvAudioBlob(x, say);
  it = { id, name: x.artist ? `${x.title} · ${x.artist}` : String(x.title || 'Canción'), title: x.title || '', artist: x.artist || '', cover: x.cover || '', link: x.link || '', src: x.src || 'tiktok', ext: a.ext || 'mp3', via: a.via || '', start: 0, at: Date.now(), blob: a.blob };
  try { await db.put(it); } catch (e) { console.warn('música: no se pudo guardar en la biblioteca', e); }
  if (!music.lib.some(m => m.id === id)) music.lib.push(it);
  music.lib.sort((p, q) => p.name.localeCompare(q.name, 'es')); renderLib();
  return it;
}
// poner una canción de «Tu música» en el clip abierto
async function mvApply(it) {
  mvStop();
  await selectMusic(it); music.keep = true;
  setRange('mStart', Math.min(+it.start || 0, Math.max(0, (music.cur.dur || 0) - 1))); setRange('mVol', Math.min(100, Math.max(0, +(ezPref('muVol') ?? 30) || 0)));
  if (ezPref('mvNext') === it.id) ezPref('mvNext', '');
  try { pushHistory(); } catch {} seMuPaint();
}
// «Usar en mi clip»: con el panel del clip abierto (ventana de elegir música) se pone al momento; desde la sección, queda para el próximo clip
async function mvUse(x, pick) {
  const k = mvLibId(x); if (MV.jobs.has(k)) return;
  MV.errs.delete(k); MV.jobs.set(k, 'Preparando…'); mvPaint();
  const say = m => { if (!MV.jobs.has(k)) return; MV.jobs.set(k, m); for (const e of document.querySelectorAll('.mv-r')) if (e.dataset.id === k) { const s = e.querySelector('.mv-job'); if (s) s.textContent = m; } };
  try {
    const it = await mvSave(x, say);
    MV.jobs.delete(k);
    if (it.via === 'video') toastLong('Ojo: he bajado el sonido de un vídeo que usa esta canción, así que puede llevar voces de ese vídeo. Escúchala antes de exportar.', 9000);
    if (pick && loaded) { await mvApply(it); if (typeof pick === 'function') pick(); if (it.via !== 'video') toast('Música puesta en el clip'); }
    else { ezPref('mvNext', it.id); if (it.via !== 'video') toastLong(`«${it.title || it.name}» está en Tu música y se pondrá sola en el próximo clip que abras.`, 6000); }
  } catch (e) { console.warn('música: usar', e); MV.jobs.delete(k); MV.errs.set(k, String(e.message || e)); }
  mvPaint();
}
// al abrir un clip en el panel: si elegiste una canción para «el próximo clip», se pone ahora
async function mvOnClip(fresh) {
  try {
    const id = mvNextId();
    if (fresh && id && loaded) { const it = music.lib.find(m => m.id === id); ezPref('mvNext', ''); if (it) { await mvApply(it); toast('Música puesta: ' + (it.title || it.name)); } }
    else if (!fresh) music.keep = !!music.cur;
  } catch (e) { console.warn('música: al abrir el clip', e); }
  seMuPaint();
}

/* ---- pintar ---- */
// la gráfica pequeña: cuánto se ha usado la canción estos días
const mvSpark = t => { if (!t || t.length < 3) return ''; const mx = Math.max(...t), mn = Math.min(...t), r = mx - mn || 1; const pts = t.map((v, i) => (i / (t.length - 1) * 58 + 1).toFixed(1) + ',' + (17 - (v - mn) / r * 15).toFixed(1)).join(' '); return `<svg class="mv-sp" viewBox="0 0 60 18" aria-hidden="true"><polyline points="${pts}"/></svg>`; };
const mvMovTxt = x => x.mov === 'nuevo' ? 'Nueva en la lista' : x.mov === 'sube' ? 'Sube' + (x.diff ? ' ' + x.diff + (x.diff === 1 ? ' puesto' : ' puestos') : '') : x.mov === 'baja' ? 'Baja' + (x.diff ? ' ' + x.diff + (x.diff === 1 ? ' puesto' : ' puestos') : '') : x.mov === 'igual' ? 'Igual que antes' : '';
function mvRow(x, o) {
  const k = mvLibId(x), r = document.createElement('div'); r.className = 'mv-r' + (o.rank ? '' : ' sin'); r.dataset.id = k; r.setAttribute('role', 'listitem');
  const inLib = music.lib.some(m => m.id === k), job = MV.jobs.get(k), err = MV.errs.get(k), cur = music.cur && music.cur.id === k, next = mvNextId() === k;
  const mov = x.mov === 'nuevo' ? '<span class="mv-mv nuevo">Nueva</span>' : x.mov === 'sube' ? `<span class="mv-mv sube">${MV_IC.up}${x.diff || ''}</span>` : x.mov === 'baja' ? `<span class="mv-mv baja">${MV_IC.down}${x.diff || ''}</span>` : x.mov === 'igual' ? '<span class="mv-mv igual">=</span>' : '<span class="mv-mv"></span>';
  r.innerHTML = (o.rank ? `<span class="mv-n"></span>${mov}` : '') + `<button type="button" class="mv-cv"><span class="mv-ph">${MV_IC.note}</span><i>${MV_IC.play}</i></button><div class="mv-tx"><b></b><em></em></div><span class="mv-us"></span>${o.rank ? mvSpark(x.trend) : ''}<div class="mv-bt"></div>`;
  if (o.rank) { r.querySelector('.mv-n').textContent = x.rank; const m = r.querySelector('.mv-mv'); m.title = mvMovTxt(x); if (mvMovTxt(x)) m.setAttribute('aria-label', mvMovTxt(x)); }
  const cv = r.querySelector('.mv-cv'); cv.dataset.id = k; cv.setAttribute('aria-label', 'Oír un trozo'); cv.onclick = () => mvPlay(x);
  if (x.cover) { const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.onload = () => cv.prepend(im); im.src = x.cover; }
  r.querySelector('.mv-tx b').textContent = x.title || '(sin título)'; r.querySelector('.mv-tx b').title = x.title || '';
  r.querySelector('.mv-tx em').textContent = (x.artist || (x.original ? 'Sonido original' : '')) + (x.src === 'youtube' ? (x.artist ? ' · ' : '') + 'YouTube' : '');
  const us = [];
  if (x.cat) {   // de tu Catálogo: en cuántos vídeos de tus cuentas suena, sus visitas sumadas y en qué cuentas
    r.querySelector('.mv-tx em').textContent = [x.original ? 'Sonido original' : '', x.artist, x.accs.slice(0, 3).join(', ') + (x.accs.length > 3 ? ' y ' + (x.accs.length - 3) + ' más' : '')].filter(Boolean).join(' · ');
    r.querySelector('.mv-tx em').title = 'Cuentas de tu Catálogo que la usan: ' + x.accs.join(', ');
    us.push(x.n === 1 ? 'en 1 vídeo' : `en ${x.n} vídeos`, ctFmt(x.views) + ' visitas');
    if (x.nueva) { const nv = document.createElement('span'); nv.className = 'mv-mv nuevo'; nv.textContent = 'Nueva'; nv.title = 'Vista por primera vez ' + mvWhen(x.first); r.querySelector('.mv-us').before(nv); r.classList.add('nv'); }
  }
  else if (x.usos) us.push(ctFmt(x.usos) + ' vídeos');
  else if (x.n) us.push(x.n === 1 ? 'en 1 vídeo de la búsqueda' : `en ${x.n} vídeos de la búsqueda`);
  if (x.dur && (o.dur || x.src === 'youtube')) us.push(mmss(x.dur));
  r.querySelector('.mv-us').textContent = us.join(' · ');
  const bt = r.querySelector('.mv-bt'), btn = (cls, txt, fn, title) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = txt; b.onclick = fn; if (title) b.title = title; bt.append(b); return b; };
  if (job) { const s = document.createElement('span'); s.className = 'mv-job'; s.setAttribute('role', 'status'); s.textContent = job; bt.append(s); }
  else {
    if (err) { const s = document.createElement('span'); s.className = 'mv-err'; s.setAttribute('role', 'alert'); s.textContent = err; bt.append(s); }
    if (cur && o.pick) btn('mv-use on', 'En este clip', () => {}).disabled = true;
    else if (next && !o.pick) btn('mv-use on', 'En tu próximo clip', () => { ezPref('mvNext', ''); mvPaint(); }, 'Se pondrá sola en el próximo clip que abras. Pulsa para quitarla.');
    else btn('primary mv-use', err ? 'Reintentar' : o.pick ? 'Usar' : 'Usar en mi clip', () => mvUse(x, o.pick), inLib ? 'Ya la tienes en Tu música' : 'Baja la canción, la guarda en Tu música y la pone en el clip');
    if (o.lib) { const d = btn('mv-del', '', async () => { if (!(await askOk(`¿Quitar «${x.title || x.name}» de Tu música?`, { ok: 'Quitar' }))) return; music.lib = music.lib.filter(m => m.id !== k); try { await db.del(k); } catch {} if (music.cur && music.cur.id === k) removeMusic(); if (mvNextId() === k) ezPref('mvNext', ''); renderLib(); }, 'Quitar de Tu música'); d.innerHTML = TRASH; d.setAttribute('aria-label', 'Quitar de Tu música'); }
    else if (x.cat) { if (/^\d+$/.test(x.id) && !o.pick) btn('mv-see', 'Ver en TikTok', () => window.open(x.link, '_blank', 'noopener'), 'La ficha de este sonido en TikTok'); btn('mv-see', 'Ver un vídeo', () => window.open(x.vid, '_blank', 'noopener'), 'Abre en TikTok el vídeo más visto de tu Catálogo que usa este sonido'); }
    else if (x.link) btn('mv-see', x.src === 'youtube' ? 'Ver' : 'Ver en TikTok', () => window.open(x.link, '_blank', 'noopener'));
  }
  return r;
}
function mvPaintHost(h) {
  const o = h._mv, c = mvPais(), p = mvPer(), L = MV.lists[mvKey(c, p)];
  const tabs = h.querySelector('.mv-tabs');
  const nCat = Object.keys(MC.songs).length;
  tabs.innerHTML = [['cat', 'De tu Catálogo' + (nCat ? ' · ' + nCat : '')], ['top', 'En tendencia'], ...(MV.res ? [['buscar', 'Búsqueda']] : []), ['lib', 'Tu música' + (music.lib.length ? ' · ' + music.lib.length : '')]].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${MV.tab === v}" class="${MV.tab === v ? 'on' : ''}">${l}</button>`).join('');
  for (const [cls, list, cur] of [['.mv-pais', MV_PAISES, c], ['.mv-per', MV_PER, p]]) { const g = h.querySelector(cls); g.innerHTML = list.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}" class="${v === cur ? 'on' : ''}">${l}</button>`).join(''); }
  h.querySelector('.mv-f').hidden = MV.tab !== 'top'; h.querySelector('.mv-go').disabled = MV.busy; h.querySelector('.mv-go').textContent = MV.busy ? 'Actualizando…' : 'Actualizar';
  const st = h.querySelector('.mv-st'); st.textContent = MV.st.txt; st.dataset.k = MV.st.k; st.hidden = MV.tab !== 'top';   // lo que pasa con la lista de TikTok se dice solo en su pestaña
  const cf = h.querySelector('.mv-cf'), cq = h.querySelector('.mv-cq'); cf.hidden = MV.tab !== 'cat'; if (document.activeElement !== cq && cq.value !== MV.catQ) cq.value = MV.catQ;
  h.querySelector('.mv-cgo').disabled = CT.busy; h.querySelector('.mv-cgo').textContent = CT.busy ? 'Revisando…' : 'Revisar el Catálogo';
  // lo que TikTok pide que hagas tú (verificación o iniciar sesión), con su botón
  const nd = h.querySelector('.mv-need'); nd.innerHTML = ''; nd.classList.remove('soft');
  const need = (txt, label, fn) => { const s = document.createElement('span'); s.textContent = txt; const b = document.createElement('button'); b.type = 'button'; b.className = 'primary'; b.textContent = label; b.onclick = fn; nd.append(s, b); };
  const app = mvApp();
  if (app && app.musicaShow) {
    if (MV.need === 'cc-login' && MV.tab === 'top') need(MV.ccShown ? 'TikTok ya no enseña la lista sin cuenta. Inicia sesión en la ventana que se ha abierto (cuenta de empresa de TikTok, gratis) y vuelve a pulsar Actualizar.' : 'TikTok ya no enseña la lista sin cuenta. Abre su ventana, inicia sesión (cuenta de empresa de TikTok, gratis) y vuelve a pulsar Actualizar. Cortex no ve tu contraseña.', 'Abrir la ventana de TikTok', () => { MV.ccShown = true; app.musicaShow('cc'); mvPaint(); });
    else if (MV.need === 'cc' && MV.tab === 'top') need('TikTok pide una verificación para enseñar la lista. Se abre su ventana: pásala tú, ciérrala y pulsa «Actualizar».', 'Abrir la ventana de TikTok', () => app.musicaShow('cc'));
    else if (MV.need === 'tt-captcha' && MV.tab !== 'lib') need('TikTok pide una verificación. Se abre su ventana: pásala tú, ciérrala y prueba otra vez.', 'Resolver la verificación de TikTok', () => app.musicaShow('tiktok'));
    else if (MV.need === 'tt-login' && MV.tab !== 'lib') need('Para buscar sonidos, TikTok pide iniciar sesión. Hazlo tú en su ventana (mejor con una cuenta secundaria) y ciérrala: Cortex no ve tu contraseña.', 'Iniciar sesión en TikTok', () => window.cortexApp.radarShow('https://www.tiktok.com/login'));
    else if (MV.mas && MV.tab === 'top' && L && L.items.length <= 25) nd.classList.add('soft'), need('TikTok solo enseña las primeras canciones sin iniciar sesión en su Centro Creativo.', 'Abrir el Centro Creativo', () => app.musicaShow('cc'));
  }
  nd.hidden = !nd.childElementCount;
  const info = h.querySelector('.mv-info'), box = h.querySelector('.mv-list'); box.innerHTML = '';
  const empty = t => { const e = document.createElement('p'); e.className = 'hint ct-empty'; e.textContent = t; box.append(e); };
  if (MV.tab === 'cat') {
    const all = mcList(MC, ''), list = MV.catQ ? mcList(MC, MV.catQ) : all, nn = all.filter(x => x.nueva).length, accs = new Set(all.flatMap(x => x.accs)).size;
    info.textContent = all.length ? `${MV.catQ ? list.length + ' de ' : ''}${all.length} ${all.length === 1 ? 'canción' : 'canciones'} en los vídeos de ${accs} ${accs === 1 ? 'cuenta' : 'cuentas'} de tu Catálogo${nn ? ' · ' + nn + (nn === 1 ? ' nueva' : ' nuevas') : ''} · actualizado ${mvWhen(MC.at)}${MC.viejo ? ' · ' + mvGrabWhy('viejo') + ' (el nuevo trae el audio de cada sonido)' : ''}` : '';
    if (!all.length) empty(CT.busy ? 'El Catálogo está leyendo tus cuentas…' : ctAccs().length ? 'Aún no hay canciones. Pulsa «Revisar el Catálogo»: saldrán aquí todas las canciones y sonidos que usen los vídeos de tus cuentas, sean virales o no.' : 'Aún no hay canciones. Añade tus cuentas en el Catálogo y revísalo: saldrán aquí todas las canciones y sonidos que usen sus vídeos.');
    else if (!list.length) empty(`Ninguna canción de tu Catálogo con «${MV.catQ}».`);
    else for (const x of list.slice(0, 400)) box.append(mvRow(x, { pick: o.pick, cat: true }));
  } else if (MV.tab === 'top') {
    info.textContent = L ? `${L.items.length} canciones · ${mvPaisName(c)} · últimos ${p} días · actualizado ${mvWhen(L.at)}` : '';
    if (!L || !L.items.length) empty(MV.busy ? 'Leyendo las canciones…' : MV.topWhy ? (MV.need === 'cc-login' ? MV.topWhy : 'No tengo la lista de TikTok: ' + MV.topWhy + '.') + ' Mientras tanto tienes «De tu Catálogo», el buscador y «Tu música».' : 'Aún no tengo la lista de ' + mvPaisName(c) + '. Pulsa «Actualizar».');
    else for (const x of L.items) box.append(mvRow(x, { rank: true, pick: o.pick }));
  } else if (MV.tab === 'buscar') {
    const R = MV.res || { items: [] };
    info.textContent = R.busy ? `Buscando «${R.q}»…` : `${R.items.length} ${R.items.length === 1 ? 'resultado' : 'resultados'} de «${R.q}»${R.via === 'youtube' ? ' · en YouTube' : R.via === 'tiktok' ? ' · sonidos de TikTok' : ''}${R.note ? ' · ' + R.note : ''}`;
    if (R.busy) empty('Buscando…'); else if (!R.items.length) empty(R.note || 'No he encontrado nada con ese nombre.');
    else for (const x of R.items) box.append(mvRow(x, { pick: o.pick, dur: true }));
  } else {
    info.textContent = music.lib.length ? 'Las canciones que has guardado. Están en este ordenador y se pueden usar en cualquier clip.' : '';
    if (!music.lib.length) empty('Aún no has guardado ninguna canción. Pulsa «Usar en mi clip» en una de la lista o añade las tuyas.');
    for (const m of music.lib) box.append(mvRow({ k: m.id, id: m.id, title: m.title || m.name, artist: m.artist || '', cover: m.cover || '', link: m.link || '', src: m.src || '', name: m.name }, { pick: o.pick, lib: true }));
    const add = document.createElement('label'); add.className = 'mv-add'; add.htmlFor = 'musicFiles'; add.textContent = 'Añadir canciones de tu ordenador'; add.tabIndex = 0; add.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('musicFiles').click(); } }; box.append(add);
  }
  mvPaintPlay();
}
function mvPaint() { for (const h of [...MV.hosts]) { if (!h.isConnected) { MV.hosts.delete(h); continue; } try { mvPaintHost(h); } catch (e) { console.warn('música: pintar', e); } } seMuPaint(); }
// monta la lista con su buscador y sus filtros dentro de «host» (la sección del inicio o la ventana de elegir música)
function mvMount(host, o) {
  host._mv = o || {}; host.classList.add('mv');
  host.innerHTML = `<div class="mv-top"><div class="ct-add mv-find"><input type="text" class="mv-q" placeholder="Busca una canción, un artista o un sonido de TikTok" aria-label="Buscar música" autocomplete="off" spellcheck="false"><button type="button" class="primary mv-qgo">Buscar</button></div>
    <div class="ct-ctl"><span class="xfmt mv-tabs" role="group" aria-label="Qué ver"></span><span class="mv-cf"><span class="ct-add mv-cfind"><input type="text" class="mv-cq" placeholder="Filtrar esta lista" aria-label="Filtrar las canciones de tu Catálogo" autocomplete="off" spellcheck="false"></span><button type="button" class="primary mv-cgo" title="Lee lo último de las cuentas de tu Catálogo y actualiza esta lista">Revisar el Catálogo</button></span><span class="mv-f"><span class="ct-g"><span class="ct-lb">País</span><span class="xfmt mv-pais" role="group" aria-label="País"></span></span><span class="ct-g"><span class="ct-lb">Últimos</span><span class="xfmt mv-per" role="group" aria-label="Periodo"></span></span><button type="button" class="primary mv-go">Actualizar</button></span></div></div>
    <div class="ct-st mv-st" role="status" aria-live="polite"></div><div class="mv-need" hidden></div><p class="hint mv-info"></p><div class="mv-list" role="list"></div>`;
  const q = host.querySelector('.mv-q'); if (MV.res) q.value = MV.res.q;
  q.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') mvSearch(q.value); });
  host.querySelector('.mv-qgo').onclick = () => mvSearch(q.value);
  host.querySelector('.mv-tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; MV.tab = b.dataset.v; mvStop(); mvPaint(); if (MV.tab === 'top') mvAuto(true); };
  const cq = host.querySelector('.mv-cq'); cq.value = MV.catQ;
  cq.addEventListener('keydown', e => e.stopPropagation()); cq.addEventListener('input', () => { MV.catQ = cq.value.trim().slice(0, 60); mvPaint(); });
  host.querySelector('.mv-cgo').onclick = async () => { if (CT.busy) return; if (!ctAccs().length) { toast('Añade primero tus cuentas en el Catálogo'); setHomeSec('catalogo'); return; } const pr = ctRun(false); mvPaint(); await pr; mvPaint(); const t = ($('ctSt') || {}).textContent || ''; if (($('ctSt') || { dataset: {} }).dataset.k === 'off' && t) toastLong('Catálogo: ' + t, 7000); };
  host.querySelector('.mv-pais').onclick = e => { const b = e.target.closest('button'); if (!b || MV.busy) return; ezPref('mvPais', b.dataset.v); mvSay('', ''); mvPaint(); mvAuto(true); };
  host.querySelector('.mv-per').onclick = e => { const b = e.target.closest('button'); if (!b || MV.busy) return; ezPref('mvPer', b.dataset.v); mvSay('', ''); mvPaint(); mvAuto(true); };
  host.querySelector('.mv-go').onclick = () => mvRun(false);
  MV.hosts.add(host); mvPaintHost(host);
}
// se refresca sola: al entrar si la lista tiene más de 6 h (o no hay), y cada día con Cortex abierto
async function mvAuto(entering) {
  await mvLoad(); if (MV.busy || exporting) return;
  if (entering && MV.tab !== 'top') return;   // al entrar se ve «De tu Catálogo»: la de TikTok se lee al abrir su pestaña
  const L = MV.lists[mvKey()], age = L ? Date.now() - L.at : Infinity;
  if (!entering && !L) return;   // sola, en segundo plano, solo la lista que ya usas
  if (Date.now() - (MV.failAt || 0) < (entering ? 10 * 60e3 : 3 * 3600e3)) return;   // si acaba de fallar sola, no se insiste a cada rato
  if (age > (entering ? 6 : 22) * 3600e3) { if (!entering && !mvApp() && (await mvGrab()).err) return; await mvRun(true); }
}
async function mvRender() {
  const host = $('mvHost'); if (!host) return;
  await mvLoad(); await mcLoad(); if (!host._mv) mvMount(host, {}); else mvPaintHost(host);
  mvAuto(true);
}
// ventana para elegir la música del clip abierto (desde el panel del clip)
function mvPick() {
  if ($('mvPickBk')) return;
  const prev = document.activeElement, bk = document.createElement('div'); bk.className = 'ok-bk mv-bk'; bk.id = 'mvPickBk';
  bk.innerHTML = '<div class="ok-card mv-card" role="dialog" aria-modal="true" aria-labelledby="mvPickT"><div class="mv-ch"><strong id="mvPickT">Música para tu clip</strong><button type="button" class="mv-x" aria-label="Cerrar">×</button></div><div class="mv-host"></div></div>';
  const close = () => { document.removeEventListener('keydown', key, true); mvStop(); MV.hosts.delete(host); bk.remove(); try { prev && prev.focus && prev.focus(); } catch {} seMuPaint(); };
  const key = e => { if (e.key === 'Escape' && !document.querySelector('.ok-bk:not(.mv-bk)')) { e.preventDefault(); e.stopPropagation(); close(); } };
  const host = bk.querySelector('.mv-host');
  bk.querySelector('.mv-x').onclick = close; bk.addEventListener('pointerdown', e => { if (e.target === bk) close(); });
  bk.querySelector('.mv-card').addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
  document.addEventListener('keydown', key, true); document.body.append(bk);
  // se abre en «De tu Catálogo» si ya hay canciones; si no, en la lista de TikTok que tengas guardada, o en Tu música
  Promise.all([mvLoad(), mcLoad()]).then(() => { MV.tab = Object.keys(MC.songs).length ? 'cat' : (MV.lists[mvKey()] || {}).items ? 'top' : music.lib.length ? 'lib' : 'cat'; mvMount(host, { pick: close }); host.querySelector('.mv-q').focus(); mvAuto(true); });
}

/* ---- la música en el panel del clip: canción, desde qué segundo y volumen ---- */
function seMuPaint() {
  const box = $('seMus'); if (!box) return;
  const c = music.cur; $('seMu0').hidden = !!c; $('seMu1').hidden = !c;
  const nx = mvNextId(), nxIt = !c && nx ? music.lib.find(m => m.id === nx) : null;
  $('seMuNext').hidden = !nxIt; if (nxIt) $('seMuNextT').textContent = `«${nxIt.title || nxIt.name}» se pondrá en el próximo clip que abras.`;
  if (!c) return;
  $('seMuT').textContent = c.title || c.name; $('seMuA').textContent = c.artist || (c.src ? '' : 'De tu ordenador');
  const im = $('seMuCv'); if (c.cover) { if (im.dataset.src !== c.cover) { im.dataset.src = c.cover; im.hidden = true; im.onload = () => { im.hidden = false; }; im.onerror = () => { im.hidden = true; }; im.src = c.cover; } } else { im.hidden = true; im.removeAttribute('src'); im.dataset.src = ''; }
  const s = $('seMuStart'), v = $('seMuVol'), mx = Math.max(0, Math.floor((c.dur || 0) - 1));
  s.max = mx; if (document.activeElement !== s) s.value = Math.min(mx, +$('mStart').value || 0);
  $('seMuStartV').textContent = mmss(+s.value) + (c.dur ? ' de ' + mmss(c.dur) : '');
  if (document.activeElement !== v) v.value = $('mVol').value; $('seMuVolV').textContent = v.value + ' %';
  for (const r of [s, v]) r.style.setProperty('--p', (+r.max ? (+r.value / +r.max) * 100 : 0) + '%');
}
setTimeout(() => {
  if ($('seMus')) {
    $('seMuPick').onclick = () => mvPick(); $('seMuChg').onclick = () => mvPick();
    $('seMuX').onclick = () => { mvStop(); removeMusic(); try { pushHistory(); } catch {} };
    $('seMuNextX').onclick = () => { ezPref('mvNext', ''); mvPaint(); };
    const s = $('seMuStart'), v = $('seMuVol');
    s.addEventListener('input', () => { setRange('mStart', s.value); seMuPaint(); if (MV.playing === '@clip') { try { mvAud.currentTime = +s.value; } catch {} } });
    s.addEventListener('change', async () => { try { pushHistory(); } catch {} const c = music.cur, it = c && music.lib.find(m => m.id === c.id); if (it && c.src) { it.start = +s.value; try { await db.put(it); } catch {} } });   // la próxima vez esa canción empieza donde la dejaste
    v.addEventListener('input', () => { setRange('mVol', v.value); ezPref('muVol', v.value); seMuPaint(); });
    v.addEventListener('change', () => { try { pushHistory(); } catch {} });
    $('seMuPlay').onclick = async () => { if (MV.playing === '@clip') { mvStop(); return; } const c = music.cur; if (!c) return; mvStop(); try { await mvPlayBlob('@clip', c.blob, +$('mStart').value || 0); mvAud.volume = 1; } catch (e) { console.warn(e); } };
  }
  vid.addEventListener('play', mvStop);
  // cada cuarto de hora: si la lista tiene casi un día, se refresca sola (aunque no estés en la sección)
  setInterval(() => { if ($('mvHost')) mvAuto(false).catch(() => {}); }, 15 * 60 * 1000);
}, 0);
