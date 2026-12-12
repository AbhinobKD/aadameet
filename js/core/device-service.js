import { mqttService } from './mqtt-service.js';
import { topicsFor } from './topics.js';
import { TIMING } from './config.js';
import { createEmitter } from './emitter.js';

/**
 * Device domain layer: owns the device list, per-device online/power state and the MQTT protocol.
 * Views never touch topics — they read state and call commands, then re-render from events.
 *
 * Events: 'devices'            list changed / list-received flag changed
 *         'online'  (id)       online text for a device changed
 *         'power'   (id)       confirmed ON/OFF state changed
 *         'pending' (id)       a command started / finished waiting for confirmation
 *         'command-timeout' (id)
 *         'connection' (state)
 */
const emitter = createEmitter();
export const deviceEvents = { on: emitter.on.bind(emitter) };

const CHECKING = 'Checking...';
const s = {
  user: null, topics: null,
  devices: [], listReceived: false,
  online: Object.create(null),   // id → 'Checking...' | 'offline' | <device-provided text>
  power: Object.create(null),    // id → 'ON' | 'OFF'
  pending: Object.create(null),  // id → { command, since }
  rmvVersion: 0,
};
const checkTimers = {};
const pendingTimers = {};
let listTimer = null;
let lastPoll = 0;
let unsub = [];

/* ── read API ─────────────────────────────────────────────────────────── */
export const deviceState = {
  devices: () => s.devices,
  listReceived: () => s.listReceived,
  hasDevice: (id) => s.devices.some(d => d.device_id === id),
  onlineText: (id) => s.online[id] || 'offline',
  isChecking: (id) => s.online[id] === CHECKING,
  isOnline: (id) => { const t = s.online[id]; return !!t && t !== 'offline' && t !== CHECKING; },
  power: (id) => s.power[id] || null,
  pending: (id) => s.pending[id] || null,
  /** What the UI should show right now: the awaited state while a command is in flight, else the last confirmed one. */
  effectivePower: (id) => s.pending[id] ? (s.pending[id].command === '1' ? 'ON' : 'OFF') : (s.power[id] || null),
  onlineCount: () => s.devices.filter(d => deviceState.isOnline(d.device_id)).length,
};

/* ── lifecycle ────────────────────────────────────────────────────────── */
export function startDevices(user) {
  stopDevices(false);
  s.user = user; s.topics = topicsFor(user);
  unsub = [
    mqttService.on('connect', onConnect),
    mqttService.on('message', onMessage),
    mqttService.on('status', (st) => {
      if (st === 'disconnected') s.listReceived = s.devices.length > 0 ? s.listReceived : false;
      emitter.emit('connection', st);
      emitter.emit('devices');
    }),
  ];
  mqttService.connect();
}

export function stopDevices(disconnect = true) {
  unsub.forEach(fn => fn()); unsub = [];
  clearTimeout(listTimer);
  Object.values(checkTimers).forEach(clearTimeout);
  Object.values(pendingTimers).forEach(clearTimeout);
  for (const k of Object.keys(checkTimers)) delete checkTimers[k];
  for (const k of Object.keys(pendingTimers)) delete pendingTimers[k];
  s.devices = []; s.listReceived = false; s.rmvVersion = 0;
  for (const m of [s.online, s.power, s.pending]) for (const k of Object.keys(m)) delete m[k];
  s.user = null; s.topics = null;
  if (disconnect) mqttService.disconnect();
}

function onConnect() {
  s.listReceived = false;
  emitter.emit('devices');
  mqttService.subscribe(s.topics.fetch);
  mqttService.subscribe(s.topics.removeDevices);
  s.devices.forEach(d => subscribeDevice(d.device_id));
  clearTimeout(listTimer);
  listTimer = setTimeout(() => {           // no list arrived → this account really has no devices
    if (s.devices.length === 0) { s.listReceived = true; emitter.emit('devices'); }
  }, TIMING.deviceListMs);
  if (s.devices.length) checkAll();
}

function subscribeDevice(id) {
  mqttService.subscribe(s.topics.status(id));
  mqttService.subscribe(s.topics.online(id));
}
export const ensureSubscribed = (id) => { if (s.topics) subscribeDevice(id); };

/* ── inbound ──────────────────────────────────────────────────────────── */
function setDevices(list) {
  clearTimeout(listTimer);
  s.devices = list.filter(d => d && typeof d.device_id === 'string');
  s.listReceived = true;
  emitter.emit('devices');
  s.devices.forEach(d => subscribeDevice(d.device_id));
  checkAll();
}

