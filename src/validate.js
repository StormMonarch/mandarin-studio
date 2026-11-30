import { LEVELS, validEntry, validQuestion } from './model.js';

const ids = ['dictionary', ...LEVELS.map(level => 'hsk-' + level)];
const maxBytes = 64 * 1024 * 1024;
const text = value => typeof value === 'string' && value.length > 0;
const size = value => Number.isSafeInteger(value) && value >= 0 && value <= maxBytes;
const levelFor = id => id.slice(4);

export function questions(lesson, level) {
  const common = { level, topic: lesson.topic };
  const reading = lesson.questions.map(([prompt, options, answer, explanation], index) => ({
    ...common, id: lesson.id + ':reading:' + (index + 1), kind: 'choice', prompt, options,
    accepted: [options[answer]], explanation,
  }));
  const [prompt, options, accepted, explanation] = lesson.blank;
  return [...reading, { ...common, id: lesson.id + ':blank', kind: 'blank', prompt, options, accepted, explanation },
    { ...common, id: lesson.id + ':match', kind: 'match', prompt: 'Match each sentence to its meaning.',
      options: lesson.pairs.map(pair => pair[1]), accepted: ['All pairs matched'], explanation: 'The correct pairs are shown below.',
      pairs: lesson.pairs }];
}

export function validManifest(manifest) {
  return manifest?.schema === 1 && Array.isArray(manifest.packs) &&
    new Set(manifest.packs.map(pack => pack?.id)).size === manifest.packs.length &&
    manifest.packs.every(p => p && ids.includes(p.id) && /^\d+(\.\d+){2}$/.test(p.version) &&
      p.path === p.id + '.' + p.version + '.json.gz' && /^[a-f0-9]{64}$/.test(p.sha256) &&
      size(p.bytes) && p.bytes > 0 && size(p.installedBytes) && p.installedBytes > 0 &&
      [p.vocabulary, p.readings, p.exercises].every(size) && /^\d{4}-\d{2}-\d{2}$/.test(p.date));
}

export function validatePack(pack, meta) {
  if (pack?.schema !== 1 || pack.id !== meta.id || pack.version !== meta.version) {
    throw new Error('This resource is incompatible with the app.');
  }
  if (pack.id === 'dictionary') {
    if (Array.isArray(pack.entries) && pack.entries.length === meta.vocabulary && pack.entries.every(validEntry)) return pack;
  } else if (pack.level === levelFor(pack.id) && Array.isArray(pack.vocabulary) &&
    pack.vocabulary.length === meta.vocabulary && pack.vocabulary.every(row =>
      Array.isArray(row) && row.length === 4 && text(row[0]) && text(row[2]) && /^hsk2025:[\d-]+:\d+$/.test(row[3]) && row.every(x => typeof x === 'string')) &&
    Array.isArray(pack.lessons) && pack.lessons.length === meta.readings &&
    new Set(pack.lessons.map(l => l?.id)).size === pack.lessons.length &&
    pack.lessons.every(l => {
      if (!l || ![l.id, l.title, l.topic, l.text, l.translation, l.pinyin, l.grammar].every(text) ||
        !/^[a-z\d-]+$/.test(l.id) || !Array.isArray(l.targets) || !l.targets.every(text) ||
        !Array.isArray(l.questions) || !Array.isArray(l.blank) || !Array.isArray(l.pairs)) return false;
      try { return questions(l, pack.level).every(validQuestion); } catch { return false; }
    }) && pack.lessons.reduce((sum, l) => sum + l.questions.length + 2, 0) === meta.exercises) return pack;
  throw new Error('This resource failed content validation.');
}
