import { PRACTICE_MODES, practiceQueue } from './practice.js';
import { read, write, clear, remove } from './db.js';
import { installed, unpack, savedCatalog, refreshCatalog, install, uninstall } from './packs.js';
import { questions } from './validate.js';
import { Lexicon, tones, han, normalize } from './lexicon.js';
import { LEVELS, MASTERY, emptyPersonal, parseBackup, backup, mergePersonal, entryId, accepted,
  recommendation, updateWord } from './model.js';
import { el, icon, btn, link, pill, box, row, muted, field, select, formatBytes, band, date, shuffle, replace } from './ui.js';

const main = document.querySelector('#main');
const popup = document.querySelector('#lookup');
const confirmBox = document.querySelector('#confirm');
const status = document.querySelector('#status');
const navigation = [['home','Home','home'], ['learn','Learn','book'], ['dictionary','Dictionary','search'],
  ['saved','Saved','bookmark'], ['progress','Progress','chart']];
const modes = [['reading','Reading','book'], ['blank','Fill in the blank','pen'], ['match','Sentence matching','match'],
  ['vocabulary','Vocabulary','layers']];
const descriptions = {
  reading:'Read at your own pace and check what you understood.',
  blank:'Find the word that makes sense in context.',
  match:'Connect sentences with their meanings.',
  vocabulary:'Browse the words introduced at each HSK level.',
};
const state = {
  personal: emptyPersonal(), packs: new Map(), metadata: new Map(), lexicon: new Lexicon(), levels: new Map(),
  catalog: null, registration: null, filter: { topic:'', completion:'' }, savedFilter: { query:'', level:'', mastery:'', sort:'recent', period:0 },
  mistakeFilter: { level:'', kind:'', topic:'' }, downloads: null, selectedPacks: new Set(),
};
let saves = Promise.resolve();
let noticeTimer;
let session = null;
let selectionTimer;
let source = {};

function notice(message) {
  status.textContent = message;
  status.classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => status.classList.remove('visible'), 3800);
}

function save() {
  const snapshot = structuredClone(state.personal);
  saves = saves.catch(() => {}).then(() => write('personal', 'data', snapshot));
  saves.catch(() => notice('Personal data could not be saved. Export a backup before closing.'));
  return saves;
}
function safe(task) { return async (...args) => { try { await task(...args); } catch (error) { notice(error.message); } }; }
function route() { return location.hash.replace(/^#\/?/, '').split('/').map(part => {
  try { return decodeURIComponent(part); } catch { return ''; }
}); }
const go = (path) => { location.hash = '/' + path; };
const record = (entry, level, action) => {
  const id = entryId(entry);
  state.personal.words[id] = updateWord(state.personal.words[id], entry[0], level, action);
  return state.personal.words[id];
};
const packName = id => id === 'dictionary' ? 'Chinese–English dictionary' : band(id.slice(4)) + ' learning pack';
const isSelected = level => !state.personal.prefs.levels.length || state.personal.prefs.levels.includes(level);
const levelOptions = [['','All levels'], ...LEVELS.map(l => [l, band(l)])];
const stats = () => Object.values(state.personal.attempts);
const recent = () => Object.entries(state.personal.readings).sort((a,b) => b[1].at - a[1].at);
const installedLessons = () => [...state.packs.values()].flatMap(pack =>
  (pack.lessons ?? []).map(lesson => ({ ...lesson, level: pack.level })));
const lessonFor = id => installedLessons().find(lesson => lesson.id === id);
const toDetail = (id, mode = 'reading') => 'lesson/' + id + '/' + mode;
const offline = () => Boolean(navigator.serviceWorker?.controller);
const cachePrefix = () => 'mandarin-studio:' + (state.registration?.scope ?? new URL('../', import.meta.url).href) + ':';

function setIndex() {
  state.lexicon = new Lexicon(state.packs.get('dictionary')?.entries);
  state.levels = new Map();
  for (const level of LEVELS) for (const [word, traditional] of state.packs.get('hsk-' + level)?.vocabulary ?? []) {
    for (const form of new Set([word, traditional].filter(Boolean))) {
      const bands = state.levels.get(form) ?? [];
      if (!bands.includes(level)) state.levels.set(form, [...bands, level]);
    }
  }
}

function wordText(value, className = '', context = source, highlight = false) {
  const node = el('span', { class: 'lookup-text ' + className, lang: 'zh-Hans',
    tabIndex: 0, role: 'group', 'aria-label': 'Chinese text. Enter to look up this text.' });
  node.addEventListener('click', event => {
    if (!window.getSelection()?.isCollapsed) return;
    const token = event.target.closest('[data-word]');
    if (token || han.test(value)) lookup(token?.dataset.word ?? value, context);
  });
  node.addEventListener('keydown', event => {
    if (event.key === 'Enter' && han.test(value)) {
      event.preventDefault();
      lookup(value, context);
    }
  });
  node.context = context;
  for (const token of state.lexicon.split(value)) {
    if (!han.test(token.word)) node.append(token.word);
    else {
      const entry = token.entries[0];
      const word = entry && state.personal.words[entryId(entry)];
      const unfamiliar = !word || ['Unfamiliar', 'Learning'].includes(word.mastery ?? recommendation(word));
      node.append(el('span', { 'data-word': token.word, class: highlight && unfamiliar ? 'unfamiliar' : '' }, token.word));
    }
  }
  node.originalText = value;
  return node;
}
const pinyinText = reading => el('span', { class:'pinyin', lang:'zh-Latn-pinyin' }, tones(reading));

function wordChip(word, readings, context = source) {
  const pronunciation = [...new Set(readings.filter(Boolean).map(tones))].join(' / ');
  return el('span', { class:'chip word-chip' }, wordText(word, '', context),
    pronunciation && pinyinText(pronunciation));
}

function interactive(value, className = '') { return han.test(value) ? wordText(value, className) : value; }

document.addEventListener('selectionchange', () => {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(() => {
    const old = document.querySelector('#selection-action');
    old?.remove();
    const selection = getSelection();
    const anchor = selection?.anchorNode?.parentElement?.closest('.lookup-text');
    const text = selection?.toString().trim();
    if (!anchor || !text || !han.test(text)) return;
    const action = btn('Look up selection', () => {
      selection.removeAllRanges();
      action.remove();
      lookup(text, anchor.context);
    }, 'button primary selection-action', { id:'selection-action' });
    action.addEventListener('pointerdown', event => event.preventDefault());
    (popup.open ? popup : document.body).append(action);
  }, 250);
});

