# AADAmeet

Discussion lab: chat, file sharing and same-Wi-Fi video streaming. A static site (no build step) that installs as a PWA.

## Structure

```
index.html              page markup only
manifest.webmanifest    install info: name, colours, icons
sw.js                   the ONE service worker: offline app + stream helper
css/styles.css          all styles
js/app.js               the app (chat, files, streaming, player)
js/stream-sw.js         video range-request helper, loaded by sw.js (not registered on its own)
js/register-sw.js       registers sw.js when the page loads
icons/                  favicon.svg, icon-192/512.png, icon-maskable-512.png, apple-touch-icon.png
.nojekyll               tells GitHub Pages to serve files as they are
```

All paths are relative, so it works at `https://<user>.github.io/<repo>/` and on a custom domain.

## Deploy

Repo -> Settings -> Pages -> Deploy from a branch -> `main` / `(root)`. Pages gives HTTPS, which service workers and installing require.

## Updating

Edit, commit, push. The service worker fetches app files from the network first, so people get the new version the next time they open the app,
and the cached copy is only used offline. **Change `VERSION` in `sw.js` only when you add, rename or delete a file listed in `PRECACHE`.**

## Notes

- Only one service worker can control a scope, which is why the stream helper is imported by `sw.js` instead of being registered separately.
  The old `aadastream-sw.js` should be deleted from the repo; browsers that registered it switch to `sw.js` on their next visit.
- Fonts and the MQTT library come from CDNs and are cached on first use. For full offline start-up, vendor `mqtt.min.js` into `js/` and
  point the `<script>` tag at it (add it to `PRECACHE`).
- Icons are generic placeholders (two chat bubbles on the app's teal). Replace the four PNGs and `favicon.svg`, keeping the same names and sizes.
  Keep the logo inside the central 80% of `icon-maskable-512.png`.
- Check installability: Chrome DevTools -> Application -> Manifest, or run Lighthouse.
