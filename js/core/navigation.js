/**
 * History-backed navigation + "layers" + Android-style exit handling.
 *
 *  • Routes are hash paths (#/home, #/rooms/room_123, #/device/AADA-1 …) pushed onto the real browser
 *    history, so the system Back gesture / button walks back through the app exactly like a native app —
 *    no page reloads, and the previous view (still mounted) reappears in the exact state it was left.
 *
 *  • A "layer" is transient UI that Back must dismiss before navigating (bottom sheet, popover, dialog).
 *    Opening one pushes a history entry; Back (or tapping the scrim) pops it. One layer at a time.
 *
 *  • Exit handling. The dashboard is the root of the app. Auth screens (welcome/login) REPLACE each other
 *    instead of stacking, so on them a single Back leaves the app. On the dashboard root the first Back
 *    shows "Press back again to exit" and a second Back within 2 s leaves — implemented with one guard
 *    history entry kept above the root.
 *
 *  `stack[i]` mirrors the route of history entry i (persisted for the tab), which lets us jump straight back
 *  to an earlier screen (popTo) instead of pushing duplicates that would create "dead" Back presses.
 */
import { session } from './storage.js';

const STACK_KEY = 'nav_stack';
const EXIT_WINDOW_MS = 2000;
const ROOT = '/home';

let onRoute = () => {};
let onExitHint = () => {};
let levelOf = () => 0;
let idx = 0;
let current = '/';
let stack = [];
let layer = null;
let waiters = [];
let lastExitPress = 0;
let pendingReset = null;
let armListening = false;

const parsePath = () => {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
};
const direction = (from, to) => {
  const a = levelOf(from), b = levelOf(to);
  return b > a ? 'forward' : b < a ? 'back' : 'fade';
};
const settle = () => { const w = waiters; waiters = []; w.forEach(fn => fn()); };
function silentClose() {
  const l = layer; layer = null;
  try { l?.close(); } catch (e) { console.error('[layer.close]', e); }
  settle();
}
function remember(i, path) {
  stack = stack.slice(0, i);
  stack[i] = path;
  session.setJSON(STACK_KEY, stack);
}

export function initNavigation({ route, level, exitHint }) {
  onRoute = route; levelOf = level; onExitHint = exitHint || onExitHint;
  const st = history.state;
  idx = st && Number.isInteger(st.idx) ? st.idx : 0;
  history.replaceState({ idx, layer: false }, '', location.href); // any layer from before a reload is gone
  current = parsePath();
  stack = session.getJSON(STACK_KEY, []);
  if (!Array.isArray(stack) || stack[idx] !== current) stack = [];
  stack[idx] = current;
  session.setJSON(STACK_KEY, stack);
  window.addEventListener('popstate', onPop);
  return current;
}

/**
 * Keep one guard entry above the dashboard root so the first Back can be intercepted.
 * Chrome ignores (skips) history entries a page adds before the user has ever touched it, so when there
 * has been no interaction yet we wait for the first tap/key and arm then.
 */
export function armExitGuard() {
  if (!(idx === 0 && current === ROOT && !layer)) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) { armOnFirstInteraction(); return; }
  idx = 1;
  history.pushState({ idx, layer: false }, '', location.href);
  remember(1, ROOT);
}
function armOnFirstInteraction() {
  if (armListening) return;
  armListening = true;
  const fire = () => {
    window.removeEventListener('pointerup', fire, true);
    window.removeEventListener('keydown', fire, true);
    armListening = false;
    setTimeout(armExitGuard, 0);
  };
  window.addEventListener('pointerup', fire, true);
  window.addEventListener('keydown', fire, true);
}