function lessonExamples(entry) {
  const word = entry[0];
  return installedLessons().filter(lesson => lesson.targets.includes(word)).slice(0, 2);
}
function entryCard(entry, context = {}, track = false) {
  const id = entryId(entry);
  const bands = state.levels.get(entry[0]) ?? [];
  const level = bands[0] || state.personal.words[id]?.level || '';
  if (track) { record(entry, level, 'lookup'); save(); }
  const selected = state.personal.saved[id];
  const word = state.personal.words[id];
  const mastery = word ? word.mastery ?? recommendation(word) : 'Unfamiliar';
  const example = lessonExamples(entry);
  const card = box(
    row(wordText(entry[0], 'entry-head', context), entry[1] !== entry[0] && wordText(entry[1], 'muted', context), (bands.length ? bands : [level].filter(Boolean)).map(l => pill(band(l)))),
    el('p', {}, pinyinText(entry[2])),
    el('ul', { class:'definitions' }, entry[3].map(value => el('li', {}, interactive(value)))),
    example.map(lesson => el('details', {}, el('summary', {}, 'Example from ' + lesson.topic.toLowerCase()),
      wordText(lesson.text, 'example', { title:lesson.title, text:lesson.text }), muted(lesson.translation))),
    row(btn(selected ? 'Saved ✓' : 'Save word', () => {
      if (state.personal.saved[id]) return;
      const sentence = context.text?.match(/[^。！？\n]+[。！？]?/gu)?.find(part => part.includes(entry[0]) || part.includes(entry[1]));
      state.personal.saved[id] = { entry, level, note:'', source:context.title ?? '',
        context:sentence ?? context.text ?? '', at:Date.now() };
      record(entry, level, 'seen'); save(); notice('Added to saved vocabulary.');
      card.replaceWith(entryCard(entry, context));
    }, selected ? 'button' : 'button primary'),
    field('Mastery', select(MASTERY.map(level => [level, level]), mastery, event => {
      record(entry, level, event.target.value); save(); notice('Mastery updated.');
    }))),
  );
  return card;
}

function lookup(value, context = {}) {
  const text = value.trim();
  if (!text || !han.test(text)) return;
  const exact = state.lexicon.get(text);
  const saved = Object.values(state.personal.saved).map(item => item.entry).filter(entry => entry.slice(0, 2).includes(text));
  const hits = exact.length ? exact : saved;
  const segments = state.lexicon.split(text);
  const breakdown = el('div', { class:'lookup-breakdown' }, segments.filter(segment => han.test(segment.word)).map(segment => {
    const entry = segment.entries[0];
    return el('div', { class:'segment' }, btn(segment.word, () => {
      if (segment.word !== text) lookup(segment.word, context);
    }, 'text-link', { disabled:segment.word === text, lang:'zh' }),
    entry ? el('span', {}, tones(entry[2]), ' · ', interactive(entry[3][0] ?? '')) : muted('No local entry'),
    segment.choices.length > 0 && row(segment.choices.map(word => btn(word, () => lookup(word, context), 'chip'))));
  }));
  replace(popup, row(el('h2', { id:'lookup-title' }, 'Dictionary lookup'), btn('Close', () => popup.close())),
    wordText(text, 'selection-title', context),
    hits.length ? hits.map((entry, i) => entryCard(entry, context, i === 0)) : null,
    !hits.length && state.lexicon.entries.length ? el('section', {}, el('h3', {}, 'Word-by-word breakdown'), breakdown) : null,
    hits.length && segments.some(segment => segment.choices.length)
      ? el('details', {}, el('summary', {}, 'Alternative matches'), breakdown) : null,
    !state.lexicon.entries.length ? muted('Download the dictionary for offline lookup. Saved definitions are still available.') : null,
    !state.lexicon.entries.length ? link('Storage & downloads', 'settings', 'button') : null);
  if (context.translation && context.text === text) popup.append(box(el('h3', {}, 'Authored passage translation'),
    el('p', {}, context.translation)));
  if (!popup.open) popup.showModal();
  popup.scrollTop = 0;
}

function ask(title, detail, actionLabel, run, destructive = true) {
  confirmBox.replaceChildren(el('h2', { id:'confirm-title' }, title), el('p', {}, detail),
    row(btn('Cancel', () => confirmBox.close()), btn(actionLabel, safe(async () => {
      confirmBox.close(); await run();
    }), destructive ? 'button danger' : 'button primary')));
  confirmBox.showModal();
}

function heading(title, subtitle, action) {
  return el('header', { class:'page-heading' }, el('div', {}, el('h1', {}, title), subtitle && muted(subtitle)), action);
}
function titleRow(title, action) { return el('div', { class:'section-heading' }, el('h2', {}, title), action); }
function levelFilter() {
  return el('div', { class:'level-filter', 'aria-label':'HSK levels' },
    [['','All levels'], ...LEVELS.map(level => [level, band(level)])].map(([level, label]) => btn(label, () => {
      const current = state.personal.prefs.levels;
      state.personal.prefs.levels = !level ? [] : current.includes(level) ? current.filter(value => value !== level) : [...current, level];
      const newlySelected = level && !current.includes(level);
      if (newlySelected) {
        state.personal.prefs.excludedLevels = state.personal.prefs.excludedLevels.filter(value => value !== level);
      }
      save(); render();
      if (newlySelected) optedInDownloads();
      main.querySelector('[data-level="' + level + '"]')?.focus();
    }, 'chip', { 'aria-pressed':level ? state.personal.prefs.levels.includes(level) : !state.personal.prefs.levels.length,
      'data-level':level })));
}
function tile(title, description, path, graphic) {
  return link([el('span', { class:'tile-icon' }, icon(graphic)), el('span', { class:'tile-copy' },
    el('strong', {}, title), el('span', {}, description)), icon('arrow')], path, 'tile');
}

function home() {
  const last = recent().find(([id]) => lessonFor(id));
  const packs = state.metadata.size;
  return [
    el('section', { class:'hero' }, el('div', { class:'hero-copy' },
      el('span', { class:'hero-hanzi', lang:'zh' }, '每日中文'),
      el('h1', {}, 'Mandarin', el('br'), 'Studio'),
      el('p', {}, 'Read, explore, and make Mandarin yours.'),
      link([last ? 'Continue reading' : 'Start learning', icon('arrow')], last ? toDetail(last[0]) : 'learn', 'button hero-button'))),
    el('section', { class:'home-section' }, titleRow('Your study levels'), levelFilter()),
    el('section', { class:'home-section' }, titleRow('Choose a practice', link('Explore library →', 'learn')),
      el('div', { class:'tiles' }, modes.slice(0, 3).map(([mode,label,graphic]) => tile(label === 'Reading' ? 'Reading comprehension' : label,
        descriptions[mode], 'learn/' + mode, graphic)))),
    el('section', { class:'home-section' }, titleRow('Your workspace'),
      el('div', { class:'tiles' }, [
        tile('Personal reading', 'Read your own Chinese text.', 'personal', 'book'),
        tile('Vocabulary review', 'Revisit saved words at your pace.', 'review', 'bookmark'),
        tile('Mistake review', 'Try questions you missed again.', 'mistakes', 'pen'),
      ])),
    box(titleRow('Offline resources', link('Manage downloads →', 'settings')), muted(packs ?
      packs + ' of 8 optional resources installed.' : 'Choose a dictionary and learning packs to study offline.')),
    last && box(titleRow('Recently opened'), recent().slice(0, 4).map(([id, record]) => row(interactive(record.title),
      lessonFor(id) ? link('Continue', toDetail(id)) : link('Download pack', 'settings')))),
  ];
}

function practicePacks() {
  return [...state.packs.values()].filter(pack => pack.practice?.length && isSelected(pack.level));
}

