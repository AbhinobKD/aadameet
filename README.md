# AADAmeet · Discussion Lab

A private, installable web app for small groups: group and private chat, file sharing, a temporary secure vault and live video streaming between devices on the same Wi-Fi. It runs entirely in the browser, needs no build step and is hosted as a static site on GitHub Pages.

> **At a glance**
> Chat and signalling go through an MQTT broker (HiveMQ Cloud). Video never does: it travels directly from device to device over WebRTC.

---

## Table of contents

- [Features](#features)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Using live streaming](#using-live-streaming)
- [Privacy and security](#privacy-and-security)
- [Browser support](#browser-support)
- [Troubleshooting](#troubleshooting)
- [Ideas for later](#ideas-for-later)
- [Contributing](#contributing)
- [License](#license)

---

## Features

**Chat**
- A shared **Discussion Lab** (group chat) and **private messages** between two people, chosen after login.
- Replies, reactions, editing and deleting, @mentions and pinned messages in the group.
- Online presence, typing indicators, unread counter and optional alerts with a notification sound.
- Code snippets with a live preview for HTML, CSS and JavaScript.
- Light and dark themes.

**Files**
- Files up to **64 MB** are split into encrypted pieces and held by the broker for a limited time, so the receiver can pick them up later.
- Larger files, up to **4 GB**, are sent **directly between the two devices**. Nothing is stored anywhere, and both people must be online.
- Transfers resume by asking for the missing pieces only.

**Secure vault**
- A temporary locker for sensitive files. Each file is zipped and encrypted with a key derived from the uploader's password (PBKDF2-SHA256, 600,000 rounds, AES-GCM).
- Items expire on their own.
- Files can be hidden from every list and opened only with a random access code plus the password.
- A standard AES-256 `.zip` can be exported for use in other apps.

**Live video streaming (same Wi-Fi)**
- Share a video from your device; others watch it in their browser while it plays, with seeking.
- Direct peer-to-peer connection only. No relay server and no video through the MQTT broker.
- Buffer-first playback (starts after a few seconds are buffered, then rebuilds a safety buffer after a stall).
- Viewers also share the blocks they already hold with each other, which takes load off the host.
- Blocks kept on the device are reused if you close and reopen the same stream.

**Installable app (PWA)**
- Add it to the home screen or desktop, open it in its own window, and start it without a connection (chat itself still needs the network).

---

## How it works

```mermaid
flowchart LR
    A[Device A<br/>browser] -- chat, files up to 64 MB,<br/>signalling --> B[(HiveMQ Cloud<br/>MQTT over WebSocket)]
    C[Device B<br/>browser] -- chat, files up to 64 MB,<br/>signalling --> B
    A <== "video blocks and large files<br/>(WebRTC, direct)" ==> C
```

| Part | Role |
| --- | --- |
| **MQTT broker** | Delivers chat, presence, small files and the tiny messages two devices need to find each other. |
| **WebRTC data channels** | Carry streamed video and files above 64 MB straight between devices. |
| **Service worker** (`sw.js`) | Makes the app installable and able to start offline, and answers the video player's range requests for streaming. |
| **Web Crypto** | Encrypts messages, file pieces and vault items in the browser before they leave the device. |

### Streaming in more detail

The host serves the original file in 512 KiB blocks. A viewer's `<video>` element requests byte ranges as normal; the service worker turns each range request into a request to the page, which fetches the blocks from the host (or from other viewers), checks them against the host's SHA-256 hashes and hands them to the player. Because the original file is served as is, there is no re-encoding, seeking works, and no file size limit applies other than the device's storage.

---

## Project structure

```
index.html              Page markup only
manifest.webmanifest    PWA details: name, colours, icons
sw.js                   The single service worker: offline app + stream helper
css/styles.css          All styles
js/app.js               The application (chat, files, vault, streaming, player)
js/stream-sw.js         Video range-request helper, loaded by sw.js
js/register-sw.js       Registers sw.js when the page loads
icons/                  favicon.svg, 192 and 512 px icons, maskable icon, Apple touch icon
.nojekyll               Tells GitHub Pages to serve files as they are
README.md               This file
```

There is no bundler, package manager or build step. What is in the repository is what gets served.

---

## Getting started

### Use the hosted site

Open the GitHub Pages address of the repository, sign in and choose a chat type. On a phone or desktop Chrome, use the browser menu to **Install app** or **Add to Home screen**.

### Run it locally

Service workers need a secure context, which `localhost` counts as.

```bash
git clone https://github.com/<username>/<repository>.git
cd <repository>
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.

### Deploy your own copy

1. Fork or copy this repository.
2. Create an MQTT broker that supports **MQTT 5**, **retained messages** and **secure WebSockets**. HiveMQ Cloud's free tier works.
3. Create a username and password on the broker for your group.
4. Put your broker's WebSocket address in `CFG.broker` in `js/app.js` (see [Configuration](#configuration)).
5. In the repository, go to **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
6. Open the published address. GitHub Pages provides HTTPS, which installing and streaming require.

### Updating

Commit and push. App files are fetched from the network first, so people receive the new version the next time they open the app; the cached copy is used only when offline.

Change `VERSION` in `sw.js` only when you **add, rename or delete** a file listed in `PRECACHE`.

---

## Configuration

Settings live in the `CFG` object at the top of `js/app.js`.

| Key | Meaning |
| --- | --- |
| `broker` | Secure WebSocket address of your MQTT broker. |
| `fmax` | Largest file the broker stores (64 MB). Larger files go directly between devices. |
| `pmax` | Largest direct file transfer (4 GB). |
| `fchunk`, `slots` | Piece size and number of broker topics used to hold stored files. |
| `vmax`, `vfiles` | Largest vault file and number of files per owner. |
| `ice`, `stun` | WebRTC servers. `ice` is empty on purpose, so streaming uses local-network addresses only. |
| `turn`, `turnApi` | Optional relay (TURN) servers. Empty by default; used only by features that need to cross networks. |

**Debug switches** (set in the browser console, for example `localStorage.stun = 1`, then reload):

| Switch | Effect |
| --- | --- |
| `stun` | Adds STUN servers back for streaming. |
| `relay` | Forces file transfers through a relay, to test a TURN server. |

---

## Using live streaming

**Hosting a stream**
1. Open the chat you want to stream to and tap the **stream** button in the header.
2. Choose a video. In the group, pick whether anyone can join or you approve each person.
3. Keep the page open while people watch. Use **Allow** or **Deny** on join requests, **Remove** to drop a viewer, **Watch here** to play your own copy, and **Stop sharing** to end it.

**Watching**
1. Open the stream from the member list or the notification.
2. Wait for **Buffering…**; playback starts by itself. Tapping play skips the wait.
3. The label in the player shows the connection type, speed, quality and how many seconds are buffered.

**Good to know**
- Everyone must be on the **same Wi-Fi network**, not a guest network. Some routers block devices from reaching each other ("client isolation").
- Up to **16 viewers** can watch at once.
- MP4 with H.264 video and AAC audio plays on the widest range of devices.
- If devices cannot see each other, turn on **Same Wi-Fi mode** on either device (see below).

**Same Wi-Fi mode.** To protect privacy, browsers hide a device's real local address behind a random `.local` name, and some routers cannot resolve it. While a page holds microphone permission the browser shows the real address. Same Wi-Fi mode asks for that permission once, uses it only while connecting, and records nothing. Only one of the two devices needs it.

---

## Privacy and security

- **Private messages** are end-to-end encrypted between the two devices with the Web Crypto API (AES-GCM). The chat header shows when a contact's key changes so you can verify it.
- **Group chat is encrypted only when a room key is set.** Everyone enters the same optional **room key** at login; people with a different or missing key cannot read the group. Without a room key, group messages are sent as plain text to the broker, so agree on a key with your group.
- File pieces, vault items and streaming signalling are encrypted in the browser (AES-GCM) before they are sent, using the private-chat key or the room key as appropriate.
- Your password is not saved. "Remember my name and username" stores only those two on your device. The username and password you enter are your MQTT broker credentials.
- Streamed video is encrypted in transit by WebRTC and never reaches the broker.
- Vault keys come from your password, so a forgotten vault password cannot be recovered.
- The broker operator can see who is connected and when, and message sizes. They can read group messages sent without a room key, but not encrypted content.

If you find a security problem, please report it privately to the maintainer instead of opening a public issue.

---

## Browser support

| Browser | Chat and files | Streaming |
| --- | --- | --- |
| Chrome, Edge, Opera, Samsung Internet (desktop and Android) | Yes | Yes, streamed playback |
| Firefox | Yes | Yes, streamed playback |
| Safari and all iOS browsers | Yes | Yes, in a buffered mode that starts a little slower |

A recent browser with service worker, WebRTC and Web Crypto support is required, and the site must be opened over HTTPS.

---

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| "The stream helper is not responding" | Reload the page once. Make sure `sw.js` and the `js/` folder were uploaded together. |
| "Open the site at its normal address" | Use the address that ends with `/`, not a direct link to a file. |
| Stuck on "Connecting…" or "Looking for a direct path…" | Confirm both devices use the same Wi-Fi and not a guest network. Turn on **Same Wi-Fi mode**. Test with a phone hotspot to rule out router client isolation. On Windows, set the network to **Private** and allow the browser through the firewall. |
| "The host's network details never arrived" | Ask the host to refresh and share again. |
| Keeps buffering | The Wi-Fi is slower than the video's bitrate. Move closer to the router or share a smaller file. |
| "This device cannot play this format" | Ask for an MP4 with H.264 video and AAC audio. |
| Buttons show words such as `forum` instead of icons | The icon font could not load. Check the connection and reload once. |
| An old version keeps showing | Close all tabs of the app and reopen. In DevTools → Application → Service Workers, choose **Unregister**, then reload. |

---

## Ideas for later

- Several quality levels for streams (HLS) so slower devices get a lighter version of the video.
- Bundle the MQTT library with the repository so the app starts fully offline.
- Split `js/app.js` into modules (chat, files, vault, streaming) to make changes easier to review.
- An in-app install button.

---

## Contributing

1. Fork the repository and create a branch for your change.
2. Test it on at least two real devices, and for streaming on a shared Wi-Fi network.
3. Keep paths relative so the site continues to work under a repository sub-path.
4. Open a pull request that describes what changed and why.

---

## License

No license has been chosen yet. Add a `LICENSE` file (for example MIT) to state how others may use this code.
