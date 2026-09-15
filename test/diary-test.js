/* Checks the diary's side of the browser.

   Almost all of this file is about not losing what a six-year-old wrote.

   - **The store only ever grows unless it says otherwise.** The server merges
     diary entries by id so the Mac and the iPad both keep what they wrote, and
     the price of that bargain is that a deletion has to pass `replace`. A
     remove() that forgot to would look like it worked and then quietly undo
     itself on the next save from the other device.

   - **A draft survives a closed tab**, and it lives in localStorage rather
     than in the progress document, because a half-typed sentence is not
     something the other device should adopt mid-word.

   - **The English splits into tappable lines without a lookbehind.** Safari
     only learned those recently and Neo's iPad is older than that; a regex
     that throws at parse time takes the whole script down, not just the line.

       node test/diary-test.js
*/

const fs = require('fs');
const path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/diary.js');
const src = fs.readFileSync(SRC, 'utf8');

/* ---- the world diary.js expects to find ---- */
let doc = {};                      // the progress document
let saves = [];                    // every Cloud.set, in order
let store = {};                    // localStorage

global.GAMES = {};
global.Cloud = {
  get(key, fallback) { return key in doc ? doc[key] : fallback; },
  set(key, value, opts) { doc[key] = value; saves.push({ key, value, opts: opts || {} }); }
};
global.Progress = { playedGame() {}, addStars() {} };
global.window = {};
global.localStorage = {
  getItem(k) { return k in store ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};

const api = (0, eval)(src +
  ';({DiaryStore, Dictate, diaryToday, diaryDate, diaryLines, readDraft, keepDraft, OPENERS})');
const { DiaryStore, Dictate, diaryToday, diaryDate, diaryLines,
        readDraft, keepDraft, OPENERS } = api;

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}
const reset = () => { doc = {}; saves = []; store = {}; };

/* ---------------- ids ---------------- */
reset();
const ids = [];
for (let i = 0; i < 500; i++) ids.push(DiaryStore.id());
check('an id is server-shaped', ids.every(id => /^d[0-9a-f]{12}$/.test(id)), ids[0]);
check('and never repeats', new Set(ids).size === 500, new Set(ids).size);

/* ---------------- writing ---------------- */
reset();
const one = DiaryStore.add({ py: 'jin tian wo hen kai xin', zh: '今天我很开心' });
check('an entry gets an id, a date and a time',
  /^d[0-9a-f]{12}$/.test(one.id) && one.d === diaryToday() && !!one.at, one);
check('and what he typed is kept exactly', one.py === 'jin tian wo hen kai xin');
check('it is in the store', DiaryStore.all().length === 1);

const two = DiaryStore.add({ py: 'zuo tian' });
check('the newest entry comes first',
  DiaryStore.all()[0].id === two.id, DiaryStore.all().map(e => e.py).join(' / '));

/* A field the caller supplies must win over the stamp -- restoring an entry
   with its own date is how a diary would ever be imported or repaired. */
const dated = DiaryStore.add({ py: 'qu nian', d: '2025-01-01' });
check('a date given by the caller is not overwritten', dated.d === '2025-01-01', dated.d);

/* ---------------- a failed entry, later understood ---------------- */
reset();
const pending = DiaryStore.add({ py: 'jin tian wo qu gong yuan', pending: true });
check('an entry can be saved before it is understood',
  pending.pending === true && !pending.zh, pending);

const fixed = DiaryStore.patch(pending.id, {
  zh: '今天我去公园', en: 'Today I went to the park.', pending: false
});
check('Try again fills it in', fixed.zh === '今天我去公园' && fixed.pending === false, fixed);
check('and keeps the id, the date and the pinyin',
  fixed.id === pending.id && fixed.d === pending.d
  && fixed.py === 'jin tian wo qu gong yuan', fixed);
check('the store holds one entry, not two', DiaryStore.all().length === 1);
check('patching an id that is not there is not a crash',
  DiaryStore.patch('dffffffffffff', { zh: 'x' }) === null);

/* ---------------- deleting ---------------- */
reset();
const a = DiaryStore.add({ py: 'a' });
const b = DiaryStore.add({ py: 'b' });
saves = [];
DiaryStore.remove(a.id);
check('a deletion removes only that entry',
  DiaryStore.all().length === 1 && DiaryStore.all()[0].id === b.id);
/* The one that matters: without `replace` the server merges the deleted entry
   straight back in, and the child watches it reappear. */
check('and tells the server it is a deletion', saves[0].opts.replace === true, saves[0].opts);

saves = [];
DiaryStore.add({ py: 'c' });
check('an ordinary save does not', saves[0].opts.replace === false, saves[0].opts);

/* ---------------- order comes from the entry, not the store ----------------

   The server merges this key by id: it keeps the order it already had and puts
   anything new on the end. So a list read straight back out of the document is
   in no useful order at all, and an entry written this afternoon can arrive
   below one written last week. */
reset();
doc.diary = [
  { id: 'd1', py: 'old', at: '2026-09-01T08:00:00.000Z', d: '2026-09-01' },
  { id: 'd3', py: 'newest', at: '2026-09-03T19:00:00.000Z', d: '2026-09-03' },
  { id: 'd2', py: 'middle', at: '2026-09-02T09:00:00.000Z', d: '2026-09-02' }
];
check('the newest entry is first however the store held them',
  DiaryStore.all().map(e => e.py).join(',') === 'newest,middle,old',
  DiaryStore.all().map(e => e.py).join(','));

