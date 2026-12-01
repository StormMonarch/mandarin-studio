import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Lexicon, tones } from '../src/lexicon.js';
import { emptyPersonal, parseBackup, backup, mergePersonal, updateWord, recommendation, accepted } from '../src/model.js';
import { PRACTICE_MODES, practiceQueue } from '../src/practice.js';
import { validatePack, validManifest, questions } from '../src/validate.js';

const dictionary = [['考虑','考慮','kao3 lü4',['to consider']],['考','考','kao3',['test']],
  ['虑','慮','lu:4',['to think']],['重庆','重慶','Chong2 qing4',['Chongqing']]];
test('tone marks follow standard vowel placement and preserve neutral syllables', () => {
  assert.equal(tones('kao3 lü4 shui3 dou1 nu:3 ma5'), 'kǎo lǜ shuǐ dōu nǚ ma');
});
test('dictionary indexes scripts and searches pinyin and English', () => {
  const lexicon = new Lexicon(dictionary);
  assert.equal(lexicon.get('考慮')[0], dictionary[0]);
  assert.deepEqual(lexicon.search('kao3 lü4'), [dictionary[0]]);
  assert.deepEqual(lexicon.search('consider'), [dictionary[0]]);
});
test('segmentation keeps alternative matches and falls back to single characters', () => {
  const parts = new Lexicon(dictionary).split('考虑考！㐀');
  assert.deepEqual(parts.map(p => p.word), ['考虑', '考', '！', '㐀']);
  assert.deepEqual(parts[0].choices, ['考']);
  assert.equal(parts[3].entries.length, 0);
});
test('typed choices accept normalized text and alternative answers', () => {
  assert.ok(accepted({ accepted:['茶','水'] }, ' 水 '));
  assert.equal(accepted({ accepted:['茶','水'] }, '牛奶'), false);
});
test('lookup activity alone never marks a word familiar and recall schedules reviews', () => {
  let word = updateWord(undefined,'茶','1','lookup',1000);
  for (let n = 0; n < 10; n++) word = updateWord(word,'茶','1','lookup',1000);
  assert.equal(recommendation(word),'Learning');
  for (let n = 0; n < 5; n++) word = updateWord(word,'茶','1','correct',1000);
  assert.equal(recommendation(word),'Mastered');
  assert.ok(word.due > 1000);
  word = updateWord(word,'茶','1','incorrect',1000);
  assert.equal(word.interval,0);
  assert.equal(word.due,601000);
});
test('backup is validated before merge and keeps completed history', () => {
  const current = emptyPersonal();
  current.readings.one = { at:10, position:1, title:'茶',complete:true,level:'1' };
  const next = emptyPersonal();
  next.readings.one = { at:20, position:3, title:'茶',complete:false,level:'1' };
  const content = parseBackup(backup(next));
  const merged = mergePersonal(current,content);
  assert.deepEqual(merged.readings.one,{ ...next.readings.one,complete:true });
  assert.throws(() => parseBackup('{"format":"mandarin-studio","version":2,"data":{}}'));
  assert.throws(() => parseBackup(backup({ ...next, attempts:{ bad:{} } })));
});
test('all generated packs validate and incompatible content is rejected', () => {
  const manifest = JSON.parse(readFileSync('public/resources/manifest.json'));
  assert.ok(validManifest(manifest));
  assert.equal(manifest.packs.length, 8);
  for (const meta of manifest.packs) {
    const pack = JSON.parse(gunzipSync(readFileSync('public/resources/' + meta.path)));
    assert.equal(validatePack(pack,meta),pack);
    assert.throws(() => validatePack({ ...pack, schema:2 },meta));
    for (const lesson of pack.lessons ?? []) assert.equal(questions(lesson, pack.level).length, 4);
  }
});

test('every band has 1,000 exercises per activity and retains the earlier release', () => {
  const { packs } = JSON.parse(readFileSync('public/resources/manifest.json'));
  const bands = packs.filter(pack => pack.id.startsWith('hsk-')).map(meta =>
    JSON.parse(gunzipSync(readFileSync('public/resources/' + meta.path))));
  assert.equal(bands.length, 7);
  for (const pack of bands) {
    assert.equal(pack.practice.length, 1000);
    const older = JSON.parse(gunzipSync(readFileSync('public/resources/' + pack.id + '.1.1.0.json.gz')));
    assert.deepEqual(pack.practice.slice(0, older.practice.length), older.practice);
  }
  for (const mode of PRACTICE_MODES) {
    const questions = practiceQueue(bands, mode, []);
    assert.equal(questions.length, 7000);
    assert.equal(new Set(questions.map(question => question.id)).size, 7000);
    const prompts = questions.map(question => JSON.stringify(
      question.kind === 'match' ? [...question.pairs].sort() : [question.prompt, question.instruction, question.pronunciation]));
    assert.equal(new Set(prompts).size, 7000);
    const [question] = questions;
    const attempt = { question, at:1, answer:'test', correct:false };
    const personal = emptyPersonal();
    personal.attempts.a = attempt;
    assert.deepEqual(parseBackup(backup(personal)).attempts.a, attempt);
    assert.equal(practiceQueue(bands, mode, [attempt]).at(-1).id, question.id);
  }
  const original = JSON.parse(gunzipSync(readFileSync('public/resources/hsk-1.1.0.0.json.gz')));
  const originalMeta = { id:original.id, version:original.version, vocabulary:300, readings:2, exercises:8 };
  assert.equal(validatePack(original, originalMeta), original);
  assert.deepEqual(practiceQueue([original], 'reading', []), []);
});
