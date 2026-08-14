/* Checks the sentences Sentence Train deals from.

   Three sources feed one list — the built-ins in data.js, the descriptions
   Neo's own photos carry, and whatever a grown-up typed — and what is saved is
   only the difference from them. That is the part worth testing: an overlay
   that is keyed wrongly, or applied in the wrong order, looks completely
   normal until the day data.js changes or a photo is deleted, and then it
   quietly points at a different sentence than the one that was edited.

   The other half is the train's own contract. It splits the answer on spaces
   and compares word for word, so a sentence that still carries a full stop is
   a sentence Neo cannot get right: he would have to find a wagon with a "." on
   it. Every sentence that reaches the game must be clean, and every photo
   description must be split rather than served whole. */

const fs = require('fs');
const path = require('path');
const DIR = path.join(process.env.HOME, 'Desktop/Neo/js');

/* A localStorage that behaves like the browser's: strings only, and it throws
   nothing we care about. */
const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};

let photos = [], words = [];
global.PhotoStore = { photos: () => photos, words: () => words };
global.document = { createElement: () => ({ style: {}, appendChild() {}, addEventListener() {} }) };
global.window = {};
global.GAMES = {};
global.Progress = { playedGame() {}, data: { known: {} } };
global.toast = () => {};

const src = fs.readFileSync(path.join(DIR, 'data.js'), 'utf8')
  + fs.readFileSync(path.join(DIR, 'core.js'), 'utf8');
const api = (0, eval)(src + `;
  ${fs.readFileSync(path.join(DIR, 'photos.js'), 'utf8')
      .match(/function photoSentences\(\)[\s\S]*?\n}/)[0]}
  ${fs.readFileSync(path.join(DIR, 'photos.js'), 'utf8')
      .match(/function sentenceEmoji\([\s\S]*?\n}/)[0]}
  ;({ SentenceStore, SENTENCES, Cloud, photoSentences, sentenceEmoji })`);
const { SentenceStore, SENTENCES, Cloud, photoSentences, sentenceEmoji } = api;
/* The overlay lives in the shared document now rather than its own
   localStorage key. There is no server here, so the save is stubbed and the
   checks read the document and its mirror — which is what a save would send. */
Cloud.flush = () => Promise.resolve(false);

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}
const reset = () => {
  Object.keys(store).forEach(k => delete store[k]);
  Cloud.doc = null; Cloud._dirty = {}; Cloud._replace = {};
  SentenceStore._d = null;
  photos = []; words = [];
};
const reload = () => { Cloud.doc = null; SentenceStore._d = null; };
const texts = list => list.map(x => x.s);

/* ---------------- untouched, it is just data.js ---------------- */
reset();
check('with nothing saved, the train is exactly the built-in list',
  SentenceStore.all().length === SENTENCES.length, SentenceStore.all().length);
check('all of the built-ins are playable',
  SentenceStore.usable().length === SENTENCES.length,
  SentenceStore.usable().length + ' of ' + SENTENCES.length);
check('nothing counts as changed before anything is changed',
  SentenceStore.changed() === false);
check('every built-in is marked as built in',
  SentenceStore.all().every(x => x.src === 'book'));
check('every sentence carries an emoji',
  SentenceStore.all().every(x => x.e && x.e.length));

