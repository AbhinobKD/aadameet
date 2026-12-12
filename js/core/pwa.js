import { createEmitter } from './emitter.js';
import { APP_VERSION, BUILD_ID } from './version.js';

/**
 * Service-worker registration + in-app updater.
 *
 * How an update reaches a user:
 *   1. You push → the deploy workflow stamps a new build id into sw.js → the browser sees sw.js changed.
 *   2. The app looks for that automatically (on launch, when brought back to the foreground, every 30 min)
 *      and on demand (Settings → Check for updates).
 *   3. The new version downloads in the background and WAITS. Nothing changes under the user's fingers.
 *   4. The user taps "Update" (banner or Settings) → the new worker takes over → the app reloads once.
 *
 * States:  idle | checking | uptodate | available | installing | offline | error | unsupported
 */
const emitter = createEmitter();
const POLL_MS = 30 * 60 * 1000;
const supported = 'serviceWorker' in navigator;

let registration = null;
let waiting = null;
let state = supported ? 'idle' : 'unsupported';
let lastChecked = 0;
let bannerEl = null;
let bannerDismissed = false;
let resetTimer = null;

function setState(next) {
  state = next;
  emitter.emit('state', next);
  if (next === 'available') showBanner(); else hideBanner();
  clearTimeout(resetTimer);
  if (next === 'uptodate' || next === 'offline' || next === 'error') {
    resetTimer = setTimeout(() => { if (state === next) setState(waiting ? 'available' : 'idle'); }, 6000);
  }
}

export const updater = {
  on: emitter.on.bind(emitter),
  get state() { return state; },
  get supported() { return supported; },
  get lastChecked() { return lastChecked; },
  version: { app: APP_VERSION, build: BUILD_ID },

  /** Ask the server whether a newer version exists; resolves with the resulting state. */
  async check() {
    if (!supported || !registration) { setState('unsupported'); return state; }
    if (waiting) { setState('available'); return state; }
    if (state === 'checking' || state === 'installing') return state;
    if (!navigator.onLine) { setState('offline'); return state; }
    setState('checking');
    try {
      await registration.update();
      const worker = registration.installing || registration.waiting;
      if (worker && worker.state === 'installing') {                  // a new version is downloading — wait for it
        await new Promise((resolve) => {
          const done = () => { if (worker.state !== 'installing') { worker.removeEventListener('statechange', done); resolve(); } };
          worker.addEventListener('statechange', done);
          setTimeout(resolve, 30000);
        });
      }
      lastChecked = Date.now();
      waiting = registration.waiting || null;
      setState(waiting ? 'available' : 'uptodate');
    } catch (err) {
      console.warn('[update] check failed', err);
      setState('error');
    }
    return state;
  },

  /** Called by the app after each navigation: show/hide the banner for the screen that is now visible. */
  refreshBanner() { if (state === 'available') showBanner(); else hideBanner(); },

  /** Activate the downloaded version. The page reloads itself once the new worker takes control. */
  apply() {
    if (!waiting) return;
    setState('installing');
    waiting.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => { if (state === 'installing') location.reload(); }, 4000);   // safety net
  },
};

export function registerServiceWorker() {
  if (!supported) return;

  // Only reload when an *update* takes over. On the very first install the worker simply claims the
  // page (there was no previous controller) — reloading then would flash the app for no reason.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  const start = async () => {
    try {
      registration = await navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' });
      const adopt = (worker) => { if (navigator.serviceWorker.controller) { waiting = worker; bannerDismissed = false; setState('available'); } };
      if (registration.waiting) adopt(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => { if (worker.state === 'installed') adopt(worker); });
      });
      const quietCheck = () => { if (state === 'idle') registration.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') quietCheck(); });
      setInterval(quietCheck, POLL_MS);
    } catch (err) {
      console.warn('[SW] registration failed', err);
      setState('unsupported');
    }
  };
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
}

/* ── automatic banner: shown when an update has been downloaded; dismissible, never blocks the UI ── */
const onAuthScreen = () => document.documentElement.dataset.screen === 'auth';   // set by app.js on every route

function showBanner() {
  if (bannerDismissed || onAuthScreen()) return;                  // never on welcome/login — it waits until you're inside the app
  if (!bannerEl) {
    bannerEl = document.createElement('div');
    bannerEl.className = 'update-banner';
    bannerEl.setAttribute('role', 'status');
    bannerEl.innerHTML = '<span>A new version is ready</span><button type="button" class="update-go">Update</button><button type="button" class="update-dismiss" aria-label="Dismiss"><i class="fa-solid fa-xmark"></i></button>';
    bannerEl.querySelector('.update-go').addEventListener('click', () => updater.apply());
    bannerEl.querySelector('.update-dismiss').addEventListener('click', () => { bannerDismissed = true; hideBanner(); });
    document.body.appendChild(bannerEl);
  }
  requestAnimationFrame(() => bannerEl.classList.add('show'));
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => hideBanner(), 15000);       // gets out of the way by itself; Settings keeps the indicator
}
function hideBanner() { bannerEl?.classList.remove('show'); }
