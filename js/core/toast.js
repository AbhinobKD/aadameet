import { escapeHtml } from './dom.js';

let toastEl, offlineEl;
let toastTimer, offlineTimer;

function ensure() {
  if (toastEl) return;
  toastEl = document.createElement('div');
  toastEl.className = 'toast';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  offlineEl = document.createElement('div');
  offlineEl.className = 'offline-toast-wrap';
  offlineEl.setAttribute('role', 'status');
  document.body.append(toastEl, offlineEl);
}

/** Views set how far above the screen bottom toasts float (dashboard sits above its nav bar). */
export function setToastOffset(px) { ensure(); toastEl.style.setProperty('--toast-bottom', px + 'px'); }

export function toast(message, type = 'default') {
  ensure();
  toastEl.textContent = message;
  toastEl.className = 'toast show' + (type === 'warn' ? ' toast-warn' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

/** "Offline · Last known: ON" pill. */
export function offlineToast(lastPower) {
  ensure();
  const cls = lastPower === 'ON' ? 'badge-on' : lastPower === 'OFF' ? 'badge-off' : 'badge-unknown';
  const label = lastPower === 'ON' || lastPower === 'OFF' ? lastPower : 'Unknown';
  offlineEl.innerHTML = `
    <div class="offline-toast-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
    <div class="offline-toast-body">
      <span class="offline-toast-title">Offline</span>
      <span class="offline-toast-sub">· Last known:</span>
    </div>
    <div class="offline-toast-badge ${cls}">${escapeHtml(label)}</div>`;
  offlineEl.classList.remove('show');
  requestAnimationFrame(() => requestAnimationFrame(() => offlineEl.classList.add('show')));
  clearTimeout(offlineTimer);
  offlineTimer = setTimeout(() => offlineEl.classList.remove('show'), 2800);
}
