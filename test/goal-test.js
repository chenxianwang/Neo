/* Checks the two things a grown-up can change about the Word Report:
   the "said well" rule (last N tries all at or above X), and the reset that
   clears scores.

   Both are easy to get subtly wrong in ways nobody notices for weeks. The rule
   is read by six other places through Progress.SAYS_WELL_N / _MIN, so it has to
   keep working as a plain property after being made settable. And the reset has
   to be narrow: a parent tidying up scores must not lose the vocabulary Neo
   collected or the stars he earned, which is exactly the kind of blast radius
   that only shows up after it has already happened to someone. */

const fs = require('fs');
const path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/core.js');

let store = {};
global.window = {};
global.document = { addEventListener() {}, dispatchEvent() {}, getElementById: () => null,
  createElement: () => ({ style: {}, classList: { add() {} }, appendChild() {},
    remove() {}, addEventListener() {}, setAttribute() {} }),
  body: { appendChild() {} } };
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); }
};
global.CustomEvent = class { constructor(n) { this.type = n; } };
global.speechSynthesis = { getVoices: () => [], addEventListener() {}, cancel() {} };
global.SpeechSynthesisUtterance = class {};

const api = (0, eval)(fs.readFileSync(SRC, 'utf8') + ';({ Progress, Cloud })');
const { Progress, Cloud } = api;
/* Progress writes into the shared document now instead of straight to
   localStorage. There is no server in a test, so the save is stubbed out and
   the checks read the document — which is what a save would have sent. */
Cloud.flush = () => Promise.resolve(false);

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}

const fresh = () => {
  store = {};
  Cloud.doc = null; Cloud._dirty = {}; Cloud._replace = {};
  Progress.data = null;
  Progress.load();
};
const scores = (word, arr) => arr.forEach(s => Progress.logScore(word, s));

/* ---- the default rule ---- */
fresh();
check('default rule is last 3 at 80',
  Progress.SAYS_WELL_N === 3 && Progress.SAYS_WELL_MIN === 80,
  Progress.SAYS_WELL_N + ' × ' + Progress.SAYS_WELL_MIN);
check('a fresh profile reports the default as default', Progress.goalIsDefault() === true);

scores('cat', [90, 92, 95]);
check('three good tries is said well', Progress.saysWell('cat') === true);
scores('dog', [95, 95]);
check('two good tries is not enough', Progress.saysWell('dog') === false, 'tries=2');
scores('bus', [95, 95, 40]);
check('a bad last try breaks it', Progress.saysWell('bus') === false, 'last=40');
scores('bus', [88, 91]);
check('two good tries after it are still not three', Progress.saysWell('bus') === false);
scores('bus', [84]);
check('the third good try wins it back', Progress.saysWell('bus') === true);

/* ---- changing N and X re-reads the same history ---- */
Progress.setGoal(2, 80);
check('lowering N passes a word that had two good tries', Progress.saysWell('dog') === true,
  'dog=' + JSON.stringify(Progress.scores('dog').map(o => o.s)));
check('goalIsDefault is false once changed', Progress.goalIsDefault() === false);

Progress.setGoal(3, 95);
check('raising the bar drops a word that only scored 90–95',
  Progress.saysWell('cat') === false, 'cat=[90,92,95] vs bar 95');
Progress.setGoal(3, 80);
check('lowering it again brings the word straight back — nothing was lost',
  Progress.saysWell('cat') === true);

check('the settings survive a reload', (() => {
  Progress.setGoal(5, 90);
  Progress.data = null; Progress.load();
  return Progress.SAYS_WELL_N === 5 && Progress.SAYS_WELL_MIN === 90;
})(), Progress.SAYS_WELL_N + ' × ' + Progress.SAYS_WELL_MIN);

/* Off-menu values must land on a real one rather than being stored raw: the
   selects only ever offer the listed numbers, so a stored 7 or 83 would show a
   dropdown that disagrees with the rule actually being applied. */
