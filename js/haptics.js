/* AADAmeet haptics. One small API (Haptics.tap / select / medium / success / warning / error / heavy), switched on and off from Settings.
   - Android, desktop Chrome and Firefox: navigator.vibrate patterns.
   - iPhone and iPad (Safari 17.4+, installed PWAs too): Safari has no Vibration API, but it plays a light tick when a hidden
     <input type="checkbox" switch> is toggled by a click inside a user gesture. We drive that to get taps, and chain ticks for patterns.
   - Anything else: silently does nothing (Haptics.supported is false, and Settings says so).
   Haptics are never played when the person turned them off, and never when the page is hidden. */
(() => {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const canVibrate = typeof navigator.vibrate === 'function';
  /* the switch trick is only worth trying where the "switch" attribute is understood */
  const canSwitch = ios && (() => { try { const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); return i.switch !== undefined || CSS.supports('-webkit-appearance', 'none'); } catch { return false; } })();
  let host = null;
  const tick = () => {
    if (!host || !host.isConnected) {
      host = document.createElement('label');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;left:-99px;top:-99px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
      const i = document.createElement('input');
      i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
      host.append(i);
      (document.body || document.documentElement).append(host);
    }
    host.click();
  };
  /* patterns are [vibrate, pause, vibrate, ...] in ms; on iOS every "vibrate" entry becomes one tick */
  const P = { select: [6], tap: [10], medium: [16], heavy: [28], success: [10, 40, 18], warning: [20, 60, 20], error: [26, 50, 26, 50, 40] };
  let enabled = true;
  function play(name) {
    if (!enabled || document.hidden) return false;
    const p = P[name]; if (!p) return false;
    if (canVibrate) { try { return navigator.vibrate(p); } catch { return false; } }
    if (canSwitch) {
      let t = 0;
      for (let i = 0; i < p.length; i += 2) { setTimeout(tick, t); t += p[i] + (p[i + 1] || 0) + 55; }
      return true;
    }
    return false;
  }
  const Haptics = {
    supported: canVibrate || canSwitch,
    how: canVibrate ? 'vibration' : canSwitch ? 'taptic' : 'none',
    setEnabled(on) { enabled = !!on; },
    get enabled() { return enabled; },
    select: () => play('select'), tap: () => play('tap'), medium: () => play('medium'), heavy: () => play('heavy'),
    success: () => play('success'), warning: () => play('warning'), error: () => play('error')
  };
  window.Haptics = Haptics;
  if (window.Prefs) { Haptics.setEnabled(Prefs.get('haptics')); Prefs.on((k, val) => { if (k === 'haptics') Haptics.setEnabled(val); }); }
})();
