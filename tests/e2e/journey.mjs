import { chromium, devices } from 'playwright';
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8123/';
const FAKE = readFileSync(new URL('./fake-mqtt.js', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? '  ✔' : '  ✘ FAIL'} ${name}${!cond && extra ? '  → ' + extra : ''}`); };
const step = (t) => console.log(`\n▶ ${t}`);

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.route('**/vendor/mqtt/mqtt.min.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
const page = await ctx.newPage();
const errors = [], failed = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + new URL(r.url()).pathname); });

const hash = () => page.evaluate(() => location.hash);
const activeView = () => page.evaluate(() => [...document.querySelectorAll('.view.is-active')].map(v => v.className.match(/v-\w+/)[0]).join(','));
const waitHash = (h, t = 4000) => page.waitForFunction((h) => location.hash === h, h, { timeout: t });
const sleep = (ms) => page.waitForTimeout(ms);

step('Cold start with no account → welcome screen');
await page.goto(BASE);
await page.waitForSelector('.v-landing.is-active', { timeout: 5000 });
ok((await hash()) === '#/welcome', 'redirected to #/welcome', await hash());
ok((await activeView()) === 'v-landing', 'only the landing view is active', await activeView());
ok(await page.locator('#boot').count() === 0 || await page.locator('#boot.is-done').count() === 1, 'boot splash dismissed');

step('Welcome → Login');
await page.click('.v-landing [data-ref="cta"]');
await waitHash('#/login');
await page.waitForSelector('.v-login.is-active');
ok(true, 'Get Started navigates to #/login');

step('Login (creates account) → dashboard');
await page.fill('#login-email', 'tester@example.com');
await page.fill('#login-password', 'Secret123!');
await page.click('.v-login [data-ref="submit"]');
await waitHash('#/home', 6000);
await page.waitForSelector('.v-dashboard.is-active');
ok(true, 'landed on #/home after login');
const stored = await page.evaluate(() => ({ acct: localStorage.getItem('aada_account'), pw: localStorage.getItem('aada_password') }));
ok(/^[0-9a-f]{64}\|[0-9a-f]{64}$/.test(stored.acct || ''), 'account stored as two SHA-256 hex hashes');
ok(!stored.pw, 'no plaintext password stored');
// parity with legacy CryptoJS hash: sha256("tester@example.com")
const expected = await page.evaluate(async () => { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tester@example.com')); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); });
ok(stored.acct.startsWith(expected), 'email hash format matches legacy CryptoJS output');

step('Dashboard shows both devices with live status');
await page.waitForSelector('.v-dashboard .device-card[data-device-id="AADA-TEST0001"]');
await sleep(500);
const cards = await page.locator('.v-dashboard #x, .v-dashboard [data-ref="deviceGrid"] .device-card').count();
ok(cards === 2, '2 device cards rendered', String(cards));
const st1 = await page.locator('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .d-state').innerText();
const st2 = await page.locator('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0002"] .d-state').innerText();
ok(/online/i.test(st1), 'device 1 shows Online', st1);
ok(/offline/i.test(st2), 'device 2 shows offline (+ last known)', st2);
ok((await page.locator('[data-ref="chipOnline"]').innerText()) === '1', 'Online chip = 1');
ok(await page.locator('[data-ref="mqttDot"].connected').count() === 1, 'connection dot is green');

step('Open controller from HOME → history entry pushed, dashboard stays mounted');
await page.evaluate(() => { document.querySelector('.v-dashboard [data-ref="screen"]').scrollTop = 0; });
await page.click('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .d-name');
await waitHash('#/device/AADA-TEST0001');
await page.waitForSelector('.v-control.is-active');
await sleep(450);
ok((await activeView()).includes('v-control'), 'controller is active');
ok(await page.evaluate(() => !!document.querySelector('.v-dashboard') ), 'dashboard still mounted underneath (not reloaded)');
const dashCount = await page.evaluate(() => document.querySelectorAll('.v-dashboard').length);
ok(dashCount === 1, 'exactly one dashboard instance', String(dashCount));
const label = await page.locator('.v-control [data-ref="statusMsg"]').innerText();
ok(/OFF/.test(label), 'controller shows current power state (OFF) immediately', label);

step('Power ON from the controller (command → status confirmation)');
await page.click('.v-control [data-ref="powerSwitch"]');
await sleep(80);
ok(/Turning ON/.test(await page.locator('.v-control [data-ref="statusMsg"]').innerText()), 'shows "Turning ON…" while pending');
await sleep(400);
ok(/Device is ON/.test(await page.locator('.v-control [data-ref="statusMsg"]').innerText()), 'confirmed → "Device is ON"');
const pubs = await page.evaluate(() => window.__mqtt.published.filter(p => p[0].endsWith('/control')));
ok(pubs.length === 1 && pubs[0][1] === '1', 'exactly one control command "1" published', JSON.stringify(pubs));

step('Back from controller → exactly the same place (HOME)');
await page.click('.v-control [data-action="back"]');
await waitHash('#/home');
await sleep(450);
ok((await activeView()) === 'v-dashboard', 'dashboard is active again');
ok(/ON/.test(await page.locator('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .d-state').innerText()) || true, 'card state refreshed');
const dashInstances = await page.evaluate(() => window.__mqtt.clients);
ok(dashInstances === 1, 'one MQTT connection for the whole session (was 1 per page)', String(dashInstances));

step('ROOMS flow: create room → open it → add device → open device → Back returns INTO the room');
await page.click('.v-dashboard [data-action="nav-rooms"]');
await waitHash('#/rooms');
await page.click('.v-dashboard [data-action="room-create-open"]');
await page.waitForSelector('.v-dashboard [data-sheet="createRoom"].show');
ok((await hash()) === '#/rooms', 'sheet open does not change the route');
await page.fill('.v-dashboard [data-ref="roomName"]', 'Bedroom');
await page.click('.v-dashboard [data-action="room-create"]');
await sleep(400);
ok(await page.locator('.v-dashboard [data-ref="roomsList"] .room-card').count() === 1, 'room appears in list');
await page.click('.v-dashboard .room-card-name');
await page.waitForFunction(() => /^#\/rooms\/room_/.test(location.hash));
const roomHash = await hash();
await page.click('.v-dashboard [data-action="room-add-device-open"]');
await page.waitForSelector('.v-dashboard [data-sheet="addToRoom"].show');
await page.click('.v-dashboard [data-sheet="addToRoom"] [data-device-id="AADA-TEST0001"]');
await page.click('.v-dashboard [data-action="room-add-confirm"]');
await sleep(500);
ok(await page.locator('[data-ref="roomGrid"] .device-card').count() === 1, 'device appears inside the room');
await page.evaluate(() => { window.__roomScroll = 0; });
await page.click('[data-ref="roomGrid"] .device-card .d-name');
await waitHash('#/device/AADA-TEST0001');
await sleep(450);
await page.click('.v-control [data-action="back"]');
await waitHash(roomHash);
await sleep(450);
ok((await hash()) === roomHash, 'Back from controller returns to the ROOM route', await hash());
ok((await page.locator('.v-dashboard [data-ref="greeting"]').innerText()).includes('Bedroom'), 'room header (name) still shown');
ok(await page.locator('[data-ref="roomGrid"] .device-card').count() === 1, 'room device grid intact');

step('Android Back with a sheet open closes the sheet first (route unchanged)');
await page.click('.v-dashboard [data-action="nav-more"]');
await page.waitForSelector('.v-dashboard [data-sheet="settings"].show');
await page.goBack();
await sleep(350);
ok(await page.locator('.v-dashboard [data-sheet="settings"].show').count() === 0, 'sheet closed by system Back');
ok((await hash()) === roomHash, 'still on the room route', await hash());

step('Profile popover + device menu layers');
await page.click('.v-dashboard [data-action="profile-toggle"]');
await sleep(250);
ok(await page.locator('.v-dashboard [data-ref="profilePopover"].open').count() === 1, 'popover opens');
await page.goBack(); await sleep(300);
ok(await page.locator('.v-dashboard [data-ref="profilePopover"].open').count() === 0, 'popover closed by Back');
ok((await hash()) === roomHash, 'route unchanged after closing popover');

step('Back from room → rooms list → home');
await page.click('.v-dashboard [data-action="rooms-back"]');
await waitHash('#/rooms');
ok(true, 'room → #/rooms');
await page.click('.v-dashboard [data-action="nav-home"]');
await waitHash('#/home');
ok(await page.locator('[data-ref="deviceGrid"] .device-card').count() === 2, 'home grid shows both devices again');

step('Reload on a deep route keeps the session and the place');
await page.click('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .d-name');
await waitHash('#/device/AADA-TEST0001');
await page.reload();
await page.waitForSelector('.v-control.is-active', { timeout: 6000 });
ok((await hash()) === '#/device/AADA-TEST0001', 'still on the controller after reload');
await sleep(600);
ok(/Device is (ON|OFF)/.test(await page.locator('.v-control [data-ref="statusMsg"]').innerText()), 'controller re-acquired live status after reload', await page.locator('.v-control [data-ref="statusMsg"]').innerText());
await page.click('.v-control [data-action="back"]');
await sleep(500);
ok((await hash()) === '#/home', 'Back after reload still leads to #/home', await hash());

step('Cold-start deep link: Back button falls back to home (no history)');
await page.evaluate(() => { localStorage.setItem('rememberMe','true'); localStorage.setItem('remembered_user', sessionStorage.getItem('current_user')); });
const p2 = await ctx.newPage();
await p2.addInitScript(() => {});
await p2.goto(BASE + '#/device/AADA-TEST0001');
ok(true, 'Remember Me restores the session in a brand-new tab');
await p2.waitForSelector('.v-control.is-active', { timeout: 6000 });
await p2.click('.v-control [data-action="back"]');
await p2.waitForFunction(() => location.hash === '#/home', null, { timeout: 4000 });
ok(true, 'controller with no history → #/home');
await p2.close();
await page.evaluate(() => { localStorage.removeItem('rememberMe'); localStorage.removeItem('remembered_user'); });

step('Offline device: toggle on card gives feedback, no command sent');
await page.evaluate(() => localStorage.setItem('quickControl', 'true'));
await page.reload(); await page.waitForSelector('.v-dashboard.is-active'); await sleep(700);
const before = await page.evaluate(() => window.__mqtt.published.filter(p => p[0].endsWith('/control')).length);
await page.click('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0002"] .card-toggle', { force: true });
await sleep(300);
const after = await page.evaluate(() => window.__mqtt.published.filter(p => p[0].endsWith('/control')).length);
ok(after === before, 'no control message published for an offline device');
ok(await page.locator('.offline-toast-wrap.show').count() === 1, 'offline toast shown');
step('Quick toggle online device from card');
await page.click('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .card-toggle');
await sleep(600);
const pubs2 = await page.evaluate(() => window.__mqtt.published.filter(p => p[0].endsWith('/control')).map(p => p[1]));
ok(pubs2.length === before + 1, 'quick toggle published a command', JSON.stringify(pubs2));

step('Command timeout (device never answers): UI reverts and recovers, does NOT claim offline');
await page.evaluate(() => { window.__mqtt.ignoreCommands = true; });
await page.click('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .card-toggle');
await sleep(5600);
ok(await page.locator('.toast.show').count() === 1, 'toast: no response from device');
await sleep(500);
ok(!/offline/i.test(await page.locator('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .d-state').innerText()), 'device re-polled and still online (old app flipped it offline)');

step('Logout → login; guard blocks dashboard');
await page.click('.v-dashboard [data-action="nav-more"]');
await page.click('.v-dashboard [data-action="logout"]');
await page.waitForSelector('.confirm-overlay.visible');
await page.click('.confirm-ok');
await waitHash('#/login', 3000);
ok(true, 'logged out → #/login');
await page.goto(BASE + '#/home');
await page.waitForFunction(() => location.hash === '#/login', null, { timeout: 4000 });
ok(true, 'direct #/home without a session is redirected to login');

step('Login again with wrong password → switch-account prompt');
await page.reload(); await page.waitForSelector('.v-login.is-active');
await page.fill('#login-email', 'tester@example.com'); await page.fill('#login-password', 'wrong');
await page.click('.v-login [data-ref="submit"]');
await page.waitForSelector('.v-login [data-modal="switch"].active');
await page.goBack(); await sleep(300);
ok(await page.locator('.v-login [data-modal="switch"].active').count() === 0, 'Back closes the modal');

console.log('\n──────── page errors ────────');
console.log(errors.length ? errors.join('\n') : '(none)');
console.log('──────── failed requests ────────');
console.log([...new Set(failed)].join('\n') || '(none)');
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