Progress.setGoal(7, 83);
check('an off-list pair snaps to the nearest offered values',
  Progress.N_RANGE.indexOf(Progress.SAYS_WELL_N) >= 0
  && Progress.MIN_RANGE.indexOf(Progress.SAYS_WELL_MIN) >= 0,
  Progress.SAYS_WELL_N + ' × ' + Progress.SAYS_WELL_MIN);
Progress.setGoal(0, 5);
check('an absurd pair still lands inside the range',
  Progress.SAYS_WELL_N >= 1 && Progress.SAYS_WELL_MIN >= 50,
  Progress.SAYS_WELL_N + ' × ' + Progress.SAYS_WELL_MIN);
Progress.setGoal('x', null);
check('junk leaves the rule alone rather than breaking it',
  isFinite(Progress.SAYS_WELL_N) && isFinite(Progress.SAYS_WELL_MIN),
  Progress.SAYS_WELL_N + ' × ' + Progress.SAYS_WELL_MIN);

/* ---- reset ---- */
const seed = () => {
  fresh();
  scores('cat', [90, 92, 95]);
  scores('dog', [70]);
  Progress.logSpeak({ score: 88, seconds: 3.2, said: 'I see a cat' });
  Progress.logSpeak({ score: 91, seconds: 2.1, said: 'I play' });
  Progress.addStars(12);
  Progress.sawWord('cat', true); Progress.sawWord('cat', true); Progress.sawWord('cat', true);
};

seed();
const n = Progress.resetScores('words');
check('resetting word scores reports how many went',
  n.words === 2 && n.speaks === 2, JSON.stringify(n));
check('word scores are gone', Progress.spokenWords().length === 0);
check('a word is no longer said well', Progress.saysWell('cat') === false);
check('speaking is untouched by a word-only reset', Progress.speaks().length === 2);

seed();
Progress.resetScores('speak');
check('speaking-only reset clears the sentences', Progress.speaks().length === 0);
check('the speaking totals go back to zero',
  Progress.speakTotals().count === 0 && Progress.speakTotals().seconds === 0,
  JSON.stringify(Progress.speakTotals()));
check('word scores survive a speaking-only reset', Progress.spokenWords().length === 2);

seed();
Progress.resetScores('all');
check('both go together',
  Progress.spokenWords().length === 0 && Progress.speaks().length === 0);

/* The part that matters most: what a reset must never take. */
check('stars survive a reset', Progress.data.stars === 12, 'stars=' + Progress.data.stars);
check('words he knows survive a reset', Progress.learnedCount() === 1,
  'learned=' + Progress.learnedCount());
check('stickers survive a reset', Array.isArray(Progress.data.stickers));
check('the day streak survives a reset', Progress.data.days.length >= 1);
check('the reset is saved, not just in memory', (() => {
  Cloud.doc = null; Progress.data = null; Progress.load();   // as a reload would
  return Progress.spokenWords().length === 0 && Progress.data.stars === 12;
})());
check('scoring works again straight after a reset', (() => {
  scores('cat', [88, 90, 92]);
  return Progress.saysWell('cat') === true;
})());

/* The report reads photo words from PhotoStore, not from Progress. They share
   one document now, so the separation that used to be two localStorage keys is
   this list — a reset saves these nine keys and cannot reach the rest. */
check('a reset only ever writes the keys Progress owns',
  Progress.KEYS.indexOf('words') < 0 && Progress.KEYS.indexOf('photos') < 0
  && Progress.KEYS.indexOf('sentences') < 0,
  Progress.KEYS.join(','));
check('and the photo word box really is a different key', (() => {
  fresh();
  Progress.data.words = [{ word: 'ukulele' }];    // as PhotoStore would leave it
  Progress.resetScores('all');
  Progress.reset();
  return Array.isArray(Progress.data.words) && Progress.data.words.length === 1;
})());

console.log(fail ? `\n${fail} FAILED, ${pass} passed` : `\nall ${pass} checks passed`);
process.exit(fail ? 1 : 0);