function onMessage(topic, raw) {
  if (!s.topics) return;
  const parts = topic.split('/');
  const last = parts[parts.length - 1];
  const id = parts[parts.length - 2];
  const text = raw.trim();

  if (last === 'fetch' || last === 'rmvdevice') {
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { /* not JSON */ } }
    if (data && typeof data === 'object') {
      if (typeof data.rmv_device_list_version === 'number' && data.rmv_device_list_version >= s.rmvVersion) {
        s.rmvVersion = data.rmv_device_list_version;
      }
    }
    if (last === 'fetch') {
      // empty payload, "{}" or anything without a device_list means zero devices
      setDevices(data && Array.isArray(data.device_list) ? data.device_list : []);
    }
    return;
  }

  if (last === 'OF') {
    const lower = text.toLowerCase();
    if (!text || lower === 'check_status') return;     // our own poll echoed back / retained clear
    clearTimeout(checkTimers[id]); delete checkTimers[id];
    s.online[id] = lower === 'offline' ? 'offline' : text;
    emitter.emit('online', id);
    return;
  }

  if (last === 'status') {
    const v = text.toUpperCase();
    if (v !== 'ON' && v !== 'OFF') return;
    const wasPending = !!s.pending[id];
    s.power[id] = v;
    if (wasPending) {
      clearTimeout(pendingTimers[id]); delete pendingTimers[id]; delete s.pending[id];
      // an answer to our command is proof of life even if the last poll said otherwise
      if (!deviceState.isOnline(id)) { s.online[id] = 'Online'; emitter.emit('online', id); }
      emitter.emit('pending', id);
    }
    emitter.emit('power', id);
  }
}

/* ── commands ─────────────────────────────────────────────────────────── */
export function check(id) {
  if (!s.topics || !mqttService.connected) return;
  s.online[id] = CHECKING;
  emitter.emit('online', id);
  clearTimeout(checkTimers[id]);
  mqttService.publish(s.topics.online(id), 'check_status');
  checkTimers[id] = setTimeout(() => {
    if (s.online[id] === CHECKING) { s.online[id] = 'offline'; emitter.emit('online', id); }
  }, TIMING.statusCheckMs);
}

export function checkAll() {
  if (!mqttService.connected) return;
  lastPoll = Date.now();
  s.devices.forEach(d => check(d.device_id));
}

/** Called when the app returns to the foreground. */
export function refreshIfStale() {
  if (s.devices.length && Date.now() - lastPoll > TIMING.staleStatusMs) checkAll();
}

/** Re-subscribe + re-poll everything (manual "Refresh Devices"). */
export function refreshAll() {
  s.devices.forEach(d => subscribeDevice(d.device_id));
  checkAll();
}

/** @returns {{ok:boolean, reason?:'disconnected'|'offline'|'pending'}} */
export function setPower(id, on, { allowChecking = false } = {}) {
  if (!mqttService.connected) return { ok: false, reason: 'disconnected' };
  const reachable = deviceState.isOnline(id) || (allowChecking && deviceState.isChecking(id));
  if (!reachable) return { ok: false, reason: 'offline' };
  if (s.pending[id]) return { ok: false, reason: 'pending' };
  const command = on ? '1' : '0';
  mqttService.publish(s.topics.control(id), command);
  s.pending[id] = { command, since: Date.now() };
  pendingTimers[id] = setTimeout(() => {
    delete pendingTimers[id]; delete s.pending[id];
    emitter.emit('pending', id);
    emitter.emit('command-timeout', id);
    check(id);                       // find out what really happened instead of guessing "offline"
  }, TIMING.commandAckMs);
  emitter.emit('pending', id);
  return { ok: true };
}

/** @returns {{ok:boolean, reason?:string}} */
export function requestRemoval(ids) {
  if (!mqttService.connected) return { ok: false, reason: 'disconnected' };
  if (!s.topics) return { ok: false, reason: 'no-account' };
  const version = s.rmvVersion + 1;
  const payload = {
    source: `dashboard_${s.user.hashed_email}`,
    rmv_device_list_version: version,
    rmv_device_list: ids.map(device_id => ({ device_id })),
  };
  mqttService.publish(s.topics.removeDevices, JSON.stringify(payload), { qos: 1, retain: true });
  s.rmvVersion = version;
  return { ok: true };
}
