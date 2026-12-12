import { back } from '../../core/navigation.js';
import { PROVISIONING_URL, PROVISIONING_SSID } from '../../core/config.js';
import { getProvisioning, clearProvisioning } from '../../core/provisioning.js';
import { confirmDialog } from '../../ui/confirm.js';
import { toast } from '../../core/toast.js';

const EYE_OPEN = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
const EYE_OFF = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
const REQUEST_TIMEOUT_MS = 10000;

const TEMPLATE = `
<div class="app">
  <div class="header">
    <div class="header-left">
      <div class="sub-greeting">AADAconnect</div>
      <div class="page-title">WiFi<br><strong>Setup</strong></div>
    </div>
    <button type="button" class="back-btn" data-ref="back" aria-label="Cancel setup"><i class="fa-solid fa-chevron-left"></i></button>
  </div>

  <div class="section-label">Your Device</div>
  <div class="content">
    <div class="device-tile">
      <div class="device-tile-left">
        <div class="device-tile-icon"><i class="fa-solid fa-plug-circle-bolt"></i></div>
        <div>
          <div class="device-tile-label">Device ID</div>
          <div class="device-tile-code" data-ref="deviceCode">Loading…</div>
        </div>
      </div>
      <i class="fa-solid fa-circle-check" style="color:var(--online);font-size:1.1rem;opacity:0.8;"></i>
    </div>
  </div>

  <div class="section-label">Setup Instructions</div>
  <div class="content">
    <div class="info-card">
      <div class="info-card-title"><i class="fa-solid fa-circle-info"></i> Follow these steps</div>
      <div class="steps">
        <div class="step"><div class="step-num">1</div><div class="step-text">Connect your phone to the WiFi network: <strong>${PROVISIONING_SSID}</strong></div></div>
        <div class="step"><div class="step-num">2</div><div class="step-text">Enter your home WiFi credentials in the form below</div></div>
        <div class="step"><div class="step-num">3</div><div class="step-text">Tap <strong>Configure Device</strong> to send settings to the plug</div></div>
        <div class="step"><div class="step-num">4</div><div class="step-text">Wait for the device to connect — it will appear in your dashboard</div></div>
      </div>
    </div>
  </div>

  <div class="section-label">WiFi Credentials</div>
  <div class="content">
    <div class="form-card">
      <form data-ref="form" novalidate>
        <div class="form-group">
          <label class="field-label" for="wifi-ssid">Network Name (SSID)</label>
          <div class="input-wrapper">
            <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>
            <input type="text" id="wifi-ssid" placeholder="Your WiFi network name" autocomplete="off" autocapitalize="off" spellcheck="false" required>
          </div>
        </div>
        <div class="form-divider"></div>
        <div class="form-group">
          <label class="field-label" for="wifi-password">WiFi Password</label>
          <div class="input-wrapper">
            <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <input type="password" id="wifi-password" class="has-toggle" placeholder="Your WiFi password" autocomplete="off" required>
            <svg class="password-toggle" data-ref="toggle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="button" aria-label="Show password">${EYE_OPEN}</svg>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn-secondary" data-ref="cancel">Cancel</button>
          <button type="submit" class="btn-primary" data-ref="submit"><i class="fa-solid fa-paper-plane" style="margin-right:6px;font-size:0.8rem;"></i>Configure Device</button>
        </div>
      </form>
      <div class="status-msg" data-ref="status" role="status"></div>
    </div>
  </div>
</div>

<div class="bottom-nav-wrap">
  <nav class="bottom-nav">
    <button type="button" class="nav-item active clickable" data-ref="home">
      <div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg></div><span>Home</span>
    </button>
    <div class="nav-item"><div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg></div><span>Search</span></div>
    <div class="nav-item nav-add"><div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg></div><span>Add</span></div>
    <div class="nav-item"><div class="nav-icon"><i class="fa-solid fa-door-open" style="font-size:20px;"></i></div><span>Rooms</span></div>
    <div class="nav-item"><div class="nav-icon"><svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg></div><span>More</span></div>
  </nav>
</div>`;

export function createWifiView() {
  const el = document.createElement('div');
  el.className = 'view v-wifi';
  el.dataset.level = '1';
  el.innerHTML = TEMPLATE;

  const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
  const ssidInput = el.querySelector('#wifi-ssid');
  const passInput = el.querySelector('#wifi-password');
  let leaveTimer = null;
  let inFlight = null;

  const status = (message, type) => {
    const s = ref('status');
    s.textContent = message;
    s.className = 'status-msg ' + (type || '');
  };

  async function leave(title, body) {
    if (await confirmDialog({ title, body, okLabel: 'Leave', cancelLabel: 'Stay', icon: 'fa-triangle-exclamation' })) {
      clearProvisioning();
      back('/home');
    }
  }
  ref('back').addEventListener('click', () => leave('Cancel Setup?', 'Are you sure? Device setup will be cancelled.'));
  ref('cancel').addEventListener('click', () => leave('Cancel Setup?', 'Are you sure? Device setup will be cancelled.'));
  ref('home').addEventListener('click', () => leave('Return to Dashboard?', 'Device setup will be cancelled and your progress will be lost.'));

  ref('toggle').addEventListener('click', (e) => {
    const show = passInput.type === 'password';
    passInput.type = show ? 'text' : 'password';
    e.currentTarget.innerHTML = show ? EYE_OFF : EYE_OPEN;
  });

  ref('form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const prov = getProvisioning();
    if (!prov) { toast('No device to configure', 'warn'); back('/home'); return; }
    const ssid = ssidInput.value.trim();
    const pass = passInput.value;
    if (!ssid || !pass) { status('Please fill in all fields', 'error'); return; }

    const submit = ref('submit');
    submit.disabled = true;
    status('Sending configuration to device…', 'info');

    const controller = new AbortController();
    inFlight = controller;
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);   // a dead AP must not hang the UI forever
    try {
      const response = await fetch(PROVISIONING_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ssid, pass, hashed_email: prov.hashed_email, hashed_password: prov.hashed_password, device_id: prov.device_id }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Device rejected configuration');
      await response.text();
      status('Device configured! Connecting to your network…', 'success');
      clearProvisioning();
      leaveTimer = setTimeout(() => back('/home'), 2200);
    } catch (err) {
      console.warn('[provisioning]', err);
      const timedOut = err?.name === 'AbortError';
      // An https:// page cannot call the plug's plain-http address — the browser blocks it before it leaves the phone.
      const mixedContent = !timedOut && err instanceof TypeError && location.protocol === 'https:';
      status(timedOut
        ? `The device did not answer. Make sure your phone is connected to the ${PROVISIONING_SSID} WiFi, then try again.`
        : mixedContent
          ? `Could not reach the device. Make sure you are connected to the ${PROVISIONING_SSID} WiFi. If you are, your browser may be blocking this secure page from talking to the plug — allow “Insecure content” for this site in the browser's site settings and try again.`
          : `Could not reach the device. Make sure you are connected to the ${PROVISIONING_SSID} WiFi.`, 'error');
      submit.disabled = false;
    } finally {
      clearTimeout(timeout);
      inFlight = null;
    }
  });

  return {
    el, level: 1,
    onShow() {
      const prov = getProvisioning();
      if (!prov) { toast('No device to configure', 'warn'); queueMicrotask(() => back('/home')); return; }
      ref('deviceCode').textContent = prov.device_id;
      ref('submit').disabled = false;
      status('', '');
    },
    onHide() {
      clearTimeout(leaveTimer);
      inFlight?.abort();
      ssidInput.value = ''; passInput.value = ''; passInput.type = 'password';
    },
  };
}
