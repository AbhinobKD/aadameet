import { ASSETS } from '../../core/config.js';

const sheet = (name, title, closeIcon, body, { footer = '', tag = '', backAction = 'sheet-close' } = {}) => `
<div class="sheet" data-sheet="${name}" role="dialog" aria-label="${title}">
  <div class="sheet-handle-area">
    <div class="sheet-handle"></div>
    <div class="sheet-header">
      <button type="button" class="sheet-back" data-action="${backAction}" aria-label="Close"><i class="fa-solid ${closeIcon}"></i></button>
      <div class="sheet-title">${title}</div>
      ${tag}
    </div>
  </div>
  <div class="sheet-scroll">${body}</div>
  ${footer}
</div>`;

const upcoming = '<span class="sheet-upcoming-tag">Upcoming</span>';
const actionChip = (action, label, icon, selected, attr) =>
  `<div class="timer-action-chip${selected ? ' selected' : ''}" data-action="${attr}" data-value="${action}"><i class="fa-solid ${icon}" style="margin-right:5px;"></i>${label}</div>`;
const trigger = (key, icon, title, sub) => `
  <div class="trigger-option" data-action="trigger-pick" data-trigger="${key}">
    <div class="trigger-option-icon"><i class="fa-solid ${icon}"></i></div>
    <div class="trigger-option-body"><div class="trigger-option-title">${title}</div><div class="trigger-option-sub">${sub}</div></div>
    <i class="fa-solid fa-check trigger-check"></i>
  </div>`;
const quick = (h, m, s, label) => `<div class="timer-quick-chip" data-action="timer-quick" data-h="${h}" data-m="${m}" data-s="${s}">${label}</div>`;
const day = (d, label) => `<div class="day-chip" data-action="day-toggle" data-day="${d}">${label}</div>`;

export const controlTemplate = `
<div class="status-top-fade fade-offline" data-ref="topFade"></div>
<div class="phone">
  <header class="header">
    <button type="button" class="back-btn" data-action="back"><i class="fa-solid fa-chevron-left"></i> Back</button>
    <div class="header-right">
      <button type="button" class="icon-btn" data-action="refresh" data-ref="refreshBtn" title="Refresh" aria-label="Refresh status"><i class="fa-solid fa-arrows-rotate"></i></button>
      <button type="button" class="icon-btn" data-action="theme" title="Toggle theme" aria-label="Toggle theme"><i class="fa-solid fa-moon" data-ref="themeIcon"></i></button>
    </div>
  </header>

  <div class="content">
    <div class="hero-section">
      <div class="hero-glow" data-ref="glow"></div>
      <img src="${ASSETS.deviceImage}" alt="Device model" class="hero-image" data-ref="heroImage" draggable="false">
      <div class="hero-image-shield"></div>
    </div>

    <div class="bottom-section">
      <div class="device-card-header" data-ref="card" style="padding-bottom:max(32px, calc(env(safe-area-inset-bottom, 0px) + 32px))">
        <div class="device-meta-row">
          <div class="device-meta-left">
            <div class="device-name-wrap">
              <div class="device-label-tag" data-ref="labelTag">Smart Device</div>
              <div class="device-name-text" data-ref="name">Loading...</div>
              <div class="device-room-badge" data-action="room-open" data-ref="roomBadge"><span data-ref="roomBadgeText"></span></div>
            </div>
          </div>
          <div class="device-action-chips">
            <button type="button" class="action-chip" data-action="rename-open" title="Rename" aria-label="Rename device"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="action-chip room-chip" data-action="room-open" title="Room" aria-label="Assign to room"><i class="fa-solid fa-door-open"></i></button>
          </div>
        </div>

        <div class="power-toggle-wrap" data-ref="powerWrap">
          <div class="power-toggle-row" data-ref="powerRow">
            <div class="power-toggle-labels">
              <div class="power-toggle-title">Power</div>
              <div class="power-status-text status-checking" data-ref="statusMsg" aria-live="polite">Checking status...</div>
            </div>
            <div class="power-toggle-switch disabled" data-action="power" data-ref="powerSwitch" role="switch" aria-checked="false" aria-label="Power" tabindex="0">
              <div class="toggle-track"><div class="toggle-track-labels"><span class="toggle-track-label tl-on">ON</span><span class="toggle-track-label tl-off">OFF</span></div></div>
              <div class="toggle-thumb"><i class="fa-solid fa-power-off"></i></div>
            </div>
          </div>
        </div>

        <div class="feature-cards-row">
          <div class="feature-card timer-card" data-action="timer-open" data-ref="timerCard" role="button">
            <div class="feature-card-badge"></div>
            <div id="timerCardIconSlot" data-ref="timerSlot" class="feature-card-icon"><i class="fa-solid fa-hourglass-half"></i></div>
            <span class="feature-card-label">Timer</span>
          </div>
          <div class="feature-card schedule-card" data-action="schedule-open" data-ref="scheduleCard" role="button">
            <div class="feature-card-badge"></div>
            <i class="fa-solid fa-calendar-check feature-card-icon"></i>
            <span class="feature-card-label">Schedule</span>
          </div>
          <div class="feature-card auto-card" data-action="automation-open" data-ref="autoCard" role="button">
            <div class="feature-card-badge"></div>
            <i class="fa-solid fa-bolt feature-card-icon"></i>
            <span class="feature-card-label">Automate</span>
          </div>
        </div>

        <div class="conn-row">
          <div class="conn-left">
            <div class="conn-dot" data-ref="connDot"></div>
            <div><div class="conn-text" data-ref="connText">Connecting...</div><div class="conn-subtext">MQTT Server</div></div>
          </div>
          <div class="ping-badge" data-ref="pingBadge"><i class="fa-solid fa-signal"></i><span data-ref="pingText">—</span></div>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="overlay" data-role="overlay"></div>

${sheet('rename', 'Rename Device', 'fa-xmark', `
  <div class="sheet-input-wrap">
    <div class="sheet-input-label">Custom Name</div>
    <input type="text" class="sheet-input" data-ref="renameInput" placeholder="e.g. Living Room Lamp" maxlength="32" autocomplete="off">
  </div>
  <button type="button" class="sheet-btn primary" data-action="rename-save">Save Name</button>
  <button type="button" class="sheet-btn secondary" data-action="sheet-close" style="margin-top:8px;">Cancel</button>
