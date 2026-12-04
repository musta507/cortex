/* ---------- botones laterales del ratón: atrás / adelante en la línea de tiempo ----------
   Un clic = 1 segundo (como Shift + ← / →); con Shift, un fotograma. Si lo mantienes pulsado, sigue avanzando.
   Hacen lo mismo que las flechas, así que valen en el panel del clip y en el editor avanzado. */
(function () {
  let rep = null, rep0 = null;
  const editing = () => typeof loaded !== 'undefined' && loaded && !(typeof exporting !== 'undefined' && exporting);
  const fire = (dir, frame) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: dir < 0 ? 'ArrowLeft' : 'ArrowRight', code: dir < 0 ? 'ArrowLeft' : 'ArrowRight', shiftKey: !frame, bubbles: true, cancelable: true }));
  const stop = () => { clearTimeout(rep0); clearInterval(rep); rep = rep0 = null; };
  const side = e => e.button === 3 || e.button === 4;
  window.addEventListener('mousedown', e => {
    if (!side(e) || !editing()) return;
    e.preventDefault(); e.stopPropagation(); stop();
    const dir = e.button === 3 ? -1 : 1, frame = e.shiftKey;
    fire(dir, frame);
    rep0 = setTimeout(() => { rep = setInterval(() => fire(dir, frame), frame ? 50 : 180); }, 380);
  }, true);
  // que el navegador no lo tome como «página anterior / siguiente»
  for (const ev of ['mouseup', 'auxclick']) window.addEventListener(ev, e => { if (side(e)) { stop(); if (editing()) { e.preventDefault(); e.stopPropagation(); } } }, true);
  window.addEventListener('blur', stop);
})();