function onPop(e) {
  const st = e.state || { idx: 0, layer: false };
  const from = idx;
  idx = Number.isInteger(st.idx) ? st.idx : 0;
  const path = parsePath();

  if (pendingReset !== null && idx === 0) {            // arrived at the bottom of the stack for resetToRoot()
    const target = pendingReset; pendingReset = null;
    history.replaceState({ idx: 0, layer: false }, '', '#' + target);
    stack = []; remember(0, target);
    current = target;
    onRoute(target, { direction: 'fade', replace: true });
    armExitGuard();
    return;
  }

  if (layer) {                       // Back pressed while a sheet/dialog was open → just close it
    silentClose();
    if (path === current) return;
  } else if (st.layer) {             // landed on a stale layer entry (Forward) → neutralise it
    history.replaceState({ idx, layer: false }, '', location.href);
    if (path === current) return;
  }

  // Back from the dashboard root: first press warns, second press (within the window) leaves the app.
  if (idx === 0 && path === ROOT && from > 0 && current === ROOT) {
    const now = Date.now();
    if (now - lastExitPress < EXIT_WINDOW_MS) { lastExitPress = 0; history.back(); return; }
    lastExitPress = now;
    onExitHint();
    idx = 1;
    history.pushState({ idx, layer: false }, '', location.href);
    remember(1, ROOT);
    return;
  }

  if (path === current) return;
  const dir = direction(current, path);
  current = path;
  stack[idx] = path;
  onRoute(path, { direction: dir, popped: true });
  armExitGuard();
}

export const currentPath = () => current;
export const canGoBack = () => idx > 0;
export const hasLayer = () => !!layer;

export function navigate(path, { replace = false } = {}) {
  const url = '#' + path;
  if (layer) {                       // the layer's history entry simply becomes the new route entry
    silentClose();
    history.replaceState({ idx, layer: false }, '', url);
  } else if (replace) {
    history.replaceState({ idx, layer: false }, '', url);
  } else {
    idx += 1;
    history.pushState({ idx, layer: false }, '', url);
  }
  remember(idx, path);
  if (path === current) return;
  const dir = replace ? 'fade' : direction(current, path);
  current = path;
  onRoute(path, { direction: dir, replace });
  armExitGuard();
}

/** Back one step; if the app was entered deep (cold start / deep link) go to `fallback` instead. */
export function back(fallback = ROOT) {
  if (layer) { closeLayer(); return; }
  if (idx > 0) history.back();
  else navigate(fallback, { replace: true });
}

/**
 * Return to an earlier screen that is already in the history (e.g. the Home tab while on Rooms) by
 * stepping back to it, so no duplicate entries pile up. Falls back to replacing the current entry.
 */
export function popTo(path) {
  if (layer) silentClose();
  for (let j = idx - 1; j >= 0; j--) {
    if (stack[j] === path) { history.go(j - idx); return; }
  }
  navigate(path, { replace: true });
}

/**
 * Make `path` the bottom (and only) entry of the app's history — used for logout / session expiry so that
 * Back from the login screen leaves the app instead of wandering through stale dashboard entries.
 */
export function resetToRoot(path) {
  if (layer) silentClose();
  if (idx === 0) {
    history.replaceState({ idx: 0, layer: false }, '', '#' + path);
    stack = []; remember(0, path);
    if (path !== current) { current = path; onRoute(path, { direction: 'fade', replace: true }); }
    return;
  }
  pendingReset = path;
  history.go(-idx);
  setTimeout(() => {                 // history.go() did nothing (e.g. embedded webview) → fall back to replace
    if (pendingReset === path) { pendingReset = null; navigate(path, { replace: true }); }
  }, 800);
}

/** Register transient UI. `close` must hide it without touching history. */
export function openLayer(close) {
  if (layer) {                       // swap: sheet → sheet, sheet → dialog …
    const old = layer; layer = { close };
    try { old.close(); } catch (e) { console.error(e); }
    return;
  }
  idx += 1;
  history.pushState({ idx, layer: true }, '', location.href);
  remember(idx, current);
  layer = { close };
}

/** Dismiss the current layer through history so Back and UI-close stay in sync. */
export function closeLayer() {
  if (!layer) return Promise.resolve();
  const target = layer;              // the safety timer below must only ever close THIS layer
  return new Promise((resolve) => {
    waiters.push(resolve);
    history.back();
    setTimeout(() => { if (layer === target) silentClose(); }, 400); // history.back() was a no-op — close anyway
  });
}
