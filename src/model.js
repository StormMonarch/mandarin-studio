export const LEVELS = ['1', '2', '3', '4', '5', '6', '7-9'];
export const MASTERY = ['Unfamiliar', 'Learning', 'Familiar', 'Mastered'];
export const collections = ['saved', 'words', 'attempts', 'readings', 'imports'];

export function emptyPersonal() {
  return { prefs: { levels: [], theme: 'system', font: 24, spacing: 1.9, pinyin: false, autoLevels: false, autoUpdates: false, excludedLevels: [] },
    saved: {}, words: {}, attempts: {}, readings: {}, imports: {} };
}

const object = value => value && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string';
const finite = value => Number.isFinite(value) && value >= 0;
const strings = value => Array.isArray(value) && value.every(text);
const safeKeys = value => object(value) && Object.keys(value).every(key =>
  !['__proto__', 'prototype', 'constructor'].includes(key));

export function validEntry(value) {
  return Array.isArray(value) && value.length === 4 && value.slice(0, 3).every(text) &&
    Boolean(value[0]) && strings(value[3]);
}

export function validQuestion(q) {
  return safeKeys(q) && ['choice', 'blank', 'match', 'recall'].includes(q.kind) &&
    strings(q.options) && strings(q.accepted) && q.accepted.length > 0 &&
    [q.id, q.prompt, q.explanation, q.level, q.topic].every(text) &&
    ['instruction', 'pronunciation'].every(key => q[key] === undefined || text(q[key])) &&
    (q.sources === undefined || Array.isArray(q.sources) && q.sources.every(pair =>
      strings(pair) && pair.length === 2 && pair.every(id => /^\d+$/.test(id)))) &&
    (q.kind !== 'match' || Array.isArray(q.pairs) && q.pairs.length >= 2 &&
      q.pairs.every(pair => strings(pair) && pair.length === 2));
}

export function parseBackup(raw) {
  const value = JSON.parse(raw);
  if (!safeKeys(value) || value.format !== 'mandarin-studio' || value.version !== 1 || !safeKeys(value.data)) {
    throw new Error('This file is not a supported Mandarin Studio backup.');
  }
  const d = value.data;
  const p = d.prefs;
  const validators = {
    saved: x => validEntry(x.entry) && [x.note, x.source, x.context, x.level].every(text) && finite(x.at),
    words: x => [x.lookups, x.good, x.bad, x.at, x.due, x.interval].every(finite)
      && (x.mastery === null || MASTERY.includes(x.mastery)) && text(x.label) && text(x.level),
    attempts: x => validQuestion(x.question) && text(x.answer) && typeof x.correct === 'boolean' && finite(x.at),
    readings: x => finite(x.at) && finite(x.position) && text(x.title) && text(x.level) && typeof x.complete === 'boolean',
    imports: x => text(x.title) && text(x.text) && text(x.folder) && finite(x.at),
  };
  if (!safeKeys(p) || !strings(p.levels) || p.levels.some(l => !LEVELS.includes(l)) ||
    !['system', 'light', 'dark'].includes(p.theme) || !finite(p.font) || p.font < 18 || p.font > 40 ||
    !finite(p.spacing) || p.spacing < 1.4 || p.spacing > 2.8 || typeof p.pinyin !== 'boolean' ||
    ['autoLevels', 'autoUpdates'].some(key => key in p && typeof p[key] !== 'boolean') ||
    ('excludedLevels' in p && (!strings(p.excludedLevels) || p.excludedLevels.some(l => !LEVELS.includes(l)))) ||
    collections.some(key => !safeKeys(d[key]) ||
      Object.values(d[key]).some(item => !safeKeys(item) || !validators[key](item)))) {
    throw new Error('This backup contains invalid personal data.');
  }
  return { ...Object.fromEntries(collections.map(key => [key, d[key]])), prefs: { ...emptyPersonal().prefs, ...p } };
}

export function mergePersonal(current, incoming) {
  const merged = { ...current, prefs: incoming.prefs };
  for (const collection of collections) {
    merged[collection] = { ...current[collection] };
    for (const [id, record] of Object.entries(incoming[collection])) {
      const old = merged[collection][id];
      if (!old || record.at >= old.at) merged[collection][id] = record;
      if (old && collection === 'readings' && (old.complete || record.complete)) {
        merged[collection][id] = { ...merged[collection][id], complete: true };
      }
    }
  }
  return merged;
}

export const backup = data => JSON.stringify({ format: 'mandarin-studio', version: 1, data }, null, 2);
export const entryId = entry => JSON.stringify(entry.slice(0, 3));
export const accepted = (question, answer) => question.accepted.some(value =>
  value.normalize('NFKC').trim() === answer.normalize('NFKC').trim());

export function recommendation(record) {
  if (record.good >= 5 && record.good >= record.bad * 3 && record.interval >= 7) return 'Mastered';
  if (record.good >= 2 && record.good > record.bad) return 'Familiar';
  return record.good || record.bad || record.lookups >= 2 ? 'Learning' : 'Unfamiliar';
}

export function updateWord(record, label, level, action, now = Date.now()) {
  const next = { lookups: 0, good: 0, bad: 0, due: 0, interval: 0, mastery: null, ...record,
    label, level: level || record?.level || '', at: now };
  if (action === 'lookup') next.lookups++;
  if (action === 'correct' || action === 'incorrect') {
    if (action === 'correct') {
      next.good++;
      next.interval = Math.min(90, next.interval ? Math.ceil(next.interval * 1.8) : 1);
    } else {
      next.bad++;
      next.interval = 0;
    }
    next.due = now + (next.interval ? next.interval * 86_400_000 : 600_000);
  }
  if (MASTERY.includes(action)) next.mastery = action;
  return next;
}
