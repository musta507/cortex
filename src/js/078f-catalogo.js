/* ---------- Catálogo: tus cuentas y los clips que les están petando ----------
   Pones las cuentas que quieres vigilar (TikTok o YouTube). Cortex (con el grabador) lee lo último que ha subido cada una
   y compara cada vídeo con lo normal de ESA cuenta: si tiene muchas más visitas de las que suele, sale aquí con su «×N».
   Desde cada clip, «Editar» lo abre en el editor. Se guarda en este ordenador; se puede revisar sola cada hora. */
const CT = { busy: false, items: [], at: 0, loaded: false, seen: [], nuevos: [] };   // seen: los que ya salieron alguna vez · nuevos: los que salieron por primera vez en la última revisión
const CT_T = [['24', '24 h', 1], ['72', '3 días', 3], ['168', '7 días', 7], ['all', 'Todo', 0]];
const ctWin = () => { const v = ezPref('ctWin'); return CT_T.some(x => x[0] === v) ? v : 'all'; };
const ctInWin = x => { const w = ctWin(); return w === 'all' || (x.ts && Date.now() / 1000 - x.ts <= +w * 3600); };
const ctAccs = () => { try { return JSON.parse(ezPref('ctAccs') || '[]').filter(Boolean); } catch { return []; } };
const ctThr = () => [2, 3, 5].includes(+ezPref('ctThr')) ? +ezPref('ctThr') : 3;
// «@usuario», «usuario», tiktok.com/@usuario, youtube.com/@canal → lo que se guarda
function ctNorm(v) {
  v = String(v || '').trim(); if (!v) return '';
  let m = /tiktok\.com\/@([\w.]{2,40})/i.exec(v); if (m) return '@' + m[1].toLowerCase();
  m = /youtube\.com\/(@[\w.-]{2,60}|channel\/UC[\w-]{20,})/i.exec(v); if (m) return 'https://www.youtube.com/' + m[1] + '/shorts';
  if (/^https?:\/\//i.test(v)) return v;
  m = /^@?([\w.]{2,40})$/.exec(v); return m ? '@' + m[1].toLowerCase() : '';
}
const ctName = a => a.startsWith('@') ? a : (/youtube\.com\/(@[\w.-]+)/i.exec(a) || [, a])[1];
const ctAccOf = x => { const u = String(x.url || ''), a = String(x.acc || '');
  let m = /tiktok\.com\/@([\w.]+)/i.exec(u); if (m) return '@' + m[1].toLowerCase();
  m = /youtube\.com\/(@[\w.-]+)/i.exec(a); if (m) return m[1].toLowerCase();
  return a ? '@' + a.replace(/^@/, '').toLowerCase() : '?'; };
const ctMed = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
// lo normal de cada cuenta: la mediana de las visitas de sus vídeos con al menos un día (los de hoy aún están subiendo);
// si tiene pocos, la de todos. Cada vídeo: visitas ÷ lo normal (sin contarse a sí mismo).
function ctScore(items) {
  const now = Date.now() / 1000, by = new Map();
  for (const x of items) { const k = ctAccOf(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const out = [];
  for (const [acc, arr] of by) {
    for (const x of arr) {
      const others = arr.filter(y => y !== x), old = others.filter(y => y.ts && now - y.ts > 86400);
      const base = ctMed((old.length >= 4 ? old : others).map(y => +y.views || 0));
      out.push({ ...x, acc, base, x: base > 0 ? (+x.views || 0) / base : 0, n: arr.length });
    }
  }
  return out;
}
// los que van por encima de lo normal (con el umbral elegido)
const ctHot = () => ctScore(CT.items).filter(x => x.x >= ctThr() && (+x.views || 0) >= 1000 && x.n >= 4);
function ctFmt(n) { n = +n || 0; return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : String(n); }
function ctAge(ts) { const h = (Date.now() / 1000 - (+ts || 0)) / 3600; return !ts ? '' : h < 1 ? 'hace menos de 1 h' : h < 24 ? 'hace ' + Math.round(h) + ' h' : 'hace ' + Math.round(h / 24) + ' d'; }
function ctSay(t, kind) { const s = $('ctSt'); if (!s) return; s.textContent = t || ''; s.dataset.k = kind || ''; }
async function ctLoad() { if (CT.loaded) return; CT.loaded = true; try { const o = await kv.get('catalogo'); if (o && Array.isArray(o.items)) { CT.items = o.items; CT.at = o.at || 0; CT.seen = o.seen || []; CT.nuevos = o.nuevos || []; } } catch {} }
function ctAccsRender() {
  const box = $('ctAccs'); if (!box) return; box.innerHTML = '';
  const accs = ctAccs();
  if (!accs.length) { box.innerHTML = '<span class="hint">Aún no hay cuentas. Añade las cuentas de clippers o de streamers que quieras vigilar.</span>'; return; }
  for (const a of accs) {
    const c = document.createElement('span'); c.className = 'ct-acc';
    c.innerHTML = '<b></b><button type="button" aria-label="Quitar">×</button>'; c.querySelector('b').textContent = ctName(a);
    c.querySelector('button').onclick = () => { ezPref('ctAccs', JSON.stringify(ctAccs().filter(x => x !== a))); ctAccsRender(); ctListRender(); };
    box.append(c);
  }
}
function ctListRender() {
  const box = $('ctList'); if (!box) return; box.innerHTML = '';
  const accs = new Set(ctAccs().map(a => ctName(a).toLowerCase())), thr = ctThr();
  const nw = new Set(CT.nuevos);
  const hot = ctHot().filter(x => accs.has(String(x.acc).toLowerCase()) && ctInWin(x)).sort((a, b) => (nw.has(b.url) - nw.has(a.url)) || b.x - a.x);   // los nuevos primero
  if (!CT.items.length) { box.innerHTML = '<p class="hint ct-empty">Pulsa «Revisar ahora» para leer lo último de tus cuentas.</p>'; return; }
  if (!hot.length) { box.innerHTML = `<p class="hint ct-empty">Ningún clip de tus cuentas ${ctWin() === 'all' ? '' : 'subido en ' + (ctWin() === '24' ? 'las últimas 24 h ' : 'los últimos ' + CT_T.find(x => x[0] === ctWin())[2] + ' días ')}está por encima de ×${thr} de lo normal.</p>`; return; }
  for (const x of hot.slice(0, 60)) {
    const c = document.createElement('article'); c.className = 'ct-c';
    if (nw.has(x.url)) c.classList.add('nuevo');
    c.innerHTML = `<div class="ct-th">${x.thumb ? '<img alt="" loading="lazy" referrerpolicy="no-referrer">' : ''}${nw.has(x.url) ? '<span class="ct-new">Nuevo</span>' : ''}<span class="ct-x">×${x.x >= 10 ? Math.round(x.x) : x.x.toFixed(1).replace('.', ',')}</span>${x.dur ? `<span class="ct-d">${Math.round(x.dur)} s</span>` : ''}</div>
      <div class="ct-b"><span class="ct-acc2"></span><span class="ct-v"><b>${ctFmt(x.views)}</b> visitas · lo normal ${ctFmt(x.base)}</span><span class="ct-ds"></span><span class="ct-ag">${ctAge(x.ts)}</span>
      <div class="ct-bt"><button class="primary ct-ed">Editar</button><button class="ct-see">Ver</button></div></div>`;
    if (x.thumb) c.querySelector('img').src = x.thumb;
    c.querySelector('.ct-acc2').textContent = x.acc; c.querySelector('.ct-ds').textContent = String(x.desc || '').slice(0, 110);
    c.querySelector('.ct-ed').onclick = () => ctEdit(x); c.querySelector('.ct-see').onclick = () => window.open(x.url, '_blank', 'noopener');
    box.append(c);
  }
}
// «Editar»: se abre en el editor como si pegaras el enlace en el Inicio
async function ctEdit(x) { if (!x || !x.url) return; await newClip(); $('ezLinkUrl').value = x.url; $('ezLinkGo').click(); }
async function ctRun(auto) {
  if (CT.busy) return; const accs = ctAccs(); if (!accs.length) { if (!auto) { ctSay('Añade al menos una cuenta', 'off'); $('ctIn').focus(); } return; }
  CT.busy = true; $('ctGo').disabled = true; ctSay('Leyendo lo último de ' + accs.length + (accs.length === 1 ? ' cuenta…' : ' cuentas…'), 'busy');
  try {
    const r = await dlAsk({ kind: 'perfil', accounts: accs.map(a => a.startsWith('@') ? a.slice(1) : a), max: 30 }, 420000, m => ctSay(m, 'busy'));
    if (r.err) { ctSay(r.err === 'grab' ? 'Abre el grabador de Cortex para revisar las cuentas' : r.err === 'dir' ? 'Elige la carpeta del grabador en Ajustes → Directo' : 'No ha ido. Prueba otra vez en un rato', 'off'); return; }
    const got = (r.items || []).map(x => ({ id: String(x.id), url: x.url, acc: x.acc, desc: x.desc, ts: +x.ts || 0, views: +x.views || 0, likes: +x.likes || 0, dur: x.dur, thumb: x.thumb || '' })).filter(x => x.url);
    // se juntan con lo anterior (las visitas se actualizan); se guarda lo de las últimas 3 semanas
    const prevAt = CT.at; const m = new Map(CT.items.map(x => [x.url, x])); for (const x of got) m.set(x.url, { ...(m.get(x.url) || {}), ...x });
    const cut = Date.now() / 1000 - 21 * 86400; CT.items = [...m.values()].filter(x => !x.ts || x.ts > cut).slice(-3000); CT.at = Date.now();
    // nuevos: los que ahora pasan de lo normal y nunca habían salido (la primera revisión no marca nada: todo sería «nuevo»)
    const first = !CT.seen.length && !prevAt, seen = new Set(CT.seen), hotNow = ctHot();
    CT.nuevos = first ? [] : hotNow.filter(x => !seen.has(x.url)).map(x => x.url);
    for (const x of hotNow) seen.add(x.url); CT.seen = [...seen].slice(-5000);
    try { await kv.set('catalogo', { at: CT.at, items: CT.items, seen: CT.seen, nuevos: CT.nuevos }); } catch {}
    const n = hotNow.length, nn = CT.nuevos.length;
    ctSay(`${got.length} vídeos leídos · ${n ? n + (n === 1 ? ' clip por encima de lo normal' : ' clips por encima de lo normal') : 'ninguno por encima de lo normal'}${nn ? ' · ' + nn + (nn === 1 ? ' nuevo' : ' nuevos') : prevAt ? ' · nada nuevo' : ''} · ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`, 'ok');
    if (auto && nn) toast('Catálogo: ' + nn + (nn === 1 ? ' clip nuevo está petando' : ' clips nuevos están petando'));
    ctListRender();
  } catch (e) { console.warn('catálogo', e); ctSay('No ha ido. Prueba otra vez en un rato', 'off'); }
  finally { CT.busy = false; $('ctGo').disabled = false; }
}
async function ctRender() {
  await ctLoad(); ctAccsRender(); ctListRender();
  const t = $('ctThr'); if (t && !t.childElementCount) {
    t.innerHTML = [2, 3, 5].map(v => `<button type="button" data-v="${v}">×${v}</button>`).join('');
    t.onclick = e => { const b = e.target.closest('button'); if (!b) return; ezPref('ctThr', b.dataset.v); ctRender(); };
  }
  if (t) for (const b of t.querySelectorAll('button')) { const on = +b.dataset.v === ctThr(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  const w = $('ctWin'); if (w && !w.childElementCount) { w.innerHTML = CT_T.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join(''); w.onclick = e => { const b = e.target.closest('button'); if (!b) return; ezPref('ctWin', b.dataset.v); ctRender(); }; }
  if (w) for (const b of w.querySelectorAll('button')) { const on = b.dataset.v === ctWin(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  $('ctAuto').checked = ezPref('ctAuto') === '1';
  if (!$('ctSt').textContent && CT.at) ctSay('Última revisión: ' + new Date(CT.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), 'ok');
}
setTimeout(() => {
  if (!$('ctAdd')) return;
  const add = () => { const a = ctNorm($('ctIn').value); if (!a) { toast('Pon una cuenta: @usuario o el enlace del perfil'); return; }
    const L = ctAccs(); if (!L.includes(a)) { L.push(a); ezPref('ctAccs', JSON.stringify(L.slice(0, 60))); } $('ctIn').value = ''; ctAccsRender(); ctListRender(); };
  $('ctAdd').onclick = add; $('ctIn').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') add(); };
  $('ctGo').onclick = () => ctRun(false);
  $('ctAuto').onchange = () => ezPref('ctAuto', $('ctAuto').checked ? '1' : '0');
  // revisión sola: cada hora, si está encendida (aunque no estés en el Catálogo)
  setInterval(async () => { if (ezPref('ctAuto') !== '1' || CT.busy || exporting) return; await ctLoad(); if (Date.now() - CT.at > 55 * 60 * 1000) ctRun(true); }, 5 * 60 * 1000);
}, 0);