function practiceScreen(mode) {
  if (!PRACTICE_MODES.includes(mode)) return learn();
  const label = { reading:'Reading practice', blank:'Fill-in-the-blank practice', match:'Sentence matching practice',
    vocabulary:'Vocabulary practice' }[mode];
  const queue = practiceQueue(practicePacks(), mode, stats());
  const previous = new Set(stats().map(attempt => attempt.question.id));
  let index = 0;
  let passed = 0;
  const activity = el('div', { class:'practice-session' });
  function draw(focus = false) {
    const question = queue[index];
    replace(activity,
      row(pill(band(question.level)), muted('Exercise ' + (index + 1) + ' of ' + queue.length),
        pill(previous.has(question.id) ? 'Review' : 'New')),
      questionCard(question, {}, () => { if (!previous.has(question.id)) { previous.add(question.id); passed++; } }),
      row(btn(index === queue.length - 1 ? 'Start another round' : 'Next exercise', () => {
        if (index === queue.length - 1) {
          notice(passed + ' new exercises attempted this round.');
          passed = 0;
        }
        index = (index + 1) % queue.length;
        draw(true);
      }, 'button primary')));
    if (focus) {
      activity.focus({ preventScroll:true });
      window.scrollTo(0, 0);
    }
  }
  activity.tabIndex = -1;
  if (queue.length) draw();
  return [link('← Learning library', 'learn/' + mode), heading(label,
    'Start with exercises you haven’t tried, then revisit earlier ones.'),
    queue.length ? activity : box(muted('Download or update a learning pack for your selected HSK levels.'),
      link('Storage & downloads', 'settings', 'button primary'))];
}

function learn(mode = 'reading') {
  if (!modes.some(item => item[0] === mode)) mode = 'reading';
  const topics = [...new Set(installedLessons().map(lesson => lesson.topic))];
  const found = installedLessons().filter(lesson => isSelected(lesson.level) && (!state.filter.topic || lesson.topic === state.filter.topic) &&
    (!state.filter.completion || (mode === 'reading' ? Boolean(state.personal.readings[lesson.id]?.complete)
      : stats().some(attempt => attempt.correct && attempt.question.id === lesson.id + ':' + mode)) === (state.filter.completion === 'complete')));
  const content = mode === 'vocabulary' ? vocabularyList() : found.length ? el('div', { class:'lesson-grid' }, found.map(lesson =>
    box(row(pill(band(lesson.level)), pill(lesson.topic)), el('h3', {}, wordText(lesson.title, '', { title:lesson.title, text:lesson.text })),
      muted(lesson.text.length + ' characters · ' + (mode === 'reading' ? lesson.questions.length + ' questions' : descriptions[mode])),
      link([mode === 'reading' ? 'Open reading' : 'Start practice', icon('arrow')], toDetail(lesson.id, mode), 'button')))) :
    box(el('h3', {}, 'No lessons in this view'), muted('Adjust your filters or download a learning pack.'), link('View downloads', 'settings', 'button primary'));
  const available = practicePacks().reduce((count, pack) => count + pack.practice.length, 0);
  return [heading('Learn', 'Read and practice across the levels you choose.'), levelFilter(),
    el('nav', { class:'subnav', 'aria-label':'Practice type' }, modes.map(([id,label]) =>
      el('a', { href:'#/learn/' + id, 'aria-current':id === mode ? 'page' : null }, label))),
    box(el('h2', {}, 'Practice bank'),
      muted(available ? available + ' exercises for your selected levels in this activity.'
        : 'Download or update an HSK pack to access the exercise bank offline.'),
      available ? link(['Start practice', icon('arrow')], 'practice/' + mode, 'button primary')
        : link('Storage & downloads', 'settings', 'button')),
    mode !== 'vocabulary' && row(field('Topic', select([['','All topics'], ...topics.map(topic => [topic,topic])], state.filter.topic, e => {
      state.filter.topic = e.target.value; render();
    })), field('Status', select([['','Any status'],['complete','Completed'],['incomplete','Incomplete']], state.filter.completion, e => {
      state.filter.completion = e.target.value; render();
    }))),
    content];
}

function vocabularyList() {
  const inventory = [...state.packs.values()].filter(pack => pack.level && isSelected(pack.level))
    .flatMap(pack => pack.vocabulary.map(item => [...item, pack.level]));
  const results = el('div', { class:'list' });
  const query = el('input', { type:'search', placeholder:'汉字, pinyin, or English', 'aria-label':'Search vocabulary' });
  let limit = 45;
  const cumulative = el('input', { type:'checkbox' });
  const update = () => {
    const q = query.value.trim();
    const selected = state.personal.prefs.levels.map(level => LEVELS.indexOf(level));
    const source = cumulative.checked && selected.length ? [...state.packs.values()]
      .filter(pack => pack.level && LEVELS.indexOf(pack.level) <= Math.max(...selected))
      .flatMap(pack => pack.vocabulary.map(item => [...item, pack.level])) : inventory;
    const rows = q ? source.filter(([word, traditional, pinyin]) =>
      word.includes(q) || traditional.includes(q) || (!han.test(q) && (Boolean(normalize(q)) && normalize(pinyin).includes(normalize(q)) ||
      state.lexicon.get(word).some(entry => entry[3].some(definition => definition.toLowerCase().includes(q.toLowerCase())))))) : source;
    replace(results, muted(rows.length + ' syllabus entries'),
      rows.slice(0, limit).map(([word, traditional, pinyin, id, level]) =>
        el('div', { class:'list-row' }, wordText(word, 'entry-head'), pinyinText(pinyin), pill(band(level)),
          btn('Look up', () => lookup(word), 'text-link'))),
      rows.length > limit ? btn('Show more', () => { limit += 45; update(); }) : null);
  };
  query.addEventListener('input', () => { limit = 45; update(); });
  cumulative.addEventListener('change', update);
  update();
  return box(row(query, field('Include earlier downloaded levels', cumulative)), results,
    !inventory.length && link('Download a learning pack', 'settings'));
}

