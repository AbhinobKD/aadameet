import { controlTemplate } from './template.js';
import { createFeatures } from './features.js';
import { bindActions, escapeHtml } from '../../core/dom.js';
import { back } from '../../core/navigation.js';
import { getTheme, toggleTheme, onThemeChange } from '../../core/theme.js';
import { haptics } from '../../core/haptics.js';
import { toast, setToastOffset } from '../../core/toast.js';
import { mqttService } from '../../core/mqtt-service.js';
import { deviceEvents, deviceState, setPower, check, ensureSubscribed } from '../../core/device-service.js';
import { roomsStore, roomsEvents, ROOM_EMOJIS } from '../../core/rooms-store.js';
import { createSheets } from '../../ui/sheets.js';

const PING_INTERVAL_MS = 8000;

export function createControlView() {
  const el = document.createElement('div');
  el.className = 'view v-control';
  el.dataset.level = '1';
  el.innerHTML = controlTemplate;

  const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
  const sheets = createSheets(el);
  const features = createFeatures({ el, ref, sheets });

  let deviceId = null;
  let active = false;
  let awaiting = false;            // we issued a command and are waiting for the device to confirm
  let settled = 'unknown';         // last settled reachability: 'online' | 'offline' | 'unknown'
  let emoji = '🏠';
  let createFromRoomSheet = true;
  let pingTimer = null;
  let refreshRotation = 0;

  /* ═══════════════ power / status rendering — one function derives the whole UI ═══════════════ */
  function paintPower() {
    if (!deviceId) return;
    const online = deviceState.isOnline(deviceId);
    const checking = deviceState.isChecking(deviceId);
    const power = deviceState.power(deviceId);
    const pending = deviceState.pending(deviceId);
    if (!checking) settled = online ? 'online' : 'offline';

    const sw = ref('powerSwitch'), msg = ref('statusMsg'), glow = ref('glow'), fade = ref('topFade');
    const card = ref('card'), row = ref('powerRow'), wrap = ref('powerWrap');
    const set = (switchCls, glowCls, fadeCls, text, msgCls, { on = false, checkingUi = false } = {}) => {
      sw.className = 'power-toggle-switch' + (switchCls ? ' ' + switchCls : '');
      glow.className = 'hero-glow' + (glowCls ? ' ' + glowCls : '');
      if (fadeCls) fade.className = 'status-top-fade ' + fadeCls;
      msg.textContent = text;
      msg.className = 'power-status-text ' + msgCls;
      card.classList.toggle('card-on', on);
      row.classList.toggle('row-on', on);
      wrap.classList.toggle('is-checking', checkingUi);
      sw.setAttribute('aria-checked', String(on));
    };
    sw.removeAttribute('data-last-known');

    if (pending) {
      set('toggle-pending', 'power-pending', null, `Turning ${pending.command === '1' ? 'ON' : 'OFF'}...`, 'status-pending');
    } else if (settled === 'offline') {
      set('disabled', 'power-offline', 'fade-offline',
        power ? `Last known: ${power} (offline)` : 'Device is offline', 'status-offline');
      if (power) sw.setAttribute('data-last-known', power);
    } else if (power === 'ON') {
      set('toggle-on', 'power-on', 'fade-on', 'Device is ON', 'status-on', { on: true });
    } else if (power === 'OFF') {
      set('', 'power-off', 'fade-off', 'Device is OFF', 'status-off');
    } else if (checking) {
      set('disabled', '', null, 'Checking device status...', 'status-checking', { checkingUi: true });
    } else {
      set('', '', null, 'Online', 'status-pending');
    }
  }

  function shake() {
    const sw = ref('powerSwitch');
    sw.classList.remove('shake'); void sw.offsetWidth; sw.classList.add('shake');
    setTimeout(() => sw.classList.remove('shake'), 400);
  }

  function togglePower() {
    const wantOn = deviceState.power(deviceId) !== 'ON';
    const res = setPower(deviceId, wantOn, { allowChecking: true });
    if (!res.ok) {
      if (res.reason === 'disconnected') { toast('Not connected to server', 'warn'); shake(); }
      else if (res.reason === 'offline') { toast('Device is offline', 'warn'); shake(); haptics.decline(); }
      return;
    }
    awaiting = true;
    haptics.power();
  }

  /* ═══════════════ header / connection ═══════════════ */
  function paintDevice() {
    const room = roomsStore.roomOfDevice(deviceId);
    ref('name').textContent = roomsStore.nameOf(deviceId);
    ref('labelTag').textContent = deviceId;
    const badge = ref('roomBadge');
    if (room) {
      ref('roomBadgeText').textContent = (room.emoji ? room.emoji + ' ' : '') + room.name;
      badge.style.display = 'inline-flex';
    } else badge.style.display = 'none';
  }
  const paintTheme = () => { ref('themeIcon').className = getTheme() === 'light' ? 'fa-solid fa-moon' : 'fa-solid fa-sun'; };

  function paintConnection() {
    const on = mqttService.connected;
    ref('connDot').className = 'conn-dot' + (on ? ' connected' : '');
    ref('connText').textContent = on ? 'Connected' : (mqttService.state === 'connecting' ? 'Connecting...' : 'Disconnected');
    if (on && active) startPing(); else { stopPing(); paintPing(null); }
  }

  function paintPing(ms) {
    const badge = ref('pingBadge');
    if (ms === null) { badge.className = 'ping-badge ping-fail'; ref('pingText').textContent = '—'; return; }
    ref('pingText').textContent = ms + ' ms';
    badge.className = 'ping-badge ' + (ms < 120 ? 'ping-good' : ms < 350 ? 'ping-slow' : 'ping-fail');
  }
  function measurePing() {
    const start = Date.now();
    const sent = mqttService.publish('aada/ping', 'ping', {}, (err) => paintPing(err ? null : Date.now() - start));
    if (!sent) paintPing(null);
  }
  function startPing() { if (pingTimer) return; measurePing(); pingTimer = setInterval(measurePing, PING_INTERVAL_MS); }
  function stopPing() { clearInterval(pingTimer); pingTimer = null; }

  /* ═══════════════ rename / rooms ═══════════════ */
  function renderRoomOptions() {
    const rooms = roomsStore.all();
    const current = roomsStore.roomOfDevice(deviceId);
    ref('roomCurrent').style.display = current ? 'flex' : 'none';
    ref('roomRemove').style.display = current ? 'block' : 'none';
    if (current) { ref('roomCurrentEmoji').textContent = current.emoji || '🏠'; ref('roomCurrentName').textContent = current.name; }
    ref('roomOptions').innerHTML = rooms.length
      ? rooms.map((room) => {
          const count = roomsStore.devicesInRoom(room.id).length;
          return `<div class="room-option ${current && current.id === room.id ? 'selected' : ''}" data-action="room-assign" data-room-id="${escapeHtml(room.id)}">
            <div class="room-option-icon">${escapeHtml(room.emoji || '🏠')}</div>
            <div class="room-option-name">${escapeHtml(room.name)}</div>
            <div class="room-option-count">${count} device${count !== 1 ? 's' : ''}</div>
            <i class="fa-solid fa-check room-option-check"></i></div>`;
        }).join('')
      : '<div class="empty-rooms"><i class="fa-solid fa-door-open"></i>No rooms yet.<br>Create one below.</div>';
  }
  function renderEmojiPicker() {
    ref('emojiPicker').innerHTML = ROOM_EMOJIS.map(e =>
      `<div class="emoji-btn ${e === emoji ? 'selected' : ''}" data-action="emoji-pick" data-emoji="${e}" role="button">${e}</div>`).join('');
  }

  const actions = {
    ...features.actions,
    back: () => { haptics.tap(); back('/home'); },
    theme: () => { haptics.tap(); toggleTheme(); },
    refresh: () => {
      haptics.tap();
      if (!mqttService.connected) { toast('Not connected to server', 'warn'); return; }
      const btn = ref('refreshBtn');
      refreshRotation += 180;
      btn.style.transition = 'transform 0.5s ease';
      btn.style.transform = `rotate(${refreshRotation}deg)`;
      check(deviceId);
    },
    power: () => togglePower(),
    'sheet-close': () => sheets.close(),

    'rename-open': () => {
      const input = ref('renameInput');
      input.value = roomsStore.hasCustomName(deviceId) ? roomsStore.nameOf(deviceId) : '';
      sheets.open('rename');
      setTimeout(() => input.focus(), 300);
    },
    'rename-save': () => {
      const val = ref('renameInput').value.trim();
      if (!val) { toast('Please enter a name'); return; }
      roomsStore.rename(deviceId, val);
      sheets.close();
      toast('Device renamed');
    },

    'room-open': () => { renderRoomOptions(); sheets.open('room'); },
    'room-assign': (n) => {
      roomsStore.assign(deviceId, n.dataset.roomId);
      sheets.close();
      toast(`Added to ${roomsStore.get(n.dataset.roomId)?.name || 'room'}`);
    },
    'room-remove': () => { roomsStore.unassign(deviceId); sheets.close(); toast('Removed from room'); },
    'room-create-open': () => {
      createFromRoomSheet = true; emoji = '🏠';
      ref('newRoomName').value = '';
      renderEmojiPicker();
      sheets.open('createRoom');
      setTimeout(() => ref('newRoomName').focus(), 300);
    },
    'room-create-back': () => { renderRoomOptions(); sheets.open('room'); },
    'emoji-pick': (n) => { emoji = n.dataset.emoji; renderEmojiPicker(); },
    'room-create': () => {
      const name = ref('newRoomName').value.trim();
      if (!name) { toast('Please enter a room name'); return; }
      if (roomsStore.existsByName(name)) { toast('Room already exists'); return; }
      const room = roomsStore.create({ name, emoji });
      if (createFromRoomSheet) roomsStore.assign(deviceId, room.id);
      sheets.close();
      toast(`Room "${name}" created`);
    },
  };
  bindActions(el, actions);
  el.querySelector('[data-ref="powerSwitch"]').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePower(); }
  });

  // hero artwork is not meant to be saved/dragged
  const hero = el.querySelector('.hero-section');
  ['contextmenu', 'dragstart'].forEach(t => hero.addEventListener(t, (e) => e.preventDefault()));

  /* ═══════════════ live data ═══════════════ */
  const mine = (fn) => (id) => { if (active && id === deviceId) fn(); };
  deviceEvents.on('online', mine(paintPower));
  deviceEvents.on('pending', mine(paintPower));
  deviceEvents.on('power', mine(() => {
    if (awaiting) { awaiting = false; haptics.power(); }     // device confirmed the command
    paintPower();
  }));
  deviceEvents.on('command-timeout', mine(() => { awaiting = false; toast('No response from device', 'warn'); }));
  deviceEvents.on('connection', () => { if (active) paintConnection(); });
  deviceEvents.on('devices', () => {
    // device removed from the account while its controller is open → leave gracefully
    if (active && deviceState.devices().length > 0 && !deviceState.hasDevice(deviceId)) {
      toast('Device no longer available', 'warn');
      back('/home');
    }
  });
  mqttService.on('connect', () => { if (active && deviceId) { ensureSubscribed(deviceId); check(deviceId); } });
  roomsEvents.on('change', () => { if (deviceId) { paintDevice(); if (sheets.current === 'room') renderRoomOptions(); } });
  onThemeChange(paintTheme);

  /* ═══════════════ lifecycle ═══════════════ */
  return {
    el, level: 1,

    onShow({ deviceId: id }) {
      const changed = id !== deviceId;
      deviceId = id;
      active = true;
      setToastOffset(24);
      if (changed) {
        features.reset();
        awaiting = false;
        settled = deviceState.isOnline(id) ? 'online' : (deviceState.onlineText(id) === 'offline' && deviceState.listReceived() ? 'offline' : 'unknown');
        ref('renameInput').value = '';
        el.querySelector('.content')?.scrollTo({ top: 0 });
      }
      paintTheme();
      paintDevice();
      paintPower();                       // instantly shows what the dashboard already knows — no "Checking…" flash
      paintConnection();
      features.resume();
      ensureSubscribed(id);
      check(id);                          // then confirm it with the device
    },

    onHide() {
      active = false;
      stopPing();
      features.pause();
    },
  };
}
