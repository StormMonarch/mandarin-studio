"""Expand the pinned Tatoeba practice bank while preserving released groups."""
from collections import Counter
import hashlib
import re
import unicodedata

from opencc import OpenCC

LEVELS = ('1', '2', '3', '4', '5', '6', '7-9')
PER_LEVEL = 1000
HAN = r'[\u4e00-\u9fff]'
CHINESE = re.compile(r'[\u4e00-\u9fff，、。？！：；]{5,55}')
ENGLISH = re.compile(r"[A-Z][A-Za-z0-9 ,.!?;:'’\-]{7,160}")
UNSUITABLE = re.compile(
    r'自杀|自殺|性交|强奸|妓|屌|操你|裸体|妳|牠|'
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


def chinese_key(text):
    return ''.join(re.findall(HAN, text))


def reading_key(pinyin):
    return re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', pinyin.lower().replace('ü', 'v')))


def blank_key(row):
    return (chinese_key(row[1].replace(row[4], '___')), reading_key(row[5]))


def dictionary_glosses(dictionary):
    glosses = {}
    for simple, _, _, definitions in dictionary:
        for definition in definitions:
            if re.fullmatch(r"[a-zA-Z][a-zA-Z ,';()\-]{1,65}", definition) and not re.match(
                r'(?:see |variant of |surname |old variant|abbr\.)', definition, re.I
            ):
                glosses.setdefault(simple, definition)
                break
    return glosses


def collect_candidates(words, dictionary, sentences, baseline):
    ranks = {level: index for index, level in enumerate(LEVELS)}
    forms = {}
    for entry in sorted(words, key=lambda row: ranks[row['level']]):
        forms.setdefault(entry['word'], entry)
    longest = max(map(len, forms))
    glosses = dictionary_glosses(dictionary)
    convert = OpenCC('t2s').convert
    pools = {level: [] for level in LEVELS}
    seen = {chinese_key(convert(row[1])) for groups in baseline.values() for group in groups for row in group}
    used_ids = {row[0] for groups in baseline.values() for group in groups for row in group}
    for cid, original, eid, english in sentences:
        if cid in used_ids or not CHINESE.fullmatch(original) or not ENGLISH.fullmatch(english):
            continue
        chinese = convert(original)
        key = chinese_key(chinese)
        if key in seen or UNSUITABLE.search(chinese + ' ' + english):
            continue
        tokens = list(segment(chinese, forms, longest))
        if None in tokens or len(tokens) < 3:
            continue
        rank = max(ranks[forms[word]['level']] for word in tokens)
        targets = sorted({word for word in tokens if ranks[forms[word]['level']] == rank
                          and chinese.count(word) == 1 and word in glosses and
                          (len(word) > 1 or re.search('[名动形副]', forms[word]['pos']))})
        if targets:
            pools[LEVELS[rank]].append([
                [cid, chinese, eid, english, word, forms[word]['pinyin'], glosses[word]]
                for word in targets
            ])
            seen.add(key)
            used_ids.add(cid)
    return pools


def distinct_rows(first, second):
    return all(first[index] != second[index] for index in (0, 1, 4, 6)) and (
        english_key(first[3]) != english_key(second[3]) and
        reading_key(first[5]) != reading_key(second[5]))


def group_key(group):
    return frozenset(row[0] for row in group)


def build_groups(words, dictionary, sentences, baseline):
    pools = collect_candidates(words, dictionary, sentences, baseline)
    for level, pool in pools.items():
        pool.sort(key=lambda candidates: hashlib.sha256(candidates[0][0].encode()).digest())
        groups = list(baseline[level])
        targets = Counter(group[0][4] for group in groups)
        used_translations = {english_key(group[0][3]) for group in groups}
        used_blanks = {blank_key(group[0]) for group in groups}
        used_groups = {group_key(group) for group in groups}
        # Rotate through the same band for the other two matches to spread the repeated rows.
        options = [candidates[0] for candidates in pool]
        anchors = set()
        for cap in (1, 2, 4, 8, 16, 32, 64, 128):
            for index, candidates in enumerate(pool):
                cid = candidates[0][0]
                meaning = english_key(candidates[0][3])
                if cid in anchors or meaning in used_translations:
                    continue
                suitable = [row for row in candidates if targets[row[4]] < cap and blank_key(row) not in used_blanks]
                if not suitable:
                    continue
                anchor = min(suitable, key=lambda row: (targets[row[4]], -len(row[4]), row[4]))
                group = [anchor]
                start = (index * 7 + len(options) // 3) % len(options)
                for offset in range(len(options)):
                    candidate = options[(start + offset) % len(options)]
                    if all(distinct_rows(row, candidate) for row in group):
                        if len(group) == 2 and group_key([*group, candidate]) in used_groups:
                            continue
                        group.append(candidate)
                        if len(group) == 3:
                            break
                if len(group) != 3:
                    continue
                anchors.add(cid)
                used_translations.add(meaning)
                used_blanks.add(blank_key(anchor))
                used_groups.add(group_key(group))
                targets[anchor[4]] += 1
                groups.append(group)
                if len(groups) == PER_LEVEL:
                    break
            if len(groups) == PER_LEVEL:
                break
        if len(groups) != PER_LEVEL:
            raise ValueError(f'Only {len(groups)} practice groups for HSK {level} from {len(pool)} candidates')
        yield level, groups
