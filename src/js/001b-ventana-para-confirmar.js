/* ---------- ventana para confirmar (borrar, quitar…): un clic en el botón, aparece la ventana y aceptas o cancelas ----------
   Sustituye al «pulsa otra vez para borrar» y a las ventanitas del navegador. Enter acepta, Esc cancela. */
function askOk(msg, o = {}) {
  return new Promise(res => {
    const prev = document.activeElement, bk = document.createElement('div'); bk.className = 'ok-bk';
    bk.innerHTML = '<div class="ok-card" role="alertdialog" aria-modal="true" aria-labelledby="okT" aria-describedby="okD"><strong id="okT"></strong><p id="okD"></p><div class="ok-btns"><button type="button" class="ok-no">Cancelar</button><button type="button" class="ok-yes"></button></div></div>';
    bk.querySelector('#okT').textContent = o.title || msg; bk.querySelector('#okD').textContent = o.title ? msg : (o.note || ''); if (!bk.querySelector('#okD').textContent) bk.querySelector('#okD').remove();
    const yes = bk.querySelector('.ok-yes'); yes.textContent = o.ok || 'Borrar'; if (o.danger !== false) yes.classList.add('danger');
    const done = v => { document.removeEventListener('keydown', key, true); bk.remove(); try { prev && prev.focus && prev.focus(); } catch {} res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(true); } else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === yes ? bk.querySelector('.ok-no') : yes).focus(); } };
    bk.querySelector('.ok-no').onclick = () => done(false); yes.onclick = () => done(true);
    bk.addEventListener('pointerdown', e => { if (e.target === bk) done(false); });
    document.addEventListener('keydown', key, true); document.body.append(bk); yes.focus();
  });
}
