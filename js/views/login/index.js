import { navigate, openLayer, closeLayer } from '../../core/navigation.js';
import { authenticate, switchAccount, clearAccount, getSavedEmail } from '../../core/auth.js';
import { ASSETS } from '../../core/config.js';

const EYE_OPEN = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
const EYE_OFF = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';

const TEMPLATE = `
<div class="login-container">
  <div class="hero"></div>
  <div class="hero-fade"></div>

  <div class="node-card node-1"><div class="node-dot on"></div><div class="node-label">Living Room Plug</div><div class="node-status on">On</div></div>
  <div class="node-card node-2"><div class="node-dot off"></div><div class="node-label">Bedroom Lamp</div><div class="node-status off">Off</div></div>
  <div class="node-card node-3"><div class="node-dot on"></div><div class="node-label">Office Plug</div><div class="node-status on">On</div></div>
  <div class="node-card node-4"><div class="node-dot on"></div><div class="node-label">Kitchen Socket</div><div class="node-status on">On</div></div>
  <div class="node-card node-5"><div class="node-dot off"></div><div class="node-label">Study Plug</div><div class="node-status off">Off</div></div>
  <div class="node-card node-6"><div class="node-dot on"></div><div class="node-label">Hall Plug</div><div class="node-status on">On</div></div>

  <div class="brand-block">
    <div class="brand-headline">Control<br><em>everything</em><br>at home.</div>
    <div class="brand-desc">Manage devices, and automate your space — all in one place.</div>
    <div class="stat-strip">
      <div class="stat-item"><div class="stat-num">24/7</div><div class="stat-label">Live monitoring</div></div>
      <div class="stat-item"><div class="stat-num">MQTT</div><div class="stat-label">Realtime sync</div></div>
    </div>
  </div>

  <div class="login-card">
    <div class="card-inner">
      <div class="card-handle"></div>
      <div class="card-header">
        <div class="card-title">Sign in<span>Enter your credentials to continue</span></div>
        <div class="logo-mark" data-ref="logo"><img src="${ASSETS.logo512}" alt="AADAconnect"></div>
      </div>

      <form data-ref="form" novalidate>
        <div class="form-group">
          <label class="field-label" for="login-email">Email Address</label>
          <div class="input-wrapper">
            <input type="email" id="login-email" class="no-right-icon" placeholder="your@email.com" autocomplete="username" inputmode="email" autocapitalize="off" spellcheck="false" required>
            <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          </div>
          <div class="error" data-ref="emailError">Please enter a valid email address</div>
        </div>

        <div class="form-group">
          <label class="field-label" for="login-password">Password</label>
          <div class="input-wrapper">
            <input type="password" id="login-password" class="has-toggle" placeholder="Enter your password" autocomplete="current-password" required>
            <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <svg class="password-toggle" data-ref="togglePassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="button" aria-label="Show password">${EYE_OPEN}</svg>
          </div>
          <div class="error" data-ref="passwordError">Please enter a password</div>
        </div>
        <div class="error" data-ref="loginError"></div>
        <button type="submit" class="submit-btn" data-ref="submit">Continue</button>
      </form>

      <div class="info-section">
        <p class="info-text" data-ref="infoText">Your credentials generate a unique, secure access key to your devices.</p>
        <div class="account-info" data-ref="accountInfo">
          <div class="account-label">Currently saved account</div>
          <div class="saved-email" data-ref="savedEmail"></div>
          <button type="button" class="clear-btn" data-ref="clearBtn">Clear Saved Account</button>
        </div>
      </div>
    </div>
  </div>

  <div class="toast-notification" data-ref="toast" role="status"></div>
</div>

<div class="modal-overlay" data-modal="switch">
  <div class="modal-content">
    <div class="modal-handle"></div>
    <div class="modal-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg></div>
    <h2 class="modal-title">Switch Account?</h2>
    <p class="modal-message">An account (<span class="modal-email" data-ref="existingEmail"></span>) is already saved. Do you want to switch to the new account?</p>
    <div class="modal-buttons">
      <button type="button" class="modal-btn modal-btn-secondary" data-ref="switchCancel">Cancel</button>
      <button type="button" class="modal-btn modal-btn-primary" data-ref="switchOk">Switch</button>
    </div>
  </div>
</div>

<div class="modal-overlay" data-modal="clear">
  <div class="modal-content">
    <div class="modal-handle"></div>
    <div class="modal-icon danger-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18 M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M10 11v6 M14 11v6"/></svg></div>
    <h2 class="modal-title">Clear Account?</h2>
    <p class="modal-message">Are you sure you want to clear the saved account (<span class="modal-email" data-ref="clearEmail"></span>)? This will immediately log you out.</p>
    <div class="modal-buttons">
      <button type="button" class="modal-btn modal-btn-secondary" data-ref="clearCancel">Cancel</button>
      <button type="button" class="modal-btn modal-btn-danger" data-ref="clearOk">Clear Account</button>
    </div>
  </div>
</div>

<div class="premium-transition" data-ref="transition">
  <div class="premium-bg-secondary"></div>
  <div class="premium-bg-primary"></div>
  <div class="premium-content">
    <div class="premium-icon-wrapper">
      <svg class="premium-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
    </div>
    <div class="premium-title" data-ref="premiumTitle">Welcome back</div>
    <div class="premium-subtitle">
      <span data-ref="premiumSubtitle">Taking you to your dashboard</span>
      <div class="premium-loader-dots"><span></span><span></span><span></span></div>
    </div>
  </div>
</div>`;