function questionCard(q, context = {}, onAttempt) {
  const card = box();
  let choice = '';
  let pairs = new Map();
  let active = -1;
  let submitted = false;
  let options = shuffle(q.options);
  const feedback = el('div', { role:'status', class:'feedback' });
  const form = el('form', { class:'exercise-form' });
  const response = el('div', { class:'responses' });
  function draw() {
    feedback.replaceChildren();
    if (q.kind === 'match') {
      response.replaceChildren(
        el('div', { class:'match-columns' },
          el('div', {}, q.pairs.map(([prompt], index) => el('div', { class:'answer' },
            btn(pairs.has(index) ? '✓' : String(index + 1), () => { active = index; draw(); }, 'answer-button',
              { 'aria-label':'Select sentence ' + (index + 1), 'aria-pressed':active === index }),
            interactive(prompt), pairs.has(index) ? pill(pairs.get(index)) : null))),
          el('div', {}, options.map((option, index) => el('div', { class:'answer' },
            btn(String.fromCharCode(65 + index), () => {
              if (active < 0) return notice('Select a sentence first.');
              for (const [key,value] of pairs) if (value === option) pairs.delete(key);
              pairs.set(active, option); active = -1; draw();
            }, 'answer-button', { 'aria-label':'Match option ' + String.fromCharCode(65 + index) }), interactive(option))))));
    } else {
      replace(response, options.map((option, index) => el('div', { class:'answer' },
        btn(String.fromCharCode(65 + index), () => {
          choice = option;
          for (const button of response.querySelectorAll('.answer-button')) button.setAttribute('aria-pressed', button.dataset.choice === option);
        }, 'answer-button', { 'data-choice':option, 'aria-label':'Select answer ' + String.fromCharCode(65 + index), 'aria-pressed':choice === option }),
        interactive(option))));
      if (['blank','recall'].includes(q.kind)) response.append(field('Or type your answer',
        el('input', { placeholder:'输入答案', onInput:e => { choice = e.target.value; } })));
    }
  }
  const submit = el('button', { type:'submit', class:'button primary' }, 'Check answer');
  const retry = btn('Try again', () => {
    submitted = false; choice = ''; pairs = new Map(); active = -1; options = shuffle(q.options);
    submit.disabled = false; draw();
  });
  retry.hidden = true;
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submitted) return;
    if (q.kind === 'match' ? pairs.size !== q.pairs.length : !choice.trim()) return notice('Complete the answer before checking.');
    const correct = q.kind === 'match' ? q.pairs.every((pair, index) => pairs.get(index) === pair[1]) : accepted(q, choice);
    const answer = q.kind === 'match' ? q.pairs.map(([p],i) => p + ' → ' + pairs.get(i)).join(' / ') : choice;
    state.personal.attempts[crypto.randomUUID()] = { question:q, answer, correct, at:Date.now() };
    if (q.word && state.personal.saved[q.word]) {
      const item = state.personal.saved[q.word];
      record(item.entry, item.level, correct ? 'correct' : 'incorrect');
    } else if (q.kind === 'blank') {
      const entry = state.lexicon.get(q.accepted[0])[0];
      if (entry) record(entry, q.level, correct ? 'correct' : 'incorrect');
    }
    save();
    onAttempt?.();
    submitted = true; submit.disabled = true; retry.hidden = false;
    feedback.replaceChildren(el('strong', {}, correct ? 'Correct' : 'Needs another look'),
      el('p', {}, interactive(q.explanation)),
      q.kind === 'match' ? el('ul', {}, q.pairs.map(pair => el('li', {}, interactive(pair[0]), ' — ', interactive(pair[1]))))
        : el('p', {}, 'Accepted answer: ', interactive(q.accepted.join(' / '))));
    feedback.className = 'feedback ' + (correct ? 'correct' : 'incorrect');
  });
  draw();
  card.append(el('h3', {}, han.test(q.prompt) ? wordText(q.prompt, '', context) : q.prompt));
  if (q.instruction) card.append(el('p', {}, interactive(q.instruction)));
  if (q.pronunciation) card.append(el('p', {}, pinyinText(q.pronunciation)));
  card.append(form);
  if (q.sources?.length) card.append(el('details', {}, el('summary', {}, 'Tatoeba sentence credits'),
    muted('Sentences and translations by the contributors listed on Tatoeba.'),
    el('ol', {}, q.sources.map(([chinese, english]) => el('li', {},
      el('a', { href:'https://tatoeba.org/en/sentences/show/' + chinese, target:'_blank', rel:'noopener noreferrer' }, 'Chinese sentence'),
      ' · ', el('a', { href:'https://tatoeba.org/en/sentences/show/' + english, target:'_blank', rel:'noopener noreferrer' }, 'English translation'))))));
  form.append(response, row(submit, retry), feedback);
  return card;
}

function lessonScreen(id, mode) {
  const lesson = lessonFor(id);
  if (!lesson) return [heading('Learning pack needed'), box(muted('Download the corresponding pack to open this lesson.'),
    link('Storage & downloads', 'settings', 'button primary'))];
  const ctx = { title:lesson.title, text:lesson.text, translation:lesson.translation };
  source = ctx;
  const reading = mode !== 'blank' && mode !== 'match';
  if (reading) {
    const previous = state.personal.readings[id];
    if (!session || session.id !== id) {
      session = { id, restore: previous?.position ?? 0 };
      state.personal.readings[id] = { at:Date.now(), position:previous?.position ?? 0, title:lesson.title,
        level:lesson.level, complete:Boolean(previous?.complete) };
      for (const target of lesson.targets) {
        const entry = state.lexicon.get(target)[0];
        if (entry) record(entry, state.levels.get(target)?.[0] ?? '', 'seen');
      }
      save();
    }
  }
  const qs = questions(lesson, lesson.level).filter(q => reading ? q.kind === 'choice' : q.kind === mode);
  return [link('← Learning library', 'learn/' + (reading ? 'reading' : mode)), row(pill(band(lesson.level)), pill(lesson.topic)),
    heading(wordText(lesson.title, 'lesson-title', ctx)),
    reading && box(el('article', { class:'reading-text' }, wordText(lesson.text, '', ctx)),
      el('details', { open:state.personal.prefs.pinyin }, el('summary', {}, 'Written pinyin'), muted(lesson.pinyin)),
      el('details', {}, el('summary', {}, 'English translation'), el('p', {}, lesson.translation)),
      el('details', {}, el('summary', {}, 'Grammar in context'), el('p', {}, interactive(lesson.grammar))),
      row(lesson.targets.map(word => {
        const vocabulary = state.packs.get('hsk-' + lesson.level)?.vocabulary ?? [];
        const readings = vocabulary.filter(([form]) => form === word).map(([, , reading]) => reading);
        return wordChip(word, readings.length ? readings : state.lexicon.get(word).map(entry => entry[2]), ctx);
      }))),
    titleRow(reading ? 'Comprehension' : mode === 'match' ? 'Sentence matching' : 'Fill in the blank'),
    qs.map(q => questionCard(q, ctx)),
    reading && btn(state.personal.readings[id].complete ? 'Reading completed ✓' : 'Mark reading complete', e => {
      state.personal.readings[id].complete = true; save(); e.currentTarget.textContent = 'Reading completed ✓';
    }, 'button primary')];
}

function dictionary() {
  const entries = state.lexicon.entries.length;
  const results = el('div', { class:'list' });
  const input = el('input', { type:'search', 'aria-label':'Search dictionary', placeholder:'Search Chinese, pinyin, or English…' });
  let timer;
  function draw() {
    const query = input.value.trim();
    const found = query ? state.lexicon.search(query) : [];
    if (!query) {
      const words = Object.values(state.personal.words).filter(word => word.lookups).sort((a,b) => b.at - a.at);
      results.replaceChildren(words.length ? el('h2', {}, 'Recent lookups') : muted('Search a word or open a Chinese passage to start exploring.'),
        ...[...new Set(words.map(w => w.label))].slice(0, 12).map(word =>
          wordChip(word, state.lexicon.get(word).map(entry => entry[2]))));
    } else {
      results.replaceChildren(...(found.length ? found.map(entry => el('div', { class:'list-row' },
        wordText(entry[0], 'entry-head'), pinyinText(entry[2]), el('span', {}, interactive(entry[3][0] ?? '')),
        btn('Definition', () => lookup(entry[0]), 'text-link'))) : [
        muted('No exact results.'), han.test(query) && btn('Break down this text', () => lookup(query), 'button')].filter(Boolean)));
    }
  }
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 180); });
  draw();
  return [heading('Dictionary', 'Look up simplified or traditional Chinese, written pinyin, and English.'),
    entries ? box(field('Dictionary search', input), results) : box(el('h2', {}, 'Dictionary download needed'),
      muted('Install CC-CEDICT to look up Chinese text offline.'), link('View download', 'settings', 'button primary'))];
}

