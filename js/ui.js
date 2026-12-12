/* AADAmeet UI kit: tiny helpers shared by the feature modules.
   UI.h        build DOM without innerHTML (text is always set as text, so nothing a stranger sends can become markup)
   UI.nav      one history stack for "things you can go back out of" (chat, settings, group info), so the phone's back gesture
               always closes the top-most one instead of leaving the app
   UI.page     full-screen page (slides in from the right on phones, centred card on large screens)
   UI.menu     small popover menu anchored to a button
   UI.control  switch / segmented / slider rows for Settings */
(() => {
  const h = (tag, a, ...kids) => {
    const n = document.createElement(tag);
    if (a) for (const k in a) {
      const x = a[k];
      if (x == null || x === false) continue;
      if (k === 'class') n.className = x;
      else if (k === 'text') n.textContent = x;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), x);
      else if (k === 'style' && typeof x === 'object') Object.assign(n.style, x);
      else n.setAttribute(k, x === true ? '' : x);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
    return n;
  };
  const icon = (name, cls) => h('span', { class: 'mi' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', text: name });

  /* ---- navigation stack ---- */
  const nav = {
    s: [], n: 0,
    push(close, key) {
      if (key && nav.s.some(e => e.key === key)) return null;
      const e = { id: ++nav.n, close, key };
      nav.s.push(e);
      try { history.pushState({ aada: e.id }, ''); } catch {}
      return e;
    },
    /* close from code (a Close button): the entry is dropped and its history step undone, without calling close() again */
    drop(e) {
      if (!e) return;
      const i = nav.s.indexOf(e);
      if (i < 0) return;
      if (i === nav.s.length - 1) { e.silent = true; try { history.back(); } catch {} }
      else nav.s.splice(i, 1);
    },
    back() { if (nav.s.length) history.back(); },
    top: () => nav.s[nav.s.length - 1]
  };
  addEventListener('popstate', () => {
    const e = nav.s.pop();
    if (e && !e.silent) { try { e.close(true); } catch {} }
  });

  /* ---- pages ---- */
  let host = null;
  const pagesHost = () => host || (host = document.getElementById('pages') || document.body.appendChild(h('div', { id: 'pages' })));
  function page({ title, build, onClose, actions }) {
    const body = h('div', { class: 'pb' });
    const back = h('button', { class: 'ib', type: 'button', 'aria-label': 'Back', title: 'Back' }, icon('arrow_back'));
    const bar = h('header', { class: 'ph' }, back, h('h2', { text: title }), h('div', { class: 'pa' }, actions || []));
    const root = h('section', { class: 'page', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, bar, body);
    let entry = null, closed = false;
    const finish = () => {
      if (closed) return; closed = true;
      root.classList.remove('in');
      const rm = () => { root.remove(); try { onClose && onClose(); } catch {} };
      if (document.documentElement.dataset.motion === 'reduce') rm(); else { root.addEventListener('transitionend', rm, { once: true }); setTimeout(rm, 400); }
    };
    entry = nav.push(finish);
    const api = {
      root, body, bar,
      close() { if (closed) return; nav.drop(entry); finish(); },
      setTitle(t) { bar.querySelector('h2').textContent = t; root.setAttribute('aria-label', t); }
    };
    back.onclick = () => { window.Haptics?.select(); api.close(); };
    build(body, api);
    pagesHost().append(root);
    root.getBoundingClientRect();
    requestAnimationFrame(() => root.classList.add('in'));
    setTimeout(() => (body.querySelector('[autofocus]') || back).focus({ preventScroll: true }), 260);
    return api;
  }

  /* ---- menu popover ---- */
  let openMenu = null;
  function menu(items, anchor, opts = {}) {
    if (openMenu) openMenu();
    const m = h('div', { class: 'pmenu amenu', role: 'menu' });
    const bg = h('div', { class: 'mbg' });
    const close = () => { if (!openMenu) return; openMenu = null; m.classList.remove('in'); bg.remove(); setTimeout(() => m.remove(), 160); removeEventListener('keydown', esc); try { opts.onClose && opts.onClose(); } catch {} };
    const esc = e => { if (e.key === 'Escape') close(); };
    for (const it of items) {
      if (!it) continue;
      m.append(h('button', { type: 'button', role: 'menuitem', class: it.danger ? 'danger' : '', onclick: () => { close(); window.Haptics?.select(); it.fn(); } }, icon(it.icon), h('span', { text: it.label })));
    }
    bg.onclick = close; addEventListener('keydown', esc);
    document.body.append(bg, m);
    const r = anchor.getBoundingClientRect(), W = innerWidth, H = innerHeight, mw = m.offsetWidth, mh = m.offsetHeight, up = opts.up ?? (r.top > H / 2);
    const left = Math.min(Math.max(opts.right ? r.right - mw : r.left, 10), W - mw - 10);
    const top = up ? Math.max(10, r.top - mh - 8) : Math.min(H - mh - 10, r.bottom + 8);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.style.transformOrigin = (opts.right ? 'right' : 'left') + (up ? ' bottom' : ' top');
    requestAnimationFrame(() => m.classList.add('in'));
    openMenu = close;
    return close;
  }

  /* ---- Settings controls (each returns a row; fn gets the new value) ---- */
  const hap = n => window.Haptics?.[n]?.();
  const row = (label, hint, control, ic) => h('div', { class: 'srow' }, ic ? h('span', { class: 'sic' }, icon(ic)) : null, h('div', { class: 'stx' }, h('b', { text: label }), hint ? h('small', { text: hint }) : null), control);
  const control = {
    row,
    switch(label, hint, on, fn, ic) {
      const b = h('button', { type: 'button', class: 'sw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label });
      const r = row(label, hint, b, ic);
      const set = v => { on = v; b.setAttribute('aria-checked', String(v)); };
      const flip = () => { set(!on); hap('select'); fn(on); };
      b.onclick = flip; r.onclick = e => { if (e.target !== b && !e.target.closest('button')) flip(); };
      r.set = set; return r;
    },
    seg(label, opts, val, fn, ic) {
      const g = h('div', { class: 'segc', role: 'radiogroup', 'aria-label': label });
      const draw = () => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === String(val))));
      for (const [v, t] of opts) g.append(h('button', { type: 'button', role: 'radio', 'data-v': v, text: t, onclick: () => { if (String(val) === String(v)) return; val = v; draw(); hap('select'); fn(v); } }));
      draw();
      return h('div', { class: 'srow col' }, h('div', { class: 'stx' }, ic ? h('span', { class: 'sic' }, icon(ic)) : null, h('b', { text: label })), g);
    },
    slider(label, min, max, step, val, fmt, fn, ic) {
      const out = h('output', { text: fmt(val) });
      const inp = h('input', { type: 'range', min, max, step, value: val, 'aria-label': label });
      inp.oninput = () => { out.textContent = fmt(+inp.value); };
      inp.onchange = () => { hap('select'); fn(+inp.value); };
      inp.addEventListener('input', () => fn(+inp.value, true));
      return h('div', { class: 'srow col' }, h('div', { class: 'stx' }, ic ? h('span', { class: 'sic' }, icon(ic)) : null, h('b', { text: label }), out), inp);
    },
    action(label, hint, ic, fn, danger) {
      return h('button', { type: 'button', class: 'srow act' + (danger ? ' danger' : ''), onclick: () => { hap('select'); fn(); } }, h('span', { class: 'sic' }, icon(ic)), h('div', { class: 'stx' }, h('b', { text: label }), hint ? h('small', { text: hint }) : null), icon('chevron_right', 'chev'));
    },
    group(title, ...rows) { return h('section', { class: 'sgrp' }, title ? h('h3', { text: title }) : null, h('div', { class: 'scard' }, rows)); }
  };

  window.UI = { h, icon, nav, page, menu, control };
  /* module registry: feature files call AADA.define(name, core => api); app.js calls AADA.boot(core) once its internals exist */
  window.AADA = { mods: {}, m: {}, define(n, f) { this.mods[n] = f; }, boot(core) { for (const n in this.mods) { try { this.m[n] = this.mods[n](core) || {}; } catch (e) { console.error('module ' + n + ' failed', e); this.m[n] = {}; } } } };
})();
