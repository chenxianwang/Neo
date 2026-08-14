/* Checks the learning content itself, not the code that shows it.

   Everything here is a rule about data that is easy to break by hand and hard
   to notice afterwards. Adding a word is a one-line change nobody tests, and
   the two ways to get it wrong are both quiet:

   - **A repeated word.** ALL_WORDS is flat and WORD_BY_KEY keeps the last one,
     so the word shows up twice in Word World and once, confusingly, in the
     report.

   - **A repeated emoji.** Listen & Pick and Memory Match ask a child to tell
     words apart *by their picture*, so picturePool drops any word whose emoji
     is already taken. Nothing breaks visibly; the word simply never appears in
     those two games again. The alternative, if it were not dropped, is worse:
     a round where he taps a picture that is genuinely right and is told he is
     wrong.

   Plus the shape each screen needs — a sentence the train can actually cut into
   wagons, a letter whose examples start with that letter, a topic with enough
   words to make a round.

       node test/data-test.js
*/

const fs = require('fs');
const path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/data.js');
const D = (0, eval)(fs.readFileSync(SRC, 'utf8') +
  ';({TOPICS,ALL_WORDS,WORD_BY_KEY,LETTERS,SENTENCES,STORIES,RHYMES})');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}

/* ---------------- no word twice ---------------- */
const byWord = {};
D.ALL_WORDS.forEach(w => { (byWord[w.w] = byWord[w.w] || []).push(w.topic); });
const twice = Object.keys(byWord).filter(w => byWord[w].length > 1);
check('no word appears in two topics', twice.length === 0,
  twice.map(w => w + ' in ' + byWord[w].join(' + ')).join(', '));
check('every word can be looked up', Object.keys(D.WORD_BY_KEY).length === D.ALL_WORDS.length,
  Object.keys(D.WORD_BY_KEY).length + ' keys for ' + D.ALL_WORDS.length + ' words');

/* ---------------- no emoji twice ---------------- */
const byEmoji = {};
D.ALL_WORDS.forEach(w => { (byEmoji[w.e] = byEmoji[w.e] || []).push(w.w); });
const shared = Object.keys(byEmoji).filter(e => byEmoji[e].length > 1);
check('no two words share a picture', shared.length === 0,
  shared.map(e => e + ' = ' + byEmoji[e].join('/')).join(', '));
check('so every word can be used by the picture games',
  Object.keys(byEmoji).length === D.ALL_WORDS.length);

/* ---------------- every word is sayable ---------------- */
/* Say It! strips anything outside [A-Za-z' -] before sending a word to Azure,
   so a word carrying anything else arrives there as something else. */
