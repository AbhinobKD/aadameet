import { ASSETS } from '../../core/config.js';

const PROFILE_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';

/** Sheet chrome shared by every bottom sheet. */
const sheet = (name, title, backAction, backIcon, body, extra = '') => `
<div class="sheet" data-sheet="${name}" ${extra} role="dialog" aria-label="${title}">
  <div class="sheet-handle-area">
    <div class="sheet-handle"></div>
    <div class="sheet-header">
      <button type="button" class="sheet-back" data-action="${backAction}" aria-label="Back"><i class="fa-solid ${backIcon}"></i></button>
      <div class="sheet-title">${title}</div>
    </div>
  </div>
  <div class="sheet-scroll">${body}</div>
</div>`;

const toggle = (ref) => `
  <label class="toggle"><input type="checkbox" data-ref="${ref}"><div class="toggle-track"><div class="toggle-thumb"></div></div></label>`;

const sortOpt = (key, title, sub, active = false) => `
  <div class="sort-opt${active ? ' active' : ''}" data-action="sort-pick" data-sort="${key}">
    <div class="sort-opt-body"><div class="sort-opt-title">${title}</div><div class="sort-opt-sub">${sub}</div></div>
    <div class="sort-check"><i class="fa-solid fa-check"></i></div>
  </div>`;

const layoutOpt = (key, icon, title, sub) => `
  <div class="layout-opt" data-action="layout-pick" data-layout="${key}">
    <div class="layout-opt-icon"><i class="fa-solid ${icon}"></i></div>
    <div class="layout-opt-body"><div class="layout-opt-title">${title}</div><div class="layout-opt-sub">${sub}</div></div>
    <div class="sort-check"><i class="fa-solid fa-check"></i></div>
  </div>`;

const hint = (text) => `<div style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:14px;font-weight:500;">${text}</div>`;