function savedScreen() {
  const filter = state.savedFilter;
  const results = el('div', { class:'lesson-grid' });
  function update() {
    const q = filter.query.trim().toLowerCase();
    const records = Object.entries(state.personal.saved).filter(([id, item]) => {
      const word = state.personal.words[id];
      const mastery = word ? word.mastery ?? recommendation(word) : 'Unfamiliar';
      return (!filter.level || item.level === filter.level) && (!filter.mastery || mastery === filter.mastery) &&
        (!filter.period || item.at > Date.now() - filter.period * 86400000) &&
        (!q || [...item.entry.slice(0, 3), tones(item.entry[2]), item.note, ...item.entry[3]].some(
          value => value.toLowerCase().includes(q)) || Boolean(normalize(q)) && normalize(item.entry[2]).includes(normalize(q)));
    }).sort((a,b) => filter.sort === 'word' ? a[1].entry[0].localeCompare(b[1].entry[0], 'zh')
      : filter.sort === 'lookups' ? (state.personal.words[b[0]]?.lookups ?? 0) - (state.personal.words[a[0]]?.lookups ?? 0)
        : b[1].at - a[1].at);
    results.replaceChildren(...(records.length ? records.map(([id,item]) => {
      const note = el('textarea', { rows:2, placeholder:'Add a personal note', 'aria-label':'Note for ' + item.entry[0] });
      note.value = item.note;
      return box(row(wordText(item.entry[0], 'entry-head'), item.level && pill(band(item.level))),
        pinyinText(item.entry[2]), el('p', {}, interactive(item.entry[3].join(' · '))),
        muted('Saved ' + date(item.at) + ' · ' + (state.personal.words[id]?.lookups ?? 0) + ' lookups'),
        item.context && el('details', {}, el('summary', {}, 'Original context'), interactive(item.source),
          el('p', {}, wordText(item.context, '', { title:item.source, text:item.context }))),
        note, row(btn('Save note', () => { item.note = note.value; save(); notice('Note saved.'); }),
          btn('Definition', () => lookup(item.entry[0], { title:item.source, text:item.context })),
          btn('Remove word', () => ask('Remove saved word?', 'This removes the saved definition and note from your vocabulary bank.',
            'Remove word', async () => { delete state.personal.saved[id]; await save(); update(); }))));
    }) : [box(muted('No saved words match. Open a definition to save a word.'))]));
  }
  update();
  return [heading('Saved', 'Your vocabulary, mistakes, and personal reading.'),
    el('div', { class:'tiles' }, tile('Vocabulary review', 'Practice written recall.', 'review', 'bookmark'),
      tile('Mistake review', 'Retry missed questions.', 'mistakes', 'pen'), tile('Personal reading', 'Read your own text.', 'personal', 'book')),
    box(row(field('Search saved words', el('input', { type:'search', value:filter.query, onInput:e => { filter.query = e.target.value; update(); } })),
      field('Level', select(levelOptions, filter.level, e => { filter.level = e.target.value; update(); })),
      field('Mastery', select([['','Any mastery'], ...MASTERY.map(name => [name,name])], filter.mastery,
        e => { filter.mastery = e.target.value; update(); })),
      field('Added', select([['0','Any time'],['7','Last week'],['30','Last month']], String(filter.period),
        e => { filter.period = Number(e.target.value); update(); })),
      field('Sort', select([['recent','Most recent'],['word','Chinese'],['lookups','Most looked up']], filter.sort,
        e => { filter.sort = e.target.value; update(); })))), results];
}

function review() {
  const allWords = Object.entries(state.personal.saved).sort((a,b) =>
    (state.personal.words[a[0]]?.due ?? 0) - (state.personal.words[b[0]]?.due ?? 0));
  const now = Date.now();
  const due = allWords.filter(([id]) => (state.personal.words[id]?.due ?? 0) <= now);
  const queue = el('div', { class:'lesson-grid' });
  function draw(list) {
    queue.replaceChildren(...list.slice(0, 12).map(([id,item]) => questionCard({
      id:'recall:' + id, word:id, kind:'recall', level:item.level, topic:'Vocabulary',
      prompt:(item.entry[3][0] ?? tones(item.entry[2])) + ' · ' + tones(item.entry[2]),
      options:[], accepted:[...new Set(item.entry.slice(0,2))],
      explanation:'Compare the meaning with ' + item.entry[0] + ' in context.',
    }, { title:item.source, text:item.context })));
  }
  draw(due);
  return [heading('Vocabulary review', 'Review reminders are optional. You can practice any saved word.'), box(
    muted(due.length + ' due · ' + allWords.length + ' saved'),
    row(btn('Due for review', () => draw(due)), btn('Practice any saved word', () => draw(allWords))),
    !allWords.length && link('Open dictionary', 'dictionary')), queue];
}

function mistakes() {
  const filter = state.mistakeFilter;
  const attempts = stats().sort((a,b) => b.at - a.at);
  const last = new Map();
  const wrong = new Map();
  for (const attempt of attempts) {
    if (!last.has(attempt.question.id)) last.set(attempt.question.id, attempt);
    if (!attempt.correct && !wrong.has(attempt.question.id)) wrong.set(attempt.question.id, attempt);
  }
  const topics = [...new Set([...wrong.values()].map(item => item.question.topic))];
  const results = [...wrong.values()].filter(({ question:q }) => (!filter.level || q.level === filter.level) &&
    (!filter.kind || q.kind === filter.kind) && (!filter.topic || q.topic === filter.topic));
  const kinds = [['','All exercises'],['choice','Reading'],['blank','Fill in the blank'],['match','Matching'],['recall','Vocabulary']];
  return [heading('Mistake review', 'Retry questions you missed, including questions from removed packs.'),
    box(row(field('Level', select(levelOptions, filter.level, e => { filter.level = e.target.value; render(); })),
      field('Exercise', select(kinds, filter.kind, e => { filter.kind = e.target.value; render(); })),
      field('Topic', select([['','All topics'], ...topics.map(t => [t,t])], filter.topic, e => { filter.topic = e.target.value; render(); })))),
    results.length ? results.map(({ question:q, answer, at }) => el('section', {},
      row(pill(last.get(q.id).correct ? 'Resolved' : 'To review'), muted(date(at)), el('span', {}, 'Previous answer: ', interactive(answer))),
      questionCard(q))) : box(muted('No mistakes match these filters.'))];
}

