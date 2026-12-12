import { local, session, KEYS } from './storage.js';
import { createEmitter } from './emitter.js';

const emitter = createEmitter();
let currentUser = null;

export const authEvents = emitter;
export const getUser = () => currentUser;

/**
 * SHA-256 via the platform's WebCrypto (the PWA already requires a secure context).
 * Output is byte-identical to the CryptoJS.SHA256(...).toString(Hex) the legacy app used, so existing
 * accounts, device topics and registered devices keep working. This removes a 50 KB third-party dependency.
 */
export async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

const valid = (u) => u && typeof u.hashed_email === 'string' && typeof u.hashed_password === 'string';

/** Restore the session (this browsing session, or "Remember me"). Call once at boot. */
export function restoreSession() {
  let user = session.getJSON(KEYS.currentUser);
  if (!valid(user) && local.getBool(KEYS.rememberMe)) {
    const remembered = local.getJSON(KEYS.rememberedUser);
    if (valid(remembered)) {
      user = { ...remembered };
      delete user.password;                       // legacy builds may have stored a plaintext password
      session.setJSON(KEYS.currentUser, user);
    }
  }
  currentUser = valid(user) ? user : null;
  return currentUser;
}

export const hasSavedAccount = () => !!local.get(KEYS.account);
export const getSavedEmail = () => local.get(KEYS.email, '');
export const isRememberMeOn = () => local.getBool(KEYS.rememberMe);

function persistAccount({ email, hashedEmail, hashedPassword }) {
  local.set(KEYS.account, `${hashedEmail}|${hashedPassword}`);
  local.set(KEYS.email, email);
  local.set(KEYS.hashedEmail, hashedEmail);
  local.set(KEYS.hashedPassword, hashedPassword);
  // the plaintext password is never stored — only its hash
}

export function startSession({ email, hashedEmail, hashedPassword }) {
  currentUser = { email, hashed_email: hashedEmail, hashed_password: hashedPassword };
  session.setJSON(KEYS.currentUser, currentUser);
  if (isRememberMeOn()) local.setJSON(KEYS.rememberedUser, currentUser);
  emitter.emit('login', currentUser);
  return currentUser;
}

/**
 * Device-level "account": the first credentials entered on a device become the account; later logins
 * must match. Returns { status: 'created' | 'ok' | 'mismatch', creds }.
 */
export async function authenticate(email, password) {
  const [hashedEmail, hashedPassword] = await Promise.all([sha256Hex(email), sha256Hex(password)]);
  const creds = { email, hashedEmail, hashedPassword };
  const existing = local.get(KEYS.account);
  if (!existing) { persistAccount(creds); startSession(creds); return { status: 'created', creds }; }
  if (existing === `${hashedEmail}|${hashedPassword}`) { startSession(creds); return { status: 'ok', creds }; }
  return { status: 'mismatch', creds };
}

export function switchAccount(creds) {
  clearAccount();
  persistAccount(creds);
  startSession(creds);
}

export function clearAccount() {
  [KEYS.account, KEYS.email, KEYS.legacyPlainPassword, KEYS.hashedEmail, KEYS.hashedPassword,
   KEYS.rememberedUser, KEYS.rememberMe].forEach(k => local.remove(k)); // legacy build forgot the last two → cleared account could auto-login
  session.clear();
  currentUser = null;
  emitter.emit('logout');
}

export function logout() {
  local.remove(KEYS.rememberedUser);
  local.remove(KEYS.rememberMe);
  session.clear();
  currentUser = null;
  emitter.emit('logout');
}

export function setRememberMe(enabled) {
  local.set(KEYS.rememberMe, enabled ? 'true' : 'false');
  if (enabled && currentUser) local.setJSON(KEYS.rememberedUser, currentUser);
  else local.remove(KEYS.rememberedUser);
}
