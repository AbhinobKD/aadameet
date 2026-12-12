import { local, KEYS } from './storage.js';
import { createEmitter } from './emitter.js';

const emitter = createEmitter();
const THEME_COLORS = { dark: '#000000', light: '#F2F2F7' };
const systemQuery = window.matchMedia('(prefers-color-scheme: light)');

function stored() {
  // legacy builds wrote both `appTheme` and `theme`
  return local.get(KEYS.theme) || local.get(KEYS.legacyTheme);
}
function apply(theme) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = THEME_COLORS[theme];
  document.head.appendChild(meta);
  emitter.emit('change', theme);
}

export const getTheme = () => document.documentElement.getAttribute('data-theme') || 'dark';
export const onThemeChange = (fn) => emitter.on('change', fn);

/** Call once at boot. First launch follows the OS theme (and keeps following it until the user picks one). */
export function initTheme() {
  apply(stored() || (systemQuery.matches ? 'light' : 'dark'));
  systemQuery.addEventListener('change', (e) => { if (!stored()) apply(e.matches ? 'light' : 'dark'); });
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.theme && e.newValue) apply(e.newValue);
  });
}

export function setTheme(theme) {
  const root = document.documentElement;
  root.classList.add('theme-transitioning');
  local.set(KEYS.theme, theme);
  apply(theme);
  setTimeout(() => root.classList.remove('theme-transitioning'), 280);
}
export const toggleTheme = () => setTheme(getTheme() === 'dark' ? 'light' : 'dark');
