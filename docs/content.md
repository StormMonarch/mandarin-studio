# Data sources and authoring

## November 2025 HSK exam syllabus

Mandarin Studio uses the November 2025 **HSK examination syllabus** from the Center for Language Education and Cooperation. It is distinct from the 2021 GF0025 proficiency grading standard and the legacy six-level exam. The published syllabus uses a combined 7–9 band and 11,000 vocabulary entries. The source extraction records December 13, 2026 as the start of the revised examination. [Official syllabus page](https://www.chinesetest.cn/HSK/3.0/syllabus) · [Pinned extraction provenance](https://github.com/harukicoder/hsk30/blob/90c82a2f77ed8b75c989e613374b207809ea2ae8/corpus/syllabus2025/PROVENANCE.md)

The importer uses the full `syllabus2025_entries.tsv` table from the pinned extraction, checks 11,000 rows, 10,896 distinct headwords, and all seven published counts. The distinct headword-level subset was also checked against the separately published `@leonsilicon/hsk3.1@0.0.1` transcription. The official PDF could not be fetched directly in the development environment. The pinned upstream supplies PDF identification, extraction details, and level validation. The upstream software is MIT. The app republishes the factual word, level, and reading fields. Upstream does not claim ownership of the official syllabus and did not formally assess compilation rights. The syllabus PDF, instructions, and editorial content are excluded.

Dictionary-based traditional candidates are provided for search where an exact simplified headword has a CC-CEDICT entry. Text can carry more than one meaning or traditional form. A dictionary entry shows the traditional form associated with that specific entry. Lesson difficulty bands are editorial estimates. They do not imply every word in the lesson belongs to that band.

## Dictionary

CC-CEDICT, maintained by the MDBG/CC-CEDICT project, via **cedict-json 1.3.20251213**. Mandarin Studio repackages that dated snapshot into compact tuples and gzip without rewriting definitions. It includes 124,188 entry rows. CC-CEDICT is CC BY-SA 4.0. The reshaped dictionary data remains under that license. License text ships at `public/licenses/cc-cedict.txt`. Examples are original lesson excerpts where available. [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) · [Pinned npm package](https://www.npmjs.com/package/cedict-json/v/1.3.20251213)

## Import and expand

With Python 3 and npm, run from the repository root:

```sh
npm pack cedict-json@1.3.20251213 --pack-destination /tmp
curl -fL https://raw.githubusercontent.com/harukicoder/hsk30/90c82a2f77ed8b75c989e613374b207809ea2ae8/corpus/syllabus2025/syllabus2025_entries.tsv \
  -o /tmp/mandarin-syllabus.tsv
npm run import:data -- /tmp/cedict-json-1.3.20251213.tgz /tmp/mandarin-syllabus.tsv
npm run build
npm test
```

Author lessons in `content/lessons.json`. Each row has level, permanent slug, title, topic, Chinese passage, English translation, written pinyin, target words, question rows, one cloze row, matching pairs, and a grammar note. Each question row has Chinese prompt, options, zero-based correct index, and explanation. A cloze row has prompt with blank marker, options, an array of all acceptable alternatives, and explanation. Matching pairs must have distinct answers. Use natural Mandarin with meaningful distractors and explanations, and seek native-speaker review before a curriculum release.

The generator emits versioned gzip resources and a catalog with resource ID, version, file, compressed and decompressed lengths, digest, date, and counts. A vocabulary row contains simplified form, dictionary-derived traditional candidate, syllabus pinyin, and a stable syllabus ID. Reading packs contain these rows and the lesson objects. Runtime and build validation share the pack schema. Increase the pack version in the importer when publishing changed content.