`)}

${sheet('room', 'Assign to Room', 'fa-xmark', `
  <div class="sheet-cat">Current Room</div>
  <div class="room-option selected" data-ref="roomCurrent" style="display:none;">
    <div class="room-option-icon" data-ref="roomCurrentEmoji">🏠</div>
    <div class="room-option-name" data-ref="roomCurrentName">—</div>
    <div class="room-option-count"></div>
    <i class="fa-solid fa-check room-option-check"></i>
  </div>
  <div class="sheet-cat">All Rooms</div>
  <div data-ref="roomOptions"></div>
  <div style="height:8px;"></div>
`, { footer: `
  <div class="sheet-footer">
    <button type="button" class="sheet-btn primary" data-action="room-create-open"><i class="fa-solid fa-plus" style="margin-right:6px;"></i> Create New Room</button>
    <button type="button" class="sheet-btn danger" data-action="room-remove" data-ref="roomRemove" style="margin-top:8px;"><i class="fa-solid fa-door-closed" style="margin-right:6px;"></i> Remove from Room</button>
  </div>` })}

${sheet('createRoom', 'Create Room', 'fa-arrow-left', `
  <div class="sheet-input-wrap">
    <div class="sheet-input-label">Room Name</div>
    <input type="text" class="sheet-input" data-ref="newRoomName" placeholder="e.g. Living Room" maxlength="24" autocomplete="off">
  </div>
  <div class="sheet-input-wrap">
    <div class="sheet-input-label">Choose Icon</div>
    <div class="sheet-input-emoji-row" data-ref="emojiPicker"></div>
  </div>
  <button type="button" class="sheet-btn primary" data-action="room-create">Create Room</button>
  <button type="button" class="sheet-btn secondary" data-action="room-create-back" style="margin-top:8px;">Cancel</button>
