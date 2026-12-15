# Refactor verification

Source: the newer `arbiter-online-v10.html` copy found in Telegram Downloads, selected after the user accepted either located version. An unchanged comparison fixture is included in `original/`.

SHA-256: `44f11422db1d6ccd4c7c0f89977cf4b6b98b376d86868bb45addc863250194ce`.

## Original refactor results (historical)

- **16 automated tests passed** with Node.js 22.14.0. Coverage includes verbatim engine preservation, unchanged HTML/CSS, the original calculation example, both penalty signs, Int=0/1, blocked speech, K, Lim.fee, partial compensation, final time, Z countdown/fees and phase boundaries.
- The original example produced the identical complete queue, log and engine state, ending with A = −60 seconds after Speaker 1's final minute.
- **100 deterministic generated scenarios** compared the refactored engine against the original engine after each tick, lock action and early finish, including queues, phase state, balances and logs.
- **10 application modules passed** parsing, relative import existence and unresolved-reference checks.
- The Node development HTTP server served the original fixture, new index, CSS and ES modules successfully during browser checks.
- Headless Microsoft Edge loaded the app at **1280×900 and 390×844**. Original and refactored lobby/settings screenshots were byte-identical for each viewport. Checks exercised adding/removing pairs, applying settings and loading both guest-role invitation routes. No page JavaScript errors were reported.
- The visible author footer, source copyright notice, original license terms, CSS and HTML content were retained. The GPL v3 text was downloaded from GNU to COPYING.

## Scope and limits

Browser comparisons intentionally intercept Google Fonts and the PeerJS CDN. They use fallback fonts and do not validate the availability of those services. A mobile viewport is not a physical mobile-device test. The browser check does not create/join a real room, exercise media capture, connect participants or verify reconnection.

**Real WebRTC communication has not been tested.** Both moderator modes, live voice activity, automatic muting, video delivery, Z requests over transport, message synchronization, network recovery and mobile lifecycle behavior need the real-device matrix described in `known-issues.md`. Their original code paths were retained, but retained source is not evidence of successful end-to-end communication.

## Reproduce the checks

From the repository root, using Node.js **24.23.0**, the version pinned in GitHub Actions:

```sh
node --test tests/provenance.test.js tests/preservation.test.js
npm ci --ignore-scripts
npm run check
npm test
npx --no-install playwright install chromium
npm run test:browser
```

GitHub Actions runs these checks on pull requests targeting `main` and on pushes to `main`. The provenance tests compare `original/`, `LICENSE`, and `COPYING` against SHA-256 digests taken from the repository's original import commit `b95a931e66c9b58f286d6031764b8daeec4dfb37`, not calculated from the proposed changes. The fixture digest agrees with the historical value above, and `COPYING` agrees with [GNU's GPL v3 text](https://ftp.gnu.org/gnu/Licenses/gpl-3.0.txt). The check also compares the app's creator and copyright footer against the verified original; the browser smoke confirms both notices are visible at the two test viewport sizes.

`npm run check` checks application module syntax, imports and references. `npm test` covers source preservation, engine behavior and the runner's missing-browser diagnostic; it does not require the Chromium download. The browser runtime check uses the Chromium revision selected by the pinned Playwright version. It still compares the original and refactored app in the same browser and writes screenshots to ignored `test-results/`. The historical Edge run above is not a prerequisite or a cross-browser pixel baseline.

Install Chromium on a [Playwright-supported host](https://playwright.dev/docs/intro#system-requirements) with its required system libraries already available. If you override `PLAYWRIGHT_BROWSERS_PATH`, use the same value for installation and the smoke run. Exit code `2` means the managed Chromium executable is missing; the runner prints the install command instead of running the scenarios. Other launch errors and scenario failures remain test failures.
