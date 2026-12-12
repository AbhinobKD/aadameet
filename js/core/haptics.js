import { local, KEYS } from './storage.js';

/**
 * Unified haptics (dashboard and controller used to carry two slightly different copies —
 * the controller defaulted "controller button" haptics to OFF while the settings UI showed ON).
 * Default is now ON everywhere, matching what the settings screen has always displayed.
 */
const canVibrate = () => 'vibrate' in navigator;

export const haptics = {
  intensity: () => parseInt(local.get(KEYS.hapticsIntensity, '50'), 10) || 50,
  forController: () => local.getBool(KEYS.hapticsController, true),
  forAll: () => local.getBool(KEYS.hapticsAll, false),

  save({ controller, all, intensity }) {
    local.set(KEYS.hapticsController, controller);
    local.set(KEYS.hapticsAll, all);
    local.set(KEYS.hapticsIntensity, intensity);
  },
  pulse(ms) { if (canVibrate() && ms > 0) navigator.vibrate(ms); },

  /** Generic UI tap — only when the user opted into "All buttons". */
  tap() { if (this.forAll()) this.pulse(this.intensity()); },
  /** Power-button feedback — "Controller" or "All". */
  power() { if (this.forController() || this.forAll()) this.pulse(this.intensity()); },
  /** Double pulse for a refused action (device offline). */
  decline() {
    if (!(this.forController() || this.forAll()) || !canVibrate()) return;
    const d = this.intensity();
    navigator.vibrate([Math.round(d * 0.6), 70, Math.round(d * 0.8)]);
  },
  /** Light detent for pickers. */
  tick() { if (canVibrate()) navigator.vibrate(8); },
};
