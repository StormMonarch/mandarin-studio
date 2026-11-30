# Architecture and release workflow

Mandarin Studio uses browser-native JavaScript modules and a static build. It has zero runtime packages. Hash routes open within the current base path, and module-relative URLs work at a site root or beneath a repository prefix. UI helpers render untrusted strings as text nodes. Application state and routing live in `src/app.js`; persistence, lookup, model validation, pack validation, and transfer are separate modules.

## Data and offline behavior

| Store | Key | Records |
| --- | --- | --- |
| IndexedDB `personal` | `data` | Preferences, saved entry snapshots, practice attempts, word statistics, reading positions, and imported passages |
| IndexedDB `packs` | Resource ID | Manifest metadata and the exact compressed payload |
| IndexedDB `catalog` | `current` | Last validated content catalog |
| Cache Storage | Scope-prefixed build hash | Offline application shell and assets |

IndexedDB schema version 1 initializes named stores in the upgrade transaction. Backup format version 1 wraps the personal document and validates record types before any write. Import merging keeps both collections, resolves collisions by timestamp, and preserves reading completion. Current writes are serialized within a tab. Use one study tab at a time until cross-tab conflict resolution is implemented.

A pack download is streamed, bounded by the catalog byte count, checked against SHA-256, decompressed, schema-validated, and written in a single transaction. Updates replace only the matching pack record after validation. A failed update leaves the installed pack intact. Earlier completed members of a batch stay installed on cancel or error. Pack blobs are stored once in compressed form. The browser builds dictionary lookup indexes in memory. Storage estimates distinguish compressed payload bytes, the browser origin quota, and approximate serialized personal data.

Pack deletion affects only the selected resource records. Saved dictionary rows, notes and source context live in personal data. Mistakes contain full question and answer snapshots, including matching pairs. Reading positions and completions use permanent lesson IDs.

## Application and content releases

- Keep the app and resource versions independent. `npm run build` validates the resource catalog, copies static assets, and hashes the shell into the service-worker cache version.
- The worker populates the replacement cache during install. A waiting worker can be applied from Settings. First load and reconnect can check the content catalog independently.
- Preserve lesson and exercise identifiers. Bump changed pack versions before release. Publish all new immutable resource paths before publishing the updated catalog. Keep old pack paths available during rollout. Serve the catalog and worker with revalidation where the host supports it.
- Future deployment serves `dist/` unchanged on a static HTTPS origin. On GitHub Pages use a future artifact workflow to publish `dist/`; on Cloudflare Pages use build command `npm run build` and output directory `dist`. No host configuration is supplied here.
- Preview repository-subpath behavior with `PREVIEW_PREFIX=/mandarin-studio/ npm run preview` and open http://localhost:4173/mandarin-studio/.

## Dictionary and exercises

Dictionary rows contain simplified, traditional, numeric pinyin, and definition arrays. The app builds an exact index for both scripts, uses longest matching with shorter alternatives, and exposes character fallbacks. Written pinyin is formatted locally. Sentence breakdowns show dictionary glosses. Authored passage translations are separate.

Exercise snapshots store a stable ID, kind, prompt, choices, accepted answers, explanation, level, topic, and optional matching pairs or vocabulary ID. Reading question IDs use the lesson ID and question order in this release. Append new questions or migrate IDs before reordering published questions. Word recall schedules grow with successful recall and shorten after misses. Manual mastery overrides the recommendation.
