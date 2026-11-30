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

## Host on GitHub Pages

In the repository, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**. Once the Pages workflow is on `main`, pushes to `main` trigger a build and deployment. To retry the first deploy, open **Actions → Deploy Mandarin Studio to GitHub Pages → Run workflow** and select `main`.

After the workflow succeeds, **Settings → Pages → Visit site** opens the published app. Studying at the hosted address uses separate browser storage from a local preview. To carry over progress, export a backup from the local app and import it in the hosted app.

## Install and use offline

On a future HTTPS host, open the site in iPhone Safari and choose **Share → Add to Home Screen**. Launch the installed app and confirm its resources under **Settings → Storage & downloads**. Install packs while connected and confirm they show **Available offline** before going offline. The library, dictionary, practice, personal reading, review, progress, and backup tools can then use local resources.

When a resource is removed, the app keeps saved definitions, notes, attempt snapshots, and personal progress. Export a JSON backup under **Backup & restore** and keep a copy outside the app. Browser storage is subject to quota and eviction, even for an installed app.

## Project documentation

- [Implementation report and roadmap](docs/implementation.md)
- [Architecture, storage, and release workflow](docs/architecture.md)
- [Datasets, licenses, and content authoring](docs/content.md)
- [Changelog](CHANGELOG.md)
