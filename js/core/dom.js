export const qs = (root, sel) => root.querySelector(sel);
export const qsa = (root, sel) => Array.from(root.querySelectorAll(sel));
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ESC[ch]);
}

/**
 * Event delegation driven by `data-action="name"` attributes — replaces every inline onclick="…".
 * handlers[name](element, event). Returns an unbind function.
 */
export function bindActions(root, handlers, type = 'click') {
  const listener = (event) => {
    const el = event.target.closest('[data-action]');
    if (!el || !root.contains(el)) return;
    const fn = handlers[el.dataset.action];
    if (fn) fn(el, event);
  };
  root.addEventListener(type, listener);
  return () => root.removeEventListener(type, listener);
}

/**
 * Delegated long-press. Fires `onLongPress(el, event)` after `duration` ms of stationary press on
 * an element matching `selector` and swallows the click that follows, so the tap handler doesn't also run.
 */
export function bindLongPress(root, selector, onLongPress, { duration = 450, tolerance = 10, ignore = '' } = {}) {
  let timer = null, fired = false, sx = 0, sy = 0;
  const cancel = () => { clearTimeout(timer); timer = null; };
  root.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target.closest(selector);
    if (!el || (ignore && e.target.closest(ignore))) return;
    fired = false; sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => { fired = true; timer = null; onLongPress(el, e); }, duration);
  });
  root.addEventListener('pointermove', (e) => {
    if (timer && (Math.abs(e.clientX - sx) > tolerance || Math.abs(e.clientY - sy) > tolerance)) cancel();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => root.addEventListener(t, cancel));
  // Android fires `contextmenu` on long-press; keep the OS menu away from cards.
  root.addEventListener('contextmenu', (e) => { if (e.target.closest(selector)) e.preventDefault(); });
  root.addEventListener('click', (e) => {
    if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; }
  }, true);
}

export function html(strings, ...values) {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? values[i] : ''), '');
}
