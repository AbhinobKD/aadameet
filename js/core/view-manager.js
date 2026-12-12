/**
 * Mounts views lazily, keeps them alive, and animates between them.
 *
 * A view is  { el, level, onShow(params), onHide() }.
 * level 0 = top-level screens (welcome, login, dashboard); level 1 = screens pushed on top of the
 * dashboard (controller, Wi-Fi setup). Going 0→1 slides the new screen in from the right while the
 * dashboard stays mounted underneath; 1→0 slides it back out. Same-level switches cross-fade.
 */
const DURATION = 300;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createViewManager(root, factories) {
  const views = {};
  let current = null;

  function get(name) {
    if (!views[name]) {
      const view = factories[name]();
      view.name = name;
      view.el.inert = true;
      root.appendChild(view.el);
      views[name] = view;
    }
    return views[name];
  }

  const deactivate = (view) => { view.el.classList.remove('is-active'); view.el.inert = true; view.el.style.zIndex = ''; };

  function settle() {
    Object.values(views).forEach(v => { if (v !== current) deactivate(v); });
    if (current) { current.el.inert = false; current.el.style.zIndex = ''; }
  }

  function show(name, params = {}, direction = 'fade') {
    const next = get(name);
    const prev = current;

    if (prev === next) { next.onShow(params); return next; }

    // finish anything still animating from a previous (interrupted) navigation
    Object.values(views).forEach(v => v.el.getAnimations().forEach(a => a.cancel()));
    Object.values(views).forEach(v => { if (v !== prev && v !== next) deactivate(v); });

    current = next;
    prev?.onHide?.();
    next.el.classList.add('is-active');
    next.el.inert = false;
    next.onShow(params);

    if (!prev || direction === 'none' || reducedMotion()) { settle(); return next; }

    const opts = { duration: DURATION, easing: EASE, fill: 'none' };
    let animations = [];
    if (direction === 'forward') {
      next.el.style.zIndex = 3;
      animations = [
        next.el.animate([{ transform: 'translate3d(100%,0,0)' }, { transform: 'translate3d(0,0,0)' }], opts),
        prev.el.animate([{ transform: 'translate3d(0,0,0)', opacity: 1 }, { transform: 'translate3d(-14%,0,0)', opacity: 0.55 }], opts),
      ];
    } else if (direction === 'back') {
      prev.el.style.zIndex = 3;
      animations = [
        prev.el.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(100%,0,0)' }], opts),
        next.el.animate([{ transform: 'translate3d(-14%,0,0)', opacity: 0.55 }, { transform: 'translate3d(0,0,0)', opacity: 1 }], opts),
      ];
    } else {
      next.el.style.zIndex = 3;
      animations = [next.el.animate([{ opacity: 0 }, { opacity: 1 }], { ...opts, duration: 200, easing: 'ease-out' })];
    }
    prev.el.inert = true;                                      // no taps on the outgoing screen mid-transition
    Promise.allSettled(animations.map(a => a.finished)).then(() => { if (current === next) settle(); });
    return next;
  }

  return { show, get, get current() { return current; }, all: () => views };
}
