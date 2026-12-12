import { chromium, devices } from 'playwright';
import http from 'node:http';
import { cpSync, rmSync, readFileSync, appendFileSync, mkdtempSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(fileURLToPath(import.meta.url), '..', '..', '..');
const SITE = mkdtempSync(join(tmpdir(), 'aada-site-'));
cpSync(REPO, SITE, { recursive: true, filter: (s) => !/node_modules|\.git(\/|$)/.test(s) });
execSync('node scripts/build-sw.mjs', { cwd: SITE, stdio: 'ignore' });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const file = join(SITE, normalize(p));
  try { const data = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); res.end(data); }
  catch { res.writeHead(404); res.end('nf'); }
}).listen(8131);
const BASE = 'http://localhost:8131/';

let pass = 0, fail = 0;
const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(`${c ? '  ✔' : '  ✘ FAIL'} ${n}${!c && x ? ' → ' + x : ''}`); };
const buildOf = () => /BUILD_ID = '(\w+)'/.exec(readFileSync(join(SITE, 'js/core/version.js'), 'utf8'))[1];

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const sleep = (ms) => page.waitForTimeout(ms);
const row = (n) => page.locator(`.v-dashboard [data-ref="${n}"]`).innerText();

console.log('\n▶ Install v1 and sign in');
const build1 = buildOf();
await page.goto(BASE); await page.waitForSelector('.v-landing.is-active');
await page.evaluate(() => navigator.serviceWorker.ready); await sleep(600); await page.reload();
await page.click('.v-landing [data-ref="cta"]'); await page.fill('#login-email', 'u@u.io'); await page.fill('#login-password', 'pw');
await page.click('.v-login [data-ref="submit"]');
await page.waitForFunction(() => location.hash === '#/home', null, { timeout: 7000 }); await sleep(600);
await page.click('.v-dashboard [data-action="nav-more"]');
await page.waitForSelector('.v-dashboard [data-sheet="settings"].show');
ok(/Check for Updates/.test(await row('updateTitle')), 'Settings shows "Check for Updates"');
ok((await row('updateSub')).includes(build1.slice(0, 6)) && (await row('updateSub')).includes('2.0.0'), 'shows running version + build', await row('updateSub'));

console.log('\n▶ Check when already latest');
await page.locator('.v-dashboard [data-action="update-action"]').click();
await page.waitForFunction(() => /up to date/i.test(document.querySelector('.v-dashboard [data-ref="updateTitle"]').textContent), null, { timeout: 8000 });
ok(true, 'reports "You\'re up to date"');
ok(await page.locator('.update-banner.show').count() === 0, 'no banner when up to date');

console.log('\n▶ Deploy a new version, then check');
appendFileSync(join(SITE, 'css/base/app.css'), '\n/* release 2 */\n');
execSync('node scripts/build-sw.mjs', { cwd: SITE, stdio: 'ignore' });
const build2 = buildOf();
ok(build1 !== build2, 'a content change produces a new build id', `${build1} vs ${build2}`);
await sleep(6500);                                                  // let the "up to date" label settle back
await page.locator('.v-dashboard [data-action="update-action"]').click();
await page.waitForFunction(() => /Update Now/.test(document.querySelector('.v-dashboard [data-ref="updateTitle"]').textContent), null, { timeout: 15000 });
ok(true, 'row turns into "Update Now"');
ok(await page.locator('.v-dashboard .nav-item.has-update').count() === 1, 'blue dot on the More tab');
ok(await page.locator('.update-banner.show').count() === 1, 'banner offered');
const stillOld = await page.evaluate(async () => (await caches.keys()).filter(k => k.includes('shell')).length);
ok(stillOld === 2, 'new version downloaded alongside the old one — nothing swapped yet', String(stillOld));

console.log('\n▶ Apply the update');
await page.locator('.v-dashboard [data-action="update-action"]').click();
await page.waitForFunction((b) => document.querySelector('.v-dashboard [data-ref="updateSub"]')?.textContent.includes(b) || false, build2.slice(0, 6), { timeout: 4000 }).catch(() => {});
await page.waitForSelector('.v-dashboard.is-active', { timeout: 10000 });
await page.waitForFunction(() => location.hash === '#/home'); await sleep(900);
await page.click('.v-dashboard [data-action="nav-more"]'); await page.waitForSelector('.v-dashboard [data-sheet="settings"].show');
ok((await row('updateSub')).includes(build2.slice(0, 6)), 'after the restart the app runs the NEW build', await row('updateSub'));
ok(/Check for Updates/.test(await row('updateTitle')), 'row is back to idle');
const caches2 = await page.evaluate(async () => (await caches.keys()).filter(k => k.includes('shell')));
ok(caches2.length === 1 && caches2[0].includes(build2), 'old version cache cleaned up', JSON.stringify(caches2));
ok(await page.evaluate(() => location.hash) === '#/home', 'still signed in, on the dashboard');

console.log('\n▶ Banner stays off the login screen');
{
  const build0 = buildOf(); void build0;
  const pg = await ctx.newPage();
  await pg.goto(BASE); await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(500);
  appendFileSync(join(SITE, 'css/base/app.css'), '\n/* pre-release */\n');
  execSync('node scripts/build-sw.mjs', { cwd: SITE, stdio: 'ignore' });
  await pg.reload(); await pg.waitForSelector('.v-login.is-active');
  await pg.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await pg.waitForTimeout(2500);
  ok(await pg.locator('.update-banner.show').count() === 0, 'no banner on the login screen even though an update is waiting');
  await pg.close();
}
console.log('\npage errors:', errors.length ? errors.join('\n') : '(none)');
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); server.close(); rmSync(SITE, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
