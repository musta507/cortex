/* ---------- plantillas de Cortex (incluidas de serie) ---------- */
const PRESETS = [
  { name: 'Título y subtítulos', desc: 'Clip horizontal centrado, título arriba y subtítulos',
    s: { titleStyle: 'plain', layoutMode: 'single', c: { titleY: '-1', titleUpper: false, titleFont: 'Inter|700', titleSize: '54', titleColor: '#ffffff',
      subFont: 'Montserrat|900', subSize: '72', subColor: '#ffffff', upper: false, hl: false, pop: true, strokeOn: false, shOp: '85', shBlur: '18', subY: '60', bg: 'black', zoom: '130', wpc: '3' } }, noHL: true },
  { name: 'Pantalla dividida', desc: 'Vídeo arriba, imagen abajo y título en caja',
    s: { titleStyle: 'box', boxMode: 'single', layoutMode: 'split', imgPos: 'bottom', c: { titleY: '-1', titleUpper: false, ratio: '55', zoom: '100', titleFont: 'Inter|700', titleSize: '48',
      boxColor: '#ffffff', boxText: '#111111', titleHl: '#ff1f1f', subFont: 'Montserrat|900', subSize: '70', upper: false, subY: '60', wpc: '3' } } },
  { name: 'Podcast', desc: 'Pantalla completa, título en caja abajo y subtítulos pequeños',
    fill: true,
    s: { titleStyle: 'box', boxMode: 'single', layoutMode: 'single', c: { titleY: '64', titleUpper: true, titleFont: 'Montserrat|800', titleSize: '58', titleLH: '112',
      boxR: '18', boxPX: '28', boxPY: '14', boxColor: '#ffffff', boxText: '#111111', titleHl: '#ff1f1f',
      subFont: 'Inter|800', subSize: '50', subColor: '#ffffff', upper: false, hl: false, pop: true, strokeOn: false, shOp: '80', shBlur: '18', subY: '56', wpc: '1', bg: 'black' } } },
  { name: 'Reacción', desc: 'Cámara del streamer arriba y lo que ve abajo',
    s: { titleStyle: 'box', boxMode: 'single', layoutMode: 'react', c: { titleY: '-1', titleUpper: true, ratio: '42', zoom: '100', titleFont: 'Montserrat|800', titleSize: '52', titleLH: '112',
      boxR: '18', boxPX: '28', boxPY: '14', boxColor: '#ffffff', boxText: '#111111', titleHl: '#ff1f1f',
      subFont: 'Inter|800', subSize: '56', subColor: '#ffffff', upper: false, subY: '75', wpc: '2' },
      crops: { cam: { x: 0.74, y: 0.66, w: 0.26, h: 0.34 }, content: { x: 0.05, y: 0.05, w: 0.68, h: 0.9 } } } },
  { name: 'Dos personas', desc: 'Dos personas del set: una arriba y otra abajo, título en medio',
    s: { titleStyle: 'box', boxMode: 'single', layoutMode: 'react', c: { duo: true, titleY: '-1', titleUpper: false, ratio: '50', zoom: '100', titleFont: 'Inter|700', titleSize: '50', titleLH: '112',
      boxR: '18', boxPX: '28', boxPY: '14', boxColor: '#ffffff', boxText: '#111111', titleHl: '#ff1f1f',
      subFont: 'Inter|800', subSize: '56', subColor: '#ffffff', upper: false, subY: '75', wpc: '2' },
      crops: { cam: { x: 0.05, y: 0.1, w: 0.42, h: 0.8 }, content: { x: 0.53, y: 0.1, w: 0.42, h: 0.8 }, fit: 'cover' } } },
  { name: 'Llamada', desc: 'Llamada de Discord: de 2 a 5 personas, una debajo de otra, título entre la primera y la segunda',
    s: { titleStyle: 'box', boxMode: 'single', layoutMode: 'react', c: { duo: true, call: true, titleY: '-1', titleUpper: false, ratio: '50', zoom: '100', titleFont: 'Inter|700', titleSize: '50', titleLH: '112',
      boxR: '18', boxPX: '28', boxPY: '14', boxColor: '#ffffff', boxText: '#111111', titleHl: '#ff1f1f',
      subFont: 'Inter|800', subSize: '56', subColor: '#ffffff', upper: false, subY: '75', wpc: '2' },
      crops: { cam: { x: 0.02, y: 0.05, w: 0.47, h: 0.45 }, content: { x: 0.51, y: 0.05, w: 0.47, h: 0.45 }, fit: 'cover' } } },
  { name: 'Varias cámaras', desc: 'Varias cámaras reaccionando a lo mismo: lo que ven en grande y las cámaras pequeñas debajo (o arriba, o en una tira)',
    s: { titleStyle: 'box', boxMode: 'single', layoutMode: 'react', c: { duo: true, call: true, multi: true, mcLay: 'A', titleY: '-1', titleUpper: false, ratio: '58', zoom: '100', titleFont: 'Inter|700', titleSize: '50', titleLH: '112',
      boxR: '18', boxPX: '28', boxPY: '14', boxColor: '#ffffff', boxText: '#111111', titleHl: '#ff1f1f',
      subFont: 'Inter|800', subSize: '56', subColor: '#ffffff', upper: false, subY: '75', wpc: '2' },
      crops: { n: 3, cam: { x: 0.25, y: 0.8, w: 0.12, h: 0.2 }, more: [{ x: 0.44, y: 0.8, w: 0.12, h: 0.2 }, { x: 0.63, y: 0.8, w: 0.12, h: 0.2 }], content: { x: 0, y: 0, w: 1, h: 0.78 }, fit: 'cover' } } },
];
let BASE_STYLE = null;
let presetOverrides = {}, presetDefault = null, activePreset = null, presetHidden = [];
// formatos que este creador ha quitado: la IA nunca los usa (se usa el siguiente que sí tiene)
function fixFmt(fmt) {
  const ok = f => AG_FORMATS[f] && !presetHidden.includes(AG_FORMATS[f].preset);
  if (ok(fmt)) return fmt;
  return ['podcast', 'horizontal', 'reaccion', 'dividida', 'duo', 'llamada', 'horizontal_cam'].find(ok) || fmt;
}
function effectivePreset(p) {
  const m0 = effectivePreset0(p), ov = presetOverrides[p.name];
  if (m0.c && (!ov || !ov.c || ov.c.titleAutoHL == null)) m0.c.titleAutoHL = false;   // por defecto sin palabras en rojo (se activa en la plantilla)   // sin ajustar: lo que trae el formato
  return m0;
}
const autoHLOn = () => $('titleAutoHL').checked;
function effectivePreset0(p) {
  if (presetOverrides[p.name]) return JSON.parse(JSON.stringify(presetOverrides[p.name]));
  const base = JSON.parse(JSON.stringify(BASE_STYLE));
  const m = { ...base, ...p.s, c: { ...base.c, ...p.s.c } };
  m.pos = { tx: 0, ty: 0, sx: 0 }; m.imgOff = { x: 0, y: 0 };
  if (!m.crops) m.crops = JSON.parse(JSON.stringify(DEFAULT_CROPS));
  return m;
}
function cleanForPreset(st) {
  const m = JSON.parse(JSON.stringify(st));
  delete m.fixed; delete m.logo;   // (lo del panel se guarda aparte y se aplica después)
  delete m.music; delete m.logoPos; delete m.c.logoSize; delete m.c.logoOp; delete m.c.quality; delete m.c.fps;
  return m;
}
async function applyPreset(p) {
  const m = cleanForPreset(effectivePreset(p));
  await applyStyle(m);
  const ov = presetOverrides[p.name], fixed = !!(ov && ov.fixed);   // «fixed»: guardada desde el panel con todo colocado (vídeo, cámara y logo)
  if (p.fill && layoutMode === 'single' && !ov) setRange('zoom', fillZoom());
  if (layoutMode === 'react' && !fixed) { camDetectedFor = null; autoDetectCam(false); }
  if (fixed && ov.logo && !trk.logo.lock) { const g = ov.logo; logoPos.x = g.x; logoPos.y = g.y; $('logoSize').value = g.size; $('logoOp').value = g.op; $('logoRot').value = g.rot || 0; try { ['logoSize', 'logoOp'].forEach(id => $(id).dispatchEvent(new Event('input'))); } catch {} }
  activePreset = p.name; renderPresets(); try { stTplUI(); } catch {}
  if (!autoHLOn()) { titleHL.clear(); renderChips(); }   // esta plantilla va sin palabras destacadas
  if (loaded && titleIsDefault()) aiTitle(true);   // título automático con IA
  if (loaded && p.name === 'Podcast') faceTrack(true); else if (clipMeta.track) clipMeta.track.on = false;
  setStatus($('tplStatus'), `Plantilla «${p.name}» aplicada.` + (layoutMode === 'split' && !img ? ' Sube la imagen en Diseño.' : ''), 'ok');
  setTimeout(pushHistory, 10);
}
async function savePresetStore() {
  return saveTypeStore();   // cada tipo de proyecto guarda sus propias plantillas
}
// miniatura de un formato: bloques de color con degradado y un icono grande (persona, vídeo o «IMAGEN»), barra de título y rayitas de subtítulos
const PMX_IC = {
  per: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="22" r="12" fill="#fff"/><path d="M8 60c0-14 10.7-24 24-24s24 10 24 24z" fill="#fff"/></svg>',
  play: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="12" width="56" height="40" rx="10" fill="#fff"/><path d="M27 23v18l15-9z" fill="#5B4BFF"/></svg>',
  pic: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="10" width="52" height="44" rx="9" fill="none" stroke="#fff" stroke-width="5"/><circle cx="22" cy="25" r="5" fill="#fff"/><path d="M10 50l15-15 10 10 8-8 15 13z" fill="#fff"/></svg>'
};
const fmtLbl = n => n === 'Podcast' ? 'Primer plano' : n === 'Título y subtítulos' ? 'Horizontal' : n;
function mockFrom(st, isDefault, kind) {
  const c = st.c || {}, lay = st.layoutMode, k = String(kind || '');
  const pm = document.createElement('span'); pm.className = 'pm pmx';
  const zone = (top, h, g, html, cls) => { const z = document.createElement('span'); z.className = 'pmx-z ' + g + (cls ? ' ' + cls : ''); z.style.top = top + '%'; z.style.height = h + '%'; z.innerHTML = html; pm.append(z); };
  const imgLbl = PMX_IC.pic + '<b>Imagen</b>';
  let ty, sy;
  if (lay === 'split') {
    const r = Math.max(25, Math.min(75, +c.ratio || 55)), imgTop = st.imgPos === 'top';
    if (imgTop) { zone(0, 100 - r, 'pmx-pink', imgLbl, 'lbl'); zone(100 - r, r, 'pmx-blue', PMX_IC.per, 'pb'); }
    else { zone(0, r, 'pmx-blue', PMX_IC.per, 'pb'); zone(r, 100 - r, 'pmx-pink', imgLbl, 'lbl'); }
    ty = imgTop ? 100 - r : r; sy = imgTop ? 100 - r - 8 : r + 8;
  } else if (lay === 'react') {
    const r = Math.max(25, Math.min(75, +c.ratio || 42));
    const isMc = c.multi === true || c.multi === 'true' || k === 'varias' || k === 'Varias cámaras';
    if (isMc) { const top = c.mcLay === 'C'; zone(top ? 30 : 0, 70, 'pmx-violet', PMX_IC.play); const g = ['pmx-blue', 'pmx-amber', 'pmx-teal']; for (let i = 0; i < 3; i++) { zone(top ? 0 : 70, 30, g[i], PMX_IC.per, 'pb'); const z = pm.lastChild; z.style.left = (i * 100 / 3) + '%'; z.style.width = (100 / 3) + '%'; } }
    else if (c.call === true || c.call === 'true' || k === 'llamada' || k === 'Llamada') { const g3 = ['pmx-blue', 'pmx-amber', 'pmx-teal']; for (let i = 0; i < 3; i++) zone(i * 100 / 3, 100 / 3, g3[i], PMX_IC.per, 'pb'); }
    else if (c.duo || k === 'duo' || k === 'Dos personas') { zone(0, r, 'pmx-teal', PMX_IC.per, 'pb'); zone(r, 100 - r, 'pmx-amber', PMX_IC.per, 'pb'); }
    else { zone(0, r, 'pmx-amber', PMX_IC.per, 'pb'); zone(r, 100 - r, 'pmx-violet', PMX_IC.play); }
    const isCall = !isMc && (c.call === true || c.call === 'true' || k === 'llamada' || k === 'Llamada');
    ty = isMc ? (c.mcLay === 'C' ? 30 : 70) : isCall ? 100 / 3 : r; sy = isCall ? 100 / 3 + 7 : (c.duo || k === 'duo' || k === 'Dos personas') ? r + 8 : 91;
  } else {
    const close = k === 'podcast' || k === 'Podcast' || +c.zoom >= 250;
    if (close) { zone(0, 100, 'pmx-teal', PMX_IC.per, 'close'); ty = 26; sy = 35; }
    else {
      const big = +c.zoom >= 150, top = big ? 20 : 26, h = big ? 60 : 48;
      zone(0, 100, 'pmx-dark', ''); zone(top, h, k === 'horizontal_cam' ? 'pmx-teal' : 'pmx-blue', PMX_IC.per, 'pb zm');
      ty = top; sy = +c.titleY >= 0 ? Math.min(92, +c.titleY + 12) : top + h + (100 - top - h) / 3;
    }
  }
  const t = document.createElement('span'); t.className = 'pmx-t'; t.textContent = 'TÍTULO'; t.style.top = ty + '%';
  const s = document.createElement('span'); s.className = 'pmx-s'; s.innerHTML = '<i></i><i></i>'; s.style.top = sy + '%';
  if (c.subsGen === false || c.subsGen === 'false') s.hidden = true;
  pm.append(t, s);
  if (isDefault) { const st2 = document.createElement('span'); st2.className = 'pm-def'; st2.textContent = '★ Al abrir'; pm.append(st2); }
  return pm;
}
function renderPresets() {
  const box = $('presetGrid'); box.innerHTML = '';
  for (const p of PRESETS) {
    const eff = effectivePreset(p);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pcard' + (activePreset === p.name ? ' on' : ''); b.dataset.n = p.name;
    const n = document.createElement('span'); n.className = 'pn'; n.textContent = fmtLbl(p.name) + (presetOverrides[p.name] ? ' ·' : '');
    if (presetOverrides[p.name]) n.title = 'Ajustada por ti';
    const d = document.createElement('span'); d.className = 'pd'; d.textContent = p.desc;
    b.append(mockFrom(eff, presetDefault === p.name, p.name), n, d);
    b.onclick = () => applyPreset(p);
    box.append(b);
  }
  const bar = $('presetBar');
  if (activePreset) {
    bar.hidden = false;
    $('presetBarName').textContent = activePreset;
    $('presetDefaultBtn').textContent = presetDefault === activePreset ? '★ Se usa al abrir (quitar)' : '☆ Usar al abrir';
    $('presetResetBtn').disabled = !presetOverrides[activePreset];
  } else bar.hidden = true;
}
$('presetSaveBtn').onclick = async () => {
  if (!activePreset) return;
  presetOverrides[activePreset] = cleanForPreset(getStyle());
  const ok = await savePresetStore(); renderPresets();
  setStatus($('tplStatus'), ok ? `«${activePreset}» guardada con tu estilo actual.` : 'No se pudo guardar en este navegador.', ok ? 'ok' : 'err');
};
$('presetDefaultBtn').onclick = async () => {
  if (!activePreset) return;
  presetDefault = presetDefault === activePreset ? null : activePreset;
  await savePresetStore(); renderPresets();
  setStatus($('tplStatus'), presetDefault ? `«${presetDefault}» se aplicará sola en cada clip nuevo.` : 'Los clips nuevos empezarán sin plantilla.', 'ok');
};
$('presetResetBtn').onclick = async () => {
  if (!activePreset || !presetOverrides[activePreset]) return;
  delete presetOverrides[activePreset]; await savePresetStore();
  const p = PRESETS.find(x => x.name === activePreset); if (p) await applyPreset(p);
  setStatus($('tplStatus'), `«${activePreset}» vuelve a su versión original.`, 'ok');
};
$('presetExportBtn').onclick = () => {
  const data = { app: 'cortex', version: 1, exported: new Date().toISOString(),
    presets: PRESETS.map(p => ({ name: p.name, desc: p.desc, style: cleanForPreset(effectivePreset(p)) })),
    defaultPreset: presetDefault, userTemplates: templates };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'cortex-plantillas.json'; document.body.append(a); a.click(); a.remove();
  setStatus($('tplStatus'), 'Archivo «cortex-plantillas.json» descargado. Pásamelo para dejarlas fijas en el código.', 'ok');
};
async function loadPresetStore() { renderPresets(); }   // las plantillas se cargan al elegir el tipo de proyecto

