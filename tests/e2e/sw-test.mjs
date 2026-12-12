import { chromium, devices } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:8123/';
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(`${c ? '  ✔' : '  ✘ FAIL'} ${n}${!c && x ? ' → ' + x : ''}`); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'] });          // service workers ENABLED, real mqtt.js
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(BASE);
await page.waitForSelector('.v-landing.is-active');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(() => navigator.serviceWorker.controller || true);
await page.reload();                                                       // now controlled by the SW
await page.waitForSelector('.v-landing.is-active');
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls the page');
const cacheInfo = await page.evaluate(async () => {
  const names = await caches.keys(); const out = {};
  for (const n of names) out[n] = (await (await caches.open(n)).keys()).length; return out;
});
console.log('  caches:', JSON.stringify(cacheInfo));
ok(Object.keys(cacheInfo).some(n => n.startsWith('aadaconnect-shell-') && cacheInfo[n] > 50), 'app shell precached (install did not fail on a 404)');
const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
ok(manifest.start_url === './' && manifest.display === 'standalone', 'manifest: standalone, start_url ./');

await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('.v-landing.is-active', { timeout: 6000 });
ok(true, 'OFFLINE hard reload still launches the app');
await page.click('.v-landing [data-ref="cta"]');
await page.waitForSelector('.v-login.is-active');
const fontOk = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px Inter') && [...document.fonts].some(f => f.family.includes('Font Awesome') ); });
ok(fontOk, 'fonts (Inter + Font Awesome) available offline');
const iconRendered = await page.evaluate(() => getComputedStyle(document.querySelector('.fa-solid'), '::before').content !== 'none');
ok(iconRendered, 'icon font rules applied offline');
await ctx.setOffline(false);
console.log('page errors:', errors.length ? errors.join('|') : '(none)');
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
