/* ---------- el logo recuerda su sitio en cada formato ----------
   Si mueves el logo (en el editor, en el panel del clip, en el directo, con el menú o con las esquinas), ese sitio queda
   para todos los clips de ese mismo formato. Los demás formatos se quedan como estaban.
   Se guarda con el resto del logo de cada creador (logoCfgNow → byFmt). */
function lgFmtKey() {
  const f = clipMeta && clipMeta.fmt;
  if (f && AG_FORMATS[f]) return f;
  if (layoutMode === 'single' && !(clipMeta && clipMeta.cam)) {   // primer plano y horizontal se parecen: manda la plantilla puesta
    if (activePreset === 'Podcast') return 'podcast';
    if (activePreset === 'Título y subtítulos') return 'horizontal';
  }
  try { return curFmtOf(); } catch { return layoutMode || 'single'; }
}
// al mover el logo: se apunta el sitio para este formato
{ const s0 = saveLogoCfg;
  saveLogoCfg = function () { try { if (logo) { const k = lgFmtKey(); logoByFmt[k] = { x: Math.round(logoPos.x), y: Math.round(logoPos.y) }; lgFK = k; } } catch {} return s0.apply(this, arguments); }; }
// al cambiar de formato (a mano, con la IA, al abrir otro clip o en el directo): el logo va al sitio que tenía en ese formato
function lgFmtSync() {
  if (!logo) return; let k; try { k = lgFmtKey(); } catch { return; }
  if (k === lgFK) return; lgFK = k;
  const p = logoByFmt[k]; if (!p || trk.logo.lock || drag) return;
  if (Math.abs(logoPos.x - p.x) < 1 && Math.abs(logoPos.y - p.y) < 1) return;
  logoPos.x = p.x; logoPos.y = p.y; logoAuto.dy = 0;
}
setInterval(lgFmtSync, 120);
