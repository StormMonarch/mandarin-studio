# Mandarin Studio · 每日中文

Mandarin Studio is an offline-first Mandarin study app for iPhone, iPad, and desktop. Practice at your own pace, look up Chinese as you read, and keep vocabulary and progress in your browser or installed app.

**[Open Mandarin Studio](https://stormmonarch.github.io/mandarin-studio/)** · [Changelog](CHANGELOG.md)

## Get started

1. Open the site on your device. On iPhone or iPad, open it in Safari and choose **Share → Add to Home Screen**. Leave **Open as Web App** enabled if Safari offers it. On supported versions of macOS, use **Safari → File → Add to Dock**.
2. Open the installed app if you added it to your Home Screen or Dock. While connected, go to **Settings → Storage & downloads** and download the dictionary and the HSK bands you want. You can download one pack, select multiple packs, or use **Download all**.
3. Wait for **Available offline** beside your packs and for the application shell to report that it is ready offline. Then open **Learn**.

## Learn and review

- **Sequenced practice.** In **Learn**, choose an HSK band and an activity. The first exercise opens immediately. To jump to a specific exercise, pick its **Exercise range** and tap its number in the grid. Use **Check answer** for feedback, **Try again** to retry, or **Next** to move forward. The sequence runs from Exercise 1 to Exercise 1,000 and then loops. Each band has its own sequence for sentence interpretation, fill in the blank, sentence matching, and vocabulary recognition.
- **Reading library and vocabulary list.** In **Learn**, use **Reading library** for full passages with questions, optional written pinyin, English translation, and grammar notes. Choose **Vocabulary list** to browse syllabus vocabulary or include earlier downloaded bands.
- **Dictionary.** Search by simplified or traditional Chinese, pinyin, or English. Tap Chinese learning text for a word lookup, or select a longer span and choose **Look up selection**. The dictionary shows tone-marked pinyin, definitions, alternative readings, and examples when available. Exercise selection buttons are separate from text lookup.
- **Saved vocabulary.** Open a definition and press **Save word**. Use **Saved** to search, filter, or sort your words, add notes, and open definitions. Use the **Mastery** menu in a definition to set your confidence level. **Saved → Vocabulary review** offers written recall for due words or any saved word.
- **Mistakes and progress.** Use **Saved → Mistake review** to retry missed questions, including questions from removed packs. The **Progress** screen shows attempts, accuracy, completed readings, vocabulary mastery by HSK band, and links to resume recent readings.
- **Personal reading.** Go to **Saved → Personal reading** to paste Chinese text, save it with a title and optional folder, and reopen it later. You can edit passages, look up Chinese, and highlight unfamiliar words.
- **Appearance.** Go to **Settings → Appearance & reading** for **Light**, **Dark**, or **System** mode, Chinese font size, line spacing, and the default for written pinyin in passages.

### Content coverage

Seven downloadable HSK packs cover HSK 1–6 and the combined HSK 7–9 band. There are **1,000 practice-bank exercises per activity per band**, for **28,000 total**, plus the original exercises in 14 authored readings. The app includes 11,000 vocabulary rows from the November 2025 HSK examination syllabus transcription and an optional 124,188-entry CC-CEDICT dictionary. Practice-bank sentences come from Tatoeba, with estimated bands based on HSK vocabulary. [Dataset sources, licenses, and authoring](docs/content.md)

## Manage downloads and updates

Each resource can be downloaded, updated, or removed independently in **Settings → Storage & downloads**. The app shows the installed version and estimated storage use. Removing a pack frees its storage and keeps your personal progress, saved definitions, notes, and mistake history. Automatic pack downloads and updates are opt-in.

1. While connected, go to **Settings → Application & privacy** and choose **Check for application updates**. If **Apply application update** appears, select it to load the new version.
2. Go to **Settings → Storage & downloads** and choose **Check for content updates**, then **Update** beside the packs you want.
3. Wait for **Available offline** before disconnecting. Use **Keep data on this device** if your browser supports persistent storage, and keep a backup in case the browser clears site data.

## Back up, transfer, or reset your data

Mandarin Studio stores study data on the device. The hosted site, local preview, different browsers, and installed web apps can have separate storage. To move your progress, use **Settings → Backup & restore**:

- **Export backup** saves a JSON file with your personal data. Keep the file somewhere you can access later. On another device or browser, use **Import a JSON backup** and choose **Merge backup** to combine records or **Replace personal data** to restore over the current data. Download the packs you need on the destination.
- **Reset progress** clears your personal study data and preferences while keeping downloaded packs.
- **Reset application** clears your personal data and downloads. Open the browser or installed copy you want to reset, confirm the reset there, and use **Check for content updates** or reopen the app online to start downloading again.

## Run locally

Install Node.js 24 with npm. Clone this repository or download and unzip it from GitHub. Open a terminal in the folder containing `package.json` and run:

```sh
npm ci
npm run build
npm run preview
```

Open [http://localhost:4173/](http://localhost:4173/) on the same computer. Leave the terminal running while you use the app and press **Ctrl+C** to stop the server. To preview the GitHub Pages subpath on macOS or Linux, run `PREVIEW_PREFIX=/mandarin-studio/ npm run preview` and open [http://localhost:4173/mandarin-studio/](http://localhost:4173/mandarin-studio/).

### Test and update content

- `npm run build` validates the resource catalog and builds the static site into `dist/`.
- `npm test` checks lookup, progression data, backups, and pack validation.
- `npm run test:browser` checks the built app at the site root and a repository subpath, including offline exercise navigation for all HSK bands. It uses system Chromium when available. Otherwise run `npx playwright install chromium` first. For WebKit, install it with `npx playwright install webkit` and run `BROWSER=webkit npm run test:browser`.
- Follow the content guide to regenerate versioned packs with `npm run import:data`. Keep existing exercise IDs stable so saved attempts still match. [Content build and verification workflow](docs/content.md)

## Deploy to GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Merge the changes into `main`. The Pages workflow builds and publishes `dist/`. To run it manually, open **Actions → Deploy Mandarin Studio to GitHub Pages → Run workflow**, select `main`, and confirm. To retry a failed run, open it and choose **Re-run all jobs**.
3. After the run succeeds, use **Settings → Pages → Visit site**. Anyone upgrading from an earlier deployment can follow the app and pack update steps above.

[Pages workflow](.github/workflows/pages.yml) · [Deployment runs](https://github.com/StormMonarch/mandarin-studio/actions/workflows/pages.yml)

## Project documentation

- [Architecture, storage, and release workflow](docs/architecture.md)
- [Datasets, licenses, and content authoring](docs/content.md)
- [Initial implementation report and manual iPhone checklist](docs/implementation.md)
- [Changelog](CHANGELOG.md)
