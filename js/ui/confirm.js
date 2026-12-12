import { openLayer, closeLayer } from '../core/navigation.js';

/**
 * Promise-based confirmation dialog — replaces three hand-wired copies of the same markup
 * and every native alert()/confirm() (which block the UI thread and look foreign in a PWA).
 *
 *   if (await confirmDialog({ title: 'Log Out?', body: '…', okLabel: 'Log Out' })) …
 */
let overlay, refs, resolver = null, result = false;

function build() {
  overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="confirm-box">
      <div class="confirm-icon"><i class="fa-solid"></i></div>
      <div class="confirm-title"></div>
      <div class="confirm-body"></div>
      <div class="confirm-actions">
        <button type="button" class="confirm-cancel"></button>
        <button type="button" class="confirm-ok"></button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  refs = {
    icon: overlay.querySelector('.confirm-icon i'),
    title: overlay.querySelector('.confirm-title'),
    body: overlay.querySelector('.confirm-body'),
    cancel: overlay.querySelector('.confirm-cancel'),
    ok: overlay.querySelector('.confirm-ok'),
  };
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeLayer(); });
  refs.cancel.addEventListener('click', () => closeLayer());
  refs.ok.addEventListener('click', () => { result = true; closeLayer(); });
}

function settle(value) {
  const r = resolver; resolver = null;
  r?.(value);
}

export function confirmDialog({ title, body, okLabel = 'OK', cancelLabel = 'Cancel', icon = 'fa-trash-can' }) {
  if (!overlay) build();
  refs.title.textContent = title;
  refs.body.textContent = body;
  refs.ok.textContent = okLabel;
  refs.cancel.textContent = cancelLabel;
  refs.icon.className = `fa-solid ${icon}`;
  result = false;
  settle(false);                       // a previous dialog that is still pending counts as dismissed
  return new Promise((resolve) => {
    resolver = resolve;
    openLayer(() => { overlay.classList.remove('visible'); const r = result; result = false; settle(r); });
    requestAnimationFrame(() => overlay.classList.add('visible'));
    refs.cancel.focus({ preventScroll: true });
  });
}