function personal(id) {
  const existing = Object.hasOwn(state.personal.imports, id) ? state.personal.imports[id] : null;
  const progress = state.personal.readings['personal:' + id];
  const context = existing && { title:existing.title, text:existing.text };
  const body = existing && el('article', { class:'reading-text personal-text' });
  if (body) {
    body.append(wordText(existing.text, '', context));
    const key = 'personal:' + id;
    source = context;
    if (!session || session.id !== key) {
      session = { id:key, restore:progress?.position ?? 0 };
      state.personal.readings[key] = { at:Date.now(), position:progress?.position ?? 0,
        title:existing.title, level:'', complete:false };
      save();
    }
  }
  const title = el('input', { required:true, maxlength:180, value:existing?.title ?? '' });
  const folder = el('input', { maxlength:100, value:existing?.folder ?? '' });
  const content = el('textarea', { rows:8, required:true, maxlength:100000 });
  content.value = existing?.text ?? '';
  const form = el('form', { onSubmit:safe(async event => {
    event.preventDefault();
    if (!title.value.trim() || !han.test(content.value)) return notice('Enter a title and some Chinese text.');
    const key = existing ? id : crypto.randomUUID();
    state.personal.imports[key] = { title:title.value.trim(), folder:folder.value.trim(), text:content.value.trim(), at:Date.now() };
    await save();
    if (existing) render(); else go('personal/' + key);
  }) }, field('Title', title), field('Folder (optional)', folder), field('Chinese text', content),
  el('button', { type:'submit', class:'button primary' }, 'Save passage'));
  const list = Object.entries(state.personal.imports).sort((a,b) =>
    a[1].folder.localeCompare(b[1].folder) || b[1].at - a[1].at);
  return existing ? [link('← Personal reading library', 'personal'), heading(interactive(existing.title), existing.folder),
    box(btn('Highlight unfamiliar words', event => {
      const show = event.currentTarget.getAttribute('aria-pressed') !== 'true';
      event.currentTarget.setAttribute('aria-pressed', String(show));
      body.replaceChildren(wordText(existing.text, '', context, show));
    }, 'button', { 'aria-pressed':false }), body),
    box(el('details', {}, el('summary', {}, 'Edit passage'), form),
      btn('Delete passage', () => ask('Delete this passage?', 'The imported text and its reading position will be removed.',
        'Delete passage', async () => {
          delete state.personal.imports[id]; delete state.personal.readings['personal:' + id];
          await save(); go('personal');
        }), 'button danger'))] :
    [heading('Personal reading', 'Keep your own Chinese articles and notes on this device.'),
      box(el('h2', {}, 'Import a passage'), form), box(el('h2', {}, 'Your passages'),
        list.length ? list.map(([key,item]) => el('div', { class:'list-row' }, interactive(item.title),
          item.folder && pill(item.folder), link('Open', 'personal/' + key, 'button'))) : muted('Your saved passages appear here.'))];
}

function progress() {
  const attempts = stats();
  const correct = attempts.filter(a => a.correct).length;
  const words = Object.values(state.personal.words);
  const mastered = words.filter(w => (w.mastery ?? recommendation(w)) === 'Mastered').length;
  const complete = recent().filter(([,r]) => r.complete).length;
  return [heading('Progress', 'Your reading, recall, and activity on this device.'),
    el('div', { class:'metric-grid' }, [['Readings completed',complete], ['Attempts',attempts.length],
      ['Accuracy',attempts.length ? Math.round(correct / attempts.length * 100) + '%' : '—'],
      ['Words mastered', mastered]].map(([label,value]) => box(el('strong', { class:'metric' }, value), muted(label)))),
    box(titleRow('Vocabulary mastery'), MASTERY.map(label => {
      const count = words.filter(w => (w.mastery ?? recommendation(w)) === label).length;
      return el('div', { class:'meter-row' }, el('span', {}, label), el('progress', { max:words.length || 1, value:count }), el('span', {}, count));
    }), muted(Object.keys(state.personal.saved).length + ' saved · ' + words.filter(w => w.lookups).length + ' looked up')),
    box(titleRow('By HSK level'), ...LEVELS.map(level => {
      const pack = state.metadata.get('hsk-' + level);
      const available = state.catalog?.packs.find(item => item.id === 'hsk-' + level);
      const known = words.filter(w => w.level === level);
      return el('div', { class:'list-row' }, pill(band(level)), el('span', {},
        (available?.vocabulary ?? pack?.vocabulary ?? '—') + ' available · ' + (pack?.vocabulary ?? 0) + ' downloaded · ' +
        known.length + ' tracked · ' + known.filter(w => ['Familiar','Mastered'].includes(w.mastery ?? recommendation(w))).length +
        ' familiar or mastered · ' + recent().filter(([,r]) => r.level === level && r.complete).length + ' completed readings'));
    })),
    box(titleRow('Recent activity'), recent().slice(0, 10).map(([id,item]) => el('div', { class:'list-row' }, interactive(item.title),
      muted(date(item.at)), link('Resume', id.startsWith('personal:') ? 'personal/' + id.slice(9) : toDetail(id)))),
    attempts.length ? el('p', {}, correct + ' correct · ' + (attempts.length - correct) + ' incorrect') : muted('Exercise results will appear here.'))];
}

async function download(ids, background = false) {
  if (state.downloads) return;
  const targets = state.catalog?.packs.filter(p => ids.includes(p.id));
  if (!targets?.length) return notice('Refresh the catalog before downloading.');
  const controller = new AbortController();
  state.downloads = { controller, done:0, total:targets.reduce((sum,p) => sum + p.bytes, 0), item:0, name:'' };
  if (!background || route()[0] === 'settings') render();
  else notice('Downloading your opted-in learning resources.');
  try {
    for (const meta of targets) {
      state.downloads.name = packName(meta.id);
      const pack = await install(meta, controller.signal, loaded => {
        state.downloads.item = loaded;
        updateDownloadProgress();
      });
      state.packs.set(pack.id, pack);
      state.metadata.set(pack.id, meta);
      state.selectedPacks.delete(pack.id);
      if (state.personal.prefs.excludedLevels.includes(pack.level)) {
        state.personal.prefs.excludedLevels = state.personal.prefs.excludedLevels.filter(level => level !== pack.level);
        save();
      }
      state.downloads.done += meta.bytes;
      state.downloads.item = 0;
    }
    notice('Resources ready for offline use.');
  } catch (error) {
    notice(error.name === 'AbortError' ? 'Download cancelled. Installed resources were preserved.'
      : error.name === 'QuotaExceededError' ? 'Browser storage is full. Remove a pack and try again.' : error.message);
  } finally {
    state.downloads = null;
    setIndex();
    if (!background || ['settings','home','learn','dictionary'].includes(route()[0])) render();
  }
}
function optedInDownloads() {
  if (!navigator.onLine || state.downloads) return;
  const prefs = state.personal.prefs;
  const changes = (state.catalog?.packs ?? []).filter(meta => {
    const current = state.metadata.get(meta.id);
    return current ? prefs.autoUpdates && current.version !== meta.version
      : prefs.autoLevels && meta.id.startsWith('hsk-') && prefs.levels.includes(meta.id.slice(4)) && !prefs.excludedLevels.includes(meta.id.slice(4));
  });
  if (changes.length) download(changes.map(meta => meta.id), true);
}

function updateDownloadProgress() {
  const d = state.downloads;
  const label = document.querySelector('#download-label');
  const bar = document.querySelector('#download-progress');
  if (label && d) label.textContent = d.name || 'Preparing download';
  if (bar && d) bar.value = d.done + d.item;
}
function removeResources(ids) {
  const bytes = ids.reduce((sum,id) => sum + (state.metadata.get(id)?.bytes ?? 0), 0);
  if (!bytes) return notice('No installed resources selected.');
  ask('Remove downloaded resources?', 'Estimated space recovered: ' + formatBytes(bytes) + '. Saved vocabulary, notes, and progress stay on this device.',
    'Remove resources', async () => {
      for (const id of ids) {
        await uninstall(id); state.packs.delete(id); state.metadata.delete(id); state.selectedPacks.delete(id);
        const level = id.slice(4);
        if (LEVELS.includes(level) && !state.personal.prefs.excludedLevels.includes(level)) {
          state.personal.prefs.excludedLevels.push(level);
        }
      }
      await save(); setIndex(); render(); notice('Resources removed.');
    });
}

