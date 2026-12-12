import { MQTT_CONFIG } from './config.js';
import { createEmitter } from './emitter.js';
import { TIMING } from './config.js';

/**
 * ONE shared broker connection for the whole app (the legacy app opened a new connection on every page).
 *
 * Events:  'status'  (state: 'connecting' | 'connected' | 'disconnected')
 *          'connect' ()            – fired on every (re)connect, after subscriptions are re-sent
 *          'message' (topic, text)
 */
const emitter = createEmitter();
const subscriptions = new Set();
let client = null;
let state = 'disconnected';
let hiddenAt = 0;
const DEBUG = new URLSearchParams(location.search).has('mqttdebug');

const log = (...a) => { if (DEBUG) console.log('%c[MQTT]', 'color:#0a84ff;font-weight:700', ...a); };
function setState(next) {
  if (state === next) return;
  state = next;
  emitter.emit('status', next);
}

function subscribeNow(topic) {
  client.subscribe(topic, { qos: 0 }, (err) => { if (err) console.warn('[MQTT] subscribe failed', topic, err); });
}

export const mqttService = {
  on: emitter.on.bind(emitter),
  get connected() { return !!client && client.connected; },
  get state() { return state; },

  connect() {
    if (client) return;
    if (!window.mqtt) { console.error('[MQTT] mqtt.js failed to load'); return; }
    setState('connecting');
    client = window.mqtt.connect(MQTT_CONFIG.url, {
      username: MQTT_CONFIG.username,
      password: MQTT_CONFIG.password,
      ...MQTT_CONFIG.options,
    });
    client.on('connect', () => {
      log('connected');
      subscriptions.forEach(subscribeNow);
      setState('connected');
      emitter.emit('connect');
    });
    client.on('message', (topic, payload) => {
      const text = payload.toString();
      log('←', topic, text);
      emitter.emit('message', topic, text);
    });
    client.on('reconnect', () => setState('connecting'));
    client.on('offline', () => setState('disconnected'));
    client.on('close', () => setState('disconnected'));
    client.on('error', (err) => { log('error', err?.message || err); });
  },

  disconnect() {
    if (!client) return;
    const c = client; client = null;
    subscriptions.clear();
    try { c.removeAllListeners(); c.end(true); } catch { /* already closed */ }
    setState('disconnected');
  },

  subscribe(topic) {
    subscriptions.add(topic);
    if (this.connected) subscribeNow(topic);
  },
  unsubscribe(topic) {
    subscriptions.delete(topic);
    if (this.connected) client.unsubscribe(topic);
  },

  /** Returns true when the message was handed to the socket. */
  publish(topic, payload, options = {}, done) {
    if (!this.connected) return false;
    log('→', topic, payload);
    client.publish(topic, String(payload), options, (err) => {
      if (err) console.warn('[MQTT] publish failed', topic, err);
      done?.(err || null);
    });
    return true;
  },

  /** Force a fresh socket (used when the app returns from the background). */
  reconnect() {
    if (!client) return;
    setState('connecting');
    try { client.reconnect(); } catch (e) { console.warn('[MQTT] reconnect failed', e); }
  },
};

/**
 * Mobile browsers freeze WebSockets in the background and often leave a half-dead socket behind.
 * On return to the foreground we verify (or rebuild) the connection and re-poll devices — this is
 * the main reason the old multi-page app showed stale "online" devices after being switched away from.
 */
export function watchLifecycle(onResume) {
  const resume = () => {
    if (!client) return;
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (!mqttService.connected || away > TIMING.resumeReconnectMs) mqttService.reconnect();
    onResume?.(away);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else resume();
  });
  window.addEventListener('online', resume);
  window.addEventListener('pageshow', (e) => { if (e.persisted) resume(); });
}