`, { backAction: 'room-create-back' })}

${sheet('timer', 'Timer', 'fa-xmark', `
  <div class="timer-picker">
    <div class="timer-picker-col-wrap"><div class="timer-picker-col" data-ref="drumHours"></div><div class="timer-picker-label">HH</div></div>
    <div class="timer-picker-colon">:</div>
    <div class="timer-picker-col-wrap"><div class="timer-picker-col" data-ref="drumMinutes"></div><div class="timer-picker-label">MM</div></div>
    <div class="timer-picker-colon">:</div>
    <div class="timer-picker-col-wrap"><div class="timer-picker-col" data-ref="drumSeconds"></div><div class="timer-picker-label">SS</div></div>
  </div>
  <div class="sheet-cat">Action when timer ends</div>
  <div class="timer-action-row">
    ${actionChip('ON', 'Turn ON', 'fa-power-off', true, 'timer-action')}
    ${actionChip('OFF', 'Turn OFF', 'fa-power-off', false, 'timer-action')}
    ${actionChip('TOGGLE', 'Toggle', 'fa-repeat', false, 'timer-action')}
  </div>
  <div class="sheet-cat">Quick Set</div>
  <div class="timer-quick-row">
    ${quick(0, 5, 0, '5 min')}${quick(0, 15, 0, '15 min')}${quick(0, 30, 0, '30 min')}${quick(1, 0, 0, '1 hr')}${quick(2, 0, 0, '2 hr')}
  </div>
  <button type="button" class="sheet-btn primary" data-action="timer-start"><i class="fa-solid fa-play" style="margin-right:6px;"></i>Start Timer</button>
  <button type="button" class="sheet-btn secondary" data-action="timer-cancel" style="margin-top:8px;"><i class="fa-solid fa-stop" style="margin-right:6px;"></i>Cancel Timer</button>
`, { tag: upcoming })}

${sheet('schedule', 'Schedule', 'fa-xmark', `
  <div class="sheet-cat">Active Schedules</div>
  <div class="schedule-list" data-ref="scheduleList"></div>
  <div class="sheet-cat">Add New Schedule</div>
  <div class="sheet-input-wrap">
    <div class="sheet-input-label">Time</div>
    <div class="time-input-row"><input type="time" data-ref="scheduleTime" value="07:00"></div>
  </div>
  <div class="sheet-input-wrap">
    <div class="sheet-input-label">Action</div>
    <div class="timer-action-row" style="margin-bottom:0;">
      ${actionChip('ON', 'Turn ON', 'fa-power-off', true, 'sched-action')}
      ${actionChip('OFF', 'Turn OFF', 'fa-power-off', false, 'sched-action')}
    </div>
  </div>
  <div class="sheet-input-wrap">
    <div class="sheet-input-label">Repeat</div>
    <div class="days-picker">${day('M', 'M')}${day('T', 'T')}${day('W', 'W')}${day('Th', 'T')}${day('F', 'F')}${day('Sa', 'S')}${day('Su', 'S')}</div>
  </div>
  <button type="button" class="sheet-btn primary" data-action="sched-add"><i class="fa-solid fa-plus" style="margin-right:6px;"></i>Add Schedule</button>
`, { tag: upcoming })}

${sheet('automation', 'Automation', 'fa-xmark', `
  <div class="sheet-cat">Active Automations</div>
  <div class="automation-list" data-ref="automationList"></div>
  <div class="sheet-cat">Choose Trigger</div>
  ${trigger('sunrise', 'fa-sun', 'Sunrise', 'Turn ON at local sunrise')}
  ${trigger('sunset', 'fa-moon', 'Sunset', 'Turn ON at local sunset')}
  ${trigger('away', 'fa-location-dot', 'When Away', 'Turn OFF when you leave home')}
  ${trigger('arrive', 'fa-house-circle-check', 'When You Arrive', 'Turn ON when you get home')}
  ${trigger('power', 'fa-plug-circle-bolt', 'Power Threshold', 'Act when wattage exceeds a limit')}
  <button type="button" class="sheet-btn primary" data-action="auto-add" style="margin-top:8px;"><i class="fa-solid fa-plus" style="margin-right:6px;"></i>Add Automation</button>
`, { tag: upcoming })}`;
