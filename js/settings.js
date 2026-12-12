/* AADAmeet settings: one page, every choice applied the moment it changes (nothing to save).
   Look and feel choices live in Prefs (js/prefs.js); this file is only the screen, plus the streaming health check. */
AADA.define('settings', core => {
  const { h, icon, control: C } = UI;
  const { S } = core;
  const VERSION = '2.0.0';
  const SEEDS = { teal: '#1b7a6e', indigo: '#4452c6', violet: '#7440c4', rose: '#c03558', orange: '#bd570d', forest: '#2f7a3a' };
  const NAMES = { teal: 'Teal', indigo: 'Indigo', violet: 'Violet', rose: 'Rose', orange: 'Orange', forest: 'Forest' };
  let deferred = null, page = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  addEventListener('appinstalled', () => { deferred = null; });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function renameSheet() {
    const i = h('input', { type: 'text', maxlength: 24, value: core.me?.name || '', 'aria-label': 'Display name', autofocus: true });
    const go = () => { if (core.setName(i.value)) { Haptics.success(); core.closeSheet(); draw(); } else { Haptics.error(); core.toast('Enter a name.'); } };
    i.onkeydown = e => { if (e.key === 'Enter') go(); };
    core.sheet('Display name', h('div', null, h('p', { class: 'gnote', text: 'Shown to everyone you chat with.' }), i, h('div', { class: 'acts', style: { marginTop: '.8rem' } }, h('button', { type: 'button', class: 'p', text: 'Save', onclick: go }))));
    setTimeout(() => { i.focus(); i.select(); }, 90);
  }

  /* ---------- streaming health check ---------- */
  const fmt = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : (n / 1048576).toFixed(0) + ' MB';
  async function loopback() {                                                   // two connections inside this page: tests the browser's data channel itself
    const a = new RTCPeerConnection(), b = new RTCPeerConnection();
    try {
      a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate).catch(() => {}); b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});
      const dc = a.createDataChannel('t'); dc.binaryType = 'arraybuffer';
      const got = new Promise((ok, no) => { let n = 0; const T = 8 * 1024 * 1024; b.ondatachannel = ev => { ev.channel.binaryType = 'arraybuffer'; ev.channel.onmessage = m => { n += m.data.byteLength; if (n >= T) ok(performance.now()); }; }; setTimeout(() => no(new Error('timeout')), 9000); });
      await a.setLocalDescription(await a.createOffer()); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(await b.createAnswer()); await a.setRemoteDescription(b.localDescription);
      await new Promise((ok, no) => { if (dc.readyState === 'open') ok(); dc.onopen = ok; setTimeout(() => no(new Error('timeout')), 6000); });
      const t1 = performance.now(), chunk = new Uint8Array(32768); let sent = 0;
      dc.bufferedAmountLowThreshold = 262144;                                  // event-driven back-pressure: refill whenever the channel drains
      const pump = () => { while (sent < 256 && dc.bufferedAmount < 1048576) { dc.send(chunk); sent++; } };
      dc.onbufferedamountlow = pump; pump();
      const end = await got; return 8 / ((end - t1) / 1000);
    } finally { try { a.close(); b.close(); } catch {} }
  }
  const CHECKS = [
    ['Secure connection', async () => isSecureContext ? ['ok', 'The page is served over HTTPS.'] : ['bad', 'Streaming needs HTTPS. Open the site from its https:// address.']],
    ['Stream helper', async () => { const w = await core.swOk(); return w ? ['bad', w] : ['ok', 'The service worker that feeds the video player is running.']; }],
    ['Chat server', async () => {
      const c = core.client; if (!c?.connected) return ['bad', 'Not connected to the chat server right now.'];
      const t = performance.now(); const ok = await new Promise(r => { const to = setTimeout(() => r(false), 5000); c.publish('hall/diag/' + core.myId, '', { qos: 1 }, e => { clearTimeout(to); r(!e); }); });
      const ms = Math.round(performance.now() - t); return !ok ? ['warn', 'The server did not answer in time.'] : ms > 700 ? ['warn', 'Connected, but slow (' + ms + ' ms). Signalling takes a moment longer.'] : ['ok', 'Connected · ' + ms + ' ms round trip.'];
    }],
    ['Direct connections (WebRTC)', async () => window.RTCPeerConnection ? ['ok', 'This browser can open device-to-device links.'] : ['bad', 'This browser cannot do direct links, so it cannot stream or receive big files.']],
    ['Local network address', async () => {
      if (!window.RTCPeerConnection) return ['bad', 'Not available.'];
      const r = await core.lanProbe(1500);
      if (r.exposed) return ['ok', 'Your browser shares its Wi-Fi address (' + r.ips[0] + '), so devices on the same Wi-Fi can find each other.'];
      return S.get('lan', 0) ? ['warn', 'Your browser hides its Wi-Fi address; Same Wi-Fi mode is on and will reveal it while connecting.'] : ['warn', 'Your browser hides its Wi-Fi address for privacy. If a stream cannot connect on the same Wi-Fi, turn on Same Wi-Fi mode below on this device.'];
    }],
    ['Data channel speed', async () => {
      if (!window.RTCPeerConnection) return ['bad', 'Not available.'];
      try { const mb = await loopback(); return mb < 3 ? ['warn', 'Only ' + mb.toFixed(1) + ' MB/s inside this device. Close other tabs and try again.'] : ['ok', 'This device moves ' + Math.round(mb) + ' MB/s through a data channel, plenty for HD video.']; } catch { return ['warn', 'The speed test could not finish. Streaming may still work.']; }
    }],
    ['Screen stays awake while sharing', async () => 'wakeLock' in navigator ? ['ok', 'Available. Sharing keeps the screen on so the video keeps flowing.'] : ['warn', 'Not available here. When sharing, keep the screen on and this page open yourself.']],
    ['Saving video on this device', async () => {
      try { const e = await navigator.storage.estimate(), free = e.quota - e.usage, p = await navigator.storage.persisted?.(); return free < 300 * 1048576 ? ['warn', 'Only ' + fmt(free) + ' free for saved video. Clear saved video data below.'] : ['ok', fmt(free) + ' free' + (p ? ', and kept even when space is low.' : '. The browser may clear it if the phone runs short of space.')]; } catch { return ['warn', 'The browser did not report how much space is free.']; }
    }]
  ];
  function health() {
    const list = h('div', { class: 'hc' }), summ = h('p', { class: 'gnote', text: 'Running checks…' });
    const rows = CHECKS.map(([t]) => { const r = h('div', { class: 'hci run' }, icon('progress_activity'), h('div', null, h('b', { text: t }), h('small', { text: 'Checking…' }))); list.append(r); return r; });
    core.sheet('Streaming check', h('div', null, summ, list));
    (async () => {
      let bad = 0, warn = 0;
      for (let i = 0; i < CHECKS.length; i++) {
        let r; try { r = await CHECKS[i][1](); } catch { r = ['warn', 'This check could not run.']; }
        rows[i].className = 'hci ' + r[0]; rows[i].querySelector('.mi').textContent = r[0] === 'ok' ? 'check_circle' : r[0] === 'warn' ? 'error' : 'cancel'; rows[i].querySelector('small').textContent = r[1];
        if (r[0] === 'bad') bad++; if (r[0] === 'warn') warn++;
      }
      summ.textContent = bad ? 'Fix the red items before streaming.' : warn ? 'Streaming should work. The amber items are worth a look if it does not connect.' : 'Everything looks good for streaming.';
      bad ? Haptics.error() : Haptics.success();
    })();
  }

  /* ---------- the page ---------- */
  let body = null;
  function draw() {
    if (!body) return;
    const P = Prefs, sc = body.scrollTop;
    const me = core.me?.name || 'Me', av = core.mkAv(me, core.myId); av.classList.add('lg');
    const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Accent colour' });
    for (const a of P.ACCENTS) sw.append(h('button', { type: 'button', role: 'radio', 'aria-checked': String(P.get('accent') === a), 'aria-label': NAMES[a], title: NAMES[a], style: { background: SEEDS[a], color: SEEDS[a] }, onclick: () => { Haptics.select(); P.set('accent', a); sw.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.title === NAMES[a]))); } }));
    const bgs = h('div', { class: 'bgprev', role: 'radiogroup', 'aria-label': 'Chat background' });
    for (const [v, t] of [['plain', 'Plain'], ['dots', 'Dots'], ['grid', 'Grid'], ['waves', 'Waves']]) bgs.append(h('button', { type: 'button', role: 'radio', 'data-v': v, 'aria-checked': String(P.get('bg') === v), onclick: () => { Haptics.select(); P.set('bg', v); bgs.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === v))); } }, h('i'), h('span', { text: t })));
    const hint = Haptics.supported ? (Haptics.how === 'taptic' ? 'Light taps on iPhone when you tap, send or react' : 'Short vibrations when you tap, send or react') : 'This browser does not support haptics';
    const installable = !standalone() && (deferred || ios);
    body.replaceChildren(
      h('div', { class: 'prof' }, av, h('div', { class: 'stx' }, h('b', { text: me }), h('small', { text: core.client?.connected ? 'Signed in' : 'Offline' })), h('button', { type: 'button', class: 'chip', onclick: () => { Haptics.select(); renameSheet(); } }, icon('edit'), 'Edit')),
      C.group('Appearance',
        C.seg('Theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], P.get('theme'), v => P.set('theme', v), 'contrast'),
        h('div', { class: 'srow col' }, h('div', { class: 'stx' }, h('span', { class: 'sic' }, icon('palette')), h('b', { text: 'Accent colour' })), sw),
        C.slider('Text size', 85, 125, 5, P.get('scale'), v => v + '%', v => P.set('scale', v), 'format_size'),
        h('div', { class: 'srow col' }, h('div', { class: 'stx' }, h('span', { class: 'sic' }, icon('wallpaper')), h('b', { text: 'Chat background' })), bgs),
        C.seg('Animations', [['system', 'Auto'], ['full', 'Full'], ['reduce', 'Reduced']], P.get('motion'), v => P.set('motion', v), 'animation')),
      C.group('Alerts and feedback',
        C.switch('Notifications', 'Alerts for new messages while the app is in the background', P.get('notif'), v => core.setNotif(v), 'notifications'),
        C.switch('Message sounds', 'A soft two-note chime', P.get('sound'), v => { P.set('sound', v); }, 'volume_up'),
        C.switch('Haptic feedback', hint, P.get('haptics'), v => { P.set('haptics', v); if (v) setTimeout(() => Haptics.success(), 60); }, 'vibration'),
        C.action('Try haptics', Haptics.supported ? 'Plays a short pattern' : 'Not supported on this device', 'touch_app', () => { Haptics.success(); if (!Haptics.supported) core.toast('Haptics are not supported by this browser.'); else if (!P.get('haptics')) core.toast('Haptic feedback is switched off above.'); })),
      C.group('Chat',
        C.switch('Enter sends', 'On a keyboard, Enter sends and Shift+Enter adds a line. Ctrl+Enter always sends.', P.get('enter'), v => P.set('enter', v), 'keyboard_return'),
        C.switch('Check links before opening', 'Scan a link for threats first', P.get('linkcheck'), v => P.set('linkcheck', v), 'shield'),
        C.action('My stickers', core.ST.count?.() + ' of ' + core.ST.max + ' · upload your own', 'emoji_emotions', () => core.ST.manager())),
      C.group('Streaming',
        C.switch('Same Wi-Fi mode', 'Lets devices on one Wi-Fi find each other. Uses the microphone permission only to reveal your local address; nothing is recorded.', !!S.get('lan', 0), async v => { if (v) { if (!await core.lanMode()) draw(); } else { S.set('lan', 0); core.toast('Same Wi-Fi mode is off'); } }, 'wifi'),
        C.action('Run a streaming check', 'Tests the helper, server, local address and speed', 'health_and_safety', health),
        C.action('Clear saved video data', 'Frees space used by videos you watched', 'delete_sweep', async () => { await core.clearStreamCache(); Haptics.success(); core.toast('Saved video data cleared'); })),
      C.group('Privacy and data',
        C.action('Clear all chats on this device', 'Other people keep their copies', 'history', () => core.sheet('Clear all chats?', h('div', null, h('p', { class: 'gnote', text: 'Every conversation is removed from this device only. Your groups, keys and stickers stay.' }), h('div', { class: 'acts' }, h('button', { type: 'button', text: 'Cancel', onclick: core.closeSheet }), h('button', { type: 'button', class: 'd', text: 'Clear everything', onclick: () => { core.closeSheet(); core.hist.splice(0); core.saveHist(); core.flushHist(); if (core.cur) core.openThread(core.cur); core.renderMembers(); Haptics.warning(); core.toast('Chats cleared'); } })))), true),
        C.action('Sign out', 'Go offline and return to the sign-in screen', 'logout', () => { page?.close(); core.signOut(); }, true)),
      C.group('About',
        installable ? C.action('Install AADAmeet', deferred ? 'Add it to your home screen or desktop' : 'In Safari: Share, then Add to Home Screen', 'install_mobile', async () => { if (deferred) { deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; draw(); } else core.toast('Tap Share, then “Add to Home Screen”.', 5000); }) : null,
        C.action('Reload to get the latest version', 'The app updates itself; this does it right now', 'refresh', async () => { try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch {} location.reload(); })),
      h('p', { class: 'about', text: 'AADAmeet ' + VERSION + ' · end-to-end encrypted groups and private chats' }));
    body.scrollTop = sc;
  }
  function open() {
    if (page) return page;
    page = UI.page({ title: 'Settings', build(b) { body = b; draw(); }, onClose() { page = null; body = null; } });
    return page;
  }
  Prefs.on(k => { if (body && (k === 'system')) draw(); });
  return { open, draw };
});