const odd = D.ALL_WORDS.filter(w => /[^a-z' -]/.test(w.w));
check('every word survives the trip to the scorer unchanged', odd.length === 0,
  odd.map(w => w.w).join(', '));
const untrimmed = D.ALL_WORDS.filter(w => w.w !== w.w.trim() || w.w !== w.w.toLowerCase());
check('and every word is lowercase and trimmed', untrimmed.length === 0,
  untrimmed.map(w => JSON.stringify(w.w)).join(', '));
const noZh = D.ALL_WORDS.filter(w => !w.zh || !w.e);
check('every word has both a meaning and a picture', noZh.length === 0,
  noZh.map(w => w.w).join(', '));

/* ---------------- topics ---------------- */
const ids = {}, dupId = [];
D.TOPICS.forEach(t => { if (ids[t.id]) dupId.push(t.id); ids[t.id] = 1; });
check('topic ids are unique', dupId.length === 0, dupId.join(', '));
const bare = D.TOPICS.filter(t => !t.name || !t.zh || !t.emoji || !t.color || !t.words);
check('every topic is fully filled in', bare.length === 0, bare.map(t => t.id).join(', '));

/* Listen & Pick wants four pictures it can tell apart and Memory Match wants
   three pairs, so a topic below six words is a topic that opens onto an
   apology. Picking one from the menu has to always give a playable round. */
const thin = D.TOPICS.filter(t => t.words.length < 6);
check('every topic has enough words to make a round', thin.length === 0,
  thin.map(t => t.id + ' (' + t.words.length + ')').join(', '));

/* ---------------- letters ---------------- */
check('there are twenty-six letters', D.LETTERS.length === 26, D.LETTERS.length);
const lBare = D.LETTERS.filter(l => !l.L || !l.sound || !l.word || !l.zh || !l.e);
check('every letter has a sound and an example', lBare.length === 0,
  lBare.map(l => l.L).join(', '));

/* The extra examples are the whole point of `more` — a letter is a sound, not
   one word — so an example that does not start with its letter teaches the
   opposite of what the card says. X is the exception: almost no word a
   six-year-old knows starts with it, so its examples end with it instead. */
const wrongLetter = [];
D.LETTERS.forEach(l => (l.more || []).forEach(m => {
  const starts = m.word[0].toLowerCase() === l.L.toLowerCase();
  const ends = m.word[m.word.length - 1].toLowerCase() === l.L.toLowerCase();
  if (!(l.L === 'X' ? ends : starts)) wrongLetter.push(l.L + ' → ' + m.word);
}));
check('every extra example really is that letter', wrongLetter.length === 0,
  wrongLetter.join(', '));
const mBare = [];
D.LETTERS.forEach(l => (l.more || []).forEach(m => {
  if (!m.word || !m.zh || !m.e) mBare.push(l.L);
}));
check('and each one is fully filled in', mBare.length === 0, mBare.join(', '));
check('every letter has extra examples',
  D.LETTERS.every(l => l.more && l.more.length >= 2),
  D.LETTERS.filter(l => !l.more || l.more.length < 2).map(l => l.L).join(', '));

/* ---------------- sentences ---------------- */
/* One word per wagon. Below three there is no puzzle; above nine it is a wall
   of buttons on a phone. SentenceStore drops anything outside that range
   silently, so a sentence written too long is simply never played. */
const words = s => String(s).trim().split(/\s+/).length;
const unplayable = D.SENTENCES.filter(s => words(s.s) < 3 || words(s.s) > 9);
check('every sentence fits on the train', unplayable.length === 0,
  unplayable.map(s => words(s.s) + 'w: ' + s.s).join(' / '));

/* A comma would need a wagon of its own, and a full stop would have to be
   dragged into place. */
const punct = D.SENTENCES.filter(s => /[.,!?;:]/.test(s.s));
check('no sentence carries punctuation a wagon cannot hold', punct.length === 0,
  punct.map(s => s.s).join(' / '));

const seen = {}, dupS = [];
D.SENTENCES.forEach(s => {
  const k = s.s.toLowerCase();
  if (seen[k]) dupS.push(s.s);
  seen[k] = 1;
});
/* Edits are stored against the original wording, so two identical sentences
   would share one edit and one off-switch between them. */
check('no sentence appears twice', dupS.length === 0, dupS.join(' / '));
const sBare = D.SENTENCES.filter(s => !s.s || !s.zh || !s.e);
check('every sentence has a translation and a picture', sBare.length === 0,
  sBare.map(s => s.s).join(' / '));

/* ---------------- stories and rhymes ---------------- */
const stBare = D.STORIES.filter(s => !s.id || !s.title || !s.zh || !s.cover || !s.color);
check('every story is fully filled in', stBare.length === 0, stBare.map(s => s.id).join(', '));
const stShort = D.STORIES.filter(s => !s.pages || s.pages.length < 5);
check('every story has enough pages to be a story', stShort.length === 0,
  stShort.map(s => s.id).join(', '));
const pBare = [];
D.STORIES.forEach(s => s.pages.forEach(p => {
  if (!p.e || !p.s || !p.zh) pBare.push(s.id);
}));
check('every page has a picture, a line and a translation', pBare.length === 0,
  pBare.join(', '));
const stIds = {}, dupSt = [];
D.STORIES.forEach(s => { if (stIds[s.id]) dupSt.push(s.id); stIds[s.id] = 1; });
check('story ids are unique', dupSt.length === 0, dupSt.join(', '));

const rBare = D.RHYMES.filter(r => !r.id || !r.title || !r.zh || !r.e || !r.color);
check('every rhyme is fully filled in', rBare.length === 0, rBare.map(r => r.id).join(', '));
const rShort = D.RHYMES.filter(r => !r.lines || r.lines.length < 4);
check('every rhyme has at least four lines', rShort.length === 0,
  rShort.map(r => r.id).join(', '));
const rIds = {}, dupR = [];
D.RHYMES.forEach(r => { if (rIds[r.id]) dupR.push(r.id); rIds[r.id] = 1; });
check('rhyme ids are unique', dupR.length === 0, dupR.join(', '));

console.log('\n  ' + D.TOPICS.length + ' topics · ' + D.ALL_WORDS.length + ' words · ' +
  D.LETTERS.length + ' letters (+' +
  D.LETTERS.reduce((n, l) => n + (l.more ? l.more.length : 0), 0) + ' examples) · ' +
  D.SENTENCES.length + ' sentences · ' + D.STORIES.length + ' stories · ' +
  D.RHYMES.length + ' rhymes');
console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
