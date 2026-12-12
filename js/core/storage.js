/** Safe wrappers around Web Storage (throws in Safari private mode / when storage is full / blocked). */
function wrap(getStore) {
  const safe = (fn, fallback) => { try { return fn(getStore()); } catch { return fallback; } };
  return {
    get: (k, d = null) => safe(s => { const v = s.getItem(k); return v === null ? d : v; }, d),
    set: (k, v) => safe(s => { s.setItem(k, String(v)); return true; }, false),
    remove: (k) => safe(s => { s.removeItem(k); return true; }, false),
    getJSON: (k, d = null) => safe(s => { const v = s.getItem(k); return v === null ? d : JSON.parse(v); }, d),
    setJSON: (k, v) => safe(s => { s.setItem(k, JSON.stringify(v)); return true; }, false),
    getBool: (k, d = false) => safe(s => { const v = s.getItem(k); return v === null ? d : v === 'true'; }, d),
    clear: () => safe(s => { s.clear(); return true; }, false),
  };
}
export const local = wrap(() => window.localStorage);
export const session = wrap(() => window.sessionStorage);

/** Every persisted key in one place. Names are unchanged from the legacy app so existing users keep their data. */
export const KEYS = Object.freeze({
  account: 'aada_account',
  email: 'aada_email',
  hashedEmail: 'aada_hashed_email',
  hashedPassword: 'aada_hashed_password',
  legacyPlainPassword: 'aada_password',
  currentUser: 'current_user',          // sessionStorage
  rememberedUser: 'remembered_user',
  rememberMe: 'rememberMe',
  displayName: 'displayName',
  rooms: 'aada_rooms',
  deviceRooms: 'aada_device_rooms',
  deviceNames: 'aada_device_names',
  layout: 'deviceLayout',
  sortBy: 'sortBy',
  quickControl: 'quickControl',
  hapticsController: 'hapticsController',
  hapticsAll: 'hapticsAll',
  hapticsIntensity: 'hapticsIntensity',
  theme: 'appTheme',
  legacyTheme: 'theme',
});
