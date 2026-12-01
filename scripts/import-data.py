"""Import the pinned CC-CEDICT npm snapshot and HSK source TSV (see docs)."""
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile

from practice_data import build_groups

ROOT = Path(__file__).resolve().parents[1]

def read_json(archive, name):
    with tarfile.open(archive) as package:
        with package.extractfile('package/' + name) as file:
            return json.load(file)

def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()

def write_pack(key, version, body, counts):
    raw = encode(dict(schema=1, id=key, version=version, **body))
    stream = io.BytesIO()
    with gzip.GzipFile(fileobj=stream, mode='wb', mtime=0) as file:
        file.write(raw)
    data = stream.getvalue()
    path = f'{key}.{version}.json.gz'
    (output / path).write_bytes(data)
    return dict(id=key, version=version, path=path, bytes=len(data),
                installedBytes=len(raw), sha256=hashlib.sha256(data).hexdigest(), **counts)

dictionary, syllabus, sentence_archive = sys.argv[1:]
output = ROOT / 'public/resources'
output.mkdir(parents=True, exist_ok=True)
entries = [[row['simplified'], row['traditional'], row['pinyin'], row['english']]
           for row in read_json(dictionary, 'cedict.json')]
assert len(entries) > 120000 and all(len(x) == 4 and x[0] and x[1] and x[2] and x[3] for x in entries)
by_word = {}
for simplified, traditional, pinyin, _ in entries:
    by_word.setdefault(simplified, [traditional, pinyin])
with open(syllabus, encoding='utf-8', newline='') as table:
    words = list(csv.DictReader(table, delimiter='\t'))
assert len(words) == 11000 and len({row['word'] for row in words}) == 10896
levels = ('1', '2', '3', '4', '5', '6', '7-9')
expected = (300, 200, 500, 1000, 1600, 1800, 5600)
assert [sum(row['level'] == level for row in words) for level in levels] == list(expected)
# Seed from the committed release so restored attempts retain the exact same IDs.
baseline = {level: json.loads(gzip.decompress((output / f'hsk-{level}.1.1.0.json.gz').read_bytes()))['practice']
            for level in levels}
practice = dict(build_groups(words, entries, read_json(sentence_archive, 'sentences.json'), baseline))
lessons = json.loads((ROOT / 'content/lessons.json').read_text())
manifest = [write_pack('dictionary', '2025.12.13', dict(entries=entries),
                       dict(date='2025-12-13', vocabulary=len(entries), readings=0, exercises=0))]
for number, level in enumerate(levels):
    content = []
    for row in lessons:
        if row[0] != level:
            continue
        _, key, title, topic, text, translation, pinyin, targets, questions, blank, pairs, grammar = row
        content.append(dict(id=key, title=title, topic=topic, text=text, translation=translation, pinyin=pinyin,
                            targets=targets, questions=questions, blank=blank, pairs=pairs, grammar=grammar))
    vocabulary = [[row['word'], by_word.get(row['word'], ['', ''])[0], row['pinyin'],
                   f"hsk2025:{level}:{row['index']}"] for row in words if row['level'] == level]
    assert len({row[3] for row in vocabulary}) == expected[number]
    assert vocabulary and content
    manifest.append(write_pack(f'hsk-{level}', '1.2.0', dict(level=level, vocabulary=vocabulary, lessons=content, practice=practice[level]),
                               dict(date='2026-12-01', vocabulary=len(vocabulary), readings=len(content),
                                    exercises=sum(len(r['questions']) + 2 for r in content) + 4 * len(practice[level]))))
(output / 'manifest.json').write_bytes(encode(dict(schema=1, packs=manifest)))
