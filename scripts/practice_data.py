"""Select bilingual practice groups from the pinned Tatoeba export."""
from collections import Counter
import hashlib
import re

COUNTS = dict(zip(('1', '2', '3', '4', '5', '6', '7-9'),
                  (125, 125, 140, 145, 150, 150, 165)))
HAN = r'[\u4e00-\u9fff]'
CHINESE = re.compile(r'[\u4e00-\u9fff，、。？！：；]{5,55}')
ENGLISH = re.compile(r"[A-Z][A-Za-z0-9 ,.!?;:'’\-]{7,160}")
UNSUITABLE = re.compile(
    r'自杀|自殺|性交|强奸|妓|屌|操你|裸体|妳|牠|的話|'
    r'\b(?:suicid\w*|kill\w*|nazi\w*|prostitut\w*|fuck\w*|rape\w*|'
    r'damn\w*|shit\w*|sex\w*|naked|asshole\w*|slut\w*|murder\w*)\b', re.I)


def segment(sentence, forms, longest):
    for clause in re.findall(HAN + '+', sentence):
        start = 0
        while start < len(clause):
            for end in range(min(start + longest, len(clause)), start, -1):
                word = clause[start:end]
                if word in forms:
                    yield word
                    start = end
                    break
            else:
                yield None
                return


def english_key(text):
    return ' '.join(re.findall(r'[a-z]+', text.lower()))


def build_groups(words, dictionary, sentences):
    ranks = {level: index for index, level in enumerate(COUNTS)}
    forms = {}
    for entry in words:
        word = entry['word']
        if word not in forms or ranks[entry['level']] < ranks[forms[word]['level']]:
            forms[word] = entry
    longest = max(map(len, forms))
    traditional_only = {trad for simple, trad, _, _ in dictionary
                        if len(trad) == 1 and simple != trad and trad not in forms}
    glosses = {}
    for simple, _, _, definitions in dictionary:
        for definition in definitions:
            if re.fullmatch(r"[a-zA-Z][a-zA-Z ,';()\-]{1,65}", definition) and not re.match(
                r'(?:see |variant of |surname |old variant|abbr\.)', definition, re.I
            ):
                glosses.setdefault(simple, definition)
                break
    pools = {level: [] for level in COUNTS}
    seen = set()
    for cid, chinese, eid, english in sentences:
        if (chinese in seen or not CHINESE.fullmatch(chinese) or not ENGLISH.fullmatch(english)
                or traditional_only.intersection(chinese) or UNSUITABLE.search(chinese + ' ' + english)):
            continue
        tokens = list(segment(chinese, forms, longest))
        if None in tokens or len(tokens) < 3:
            continue
        rank = max(ranks[forms[word]['level']] for word in tokens)
        targets = sorted({word for word in tokens if ranks[forms[word]['level']] == rank
                          and len(word) >= 2 and chinese.count(word) == 1 and word in glosses})
        if not targets:
            continue
        level = forms[targets[0]]['level']
        pools[level].append((cid, chinese, eid, english, targets))
        seen.add(chinese)

    for level, pool in pools.items():
        pool.sort(key=lambda item: hashlib.sha256(item[0].encode()).digest())
        frequency = Counter()
        groups = []
        used_english = set()
        used_chinese = set()
        used_cues = set()
        for cap in (1, 2, 4, 8, 16):
            group = []
            for cid, chinese, eid, english, targets in pool:
                meaning = english_key(english)
                chinese_key = ''.join(re.findall(HAN, chinese))
                if meaning in used_english or chinese_key in used_chinese:
                    continue
                target = min(targets, key=lambda word: (frequency[word], word))
                if frequency[target] >= cap or any(row[4] == target for row in group):
                    continue
                cue = re.sub(r'[^a-zü]', '', forms[target]['pinyin'].lower()
                             .replace('ü', 'v').translate(str.maketrans(
                                 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ', 'aaaaeeeeiiiioooouuuuvvvv')))
                if not cue or any(cue == row[6] or glosses[target] == row[7] for row in group):
                    continue
                if not group and (chinese.replace(target, '___'), cue) in used_cues:
                    continue
                group.append([cid, chinese, eid, english, target, forms[target]['pinyin'], cue, glosses[target]])
                used_chinese.add(chinese_key)
                used_english.add(meaning)
                frequency[target] += 1
                if len(group) == 3:
                    used_cues.add((group[0][1].replace(group[0][4], '___'), group[0][6]))
                    groups.append([row[:6] + [row[7]] for row in group])
                    group = []
                    if len(groups) == COUNTS[level]:
                        break
            if len(groups) == COUNTS[level]:
                break
        if len(groups) != COUNTS[level]:
            raise ValueError(f'Only {len(groups)} practice groups for HSK {level}')
        yield level, groups
