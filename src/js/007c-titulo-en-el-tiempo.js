/* ---------- el título en el tiempo: desde cuándo hasta cuándo se ve, y su animación de entrada y de salida ----------
   Por defecto se ve todo el clip y sin animación (como siempre). En la línea de tiempo se puede mover y acortar,
   y en la pestaña «Texto» se elige la animación. Se guarda en trk.title: a (empieza), b (acaba), ain / aout (animaciones). */
const TT_ANIMS = [['none', 'Ninguna'], ['fade', 'Aparecer'], ['pop', 'Saltar'], ['up', 'Subir'], ['zoom', 'Acercar']];
const TT_D = 0.35;
function ttRange() {
  const D = Math.max(0.1, totalDur() || 0), tr = trk.title || {};
  const a = Math.max(0, Math.min(D - 0.1, +tr.a || 0)), b = tr.b == null ? D : Math.max(a + 0.1, Math.min(D, +tr.b));
  return [a, b];
}
const ttWhole = () => { const tr = trk.title || {}; return !(+tr.a > 0) && tr.b == null; };
function ttAnimAt(T) {
  const tr = trk.title || {}, [a, b] = ttRange();
  if (!ttWhole() && (T < a - 1e-4 || T >= b)) return null;
  let al = 1, sc = 1, dy = 0, moving = false;
  const ap = (k, p) => {
    if (!k || k === 'none' || p >= 1) return; moving = true; p = Math.max(0, p);
    const e = 1 - Math.pow(1 - p, 3);
    if (k === 'fade') al *= e;
    else if (k === 'pop') { al *= Math.min(1, p * 2.5); const c = 1.7, q = p - 1; sc *= 0.55 + 0.45 * (1 + (c + 1) * q * q * q + c * q * q); }
    else if (k === 'up') { al *= e; dy += (1 - e) * 70; }
    else if (k === 'zoom') { al *= e; sc *= 1.3 - 0.3 * e; }
  };
  ap(tr.ain, (T - a) / TT_D); ap(tr.aout, (b - T) / TT_D);
  return { al, sc, dy, key: moving ? al.toFixed(3) + ',' + sc.toFixed(3) + ',' + dy.toFixed(1) : '1' };
}
