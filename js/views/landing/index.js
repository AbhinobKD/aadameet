import { createLandingAnimation } from './landing-animation.js';
import { navigate } from '../../core/navigation.js';
import { getUser } from '../../core/auth.js';
import { onThemeChange } from '../../core/theme.js';

const TEMPLATE = `
  <div class="app-container">
    <div class="app-content">
      <div class="app-header"><span class="app-title">AADAconnect</span></div>

      <div class="graphic-container" id="canvasContainer" role="button" aria-label="Next feature">
        <div class="canvas-wrapper">
          <canvas id="vectorCanvas"></canvas>
          <div id="chipsContainer"></div>
        </div>
        <span class="graphic-hint">Synchronizing Ecosystem</span>
      </div>

      <div class="content-bottom">
        <div class="titles">
          <h1>Welcome</h1>
          <p id="statusText" aria-live="polite">Your journey starts from here</p>
        </div>
        <div class="actions">
          <button class="btn-get-started" data-ref="cta"><span data-ref="ctaLabel">Get Started</span></button>
        </div>
        <footer>
          <p>By pressing on “<span data-ref="ctaFooter">Get Started</span>” you agree<br>to our <a href="#/welcome">Terms of Service</a> and <a href="#/welcome">Privacy Policy</a></p>
        </footer>
      </div>
    </div>
  </div>`;

export function createLandingView() {
  const el = document.createElement('div');
  el.className = 'view v-landing';
  el.dataset.level = '0';
  el.innerHTML = TEMPLATE;

  const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
  const animation = createLandingAnimation(el);
  onThemeChange(() => animation.syncTheme());

  el.querySelector('#canvasContainer').addEventListener('click', () => animation.next());
  ref('cta').addEventListener('click', () => navigate(getUser() ? '/home' : '/login', { replace: true }));   // replace: Back from login leaves the app
  // the legal links are placeholders — keep them from changing the route
  el.querySelectorAll('footer a').forEach(a => a.addEventListener('click', (e) => e.preventDefault()));

  return {
    el, level: 0,
    onShow() {
      const label = getUser() ? 'Open Dashboard' : 'Get Started';
      ref('ctaLabel').textContent = label;
      ref('ctaFooter').textContent = label;
      animation.start();
    },
    onHide() { animation.stop(); },
  };
}