/* Two entries on one day: the morning and the afternoon are told apart by the
   time, which is the reason `at` is stored at all. */
doc.diary = [
  { id: 'd1', py: 'morning', at: '2026-09-02T08:00:00.000Z', d: '2026-09-02' },
  { id: 'd2', py: 'afternoon', at: '2026-09-02T16:00:00.000Z', d: '2026-09-02' }
];
check('and two on one day are ordered by the time of day',
  DiaryStore.all()[0].py === 'afternoon', DiaryStore.all().map(e => e.py).join(','));

doc.diary = [{ id: 'd1', py: 'a', d: '2026-09-01' }, { id: 'd2', py: 'b', d: '2026-09-05' }];
check('an entry with no timestamp still sorts by its date',
  DiaryStore.all()[0].py === 'b', DiaryStore.all().map(e => e.py).join(','));

doc.diary = [{ id: 'd1' }, { py: 'no id at all' }, null, 'rubbish', { id: 'd2' }];
check('rubbish in the list is skipped rather than drawn',
  DiaryStore.all().map(e => e.id).join(',') === 'd1,d2',
  JSON.stringify(DiaryStore.all()));

/* ---------------- a store that is not a list ---------------- */
reset();
doc.diary = { oops: true };
check('a document with the wrong shape reads as empty rather than throwing',
  Array.isArray(DiaryStore.all()) && DiaryStore.all().length === 0);
doc.diary = null;
check('and so does a null one', DiaryStore.all().length === 0);

/* ---------------- how many days ---------------- */
reset();
doc.diary = [{ id: 'd1', d: '2026-09-01' }, { id: 'd2', d: '2026-09-01' },
             { id: 'd3', d: '2026-09-02' }, { id: 'd4' }];
check('two entries on one day are one day', DiaryStore.days() === 2, DiaryStore.days());

/* ---------------- the cap ---------------- */
reset();
DiaryStore.save(Array.from({ length: DiaryStore.CAP + 40 }, (_, i) => ({ id: 'd' + i })));
check('the list is capped where the server caps it',
  DiaryStore.all().length === DiaryStore.CAP, DiaryStore.all().length);

/* ---------------- the English, line by line ---------------- */
check('no lookbehind anywhere in the file — old Safari would not parse it',
  src.indexOf('(?<') < 0);

const lines = diaryLines('Today I went to the park. We played! Was it fun? Yes.');
check('each sentence becomes its own line', lines.length === 4, JSON.stringify(lines));
check('and keeps its full stop', lines[0] === 'Today I went to the park.', lines[0]);
check('and its question mark', lines[2] === 'Was it fun?', lines[2]);
check('a sentence with no punctuation is still one line',
  diaryLines('i am happy').length === 1);
/* '...' has punctuation and no sentence in it, and a line of three dots read
   aloud is silence with a tap target on it. */
for (const empty of ['', null, undefined, '   ', '...', '!?']) {
  check('nothing to read gives no lines: ' + JSON.stringify(empty),
    diaryLines(empty).length === 0, JSON.stringify(diaryLines(empty)));
}

/* ---------------- the date on the card ---------------- */
check('today says so, in Chinese first', diaryDate(diaryToday()).indexOf('今天') === 0);
/* Any date but today's, whenever this test happens to run. */
const other = new Date(Date.now() - 86400000 * 3).toISOString().slice(0, 10);
const parts = other.split('-');
check('another day is a Chinese date',
  diaryDate(other) === (+parts[1]) + '月' + (+parts[2]) + '日', diaryDate(other));
check('a single-digit day loses its zero', diaryDate('2020-01-02') === '1月2日');
check('no date at all shows nothing', diaryDate('') === '' && diaryDate(null) === '');
check('a date it cannot read is shown as it is', diaryDate('later') === 'later');

/* ---------------- the draft ---------------- */
reset();
check('no draft to start with', readDraft() === '');
keepDraft('jin tian wo');
check('a half-written line is kept', readDraft() === 'jin tian wo');
check('and kept out of the progress document', Object.keys(doc).length === 0, Object.keys(doc));
keepDraft('');
check('finishing clears it', readDraft() === '');

global.localStorage = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); },
  removeItem() { throw new Error('denied'); }
};
check('a browser that refuses storage costs the draft, not the page',
  readDraft() === '' && keepDraft('x') === undefined);

/* ---------------- the openers ---------------- */
/* The chips insert the characters they show. A chip that displayed 今天我 and
   typed `jin tian wo` would be telling him, every time he tapped it, that the
   characters are for reading and the pinyin is for writing — which is the one
   thing this box is not saying any more. */
check('every opener is the Chinese it shows',
  OPENERS.length >= 3 && OPENERS.every(o => typeof o === 'string' && /^[\u4e00-\u9fff]{2,6}$/.test(o)),
  OPENERS.join('|'));
check('and none of them carries stray spacing',
  OPENERS.every(o => o === o.trim()));

/* ---------------- dictation ---------------- */
check('dictation hides itself where the browser has none', Dictate.supported() === false);
check('and starting it there fails quietly rather than throwing',
  Dictate.start(() => {}, () => {}) === false);

/* ---------------- the tile ---------------- */
const g = GAMES.diary;
check('the diary registered itself as a game',
  !!g && typeof g.render === 'function', Object.keys(GAMES).join(','));
check('with a name in both languages and a colour',
  g.name && g.zh && g.emoji && /^#[0-9a-f]{6}$/i.test(g.color), g && g.color);

console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
