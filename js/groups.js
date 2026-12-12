/* AADAmeet groups.
   The broker is a shared pipe: anyone with the login can publish on any topic, so nothing is enforced by the server. Groups are enforced with keys.

   KEYS    Every group has a random AES-256-GCM key, numbered by "epoch". Messages carry the epoch they were sealed with.
           The creator hands the current key to each member over that pair's private channel (the same ECDH-derived key private chats use), as a retained
           message on hall/gk/<member>/<group>, so it also reaches people who are offline and restores itself after a cleared cache.
           That same message carries the member list, so the roster is authenticated by the creator, not by whoever happens to hold the group key.
   ADD     The creator adds people from the user list (key sent straight away) or shares an invite link. A link holds only the group id, the creator's id
           and a random token: no key. The joiner sends a join request to the creator over the private channel; the creator's device checks the token
           (expiry, uses left), then adds them automatically or waits for approval, as the creator chose.
   REMOVE  Removing someone starts a new epoch: a fresh key goes to everyone who stays, and the removed person gets a removal notice. They keep the old
           keys (so they can still read what they already could) but cannot read anything sent afterwards. Leaving works the same way.
   LIMIT   Members share one key, so a member can still claim another member's name inside the group; only the creator's roster is authenticated.
           Groups hold at most CFG.gmax people so a key change stays cheap. */
