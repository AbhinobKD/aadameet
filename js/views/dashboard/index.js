import { dashboardTemplate } from './template.js';
import { applyCardState, renderCards, emptyState, stampBentoCount } from './cards.js';
import { bindActions, bindLongPress, escapeHtml, qsa } from '../../core/dom.js';
import { navigate, back, popTo, resetToRoot, openLayer, closeLayer } from '../../core/navigation.js';
import { local, KEYS } from '../../core/storage.js';
import { getUser, logout, setRememberMe, isRememberMeOn } from '../../core/auth.js';
import { getTheme, toggleTheme, onThemeChange } from '../../core/theme.js';
import { haptics } from '../../core/haptics.js';
import { toast, offlineToast, setToastOffset } from '../../core/toast.js';
import { mqttService } from '../../core/mqtt-service.js';
import {
  deviceEvents, deviceState, setPower, refreshAll, requestRemoval,
} from '../../core/device-service.js';
import {
  roomsStore, roomsEvents, ROOM_EMOJIS, ROOM_PRESETS, ROOM_PRESET_IMAGES, resolvePresetFromName,
} from '../../core/rooms-store.js';
import { setProvisioning } from '../../core/provisioning.js';
import { confirmDialog } from '../../ui/confirm.js';
import { createSheets } from '../../ui/sheets.js';
import { ASSETS } from '../../core/config.js';
import { updater } from '../../core/pwa.js';

const LAYOUT_LABELS = {
  grid: 'Grid — 2-column tiles', list: 'List — Full-width rows',
  bento: 'Bento — First card spans full', compact: 'Compact — 3-column dense',
};
const SORT_LABELS = { rank: 'Rank', name: 'Name', status: 'Status', recent: 'Recent' };

