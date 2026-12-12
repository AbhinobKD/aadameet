import { initTheme } from './core/theme.js';
import { restoreSession, getUser, authEvents } from './core/auth.js';
import { initNavigation, navigate, resetToRoot, armExitGuard } from './core/navigation.js';
import { toast } from './core/toast.js';
import { createViewManager } from './core/view-manager.js';
import { startDevices, stopDevices, refreshIfStale } from './core/device-service.js';
import { watchLifecycle } from './core/mqtt-service.js';
import { registerServiceWorker, updater } from './core/pwa.js';

import { createLandingView } from './views/landing/index.js';
import { createLoginView } from './views/login/index.js';
import { createDashboardView } from './views/dashboard/index.js';
import { createControlView } from './views/control/index.js';
import { createWifiView } from './views/wifi/index.js';
import { hasSavedAccount } from './core/auth.js';

/* ── route table ─────────────────────────────────────────────────────────
   One place that says which URL shows which view. Dashboard sub-sections are routes too, which is what
   makes Back / "return to the exact same place" work with the browser history instead of fighting it. */
const dec = decodeURIComponent;
const ROUTES = [
  { re: /^\/welcome$/,          view: 'landing',   auth: false, level: 0, params: () => ({}) },
  { re: /^\/login$/,            view: 'login',     auth: false, level: 0, params: () => ({}) },
  { re: /^\/home$/,             view: 'dashboard', auth: true,  level: 0, params: () => ({ section: 'home' }) },
  { re: /^\/rooms$/,            view: 'dashboard', auth: true,  level: 0, params: () => ({ section: 'rooms' }) },
  { re: /^\/rooms\/([^/]+)$/,   view: 'dashboard', auth: true,  level: 0, params: (m) => ({ section: 'room', roomId: dec(m[1]) }) },
  { re: /^\/device\/([^/]+)$/,  view: 'control',   auth: true,  level: 1, params: (m) => ({ deviceId: dec(m[1]) }) },
  { re: /^\/setup$/,            view: 'wifi',      auth: true,  level: 1, params: () => ({}) },
];
function match(path) {
  for (const route of ROUTES) {
    const m = path.match(route.re);
    if (m) return { route, m };
  }
  return null;
}
const levelOf = (path) => match(path)?.route.level ?? 0;

/** Where to land when no (valid) route is given. */
const defaultPath = () => getUser() ? '/home' : (hasSavedAccount() ? '/login' : '/welcome');

const root = document.getElementById('app');
const views = createViewManager(root, {
  landing: createLandingView,
  login: createLoginView,
  dashboard: createDashboardView,
  control: createControlView,
  wifi: createWifiView,
});

function onRoute(path, { direction = 'fade' } = {}) {
  const hit = match(path);
  if (!hit) { navigate(defaultPath(), { replace: true }); return; }
  const { route, m } = hit;
  const user = getUser();
  if (route.auth && !user) { resetToRoot('/login'); return; }                          // guard: no session → login becomes the only entry
  if (!route.auth && user) { navigate('/home', { replace: true }); return; }           // already signed in
  document.documentElement.style.setProperty('--update-bottom', route.view === 'dashboard' ? '100px' : '16px');
  document.documentElement.dataset.screen = route.auth ? 'app' : 'auth';
  views.show(route.view, route.params(m), direction);
  updater.refreshBanner();
}

/* ── session ↔ data connection ───────────────────────────────────────── */
authEvents.on('login', (user) => startDevices(user));
authEvents.on('logout', () => { stopDevices(); views.all().dashboard?.reset?.(); });

/* ── boot ────────────────────────────────────────────────────────────── */
function boot() {
  initTheme();
  const user = restoreSession();
  if (user) startDevices(user);                    // start talking to the broker while the first screen renders

  const initial = initNavigation({ route: onRoute, level: levelOf, exitHint: () => toast('Press back again to exit') });
  if (match(initial)) onRoute(initial, { direction: 'none' });
  else navigate(defaultPath(), { replace: true });
  armExitGuard();                                  // dashboard root: first Back warns, second leaves the app

  watchLifecycle(() => refreshIfStale());
  registerServiceWorker();

  requestAnimationFrame(() => {
    const boot = document.getElementById('boot');
    boot?.classList.add('is-done');
    setTimeout(() => boot?.remove(), 300);
  });
}

boot();
