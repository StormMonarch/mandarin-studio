# Mandarin Studio · 每日中文

A static, offline-first Mandarin study app for iPhone, iPad, and desktop. Read Chinese, look up words and selections, practice comprehension, and keep a personal vocabulary bank on your device.

## Run locally

```sh
npm ci
npm run build
npm run preview
```

Open http://localhost:4173/. Under **Settings → Storage & downloads**, install the dictionary and the HSK levels you want. Use **Learn** to open a lesson or **Saved → Personal reading** to paste your own Chinese. Tap Chinese text for a word lookup or select a longer span and choose **Look up selection**. Exercise answers have their own selection buttons.

`npm test` checks domain behavior and resource validation. `npm run test:browser` exercises the production PWA under a repository subpath. It uses installed Chromium when available. On other machines, install the browser with `npx playwright install chromium`. Use `BROWSER=webkit npm run test:browser` after installing Playwright WebKit.

## Install and use offline

On a future HTTPS host, open the site in iPhone Safari and choose **Share → Add to Home Screen**. Launch the installed app and confirm its resources under **Settings → Storage & downloads**. Install packs while connected and confirm they show **Available offline** before going offline. The library, dictionary, practice, personal reading, review, progress, and backup tools can then use local resources.

When a resource is removed, the app keeps saved definitions, notes, attempt snapshots, and personal progress. Export a JSON backup under **Backup & restore** and keep a copy outside the app. Browser storage is subject to quota and eviction, even for an installed app.

## Project documentation

- [Implementation report and roadmap](docs/implementation.md)
- [Architecture, storage, and release workflow](docs/architecture.md)
- [Datasets, licenses, and content authoring](docs/content.md)
- [Changelog](CHANGELOG.md)
