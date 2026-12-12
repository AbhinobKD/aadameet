import { openLayer, closeLayer, hasLayer } from '../core/navigation.js';

/**
 * Bottom-sheet controller for one view.
 *   markup:  <div class="overlay" data-role="overlay"></div>
 *            <div class="sheet" data-sheet="settings"> … </div>
 * Opening a sheet registers a history layer, so the Android Back gesture closes the sheet first
 * instead of leaving the screen. Opening a second sheet swaps it in place.
 */
export function createSheets(root) {
  const overlay = root.querySelector('[data-role="overlay"]');
  const all = () => root.querySelectorAll('[data-sheet]');
  let openName = null;

  function hide() {
    overlay.classList.remove('show');
    all().forEach(el => el.classList.remove('show'));
    openName = null;
  }
  overlay.addEventListener('click', () => closeLayer());

  return {
    open(name) {
      const el = root.querySelector(`[data-sheet="${name}"]`);
      if (!el) return;
      openLayer(hide);                 // swaps (and hides) any sheet that is currently open
      overlay.classList.add('show');
      el.classList.add('show');
      openName = name;
    },
    close: () => closeLayer(),
    get current() { return openName; },
    get isOpen() { return openName !== null && hasLayer(); },
    /** Hide without history (used internally when a layer is replaced). */
    _hide: hide,
  };
}