const SUCCESS_MS = 1700;

export function createLoginView() {
  const el = document.createElement('div');
  el.className = 'view v-login';
  el.dataset.level = '0';
  el.innerHTML = TEMPLATE;

  const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
  const modal = (n) => el.querySelector(`[data-modal="${n}"]`);
  const emailInput = el.querySelector('#login-email');
  const passwordInput = el.querySelector('#login-password');
  let pendingCreds = null;
  let toastTimer = null;
  let leaveTimer = null;

  // broken/missing logo → icon fallback (replaces the inline onerror handler)
  const logo = ref('logo');
  logo.querySelector('img').addEventListener('error', () => {
    logo.innerHTML = '<i class="fa-solid fa-plug-circle-bolt"></i>';
  });
  logo.addEventListener('contextmenu', (e) => e.preventDefault());

  const showToast = (msg) => {
    const t = ref('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  };

  function refreshAccountInfo() {
    const saved = getSavedEmail();
    ref('savedEmail').textContent = saved;
    ref('accountInfo').classList.toggle('show', !!saved);
    ref('infoText').style.display = saved ? 'none' : '';
  }

  function openModal(name) {
    const m = modal(name);
    openLayer(() => m.classList.remove('active'));
    m.classList.add('active');
  }

  function success(title, subtitle) {
    ref('premiumTitle').textContent = title;
    ref('premiumSubtitle').textContent = subtitle;
    ref('transition').classList.add('active');
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => navigate('/home', { replace: true }), SUCCESS_MS);
  }

  ref('togglePassword').addEventListener('click', (e) => {
    const show = passwordInput.type === 'password';
    passwordInput.type = show ? 'text' : 'password';
    e.currentTarget.innerHTML = show ? EYE_OFF : EYE_OPEN;
    e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  ref('form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;          // never trimmed: leading/trailing spaces may be intentional
    ['emailError', 'passwordError', 'loginError'].forEach(n => ref(n).classList.remove('show'));
    if (!email || !password) {
      if (!email) ref('emailError').classList.add('show');
      if (!password) ref('passwordError').classList.add('show');
      return;
    }
    const submit = ref('submit');
    submit.classList.add('loading');
    try {
      const result = await authenticate(email, password);
      if (result.status === 'created') success('Connection Secured', 'Initializing your secure dashboard...');
      else if (result.status === 'ok') success('Welcome back', 'Connecting to your network...');
      else {
        pendingCreds = result.creds;
        ref('existingEmail').textContent = getSavedEmail();
        openModal('switch');
        submit.classList.remove('loading');
      }
    } catch (err) {
      console.error('[login]', err);
      ref('loginError').textContent = 'Sign-in is unavailable in this browser (secure context required).';
      ref('loginError').classList.add('show');
      submit.classList.remove('loading');
    }
  });

  // Switch-account modal
  ref('switchOk').addEventListener('click', () => {
    if (!pendingCreds) return;
    const creds = pendingCreds; pendingCreds = null;
    switchAccount(creds);
    closeLayer();
    success('Account Switched', 'Connecting to secure dashboard...');
  });
  const cancelSwitch = () => {
    pendingCreds = null;
    ref('loginError').textContent = 'Please use the saved account or clear it to create a new one';
    ref('loginError').classList.add('show');
    ref('submit').classList.remove('loading');
  };
  ref('switchCancel').addEventListener('click', () => { closeLayer(); cancelSwitch(); });
  modal('switch').addEventListener('click', (e) => { if (e.target === e.currentTarget) { closeLayer(); cancelSwitch(); } });

  // Clear-account modal
  ref('clearBtn').addEventListener('click', () => {
    const saved = getSavedEmail();
    if (!saved) { showToast('No account saved to clear'); return; }
    ref('clearEmail').textContent = saved;
    openModal('clear');
  });
  ref('clearCancel').addEventListener('click', () => closeLayer());
  modal('clear').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeLayer(); });
  ref('clearOk').addEventListener('click', async () => {
    await closeLayer();
    clearAccount();
    emailInput.value = ''; passwordInput.value = '';
    refreshAccountInfo();
    showToast('Saved account cleared');
  });

  return {
    el, level: 0,
    onShow() {
      ref('transition').classList.remove('active');
      ref('submit').classList.remove('loading');
      passwordInput.value = '';
      passwordInput.type = 'password';
      ['emailError', 'passwordError', 'loginError'].forEach(n => ref(n).classList.remove('show'));
      refreshAccountInfo();
    },
    onHide() {
      clearTimeout(leaveTimer);
      passwordInput.value = '';
    },
  };
}
