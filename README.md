# Darts Scorer (v2)

[![Tests](https://github.com/s-maddrellmander/darts-scorer/actions/workflows/tests.yml/badge.svg)](https://github.com/s-maddrellmander/darts-scorer/actions/workflows/tests.yml)

Mobile-first darts scoring you can host as plain static files.

## Install on a phone

1. Open the hosted setup page over HTTPS while online. Wait for **Ready for offline play**.
2. On Android, use Chrome’s menu and select **Add to Home screen** or **Install app**. On iPhone, open Safari’s Share menu, select **Add to Home Screen** and enable **Open as Web App** if offered.
3. Launch the home screen app once while online and check for **Ready for offline play** there too. Close it, enable airplane mode and reopen it to check the installation before heading out.

Start a match or choose **Resume Current Match** to continue from the last submitted turn. Matches stay in this browser or installed app on this device. Clearing site data removes saved matches and offline files. Opening a downloaded HTML file directly does not install the offline cache.

## Current features

- Two-page flow:
  - setup page for player names and starting score
  - scorer page for scoring and match play
- Two-player X01 match with legs won tracking
- Double-out checkout required to win a leg (bull counts as double)
- Two score entry styles:
  - total mode (large numeric keypad)
  - dart mode (single/double/triple selector and segment buttons)
- Compact checkout hint when a suggested route exists for the remaining score
- Bust rules applied (including leaving 1)
- Undo last turn
- Start next leg while keeping match wins
- Match state persisted in local storage
- End-to-end test suite with Playwright
- CI test execution on pushes to all branches, pull requests, and nightly schedule

## Files

- index.html (setup page)
- scorer.html (scoring page)
- styles.css
- setup.js
- scorer.js

## Run locally

From this folder:

python3 -m http.server 8080

Then open:

http://localhost:8080

## Test Suite

Prerequisites:

- Node.js 20+
- npm
- Python 3

Install dependencies:

```
npm install
```

Install Playwright browser:

```
npx playwright install --with-deps chromium
```

Run tests:

```
npm test
```

Workflow file:

- `.github/workflows/tests.yml`

Triggers:

- Push to all branches
- Pull requests
- Nightly schedule (`02:17 UTC`)
- Manual (`workflow_dispatch`)

## Host on your server

Serve all HTML files (including the legacy bookmark redirect), the stylesheet, all top-level JavaScript files, the web manifest and both PNG icons together in one directory over HTTPS. Subdirectories work too. Localhost is sufficient for development.

Before publishing changes to cached files, bump the cache version in `sw.js` and update its file list if needed. The browser downloads the new cache on an online visit. Close all scorer windows and reopen to use the update. Saved matches use the same local storage key across updates.

No build step and no backend required.
