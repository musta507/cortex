/* ---------- mientras se exporta: un círculo que se va llenando encima de la vista previa, con el % y cuánto queda ----------
   Lo que queda se calcula con lo que lleva tardado (se ajusta solo según avanza). */
const XR = { t0: 0, p: 0, shown: 0, eta: null, raf: 0, el: [] };
function xrMake(host) {
  if (!host) return null; let o = host.querySelector(':scope > .xr'); if (o) return o;
  o = document.createElement('div'); o.className = 'xr'; o.setAttribute('role', 'status'); o.setAttribute('aria-live', 'polite');
  o.innerHTML = '<div class="xr-c"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="xr-bg" cx="60" cy="60" r="52"/><circle class="xr-fg" cx="60" cy="60" r="52"/></svg><div class="xr-t"><b>0 %</b><span>Preparando…</span></div></div>';
  host.append(o); return o;
}
function xrHosts() { return [$('phone'), $('seCv') && $('seCv').parentElement].filter(Boolean); }
function xrStart() { XR.t0 = performance.now(); XR.p = 0; XR.shown = 0; XR.eta = null; XR.el = xrHosts().map(xrMake); XR.el.forEach(o => { o.classList.remove('done'); o.hidden = false; }); cancelAnimationFrame(XR.raf); xrLoop(); }
function xrProg(p) {
  if (!(p >= 0)) return; XR.p = Math.max(XR.p, Math.min(1, p));
  const el = (performance.now() - XR.t0) / 1000;
  if (XR.p > 0.03 && el > 0.8) { const left = el * (1 - XR.p) / XR.p; XR.eta = XR.eta == null ? left : XR.eta + (left - XR.eta) * 0.25; }
}
function xrFmt(s) { s = Math.max(0, Math.round(s)); return s < 60 ? `quedan ${s} s` : `quedan ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; }
function xrLoop() {
  // el número sube suave hacia el progreso real (sin saltos)
  XR.shown += (XR.p - XR.shown) * 0.18; if (XR.p - XR.shown < 0.002) XR.shown = XR.p;
  const pc = Math.floor(XR.shown * 100), off = (1 - XR.shown) * 326.73;
  const sub = XR.p < 0.01 ? 'Preparando…' : XR.eta == null ? 'Calculando…' : XR.eta < 1.5 ? 'Terminando…' : xrFmt(XR.eta);
  for (const o of XR.el) { if (!o) continue; const b = o.querySelector('b'), sp = o.querySelector('span'), c = o.querySelector('.xr-fg');
    const t = pc + ' %'; if (b.textContent !== t) b.textContent = t; if (sp.textContent !== sub) sp.textContent = sub; c.style.strokeDashoffset = off.toFixed(1); }
  if (XR.eta != null && XR.p > 0) XR.eta = Math.max(0, XR.eta - 1 / 60);
  XR.raf = requestAnimationFrame(xrLoop);
}
function xrEnd(ok) {
  cancelAnimationFrame(XR.raf);
  for (const o of XR.el) { if (!o) continue;
    if (ok) { o.classList.add('done'); o.querySelector('b').textContent = '✓'; o.querySelector('span').textContent = 'Listo'; o.querySelector('.xr-fg').style.strokeDashoffset = '0'; setTimeout(() => { o.hidden = true; o.classList.remove('done'); }, 1100); }
    else o.hidden = true; }
}
