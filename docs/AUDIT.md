# v1 → v2 audit: what was wrong and what changed

## Architecture
| v1 | v2 |
|---|---|
| 5 HTML pages (`index/login/dashboard/control/wifi_setup`) joined by `location.href` | one `index.html`, hash routes on real history |
| Back from the controller **reloaded** `dashboard.html` → lost tab, room, scroll, search | views stay mounted; Back restores the exact place |
| Android Back inside a page jumped between *pages*; sheets/popovers ignored Back | sheets/popovers are history layers: Back closes them first |
| a new MQTT connection per page (every navigation = disconnect + reconnect + re-poll) | one shared connection for the whole session |
| 32 global-scope JS files, load order by `<script>` tags, 92 inline `on…=` handlers | ES modules, explicit imports, event delegation (`data-action`) |
| 4 copies of the design tokens, 52 colliding class names across pages | one token file; every view's CSS scoped under `.v-<view>` |
| duplicated state/helpers in dashboard + controller (rooms, names, haptics, toast, MQTT parsing) | single stores/services |
| dead code (detail screen, personalize sheet, manage-rooms sheet, unused Phosphor icons, …) | removed |

## Bugs fixed
1. **`.hero-glow` CSS was broken** (selector line missing → parse error, glow never rendered). Restored.
2. **Remember Me**: "Clear Saved Account" did not clear the remembered session, so a cleared account could still auto-log-in. Fixed.
3. **Controller declared a device offline** 5 s after a command if the ack was slow. Now: revert, toast "No response", re-poll for the truth.
4. Controller/dashboard disagreed on state (separate copies). Now one store → both always agree.
5. Haptics default differed between pages (controller OFF, settings UI showed ON). Unified (ON).
6. User-controlled text (device names, display name) was injected via `innerHTML` → XSS. All output escaped.
7. Timer wheel: scroll listeners re-attached on every rebuild (leak/duplicate haptics). Attached once.
8. `alert()/confirm()/prompt()` replaced by in-app dialogs/toasts (they block the UI thread and look foreign in a PWA).
9. Device-ID generation used `Math.random().substr` (can return <8 chars, weak). Now `crypto.getRandomValues`.
10. Mixed pull-to-refresh/rubber-band, double-tap zoom delay, text selection on long-press, `100vh` under the Android URL bar
    (now `100%` of a fixed container), missing safe-area insets, `user-scalable=no` (accessibility) — addressed.
11. A race in the new layer system found by testing (stale close-timer closing a newer sheet) was fixed before release.

## Reliability
* **Offline**: v1 loaded Font Awesome, Inter, CryptoJS and *unpinned* `mqtt@latest` from CDNs that the service worker never cached → blank icons / dead app offline or when `latest` changes. All now vendored + pinned + precached.
* **App resume**: Android freezes WebSockets in the background. On foreground the app verifies/rebuilds the connection and re-polls devices.
* **Safe updates**: precache list/version generated from file contents (by CI on every deploy); update applied only on user tap (no mixed old/new files); in-app *Check for Updates*.
* Account hashing uses WebCrypto; output is byte-identical to the old CryptoJS (verified) so existing accounts, topics and paired devices keep working. Storage keys are unchanged.

## Behaviour notes / decisions to confirm
* Returning users with a saved account skip the welcome screen and go to login; signed-in users go straight to the dashboard.
* Timer / Schedule / Automation are still UI-only ("Upcoming") exactly as in v1 — nothing is sent to the device.
* Controller "ping" still measures local publish time (as v1). A true round-trip needs a broker-side echo topic.
* Missing from the uploaded zip (404s, handled gracefully): `assets/logos/*`, `assets/docs/manual.html`, `dashboard_alert.png`,
  `all_rooms_light|dark.png` (falls back to `all_rooms.png`), most `*_dark.png` room backgrounds.