AADA.define('groups', core => {
  const { h, icon } = UI;
  const { $, S, CFG, myId } = core;
  const MAXM = CFG.gmax;
  const GID = /^g_\w{1,24}$/, UID = /^[\w-]{1,40}$/, TOK = /^[\w-]{16,40}$/;
  const clean = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
  const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  const b64u = u => core.b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let gs = S.get('groups', {});                         // id -> group (see create())
  const keys = new Map();                               // "id:epoch" -> CryptoKey
  let heldMsgs = [], heldPriv = [];                     // group messages waiting for a key; key/request payloads waiting for a person's public key
  const save = () => S.set('groups', gs);
  const me = () => core.me?.name || 'Me';
  const g_ = id => gs[id];
  const mine = g => g.creator === myId;
  const kk = (id, ep) => id + ':' + ep;
  const topicsOf = id => [CFG.grp + id + '/m', CFG.grp + id + '/r/+', CFG.grp + id + '/ev', CFG.grp + id + '/typ', CFG.grp + id + '/pin', CFG.vlt + 'i/+/' + id];
  const pubR = (t, o, days = 30) => new Promise(ok => { const c = core.client; if (!c?.connected) return ok(false); c.publish(t, JSON.stringify(o), { qos: 1, retain: true, properties: { messageExpiryInterval: days * 86400 } }, e => ok(!e)); });
  const roster = a => { const seen = new Set(), out = []; for (const x of Array.isArray(a) ? a : []) { if (!x || typeof x.id !== 'string' || !UID.test(x.id) || seen.has(x.id)) continue; seen.add(x.id); out.push({ id: x.id, name: clean(x.name).slice(0, 24) || 'Guest' }); if (out.length >= MAXM) break; } return out; };

  /* ---------- state ---------- */
  async function load() {
    const ok = {};
    for (const id of Object.keys(gs)) {
      const g = gs[id];
      if (!GID.test(id) || !g || typeof g !== 'object' || !UID.test(g.creator || '')) continue;
      g.members = roster(g.members); g.name = clean(g.name) || 'Group'; g.ep = Math.max(1, g.ep | 0); g.eps = Array.isArray(g.eps) ? g.eps.map(Number).filter(n => n >= 1) : [g.ep];
      if (!mine(g)) { delete g.inv; delete g.req; }
      for (const ep of g.eps) { try { const k = await core.idb('readonly', s => s.get('gk:' + id + ':' + ep)); if (k) keys.set(kk(id, ep), k); } catch {} }
      ok[id] = g;                                         // a group whose key could not be read stays; the creator's retained key message restores it
    }
    gs = ok; save();
    readHash();
  }
  /* an invite link can arrive at start-up, or (when you are already signed in) as a hash change in the open tab */
  function readHash() {
    const m = /^#join=(g_\w{1,24})\.([\w-]{1,40})\.([\w-]{16,40})$/.exec(location.hash);
    if (!m) return false;
    S.set('pjoin', { id: m[1], by: m[2], tok: m[3] }); history.replaceState(null, '', location.pathname + location.search); return true;
  }
  addEventListener('hashchange', () => { if (readHash() && core.client?.connected) checkInvite(); });
  const storeKey = (id, ep, k) => core.idb('readwrite', s => s.put(k, 'gk:' + id + ':' + ep)).then(() => keys.set(kk(id, ep), k));
  const subscribe = id => { try { core.client?.subscribe(topicsOf(id), { qos: 1 }); } catch {} };
  const unsubscribe = id => { try { core.client?.unsubscribe(topicsOf(id)); } catch {} };

  /* ---------- sending keys, rosters and notices to one person ---------- */
  const body = g => ({ id: g.id, name: g.name, creator: g.creator, ep: g.ep, ts: g.ts, members: g.members, appr: 0 });
  async function sendTo(id, to, payload) {
    const pk = await core.peerKey(to); if (!pk) return false;
    return pubR(CFG.gk + to + '/' + id, { u: myId, e: await core.enc(pk, JSON.stringify(payload)) });
  }
  async function deliver(id, to) {
    const g = g_(id), k = keys.get(kk(id, g.ep)); if (!g || !k) return false;
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', k));
    return sendTo(id, to, { g: body(g), k: core.b64(raw) });
  }
  const deliverAll = async id => { const g = g_(id); let n = 0; for (const m of g.members) if (m.id !== myId && await deliver(id, m.id)) n++; return n; };

  /* ---------- receiving a key / roster / removal (hall/gk/<me>/<group>) ---------- */
  async function onKey(topic, buf) {
    if (!buf.length) return;
    const id = topic.split('/')[3]; if (!GID.test(id || '')) return;
    let d; try { d = JSON.parse(buf.toString()); } catch { return; }
    if (!d || typeof d.u !== 'string' || !UID.test(d.u) || typeof d.e !== 'string') return;
    const pk = await core.peerKey(d.u);
    if (!pk) { if (heldPriv.length < 60) heldPriv.push({ from: d.u, topic, buf, kind: 'k' }); return; }
    let p; try { p = JSON.parse(await core.dec(pk, d.e)); } catch { return; }
    const old = g_(id);
    if (p?.rm) { if (old && old.creator === d.u) drop(id, 'You were removed from “' + old.name + '”.'); return; }
    const gb = p?.g; if (!gb || gb.id !== id || gb.creator !== d.u || !(gb.ep >= 1) || typeof p.k !== 'string') return;
    if (old && (old.creator !== d.u || gb.ep < old.ep)) return;
    const members = roster(gb.members);
    if (!members.some(x => x.id === myId)) { if (old) drop(id, 'You were removed from “' + old.name + '”.'); return; }
    let raw; try { raw = core.unb(p.k); } catch { return; } if (raw.length !== 32) return;
    const ep = gb.ep | 0, had = keys.has(kk(id, ep));
    if (!had) { const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); await storeKey(id, ep, k); }
    const prev = old?.members || [];
    const g = gs[id] = { id, name: clean(gb.name) || 'Group', creator: d.u, ep, eps: [...new Set([...(old?.eps || []), ep])], ts: Number(gb.ts) || Date.now(), members };
    save();
    if (!old) { subscribe(id); Haptics.success(); core.toast('You were added to “' + g.name + '”', 4500); }
    else if (core.cur === id) for (const m of members) if (!prev.some(x => x.id === m.id)) core.sys(m.name + ' joined'); else 0;
    if (old && core.cur === id) for (const m of prev) if (!members.some(x => x.id === m.id)) core.sys(m.name + ' was removed');
    releaseHeld(id); core.renderMembers();
  }

  /* ---------- receiving a join / leave request (hall/gq/<me>/<group>/<from>) ---------- */
  async function onReq(topic, buf) {
    if (!buf.length) return;
    const [, , , id, from] = topic.split('/'); const g = g_(id);
    if (!GID.test(id || '') || !UID.test(from || '') || !g || !mine(g) || from === myId) { if (id && from) core.clearSlot(topic); return; }
    let d; try { d = JSON.parse(buf.toString()); } catch { return core.clearSlot(topic); }
    if (!d || d.u !== from || typeof d.e !== 'string') return core.clearSlot(topic);
    const pk = await core.peerKey(from);
    if (!pk) { if (heldPriv.length < 60) heldPriv.push({ from, topic, buf, kind: 'q' }); return; }
    let p; try { p = JSON.parse(await core.dec(pk, d.e)); } catch { return core.clearSlot(topic); }
    core.clearSlot(topic);
    const isMem = g.members.some(x => x.id === from);
    if (p?.t === 'leave') { if (isMem) await removeMember(id, from, true); return; }
    if (p?.t !== 'join' || typeof p.tok !== 'string' || !TOK.test(p.tok)) return;
    if (isMem) { deliver(id, from); return; }                                    // already in (lost the key): send it again
    const inv = (g.inv || []).find(x => x.t === p.tok && x.x > Date.now() && x.n > 0);
    if (!inv || g.members.length >= MAXM) return;
    const name = clean(p.name).slice(0, 24) || core.users.get(from)?.name || 'Guest';
    if (g.appr) {
      g.req = (g.req || []).filter(x => x.id !== from); g.req.push({ id: from, name, tok: p.tok, ts: Date.now() }); g.req = g.req.slice(-20); save();
      Haptics.select(); core.toast(name + ' wants to join “' + g.name + '”', 4500); core.renderMembers(); refreshInfo(id);
    } else { inv.n--; await addMembers(id, [{ id: from, name }]); }
  }

  /* ---------- creator actions ---------- */
  async function create(name, ids) {
    name = clean(name); if (!name) return null;
    const id = 'g_' + rnd(10), key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const members = [{ id: myId, name: me().slice(0, 24) }];
    for (const u of ids) { const x = core.users.get(u); if (x && u !== myId && members.length < MAXM) members.push({ id: u, name: x.name }); }
    await storeKey(id, 1, key);
    gs[id] = { id, name, creator: myId, ep: 1, eps: [1], ts: Date.now(), members, inv: [], req: [], appr: 0 }; save(); subscribe(id);
    deliverAll(id).then(n => { if (n < members.length - 1) core.toast('Some people could not be reached yet. Add them again from Group info.', 5000); });
    return id;
  }
  async function addMembers(id, list) {
    const g = g_(id); if (!g || !mine(g)) return 0; let n = 0;
    for (const u of list) { if (g.members.length >= MAXM) { core.toast('A group can have up to ' + MAXM + ' people.'); break; } if (g.members.some(x => x.id === u.id)) continue; g.members.push({ id: u.id, name: u.name }); n++; g.req = (g.req || []).filter(x => x.id !== u.id); }
    if (n) { save(); await deliverAll(id); core.renderMembers(); refreshInfo(id); if (core.cur === id) list.forEach(u => core.sys(u.name + ' joined')); }
    return n;
  }
  async function removeMember(id, uid, left) {
    const g = g_(id); if (!g || !mine(g) || uid === myId) return;
    const who = g.members.find(x => x.id === uid); if (!who) return;
    g.members = g.members.filter(x => x.id !== uid); g.ep++; g.eps.push(g.ep);
    await storeKey(id, g.ep, await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']));
    save(); if (!left) await sendTo(id, uid, { rm: 1 });
    await deliverAll(id); core.renderMembers(); refreshInfo(id);
    if (core.cur === id) core.sys(who.name + (left ? ' left' : ' was removed'));
  }
  async function rename(id, name) { const g = g_(id); name = clean(name); if (!g || !mine(g) || !name || name === g.name) return; g.name = name; save(); await deliverAll(id); core.renderMembers(); if (core.cur === id) $('#tt').textContent = name; }
  async function destroy(id) { const g = g_(id); if (!g || !mine(g)) return; for (const m of g.members) if (m.id !== myId) await sendTo(id, m.id, { rm: 1 }); drop(id, ''); }
  function makeLink(id) {
    const g = g_(id); if (!g || !mine(g)) return '';
    g.inv = (g.inv || []).filter(x => x.x > Date.now() && x.n > 0).slice(-4);
    const t = b64u(crypto.getRandomValues(new Uint8Array(16)));
    g.inv.push({ t, x: Date.now() + 7 * 864e5, n: 25 }); save();
    return location.origin + location.pathname + '#join=' + id + '.' + myId + '.' + t;
  }
  const revoke = id => { const g = g_(id); if (g && mine(g)) { g.inv = []; save(); } };
  const setAppr = (id, on) => { const g = g_(id); if (g && mine(g)) { g.appr = on ? 1 : 0; save(); } };

  /* leaving, or being removed: forget keys, topics and the conversation on this device */
  async function drop(id, msg) {
    const g = g_(id); if (!g) return;
    unsubscribe(id);
    if (!mine(g)) core.clearSlot(CFG.gk + myId + '/' + id);
    for (const ep of g.eps) { keys.delete(kk(id, ep)); core.idb('readwrite', s => s.delete('gk:' + id + ':' + ep)).catch(() => {}); }
    delete gs[id]; save();
    const hh = core.hist; for (let i = hh.length - 1; i >= 0; i--) if (hh[i].th === id) hh.splice(i, 1); core.saveHist();
    const wasOpen = core.cur === id;
    if (infoId === id) infoPage?.close();
    if (wasOpen) { const e = UI.nav.s.find(x => x.key === 'chat'); if (e) UI.nav.drop(e); core.showHome(); }
    core.renderMembers(); if (msg) core.toast(msg, 4500);
  }
  async function leave(id) {
    const g = g_(id); if (!g) return;
    if (mine(g)) return destroy(id);
    const pk = await core.peerKey(g.creator);
    if (pk) { const p = { u: myId, e: await core.enc(pk, JSON.stringify({ t: 'leave' })) }; await pubR(CFG.gq + g.creator + '/' + id + '/' + myId, p, 14); }
    drop(id, 'You left “' + g.name + '”.');
  }

  /* ---------- joining from a link ---------- */
  async function request(id, by, tok) {
    if (g_(id)) return core.toast('You are already in this group.');
    const pk = await core.peerKey(by);
    if (!pk) return core.toast('The group owner has not been seen yet. Ask them to open AADAmeet, then try the link again.', 5000);
    const p = { u: myId, e: await core.enc(pk, JSON.stringify({ t: 'join', tok, name: me().slice(0, 24) })) };
    if (await pubR(CFG.gq + by + '/' + id + '/' + myId, p, 14)) { Haptics.success(); core.toast('Request sent. You join as soon as the owner’s device sees it.', 5000); }
    else core.toast('Could not send the request. Try again.');
  }
  function offerJoin(j) {
    const who = core.users.get(j.by)?.name || 'a member';
    const w = h('div', null,
      h('p', { class: 'gnote', text: 'You were invited by ' + who + '. Members can read everything sent after you join. Your name is shown to them.' }),
      h('div', { class: 'acts' }, h('button', { type: 'button', text: 'Not now', onclick: core.closeSheet }), h('button', { type: 'button', class: 'p', text: 'Request to join', onclick: () => { core.closeSheet(); request(j.id, j.by, j.tok); } })));
    core.sheet('Join this group?', w);
  }
  function checkInvite() {
    const j = S.get('pjoin'); if (!j) return; S.del('pjoin');
    if (!GID.test(j.id) || !UID.test(j.by) || !TOK.test(j.tok)) return;
    if (g_(j.id)) return core.toast('You are already in this group.');
    offerJoin(j);
  }
  function joinWithLink() {
    const inp = h('input', { type: 'text', placeholder: 'Paste the invite link', autocomplete: 'off', 'aria-label': 'Invite link', autofocus: true });
    const go = () => {
      const m = /#join=(g_\w{1,24})\.([\w-]{1,40})\.([\w-]{16,40})/.exec(inp.value.trim());
      if (!m) { Haptics.error(); return core.toast('That does not look like an invite link.'); }
      core.closeSheet(); offerJoin({ id: m[1], by: m[2], tok: m[3] });
    };
    inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    core.sheet('Join with a link', h('div', null, h('label', null, 'Invite link', inp), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'p', text: 'Continue', onclick: go }))));
    setTimeout(() => inp.focus(), 80);
  }

  /* ---------- held items ---------- */
  function hold(id, topic, buf) { if (heldMsgs.length < 120) heldMsgs.push({ id, topic, buf }); }
  function releaseHeld(id) { const q = heldMsgs.filter(x => x.id === id); heldMsgs = heldMsgs.filter(x => x.id !== id); q.forEach(x => core.onMsg(x.topic, x.buf)); }
  function retry(uid) { const q = heldPriv.filter(x => x.from === uid); if (!q.length) return; heldPriv = heldPriv.filter(x => x.from !== uid); q.forEach(x => x.kind === 'k' ? onKey(x.topic, x.buf) : onReq(x.topic, x.buf)); }

  /* ---------- UI ---------- */
  const online = id => id === myId || !!core.users.get(id)?.online;
  const rowOf = (m, extra) => h('div', { class: 'mrow' }, core.mkAv(m.name, m.id), h('div', { class: 'stx' }, h('b', null, m.id === myId ? m.name + ' (you)' : m.name, mineTag(m.id)), h('small', { text: online(m.id) ? 'Online' : 'Away' })), extra);
  let curG = null;
  const mineTag = id => { const g = curG && g_(curG); return g && g.creator === id ? h('span', { class: 'tag', text: 'Admin' }) : null; };
  let infoPage = null, infoId = null;
  const refreshInfo = id => { if (infoPage && infoId === id) { try { infoPage.redraw(); } catch {} } };

  function chooser({ title, exclude = [], cta, onDone, max }) {
    const sel = new Set(), list = h('div', { class: 'pickl', role: 'group' });
    const cand = [...core.users.entries()].filter(([id]) => id !== myId && !exclude.includes(id)).sort((a, b) => (b[1].online ? 1 : 0) - (a[1].online ? 1 : 0) || a[1].name.localeCompare(b[1].name));
    const btn = h('button', { type: 'button', class: 'p', disabled: true, text: cta });
    const upd = () => { btn.disabled = false; btn.textContent = cta + (sel.size ? ' (' + sel.size + ')' : ''); };
    if (!cand.length) list.append(h('div', { class: 'tmsg' }, icon('group_off'), 'Nobody else has been seen yet. Share an invite link instead.'));
    for (const [id, u] of cand) {
      const ok = !!u.k;
      const r = h('button', { type: 'button', class: 'prow', role: 'checkbox', 'aria-checked': 'false', disabled: !ok, onclick: () => {
        if (sel.has(id)) sel.delete(id); else { if (max && sel.size >= max) return core.toast('That is the most this group can hold.'); sel.add(id); }
        r.setAttribute('aria-checked', String(sel.has(id))); Haptics.select(); upd(); } },
        core.mkAv(u.name, id), h('div', { class: 'stx' }, h('b', { text: u.name }), h('small', { text: ok ? (u.online ? 'Online' : 'Away') : 'Has not opened the updated app yet' })), h('span', { class: 'ckc' }, icon('check')));
      list.append(r);
    }
    upd(); btn.disabled = false; btn.onclick = () => { core.closeSheet(); onDone([...sel]); };
    return { list, btn };
  }
  function newGroup() {
    const nm = h('input', { type: 'text', maxlength: 40, placeholder: 'Group name', autocomplete: 'off', 'aria-label': 'Group name', autofocus: true });
    const c = chooser({ title: 'People', cta: 'Create', max: MAXM - 1, onDone: async ids => {
      const name = clean(nm.value); if (!name) { Haptics.error(); return core.toast('Give the group a name first.'); }
      const id = await create(name, ids); if (!id) return;
      Haptics.success(); core.renderMembers(); core.enterThread(id);
    } });
    c.btn.textContent = 'Create group';
    const w = h('div', null, h('label', null, 'Name', nm), h('p', { class: 'gnote', text: 'Add people now, or later from Group info. You can also share an invite link. Everything in the group is end-to-end encrypted.' }), c.list, h('div', { class: 'acts' }, c.btn));
    core.sheet('New group', w); setTimeout(() => nm.focus(), 90);
  }
  function addPeople(id) {
    const g = g_(id); if (!g) return;
    const c = chooser({ title: 'Add people', exclude: g.members.map(m => m.id), cta: 'Add', max: MAXM - g.members.length, onDone: ids => { const list = ids.map(u => ({ id: u, name: core.users.get(u)?.name || 'Guest' })); if (list.length) addMembers(id, list).then(n => { if (n) { Haptics.success(); core.toast(n + ' added'); } }); } });
    core.sheet('Add people', h('div', null, c.list, h('div', { class: 'acts' }, c.btn)));
  }
  function linkSheet(id) {
    const g = g_(id); if (!g || !mine(g)) return;
    const link = makeLink(id), box = h('div', { class: 'invbox' }, h('span', { style: { flex: 1, minWidth: 0 }, text: link }));
    const share = async () => { if (navigator.share) { try { await navigator.share({ title: 'Join “' + g.name + '” on AADAmeet', text: 'Join my group on AADAmeet', url: link }); return; } catch (e) { if (e?.name === 'AbortError') return; } } copy(); };
    const copy = () => navigator.clipboard?.writeText(link).then(() => { Haptics.success(); core.toast('Link copied'); }, () => core.toast('Copy failed'));
    core.sheet('Invite link', h('div', null,
      h('p', { class: 'gnote', text: 'Anyone with this link can ask to join' + (g.appr ? ' (you will approve each person)' : '') + '. It works for 7 days or 25 people. The link carries no key; your device checks it and then sends the key privately.' }),
      box, h('div', { class: 'acts' }, navigator.share ? h('button', { type: 'button', text: 'Copy', onclick: copy }) : null, h('button', { type: 'button', class: 'p', text: navigator.share ? 'Share' : 'Copy link', onclick: share }))));
  }
  const confirmSheet = (title, text, label, fn) => core.sheet(title, h('div', null, h('p', { class: 'gnote', text }), h('div', { class: 'acts' }, h('button', { type: 'button', text: 'Cancel', onclick: core.closeSheet }), h('button', { type: 'button', class: 'd', text: label, onclick: () => { core.closeSheet(); fn(); } }))));

  function info(id) {
    const g = g_(id); if (!g) return;
    infoId = id; curG = id;
    infoPage = UI.page({
      title: 'Group info',
      onClose() { infoPage = null; infoId = null; },
      build(bodyEl, api) {
        const draw = () => {
          const g = g_(id); if (!g) return api.close();
          curG = id; const own = mine(g), av = core.mkAv(g.name, id); av.classList.add('lg');
          const chips = h('div', { class: 'chips' },
            own ? h('button', { type: 'button', class: 'chip', onclick: () => { Haptics.select(); addPeople(id); } }, icon('person_add'), 'Add people') : null,
            own ? h('button', { type: 'button', class: 'chip', onclick: () => { Haptics.select(); linkSheet(id); } }, icon('link'), 'Invite link') : null,
            h('button', { type: 'button', class: 'chip', onclick: () => { Haptics.select(); core.vaultOpen(); } }, icon('lock'), 'Vault'));
          const sc = bodyEl.scrollTop;
          bodyEl.replaceChildren(...[
            h('div', { class: 'ginfo' }, av, h('h3', { text: g.name }), h('p', { text: g.members.length + ' members · created ' + new Date(g.ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) }), chips),
            own && g.req?.length ? UI.control.group('Waiting to join', ...g.req.map(r => h('div', { class: 'req' }, core.mkAv(r.name, r.id), h('div', { class: 'stx' }, h('b', { text: r.name }), h('small', { text: 'Used your invite link' })),
              h('button', { type: 'button', text: 'Decline', onclick: () => { g.req = g.req.filter(x => x.id !== r.id); save(); draw(); } }),
              h('button', { type: 'button', class: 'p', text: 'Approve', onclick: async () => { Haptics.success(); await addMembers(id, [{ id: r.id, name: r.name }]); } })))) : null,
            UI.control.group('Members (' + g.members.length + ')', ...g.members.map(m => rowOf(m, own && m.id !== myId ? h('button', { type: 'button', class: 'ib danger', 'aria-label': 'Remove ' + m.name, title: 'Remove', onclick: () => confirmSheet('Remove ' + m.name + '?', m.name + ' will stop receiving messages. The group key changes, so they cannot read anything sent from now on.', 'Remove', () => removeMember(id, m.id)) }, icon('person_remove')) : null))),
            own ? UI.control.group('Admin',
              (() => { const r = UI.control.row('Name', null, h('button', { type: 'button', class: 'chip', onclick: () => { const i = h('input', { type: 'text', value: g.name, maxlength: 40, 'aria-label': 'Group name' }); core.sheet('Rename group', h('div', null, i, h('div', { class: 'acts', style: { marginTop: '.8rem' } }, h('button', { type: 'button', class: 'p', text: 'Save', onclick: () => { core.closeSheet(); rename(id, i.value).then(draw); } })))); setTimeout(() => i.focus(), 90); } }, icon('edit'), 'Rename'), 'badge'); return r; })(),
              UI.control.switch('Approve link joins', 'Ask me before anyone using an invite link is added', !!g.appr, v => setAppr(id, v), 'verified_user'),
              UI.control.action('Reset invite links', 'Old links stop working', 'link_off', () => { revoke(id); core.toast('Invite links reset'); })) : null,
            h('p', { class: 'gnote', text: 'Messages in this group are end-to-end encrypted with a key only members hold. When someone is removed or leaves, the key changes.' }),
            UI.control.group(null, own
              ? UI.control.action('Delete group', 'Removes it for everyone', 'delete_forever', () => confirmSheet('Delete this group?', 'It disappears for every member and the conversation is removed from this device.', 'Delete', () => destroy(id)), true)
              : UI.control.action('Leave group', 'Stop receiving messages', 'logout', () => confirmSheet('Leave “' + g.name + '”?', 'You will stop receiving messages and the conversation is removed from this device.', 'Leave', () => leave(id)), true))].filter(Boolean));
          bodyEl.scrollTop = sc;
        };
        api.redraw = draw; draw();
      }
    });
  }

  return {
    load, subs: () => Object.keys(gs).flatMap(topicsOf), has: id => !!gs[id], get: id => gs[id], list: () => Object.values(gs),
    keyNow: id => gs[id] && keys.get(kk(id, gs[id].ep)), keyAt: (id, ep) => keys.get(kk(id, ep)), epoch: id => gs[id]?.ep || 0,
    keysFor: id => { const g = gs[id]; if (!g) return []; const out = []; for (let e = g.ep; e >= 1; e--) { const k = keys.get(kk(id, e)); if (k) out.push(k); } return out; },
    isMember: (id, u) => !!gs[id]?.members.some(x => x.id === u),
    accepts: (id, u) => !!gs[id]?.members.some(x => x.id === u),
    members: id => gs[id]?.members || [],
    hold, onKey, onReq, retry, checkInvite, info, newGroup, joinWithLink, subscribe
  };
});