export const dashboardTemplate = `
<div class="phone">
  <div class="screen" data-ref="screen">
    <div class="header" style="flex-direction:column;align-items:stretch;gap:0;position:relative;overflow:visible;" data-ref="header">
      <img data-ref="allRoomsImg" src="${ASSETS.allRooms.light}" alt=""
        style="display:none;position:absolute;top:32px;right:24px;object-fit:contain;object-position:top right;pointer-events:none;user-select:none;z-index:1;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div class="sub-greeting" style="margin-bottom:0;">AADAconnect</div>
        <div class="header-actions">
          <div class="profile-btn-wrap" data-ref="profileWrap">
            <button type="button" class="profile-btn" data-action="profile-toggle" data-ref="profileBtn" aria-label="Account">
              ${PROFILE_SVG}
              <div class="profile-mqtt-dot" data-ref="profileDot"></div>
            </button>
            <div class="profile-popover" data-ref="profilePopover">
              <div class="popover-user-row">
                <div class="popover-avatar"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg></div>
                <div class="popover-user-info">
                  <div class="popover-display-name" data-ref="popName">–</div>
                  <div class="popover-email" data-ref="popEmail">–</div>
                </div>
              </div>
              <div class="popover-mqtt-row">
                <div class="popover-mqtt-left">
                  <div class="mqtt-dot" data-ref="mqttDot"></div>
                  <div>
                    <div class="popover-mqtt-label">Server</div>
                    <div class="popover-mqtt-status" data-ref="mqttText">Disconnected</div>
                  </div>
                </div>
                <span style="font-size:11px;color:var(--text-secondary);font-weight:600;">MQTT</span>
              </div>
              <div class="popover-name-row">
                <div class="popover-name-label">Display Name</div>
                <div class="popover-name-input-row">
                  <input type="text" class="popover-name-input" data-ref="nameInput" placeholder="Your name…" maxlength="24" autocomplete="off">
                  <button type="button" class="popover-name-save" data-action="save-name" data-ref="nameSave">Save</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="greeting" data-ref="greeting" style="margin-top:6px;">Hello,<br><strong>there</strong></div>
    </div>

    <div class="search-wrap" data-ref="searchWrap">
      <div class="search-inner">
        <i class="fa-solid fa-magnifying-glass search-ico"></i>
        <input type="search" class="search-input" data-ref="searchInput" placeholder="Search devices…" autocomplete="off" enterkeyhint="search">
        <button type="button" class="search-clear" data-action="search-clear" data-ref="searchClear" aria-label="Clear search"><i class="fa-solid fa-xmark"></i></button>
      </div>
    </div>

    <div class="room-scroll" data-ref="chips">
      <div class="room-chip active" data-action="filter" data-filter="all">All <span class="chip-count" data-ref="chipTotal">0</span></div>
      <div class="room-chip" data-action="filter" data-filter="online"><span style="width:6px;height:6px;border-radius:50%;background:var(--online);display:inline-block;"></span> Online <span class="chip-count" data-ref="chipOnline">0</span></div>
      <div class="room-chip" data-action="filter" data-filter="offline">Offline <span class="chip-count" data-ref="chipOffline">0</span></div>
    </div>

    <div class="sort-row" data-ref="sortRow">
      <div class="sort-label-text">My Devices</div>
      <button type="button" class="sort-pill" data-action="sort-open">
        <i class="fa-solid fa-arrow-up-wide-short" style="font-size:0.65rem;"></i><span data-ref="sortLabel">Rank</span>
      </button>
    </div>

    <div class="device-grid layout-grid" data-ref="deviceGrid"></div>

    <div class="sort-row" data-ref="roomsSortRow" style="display:none;">
      <div class="sort-label-text">Rooms</div>
      <button type="button" class="add-room-btn" data-action="room-create-open"><i class="fa-solid fa-plus" style="font-size:0.65rem;"></i> Add Room</button>
    </div>

    <div class="sort-row" data-ref="roomDetailRow" style="display:none;">
      <div style="display:flex;align-items:center;gap:10px;">
        <button type="button" class="add-room-btn" data-action="rooms-back" style="color:var(--text-primary);"><i class="fa-solid fa-chevron-left" style="font-size:0.65rem;"></i> Rooms</button>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <button type="button" class="sort-pill" data-action="room-add-device-open" style="color:var(--active-blue);"><i class="fa-solid fa-plus" style="font-size:0.65rem;"></i> Add Device</button>
        <button type="button" class="sort-pill" data-action="sort-open"><i class="fa-solid fa-arrow-up-wide-short" style="font-size:0.65rem;"></i><span data-ref="roomSortLabel">Rank</span></button>
      </div>
    </div>

    <div class="device-grid layout-grid" data-ref="roomGrid" style="display:none;padding:4px 24px;"></div>
    <div class="rooms-view" data-ref="roomsList"></div>
    <div style="height:140px;flex-shrink:0;"></div>
  </div>

  <div class="nav-fade"></div>
  <div class="bottom-nav" data-ref="nav">
    <button type="button" class="nav-item active" data-action="nav-home" data-nav="home">
      <div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg></div><span>Home</span>
    </button>
    <button type="button" class="nav-item" data-action="nav-search" data-nav="search">
      <div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg></div><span>Search</span>
    </button>
    <button type="button" class="nav-item" data-action="nav-add" data-ref="navAdd">
      <div class="nav-icon" style="background:var(--active-light) !important;color:#fff;transform:translateY(-2px);box-shadow:0 6px 16px rgba(255,149,0,0.4);"><svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg></div><span>Add</span>
    </button>
    <button type="button" class="nav-item" data-action="nav-rooms" data-nav="rooms">
      <div class="nav-icon"><i class="fa-solid fa-door-open" style="font-size:20px;"></i></div><span>Rooms</span>
    </button>
    <button type="button" class="nav-item" data-action="nav-more" data-nav="more">
      <div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg></div><span>More</span>
    </button>
  </div>
</div>

<div class="overlay" data-role="overlay"></div>
<div class="profile-overlay" data-ref="profileOverlay" data-action="profile-close"></div>

${sheet('settings', 'Settings', 'sheet-close', 'fa-chevron-left', `
  <div class="sheet-cat">Control</div>
  <div class="sheet-item" data-action="refresh">
    <div class="item-icon"><i class="fa-solid fa-rotate-right"></i></div>
    <div class="item-body"><div class="item-title">Refresh Devices</div><div class="item-sub">Ping all devices for latest status</div></div>
  </div>
  <div class="sheet-item no-pointer">
    <div class="item-icon"><i class="fa-solid fa-bolt"></i></div>
    <div class="item-body"><div class="item-title">Quick Control <span class="info-badge" data-tip="qcTooltip">i</span></div><div class="item-sub">Toggle power directly from card</div></div>
    ${toggle('quickToggle')}
  </div>
  <div id="qcTooltip">💡 Enable to show a power toggle on each device card</div>

  <div class="sheet-cat">Appearance</div>
  <div class="sheet-item" data-action="theme-toggle">
    <div class="item-icon"><i class="fa-solid fa-circle-half-stroke"></i></div>
    <div class="item-body"><div class="item-title" data-ref="themeLabel">Light Mode</div><div class="item-sub">Switch between dark and light</div></div>
  </div>
  <div class="sheet-item" data-action="layout-open">
    <div class="item-icon"><i class="fa-solid fa-table-cells-large"></i></div>
    <div class="item-body"><div class="item-title">Device Layout</div><div class="item-sub" data-ref="layoutSub">Grid — 2-column tiles</div></div>
    <i class="fa-solid fa-chevron-right item-chevron"></i>
  </div>
  <div class="sheet-item" data-action="haptics-open">
    <div class="item-icon"><i class="fa-solid fa-hand-pointer"></i></div>
    <div class="item-body"><div class="item-title">Haptic Feedback</div><div class="item-sub">Configure vibration settings</div></div>
    <i class="fa-solid fa-chevron-right item-chevron"></i>
  </div>

  <div class="sheet-cat">Help</div>
  <div class="sheet-item" data-action="manual">
    <div class="item-icon"><i class="fa-solid fa-book-open"></i></div>
    <div class="item-body"><div class="item-title">User Manual</div><div class="item-sub">Guide, tips and how-tos</div></div>
    <i class="fa-solid fa-chevron-right item-chevron"></i>
  </div>

  <div class="sheet-cat">App</div>
  <div class="sheet-item" data-action="update-action" data-ref="updateRow">
    <div class="item-icon" data-ref="updateIcon"><i class="fa-solid fa-cloud-arrow-down"></i></div>
    <div class="item-body"><div class="item-title" data-ref="updateTitle">Check for Updates</div><div class="item-sub" data-ref="updateSub"></div></div>
  </div>

  <div class="sheet-cat">Account</div>
  <div class="sheet-item no-pointer">
    <div class="item-icon"><i class="fa-solid fa-user-shield"></i></div>
    <div class="item-body"><div class="item-title">Remember Me <span class="info-badge" data-tip="rmTooltip">i</span></div><div class="item-sub">Stay logged in automatically</div></div>
    ${toggle('rememberToggle')}
  </div>
  <div id="rmTooltip">🔐 Skip the login screen and jump straight in next time</div>
  <div class="sheet-item" data-action="logout" style="margin-top:8px;">
    <div class="item-icon danger"><i class="fa-solid fa-right-from-bracket"></i></div>
    <div class="item-body"><div class="item-title danger">Logout</div><div class="item-sub">Sign out of your account</div></div>
  </div>