/* ====== inicio: clientes (cada uno con sus propias plantillas) y sus clips ====== */
@@solo-pc
const SEED_CLIENTS = ['Pablo', 'Arz.Urus', 'WestCOL'];
@@fin
@@solo-web
const SEED_CLIENTS = ['Mi espacio'];
@@fin
let clients = [], curClient = null, curProj = null, projIndex = [];
const DROP0 = { t: $('dropTitle').textContent, i: $('dropInfo').textContent }, IMG0 = $('imgTitle').textContent;
const clientOf = id => clients.find(c => c.id === id);
async function loadClientStore(id) {
  let st = null;
  try { st = await kv.get('client:' + id); } catch {}
  if (!st) {   // cliente nuevo: empieza con las plantillas que ya tenías ajustadas
    let ov = {}, tp = {};
    try { ov = (await kv.get('presetOverrides')) || {}; tp = (await kv.get('templates')) || {}; } catch {}
    st = { overrides: ov, def: null, templates: tp };
    try { await kv.set('client:' + id, st); } catch {}
  }
  presetOverrides = st.overrides || {}; presetDefault = st.def || null; templates = st.templates || {};
  // logo de este cliente (la primera vez, el que ya tenías)
  if (st.logo === undefined) {
    let src = null, cfg = null;
    try { src = localStorage.getItem('cortex-logo'); cfg = JSON.parse(localStorage.getItem('cortex-logo-cfg') || 'null'); } catch {}
    st.logo = { src, cfg: cfg || { size: '18', op: '85', x: W - 170, y: 240, lock: false } };
    try { await kv.set('client:' + id, st); } catch {}
  }
  clearTimeout(persistT);
  applyLogoCfg(st.logo.cfg);
  if (st.logo.src) { if (!logo || logo.src !== st.logo.src) await setLogo(st.logo.src, false); } else if (logo) clearLogo(false);
  syncTrackUI();
  // cambio para todos los clientes: «Título y subtítulos» con zoom 130 %
  const ov = presetOverrides['Título y subtítulos'];
  if (!st.mig130) { if (ov && ov.c) ov.c.zoom = '130'; st.mig130 = true; try { await kv.set('client:' + id, { ...st, overrides: presetOverrides }); } catch {} }
  // plantillas compartidas: los clientes enlazados usan el mismo juego de plantillas
  const gid = groupOf(id);
  let g = null; try { g = await kv.get('tplg:' + gid); } catch {}
  if (!g) { g = { overrides: presetOverrides, def: presetDefault, templates }; try { await kv.set('tplg:' + gid, g); } catch {} }
  presetOverrides = g.overrides || {}; presetDefault = g.def || null; templates = g.templates || {}; presetHidden = g.hidden || []; titleTpls = g.titleTpls || {}; titleDef = g.titleDef || null; if (titleDef && TT_ALIAS[titleDef] && !titleTpls[titleDef]) titleDef = TT_ALIAS[titleDef];
  activePreset = null; renderPresets(); renderTpl(); renderStreamers();
}
let persistT = null;
const groupOf = id => { const c = clientOf(id); return (c && c.tg) || id; };
async function saveTypeStore() {
  if (!curClient) return false;
  try {
    await kv.set('tplg:' + groupOf(curClient), { overrides: presetOverrides, def: presetDefault, templates, hidden: presetHidden, titleTpls, titleDef });   // plantillas (compartidas si está enlazado)
    const old = (await kv.get('client:' + curClient)) || {};
    await kv.set('client:' + curClient, { ...old, overrides: presetOverrides, def: presetDefault, templates, mig130: true, logo: { src: logo ? logo.src : null, cfg: logoCfgNow() } });
    return true;
  } catch { return false; }
}
// enlazar las plantillas de un cliente con las de otro
async function linkClient(cl, otherId) {
  const oldG = groupOf(cl.id);
  if (!otherId) {   // deja de compartir: se queda con una copia de las plantillas actuales
    let g = null; try { g = await kv.get('tplg:' + oldG); } catch {}
    const mates = clients.filter(o => o.id !== cl.id && groupOf(o.id) === oldG);
    if (oldG === cl.id && mates.length) {   // los demás siguen compartiendo entre ellos
      const ng = mates[0].id;
      if (g) try { await kv.set('tplg:' + ng, JSON.parse(JSON.stringify(g))); } catch {}
      mates.forEach(m => m.tg = m.id === ng ? null : ng);
    }
    cl.tg = null;
    if (g) try { await kv.set('tplg:' + cl.id, JSON.parse(JSON.stringify(g))); } catch {}
  } else {
    const other = clientOf(otherId); if (!other) return;
    const target = groupOf(other.id);
    let g = null; try { g = await kv.get('tplg:' + target); } catch {}
    if (!g) { let st = null; try { st = await kv.get('client:' + other.id); } catch {} if (st) try { await kv.set('tplg:' + target, { overrides: st.overrides || {}, def: st.def || null, templates: st.templates || {} }); } catch {} }
    cl.tg = target;
  }
  await saveClients();
}
function persistClient() { clearTimeout(persistT); persistT = setTimeout(saveTypeStore, 250); }
async function saveClients() { try { await kv.set('clients', clients); } catch {} }
function resetEditor() {
  vid.pause(); stopRewind(); if (typeof isoStop === 'function') isoStop(); if (typeof stHide === 'function') stHide();
  file = null; loaded = false; vid.removeAttribute('src'); vid.load();
  captions = []; allWords = []; renderCapList();
  segs = []; texts = []; zones = []; pseg = 0; mutes = []; clipMeta = {};
  music.keep = false; if (music.cur) removeMusic();   // la música es de cada clip: uno nuevo empieza sin ella
  const lk = trk.logo.lock; trk = TRK0(); trk.logo.lock = lk; tsel.clear(); selected = null; hover = null;
  rxClear(); img = null; crop = null; imgOff.x = imgOff.y = 0; $('imgTitle').textContent = IMG0; ['cropBtn', 'cropReset', 'imgCenter'].forEach(id => $(id).disabled = true);
  $('title').value = DEFAULT_TITLE; titleHL.clear(); renderChips(); $('streamer').value = '';
  setStatus($('aiTitleStatus'), ''); setStatus($('camStatus'), ''); setStatus($('eStatus'), ''); $('result').innerHTML = '';
  thumbs = []; thumbsFor = null; camDetectedFor = null; restoredClipName = null; logoAuto.dy = 0; logoAuto.manual = false; lastSubBox = null;
  $('dropTitle').textContent = DROP0.t; $('dropInfo').textContent = DROP0.i; $('s1').classList.remove('done');
  ['transcribe', 'play', 'seek', 'export'].forEach(id => $(id).disabled = true);
  syncTrackUI(); fillTextPanel(); tlSig = ''; flagsMsg = null; flagsErr = null; if (typeof renderFlags === 'function') renderFlags();
}
function setCrumb() { $('crumb').textContent = ''; $('crumb').hidden = true; }
async function newClip() {
  await loadClientStore(curClient); resetEditor();
  curProj = 'p' + Date.now().toString(36);
  const p = presetDefault && PRESETS.find(x => x.name === presetDefault);
  if (p) await applyPreset(p); else await applyStyle(JSON.parse(JSON.stringify(BASE_STYLE)));   // nada heredado de otro cliente
  hist = []; hi = -1; clearTimeout(histTimer); setTimeout(commitHistory, 50);
  hideHome(); setCrumb(); showLeft('media'); showInsp('video');
  setStatus($('tStatus'), 'Sube el clip para empezar.');
  setEasy(true); ezShow('insert');
}
async function openProject(e) {
  curClient = clients[0] ? clients[0].id : e.client; await loadClientStore(curClient); resetEditor(); curProj = e.id;
  let saved = null, clip = null, im = null;
  try { saved = await kv.get('proj:' + e.id); clip = await kv.get('clip:' + e.id); im = await kv.get('image:' + e.id); } catch {}
  hideHome(); setCrumb(); showLeft('media'); setEasy(true); ezShow('edit');
  try {
    if (clip) await loadFile(clip, true);
    if (im) await loadImageBlob(im, im.name, true);
    if (saved) {
      const p = JSON.parse(saved.snap);
      await applyProject(p);
      if (!clip) { restoredClipName = p.clipName; setStatus($('tStatus'), `El clip pesaba demasiado para guardarlo: vuelve a subir «${p.clipName || 'el clip'}».`, 'err'); }
      hist = [saved.snap]; hi = 0; updUndo();
    }
    activePreset = null; renderPresets();
    if (!loaded) ezShow('insert');
    else if (ezPref('quickEd') !== '0') stQuickOpen(false);
  } catch (err) { console.error(err); toast('No se pudo abrir el clip'); }
}
// Un solo espacio (antes había «clientes», cada uno con sus plantillas y sus clips). Se juntan una vez:
// los clips van todos al mismo sitio, las plantillas son un único juego (las del que más clips tenía) y las que eran
// distintas en los demás se guardan aparte con su nombre, para no perder nada. Los antiguos clientes quedan solo como canales del directo.
async function oneSpace() {
  try {
    if (await kv.get('mig-un-espacio')) return;
    if (clients.length > 1) {
      await kv.set('clients-antes', JSON.parse(JSON.stringify(clients)));
      await kv.set('projects-antes', projIndex.map(x => ({ id: x.id, client: x.client })));
      const cnt = id => projIndex.filter(x => x.client === id).length;
      const main = clients.map((c, i) => ({ c, i, n: cnt(c.id) })).sort((a, b) => b.n - a.n || a.i - b.i)[0].c, gid = groupOf(main.id);
      const groupData = async (g, id) => { let G = null; try { G = await kv.get('tplg:' + g); } catch {} if (!G) { let st = null; try { st = await kv.get('client:' + id); } catch {} if (st) G = { overrides: st.overrides || {}, def: st.def || null, templates: st.templates || {} }; } return G; };
      const G = (await groupData(gid, main.id)) || { overrides: {}, def: null, templates: {} };
      G.overrides = G.overrides || {}; G.templates = G.templates || {}; G.titleTpls = G.titleTpls || {};
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), seen = new Set([gid]);
      const keep = (dst, n, v, who) => { if (!v) return; if (!dst[n]) { dst[n] = v; return; } if (same(dst[n], v)) return; let k = n + ' · ' + who, i = 2; while (dst[k] && !same(dst[k], v)) k = n + ' · ' + who + ' ' + i++; dst[k] = v; };
      for (const c of clients) {
        const g2 = groupOf(c.id); if (seen.has(g2)) continue; seen.add(g2);
        const g = await groupData(g2, c.id); if (!g) continue;
        for (const [n, v] of Object.entries(g.templates || {})) keep(G.templates, n, v, c.name);
        for (const [n, v] of Object.entries(g.overrides || {})) if (!same(G.overrides[n], v)) keep(G.templates, n + ' · ' + c.name, v, c.name);   // su versión de una plantilla de serie
        for (const [n, v] of Object.entries(g.titleTpls || {})) keep(G.titleTpls, n, v, c.name);
      }
      await kv.set('tplg:' + gid, G);
      for (const c of clients) if (c !== main) c.tg = c.id === gid ? null : gid;
      for (const x of projIndex) { if (x.client !== main.id) { x.client0 = x.client; x.client = main.id; } }
      clients = [main, ...clients.filter(c => c !== main)];
      await saveClients(); await saveIndex();
    }
    await kv.set('mig-un-espacio', 1);
  } catch (e) { console.warn('un solo espacio', e); }
}
async function saveIndex() { try { await kv.set('projects', projIndex); } catch {} }
function projThumb() {
  if (!loaded) return null;
  try { const c = document.createElement('canvas'); c.width = 108; c.height = 192; c.getContext('2d').drawImage(cv, 0, 0, 108, 192); return c.toDataURL('image/jpeg', 0.6); } catch { return null; }
}
async function upsertProject() {
  if (!curProj || curProj === 'tplsample' || !curClient || !(file || captions.length)) return;
  const t = $('title').value.trim();
  const e = projIndex.find(x => x.id === curProj) || { id: curProj, client: curClient };
  e.name = t && t !== DEFAULT_TITLE ? t : (file ? file.name.replace(/\.[^.]+$/, '') : 'Clip sin nombre');
  e.time = Date.now(); e.client = curClient; const th = projThumb(); if (th) e.thumb = th;
  projIndex = [e, ...projIndex.filter(x => x.id !== e.id)];
  // como mucho 90 clips guardados (los más viejos se borran)
  const mine = projIndex.filter(x => !x.batch);
  for (const old of mine.slice(90)) { projIndex = projIndex.filter(x => x !== old); await delProjectData(old.id); }
  await saveIndex();
}
async function delProjectData(id) { for (const k of ['proj:', 'clip:', 'image:']) try { await kv.del(k + id); } catch {} }
async function saveNow() {
@@solo-web
  try { webState(); } catch {}
@@fin
  if (histTimer) { clearTimeout(histTimer); commitHistory(); }
  clearTimeout(saveTimer);
  if (!curProj || curProj === 'tplsample') return;
  const snap = hist[hi] || JSON.stringify(getProject());
  try { await kv.set('proj:' + curProj, { snap, time: Date.now() }); } catch {}
  await upsertProject();
}
function hideHome() { $('home').hidden = true; }
async function goHome() {
  if (exporting) { toast('Espera a que termine la exportación'); return; }
  if (typeof tplEditing !== 'undefined' && tplEditing) { tplEditing = null; $('tplBar').hidden = true; document.body.classList.remove('tpl-edit'); curProj = null; }
  $('app').classList.remove('review'); $('revBack').hidden = true; reviewBatch = null;
  await saveNow(); vid.pause(); document.body.classList.add('on-home'); renderHome(); $('home').hidden = false;   // primero el inicio, luego se recoge el editor (sin que asome)
  ezLeave(); $('livePage').hidden = true; $('liveBack').hidden = true;
}
// borrar con confirmación: un clic abre la ventana para aceptar (antes había que pulsar dos veces)
const twoStep = (btn, msg, fn, ok) => { btn.onclick = async ev => { ev.stopPropagation(); const m = String(msg).replace(/^Pulsa otra vez para /, ''); if (await askOk('¿' + m.charAt(0).toUpperCase() + m.slice(1) + '?', { ok: ok || (/dejar de seguir/.test(m) ? 'Dejar de seguir' : /quitar/.test(m) ? 'Quitar' : 'Borrar') })) await fn(); }; };
const TRASH = '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
const PEN = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>';
// ---------- menú lateral y secciones del inicio ----------
let homeSec = 'inicio', homeSecFor = null;
const HSECS = [
  ['inicio', 'Inicio', '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ['plantillas', 'Plantillas', '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
@@solo-pc
  ['agente', 'Agente de clips', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/>'],
  ['viral', 'Qué peta', '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>'],
  ['directo', 'En directo', '<circle cx="12" cy="12" r="3"/><path d="M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>'],
  ['radar', 'Radar de clips', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/>'],
  ['musica', 'Música viral', '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'],
  ['estadisticas', 'Estadísticas', '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/>'],
@@fin
@@solo-web
  ['viral', 'Qué hace viral un clip', '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>'],
  ['agente', 'Clips de un vídeo largo', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/>'],
  ['directo', 'En directo', '<circle cx="12" cy="12" r="3"/><path d="M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>'],
@@fin
  ['replicar', 'Replicar un viral', '<path d="M8 4h9a2 2 0 0 1 2 2v9"/><rect x="4" y="8" width="11" height="12" rx="2"/>'],
  ['reacciones', 'Reacciones', '<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M10 15.5l4 1.5-4 1.5z"/>'],
  ['catalogo', 'Catálogo', '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'],
  ['marca', 'Marca', '<path d="M4 20l5-14h2l5 14M6.5 14h7"/><circle cx="19" cy="7" r="2.5"/>'],
  ['ajustes', 'Ajustes', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>']
];
// versión de pruebas para clippers: solo el editor y el directo. Lo demás se esconde (sigue en el código, para volver a sacarlo)
const CX_FUERA = ['radar', 'viral', 'replicar', 'reacciones'];
for (let i = HSECS.length - 1; i >= 0; i--) if (CX_FUERA.includes(HSECS[i][0])) HSECS.splice(i, 1);
{ const a = HSECS.find(x => x[0] === 'agente'); if (a) a[1] = 'Clipping con IA'; }
const hIcon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
document.addEventListener('click', e => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); setHomeSec(a.dataset.go); } });
function setHomeSec(k) {
  try { if (homeSec !== k) perfUiProbe(); } catch {}
  homeSec = k;
  document.querySelectorAll('#homeClient .hsec').forEach(el => el.hidden = el.dataset.sec !== k);
  const it = HSECS.find(x => x[0] === k); $('hSecName').textContent = it ? it[1] : '';
  document.querySelectorAll('#hnav .hi[data-sec]').forEach(b => b.classList.toggle('on', b.dataset.sec === k));
  $('home').scrollTop = 0;
  if (k === 'reacciones') try { rxPlace(true); } catch {}
  if (k === 'ajustes') try { setRender(); } catch {}
  if (k === 'replicar') try { repHome(); } catch (e) { console.warn(e); }
@@solo-pc
  $('hSecName').hidden = k === 'agente';   // el agente ya lleva su título en el cuadro de arriba
  if (k === 'radar') { $('hSecName').textContent = '¿Qué está petando?'; try { rdRender(); } catch (e) { console.warn(e); } }
  if (k === 'estadisticas') try { sbRender(); } catch (e) { console.warn(e); }
@@fin
  if (k === 'catalogo') try { ctRender(); } catch (e) { console.warn(e); }
  try { if (k === 'musica') mvRender(); else mvStop(); } catch (e) { console.warn(e); }
  if (k === 'directo') { $('hSecName').textContent = '¿A quién clipeas hoy?'; try { lsRender(); } catch (e) { console.warn(e); } try { lsWebSync(); } catch {} }
}
function renderHnav(c) {
  const n = $('hnav'); n.innerHTML = '';
  const brand = document.createElement('button'); brand.className = 'hb'; brand.innerHTML = '<i><svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg></i>Cortex';
  brand.onclick = () => setHomeSec('inicio'); n.append(brand);
  // móvil: arriba solo van la marca, «Nuevo clip» y este botón, que abre el menú entero (secciones, Ajustes y el pie con «Salir»)
  const mb = document.createElement('button'); mb.type = 'button'; mb.className = 'hmenu'; mb.id = 'hMenuBtn'; mb.setAttribute('aria-label', 'Menú'); mb.setAttribute('aria-controls', 'hnav');
  mb.innerHTML = hIcon('<path d="M4 7h16M4 12h16M4 17h16"/>') + hIcon('<path d="M6 6l12 12M18 6L6 18"/>');
  const navOpen = on => { n.classList.toggle('open', on); mb.setAttribute('aria-expanded', on ? 'true' : 'false'); };
  navOpen(n.classList.contains('open'));
  mb.onclick = e => { e.stopPropagation(); navOpen(!n.classList.contains('open')); };
  n.onclick = e => { if (e.target.closest('.hi,.hsearch,.hnew,.hb,.hfoot a')) navOpen(false); };   // al elegir algo, el menú se recoge
  n.append(mb);
  const item = (label, icon, on, fn, sec) => { const b = document.createElement('button'); b.className = 'hi' + (on ? ' on' : ''); b.innerHTML = hIcon(icon) + '<span></span>'; b.lastChild.textContent = label; if (sec) b.dataset.sec = sec; b.onclick = fn; n.append(b); return b; };
  const lbl = t => { const d = document.createElement('div'); d.className = 'hlbl'; d.textContent = t; n.append(d); };
  // buscador de toda la app y botón para encoger el menú
  const sb = document.createElement('button'); sb.className = 'hsearch'; sb.title = 'Buscar clips, secciones y acciones (Ctrl+K)'; sb.innerHTML = hIcon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>') + '<span>Buscar…</span><kbd>Ctrl K</kbd>'; sb.onclick = () => cmdkOpen(); n.append(sb);
  // lo que más se hace, siempre a un clic
  const nw = document.createElement('button'); nw.className = 'hnew primary'; nw.title = 'Nuevo clip'; nw.innerHTML = hIcon('<path d="M12 5v14M5 12h14"/>') + '<span>Nuevo clip</span>'; nw.onclick = () => newClip(); n.append(nw);
  // secciones agrupadas por lo que se hace con ellas
  const GROUPS = [['Crear', ['inicio', 'directo', 'catalogo', 'estadisticas', 'agente']], ['Biblioteca', ['plantillas', 'marca', 'musica']]];
  for (const [g, ks] of GROUPS) {
    const secs = ks.map(k => HSECS.find(x => x[0] === k)).filter(Boolean); if (!secs.length) continue;
    lbl(g);
    for (const [k, l, ic] of secs) {
      const b = item(l, ic, homeSec === k, () => setHomeSec(k), k);
      if (k === 'agente') { const t = document.createElement('em'); t.className = 'hpro'; t.textContent = 'Pronto'; b.append(t); }
    }
  }
  const sp = document.createElement('div'); sp.className = 'hsp'; n.append(sp);
  { const a = HSECS.find(x => x[0] === 'ajustes'); item(a[1], a[2], homeSec === 'ajustes', () => setHomeSec('ajustes'), 'ajustes'); }
  const min = item('Encoger el menú', '<path d="M15 6l-6 6 6 6"/>', false, () => { const on = !$('home').classList.contains('navmin'); $('home').classList.toggle('navmin', on); try { localStorage.setItem('cortex-navmin', on ? '1' : '0'); } catch {} }); min.classList.add('hmin');
  for (const b of n.querySelectorAll('.hi')) b.title = b.textContent;
@@solo-pc
  const f = document.createElement('div'); f.className = 'hfoot'; f.textContent = 'Todo se guarda en este ordenador'; n.append(f);
@@fin
@@solo-web
  const f = document.createElement('div'); f.className = 'hfoot'; f.innerHTML = 'Versión de prueba' + (window.__cxMe ? ` · ${String(window.__cxMe).replace(/[<>&]/g, '')} · <a href="/salir" style="color:inherit">Salir</a>` : ''); n.append(f);
@@fin
}
try { if (localStorage.getItem('cortex-navmin') === '1') $('home').classList.add('navmin'); } catch {}
// lo que más rinde de cada creador (datos reales del análisis de clips virales)
@@solo-web
const QUE_PETA_GEN = [['Acción / sustos', 2.8, '#FB923C'], ['Revelación', 1.5, '#A78BFA'], ['Polémica', 1.46, '#F87171'], ['Invitados', 1.36, '#60A5FA'], ['Humor de relleno', 0.89, '#FACC15'], ['Juego / fútbol', 0.85, '#9CA3AF']];
@@fin
const QUE_PETA = { westcol: [['Acción / robot', 2.8, '#FB923C'], ['Revelación', 1.5, '#A78BFA'], ['Polémica', 1.46, '#F87171'], ['Invitados', 1.36, '#60A5FA'], ['Pareja', 0.96, '#F472B6'], ['Juego / fútbol', 0.85, '#9CA3AF']] };
function renderBento(c) {
  const b = $('hBento'); b.innerHTML = '';
  const mine = projIndex.filter(x => x.client === c.id && !x.batch), week = mine.filter(x => Date.now() - x.time < 7 * 864e5).length;
  const ag = projIndex.filter(x => x.client === c.id && x.batch), agOk = ag.filter(x => x.status === 'approved').length;
  // Inicio (diseño C): a la izquierda, soltar el clip o pegar el enlace; a la derecha, clips hechos, el directo y tu estilo
  b.classList.add('hc');
  const hero = document.createElement('section'); hero.className = 'hero';
  hero.innerHTML = `<div><span class="k">Editor de clips</span><h2>Sube tu clip.</h2></div>
    <div class="hdz" id="hDrop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg><b>Arrastra tu clip aquí</b><span class="hint">o <a href="#" id="hFile">elige un archivo</a> · MP4 o MOV</span></div>
    <div class="hin"><input type="url" id="hUrl" placeholder="…o pega un enlace de Kick, Twitch, YouTube o TikTok" aria-label="Enlace del clip"><button class="primary" id="hGo">Hacer clip</button></div>
    <input type="file" id="hFileIn" accept="video/*" hidden>`;
  const card = (lb, txt, btn, fn) => { const s = document.createElement('section'); s.className = 'hcard';
    s.innerHTML = `<span class="lb"></span>${txt ? '<span class="hint htxt"></span>' : ''}${btn ? '<button class="primary hbtn"></button>' : ''}`;
    s.querySelector('.lb').textContent = lb; if (txt) s.querySelector('.htxt').textContent = txt; if (btn) { const x = s.querySelector('.hbtn'); x.textContent = btn; x.onclick = fn; } return s; };
  const st1 = document.createElement('section'); st1.className = 'hcard hcount';
  st1.innerHTML = `<div><span class="lb">Clips hechos</span><span class="big">${mine.length}</span></div><span class="${week ? 'up' : 'hint'}">${week ? '+' + week + ' esta semana' : 'Ninguno esta semana'}</span>`;
  // las dos de abajo se pulsan enteras, con un dibujo de lo que hay dentro
  const link = (cls, lb, txt, art, fn, tag) => { const s = document.createElement('section'); s.className = 'hcard hlink ' + cls; s.tabIndex = 0; s.setAttribute('role', 'button');
    s.innerHTML = `<div class="hl-tx"><span class="hl-t"><span class="lb"></span>${tag ? '<em class="hl-tag">Pronto</em>' : ''}</span><span class="hint htxt"></span></div><div class="hl-art" aria-hidden="true">${art}</div>`;
    s.querySelector('.lb').textContent = lb; s.querySelector('.htxt').textContent = txt; s.setAttribute('aria-label', lb);
    s.onclick = fn; s.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }; return s; };
  const liveArt = `<div class="ha-live"><span class="ha-rec">EN DIRECTO</span><svg viewBox="0 0 120 40" preserveAspectRatio="none"><path class="ha-l" d="M0 32 L12 30 L22 31 L32 26 L42 29 L50 18 L56 6 L62 17 L72 24 L84 22 L94 27 L104 25 L120 28"/><path class="ha-f" d="M0 32 L12 30 L22 31 L32 26 L42 29 L50 18 L56 6 L62 17 L72 24 L84 22 L94 27 L104 25 L120 28 L120 40 L0 40Z"/><circle cx="56" cy="6" r="3.2"/></svg><span class="ha-cut"></span></div>`;
  const iaArt = `<div class="ha-ia"><span class="ha-long"><i></i><i></i><i></i></span><span class="ha-arr"></span><span class="ha-clips"><b></b><b></b><b></b></span></div>`;
  const st2 = link('hl-live', 'Clipear en directo', 'Mira el directo, marca el momento y sale editado.', liveArt, () => setHomeSec('directo'));
  const st3 = link('hl-ia', 'Clipping con IA', 'De un directo o vídeo largo, la IA saca los mejores clips.', iaArt, () => setHomeSec('agente'), true);
  b.append(hero, st1, st2, st3);
@@solo-pc
  const go = async () => { const v = $('hUrl').value.trim(); await newClip(); if (v) { $('ezLinkUrl').value = v; $('ezLinkGo').click(); } };
  $('hGo').onclick = go; $('hUrl').onkeydown = ev => { if (ev.key === 'Enter') go(); };
@@fin
@@solo-web
  const goUrl = async () => { const v = $('hUrl').value.trim(); if (!/^https?:\/\/\S+\.\S+/.test(v)) { toast('Pega el enlace del clip'); $('hUrl').focus(); return; } await newClip(); $('ezLinkUrl').value = v; $('ezLinkGo').click(); };
  $('hGo').onclick = goUrl; $('hUrl').onkeydown = ev => { if (ev.key === 'Enter') goUrl(); };
@@fin
  const useFile = async f => { await newClip();
    try { const dt = new DataTransfer(); dt.items.add(f); $('ezFile').files = dt.files; $('ezFile').dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { console.warn(e); toast('Pulsa «Insertar clip» para elegirlo'); } };
  $('hFile').onclick = ev => { ev.preventDefault(); $('hFileIn').click(); };
  const hd = $('hDrop'); hd.onclick = ev => { if (!ev.target.closest('a')) $('hFileIn').click(); };
  hd.ondragover = ev => { ev.preventDefault(); hd.classList.add('over'); }; hd.ondragleave = () => hd.classList.remove('over');
  hd.ondrop = ev => { ev.preventDefault(); hd.classList.remove('over'); const f = [...ev.dataTransfer.files][0]; if (f) useFile(f); };
  $('hFileIn').onchange = () => { const f = $('hFileIn').files[0]; if (f) useFile(f); };
  if ($('hToViral')) $('hToViral').onclick = () => setHomeSec('viral');
}
function renderHome() {
  if (clients[0]) curClient = clients[0].id;   // un solo espacio: ya no hay pantalla de clientes
  const c = clientOf(curClient);
  $('homeClients').hidden = !!c; $('homeClient').hidden = !c;
  if (c && homeSecFor !== c.id) { homeSecFor = c.id; homeSec = 'inicio'; }
  renderHnav(c);
  if (!c) {
    const g = $('clientGrid'); g.innerHTML = '';
    for (const cl of clients) {
      const clips = projIndex.filter(x => x.client === cl.id && (!x.batch || x.status === 'approved'));
      const card = document.createElement('div'); card.className = 'ccard'; card.tabIndex = 0;
      const av = document.createElement('div'); av.className = 'cav';
      const th = clips.find(x => x.thumb);
      if (th) { const im = document.createElement('img'); im.loading = 'lazy'; im.decoding = 'async'; im.src = th.thumb; im.alt = ''; av.append(im); } else av.textContent = cl.name.slice(0, 1).toUpperCase();
      const n = document.createElement('strong'); n.textContent = cl.name;
      const m = document.createElement('span'); m.className = 'hint';
      m.textContent = clips.length ? `${clips.length} clip${clips.length > 1 ? 's' : ''} · ${new Date(clips[0].time).toLocaleDateString('es-ES')}` : 'Sin clips todavía';
      const mates = clients.filter(o => o.id !== cl.id && groupOf(o.id) === groupOf(cl.id));
      if (mates.length) m.textContent += ` · 🔗 plantillas con ${mates.map(x => x.name).join(', ')}`;
      const ren = document.createElement('button'); ren.className = 'ib cren'; ren.title = 'Cambiar nombre'; ren.innerHTML = PEN;
      ren.onclick = async ev => { ev.stopPropagation(); const nn = prompt('Nuevo nombre del cliente', cl.name); if (nn && nn.trim()) { cl.name = nn.trim(); await saveClients(); renderHome(); } };
      const del = document.createElement('button'); del.className = 'ib cdel'; del.title = 'Borrar cliente y sus clips'; del.innerHTML = TRASH;
      twoStep(del, `Pulsa otra vez para borrar «${cl.name}» y sus clips`, async () => {
        for (const x of clips) await delProjectData(x.id);
        projIndex = projIndex.filter(x => x.client !== cl.id); clients = clients.filter(x => x !== cl);
        try { await kv.del('client:' + cl.id); } catch {}
        await saveIndex(); await saveClients(); renderHome();
      });
      const open = () => { curClient = cl.id; renderHome(); };
      card.onclick = open; card.onkeydown = ev => { if (ev.key === 'Enter') open(); };
      card.append(av, n, m, ren, del); g.append(card);
    }
    const add = document.createElement('div'); add.className = 'ccard cadd';
    add.innerHTML = '<span class="cav">+</span><input type="text" id="newClientName" placeholder="Nuevo cliente" aria-label="Nombre del nuevo cliente"><button class="primary" id="newClientBtn">Crear</button>';
    g.append(add);
    const create = async () => { const v = $('newClientName').value.trim(); if (!v) { $('newClientName').focus(); return; }
      clients.push({ id: 'c' + Date.now().toString(36), name: v, created: Date.now() }); await saveClients(); renderHome(); };
    $('newClientBtn').onclick = create; $('newClientName').onkeydown = ev => { if (ev.key === 'Enter') create(); };
    return;
  }
  $('clientName').textContent = '';
  setHomeSec(homeSec); renderBento(c);
  tplRender();
  // con quién comparte plantillas
  const sel = $('linkSel'); sel.innerHTML = '<option value="">Nadie (plantillas solo de este cliente)</option>';
  for (const o of clients) if (o.id !== c.id) { const op = document.createElement('option'); op.value = o.id; op.textContent = o.name; sel.append(op); }
  const mates = clients.filter(o => o.id !== c.id && groupOf(o.id) === groupOf(c.id));
  sel.value = mates[0] ? mates[0].id : '';
  $('linkHint').textContent = mates.length ? `Los cambios en las plantillas de ${c.name} también se aplican en ${mates.map(m => m.name).join(', ')}, y al revés.` : 'Las plantillas que guardes aquí dentro son solo de este cliente.';
  sel.onchange = async () => { await linkClient(c, sel.value || null); toast(sel.value ? 'Plantillas compartidas' : 'Plantillas separadas'); renderHome(); };
  const r = $('recents'); r.innerHTML = '';
  const nb = document.createElement('button'); nb.className = 'rcard rnew'; nb.innerHTML = '<span class="rthumb">+</span><strong>Nuevo clip</strong>';
  nb.onclick = newClip; r.append(nb);
  renderAgentBox(c); renderLiveBox(c); renderViral(c);
  const all = projIndex.filter(x => !x.batch), q = recQ.trim().toLowerCase();
  let list = q ? all.filter(x => (x.name || '').toLowerCase().includes(q)) : all.slice();
  if (recSort === 'name') list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es')); else if (recSort === 'old') list.sort((a, b) => a.time - b.time); else list.sort((a, b) => b.time - a.time);
  $('recCount').textContent = all.length ? (q ? `${list.length} de ${all.length}` : `${all.length} clip${all.length > 1 ? 's' : ''}`) : '';
  $('recBar').hidden = all.length < 4; $('recSort').value = recSort; if ($('recQ').value !== recQ) $('recQ').value = recQ;
  nb.hidden = !!q;
  if (q && !list.length) { const em = document.createElement('p'); em.className = 'hint rec-empty'; em.textContent = `Ningún clip se llama «${recQ.trim()}».`; r.append(em); }
  // por tandas: primero los 30 más nuevos (lo que cabe en un par de pantallas); el resto se añade solo al acercarte al final, o con el botón.
  // Antes se montaban todos de golpe, cada uno con su imagen: con muchos clips, abrir el inicio daba un tirón.
  const REC_N = 30; recShown = recKeep ? Math.max(REC_N, recShown) : REC_N; recKeep = false;
  if (recIo) { try { recIo.disconnect(); } catch {} recIo = null; }
  const addCards = (from, to) => { const fr = document.createDocumentFragment(); for (const e of list.slice(from, to)) fr.append(mkCard(e)); return fr; };
  const more = () => {
    const b = r.querySelector('.rec-more'); if (b) b.remove();
    const from = recShown; recShown = Math.min(list.length, recShown + 24); r.append(addCards(from, recShown)); tail();
  };
  const tail = () => {
    if (recShown >= list.length) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rec-more'; b.textContent = `Ver más clips (${list.length - recShown})`; b.onclick = more; r.append(b);
    try { recIo = new IntersectionObserver(en => { if (en.some(x => x.isIntersecting)) { recIo.disconnect(); recIo = null; more(); } }, { root: $('home'), rootMargin: '600px 0px' }); recIo.observe(b); } catch {}
  };
  const mkCard = e => {
    const card = document.createElement('div'); card.className = 'rcard';
    const open = document.createElement('button'); open.className = 'rthumb'; open.title = 'Abrir';
    if (e.thumb) { const im = document.createElement('img'); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = e.thumb; open.append(im); } else open.textContent = '🎬';
    open.onclick = () => openProject(e);
    const info = document.createElement('div'); info.className = 'rinfo';
    const n = document.createElement('strong'); n.textContent = e.name; n.title = e.name;
    const m = document.createElement('span'); m.className = 'hint'; m.textContent = new Date(e.time).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
    const del = document.createElement('button'); del.className = 'ib rdel'; del.title = 'Borrar clip'; del.innerHTML = TRASH;
    twoStep(del, 'borrar este clip', async () => { projIndex = projIndex.filter(x => x.id !== e.id); await delProjectData(e.id); await saveIndex(); recKeep = true; renderHome(); });
    info.append(n, m); card.append(open, info, del); return card;
  };
  recShown = Math.min(list.length, recShown); r.append(addCards(0, recShown)); tail();
}
let recShown = 30, recKeep = false, recIo = null;
$('backClients').onclick = () => { curClient = null; renderHome(); };
let recQ = '', recSort = 'new'; try { recSort = localStorage.getItem('cortex-recSort') || 'new'; } catch {}
$('recQ').addEventListener('input', () => { recQ = $('recQ').value; renderHome(); $('recQ').focus(); });
$('recSort').addEventListener('change', () => { recSort = $('recSort').value; try { localStorage.setItem('cortex-recSort', recSort); } catch {} renderHome(); });
async function initProjects() {
  try { clients = (await kv.get('clients')) || null; } catch { clients = null; }
  if (!clients) { clients = SEED_CLIENTS.map((name, i) => ({ id: 'c' + (Date.now() + i).toString(36), name, created: Date.now() })); await saveClients(); }
  try { projIndex = (await kv.get('projects')) || []; } catch { projIndex = []; }
  // Pablo y Arz.Urus comparten plantillas (lo que cambies en uno vale para el otro)
  try {
    if (!(await kv.get('mig-link-pablo-arz'))) {
      const pa = clients.find(c => c.name.toLowerCase() === 'pablo'), az = clients.find(c => c.name.toLowerCase().replace(/[^a-z]/g, '') === 'arzurus');
      if (pa && az) await linkClient(az, pa.id);
      await kv.set('mig-link-pablo-arz', 1);
    }
  } catch (e) { console.warn(e); }
  await oneSpace();
  // clips de versiones anteriores: van al primer cliente
  try {
    const saved = await kv.get('project');
    if (saved && saved.snap) {
      const clip = await kv.get('clip'), im = await kv.get('image'), p = JSON.parse(saved.snap), id = 'p' + Date.now().toString(36);
      await kv.set('proj:' + id, saved); if (clip) await kv.set('clip:' + id, clip); if (im) await kv.set('image:' + id, im);
      projIndex.unshift({ id, time: saved.time || Date.now(), name: (p.title && p.title.trim()) || p.clipName || 'Clip anterior' });
      for (const k of ['project', 'clip', 'image']) await kv.del(k).catch(() => {});
    }
  } catch (e) { console.warn(e); }
  for (const e of projIndex) if (!clientOf(e.client)) e.client = clients[0] && clients[0].id;
  await saveIndex();
  await loadBatches();
@@solo-pc
  curClient = null; renderHome(); $('home').hidden = false;
@@fin
@@solo-web
  curClient = clients[0] && clients[0].id; renderHome(); $('home').hidden = false;
@@fin
}
$('brandHome').onclick = goHome;
$('homeBtn').onclick = goHome;


