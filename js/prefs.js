/* AADAmeet preferences. One small store, applied to <html> as data-* attributes and CSS variables, so the stylesheet does the rest.
   Loaded in <head>: the theme, accent and text size are right before the first paint (no flash of the wrong theme).
   Settings live under the localStorage key "prefs"; the two older keys ("theme", "notif") are migrated once. */
(() => {
  const KEY = 'prefs';
  const DEF = { theme: 'system', accent: 'teal', scale: 100, motion: 'system', bg: 'plain', enter: true, sound: true, notif: true, haptics: true, linkcheck: true };
  const ACCENTS = ['teal', 'indigo', 'violet', 'rose', 'orange', 'forest'];
  const v = { ...DEF };
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (stored && typeof stored === 'object') Object.assign(v, stored);
  else {
    try {
      const t = JSON.parse(localStorage.getItem('theme'));
      if (t === 'light' || t === 'dark') v.theme = t;
      const n = JSON.parse(localStorage.getItem('notif'));
      if (typeof n === 'boolean') v.notif = n;
    } catch {}
  }
  /* never trust stored values: clamp to what the UI can produce */
  const clean = () => {
    if (!['system', 'light', 'dark'].includes(v.theme)) v.theme = 'system';
    if (!ACCENTS.includes(v.accent)) v.accent = 'teal';
    if (!['system', 'reduce', 'full'].includes(v.motion)) v.motion = 'system';
    if (!['plain', 'dots', 'waves', 'grid'].includes(v.bg)) v.bg = 'plain';
    v.scale = Math.min(125, Math.max(85, Math.round(+v.scale || 100)));
    for (const k of ['enter', 'sound', 'notif', 'haptics', 'linkcheck']) v[k] = !!v[k];
  };
  const subs = new Set();
  const dq = matchMedia('(prefers-color-scheme: dark)'), rq = matchMedia('(prefers-reduced-motion: reduce)');
  const isDark = () => v.theme === 'dark' || (v.theme === 'system' && dq.matches);
  const reduced = () => v.motion === 'reduce' || (v.motion === 'system' && rq.matches);
  function apply() {
    clean();
    const r = document.documentElement;
    r.dataset.theme = isDark() ? 'dark' : 'light';
    r.dataset.accent = v.accent;
    r.dataset.bg = v.bg;
    r.dataset.motion = reduced() ? 'reduce' : 'full';
    r.style.setProperty('--scale', String(v.scale / 100));
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
  const Prefs = {
    ACCENTS,
    get: k => v[k],
    all: () => ({ ...v }),
    set(k, val) { if (!(k in DEF) || v[k] === val) return; v[k] = val; apply(); save(); subs.forEach(f => { try { f(k, v[k]); } catch {} }); },
    on(f) { subs.add(f); return () => subs.delete(f); },
    isDark, reduced
  };
  /* follow the operating system while the choice is "system" */
  const sys = () => { if (v.theme === 'system' || v.motion === 'system') { apply(); subs.forEach(f => { try { f('system', null); } catch {} }); } };
  dq.addEventListener?.('change', sys); rq.addEventListener?.('change', sys);
  apply();
  window.Prefs = Prefs;
})();
