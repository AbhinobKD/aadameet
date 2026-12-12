import { toast } from '../../core/toast.js';
import { haptics } from '../../core/haptics.js';
import { escapeHtml, qsa } from '../../core/dom.js';

/**
 * Timer / Schedule / Automation panels.
 * NOTE: these three are still UI-only ("Upcoming" in the interface) exactly as in the legacy app — nothing
 * is sent to the device. They live in their own module so wiring them to MQTT later is a local change.
 */
const ITEM_H = 64;
const TRIGGER_META = {
  sunrise: { icon: 'fa-solid fa-sun', label: 'Sunrise', sub: 'Turns ON at local sunrise' },
  sunset:  { icon: 'fa-solid fa-moon', label: 'Sunset', sub: 'Turns ON at local sunset' },
  away:    { icon: 'fa-solid fa-location-dot', label: 'When Away', sub: 'Turns OFF when you leave' },
  arrive:  { icon: 'fa-solid fa-house-circle-check', label: 'When You Arrive', sub: 'Turns ON when you arrive' },
  power:   { icon: 'fa-solid fa-plug-circle-bolt', label: 'Power Threshold', sub: 'Acts on wattage limit' },
};

export function createFeatures({ el, ref, sheets }) {
  /* ── state (reset whenever the controller switches to a different device) ── */
  let timer, schedules, automations, selectedDays, selectedTrigger, schedAction, timerAction, vals;
  let timerTimeout = null, capsuleRaf = null, drumsBuilt = false;

  function reset() {
    clearTimeout(timerTimeout); timerTimeout = null;
    cancelAnimationFrame(capsuleRaf); capsuleRaf = null;
    timer = { endTime: null, durationSec: 0 };
    schedules = []; automations = [];
    selectedDays = new Set(); selectedTrigger = null;
    schedAction = 'ON'; timerAction = 'ON';
    vals = { h: 0, m: 30, s: 0 };
    drumsBuilt = false;
    ref('timerCard').classList.remove('active-feature');
    ref('scheduleCard').classList.remove('active-feature');
    ref('autoCard').classList.remove('active-feature');
    hideCapsule();
  }

  /* ── drum picker ── */
  const COLS = [['drumHours', 'h', 24], ['drumMinutes', 'm', 60], ['drumSeconds', 's', 60]];

  function fillDrum(col, count, initial) {
    const spacer = () => Object.assign(document.createElement('div'), { className: 'timer-picker-spacer' });
    const frag = document.createDocumentFragment();
    frag.appendChild(spacer());
    for (let i = 0; i < count; i++) {
      const item = document.createElement('div');
      item.className = 'timer-picker-item';
      item.textContent = String(i).padStart(2, '0');
      frag.appendChild(item);
    }
    frag.appendChild(spacer());
    col.replaceChildren(frag);
    requestAnimationFrame(() => { col.scrollTop = initial * ITEM_H; });
  }

  function attachDrum(col, key, max) {
    let last = -1, scrollTimer = null, editing = false;
    col.addEventListener('scroll', () => {
      const val = Math.max(0, Math.min(Math.round(col.scrollTop / ITEM_H), max - 1));
      if (val !== last) { last = val; haptics.tick(); vals[key] = val; }
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => col.scrollTo({ top: val * ITEM_H, behavior: 'smooth' }), 80);
    }, { passive: true });

    col.addEventListener('click', (e) => {
      if (editing) return;
      const item = e.target.closest('.timer-picker-item');
      if (!item) return;
      const snapped = Math.round(col.scrollTop / ITEM_H);
      const idx = Array.from(col.querySelectorAll('.timer-picker-item')).indexOf(item);
      if (idx !== snapped) { col.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' }); return; }

      editing = true;                                    // tap the centred value to type it
      const input = document.createElement('input');
      Object.assign(input, { type: 'number', inputMode: 'numeric', min: 0, max: max - 1, value: snapped, className: 'drum-tap-input' });
      input.setAttribute('autocomplete', 'off');
      col.closest('.timer-picker-col-wrap').appendChild(input);
      input.focus(); input.select();
      const commit = () => {
        if (!editing) return;
        let v = parseInt(input.value, 10);
        if (Number.isNaN(v)) v = snapped;
        v = Math.max(0, Math.min(v, max - 1));
        vals[key] = v; last = v; haptics.tick();
        editing = false; input.remove();
        requestAnimationFrame(() => col.scrollTo({ top: v * ITEM_H, behavior: 'smooth' }));
      };
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault(); commit();
          const i = COLS.findIndex(c => c[1] === key);
          const next = COLS[i + 1] && ref(COLS[i + 1][0]);
          if (next) setTimeout(() => next.querySelectorAll('.timer-picker-item')[Math.round(next.scrollTop / ITEM_H)]?.click(), 50);
        } else if (ev.key === 'Escape') { editing = false; input.remove(); }
      });
      input.addEventListener('blur', () => setTimeout(commit, 100));
    });
  }

  function buildDrums() {
    COLS.forEach(([name, key, max]) => {
      const col = ref(name);
      if (!drumsBuilt) attachDrum(col, key, max);        // listeners are attached exactly once
      fillDrum(col, max, vals[key]);
    });
    drumsBuilt = true;
  }

  /* ── capsule on the Timer card ── */
  const fmt = (t) => {
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  };
  function showCapsule() {
    const slot = ref('timerSlot');
    slot.classList.add('capsule-active');
    slot.innerHTML = `<div class="timer-card-capsule"><div class="timer-capsule-time">--:--</div>
      <div class="timer-capsule-bar-wrap"><div class="timer-capsule-bar" style="width:100%"></div></div></div>`;
    tickCapsule();
  }
  function hideCapsule() {
    cancelAnimationFrame(capsuleRaf); capsuleRaf = null;
    const slot = ref('timerSlot');
    slot.classList.remove('capsule-active');
    slot.innerHTML = '<i class="fa-solid fa-hourglass-half"></i>';
  }
  function tickCapsule() {
    cancelAnimationFrame(capsuleRaf);
    const timeEl = ref('timerSlot').querySelector('.timer-capsule-time');
    const barEl = ref('timerSlot').querySelector('.timer-capsule-bar');
    (function frame() {
      if (!timer.endTime || !timeEl) return;
      const rem = Math.max(0, Math.ceil((timer.endTime - Date.now()) / 1000));
      timeEl.textContent = fmt(rem);
      if (barEl && timer.durationSec > 0) barEl.style.width = (rem / timer.durationSec * 100).toFixed(2) + '%';
      if (rem > 0) capsuleRaf = requestAnimationFrame(frame);
    })();
  }

  /* ── schedule / automation lists ── */
  function renderSchedules() {
    const list = ref('scheduleList');
    if (!schedules.length) {
      list.innerHTML = '<div class="schedule-empty"><i class="fa-regular fa-calendar"></i>No schedules yet.<br>Add one below.</div>';
      ref('scheduleCard').classList.remove('active-feature');
      return;
    }
    list.innerHTML = schedules.map((sc, i) => `
      <div class="schedule-item">
        <div class="schedule-item-time">${escapeHtml(sc.time)}</div>
        <div class="schedule-item-body">
          <span class="schedule-item-action ${sc.action === 'ON' ? 'on' : 'off'}">${sc.action}</span>
          <div class="schedule-item-days">${escapeHtml(sc.days)}</div>
        </div>
        <div class="schedule-toggle ${sc.enabled ? 'enabled' : ''}" data-action="sched-toggle" data-i="${i}" role="switch"></div>
        <button type="button" class="icon-btn" data-action="sched-delete" data-i="${i}" style="width:32px;height:32px;font-size:12px;color:var(--danger);" aria-label="Delete schedule"><i class="fa-solid fa-trash"></i></button>
      </div>`).join('');
    ref('scheduleCard').classList.toggle('active-feature', schedules.some(s => s.enabled));
  }
  function renderAutomations() {
    const list = ref('automationList');
    if (!automations.length) {
      list.innerHTML = '<div class="automation-empty"><i class="fa-solid fa-bolt"></i>No automations yet.<br>Choose a trigger below.</div>';
      ref('autoCard').classList.remove('active-feature');
      return;
    }
    list.innerHTML = automations.map((a, i) => `
      <div class="automation-item">
        <div class="automation-item-icon"><i class="${a.icon}"></i></div>
        <div class="automation-item-body"><div class="automation-item-title">${a.label}</div><div class="automation-item-sub">${a.sub}</div></div>
        <div class="schedule-toggle ${a.enabled ? 'enabled' : ''}" data-action="auto-toggle" data-i="${i}" role="switch"></div>
        <button type="button" class="icon-btn" data-action="auto-delete" data-i="${i}" style="width:32px;height:32px;font-size:12px;color:var(--danger);margin-left:4px;" aria-label="Delete automation"><i class="fa-solid fa-trash"></i></button>
      </div>`).join('');
    ref('autoCard').classList.toggle('active-feature', automations.some(a => a.enabled));
  }

  const select = (selector, value) => qsa(el, selector).forEach(c => c.classList.toggle('selected', c.dataset.value === value));

  const actions = {
    'timer-open': () => { sheets.open('timer'); buildDrums(); },
    'timer-action': (n) => { timerAction = n.dataset.value; select('[data-action="timer-action"]', timerAction); },
    'timer-quick': (n) => { vals = { h: +n.dataset.h, m: +n.dataset.m, s: +n.dataset.s }; buildDrums(); },
    'timer-start': () => {
      const { h, m, s } = vals;
      const total = h * 3600 + m * 60 + s;
      if (total <= 0) { toast('Set a duration first'); return; }
      clearTimeout(timerTimeout);
      timer = { endTime: Date.now() + total * 1000, durationSec: total };
      const action = timerAction;
      timerTimeout = setTimeout(() => {
        timerTimeout = null; timer = { endTime: null, durationSec: 0 };
        hideCapsule();
        ref('timerCard').classList.remove('active-feature');
        toast(`Timer ended — action: ${action}`);
      }, total * 1000);
      ref('timerCard').classList.add('active-feature');
      toast(`Timer set for ${`${h ? h + 'h ' : ''}${m ? m + 'm ' : ''}${s ? s + 's' : ''}`.trim()}`);
      showCapsule();
      sheets.close();
    },
    'timer-cancel': () => {
      clearTimeout(timerTimeout); timerTimeout = null;
      timer = { endTime: null, durationSec: 0 };
      hideCapsule();
      ref('timerCard').classList.remove('active-feature');
      toast('Timer cancelled');
      sheets.close();
    },

    'schedule-open': () => { renderSchedules(); sheets.open('schedule'); },
    'sched-action': (n) => { schedAction = n.dataset.value; select('[data-action="sched-action"]', schedAction); },
    'day-toggle': (n) => {
      const d = n.dataset.day;
      selectedDays.has(d) ? selectedDays.delete(d) : selectedDays.add(d);
      n.classList.toggle('selected', selectedDays.has(d));
    },
    'sched-add': () => {
      const time = ref('scheduleTime').value;
      if (!time) { toast('Set a time first'); return; }
      schedules.push({ id: Date.now(), time, action: schedAction, days: selectedDays.size ? [...selectedDays].join(', ') : 'Once', enabled: true });
      renderSchedules();
      toast('Schedule added');
    },
    'sched-toggle': (n) => { const s = schedules[+n.dataset.i]; s.enabled = !s.enabled; renderSchedules(); },
    'sched-delete': (n) => { schedules.splice(+n.dataset.i, 1); renderSchedules(); toast('Schedule removed'); },

    'automation-open': () => { renderAutomations(); sheets.open('automation'); },
    'trigger-pick': (n) => {
      selectedTrigger = selectedTrigger === n.dataset.trigger ? null : n.dataset.trigger;
      qsa(el, '.trigger-option').forEach(o => o.classList.toggle('selected', o.dataset.trigger === selectedTrigger));
    },
    'auto-add': () => {
      if (!selectedTrigger) { toast('Select a trigger first'); return; }
      automations.push({ id: Date.now(), trigger: selectedTrigger, ...TRIGGER_META[selectedTrigger], enabled: true });
      selectedTrigger = null;
      qsa(el, '.trigger-option').forEach(o => o.classList.remove('selected'));
      renderAutomations();
      toast('Automation added');
    },
    'auto-toggle': (n) => { const a = automations[+n.dataset.i]; a.enabled = !a.enabled; renderAutomations(); },
    'auto-delete': (n) => { automations.splice(+n.dataset.i, 1); renderAutomations(); toast('Automation removed'); },
  };

  reset();
  return {
    actions, reset,
    pause() { cancelAnimationFrame(capsuleRaf); capsuleRaf = null; },
    resume() { if (timer.endTime) showCapsule(); },
  };
}