`)}

${sheet('haptics', 'Haptic Feedback', 'sheet-back-settings', 'fa-chevron-left', `
  <div class="haptic-row"><label><input type="checkbox" data-ref="hapController"><span>Controller on/off button</span></label></div>
  <div class="haptic-row"><label><input type="checkbox" data-ref="hapAll"><span>All buttons</span></label></div>
  <div class="intensity-wrap">
    <div class="intensity-title">Intensity</div>
    <div class="slider-row">
      <input type="range" data-ref="hapIntensity" min="10" max="200" step="10" value="50" class="slider" aria-label="Vibration intensity">
      <span class="slider-val" data-ref="hapValue">50ms</span>
    </div>
  </div>
`)}

${sheet('sort', 'Sort Devices', 'sheet-close', 'fa-chevron-left', `
  ${sortOpt('rank', 'By Rank', 'Ordered by device rank number', true)}
  ${sortOpt('name', 'By Name', 'Alphabetical order')}
  ${sortOpt('status', 'By Status', 'Online devices first')}
  ${sortOpt('recent', 'Recently Added', 'Newest devices first')}
`)}

${sheet('layout', 'Device Layout', 'sheet-back-settings', 'fa-chevron-left', `
  ${layoutOpt('grid', 'fa-table-cells-large', 'Grid', '2-column equal tiles')}
  ${layoutOpt('list', 'fa-list', 'List', 'Full-width rows')}
  ${layoutOpt('bento', 'fa-border-all', 'Bento', 'First card spans full width')}
  ${layoutOpt('compact', 'fa-grip', 'Compact', '3-column dense grid')}
