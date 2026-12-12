/* ---------- espectadores del directo en el reproductor ----------
   Junto al nombre del canal («🔴 westcol · 12,3 mil espectadores»). Se pregunta al grabador solo por el canal que estás
   viendo, una vez por minuto y solo con la página del directo a la vista. */
const LV_VW = {};
function lvVwShow(slug, raw) {
  const el = $('lvMiniT'); if (!el) return;
  const v = LV_VW[slug], t = '🔴 ' + (lvShow(raw || slug) || 'En directo') + (v && v.n > 0 ? ' · ' + lsFmtV(v.n) + ' espectadores' : '');
  if (el.textContent !== t) el.textContent = t;
  el.title = v && v.n > 0 ? 'Espectadores ahora mismo en ' + lvNick(slug) : '';
}
async function lvVwTick() {
  if (document.hidden || $('livePage').hidden) return;
  const S = lvTrSess(); if (!S || !S.on) return;
  const slug = String(S.status.slug || '').toLowerCase(), v = LV_VW[slug];
  if (v && (v.busy || Date.now() - v.at < 60000)) return;
  LV_VW[slug] = { n: v ? v.n : 0, at: Date.now(), busy: true };
  try { const r = await ksAsk({ kind: 'canales', slugs: [slug] }, 15000), x = r && r.items && r.items.find(i => String(i.slug).toLowerCase() === slug); if (x) LV_VW[slug].n = x.live ? +x.viewers || 0 : 0; } catch {}
  LV_VW[slug].busy = false; LV_VW[slug].at = Date.now();
  const F = lvTrSess(); if (F && String(F.status.slug || '').toLowerCase() === slug) lvVwShow(slug, F.status.slug);
}
setInterval(lvVwTick, 5000);