/* ---------------- the train's contract ---------------- */
reset();
check('no sentence reaching the game carries punctuation',
  SentenceStore.usable().every(x => !/[^0-9A-Za-z'\- ]/.test(x.s)),
  texts(SentenceStore.usable().filter(x => /[^0-9A-Za-z'\- ]/.test(x.s))).join(' | ') || 'clean');
check('no sentence has a double space, which would make an empty wagon',
  SentenceStore.usable().every(x => x.s.split(' ').every(w => w.length)));
check('every usable sentence is between MIN and MAX words',
  SentenceStore.usable().every(x => {
    const n = x.s.split(' ').length;
    return n >= SentenceStore.MIN_WORDS && n <= SentenceStore.MAX_WORDS;
  }));
check('clean() strips a full stop rather than leaving it on the last word',
  SentenceStore.clean('I see a green tree.') === 'I see a green tree');
check('clean() keeps an apostrophe, so "Let\'s" stays one word',
  SentenceStore.clean("Let's go home!") === "Let's go home");
check('clean() collapses the gap a stripped comma leaves behind',
  SentenceStore.clean('Yes , I can') === 'Yes I can');
check('clean() survives null', SentenceStore.clean(null) === '');
check('a two-word sentence is not playable', SentenceStore.playable('I run') === false);
check('a ten-word sentence is not playable',
  SentenceStore.playable('one two three four five six seven eight nine ten') === false);
check('a five-word sentence is playable', SentenceStore.playable('I see a red bus') === true);

/* ---------------- photos join in ---------------- */
reset();
photos = [{
  id: 'n1', url: '/photos/n1.jpg', scene: 'Outside',
  desc: 'I swim in the pool. I wear a cap and goggles. I see many flags.'
}];
words = [
  { word: 'pool', zh: '游泳池', emoji: '🏊' },
  { word: 'goggles', zh: '泳镜', emoji: '🥽' },
  { word: 'flag', zh: '旗子', emoji: '🚩' }
];
let ps = photoSentences();
check('a three-sentence description becomes three sentences, not one',
  ps.length === 3, texts(ps).join(' | '));
check('the split drops the full stops it split on',
  ps.every(x => x.s.indexOf('.') < 0), texts(ps).join(' | '));
check('a photo sentence carries the photo, which is its hint',
  ps.every(x => x.img === '/photos/n1.jpg'));
check('no Chinese is invented for a photo sentence',
  ps.every(x => x.zh === ''));
check('the emoji comes from the photo\'s own word box',
  ps[0].e === '🏊', ps[0].e);
check('a plural in the sentence still finds its singular word',
  ps[2].e === '🚩', ps[2].e + ' for "' + ps[2].s + '"');
check('a sentence with no word box match falls back to the camera',
  sentenceEmoji('I am very happy', {}) === '📸');
check('a word box emoji is preferred over the fallback even mid-sentence',
  sentenceEmoji('the pool is cold', { pool: '🏊' }) === '🏊');
check('🔤 never becomes a card picture', (() => {
  words = [{ word: 'thing', zh: '', emoji: '🔤' }];
  photos = [{ id: 'n2', url: '/p.jpg', desc: 'I see a thing here' }];
  return photoSentences()[0].e === '📸';
})());

reset();
photos = [{
  id: 'n1', url: '/photos/n1.jpg', scene: 'Outside',
  desc: 'I swim in the pool. I wear a cap and goggles. I see many flags.'
}];
words = [{ word: 'pool', zh: '游泳池', emoji: '🏊' }];
check('the photo\'s sentences are in the train alongside the built-ins',
  SentenceStore.all().length === SENTENCES.length + 3, SentenceStore.all().length);
check('they are labelled as coming from a photo',
  SentenceStore.all().filter(x => x.src === 'photo').length === 3);
check('a photo sentence too long to play is kept out of the game but shown in the editor',
  (() => {
    photos = [{ id: 'n3', url: '/p.jpg', desc: 'I can see a very big blue bus with ten windows on it' }];
    reload();
    const all = SentenceStore.all().filter(x => x.src === 'photo');
    const use = SentenceStore.usable().filter(x => x.src === 'photo');
    return all.length === 1 && use.length === 0;
  })());
check('a photo saying something already built in does not make a second round',
  (() => {
    photos = [{ id: 'n4', url: '/p.jpg', desc: 'I like apples.' }];
    reload();
    return SentenceStore.all().length === SENTENCES.length;
  })());

/* ---------------- editing ---------------- */
reset();
const first = SentenceStore.all()[0];
SentenceStore.edit(first.id, { s: 'I like bananas', zh: '我喜欢香蕉', e: '🍌' });
check('an edit replaces the sentence in place, not in addition to it',
  SentenceStore.all().length === SENTENCES.length, SentenceStore.all().length);
check('the edited wording is what the game deals',
  SentenceStore.usable().some(x => x.s === 'I like bananas'));
check('the original wording is gone',
  !SentenceStore.usable().some(x => x.s === first.s));
check('the Chinese and the emoji were edited too',
  SentenceStore.all()[0].zh === '我喜欢香蕉' && SentenceStore.all()[0].e === '🍌');
check('the row is marked as changed', SentenceStore.all()[0].edited === true);
check('editing something counts as changed', SentenceStore.changed() === true);

check('a second edit still lands on the same sentence, not on a new key', (() => {
  SentenceStore.edit(first.id, { s: 'I like oranges' });
  return SentenceStore.all().length === SENTENCES.length
      && SentenceStore.all()[0].s === 'I like oranges';
})());

check('an edit that arrives with punctuation is cleaned before it is stored', (() => {
  SentenceStore.edit(first.id, { s: 'I like plums!' });
  return SentenceStore.all()[0].s === 'I like plums';
})());

check('restoring one sentence brings back its original wording', (() => {
  SentenceStore.restoreOne(first.id);
  return SentenceStore.all()[0].s === first.s && SentenceStore.all()[0].edited === false;
})());

/* An edit is stored against the original wording, so it must survive the list
   being reordered — the failure this guards against is silent. */
reset();
const second = SentenceStore.all()[1];
const shot = () => SentenceStore.all().map(x => x.id + '|' + x.s + '|' + x.e);
const before = shot();
SentenceStore.edit(second.id, { e: '🎈' });
check('an edit follows its sentence, not its position',
  SentenceStore.all().filter(x => x.id === second.id)[0].e === '🎈');
/* Compared against a snapshot rather than counting how many sentences carry the
   new emoji: the count version passed only for as long as no built-in sentence
   happened to use 🎈, and broke the day one did. */
const moved = before.filter((v, i) => v !== shot()[i]);
check('and no other sentence was touched', moved.length === 1, moved.join(' / '));

/* ---------------- switching off ---------------- */
reset();
const off1 = SentenceStore.all()[0];
SentenceStore.hide(off1.id, true);
check('a sentence switched off leaves the game',
  SentenceStore.usable().length === SENTENCES.length - 1, SentenceStore.usable().length);
check('but stays in the editor, or it could never be switched back on',
  SentenceStore.all().length === SENTENCES.length);
check('and it is marked as off', SentenceStore.all()[0].off === true);
check('switching it back on returns it', (() => {
  SentenceStore.hide(off1.id, false);
  return SentenceStore.usable().length === SENTENCES.length;
})());

/* ---------------- adding ---------------- */
reset();
const own = SentenceStore.add({ s: 'Neo has a red bike', zh: 'Neo 有一辆红色自行车', e: '🚲' });
check('an added sentence comes back with an id', !!(own && own.id));
check('it is in the train', SentenceStore.usable().some(x => x.s === 'Neo has a red bike'));
check('it is labelled as yours',
  SentenceStore.all().filter(x => x.s === 'Neo has a red bike')[0].src === 'own');
check('a two-word sentence is refused', SentenceStore.add({ s: 'Hello there' }) === null);
check('an empty sentence is refused', SentenceStore.add({ s: '   ' }) === null);
check('a refused sentence changed nothing',
  SentenceStore.all().length === SENTENCES.length + 1, SentenceStore.all().length);
check('an added sentence is cleaned on the way in', (() => {
  SentenceStore.add({ s: 'Where is my hat?' });
  return SentenceStore.all().some(x => x.s === 'Where is my hat');
})());
check('adding one that already exists does not make a twin', (() => {
  const before = SentenceStore.all().length;
  SentenceStore.add({ s: 'I like apples' });
  return SentenceStore.all().length === before;
})());
check('typing a switched-off sentence brings it back instead of duplicating it', (() => {
  const apples = SentenceStore.all().filter(x => x.s === 'I like apples')[0];
  SentenceStore.hide(apples.id, true);
  const before = SentenceStore.all().length;
  SentenceStore.add({ s: 'I like apples' });
  const now = SentenceStore.all().filter(x => x.s === 'I like apples')[0];
  return SentenceStore.all().length === before && now.off === false;
})());
check('deleting your own sentence really deletes it', (() => {
  SentenceStore.hide(own.id, true);
  return !SentenceStore.all().some(x => x.s === 'Neo has a red bike');
})());

/* ---------------- persistence ---------------- */
reset();
const p1 = SentenceStore.all()[0];
SentenceStore.edit(p1.id, { s: 'I like bananas' });
SentenceStore.hide(SentenceStore.all()[1].id, true);
SentenceStore.add({ s: 'The bus is very big' });
const saved = JSON.parse(store[Cloud.MIRROR])[SentenceStore.KEY];
check('what is written to storage is the difference, not the list',
  Object.keys(saved).sort().join(',') === 'edit,off,own', Object.keys(saved).join(','));
check('it stores one edit, one hide and one addition',
  Object.keys(saved.edit).length === 1 && Object.keys(saved.off).length === 1
  && saved.own.length === 1);
check('reloading the page rebuilds the same list', (() => {
  reload();
  return SentenceStore.usable().some(x => x.s === 'I like bananas')
      && SentenceStore.usable().some(x => x.s === 'The bus is very big')
      && SentenceStore.usable().length === SENTENCES.length;   // one added, one hidden
})());
check('a photo described after the edits still reaches the train', (() => {
  photos = [{ id: 'n9', url: '/p.jpg', desc: 'A dog runs fast.' }];
  reload();
  return SentenceStore.usable().some(x => x.s === 'A dog runs fast');
})());
check('undoing puts everything back and keeps the photo', (() => {
  SentenceStore.restore();
  return SentenceStore.changed() === false
      && SentenceStore.usable().length === SENTENCES.length + 1
      && !SentenceStore.usable().some(x => x.s === 'I like bananas');
})());

/* ---------------- dealing ----------------

   The property that matters is coverage, not randomness: play the train enough
   times and Neo should have met every sentence, not the same lucky twelve over
   and over. So the checks below run whole sittings and look at what came out
   across them, which is the only place the difference between shuffling and
   dealing shows up at all. */
reset();
const N = SentenceStore.usable().length;

check('a hand is the size asked for', SentenceStore.deal(10).length === 10);
check('and never repeats a sentence inside one hand', (() => {
  reset();
  const hand = SentenceStore.deal(10);
  return new Set(hand.map(x => x.id)).size === hand.length;
})());

check('a hand bigger than the list is the whole list, not a list with repeats', (() => {
  reset();
  const hand = SentenceStore.deal(N + 25);
  return hand.length === N && new Set(hand.map(x => x.id)).size === N;
})());

/* The real point. Ceil(N/10) sittings is exactly one pass through the deck,
   so every sentence must have come up, and none more than once. Shuffling
   afresh each time passes neither half. */
check('enough runs to cover the list cover the list exactly once', (() => {
  reset();
  const seen = {};
  let dealt = 0;
  for (let i = 0; i < Math.ceil(N / 10); i++) {
    SentenceStore.deal(10).forEach(x => { seen[x.id] = (seen[x.id] || 0) + 1; dealt++; });
  }
  const counts = Object.keys(seen).map(k => seen[k]);
  return Object.keys(seen).length === N
      && dealt >= N
      && counts.every(c => c === 1);
})());

/* Second time round the deck, nothing may be three times ahead of anything
   else — the whole complaint that started this. */
check('and two passes leave every sentence met twice', (() => {
  reset();
  const seen = {};
  for (let i = 0; i < Math.ceil(N / 10) * 2; i++) {
    SentenceStore.deal(10).forEach(x => { seen[x.id] = (seen[x.id] || 0) + 1; });
  }
  const counts = Object.keys(seen).map(k => seen[k]);
  return Object.keys(seen).length === N && Math.max.apply(null, counts) === 2;
})());

check('the place in the deck survives a reload', (() => {
  reset();
  const first = SentenceStore.deal(10).map(x => x.id);
  reload();                                  // as if the tab were opened again
  const second = SentenceStore.deal(10).map(x => x.id);
  return first.every(id => second.indexOf(id) === -1);
})());

/* A sentence switched off, edited or deleted leaves an id in the bag pointing
   at nothing. It has to be dropped on the way out, or the hand comes back
   short — or worse, holding undefined. */
check('a sentence that stops existing is dropped from the deck', (() => {
  reset();
  SentenceStore.deal(N - 3);                 // three left in the bag
  const doomed = SentenceStore.usable().slice(0, 20);
  doomed.forEach(x => SentenceStore.hide(x.id, true));
  const hand = SentenceStore.deal(10);
  return hand.length === 10 && hand.every(x => x && x.s && !doomed.some(d => d.id === x.id));
})());

check('an empty list deals an empty hand rather than throwing', (() => {
  reset();
  SentenceStore.all().forEach(x => SentenceStore.hide(x.id, true));
  return SentenceStore.deal(10).length === 0;
})());

/* ---------------- rubbish in storage ---------------- */
reset();
store[Cloud.MIRROR] = 'not json at all';
reload();
check('a corrupt store falls back to the built-ins rather than blowing up',
  SentenceStore.all().length === SENTENCES.length);
reset();
store[Cloud.MIRROR] = JSON.stringify({ sentences: { own: 'not a list', edit: 7 } });
reload();
check('a store of the wrong shape is repaired, not trusted',
  SentenceStore.all().length === SENTENCES.length && SentenceStore.changed() === false);

console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
