/**
 * Central configuration. Anything environment-specific lives here — never in view code.
 *
 * SECURITY NOTE: these MQTT credentials ship to every browser, so treat them as public.
 * Protect the broker with per-topic ACLs (see README → "Hardening") rather than secrecy.
 */
export const MQTT_CONFIG = Object.freeze({
  url: 'wss://y1dda1f8.ala.asia-southeast1.emqxsl.com:8084/mqtt',
  username: 'AADAconnect',
  password: 'wMhtXcU86UtV-48',
  options: {
    keepalive: 30,          // seconds — dead sockets are noticed within ~45 s
    reconnectPeriod: 2000,  // ms between automatic reconnect attempts
    connectTimeout: 10000,
    clean: true,
    resubscribe: true,
  },
});

export const TOPIC_ROOT = 'smartplug';

export const TIMING = Object.freeze({
  statusCheckMs: 5000,   // how long a device may stay "Checking…" before being marked offline
  commandAckMs: 5000,    // how long to wait for a device to confirm an ON/OFF command
  deviceListMs: 5000,    // how long to wait for the device list before showing "no devices"
  resumeReconnectMs: 25000, // after being backgrounded this long, force a fresh broker connection
  staleStatusMs: 15000,  // on resume, re-poll devices if the last poll is older than this
});

/** Device access-point provisioning endpoint (plug in setup mode). */
export const PROVISIONING_URL = 'http://192.168.4.1/prov';
export const PROVISIONING_SSID = 'AADA-Plug';

export const ASSETS = Object.freeze({
  deviceImage: 'assets/device_pics/1/controller/device101.png',
  emptyDevices: 'assets/dashboard_alert.png',
  allRooms: { light: 'assets/roomsBG_pics/all_rooms_light.png', dark: 'assets/roomsBG_pics/all_rooms_dark.png' },
  logo512: 'assets/logos/AADAconnect_logo_(512X512).png',
  manual: 'assets/docs/manual.html',
});
