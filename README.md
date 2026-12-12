# AADAconnect

Smart-plug control PWA — dashboard, rooms, per-device controller and Wi-Fi provisioning in **one single-page app**.
Plain HTML/CSS/ES-modules, **no build step, no bundler** — what's in the repo is what's served (GitHub Pages friendly).

```
index.html            the only page
manifest.webmanifest  PWA manifest
sw.js                 service worker (precache list is generated — see "Releasing")
css/
  base/               fonts, reset, design tokens, app shell (views, transitions, safe-areas)
  components/         shared UI: confirm dialog, toasts
  views/              one stylesheet group per screen, every rule scoped under .v-<view>
js/
  app.js              boot, route table, guards, session ↔ data wiring
  core/               framework-free building blocks (see below)
  ui/                 reusable UI: bottom sheets, confirm dialog
  views/              landing/ login/ dashboard/ control/ wifi/   (one folder per screen)
vendor/               pinned third-party files (mqtt.js, Font Awesome, Inter) — self-hosted
assets/               images
scripts/build-sw.mjs  regenerates the service-worker precache list
tests/e2e/            Playwright suites + a fake MQTT broker
```

## How navigation works (why Back behaves like a native app)

Everything is a **hash route** on the real browser history: `#/home`, `#/rooms`, `#/rooms/<roomId>`, `#/device/<deviceId>`, `#/setup`, `#/login`, `#/welcome`.

* Opening a device pushes `#/device/<id>`. The dashboard **stays mounted** underneath (hidden, scroll position kept), so
  **Back returns to exactly where you came from** — Home → controller → Home, or Room → controller → the same Room.
* Bottom sheets, popovers and dialogs are *layers* (`core/navigation.js`): opening one pushes a history entry, so the
  Android Back gesture closes the sheet first instead of leaving the screen.
* Cold start / deep link with no history: Back falls back to `#/home`.
* **Exiting the app.** Welcome and Login *replace* each other (never stack), so one Back on them leaves the app. On the
  dashboard root the first Back shows "Press back again to exit" and a second Back within 2 s leaves — done with one guard
  history entry above the root (`armExitGuard` in `core/navigation.js`). Chrome skips history entries a page adds before the
  user has touched it, so on a cold start the guard is armed on the first tap. Logout uses `resetToRoot('/login')` so Back
  from the login screen exits instead of walking through stale dashboard entries. The Home tab uses `popTo('/home')` (steps
  back to the existing Home entry) so tab switching never creates "dead" Back presses.
* Auth guard lives in one place (`app.js → onRoute`). After login the dashboard is the root (login is *replaced*, never in the back stack).

Add a screen: create `js/views/<name>/index.js` exporting `create<Name>View()` → `{ el, level, onShow(params), onHide() }`,
register it in `app.js` (factory + a `ROUTES` entry). `level 1` screens slide in over the dashboard; `level 0` screens cross-fade.

## Core modules (`js/core`)

| module | responsibility |
|---|---|
| `config.js` | broker URL/credentials, timings, provisioning endpoint, asset paths — **all environment-specific values** |
| `storage.js` | safe `localStorage`/`sessionStorage` wrappers + every storage key (names unchanged from v1) |
| `auth.js` | SHA-256 (WebCrypto) account model, session, Remember Me |
| `navigation.js` | history-backed router + layers (sheets/dialogs) |
| `view-manager.js` | mounts views once, keeps them alive, animates between them |
| `mqtt-service.js` | **one** shared broker connection, auto-reconnect, background/foreground recovery |
| `device-service.js` | device list, online/power state, commands with acknowledgement timeout, removal |
| `rooms-store.js` | rooms, device→room assignment, custom names |
| `theme.js` `haptics.js` `toast.js` `dom.js` `emitter.js` | small shared utilities |

Data flows one way: **MQTT → `device-service` (state) → events → views repaint**. Views never build topics or touch MQTT.

## Develop

```bash
npm install
npm run serve        # http://localhost:8080  (any static server works — service workers need localhost or https)
npm run lint
npx playwright install chromium && npm test     # end-to-end, against a fake broker with 2 simulated plugs
```
`?mqttdebug` on the URL logs every MQTT message to the console.

## Releasing & updating the installed app

**Publishing (GitHub Pages, one-time setup):** repo → *Settings → Pages → Build and deployment → Source: **GitHub Actions***.
After that every push to `main` runs `.github/workflows/deploy.yml`, which stamps a new build id and publishes the site.
(If you instead deploy from a branch, run `npm run build` and commit before each release.)

**Cutting a release**
```bash
npm version patch --no-git-tag-version   # 2.0.0 → 2.0.1 (the human-readable number shown in Settings)
git commit -am "Release 2.0.1" && git push
```
The build id (a hash of every shipped file) changes on *every* push even if you forget to bump the version, so users always get updates.

**What users see:** the app checks for a new version on launch, when it returns to the foreground, every 30 min, and on demand
(*Settings → Check for Updates*). A downloaded update waits; a small dismissible "A new version is ready" pill and a blue dot on
**More** appear, and *Settings → Update Now* installs it (the app restarts once). A new version never swaps in mid-use.

## Hardening checklist (please read)

1. **MQTT credentials are public.** `js/core/config.js` ships to every browser. Restrict that broker user with per-topic ACLs
   (publish/subscribe only under `smartplug/#` and `aada/ping`), disable anonymous access, and rotate the password that was in the original repo history.
2. **Wi-Fi provisioning vs HTTPS.** Browsers block an `https://` page from calling the plug's `http://192.168.4.1/prov`
   ("mixed content"). If the app is hosted on HTTPS (e.g. GitHub Pages) this step can only work where the user allows
   "Insecure content" for the site. Robust fixes need a firmware decision: serve the provisioning form from the plug itself and
   deep-link to it, or use BLE/Web-Bluetooth provisioning.
3. Icons: `assets/logos/` must contain the 192/512 px PNGs referenced by the manifest (they were not in the uploaded zip).
   For a clean Android launcher icon add a *maskable* icon with safe-zone padding.
