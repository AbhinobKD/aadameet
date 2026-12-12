/* Registers the one service worker (sw.js) as soon as the page loads, so the app can start offline and the stream helper is ready before the first video. */
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