`)}

${sheet('createRoom', 'Create Room', 'sheet-close', 'fa-xmark', `
  <div class="p-label">Room Name</div>
  <div class="p-input-row" style="margin-bottom:10px;">
    <input type="text" class="p-input" data-ref="roomName" placeholder="e.g. Living Room" maxlength="24" autocomplete="off">
  </div>
  <div class="room-preset-scroll" data-ref="roomPresets"></div>
  <div class="p-label">Choose Icon</div>
  <div data-ref="emojiPicker" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;"></div>
  <button type="button" class="p-save-btn" data-action="room-create" style="width:100%;padding:13px;border-radius:var(--radius-md);font-size:0.9rem;">Create Room</button>
`)}

${sheet('addToRoom', 'Add Device', 'sheet-close', 'fa-xmark', `
  ${hint('Select a device to add to this room. Devices already in this room are shown as assigned.')}
  <div data-ref="addList"></div>
  <button type="button" data-action="room-add-confirm" data-ref="addConfirm" style="display:none;width:100%;padding:13px;border-radius:var(--radius-md);font-size:0.9rem;font-weight:700;background:rgba(10,132,255,0.12);border:1px solid rgba(10,132,255,0.3);color:var(--active-blue);margin-top:12px;">Confirm</button>
`, 'style="max-height:80vh;"')}

${sheet('removeScope', 'Remove Device', 'sheet-close', 'fa-xmark', `
  ${hint('Choose how many devices you\'d like to remove.')}
  <div class="sheet-item remove-scope-item" data-action="remove-current">
    <div class="item-icon danger-soft"><i class="fa-solid fa-plug-circle-xmark"></i></div>
    <div class="item-body"><div class="item-title" data-ref="removeCurrentLabel">Current Device</div><div class="item-sub">Remove only this device</div></div>
    <i class="fa-solid fa-chevron-right item-chevron"></i>
  </div>
  <div class="sheet-item remove-scope-item" data-action="remove-multiple">
    <div class="item-icon danger-soft"><i class="fa-solid fa-layer-group"></i></div>
    <div class="item-body"><div class="item-title">Multiple Devices</div><div class="item-sub">Pick several devices to remove</div></div>
    <i class="fa-solid fa-chevron-right item-chevron"></i>
  </div>
`)}

${sheet('removeMulti', 'Select Devices', 'sheet-close', 'fa-xmark', `
  ${hint('Select the devices you want to remove.')}
  <div data-ref="removeList"></div>
  <button type="button" data-action="remove-multi-confirm" data-ref="removeConfirm" style="display:none;width:100%;padding:13px;border-radius:var(--radius-md);font-size:0.9rem;font-weight:700;background:var(--danger-dim);border:1px solid rgba(255,69,58,0.3);color:var(--danger);margin-top:12px;">Select</button>
`, 'style="max-height:80vh;"')}

<div class="device-menu-overlay" data-ref="menuOverlay" data-action="menu-close"></div>
<div class="device-menu-popover" data-ref="menuPopover" role="menu">
  <div class="device-menu-header">
    <div class="device-menu-header-name" data-ref="menuName"></div>
    <div class="device-menu-header-id" data-ref="menuId"></div>
  </div>
  <div class="device-menu-item disabled"><i class="fa-solid fa-pen"></i> Rename</div>
  <div class="device-menu-item danger" data-action="menu-remove" role="menuitem"><i class="fa-solid fa-trash-can"></i> Remove</div>
</div>`;
