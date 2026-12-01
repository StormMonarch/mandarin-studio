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
python3 -m pip install opencc-python-reimplemented==0.1.7
npm pack tatoeba-sentence-pairs-in-mandarin-chinese-english@0.20260520.0 --pack-destination /tmp
npm run import:data -- /tmp/cedict-json-1.3.20251213.tgz /tmp/mandarin-syllabus.tsv \
  /tmp/tatoeba-sentence-pairs-in-mandarin-chinese-english-0.20260520.0.tgz
npm run build
npm test
```

Author lessons in `content/lessons.json`. Each row has level, permanent slug, title, topic, Chinese passage, English translation, written pinyin, target words, question rows, one cloze row, matching pairs, and a grammar note. Each question row has Chinese prompt, options, zero-based correct index, and explanation. A cloze row has prompt with blank marker, options, an array of all acceptable alternatives, and explanation. Matching pairs must have distinct answers. Use natural Mandarin with meaningful distractors and explanations, and seek native-speaker review before a curriculum release.

The generator emits versioned gzip resources and a catalog with resource ID, version, file, compressed and decompressed lengths, digest, date, and counts. A vocabulary row contains simplified form, dictionary-derived traditional candidate, syllabus pinyin, and a stable syllabus ID. Reading packs contain these rows and the lesson objects. Runtime and build validation share the pack schema. Increase the pack version in the importer when publishing changed content.

## Sentence practice bank

HSK packs 1.2.0 contain 1,000 bilingual exercise groups **in each** of seven bands. Each group supplies one reading interpretation question, one cloze with English and pinyin cues, one three-pair matching exercise, and one vocabulary recognition question. That gives 4,000 bank exercises per band and 28,000 in total. Each group has a distinct anchor sentence. Matching sets reuse some supporting sentences in different combinations. The reading bank uses individual sentences; the authored passages remain in the reading library. The importer uses the committed 1.1.0 groups as a baseline to preserve existing exercise IDs and answers.

The pinned export supplies sentence IDs and text from [Tatoeba](https://tatoeba.org/). Each exercise credits the relevant contributors via links to the original sentences and translations. Tatoeba text is generally under [CC BY 2.0 France](https://creativecommons.org/licenses/by/2.0/fr/), with individual terms available on Tatoeba. Mandarin Studio uses the original English sentence and normalizes new Chinese examples to simplified script with OpenCC before use. Vocabulary glosses come from CC-CEDICT under the dictionary terms above. The data import uses the export at build time only.

`scripts/practice_data.py` selects distinct source sentences and assigns bands by the highest HSK word in greedy syllabus segmentation. This is an estimated exercise level. The selection applies script, length, content, and vocabulary-diversity filters. It has not been individually reviewed by a Mandarin educator. Stable practice IDs use the activity and original Chinese sentence ID. Preserve these IDs when polishing existing exercises.