function exportData() {
  const url = URL.createObjectURL(new Blob([backup(state.personal)], { type:'application/json' }));
  const anchor = el('a', { href:url, download:'mandarin-studio-backup.json' });
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function resetProgress(full) {
  ask(full ? 'Reset the entire application?' : 'Reset personal learning progress?',
    'Export a backup first if you want to keep your vocabulary, reading material, and exercise history.',
    full ? 'Reset application' : 'Reset progress', async () => {
      state.personal = emptyPersonal();
      await save();
      if (full) {
        await clear('packs'); await remove('catalog', 'current');
        state.packs.clear(); state.metadata.clear(); state.selectedPacks.clear(); state.catalog = null;
        setIndex();
      }
      render(); notice('Reset complete.');
    });
}
async function storageSummary(node) {
  const usage = await navigator.storage?.estimate?.().catch(() => null);
  const data = new TextEncoder().encode(backup(state.personal)).length;
  const imported = new TextEncoder().encode(JSON.stringify(state.personal.imports)).length;
  let shellBytes = 0;
  let temporary = 0;
  if ('caches' in window) for (const name of await caches.keys()) {
    if (!name.startsWith(cachePrefix())) continue;
    const cache = await caches.open(name);
    const files = await cache.keys();
    for (const request of files) {
      const response = await cache.match(request);
      const measured = Number(response?.headers.get('content-length')) || (await response?.blob())?.size || 0;
      if (name.endsWith(':temporary')) temporary += measured; else shellBytes += measured;
    }
  }
  const installedBytes = [...state.metadata.values()].reduce((sum,p) => sum + p.bytes, 0);
  const rows = [['Offline application caches', shellBytes], ['Downloaded dictionary and learning packs',installedBytes],
    ['Personal data (JSON estimate)',data], ['Imported passages (included in personal data)',imported],
    ['Temporary cache',temporary], ['In-memory download staging', state.downloads?.item ?? 0]];
  node.replaceChildren(...rows.map(([name,value]) => el('div', { class:'list-row' }, el('span', {}, name), pill(formatBytes(value)))),
    usage?.usage != null && usage?.quota != null ? muted('Browser origin estimate: ' + formatBytes(usage.usage) +
      ' used of ' + formatBytes(usage.quota) + ' quota. This is an estimate for this website.') :
      muted('Browser storage quota is unavailable. Measured resources total about ' + formatBytes(shellBytes + temporary + installedBytes + data) + '.'));
}

function settings() {
  const p = state.personal.prefs;
  const set = (key,value) => { p[key] = value; save(); applyPrefs(); };
  const packRows = [...new Map([...(state.catalog?.packs ?? []).map(meta => [meta.id,meta]),
    ...[...state.metadata].filter(([id]) => !state.catalog?.packs.some(meta => meta.id === id))]).values()];
  const storage = el('div');
  storageSummary(storage).catch(() => storage.replaceChildren(muted('Storage estimates are unavailable.')));
  const d = state.downloads;
  const importing = el('input', { type:'file', accept:'application/json,.json', 'aria-label':'Choose backup file',
    onChange:safe(async event => {
      const file = event.currentTarget.files[0];
      if (!file) return;
      if (file.size > 30 * 1024 * 1024) throw new Error('Choose a backup smaller than 30 MB.');
      const incoming = parseBackup(await file.text());
      const restore = async (replace) => {
        state.personal = replace ? incoming : mergePersonal(state.personal, incoming);
        await save(); render(); notice('Backup restored.');
      };
      confirmBox.replaceChildren(el('h2', { id:'confirm-title' }, 'Restore backup?'),
        muted('Merge keeps records from both backups and uses the newer record if they overlap. Replace overwrites your local personal data.'),
        row(btn('Cancel', () => confirmBox.close()), btn('Merge backup', safe(async () => { confirmBox.close(); await restore(false); }), 'button primary'),
          btn('Replace personal data', () => {
            confirmBox.close();
            ask('Replace all personal data?', 'Export your current progress first if you want to keep a copy.',
              'Replace data', () => restore(true));
          }, 'button danger')));
      confirmBox.showModal();
    }) });
  return [heading('Settings', 'Manage your reading preferences and offline resources.'),
    box(titleRow('Appearance & reading'),
      row(field('Appearance', select([['system','System'],['light','Light'],['dark','Dark']], p.theme, e => set('theme',e.target.value))),
        field('Chinese font size', select([20,24,28,32,36,40].map(n => [String(n), n + ' px']), String(p.font), e => set('font',Number(e.target.value)))),
        field('Line spacing', select([[1.6,'Compact'],[1.9,'Comfortable'],[2.3,'Wide']].map(([n,l]) => [String(n),l]), String(p.spacing),
          e => set('spacing',Number(e.target.value))),
        field('Reveal written pinyin by default', el('input', { type:'checkbox', checked:p.pinyin, onChange:e => set('pinyin',e.target.checked) })))),
      muted('Lessons use simplified Chinese. Dictionary entries show traditional forms when available.')),
    box(titleRow('Storage & downloads'), muted(offline() ? 'The application shell is ready offline.' : 'Offline application setup is pending.'),
      storage,
      row(btn('Check for content updates', safe(async () => { state.catalog = await refreshCatalog(); render(); notice('Content catalog checked.'); optedInDownloads(); }), 'button', { disabled:Boolean(d) }),
        btn('Keep data on this device', safe(async () => {
          const granted = await navigator.storage?.persist?.();
          notice(granted ? 'Persistent storage was granted.' : 'This browser did not grant persistent storage.');
        })),
        btn('Clear temporary cache', safe(async () => {
          await caches.delete(cachePrefix() + 'temporary'); render(); notice('Temporary cache cleared.');
        }))),
      row(field('Automatically download explicitly selected HSK levels', el('input', { type:'checkbox', checked:p.autoLevels,
        onChange:e => { set('autoLevels',e.target.checked); optedInDownloads(); } })),
      field('Automatically update installed resources', el('input', { type:'checkbox', checked:p.autoUpdates,
        onChange:e => { set('autoUpdates',e.target.checked); optedInDownloads(); } }))),
      !packRows.length && muted('The catalog is unavailable. Connect to the internet and check for content updates.'),
      d && el('div', { class:'download-state' }, el('p', { id:'download-label' }, d.name || 'Preparing download'),
        el('progress', { id:'download-progress', max:d.total, value:d.done + d.item, 'aria-label':'Download progress' }),
        btn('Cancel download', () => d.controller.abort())),
      packRows.map(meta => {
        const current = state.metadata.get(meta.id);
        const update = current && current.version !== meta.version;
        return el('div', { class:'resource-row' },
          el('input', { type:'checkbox', checked:state.selectedPacks.has(meta.id), disabled:Boolean(d),
            'aria-label':'Select ' + packName(meta.id), onChange:e => {
              if (e.target.checked) state.selectedPacks.add(meta.id); else state.selectedPacks.delete(meta.id);
            } }),
          el('div', {}, el('strong', {}, packName(meta.id)),
            muted(meta.version + ' · ' + meta.date + ' · ' + formatBytes(meta.bytes) + ' download · ' +
              formatBytes(meta.bytes) + ' stored payload',
            ), muted(meta.vocabulary + ' ' + (meta.id === 'dictionary' ? 'dictionary entries' : 'syllabus entries') +
              (meta.readings ? ' · ' + meta.readings + ' readings · ' + meta.exercises + ' activities' : ''))),
          row(pill(update ? 'Update available' : current ? 'Available offline' : 'Available to download'),
            (!current || update) && btn(update ? 'Update' : 'Download', () => download([meta.id]), 'button primary', { disabled:Boolean(d) }),
            current && btn('Remove', () => removeResources([meta.id]), 'button', { disabled:Boolean(d) })));
      }),
      row(btn('Download selected', () => download([...state.selectedPacks].filter(id => {
        const meta = state.catalog?.packs.find(p => p.id === id);
        return meta && state.metadata.get(id)?.version !== meta.version;
      })), 'button', { disabled:Boolean(d) }),
      btn('Download all', () => {
        const missing = state.catalog?.packs.filter(meta => state.metadata.get(meta.id)?.version !== meta.version) ?? [];
        if (!missing.length) return notice('All catalog resources are installed.');
        ask('Download all resources?', 'Transfer size: ' + formatBytes(missing.reduce((sum,m) => sum + m.bytes,0)) + '.',
          'Download all', () => download(missing.map(m => m.id)), false);
      }, 'button', { disabled:Boolean(d) }),
      btn('Remove selected', () => removeResources([...state.selectedPacks]), 'button', { disabled:Boolean(d) }),
      btn('Remove all optional content', () => removeResources([...state.metadata.keys()]), 'button', { disabled:Boolean(d) }))),
    box(titleRow('Backup & restore'),
      muted('iOS may clear website data in some circumstances. Export a backup to keep a separate copy.'),
      row(btn('Export backup', exportData, 'button primary'), field('Import a JSON backup', importing)),
      row(btn('Reset progress', () => resetProgress(false), 'button danger', { disabled:Boolean(d) }),
        btn('Reset application', () => resetProgress(true), 'button danger', { disabled:Boolean(d) }))),
    box(titleRow('Application & privacy'), muted('Mandarin Studio 0.2.0 · No accounts. Personal reading and progress stay in this browser.'),
      row(btn('Check for application updates', safe(async () => {
        if (!state.registration) throw new Error('The browser has not registered the service worker.');
        await state.registration.update();
        if (state.registration.waiting) render(); else notice('Application update check complete.');
      })),
      state.registration?.waiting && btn('Apply application update', () => state.registration.waiting?.postMessage('activate'), 'button primary')),
      muted('Dictionary: CC-CEDICT via cedict-json, CC BY-SA 4.0. Curriculum: November 2025 HSK examination syllabus, via hsk30.'),
      row(el('a', { href:'./licenses/cc-cedict.txt' }, 'Dictionary license'),
        el('a', { href:'./licenses/hsk30.txt' }, 'HSK data license')))];
}

function applyPrefs() {
  const p = state.personal.prefs;
  document.documentElement.dataset.theme = p.theme;
  document.documentElement.style.setProperty('--reading-size', p.font + 'px');
  document.documentElement.style.setProperty('--reading-spacing', p.spacing);
}
function showChrome(page) {
  const active = ['lesson','practice'].includes(page) ? 'learn' : ['personal','review','mistakes'].includes(page) ? 'saved' : page;
  replace(document.querySelector('#nav'),
    el('div', { class:'desktop-label' }, 'Study space'),
    navigation.map(([id,label,graphic]) => el('a', { href:'#/' + id, 'aria-current':active === id ? 'page' : null },
      icon(graphic), el('span', {}, label))),
    el('div', { class:'sidebar-footer' }, link([icon('gear'), 'Settings'], 'settings', 'sidebar-settings'),
      el('span', { class:'connection' }, el('i'), offline() ? 'Offline shell ready' : 'Setting up offline access')));
  document.querySelector('#header').replaceChildren(el('div', { class:'top-inner' },
    link([el('img', { src:'./icons/touch.png', alt:'', width:40, height:40 }),
      el('span', {}, el('strong', {}, 'Mandarin Studio'), el('small', { lang:'zh' }, '每日中文'))], 'home', 'brand'),
    el('a', { href:'#/settings', class:'top-settings', 'aria-label':'Settings' }, icon('gear'), el('span', {}, 'Settings'))));
}
function render(reset = false) {
  const [page, id, mode] = route();
  const canRestore = reset && (page === 'lesson' || page === 'personal');
  if (reset) session = null;
  source = {};
  showChrome(page || 'home');
  const views = { home, learn:() => learn(id), practice:() => practiceScreen(id), lesson:() => lessonScreen(id, mode), dictionary,
    saved:savedScreen, progress, settings, review, mistakes, personal:() => personal(id) };
  const view = Object.hasOwn(views,page) ? views[page] : home;
  main.replaceChildren(...view().flat().filter(item => item !== undefined && item !== null && item !== false));
  if (reset) {
    main.focus({ preventScroll:true });
    requestAnimationFrame(() => window.scrollTo(0, canRestore ? session?.restore ?? 0 : 0));
  }
}
window.addEventListener('hashchange', () => { popup.close(); render(true); });
let scrollTimer;
window.addEventListener('scroll', () => {
  if (!session) return;
  clearTimeout(scrollTimer);
  const id = session.id;
  const position = window.scrollY;
  scrollTimer = setTimeout(() => {
    if (state.personal.readings[id]) { state.personal.readings[id].position = position; save(); }
  }, 250);
}, { passive:true });

async function setupWorker() {
  if (!('serviceWorker' in navigator)) return;
  const initiallyControlled = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (initiallyControlled || state.registration?.active && offline() && state.appReady) {
      saves.catch(() => {}).then(() => location.reload());
    } else { state.appReady = true; showChrome(route()[0] || 'home'); }
  });
  state.registration = await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));
  if (state.registration.waiting) render();
  state.registration.addEventListener('updatefound', () => {
    const worker = state.registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && offline()) {
        notice('An application update is available in Settings.');
        if (route()[0] === 'settings') render();
      }
    });
  });
}

