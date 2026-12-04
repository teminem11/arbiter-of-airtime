# Arbiter of Airtime (Арбитр эфира)

Arbiter of Airtime is a browser-based debate moderation prototype. It combines remote voice/video communication with a transparent speaking-time protocol: interruptions and unequal use of shared airtime create a signed balance, which can grant compensatory speaking time. The purpose is to make access to the floor explicit and auditable while leaving the discussion itself to its participants.

The original author of the idea and fair discussion protocol is **Leonid V. Postnov**. Copyright (C) 2026 Leonid V. Postnov.

This project is a structural refactor of `arbiter-online-v10.html`. The Russian interface, mathematical engine, labels, styles, storage keys, PeerJS version and transport messages have been retained. It remains a prototype; the refactor does not establish production readiness.

## Features

- PeerJS/WebRTC voice and video for two speakers.
- A moderator who is also Speaker 1, or an independent moderator with two remote speakers.
- Configurable paired speaking blocks, interruption fees and optional equal-access periods K.
- Automatic microphone restrictions, local mute, camera controls and adaptive voice activity detection.
- Signed AccFee balances, threshold-triggered T.add and final speaking time.
- The speaker's “Prevent interruptions” control with Z.t countdown and Z.fee accounting.
- Host-authoritative state and calculation-log synchronization, heartbeat watchdogs and reconnection attempts.
- Invitation links, copy/share controls and best-effort screen wake lock.

## Run locally

Install Node.js 22 or newer, then run in this directory:

```sh
npm ci
npm start
```

Open **http://localhost:8080**. On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`. No build step, application backend or runtime npm dependencies are needed. The development server binds to this computer only. Do not open `index.html` through `file://`: ES modules require HTTP serving.

The page still loads PeerJS 1.5.4 from jsDelivr and fonts from Google Fonts. Communication uses PeerJS's existing default signaling configuration. An internet connection and microphone permission are required for room creation/joining. Camera access is optional, with the original audio-only fallback. For testing across devices, use an HTTPS static host; a phone's `localhost` refers to the phone itself, and ordinary LAN HTTP does not provide the secure context required for media capture.

## Project structure

```text
arbiter-of-airtime/
├── index.html
├── css/style.css
├── js/
│   ├── app.js
│   ├── engine.js
│   ├── audio.js
│   ├── network.js
│   ├── ui.js
│   ├── config.js
│   ├── session.js
│   ├── wake.js
│   ├── dom.js
│   └── examples.js
├── tests/
│   ├── browser-check.test.js
│   ├── engine.test.js
│   └── preservation.test.js
├── docs/
│   ├── algorithm.md
│   ├── verification.md
│   ├── known-issues.md
│   └── source-map.json
├── original/arbiter-online-v10.html
├── tools/
│   ├── serve.js
│   ├── check.js
│   ├── browser-check.js
│   └── refactor.js
├── package.json
├── package-lock.json
├── .gitignore
├── LICENSE
└── COPYING
```

| Module | Responsibility |
| --- | --- |
| `app.js` | Creates the session and module instances; owns the 50 ms orchestration loop, phase controls and lock requests. |
| `engine.js` | Browser-independent debate queue, speaking accounting, interruption and Z fees, compensation, final phases and calculation log. Original engine code is preserved verbatim. |
| `audio.js` | Audio context, notification tones/vibration, microphone/camera capture, voice detection and media controls. |
| `network.js` | Host/guest PeerJS connections, speaker slots, invitations, transport messages, retry logic and disconnection handling. |
| `ui.js` | Tabs, video tiles, phase descriptions, host snapshots, banners, clocks, plan, balances and log rendering. |
| `config.js` | Settings form rendering, original input normalization, localStorage persistence and apply/reset actions. |
| `session.js` | Initial session configuration, role parsing and explicit mutable state shared by module instances. |
| `wake.js` | Connection watchdog, visibility recovery and screen wake lock. |
| `dom.js` | Shared DOM lookup helper. |
| `examples.js` | Original default configuration and calculation example. |

Module factories receive the session and explicit service dependencies. `app.js` wires those service objects before user interaction and timer callbacks begin. This avoids circular module imports while retaining the original callback behavior. Private variables remain in their owning module closures. `docs/source-map.json` records the original function inventory, shared bindings and extraction ranges.

The technologies are vanilla JavaScript ES modules, HTML/CSS, Web Audio, browser media APIs, PeerJS/WebRTC and browser storage. Acorn, eslint-scope and Playwright are development-only dependencies.

## Checks

```sh
npm ci
npm run check
npm test
npx playwright install chromium
npm run test:browser
```

Only `test:browser` requires the browser download. It uses headless Chromium managed by the pinned Playwright version, not system Microsoft Edge. If you set `PLAYWRIGHT_BROWSERS_PATH`, use the same value to install and run. The browser check exits with code `2` and prints the install command if the managed Chromium executable is missing.

The automated engine tests compare full engine state and log against the original source, including the original calculation example and 100 deterministic generated traces. Browser checks compare original/refactored lobby and settings screenshots at desktop/mobile viewport sizes, exercise settings controls and load both invitation roles. External fonts and the PeerJS CDN script are intercepted during this browser check. **These checks do not test real WebRTC or real mobile hardware.** See [verification](docs/verification.md), [algorithm](docs/algorithm.md) and [known issues](docs/known-issues.md).

## Contributing

Keep changes focused, explain observable behavior, and run the checks above. For protocol changes, discuss the mathematical meaning explicitly and add independently justified examples; do not fold algorithm changes into structural refactoring. Report suspected existing bugs separately. Preserve the Russian interface and attribution unless an intentional change is agreed. Test communication changes with two devices in combined moderator mode and three devices in independent moderator mode, including connection loss and recovery.

`original/` is an immutable comparison fixture. `tools/refactor.js` records the mechanical extraction used here; it is an audit tool, not a build step. Running it again overwrites extracted application files, so do not run it after making development changes.

## Publish on GitHub

Create an empty repository on GitHub, then run from this directory:

```sh
git init
git add .
git commit -m "Refactor Arbiter of Airtime v10 into ES modules"
git branch -M main
git remote add origin https://github.com/YOUR-ACCOUNT/arbiter-of-airtime.git
git push -u origin main
```

For a runnable HTTPS site, enable GitHub Pages under **Settings → Pages**, deploying from `main` and `/ (root)`. The app is static and uses relative module/style paths. Keep the original source fixture, author notice, LICENSE and COPYING in published source distributions. The commands are instructions only; this refactor has not created a remote repository or published the site.

## License and authorship

The original notice specifies GNU GPL version 3 with an additional attribution-preservation term under section 7(b). All copies and modified versions must preserve **Leonid V. Postnov** in source and the visible About notice. The existing visible footer and original source notice remain unchanged. [LICENSE](LICENSE) reproduces that notice; [COPYING](COPYING) contains the GNU GPL v3 text. This refactor introduces no new licensing terms.
