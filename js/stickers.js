/* AADAmeet stickers.
   Upload: any PNG, JPEG, WebP or GIF. Still images are redrawn on a canvas at up to 256 px and re-encoded (WebP, PNG where WebP is unavailable), which
   shrinks them to a few KB and also strips everything hidden in the original file (EXIF, GPS, camera data). Animated GIF / APNG / animated WebP are
   kept as they are (a browser cannot re-encode them) but must be small.
   Send: the sticker travels inside the ordinary encrypted message, so it is protected exactly like text (room key, group key or private-chat key) and
   reaches offline people through the same retained slots. Chat history keeps only a tiny reference; the picture bytes live in IndexedDB.
   Receive: a stranger's sticker is never trusted. The bytes must be well-formed base64, small, really be the image type they claim (magic bytes), and
   hash to the id the sender stated, before they are stored or shown. SVG is not accepted at all (it can carry scripts). */
AADA.define('stickers', core => {
  const { h, icon } = UI;
  const $ = core.$, S = core.S;
  const MAX_LIB = 60, MAX_STILL = 48 * 1024, MAX_ANIM = 120 * 1024, SIDE = 256, MAX_SRC = 12 * 1024 * 1024, CACHE_MAX = 160;
  const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
  const HEX = /^[0-9a-f]{32}$/;
  let lib = S.get('stkmeta', []).filter(x => x && HEX.test(x.h));       // my stickers, newest first: {h,t,w,x,a}
  let cacheIdx = S.get('stkcache', []);                                  // received stickers kept for display: [h...] oldest first
  const urls = new Map(), loading = new Map();
  let tray = null, tab = 'stickers', edit = false, lastSend = 0, emoCat = 0;

  /* ---------- bytes: sniff, hash, store ---------- */
  function sniff(u) {
    const eq = (o, s) => [...s].every((c, i) => u[o + i] === c.charCodeAt(0));
    if (u.length > 12 && u[0] === 0x89 && eq(1, 'PNG') && u[4] === 0x0d) {
      let anim = false; const n = Math.min(u.length - 4, 4096);
      for (let i = 8; i < n; i++) if (u[i] === 0x61 && u[i + 1] === 0x63 && u[i + 2] === 0x54 && u[i + 3] === 0x4c) { anim = true; break; }
      return { kind: 'png', anim };
    }
    if (u.length > 4 && u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return { kind: 'jpeg', anim: false };
    if (u.length > 10 && eq(0, 'GIF8')) return { kind: 'gif', anim: true };
    if (u.length > 30 && eq(0, 'RIFF') && eq(8, 'WEBP')) return { kind: 'webp', anim: eq(12, 'VP8X') && (u[20] & 2) === 2 };
    return null;
  }
  const sha = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-256', u))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
  const putBytes = (hash, kind, u) => core.idb('readwrite', s => s.put({ b: u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), t: kind }, 'stk:' + hash));
  const getRec = hash => core.idb('readonly', s => s.get('stk:' + hash)).catch(() => null);
  async function urlOf(hash) {
    if (urls.has(hash)) return urls.get(hash);
    if (loading.has(hash)) return loading.get(hash);
    const p = getRec(hash).then(r => {
      loading.delete(hash);
      if (!r?.b || !MIME[r.t]) return null;
      const u = URL.createObjectURL(new Blob([r.b], { type: MIME[r.t] }));
      urls.set(hash, u); return u;
    });
    loading.set(hash, p); return p;
  }
  const inLib = hash => lib.some(x => x.h === hash);
  async function remember(hash) {                                       // keep received stickers, but not forever
    cacheIdx = cacheIdx.filter(x => x !== hash); cacheIdx.push(hash);
    while (cacheIdx.length > CACHE_MAX) { const old = cacheIdx.shift(); if (!inLib(old)) { core.idb('readwrite', s => s.delete('stk:' + old)).catch(() => {}); const u = urls.get(old); if (u) { URL.revokeObjectURL(u); urls.delete(old); } } }
    S.set('stkcache', cacheIdx);
  }

  /* ---------- turning a picked file into a sticker ---------- */
  async function encodeStill(bmp) {
    const tries = [[SIDE, .86], [SIDE, .7], [192, .72], [160, .6], [128, .6]];
    for (const [side, q] of tries) {
      const sc = Math.min(1, side / Math.max(bmp.width, bmp.height)), w = Math.max(8, Math.round(bmp.width * sc)), hh = Math.max(8, Math.round(bmp.height * sc));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, hh);
      const blob = await new Promise(ok => cv.toBlob(ok, 'image/webp', q));
      if (!blob) continue;
      const kind = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : null; if (!kind) continue;
      if (blob.size <= MAX_STILL) return { u: new Uint8Array(await blob.arrayBuffer()), kind, w, x: hh, a: 0 };
    }
    throw new Error('That picture is too detailed to shrink into a sticker.');
  }
  async function prepare(file) {
    if (file.size > MAX_SRC) throw new Error('That file is too big. Pick an image under 12 MB.');
    const u = new Uint8Array(await file.arrayBuffer()), k = sniff(u);
    if (!k) throw new Error('Use a PNG, JPEG, WebP or GIF image.');
    let bmp; try { bmp = await createImageBitmap(new Blob([u], { type: MIME[k.kind] }), { imageOrientation: 'from-image' }); } catch { throw new Error('This image could not be read.'); }
    try {
      if (k.anim) {
        if (u.length > MAX_ANIM) throw new Error('Animated stickers must be under ' + (MAX_ANIM / 1024) + ' KB.');
        return { u, kind: k.kind, w: Math.min(512, bmp.width), x: Math.min(512, bmp.height), a: 1 };
      }
      return await encodeStill(bmp);
    } finally { bmp.close?.(); }
  }
  async function addFiles(files) {
    const list = [...files]; if (!list.length) return 0;
    let ok = 0, err = '';
    for (const f of list) {
      if (lib.length >= MAX_LIB) { err = 'Your library is full (' + MAX_LIB + '). Remove some stickers first.'; break; }
      try {
        const p = await prepare(f), hash = await sha(p.u);
        await putBytes(hash, p.kind, p.u);
        lib = lib.filter(x => x.h !== hash); lib.unshift({ h: hash, t: p.kind, w: p.w, x: p.x, a: p.a }); ok++;
      } catch (e) { err = e.message || 'Could not add that image.'; }
    }
    S.set('stkmeta', lib);
    if (ok) { Haptics.success(); toast(ok === 1 ? 'Sticker added' : ok + ' stickers added'); }
    if (err) { Haptics.error(); toast(err, 4500); }
    draw(); return ok;
  }
  const toast = (t, ms) => core.toast(t, ms);

  /* ---------- wire format ---------- */
  const ref = r => '::stk::' + JSON.stringify({ h: r.h, t: r.t, w: r.w, x: r.x, a: r.a ? 1 : 0 });
  const num = (n, lo, hi) => { n = Math.round(Number(n)); return n >= lo && n <= hi ? n : 0; };
  async function accept(t) {                                            // incoming wire text -> small reference, or null (message is dropped)
    let d; try { d = JSON.parse(t.slice(7)); } catch { return null; }
    if (!d || typeof d.h !== 'string' || !HEX.test(d.h) || !MIME[d.t]) return null;
    const w = num(d.w, 1, 1024), x = num(d.x, 1, 1024); if (!w || !x) return null;
    if (typeof d.d === 'string') {
      if (d.d.length > MAX_ANIM * 1.4 + 16 || !/^[A-Za-z0-9+/]+={0,2}$/.test(d.d)) return null;
      let u; try { u = core.unb(d.d); } catch { return null; }
      const k = sniff(u);
      if (!k || k.kind !== d.t || u.length > (k.anim ? MAX_ANIM : MAX_STILL * 2) || (await sha(u)) !== d.h) return null;
      if (!(await getRec(d.h))) await putBytes(d.h, k.kind, u);
      await remember(d.h);
      return ref({ h: d.h, t: d.t, w, x, a: k.anim });
    }
    return ref({ h: d.h, t: d.t, w, x, a: d.a });                       // reference only (history): shown if we have the bytes
  }
  function node(txt) {
    let r; try { r = JSON.parse(txt.slice(7)); } catch { return null; }
    if (!r || !HEX.test(r.h)) return null;
    const w = num(r.w, 1, 1024) || 256, x = num(r.x, 1, 1024) || 256;
    const box = h('div', { class: 'stk' });
    const ph = h('div', { class: 'ph', style: { aspectRatio: w + '/' + x } }, icon('image'));
    box.append(ph);
    urlOf(r.h).then(u => {
      if (!u) { ph.replaceChildren(icon('broken_image')); ph.title = 'Sticker not available on this device'; return; }
      const im = h('img', { src: u, alt: 'Sticker', width: w, height: x, draggable: 'false', decoding: 'async' });
      im.onerror = () => ph.replaceChildren(icon('broken_image'));
      im.onload = () => ph.replaceWith(im);
    });
    return box;
  }
  async function send(item) {
    if (Date.now() - lastSend < 600) return; lastSend = Date.now();
    const rec = await getRec(item.h);
    if (!rec?.b) { toast('That sticker is missing from this device.'); return; }
    const u = new Uint8Array(rec.b), wire = '::stk::' + JSON.stringify({ h: item.h, t: item.t, w: item.w, x: item.x, a: item.a ? 1 : 0, d: core.b64(u) });
    if (await core.send(ref(item), { wire })) { lib = [item, ...lib.filter(x => x.h !== item.h)]; S.set('stkmeta', lib); }
  }
  async function saveFrom(txt) {
    let r; try { r = JSON.parse(txt.slice(7)); } catch { return; }
    if (!r || !HEX.test(r.h)) return;
    if (inLib(r.h)) return toast('Already in your stickers');
    if (lib.length >= MAX_LIB) return toast('Your library is full. Remove some stickers first.');
    const rec = await getRec(r.h); if (!rec?.b) return toast('That sticker is not on this device any more.');
    lib.unshift({ h: r.h, t: r.t, w: num(r.w, 1, 1024) || 256, x: num(r.x, 1, 1024) || 256, a: r.a ? 1 : 0 }); S.set('stkmeta', lib);
    Haptics.success(); toast('Added to your stickers'); draw();
  }
  async function remove(hash) {
    lib = lib.filter(x => x.h !== hash); S.set('stkmeta', lib);
    if (!cacheIdx.includes(hash)) { core.idb('readwrite', s => s.delete('stk:' + hash)).catch(() => {}); const u = urls.get(hash); if (u) { URL.revokeObjectURL(u); urls.delete(hash); } }
    Haptics.warning(); draw();
  }

  /* ---------- tray ---------- */
  const EMO = [
    ['😀', '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕'],
    ['👍', '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 👏 🙌 👐 🤲 💪 🦾 ✍️ 🙋 🙆 🙅 🤷 🤦 💁 🙇'],
    ['❤️', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🌟 💫 🔥 💥 💯 ✅ ❌ ❓ ❗ 💤 🎉 🎊 🏆 🥇 🚀'],
    ['🐶', '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦉 🦇 🐺 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🌸 🌻 🌲 🌵 🍀'],
    ['🍕', '🍕 🍔 🍟 🌭 🍿 🌮 🌯 🥪 🍣 🍜 🍝 🍛 🍚 🍙 🍰 🎂 🍩 🍪 🍫 🍬 🍦 🍎 🍌 🍇 🍓 🍉 🥭 🍍 🥑 🍅 🥕 🌽 ☕ 🍵 🥤 🍺 🍷'],
    ['💡', '💡 💻 🖥️ ⌨️ 🖱️ 📱 📷 🎧 🎮 📚 📝 ✏️ 📎 📌 🔒 🔑 🛠️ ⚙️ 🧪 🔬 🔭 📈 📊 📅 ⏰ 🔔 📣 💬 🧠 🎨 🖌️ 🎬 🎵 ⚽ 🏏 🎯 🧩']
  ].map(([i, s]) => [i, s.split(' ')]);

  function mkTray() { return $('#tray'); }
  function setBtn(on) { const b = $('#stk'); b.setAttribute('aria-expanded', String(on)); b.querySelector('.mi').textContent = on ? 'keyboard' : 'sentiment_satisfied'; b.setAttribute('aria-label', on ? 'Show keyboard' : 'Stickers and emoji'); }
  function open() {
    if (!core.cur) return;
    tray = mkTray(); tray.classList.remove('out'); tray.classList.add('on'); setBtn(true); draw();
    if (matchMedia('(pointer:coarse)').matches) $('#in').blur();
  }
  function close(instant) {
    tray = tray || mkTray(); if (!tray.classList.contains('on')) { setBtn(false); return; }
    edit = false; setBtn(false);
    if (instant || document.documentElement.dataset.motion === 'reduce') { tray.classList.remove('on', 'out'); return; }
    tray.classList.add('out'); tray.classList.remove('on');
    const done = () => tray.classList.remove('out'); tray.addEventListener('animationend', done, { once: true }); setTimeout(done, 300);
  }
  const isOpen = () => !!tray?.classList.contains('on');
  function toggle() { if (isOpen()) { close(); $('#in').focus(); } else open(); }
  $('#in').addEventListener('focus', () => { if (isOpen() && matchMedia('(pointer:coarse)').matches) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });

  const pick = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true, hidden: true, 'aria-hidden': 'true' });
  pick.onchange = () => { const f = [...pick.files]; pick.value = ''; addFiles(f); };
  document.body.append(pick);

  function grid(into, { manage } = {}) {
    const g = h('div', { class: 'stgrid' + (manage || edit ? ' edit' : '') });
    const add = h('button', { type: 'button', class: 'sti add', 'aria-label': 'Add stickers', onclick: () => { Haptics.select(); pick.click(); } }, icon('add_photo_alternate'), h('span', { text: 'Add' }));
    g.append(add);
    for (const it of lib) {
      const b = h('button', { type: 'button', class: 'sti', 'aria-label': manage || edit ? 'Remove sticker' : 'Send sticker', onclick: () => { if (manage || edit) remove(it.h); else { Haptics.select(); send(it); } } });
      const im = h('img', { alt: '', draggable: 'false' }); b.append(im);
      if (manage || edit) b.append(h('span', { class: 'x', 'aria-hidden': 'true' }, icon('close')));
      urlOf(it.h).then(u => { if (u) im.src = u; else b.remove(); });
      g.append(b);
    }
    into.append(g);
    if (!lib.length) into.prepend(h('div', { class: 'tmsg' }, icon('emoji_emotions'), 'No stickers yet. Tap Add to upload your own: PNG, JPEG, WebP or a small GIF. They are shrunk on your device and shared only inside the chat you send them to.'));
  }
  function draw() {
    if (!tray) return;
    tray.replaceChildren();
    const tabBtn = (id, label) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), text: label, onclick: () => { if (tab === id) return; Haptics.select(); tab = id; edit = false; draw(); } });
    const tabs = h('div', { class: 'tabs', role: 'tablist' }, tabBtn('stickers', 'Stickers'), tabBtn('emoji', 'Emoji'), h('span', { class: 'sp' }),
      tab === 'stickers' && lib.length ? h('button', { type: 'button', class: 'ib', 'aria-label': edit ? 'Done editing' : 'Edit stickers', title: edit ? 'Done' : 'Edit', onclick: () => { Haptics.select(); edit = !edit; draw(); } }, icon(edit ? 'done' : 'edit')) : null,
      h('button', { type: 'button', class: 'ib', 'aria-label': 'Close', title: 'Close', onclick: () => close() }, icon('keyboard_arrow_down')));
    const body = h('div', { class: 'tbody' });
    if (tab === 'stickers') grid(body);
    else {
      const cats = h('div', { class: 'emcats', role: 'tablist' });
      EMO.forEach(([ic], i) => cats.append(h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === emoCat), 'aria-label': 'Emoji group ' + (i + 1), text: ic, onclick: () => { emoCat = i; Haptics.select(); draw(); } })));
      const g = h('div', { class: 'emgrid' });
      for (const e of EMO[emoCat][1]) g.append(h('button', { type: 'button', text: e, 'aria-label': e, onclick: () => insert(e) }));
      body.append(g); tray.append(tabs, cats, body); return;
    }
    tray.append(tabs, body);
  }
  function insert(e) {
    const i = $('#in'), s = i.selectionStart ?? i.value.length, en = i.selectionEnd ?? s;
    i.setRangeText(e, s, en, 'end'); i.dispatchEvent(new Event('input')); Haptics.select();
  }

  /* ---------- library page (opened from Settings) ---------- */
  function manager() {
    UI.page({
      title: 'My stickers',
      build(body) {
        const draw2 = () => {
          body.replaceChildren(
            h('p', { class: 'gnote', text: lib.length + ' of ' + MAX_LIB + ' stickers. Tap one to remove it. Pictures are shrunk to 256 px on your device before they are sent, and anything hidden inside the file (like location data) is removed.' }),
            h('div', { class: 'scard', style: { padding: '.8rem' } }));
          grid(body.lastChild, { manage: true });
          [...body.querySelectorAll('.sti:not(.add)')].forEach(b => { const old = b.onclick; b.onclick = async () => { await old(); setTimeout(draw2, 0); }; });
        };
        draw2(); ST_REDRAW = draw2;
      },
      onClose() { ST_REDRAW = null; }
    });
  }
  let ST_REDRAW = null;
  const _draw = draw; draw = function () { _draw(); ST_REDRAW?.(); };       // keep an open manager in step with changes

  return { accept, node, toggle, open, close, isOpen, saveFrom, manager, count: () => lib.length, max: MAX_LIB };
});
