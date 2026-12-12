import { chromium, devices } from 'playwright';
import { readFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123/';
const FAKE = readFileSync(new URL('./fake-mqtt.js', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(`${c ? '  ✔' : '  ✘ FAIL'} ${n}${!c && x ? ' → ' + x : ''}`); };
const step = (t) => console.log(`\n▶ ${t}`);

const browser = await chromium.launch();
const newCtx = async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.route('**/vendor/mqtt/mqtt.min.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  return ctx;
};
// "leaving the app" == the page navigates to the entry before it (about:blank in a fresh tab)
const inApp = (page) => page.url().startsWith(BASE);
const toastShown = (page) => page.evaluate(() => /Press back again to exit/.test(document.querySelector('.toast.show')?.textContent || ''));
const sleep = (page, ms) => page.waitForTimeout(ms);
async function login(page) {
  await page.goto(BASE); await page.waitForSelector('.v-landing.is-active');
  await page.click('.v-landing [data-ref="cta"]'); await page.waitForSelector('.v-login.is-active');
  await page.fill('#login-email', 'x@y.zz'); await page.fill('#login-password', 'pw');
  await page.click('.v-login [data-ref="submit"]');
  await page.waitForFunction(() => location.hash === '#/home', null, { timeout: 6000 }); await sleep(page, 900);
}

step('Welcome / Login: ONE Back leaves the app');
{
  const ctx = await newCtx(); const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForSelector('.v-landing.is-active');
  await page.click('.v-landing [data-ref="cta"]'); await page.waitForSelector('.v-login.is-active');
  await page.goBack(); await sleep(page, 400);
  ok(!inApp(page), 'Back on the login screen leaves the app (login did not stack on welcome)', page.url());
  await ctx.close();
}

step('Dashboard: first Back warns, second Back leaves');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  ok(await page.evaluate(() => history.state.idx) === 1, 'login → dashboard leaves exactly: [root, guard] in history');
  await page.goBack(); await sleep(page, 400);
  ok(inApp(page) && (await page.evaluate(() => location.hash)) === '#/home', 'first Back stays on the dashboard');
  ok(await toastShown(page), 'toast "Press back again to exit" shown');
  await page.goBack(); await sleep(page, 400);
  ok(!inApp(page), 'second Back within 2 s leaves the app', page.url());
  await ctx.close();
}

step('Dashboard: slow second Back only warns again');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  await page.goBack(); await sleep(page, 2500);
  await page.goBack(); await sleep(page, 400);
  ok(inApp(page) && await toastShown(page), 'after the 2 s window, Back warns again instead of exiting');
  await page.goBack(); await sleep(page, 400);
  ok(!inApp(page), '…and the next quick Back exits');
  await ctx.close();
}

step('No dead Back presses after using the bottom tabs');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  await page.click('.v-dashboard [data-action="nav-rooms"]'); await page.waitForFunction(() => location.hash === '#/rooms');
  await page.goBack(); await page.waitForFunction(() => location.hash === '#/home'); await sleep(page, 300);
  ok(!(await toastShown(page)) && inApp(page), 'Back from Rooms goes to Home (no exit warning yet)');
  await page.click('.v-dashboard [data-action="nav-rooms"]'); await page.waitForFunction(() => location.hash === '#/rooms');
  await page.click('.v-dashboard [data-action="nav-home"]'); await page.waitForFunction(() => location.hash === '#/home'); await sleep(page, 400);
  await page.goBack(); await sleep(page, 400);
  ok(inApp(page) && await toastShown(page), 'after Rooms → Home tab, ONE Back reaches the exit warning (no duplicate Home entries)');
  await ctx.close();
}

step('Controller → Back → Home, then exit still works');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  await page.click('[data-ref="deviceGrid"] .device-card .d-name'); await page.waitForFunction(() => location.hash.startsWith('#/device/'));
  await sleep(page, 400);
  await page.goBack(); await page.waitForFunction(() => location.hash === '#/home'); await sleep(page, 400);
  ok(!(await toastShown(page)), 'Back from the controller returns Home without the exit warning');
  await page.goBack(); await sleep(page, 400);
  ok(inApp(page) && await toastShown(page), 'next Back warns');
  await ctx.close();
}

step('Logout: Back from login leaves the app (no loop into stale dashboard entries)');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  await page.click('.v-dashboard [data-action="rooms-nope"], .v-dashboard [data-action="nav-rooms"]'); await page.waitForFunction(() => location.hash === '#/rooms');
  await page.click('.v-dashboard [data-action="nav-more"]'); await page.click('.v-dashboard [data-action="logout"]');
  await page.waitForSelector('.confirm-overlay.visible'); await page.click('.confirm-ok');
  await page.waitForFunction(() => location.hash === '#/login', null, { timeout: 5000 }); await sleep(page, 500);
  ok(await page.evaluate(() => history.state.idx) === 0, 'login is now the only entry (idx 0)');
  await page.goBack(); await sleep(page, 400);
  ok(!inApp(page), 'one Back on the login screen leaves the app', page.url());
  await ctx.close();
}

step('Sheets still take priority over the exit warning');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  await page.click('.v-dashboard [data-action="nav-more"]'); await page.waitForSelector('.v-dashboard [data-sheet="settings"].show');
  await page.goBack(); await sleep(page, 400);
  ok(await page.locator('.v-dashboard [data-sheet="settings"].show').count() === 0 && !(await toastShown(page)), 'Back closes the sheet, no exit warning');
  await ctx.close();
}

step('Remembered session cold start: guard arms after the first tap');
{
  const ctx = await newCtx(); const page = await ctx.newPage(); await login(page);
  await page.evaluate(() => { localStorage.setItem('rememberMe', 'true'); localStorage.setItem('remembered_user', sessionStorage.getItem('current_user')); });
  const p2 = await ctx.newPage(); await p2.goto(BASE); await p2.waitForSelector('.v-dashboard.is-active'); await sleep(p2, 600);
  ok(await p2.evaluate(() => location.hash) === '#/home', 'cold start with Remember Me opens the dashboard directly');
  await p2.mouse.click(200, 400); await sleep(p2, 400);          // first interaction
  ok(await p2.evaluate(() => history.state.idx) === 1, 'after the first tap the exit guard is in place');
  await p2.goBack(); await sleep(p2, 400);
  ok(inApp(p2) && await toastShown(p2), 'Back then warns before exiting');
  await ctx.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
