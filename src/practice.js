export const PRACTICE_MODES = ['reading', 'blank', 'match', 'vocabulary'];

export function practiceQuestion(group, level, mode) {
  const [id, sentence, translationId, translation, word, pinyin, gloss] = group[0];
  const common = {
    id: 'practice:' + mode + ':' + id, level, topic: 'Sentence practice',
    sources: (mode === 'match' ? group : [group[0]]).map(([chineseId, , englishId]) => [chineseId, englishId]),
  };
  const words = group.map(item => item[4]);
  if (mode === 'reading') return {
    ...common, kind:'choice', prompt:sentence, instruction:'Choose the English meaning.',
    options:group.map(item => item[3]), accepted:[translation], explanation:translation,
  };
  if (mode === 'blank') return {
    ...common, kind:'blank', prompt:sentence.replace(word, '___'),
    instruction:translation, pronunciation:pinyin,
    options:words, accepted:[word], explanation:sentence + ' — ' + translation,
  };
  if (mode === 'match') return {
    ...common, kind:'match', prompt:'Match each sentence to its English meaning.',
    options:group.map(item => item[3]), pairs:group.map(item => [item[1],item[3]]),
    accepted:['All pairs matched'], explanation:'Review the correct pairs below.',
  };
  return {
    ...common, kind:'choice', prompt:sentence, instruction:'Choose the word that matches this dictionary clue: ' + gloss,
    pronunciation:pinyin, options:words, accepted:[word], explanation:word + ' — ' + pinyin + ' · ' + gloss,
  };
}

export function practiceQueue(packs, mode, attempts) {
  const last = new Map();
  for (const { question, at } of attempts) {
    if (question.id.startsWith('practice:' + mode + ':')) {
      last.set(question.id, Math.max(last.get(question.id) ?? 0, at));
    }
  }
  return packs.flatMap(pack => (pack.practice ?? []).map(group => practiceQuestion(group, pack.level, mode)))
    .sort((a,b) => (last.get(a.id) ?? -1) - (last.get(b.id) ?? -1));
}
