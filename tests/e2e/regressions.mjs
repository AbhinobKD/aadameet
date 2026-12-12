import { chromium, devices } from 'playwright';
import { readFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123/';
const FAKE = readFileSync(new URL('./fake-mqtt.js', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(`${c ? '  ✔' : '  ✘ FAIL'} ${n}${!c && x ? ' → ' + x : ''}`); };

const browser = await chromium.launch();
// short viewport so the device list needs scrolling
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 520 }, serviceWorkers: 'block' });
await ctx.route('**/vendor/mqtt/mqtt.min.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
const sleep = (ms) => page.waitForTimeout(ms);

await page.goto(BASE); await page.click('.v-landing [data-ref="cta"]');
await page.fill('#login-email', 'r@x.io'); await page.fill('#login-password', 'pw');
await page.click('.v-login [data-ref="submit"]');
await page.waitForFunction(() => location.hash === '#/home', null, { timeout: 6000 }); await sleep(800);

console.log('\n▶ Controller must not leak into the dashboard after Back');
await page.click('[data-ref="deviceGrid"] [data-device-id="AADA-TEST0001"] .d-name');
await page.waitForFunction(() => location.hash.startsWith('#/device/')); await sleep(500);
// remember where the controller's glass buttons were
const spots = await page.evaluate(() => ['.back-btn', '.icon-btn', '.action-chip', '.ping-badge'].map(s => {
  const r = document.querySelector('.v-control ' + s).getBoundingClientRect(); return { s, x: r.x + r.width / 2, y: r.y + r.height / 2 };
}));
await page.click('.v-control [data-action="back"]');
await page.waitForFunction(() => location.hash === '#/home'); await sleep(600);

const inactive = await page.evaluate(() => [...document.querySelectorAll('.view:not(.is-active)')].map(v => getComputedStyle(v).display));
ok(inactive.length >= 1 && inactive.every(d => d === 'none'), 'every inactive view is display:none', JSON.stringify(inactive));
const leaked = await page.evaluate((spots) => spots.filter(p => document.elementsFromPoint(p.x, p.y).some(e => e.closest('.v-control'))).map(p => p.s), spots);
ok(leaked.length === 0, 'no controller element is present at the old button positions', leaked.join(','));
const rendered = await page.evaluate(() => [...document.querySelectorAll('.v-control .back-btn, .v-control .icon-btn, .v-control .action-chip, .v-control .ping-badge')].filter(e => e.getClientRects().length).length);
ok(rendered === 0, 'controller buttons have no rendered boxes while hidden', String(rendered));

console.log('\n▶ Dashboard scroll position survives the round trip');
await page.evaluate(() => localStorage.setItem('deviceLayout', 'list'));
await page.reload(); await page.waitForSelector('.v-dashboard.is-active'); await sleep(800);
const max = await page.evaluate(() => { const s = document.querySelector('.v-dashboard [data-ref="screen"]'); return s.scrollHeight - s.clientHeight; });
ok(max > 40, 'dashboard is scrollable in this viewport', String(max));
await page.evaluate(() => { document.querySelector('.v-dashboard [data-ref="screen"]').scrollTop = 80; }); await sleep(150);
const before = await page.evaluate(() => document.querySelector('.v-dashboard [data-ref="screen"]').scrollTop);
await page.evaluate(() => location.hash = '#/device/AADA-TEST0001'); await sleep(600);
await page.click('.v-control [data-action="back"]');
await page.waitForFunction(() => location.hash === '#/home'); await sleep(600);
const after = await page.evaluate(() => document.querySelector('.v-dashboard [data-ref="screen"]').scrollTop);
ok(Math.abs(after - before) <= 1 && before > 0, `scroll offset restored (${before} → ${after})`);

console.log('\n▶ Rapid back/forward between screens never leaves two screens visible');
for (let i = 0; i < 6; i++) {
  await page.evaluate(() => location.hash = '#/device/AADA-TEST0001'); await sleep(60);
  await page.goBack(); await sleep(60);
}
await sleep(700);
const active = await page.evaluate(() => [...document.querySelectorAll('.view')].filter(v => getComputedStyle(v).display !== 'none').map(v => v.className.match(/v-\w+/)[0]));
ok(active.length === 1, 'exactly one screen is displayed after rapid navigation', JSON.stringify(active));

console.log('\npage errors:', errors.length ? errors.join('\n') : '(none)');
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
