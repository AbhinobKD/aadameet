/* AADAmeet home: the conversation list (the Lab, your groups, private chats), search and filters, live-stream banners, the "New" menu,
   and the details page for each kind of chat. The whole list is rebuilt from state on every change (it is tiny), so it can never drift out of date. */
AADA.define('home', core => {
  const { h, icon } = UI;
  const { $, myId } = core;
  let filter = 'all', q = '', lastUnr = {};

  const dayLabel = t => {
    const d = new Date(t), n = new Date(), sod = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = (sod(n) - sod(d)) / 864e5;
    if (diff < 1) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (diff < 2) return 'Yesterday';
    if (diff < 7) return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };
  function previewOf(m, kind) {
    if (!m) return '';
    let t = m.del ? 'Message deleted' : m.message.startsWith('::file::') ? 'File' : m.message.startsWith('::stk::') ? 'Sticker' : m.message.replace(/\s+/g, ' ').slice(0, 80);
    if (!m.del && m.message.startsWith('::file::')) { try { const f = JSON.parse(m.message.slice(8)); t = f.s ? 'Live video · ' + String(f.name || '').slice(0, 40) : 'File · ' + String(f.name || '').slice(0, 40); } catch {} }
    if (m.userId === myId) return 'You: ' + t;
    return kind === 'dm' ? t : m.name.split(/\s+/)[0] + ': ' + t;
  }
  function threads() {
    const last = {};
    for (const m of core.hist) { const t = m.th || 'lab'; if (!last[t] || m.timestamp >= last[t].timestamp) last[t] = m; }
    const out = [];
    const lm = last.lab, on = [...core.users.values()].filter(u => u.online).length + 1;
    out.push({ id: 'lab', kind: 'lab', name: 'Discussion Lab', sub: lm ? previewOf(lm, 'lab') : on + ' in the lab', ts: lm?.timestamp || 1e15, pin: 1, online: false });
    for (const g of core.G.list?.() || []) { const m = last[g.id]; out.push({ id: g.id, kind: 'grp', name: g.name, sub: m ? previewOf(m, 'grp') : g.members.length + ' members', ts: m?.timestamp || g.ts, online: false }); }
    const ids = new Set([...core.users.keys(), ...Object.keys(last).filter(t => core.kindOf(t) === 'dm')]);
    ids.delete(myId);
    for (const id of ids) { const u = core.users.get(id), m = last[id], nm = u?.name || m?.name || 'Someone'; out.push({ id, kind: 'dm', name: nm, sub: m ? previewOf(m, 'dm') : (u?.online ? 'Online' : 'Away'), ts: m?.timestamp || 0, online: !!u?.online }); }
    return out;
  }
  function row(t) {
    const unr = core.unr[t.id] || 0, active = core.cur === t.id;
    const av = core.mkAv(t.name, t.kind === 'lab' ? 'lab' : t.id);
    if (t.kind === 'lab') av.replaceChildren(icon('science'));
    if (t.online) av.classList.add('on');
    const bd = unr ? h('span', { class: 'bd' + (lastUnr[t.id] === unr ? ' still' : ''), 'aria-label': unr + ' unread', text: unr > 99 ? '99+' : unr }) : null;
    const when = t.ts && t.ts < 1e14 ? dayLabel(t.ts) : '';
    const r = h('button', { type: 'button', class: 'm' + (unr ? ' unr' : '') + (active ? ' cur' : '') + (t.online ? ' on' : ''), role: 'listitem', 'aria-current': active ? 'true' : null, onclick: () => { Haptics.select(); core.enterThread(t.id); } },
      av, h('div', { class: 'mt' }, h('b', null, h('span', { text: t.name }), when ? h('i', { text: when }) : null), h('small', { text: t.sub })), bd);
    return r;
  }
  function lives() {
    const box = $('#lives'), out = [];
    core.LIVE.forEach(s => {
      const u = core.users.get(s.by); if (!u?.online) return;
      out.push(h('button', { type: 'button', class: 'live', onclick: () => { Haptics.select(); core.joinLive(s); } }, icon('smart_display'),
        h('div', null, h('b', { text: s.name }), h('small', { text: u.name + ' is streaming · ' + (s.g ? 'Group' : 'Private') })), h('span', { class: 'pill', text: 'Watch' })));
    });
    box.replaceChildren(...out);
  }
  function render() {
    if (!core.me) return;
    const first = core.me.name.split(/\s+/)[0];
    $('#greet').textContent = 'Hi, ' + first;
    const c = core.client?.connected, on = [...core.users.values()].filter(u => u.online).length;
    $('#cnt').textContent = !c ? 'Connecting…' : on ? on + (on === 1 ? ' person' : ' people') + ' online' : 'Just you for now';
    const meb = $('#meav'); meb.dataset.s = core.shapeOf(myId); meb.style.background = core.color(core.me.name); meb.textContent = core.ini(core.me.name); meb.classList.toggle('on', !!c);
    lives();
    const needle = q.trim().toLowerCase();
    let ts = threads().filter(t => (filter === 'all' || (filter === 'groups' ? t.kind === 'grp' || t.kind === 'lab' : t.kind === 'dm')) && (!needle || t.name.toLowerCase().includes(needle)));
    ts.sort((a, b) => (b.pin || 0) - (a.pin || 0) || (b.ts - a.ts) || (b.online - a.online) || a.name.localeCompare(b.name));
    const box = $('#mem');
    const rows = ts.map(row);
    if (!rows.length) rows.push(h('div', { class: 'lst-empty' }, icon(needle ? 'search_off' : filter === 'dm' ? 'person_search' : 'groups'),
      needle ? 'Nothing matches “' + needle.slice(0, 30) + '”.' : filter === 'dm' ? 'Nobody else is here yet. Share the app and they will show up.' : 'No groups yet. Tap New to start one.'));
    box.replaceChildren(...rows);
    lastUnr = { ...core.unr };
  }

  /* ---------- controls ---------- */
  $('#q').addEventListener('input', e => { q = e.target.value; render(); });
  $('#seg').addEventListener('click', e => {
    const b = e.target.closest('button[data-f]'); if (!b || b.dataset.f === filter) return;
    filter = b.dataset.f; Haptics.select();
    $('#seg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); render();
  });
  $('#meb').onclick = () => { Haptics.select(); AADA.m.settings?.open?.(); };
  function newDm() {
    const people = [...core.users.entries()].filter(([id]) => id !== myId).sort((a, b) => (b[1].online ? 1 : 0) - (a[1].online ? 1 : 0) || a[1].name.localeCompare(b[1].name));
    const w = h('div', { class: 'pickl' });
    if (!people.length) w.append(h('div', { class: 'tmsg' }, icon('person_search'), 'Nobody else has been seen yet.'));
    for (const [id, u] of people) w.append(h('button', { type: 'button', class: 'prow', onclick: () => { core.closeSheet(); Haptics.select(); core.enterThread(id); } }, core.mkAv(u.name, id), h('div', { class: 'stx' }, h('b', { text: u.name }), h('small', { text: u.online ? 'Online' : 'Away · they get your message when they return' }))));
    core.sheet('New private chat', w);
  }
  const mem = $('#mem');
  let lastTop = 0;
  mem.addEventListener('scroll', () => { const t = mem.scrollTop; $('#newb').classList.toggle('mini', t > 48 && t > lastTop); if (t < lastTop - 4 || t < 48) $('#newb').classList.remove('mini'); lastTop = t; }, { passive: true });
  $('#newb').onclick = e => {
    Haptics.select();
    UI.menu([
      { icon: 'group_add', label: 'New group', fn: () => core.G.newGroup() },
      { icon: 'person_add', label: 'New private chat', fn: newDm },
      { icon: 'link', label: 'Join with a link', fn: () => core.G.joinWithLink() }
    ], e.currentTarget, { up: true, right: true });
  };

  /* ---------- details pages ---------- */
  function memberRow(id, name, extra) {
    const on = id === myId || !!core.users.get(id)?.online;
    return h('div', { class: 'mrow' }, core.mkAv(name, id), h('div', { class: 'stx' }, h('b', { text: id === myId ? name + ' (you)' : name }), h('small', { text: on ? 'Online' : 'Away' })), extra);
  }
  function info(id) {
    const k = core.kindOf(id);
    if (k === 'grp') return core.G.info(id);
    if (k === 'lab') {
      return UI.page({
        title: 'Discussion Lab',
        build(b) {
          const av = core.mkAv('Lab', 'lab'); av.classList.add('lg'); av.replaceChildren(icon('science'));
          const everyone = [{ id: myId, name: core.me.name }, ...[...core.users.entries()].map(([i, u]) => ({ id: i, name: u.name }))];
          b.append(h('div', { class: 'ginfo' }, av, h('h3', { text: 'Discussion Lab' }), h('p', { text: 'The open room for everyone using AADAmeet' }),
            h('div', { class: 'chips' }, h('button', { type: 'button', class: 'chip', onclick: () => { Haptics.select(); core.vaultOpen(); } }, icon('lock'), 'Vault'))),
            UI.control.group('People (' + everyone.length + ')', ...everyone.map(m => memberRow(m.id, m.name))),
            h('p', { class: 'gnote', text: core.rkey ? 'This room is encrypted with the room key you entered when you signed in. Only people with the same key can read it.' : 'No room key was set when you signed in, so Lab messages are not end-to-end encrypted. Use a group or a private chat for anything sensitive.' }));
        }
      });
    }
    const u = core.users.get(id); if (!u) return;
    return UI.page({
      title: 'Details',
      build(b, api) {
        const av = core.mkAv(u.name, id); av.classList.add('lg'); if (u.online) av.classList.add('on');
        b.append(h('div', { class: 'ginfo' }, av, h('h3', { text: u.name }), h('p', { text: u.online ? 'Online now' : 'Away · messages are delivered when they return' }),
          h('div', { class: 'chips' }, h('button', { type: 'button', class: 'chip', onclick: () => { Haptics.select(); core.vaultOpen(); } }, icon('lock'), 'Vault'))),
          UI.control.group('Privacy',
            UI.control.action(u.alt ? 'Review changed key' : 'Verify safety code', u.alt ? 'Their encryption key changed. Compare codes before trusting it.' : 'Compare a code with them to be sure nobody is in the middle', 'verified_user', () => core.verifyKey(id))),
          h('p', { class: 'gnote', text: 'Private messages are end-to-end encrypted: only you and ' + u.name + ' can read them. They are held on the broker, still encrypted, until the other person is back online.' }),
          UI.control.group(null, UI.control.action('Clear this chat on my device', 'The other person keeps their copy', 'delete_sweep', () => { api.close(); setTimeout(() => core.clearView(), 350); }, true)));
      }
    });
  }

  return { render, info };
});
