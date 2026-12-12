# AADAmeet

A private discussion lab: groups, private chats, stickers, file sharing and same-Wi-Fi video streaming.
A static site (no build step, no backend) that installs as a PWA. MQTT over WSS is the only network service it needs.

## Structure

```
index.html              page markup only
manifest.webmanifest    install info: name, colours, icons
sw.js                   the ONE service worker: offline app + stream helper
css/styles.css          design system (tokens, layout, components) + the video player rules
fonts/                  Onest, Bricolage Grotesque, JetBrains Mono, Material Icons Round (self-hosted, precached)
js/prefs.js             preferences store, applied to <html> before first paint (theme, accent, text size, motion, background)
js/haptics.js           haptic feedback (Android vibration + iPhone/iPad tap trick), switched from Settings
js/ui.js                tiny UI kit: DOM builder, back-gesture stack, pages, menus, settings controls, module registry
js/stickers.js          sticker library, validation, tray, emoji picker
js/groups.js            groups: keys, invites, roster, rekeying, group UI
js/home.js              conversation list, filters, live banners, "New" menu, chat details pages
js/settings.js          Settings page + streaming health check
js/app.js               the core: MQTT, identity keys, chat, files, vault, streaming host/viewer, player
js/stream-sw.js         video range-request helper, loaded by sw.js (not registered on its own)
js/register-sw.js       registers sw.js when the page loads
js/vendor/mqtt.min.js   MQTT.js 5.15.2 (MIT, see mqtt.LICENSE.md), vendored so start-up never depends on a CDN
icons/, .nojekyll
```

Feature modules register with `AADA.define(name, core => api)` and receive a narrow `core` object from `app.js`
(see the bottom of `app.js`). They never touch each other's internals.

## Deploy

Repo -> Settings -> Pages -> Deploy from a branch -> `main` / `(root)`. HTTPS (which Pages provides) is required for service workers,
installing, the Web Crypto API and WebRTC.

## Updating

Edit, commit, push. The service worker fetches app files network-first, so people get the new version the next time they open the app.
**Bump `VERSION` in `sw.js` whenever you add, rename or delete a file listed in `PRECACHE`** (this release did: `v2`).

## Groups

The broker is a shared pipe: anyone with the login can publish on any topic, so groups are enforced with keys, not topics.

- **Key.** Each group has a random AES-256-GCM key, numbered by epoch. Messages say which epoch sealed them.
- **Delivery.** The creator sends the key and the member list to each member on `hall/gk/<member>/<group>` as a *retained* message, encrypted with that
  pair's ECDH key (the same one private chats use). So it works for people who are offline, and it restores a cleared device. Because the roster travels
  this way, it is authenticated by the creator rather than by whoever holds the group key.
- **Adding.** The creator picks people from the list, or shares an invite link: `#join=<group>.<creator>.<token>`. The link contains **no key**.
  The joiner sends a join request to the creator over the private channel; the creator's device checks the token (7 days, 25 uses) and either adds them
  or, if "Approve link joins" is on, waits for approval. Links can be reset at any time.
- **Removing / leaving.** A new key epoch is generated and sent to everyone who stays; the removed person gets a removal notice. They keep old keys
  (so they can still read what they could already) but cannot read anything sent afterwards.
- **Topics.** `hall/g/<id>/{m, r/<slot>, ev, typ, pin}`. The last five messages are kept as retained messages per group.

Known limits (by design, no server): members share one key, so a member could *claim* to be another member inside the group. Anyone with the broker login
can overwrite a retained key slot with junk (the person then just needs the creator to re-send). Maximum 32 people per group (key changes stay cheap).
Creator is the only admin and cannot hand over ownership; they can delete the group.

## Stickers

Upload PNG, JPEG, WebP or GIF. Stills are redrawn on a canvas at up to 256 px and re-encoded (WebP, or PNG where the browser cannot encode WebP), which also
removes EXIF/GPS and any hidden data. Animated GIF/APNG/animated WebP are kept as they are, limited to 120 KB. A sticker travels inside the ordinary
encrypted message, so it is protected exactly like text. Incoming stickers are validated (base64, size, magic bytes match the declared type, SHA-256 matches
the stated id) before being stored; SVG is refused. History keeps a ~100-byte reference; the picture bytes live in IndexedDB.
Library limit: 60 stickers. Received stickers are cached (most recent 160).

## Haptics

Settings -> Alerts and feedback. Android and desktop browsers use `navigator.vibrate`. iPhone/iPad Safari has no Vibration API, so the module uses the
`<input type="checkbox" switch>` tap that Safari 17.4+ plays on a click inside a user gesture. That is a workaround, not an official API: it only works for
actions the person triggers (taps, sends), and it is skipped silently where it is unsupported. Nothing plays when the setting is off or the page is hidden.

## Streaming reliability

What was already right and kept: video never goes through MQTT (signalling only); direct WebRTC; 512 KiB hashed blocks; buffer-first playback;
peer swarm; persistent block cache; automatic retry.

What this release adds:

1. **Liveness heartbeat.** The viewer pings its host link every 3 s and the host answers. 10 s of silence marks the link dead even when no block is being
   waited for (Wi-Fi roam, phone asleep, router reset), so the player fails over immediately instead of stalling at the end of its buffer. The host drops
   viewers that were heartbeating and then went silent for 30 s, which frees their slot and lets the screen sleep again.
2. **Faster start.** The same-Wi-Fi probe and the stream-helper self-test are remembered for a minute instead of repeated on every Watch tap.
3. **Streaming check** (Settings -> Streaming): tests HTTPS, the service worker, broker round trip, WebRTC, local-address exposure, data-channel speed,
   wake lock and free storage, and says what to fix.
4. **No CDN at start-up.** MQTT.js and all fonts are served from this repo and precached.

Still true: without a TURN relay, two devices that cannot reach each other directly (client isolation on guest Wi-Fi, some corporate networks) cannot
stream to each other. The player says so instead of failing silently.

## Design notes

- One accent "seed" drives every surface (`color-mix`), so the six accents and light/dark themes stay coherent. All 184 text/background pairs
  across both themes and every accent were checked against WCAG AA (4.5:1).
- Only `transform` and `opacity` are animated. "Animations: Reduced" (or the OS setting) turns motion off.
- Text size scales everything (all sizes are `rem`). Chat backgrounds: plain, dots, grid, waves.

## Notes

- Only one service worker can control a scope, which is why the stream helper is imported by `sw.js` instead of being registered separately.
- Icons are generic placeholders. Replace the four PNGs and `favicon.svg`, keeping names and sizes. Keep the logo inside the central 80% of
  `icon-maskable-512.png`.
- Check installability: Chrome DevTools -> Application -> Manifest, or run Lighthouse.
