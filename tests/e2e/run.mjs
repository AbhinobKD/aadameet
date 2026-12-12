#!/usr/bin/env node
/**
 * Starts a static server for the repo root and runs every end-to-end suite against it.
 *   npm test
 * Requires:  npm install  &&  npx playwright install chromium
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const PORT = 8123;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = join(ROOT, normalize(p));
  try {
    const data = await readFile(file);          // read first: a missing file must still be able to answer 404
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT);

let failed = 0;
for (const suite of ['journey.mjs', 'features.mjs', 'regressions.mjs', 'exit.mjs', 'update.mjs', 'sw-test.mjs']) {
  console.log(`\n════════ ${suite} ════════`);
  const code = await new Promise((resolve) => {
    spawn(process.execPath, [join(ROOT, 'tests/e2e', suite)], { stdio: 'inherit', env: { ...process.env, BASE: `http://localhost:${PORT}/` } }).on('exit', resolve);
  });
  if (code) failed++;
}
server.close();
console.log(failed ? `\n${failed} suite(s) failed` : '\nAll suites passed');
process.exit(failed ? 1 : 0);