export function createDashboardView() {
  const el = document.createElement('div');
  el.className = 'view v-dashboard dock-above-nav';
  el.dataset.level = '0';
  el.innerHTML = dashboardTemplate;

  const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
  const sheets = createSheets(el);

  /* ── view state (survives while the controller is open, because this view stays mounted) ── */
  const st = {
    section: 'home', roomId: null,
    searchOpen: false, query: '',
    filter: 'all',
    sortBy: local.get(KEYS.sortBy, 'rank'),
    emoji: '🏠', presetKey: null,
    menuTarget: null,
    removeCurrent: null,
    removeSel: new Set(),
    addSel: new Set(),
    scroll: {},                 // scroll offset per section — "return to the exact same place"
    active: false, shown: false,
  };
  let renderTimer = null;

  const layout = () => local.get(KEYS.layout, 'grid');
  const quickControl = () => local.getBool(KEYS.quickControl, false);
  const isOnlineLike = (id) => deviceState.isOnline(id);
  const sectionKey = () => (st.section === 'room' ? `room:${st.roomId}` : st.section);

  /* ═══════════════ list helpers ═══════════════ */
  function sortDevices(list) {
    const s = [...list];
    switch (st.sortBy) {
      case 'name': s.sort((a, b) => a.device_id.localeCompare(b.device_id)); break;
      case 'status': return [...s.filter(d => isOnlineLike(d.device_id)), ...s.filter(d => !isOnlineLike(d.device_id))];
      case 'recent': s.reverse(); break;
      default: s.sort((a, b) => (a.device_rank ?? 0) - (b.device_rank ?? 0));
    }
    return s;
  }
  function filterDevices(list) {
    let f = list;
    if (st.query) {
      f = f.filter(d => d.device_id.toLowerCase().includes(st.query) || roomsStore.nameOf(d.device_id).toLowerCase().includes(st.query));
    }
    if (st.filter === 'online') f = f.filter(d => isOnlineLike(d.device_id));
    else if (st.filter === 'offline') f = f.filter(d => !isOnlineLike(d.device_id));
    return f;
  }

  /* ═══════════════ rendering ═══════════════ */
  function updateStats() {
    const devices = deviceState.devices();
    const online = devices.filter(d => isOnlineLike(d.device_id)).length;
    ref('chipTotal').textContent = devices.length;
    ref('chipOnline').textContent = online;
    ref('chipOffline').textContent = devices.length - online;
  }

  function renderHome() {
    const grid = ref('deviceGrid');
    grid.className = `device-grid layout-${layout()}`;
    updateStats();
    const devices = deviceState.devices();
    if (devices.length === 0) {
      grid.innerHTML = (!mqttService.connected || !deviceState.listReceived()) ? emptyState.connecting : emptyState.noDevices;
      return;
    }
    const list = sortDevices(filterDevices(devices));
    if (!list.length) { grid.innerHTML = emptyState.noMatches; return; }
    renderCards(grid, list, { quickControl: quickControl(), animate: st.active });
  }

  function renderRoomDevices() {
    const grid = ref('roomGrid');
    grid.className = `device-grid layout-${layout()}`;
    const ids = roomsStore.devicesInRoom(st.roomId);
    const list = sortDevices(deviceState.devices().filter(d => ids.includes(d.device_id)));
    if (!list.length) { grid.innerHTML = emptyState.emptyRoom; return; }
    renderCards(grid, list, { quickControl: quickControl(), inRoom: true, animate: st.active });
  }

  function renderRoomsList() {
    const rooms = roomsStore.all();
    const container = ref('roomsList');
    if (!rooms.length) {
      container.innerHTML = `<div class="rooms-empty">
        <div class="rooms-empty-icon"><i class="fa-solid fa-door-open"></i></div>
        <div class="state-title">No Rooms Yet</div>
        <div class="state-sub">Tap "Add Room" to create your first room and organize your devices</div></div>`;
      return;
    }
    const live = new Set(deviceState.devices().map(d => d.device_id));
    container.innerHTML = rooms.map((room) => {
      const ids = roomsStore.devicesInRoom(room.id).filter(id => live.has(id));
      const online = ids.filter(isOnlineLike).length;
      const rid = escapeHtml(room.id);
      return `<div class="room-card" data-room-id="${rid}">
        <div class="room-card-emoji" data-action="room-open" data-room-id="${rid}">${escapeHtml(room.emoji || '🏠')}</div>
        <div class="room-card-info" data-action="room-open" data-room-id="${rid}">
          <div class="room-card-name">${escapeHtml(room.name)}</div>
          <div class="room-card-sub">${ids.length} device${ids.length !== 1 ? 's' : ''} · ${online} online</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="room-delete-btn" data-action="room-delete" data-room-id="${rid}" aria-label="Delete room"><i class="fa-solid fa-trash-can"></i></button>
          <i class="fa-solid fa-chevron-right" data-action="room-open" data-room-id="${rid}" style="color:var(--text-tertiary);font-size:12px;cursor:pointer;"></i>
        </div>
      </div>`;
    }).join('');
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderCurrent, 80);
  }
  function renderCurrent() {
    if (st.section === 'home') renderHome();
    else if (st.section === 'rooms') renderRoomsList();
    else if (st.section === 'room') renderRoomDevices();
  }

  /* Paint just one device's cards (status/power/pending changed) */
  function paintDevice(id) {
    const sel = `.device-card[data-device-id="${CSS.escape(id)}"]`;
    el.querySelectorAll(sel).forEach(applyCardState);
    updateStats();
    if (st.section === 'rooms') renderRoomsList();
    // order / visibility depend on status in these modes → rebuild (debounced)
    const statusDependent = st.filter !== 'all' || st.sortBy === 'status';
    if (statusDependent && st.section !== 'rooms') scheduleRender();
  }

  /* ═══════════════ header / sections ═══════════════ */
  function updateHero() {
    const h = new Date().getHours();
    const user = getUser();
    const name = (local.get(KEYS.displayName) || (user ? user.email.split('@')[0] : '')).trim();
    const prefix = h >= 5 && h < 11 ? 'Morning,' : h >= 11 && h < 17 ? 'Good day,' : h >= 17 && h < 21 ? 'Evening,' : 'Night,';
    ref('greeting').innerHTML = `${prefix}<br><strong>${escapeHtml(name || 'there')}</strong>`;
  }

  function clearRoomHero() {
    const s = ref('header').style;
    s.backgroundImage = s.backgroundSize = s.backgroundPosition = s.backgroundRepeat = s.minHeight = '';
  }
  function updateRoomHero(room) {
    const header = ref('header');
    const key = room && (room.preset || resolvePresetFromName(room.name));
    const images = key && ROOM_PRESET_IMAGES[key];
    const theme = getTheme();
    const src = images && images[theme];
    if (!src) { clearRoomHero(); return; }
    const width = header.offsetWidth || Math.min(window.innerWidth, 430);
    header.style.minHeight = Math.round(width * (9 / 16)) + 'px';
    const fade = theme === 'light' ? 'rgba(242,242,247,1)' : 'rgba(0,0,0,1)';
    header.style.backgroundImage = `linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 55%, ${fade} 100%), url('${src}')`;
    header.style.backgroundSize = '100% 100%, 100% 100%';
    header.style.backgroundPosition = 'center, center';
    header.style.backgroundRepeat = 'no-repeat, no-repeat';
  }

  function showAllRoomsImage(show) {
    const img = ref('allRoomsImg');
    if (!show) { img.style.display = 'none'; img.style.height = img.style.width = img.style.maxWidth = ''; return; }
    const wanted = ASSETS.allRooms[getTheme()];
    if (!img.src.endsWith(wanted)) { img.dataset.fallback = ''; img.src = wanted; }
    img.style.display = '';
    requestAnimationFrame(() => {                           // size after layout so the header height is real
      const h = Math.max(0, ref('header').offsetHeight - 32 - 20 - 8);
      img.style.height = h + 'px'; img.style.width = 'auto'; img.style.maxWidth = '58%';
      img.style.top = '32px'; img.style.right = '24px';
    });
  }
  ref('allRoomsImg').addEventListener('error', (e) => {
    const img = e.currentTarget;
    if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = 'assets/roomsBG_pics/all_rooms.png'; }  // file name shipped in the repo
    else img.style.display = 'none';
  });

  function setNavActive() {
    const key = st.section !== 'home' ? 'rooms' : st.searchOpen ? 'search' : 'home';
    qsa(el, '.nav-item[data-nav]').forEach(n => n.classList.toggle('active', n.dataset.nav === key));
    ref('navAdd').classList.toggle('nav-disabled', st.section !== 'home');
  }

  function setSearch(open) {
    st.searchOpen = open;
    ref('searchWrap').classList.toggle('visible', open);
    if (!open) { ref('searchInput').value = ''; st.query = ''; ref('searchClear').classList.remove('show'); }
    setNavActive();
  }

  function applySection() {
    const { section } = st;
    const home = section === 'home', rooms = section === 'rooms', room = section === 'room';
    const roomObj = room ? roomsStore.get(st.roomId) : null;

    if (!home && st.searchOpen) setSearch(false);
    if (!room) clearRoomHero();
    showAllRoomsImage(rooms);
    ref('profileWrap').style.display = rooms ? 'none' : '';

    if (home) updateHero();
    else if (rooms) ref('greeting').innerHTML = 'Your<br><strong>Rooms</strong>';
    else ref('greeting').innerHTML = `<strong>${escapeHtml(roomObj?.name || '')}</strong>`;
    if (room) updateRoomHero(roomObj);

    ref('chips').style.display = home ? '' : 'none';
    ref('sortRow').style.display = home ? '' : 'none';
    ref('deviceGrid').style.display = home ? '' : 'none';
    ref('roomsSortRow').style.display = rooms ? 'flex' : 'none';
    ref('roomsList').classList.toggle('active', rooms);
    ref('roomDetailRow').style.display = room ? 'flex' : 'none';
    ref('roomGrid').style.display = room ? '' : 'none';

    setNavActive();
    renderCurrent();
  }

  /* ═══════════════ popovers (profile / device menu) ═══════════════ */
  const PROFILE_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';
  const CLOSE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  let profileOpen = false;

  function paintProfile(open) {
    profileOpen = open;
    ref('profilePopover').classList.toggle('open', open);
    ref('profileOverlay').classList.toggle('show', open);
    ref('profileWrap').classList.toggle('popover-open', open);
    ref('nav').classList.toggle('above-overlay', open);
    const btn = ref('profileBtn');
    btn.querySelector('svg')?.remove();
    btn.insertAdjacentHTML('afterbegin', open ? CLOSE_ICON : PROFILE_ICON);
    ref('profileDot').style.display = open ? 'none' : '';
  }
  function toggleProfile() {
    if (profileOpen) { closeLayer(); return; }
    openLayer(() => paintProfile(false));
    paintProfile(true);
  }

  function paintMenu(open) {
    ref('menuPopover').classList.toggle('open', open);
    ref('menuOverlay').classList.toggle('show', open);
  }
  function openDeviceMenu(anchor, deviceId) {
    st.menuTarget = deviceId;
    ref('menuName').textContent = roomsStore.nameOf(deviceId);
    ref('menuId').textContent = deviceId;
    const pop = ref('menuPopover');
    const rect = anchor.getBoundingClientRect();
    pop.style.visibility = 'hidden'; pop.style.top = '-9999px'; pop.style.left = '-9999px';
    pop.classList.add('open');
    const w = pop.offsetWidth || 220, h = pop.offsetHeight || 120;
    pop.classList.remove('open');
    pop.style.visibility = '';
    const margin = 12;
    let top = rect.bottom + 8, left = rect.right - w;
    if (left < margin) left = margin;
    if (left + w > window.innerWidth - margin) left = window.innerWidth - margin - w;
    if (top + h > window.innerHeight - margin) top = rect.top - h - 8;
    pop.style.top = top + 'px'; pop.style.left = left + 'px';
    openLayer(() => paintMenu(false));
    paintMenu(true);
    haptics.tap();
  }

  /* ═══════════════ app updates ═══════════════ */
  const versionText = `Version ${updater.version.app} · build ${updater.version.build.slice(0, 6)}`;
  const UPDATE_UI = {
    idle:        ['Check for Updates', versionText, 'fa-cloud-arrow-down'],
    checking:    ['Checking…', 'Looking for a newer version', 'fa-rotate fa-spin'],
    uptodate:    ["You're up to date", versionText, 'fa-circle-check'],
    available:   ['Update Now', 'A new version is ready — tap to install', 'fa-download'],
    installing:  ['Updating…', 'The app will restart in a moment', 'fa-rotate fa-spin'],
    offline:     ["You're offline", 'Connect to the internet to check for updates', 'fa-wifi'],
    error:       ["Couldn't check", 'Try again in a moment', 'fa-triangle-exclamation'],
    unsupported: ['Updates unavailable', "This browser can't update the app in place", 'fa-ban'],
  };
  function paintUpdate() {
    const [title, sub, icon] = UPDATE_UI[updater.state] || UPDATE_UI.idle;
    ref('updateTitle').textContent = title;
    ref('updateSub').textContent = sub;
    ref('updateIcon').innerHTML = `<i class="fa-solid ${icon}"></i>`;
    ref('updateRow').classList.toggle('is-update-ready', updater.state === 'available');
    el.querySelector('.nav-item[data-nav="more"]').classList.toggle('has-update', updater.state === 'available');
  }
  updater.on('state', paintUpdate);

  /* ═══════════════ settings ═══════════════ */
  function syncSettings() {
    ref('quickToggle').checked = quickControl();
    ref('rememberToggle').checked = isRememberMeOn();
    ref('themeLabel').textContent = getTheme() === 'dark' ? 'Light Mode' : 'Dark Mode';
    ref('layoutSub').textContent = LAYOUT_LABELS[layout()] || 'Choose layout';
    syncLayoutSheet(); syncSortSheet();
    ref('hapController').checked = haptics.forController();
    ref('hapAll').checked = haptics.forAll();
    ref('hapIntensity').value = haptics.intensity();
    ref('hapValue').textContent = haptics.intensity() + 'ms';
    const user = getUser();
    if (user) {
      ref('popEmail').textContent = user.email || '–';
      ref('popName').textContent = local.get(KEYS.displayName) || user.email.split('@')[0] || '–';
      ref('nameInput').value = local.get(KEYS.displayName, '');
    }
    ref('sortLabel').textContent = ref('roomSortLabel').textContent = SORT_LABELS[st.sortBy] || 'Rank';
    paintUpdate();
  }
  function syncSortSheet() {
    qsa(el, '.sort-opt').forEach(o => o.classList.toggle('active', o.dataset.sort === st.sortBy));
  }
  function syncLayoutSheet() {
    qsa(el, '.layout-opt').forEach(o => {
      const active = o.dataset.layout === layout();
      o.classList.toggle('active', active);
      o.querySelector('.sort-check').style.opacity = active ? '1' : '0';
    });
  }
  function applyLayout(value) {
    local.set(KEYS.layout, value);
    ref('deviceGrid').className = `device-grid layout-${value}`;
    ref('roomGrid').className = `device-grid layout-${value}`;
    stampBentoCount(ref('deviceGrid')); stampBentoCount(ref('roomGrid'));
    ref('layoutSub').textContent = LAYOUT_LABELS[value] || 'Choose layout';
    syncLayoutSheet();
    if (st.section === 'room') renderRoomDevices();
  }
  function saveHaptics() {
    haptics.save({ controller: ref('hapController').checked, all: ref('hapAll').checked, intensity: ref('hapIntensity').value });
  }

  /* ═══════════════ room creation ═══════════════ */
  function renderEmojiPicker() {
    ref('emojiPicker').innerHTML = ROOM_EMOJIS.map(e => `
      <div data-action="emoji-pick" data-emoji="${e}" role="button" style="width:40px;height:40px;border-radius:var(--radius-sm);
        background:${e === st.emoji ? 'rgba(10,132,255,0.15)' : 'var(--surface-item)'};
        border:1px solid ${e === st.emoji ? 'rgba(10,132,255,0.4)' : 'var(--border)'};
        display:flex;align-items:center;justify-content:center;font-size:18px;cursor:pointer;transition:all .15s;">${e}</div>`).join('');
  }
  function renderPresetChips() {
    ref('roomPresets').innerHTML = ROOM_PRESETS.map(p => `
      <button type="button" class="room-preset-chip${st.presetKey === p.key ? ' selected' : ''}" data-action="preset-pick" data-key="${p.key}">
        <span>${p.emoji}</span><span>${p.label}</span></button>`).join('');
  }
  function openCreateRoom() {
    st.emoji = '🏠'; st.presetKey = null;
    ref('roomName').value = '';
    renderEmojiPicker(); renderPresetChips();
    sheets.open('createRoom');
  }
  function createRoom() {
    const name = ref('roomName').value.trim();
    if (!name) { toast('Please enter a room name', 'warn'); return; }
    if (roomsStore.existsByName(name)) { toast('Room already exists', 'warn'); return; }
    roomsStore.create({ name, emoji: st.emoji, preset: st.presetKey });
    sheets.close();
    toast(`Room "${name}" created`);
  }

  /* ═══════════════ add devices to a room ═══════════════ */
  const tick = (selected, color) => `
    <div style="width:20px;height:20px;border-radius:50%;border:2px solid ${selected ? color : 'var(--border-strong)'};background:${selected ? color : 'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
      ${selected ? '<i class="fa-solid fa-check" style="color:#fff;font-size:0.6rem;"></i>' : ''}</div>`;
  const onlineIconStyle = (on) => on ? 'background:rgba(48,209,88,0.12);border-color:rgba(48,209,88,0.3);color:var(--online);' : '';
  const emptyList = '<div style="text-align:center;padding:40px 0;color:var(--text-secondary);font-size:0.85rem;font-weight:500;">No devices found</div>';

  function renderAddList() {
    const devices = deviceState.devices();
    const list = ref('addList'), confirm = ref('addConfirm');
    if (!devices.length) { list.innerHTML = emptyList; confirm.style.display = 'none'; return; }
    list.innerHTML = devices.map((d) => {
      const id = d.device_id;
      const assigned = roomsStore.roomOfDevice(id);
      const here = assigned && assigned.id === st.roomId;
      const other = assigned && !here;
      const selected = st.addSel.has(id);
      const on = isOnlineLike(id);
      const badge = here
        ? `<span style="font-size:0.7rem;font-weight:700;color:var(--online);background:rgba(48,209,88,0.12);border:1px solid rgba(48,209,88,0.3);border-radius:100px;padding:2px 8px;flex-shrink:0;">In this room</span>`
        : other
          ? `<span style="font-size:0.7rem;font-weight:700;color:var(--text-secondary);background:var(--surface-secondary);border:1px solid var(--border);border-radius:100px;padding:2px 8px;flex-shrink:0;">${escapeHtml(assigned.emoji || '')} ${escapeHtml(assigned.name)}</span>` : '';
      return `<div class="sheet-item" data-action="room-add-toggle" data-device-id="${escapeHtml(id)}"
        style="${selected ? 'background:rgba(10,132,255,0.1);border-color:rgba(10,132,255,0.35);' : ''}${here ? 'opacity:0.55;pointer-events:none;' : ''}">
        <div class="item-icon" style="${onlineIconStyle(on)}"><i class="fa-solid fa-plug-circle-bolt"></i></div>
        <div class="item-body"><div class="item-title" style="${selected ? 'color:var(--active-blue);' : ''}">${escapeHtml(roomsStore.nameOf(id))}</div>
          <div class="item-sub">${on ? escapeHtml(deviceState.onlineText(id)) : 'offline'}</div></div>
        ${badge}${tick(selected, 'var(--active-blue)')}</div>`;
    }).join('');
    confirm.style.display = st.addSel.size ? 'block' : 'none';
    confirm.textContent = `Add ${st.addSel.size} Device${st.addSel.size > 1 ? 's' : ''}`;
  }
  function confirmAddToRoom() {
    if (!st.addSel.size || !st.roomId) return;
    const ids = [...st.addSel];
    roomsStore.assign(ids, st.roomId);
    st.addSel = new Set();
    sheets.close();
    toast(ids.length === 1 ? `"${roomsStore.nameOf(ids[0])}" added to room` : `${ids.length} devices added to room`);
  }

  /* ═══════════════ remove devices ═══════════════ */
  function renderRemoveList() {
    const devices = deviceState.devices();
    const list = ref('removeList'), confirm = ref('removeConfirm');
    if (!devices.length) { list.innerHTML = emptyList; confirm.style.display = 'none'; return; }
    list.innerHTML = devices.map((d) => {
      const id = d.device_id, selected = st.removeSel.has(id);
      return `<div class="sheet-item" data-action="remove-toggle" data-device-id="${escapeHtml(id)}"
        style="${selected ? 'background:var(--danger-dim);border-color:rgba(255,69,58,0.35);' : ''}">
        <div class="item-icon" style="${onlineIconStyle(isOnlineLike(id))}"><i class="fa-solid fa-plug-circle-bolt"></i></div>
        <div class="item-body"><div class="item-title" style="${selected ? 'color:var(--danger);' : ''}">${escapeHtml(roomsStore.nameOf(id))}</div>
          <div class="item-sub">${escapeHtml(id)}</div></div>
        ${tick(selected, 'var(--danger)')}</div>`;
    }).join('');
    confirm.style.display = st.removeSel.size ? 'block' : 'none';
    confirm.textContent = `Select ${st.removeSel.size} Device${st.removeSel.size > 1 ? 's' : ''}`;
  }

  async function confirmRemoval(ids) {
    const single = ids.length === 1;
    const ok = await confirmDialog({
      title: single ? 'Remove Device?' : 'Remove Devices?',
      body: single ? `"${roomsStore.nameOf(ids[0])}" will be permanently removed from your account.`
                   : `${ids.length} devices will be permanently removed from your account.`,
      okLabel: 'Remove', icon: 'fa-trash-can',
    });
    if (!ok) return;
    const res = requestRemoval(ids);
    if (!res.ok) {
      toast(res.reason === 'disconnected' ? 'Not connected to server' : 'Account info unavailable. Please log in again.', 'warn');
      return;
    }
    toast(single ? `"${roomsStore.nameOf(ids[0])}" removal requested` : `${ids.length} devices removal requested`);
    st.removeSel = new Set(); st.removeCurrent = null;
  }

  /* ═══════════════ device card interactions ═══════════════ */
  function openDevice(id) {
    haptics.tap();
    navigate('/device/' + encodeURIComponent(id));
  }
  function onToggleChange(input) {
    const card = input.closest('.device-card');
    const id = card.dataset.deviceId;
    const want = input.checked;
    const res = setPower(id, want);
    if (!res.ok) {
      applyCardState(card);                                   // snap the switch back to reality
      if (res.reason === 'disconnected') toast('Not connected to server', 'warn');
      else if (res.reason === 'offline') offlineToast(deviceState.power(id));
      return;
    }
    haptics.power();
  }

  /* ═══════════════ action wiring ═══════════════ */
  /** Let the "selected" tick animate, then close — but only if that same sheet is still the one on screen. */
  const closeSheetSoon = (name) => setTimeout(() => { if (sheets.current === name) sheets.close(); }, 280);
  const tap = (fn) => (node, ev) => { haptics.tap(); fn(node, ev); };
  const actions = {
    'profile-toggle': (n, e) => { e.stopPropagation(); toggleProfile(); },
    'profile-close': () => closeLayer(),
    'save-name': (btn) => {
      const val = ref('nameInput').value.trim();
      if (val) {
        local.set(KEYS.displayName, val);
        if (st.section === 'home') updateHero();
        ref('popName').textContent = val;
      }
      btn.textContent = '✓'; btn.classList.add('saved');
      setTimeout(() => { btn.textContent = 'Save'; btn.classList.remove('saved'); }, 1800);
    },

    'nav-home': tap(() => {
      if (st.section !== 'home') popTo('/home');          // step back to Home — no duplicate history entries
      else if (st.searchOpen) { setSearch(false); renderHome(); }
    }),
    'nav-search': tap(() => {
      if (st.section !== 'home') { st.openSearchOnShow = true; popTo('/home'); return; }
      setSearch(!st.searchOpen);
      if (st.searchOpen) ref('searchInput').focus(); else renderHome();
    }),
    'nav-add': tap(() => {
      if (st.section !== 'home') return;
      const user = getUser();
      const bytes = crypto.getRandomValues(new Uint8Array(8));
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      const deviceId = 'AADA-' + Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
      setProvisioning({ email: user.email, hashed_email: user.hashed_email, hashed_password: user.hashed_password, device_id: deviceId });
      navigate('/setup');
    }),
    'nav-rooms': tap(() => { if (st.section === 'home') navigate('/rooms'); else if (st.section === 'room') back('/rooms'); }),
    'nav-more': tap(() => { syncSettings(); sheets.open('settings'); }),

    'search-clear': () => { ref('searchInput').value = ''; st.query = ''; ref('searchClear').classList.remove('show'); renderHome(); },
    'filter': tap((chip) => {
      qsa(el, '.room-chip').forEach(c => c.classList.toggle('active', c === chip));
      st.filter = chip.dataset.filter; renderHome();
    }),
    'sort-open': tap(() => { syncSortSheet(); sheets.open('sort'); }),
    'sort-pick': tap((opt) => {
      st.sortBy = opt.dataset.sort; local.set(KEYS.sortBy, st.sortBy);
      syncSortSheet();
      ref('sortLabel').textContent = ref('roomSortLabel').textContent = SORT_LABELS[st.sortBy];
      renderCurrent();
      closeSheetSoon('sort');
    }),
    'layout-open': tap(() => { syncLayoutSheet(); sheets.open('layout'); }),
    'layout-pick': tap((opt) => { applyLayout(opt.dataset.layout); closeSheetSoon('layout'); }),
    'haptics-open': tap(() => { syncSettings(); sheets.open('haptics'); }),
    'sheet-close': () => sheets.close(),
    'sheet-back-settings': () => { syncSettings(); sheets.open('settings'); },

    'update-action': tap(() => { if (updater.state === 'available') updater.apply(); else updater.check(); }),
    'refresh': tap(() => {
      sheets.close();
      if (!mqttService.connected) { toast('Not connected to server', 'warn'); return; }
      refreshAll();
      const grid = ref('deviceGrid');
      grid.style.opacity = '0.4';
      setTimeout(() => { grid.style.opacity = '1'; }, 350);
    }),
    'theme-toggle': tap(() => { toggleTheme(); sheets.close(); }),
    'manual': tap(async () => { await sheets.close(); location.assign(ASSETS.manual); }),
    'logout': tap(async () => {
      await sheets.close();
      const ok = await confirmDialog({
        title: 'Log Out?',
        body: "You'll be returned to the login screen. Your settings and devices will remain saved.",
        okLabel: 'Log Out', icon: 'fa-right-from-bracket',
      });
      if (!ok) return;
      logout();
      resetToRoot('/login');                    // login becomes the only history entry → Back leaves the app
    }),

    'room-open': tap((n) => navigate('/rooms/' + encodeURIComponent(n.dataset.roomId))),
    'rooms-back': tap(() => back('/rooms')),
    'room-create-open': tap(openCreateRoom),
    'emoji-pick': (n) => { st.emoji = n.dataset.emoji; renderEmojiPicker(); },
    'preset-pick': (n) => {
      const p = ROOM_PRESETS.find(x => x.key === n.dataset.key);
      st.presetKey = p.key; st.emoji = p.emoji; ref('roomName').value = p.label;
      renderEmojiPicker(); renderPresetChips();
    },
    'room-create': tap(createRoom),
    'room-delete': tap(async (n, e) => {
      e.stopPropagation();
      const room = roomsStore.get(n.dataset.roomId);
      if (!room) return;
      const ok = await confirmDialog({
        title: 'Delete Room?', body: `"${room.name}" will be deleted. Its devices will not be removed.`,
        okLabel: 'Delete', icon: 'fa-trash-can',
      });
      if (ok) { roomsStore.remove(room.id); toast(`"${room.name}" removed`); }
    }),
    'room-add-device-open': tap(() => { st.addSel = new Set(); renderAddList(); sheets.open('addToRoom'); }),
    'room-add-toggle': (n) => {
      const id = n.dataset.deviceId;
      st.addSel.has(id) ? st.addSel.delete(id) : st.addSel.add(id);
      renderAddList();
    },
    'room-add-confirm': tap(confirmAddToRoom),

    'card-menu': (btn, e) => { e.stopPropagation(); openDeviceMenu(btn, btn.closest('.device-card').dataset.deviceId); },
    'menu-close': () => closeLayer(),
    'menu-remove': () => {
      const id = st.menuTarget;
      if (!id) return;
      st.removeCurrent = id;
      ref('removeCurrentLabel').textContent = roomsStore.nameOf(id);
      sheets.open('removeScope');
    },
    'remove-current': tap(() => { if (st.removeCurrent) confirmRemoval([st.removeCurrent]); }),
    'remove-multiple': tap(() => { st.removeSel = new Set(); renderRemoveList(); sheets.open('removeMulti'); }),
    'remove-toggle': (n) => {
      const id = n.dataset.deviceId;
      st.removeSel.has(id) ? st.removeSel.delete(id) : st.removeSel.add(id);
      renderRemoveList();
    },
    'remove-multi-confirm': tap(() => { if (st.removeSel.size) confirmRemoval([...st.removeSel]); }),
  };
  bindActions(el, actions);

  // Cards: tap → controller; toggle; long-press → menu
  for (const gridName of ['deviceGrid', 'roomGrid']) {
    const grid = ref(gridName);
    grid.addEventListener('click', (e) => {
      if (e.target.closest('.d-more-btn')) return;
      const toggle = e.target.closest('.card-toggle');
      if (toggle) {
        e.stopPropagation();
        const input = toggle.querySelector('input');
        if (input.disabled) {                                   // offline: explain instead of silently ignoring
          const id = toggle.closest('.device-card').dataset.deviceId;
          haptics.decline();
          offlineToast(deviceState.power(id));
        }
        return;
      }
      const card = e.target.closest('.device-card');
      if (card) openDevice(card.dataset.deviceId);
    });
    grid.addEventListener('change', (e) => { if (e.target.matches('.card-toggle input')) onToggleChange(e.target); });
    bindLongPress(grid, '.device-card', (card) => { haptics.tap(); openDeviceMenu(card, card.dataset.deviceId); }, { ignore: '.card-toggle, .d-more-btn' });
  }

  // Inputs / toggles
  ref('searchInput').addEventListener('input', (e) => {
    st.query = e.target.value.toLowerCase();
    ref('searchClear').classList.toggle('show', st.query.length > 0);
    renderHome();
  });
  ref('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ref('nameSave').click(); } });
  ref('roomName').addEventListener('input', () => {
    const matched = ROOM_PRESETS.find(p => p.label === ref('roomName').value);
    if (!matched && st.presetKey) { st.presetKey = null; renderPresetChips(); }
  });
  ref('quickToggle').addEventListener('change', (e) => { local.set(KEYS.quickControl, e.target.checked); renderCurrent(); });
  ref('rememberToggle').addEventListener('change', (e) => setRememberMe(e.target.checked));
  ref('hapController').addEventListener('change', saveHaptics);
  ref('hapAll').addEventListener('change', saveHaptics);
  ref('hapIntensity').addEventListener('input', (e) => {
    ref('hapValue').textContent = e.target.value + 'ms';
    saveHaptics();
    haptics.pulse(parseInt(e.target.value, 10));
  });

  // "i" tooltips: press-and-hold to reveal
  el.querySelectorAll('.info-badge[data-tip]').forEach((badge) => {
    const tip = el.querySelector('#' + badge.dataset.tip);
    let t = null;
    const hide = () => { clearTimeout(t); tip.style.display = 'none'; };
    badge.addEventListener('pointerdown', (e) => { e.stopPropagation(); t = setTimeout(() => { tip.style.display = 'block'; }, 300); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => badge.addEventListener(ev, hide));
    badge.addEventListener('click', (e) => e.stopPropagation());
  });

  /* ═══════════════ live data ═══════════════ */
  const paintMqtt = () => {
    const on = mqttService.connected;
    ref('mqttDot').classList.toggle('connected', on);
    ref('profileDot').classList.toggle('connected', on);
    ref('mqttText').textContent = on ? 'Connected' : (mqttService.state === 'connecting' ? 'Connecting…' : 'Disconnected');
  };
  deviceEvents.on('connection', paintMqtt);
  deviceEvents.on('devices', () => { scheduleRender(); if (sheets.current === 'addToRoom') renderAddList(); if (sheets.current === 'removeMulti') renderRemoveList(); });
  deviceEvents.on('online', paintDevice);
  deviceEvents.on('power', paintDevice);
  deviceEvents.on('pending', paintDevice);
  deviceEvents.on('command-timeout', (id) => { if (st.active) toast(`No response from ${roomsStore.nameOf(id)}`, 'warn'); });
  roomsEvents.on('change', () => {
    if (st.section === 'room' && !roomsStore.get(st.roomId)) { navigate('/rooms', { replace: true }); return; }
    if (st.active) applySection(); else scheduleRender();
    if (sheets.current === 'addToRoom') renderAddList();
  });
  onThemeChange(() => {
    ref('themeLabel').textContent = getTheme() === 'dark' ? 'Light Mode' : 'Dark Mode';
    if (st.section === 'room') updateRoomHero(roomsStore.get(st.roomId));
    if (st.section === 'rooms') showAllRoomsImage(true);
  });

  /* ═══════════════ lifecycle ═══════════════ */
  const screen = ref('screen');
  const saveScroll = () => { st.scroll[sectionKey()] = screen.scrollTop; };

  return {
    el, level: 0,

    /** Called on every navigation that resolves to this view (including home ⇄ rooms ⇄ room). */
    onShow({ section = 'home', roomId = null } = {}) {
      if (st.active) saveScroll();               // moving between sections of this same view
      const unchanged = st.shown && section === st.section && roomId === st.roomId;
      st.active = true; st.shown = true;
      setToastOffset(100);
      syncSettings();
      paintMqtt();

      if (unchanged) {
        // Coming back from the controller: the DOM is exactly as it was left — only refresh live state.
        el.querySelectorAll('.device-card').forEach(applyCardState);
        updateStats();
      } else {
        st.section = section; st.roomId = roomId;
        if (section === 'room' && !roomsStore.get(roomId)) { navigate('/rooms', { replace: true }); return; }
        applySection();
      }
      if (st.openSearchOnShow && st.section === 'home') {      // Search tab pressed while on Rooms
        st.openSearchOnShow = false;
        setSearch(true);
        ref('searchInput').focus();
      }
      // restore where the user was in this section (instant, no animation); the second pass covers late layout
      const restore = () => { screen.scrollTop = st.scroll[sectionKey()] || 0; };
      restore();
      requestAnimationFrame(restore);
    },
    onHide() {
      saveScroll();
      st.active = false;                        // pending renders still run: the view stays mounted and current
    },
    /** Account switched/logged out: drop per-account UI state. */
    reset() {
      st.searchOpen = false; st.query = ''; st.filter = 'all'; st.scroll = {}; st.shown = false; st.section = 'home'; st.roomId = null;
      ref('searchInput').value = '';
      ref('deviceGrid').innerHTML = emptyState.connecting;
      ref('roomGrid').innerHTML = '';
    },
  };
}
