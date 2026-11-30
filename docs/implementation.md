# Mandarin Studio 0.1.0 implementation report

Mandarin Studio is an installable static PWA with offline reading, Chinese–English lookup, practice, and personal study storage. The vocabulary directory contains all 11,000 rows from the pinned November 2025 HSK examination syllabus extraction, including homographs. The authored learning library is a starter collection of 14 passages.

## Screens and implemented workflow

| Screen | Functions |
| --- | --- |
| Home | Continue reading, choose multiple HSK bands, open practice, review, and downloads |
| Learn | Reading and topic filters, completion filters, new and cumulative vocabulary, cloze, and sentence-to-meaning matching |
| Dictionary | Simplified, traditional, pinyin, and English search, exact readings, glosses, related alternatives via segmentation, written pinyin, and recent lookups |
| Saved | Saved definitions and source context, notes, filters, mastery, written recall, mistake retry, and personal passage library |
| Progress | Reading completion and resume, accuracy, mastery distribution, and vocabulary counts by band |
| Settings | Appearance, typography, downloaded resources, application and catalog updates, backup, restore, resets, and license links |

Text lookup uses dictionary-based longest matching, shorter candidate matches and single-character fallback. Range selection works separately from exercise selection. Full-sentence breakdowns list dictionary glosses. Authored translations and pinyin are available for installed passages and initially collapsed unless pinyin is enabled in preferences.

## Shipped data and sizes

The application uses the published November 2025 examination syllabus, with combined HSK 7–9. Counts are vocabulary **rows** and include distinct readings and syllabus entries for homographs. Across the seven bands, the source extract contains 10,896 distinct headwords. Difficulty labels for lessons are editorial. See the [dataset and licensing notes](content.md) for the pinned source, checks and verification limits.

| Pack | Vocabulary or dictionary rows | Readings | Comprehension | Cloze | Matching | Download and stored compressed payload (bytes) | Decoded JSON (bytes) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CC-CEDICT, version 2025.12.13 | 124,188 | 0 | 0 | 0 | 0 | 4,067,173 | 10,815,270 |
| HSK 1 | 300 | 2 | 4 | 2 | 2 | 5,326 | 15,072 |
| HSK 2 | 200 | 2 | 4 | 2 | 2 | 4,630 | 11,858 |
| HSK 3 | 500 | 2 | 4 | 2 | 2 | 9,753 | 26,468 |
| HSK 4 | 1,000 | 2 | 4 | 2 | 2 | 17,331 | 50,700 |
| HSK 5 | 1,600 | 2 | 4 | 2 | 2 | 26,459 | 79,802 |
| HSK 6 | 1,800 | 2 | 4 | 2 | 2 | 30,231 | 90,039 |
| HSK 7–9 | 5,600 | 2 | 4 | 2 | 2 | 92,487 | 294,105 |
| **Total HSK** | **11,000** | **14** | **28** | **14** | **14** | **186,217** | **568,044** |

Every HSK pack includes passages, translations, written pinyin, grammar explanations, vocabulary, and answer explanations. There are 42 sentence-to-meaning pairs across 14 matching sets. The core application cache is approximately 170 KiB of uncompressed assets. Actual transfer depends on hosting and HTTP encoding. Browser disk accounting can exceed compressed pack bytes because of storage overhead. Decoded JSON is processed in memory and measures neither actual disk use nor JavaScript heap use.

## Offline storage, data, and updates

The worker caches a versioned app shell. Each optional pack can be installed, cancelled, retried, updated, removed and downloaded again independently. Batch actions use the same validated download path. Removal confirms estimated space recovery, and only touches the resource store. Personal history and saved definitions work without the original pack. Settings estimates quota, resource bytes, offline shell, personal storage, and imports. Automatic content download and update are opt-in.

Personal progress, mastery, notes, attempt snapshots, reading positions, and imports are saved to IndexedDB. Once the core and relevant packs are installed, navigation, lookup, reading, practice, progress, personal reading, and backup work offline. User data never needs an account or external service. Backup export, validated merge or replacement, and separate reset controls are available locally.

Application updates use a waiting service worker and a separate catalog fetch detects learning pack updates. Pack updates are validated before replacing the installed version. See [architecture and release workflow](architecture.md) for storage boundaries, schema IDs and deployment-safe paths.

## Verification

- Production build validates hash, byte sizes and schemas for all eight optional resources.
- Seven automated Node tests cover pinyin, search, segmentation, typed alternatives, mastery scheduling, backup validation, and pack schemas.
- Chromium exercises the production build at a repository subpath and at the origin root. Tests cover mobile and desktop navigation, multi-level selection, pack downloads, text selection and lookup, reading and practice, offline reload, backup and restore, plain-text imports, resource removal, and progress reconnecting after reinstallation.
- WebKit browser download returned HTTP 403 in this environment. Physical iPhone installation, native selection behavior, and Safari storage behavior still require testing.

## Preview and future expansion

Run `npm ci`, `npm run build`, then `npm run preview` and open http://localhost:4173/. Download the dictionary and at least one band in Settings. Use the [authoring and import instructions](content.md) to expand and validate lessons or update the source data.

## Remaining work

- Broaden and have a Mandarin educator review the authored library. Add advanced formal and academic passages, Chinese-to-Chinese exercises, multi-blank and ordering activities, richer explanations for individual distractors, grammar-specific practice, and more varied examples.
- Add reliable contextual simplified/traditional conversion for full passages. Improve mapping of dictionary readings to individual syllabus homographs and track mastery per verified sense. Add richer examples, notes, related terms, and context links where licensed data is available.
- Move dictionary indexing and English search to a worker or indexed shards if profiling finds mobile startup or lookup delays. Add cross-tab conflict resolution and recovery for complex future data migrations.
- Add more browser automation for quotas, offline selection on WebKit, failed application and pack updates, older-data migration fixtures, and storage eviction. Current application update UI exposes availability and apply, with release details in the changelog.
- Perform the manual iPhone checklist and a longer study usability review before a production release.

## Manual iPhone checklist

1. Open an HTTPS test instance in Safari, choose **Add to Home Screen**, and launch it from the icon. Verify standalone layout, safe areas, dark mode, typography, and rotation.
2. Download the dictionary and two bands. Background and resume during a download, then test cancellation and retry. Check Settings storage estimates and readiness.
3. With airplane mode enabled, relaunch from the Home Screen. Navigate, read, and practice. Long-press a single character, a phrase, and a full sentence in passage text and in an answer option. Verify that looking up text never selects or submits an answer.
4. Save a definition and note, import and resume a personal passage, answer a question incorrectly, mark a reading complete, and export a backup to Files while offline.
5. Remove the dictionary and course pack. Confirm the saved definition, notes, mistakes, and progress remain readable. Reconnect, reinstall the same pack, and verify progress attaches to the same lesson.
6. Restore the backup from Files, testing both merge and replacement. In a staged update test, check app updates and pack updates independently, confirm prior progress survives each, then verify offline use again.
