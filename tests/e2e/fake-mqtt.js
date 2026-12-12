// Stand-in for mqtt.min.js: an in-page broker with two simulated devices.
(() => {
  const DEVICES = [
    { device_id: 'AADA-TEST0001', device_rank: 1, online: true,  power: 'OFF' },
    { device_id: 'AADA-TEST0002', device_rank: 2, online: false, power: 'ON'  },
  ];
  window.__mqtt = { published: [], clients: 0, connects: 0 };
  window.mqtt = {
    connect(url, opts) {
      window.__mqtt.clients++;
      const handlers = {}; const subs = new Set();
      const emit = (e, ...a) => (handlers[e] || []).forEach(f => f(...a));
      const deliver = (topic, text) => setTimeout(() => { if ([...subs].some(s => s === topic)) emit('message', topic, { toString: () => text }); }, 15);
      const client = {
        connected: false,
        on(e, f) { (handlers[e] ||= []).push(f); return client; },
        removeAllListeners() { for (const k in handlers) delete handlers[k]; },
        subscribe(t, o, cb) {
          subs.add(t); if (typeof o === 'function') o = null; cb && cb(null);
          const m = t.match(/^(smartplug\/[^/]+\/[^/]+)\/fetch$/);
          if (m) deliver(t, JSON.stringify({ device_list: DEVICES.map(d => ({ device_id: d.device_id, device_rank: d.device_rank })) }));
        },
        unsubscribe(t) { subs.delete(t); },
        publish(topic, payload, o, cb) {
          if (typeof o === 'function') { cb = o; o = {}; }
          cb && setTimeout(() => cb(null), 5);
          window.__mqtt.published.push([topic, String(payload)]);
          const parts = topic.split('/'); const id = parts[parts.length - 2]; const last = parts[parts.length - 1];
          const base = parts.slice(0, -2).join('/'); const dev = DEVICES.find(d => d.device_id === id);
          if (!dev) return;
          if (last === 'OF' && payload === 'check_status') {
            deliver(`${base}/${id}/OF`, 'check_status');                     // echo of our own poll
            if (dev.online) setTimeout(() => { deliver(`${base}/${id}/OF`, 'Online'); deliver(`${base}/${id}/status`, dev.power); }, 120);
            else setTimeout(() => deliver(`${base}/${id}/OF`, 'offline'), 120);
          }
          if (last === 'control' && dev.online && !window.__mqtt.ignoreCommands) {
            dev.power = payload === '1' ? 'ON' : 'OFF';
            setTimeout(() => deliver(`${base}/${id}/status`, dev.power), 150);
          }
        },
        end() { client.connected = false; emit('close'); },
        reconnect() { setTimeout(() => { client.connected = true; window.__mqtt.connects++; emit('connect'); }, 30); },
      };
      setTimeout(() => { client.connected = true; window.__mqtt.connects++; emit('connect'); }, 40);
      return client;
    },
  };
})();