async function start() {
  const [personalData, resources, catalog] = await Promise.all([read('personal','data'), installed(), savedCatalog()]);
  if (personalData) state.personal = { ...personalData, prefs:{ ...emptyPersonal().prefs, ...personalData.prefs } };
  state.catalog = catalog;
  const loaded = await Promise.allSettled(resources.map(async ({ meta, blob }) => {
    const pack = await unpack(blob, meta);
    state.packs.set(pack.id, pack); state.metadata.set(pack.id, meta);
  }));
  if (loaded.some(result => result.status === 'rejected')) notice('A stored resource could not be read. Download it again from Settings.');
  setIndex();
  applyPrefs();
  render(true);
  setupWorker().catch(() => notice('The application could not prepare its offline shell.'));
  const checkContent = () => refreshCatalog().then(catalog => {
    state.catalog = catalog;
    if (['settings','progress'].includes(route()[0])) render();
    if (catalog.packs.some(item => state.metadata.has(item.id) && state.metadata.get(item.id).version !== item.version)) {
      notice('Learning pack updates are available in Settings.');
    }
    optedInDownloads();
  }).catch(() => {});
  checkContent();
  window.addEventListener('online', checkContent);
}
start().catch(error => main.replaceChildren(heading('Mandarin Studio could not open'), muted(error.message),
  btn('Retry', () => location.reload(), 'button primary')));
