/* Checks the K1–K9 ladder: the word list, and the store that walks it.

   The ladder is 1781 words written by hand, which makes it the largest piece of
   data in the app by a wide margin and the easiest to damage without noticing.
   Three failures are silent from the outside:

   - **A word on two rungs.** Mastery is Progress.known, keyed by the word
     alone, so `orange` taught in K1 and again in K3 is one counter and two
     places claiming it. The level's own "42 of 116 会了" then counts a word it
     does not really own, and no screen says anything is wrong.

   - **A rung that shrank.** 一年级 is a hundred words and 初三 is nearly three
     hundred; a level that came out smaller than the one before it is almost
     always an edit that deleted more than it meant to.

   - **A quiz that cannot be answered.** Every question needs three wrong
     choices drawn from the same level and differing in meaning, so `hence` and
     `thus` — both 因此 — are never offered against each other. A level too
     small, or too full of synonyms, produces a question with two right answers.

   Emoji are deliberately NOT checked for uniqueness here, and that is the one
   rule this file does not share with data-test.js. There are 1781 words and
   nowhere near that many distinct pictures; the ladder is kept out of ALL_WORDS
   precisely so the built-in 344 can go on guaranteeing one emoji each while
   these words fall back to their meaning instead.

       node test/k-test.js
*/

const fs = require('fs');
const path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/klevels.js');
const KLEVELS = (0, eval)(fs.readFileSync(SRC, 'utf8') + ';KLEVELS');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}

/* ---------------- the nine rungs ---------------- */
check('there are nine levels, one per school year', KLEVELS.length === 9,
  KLEVELS.length + ' levels');

const numbered = KLEVELS.every((l, i) => l.n === i + 1 && l.id === 'k' + (i + 1));
check('levels are numbered K1..K9 in order', numbered,
  KLEVELS.map(l => l.id).join(' '));

const lBare = KLEVELS.filter(l => !l.name || !l.zh || !l.emoji || !l.color || !l.hint);
check('every level is fully filled in', lBare.length === 0, lBare.map(l => l.id).join(', '));

const badColor = KLEVELS.filter(l => !/^#[0-9a-f]{6}$/i.test(l.color));
check('every level colour is a hex the gradient can shade', badColor.length === 0,
  badColor.map(l => l.id + '=' + l.color).join(', '));

/* ---------------- no word on two rungs ---------------- */
const where = {}, twice = [];
KLEVELS.forEach(l => l.words.forEach(w => {
  const k = w.w.toLowerCase();
  if (where[k]) twice.push(k + ' (' + where[k] + ' and ' + l.id + ')');
  where[k] = l.id;
}));
check('no word appears on two rungs', twice.length === 0, twice.join(', '));

/* ---------------- every word is usable ---------------- */
const wBare = [];
KLEVELS.forEach(l => l.words.forEach(w => {
  if (!w.w || !w.zh) wBare.push(l.id + ':' + (w.w || '?'));
}));
check('every word has English and Chinese', wBare.length === 0, wBare.join(', '));

/* Voice.say and the quiz both take the word as written. A stray capital or a
   trailing space is invisible on screen and changes what gets spoken. */
const messy = [];
KLEVELS.forEach(l => l.words.forEach(w => {
  if (w.w !== w.w.trim() || /\s{2,}/.test(w.w)) messy.push(l.id + ':' + JSON.stringify(w.w));
}));
check('no word has stray or doubled spaces', messy.length === 0, messy.join(', '));

/* Word Builder and Say It! feed the word to a speech engine and to a letter
   grid. Proper nouns are fine — Monday, China — but punctuation is not, with
   o'clock the one deliberate exception. */
const odd = [];
KLEVELS.forEach(l => l.words.forEach(w => {
  if (!/^[A-Za-z][A-Za-z' -]*$/.test(w.w)) odd.push(l.id + ':' + w.w);
}));
check('every word is letters, spaces, hyphens or an apostrophe', odd.length === 0,
  odd.join(', '));

/* ---------------- the ladder climbs ---------------- */
let shrank = [];
KLEVELS.forEach((l, i) => {
  if (i && l.words.length < KLEVELS[i - 1].words.length) {
    shrank.push(l.id + ' (' + l.words.length + ' after ' + KLEVELS[i - 1].words.length + ')');
  }
});
check('no level is smaller than the one before it', shrank.length === 0, shrank.join(', '));

check('K1 is small enough to be a first year', KLEVELS[0].words.length <= 140,
  KLEVELS[0].words.length + ' words');

const total = KLEVELS.reduce((n, l) => n + l.words.length, 0);
check('the ladder is about the size of the 课标 list', total >= 1500 && total <= 2200,
  total + ' words');

/* ---------------- every unit can be dealt ---------------- */
const UNIT = 8;   // KStore.UNIT — kept in step by hand, and by this check
const short = KLEVELS.filter(l => l.words.length < UNIT);
check('every level fills at least one unit', short.length === 0, short.map(l => l.id).join(', '));

/* The last unit of a level is whatever is left over, and a level whose length
   is one more than a multiple of eight would end on a single-word unit. Not
   broken, but a poor last page, and worth knowing about. */
const stubs = KLEVELS.filter(l => l.words.length % UNIT === 1);
check('no level ends on a one-word unit', stubs.length === 0, stubs.map(l => l.id).join(', '));

/* ---------------- every question has three wrong answers ---------------- */
/* The quiz draws distractors from the same level, excluding both the answer
   itself and anything sharing its meaning. If some word in some level cannot
   find three, that question renders with fewer than four choices and the answer
   is guessable by counting. */
const thin = [];
KLEVELS.forEach(l => l.words.forEach(w => {
  const n = l.words.filter(o => o.w !== w.w && o.zh !== w.zh).length;
  if (n < 3) thin.push(l.id + ':' + w.w + ' (' + n + ')');
}));
check('every word has three same-level distractors', thin.length === 0, thin.join(', '));

/* A meaning shared by many words is not an error — 因此 is genuinely thus,
   hence and therefore — but a level where one meaning covers a lot of the words
   would keep excluding them from each other's questions. */
const crowded = [];
KLEVELS.forEach(l => {
  const byZh = {};
  l.words.forEach(w => { byZh[w.zh] = (byZh[w.zh] || 0) + 1; });
  Object.keys(byZh).forEach(z => {
    if (byZh[z] > 3) crowded.push(l.id + ':' + z + ' ×' + byZh[z]);
  });
});
check('no meaning is shared by more than three words in a level', crowded.length === 0,
  crowded.join(', '));

/* ---------------- what the picture games will actually take ---------------- */
/* Not a pass/fail rule — the ladder is not for the picture games — but the
   number is worth printing, because "K7 shows nine pictures" is the honest
   answer to why Listen & Pick on that rung looks so plain. */
console.log('');
KLEVELS.forEach(l => {
  const withE = l.words.filter(w => w.e).length;
  const uniq = new Set(l.words.filter(w => w.e).map(w => w.e)).size;
  console.log('  ' + l.id + ' ' + l.zh + '  ' + String(l.words.length).padStart(3) + ' words  '
    + String(withE).padStart(3) + ' with an emoji  ' + String(uniq).padStart(3) + ' distinct');
});
console.log('\n  ' + KLEVELS.length + ' levels · ' + total + ' words · '
  + Math.ceil(total / UNIT) + ' units of ' + UNIT);
console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
