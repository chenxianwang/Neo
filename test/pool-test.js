/* Checks the word pool every game draws from, now that Photo Words feeds it.

   `poolFor()` is the single funnel — five games and the word book read it and
   nothing else touches the word tables — so this file is where the cost of that
   decision gets paid: one wrong line here is wrong in five places at once.

   The case worth most of the checks is emoji collision. Listen & Pick and
   Memory Match ask the child to tell words apart *by their picture*. Two words
   wearing the same emoji makes a round he cannot win: he taps a picture that is
   genuinely right and the game tells him he is wrong. It never happened with
   the built-in list — all 171 emoji are unique, which is asserted below so it
   stays that way — and it becomes likely the moment his own words join in,
   because a word he typed by hand is ✏️ and a word the model had no emoji for
   is 🔤. */

const fs = require('fs');
const path = require('path');
const DIR = path.join(process.env.HOME, 'Desktop/Neo/js');

let words = [];                       // what PhotoStore would return
global.GAMES = {};
global.PhotoStore = { words: () => words };
global.h = () => ({});
global.Progress = { data: { known: {} }, playedGame() {}, scores: () => [] };
global.window = {};
global.document = { createElement: () => ({ style: {}, appendChild() {} }) };

const src = fs.readFileSync(path.join(DIR, 'data.js'), 'utf8')
  + fs.readFileSync(path.join(DIR, 'games.js'), 'utf8');
const api = (0, eval)(src +
  ';({poolFor, photoPool, picturePool, ALL_WORDS, TOPICS, MINE})');
const { poolFor, photoPool, picturePool, ALL_WORDS, TOPICS, MINE } = api;

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}
const say = list => list.map(w => w.w).join(',');

/* ---- with no photos yet, nothing may change ---- */
words = [];
check('an empty word box leaves the built-in pool alone',
  poolFor('all').length === ALL_WORDS.length, poolFor('all').length);
check('every built-in emoji is unique, so nothing is dropped from the picture games',
  picturePool(ALL_WORDS).length === ALL_WORDS.length,
  picturePool(ALL_WORDS).length + ' of ' + ALL_WORDS.length);
check('a topic still returns only its own words',
  poolFor('animals').every(w => w.topic === 'animals'), poolFor('animals').length);
check('My words is empty, not broken', photoPool().length === 0);

/* ---- photo words join in ---- */
words = [
  { word: 'ukulele', zh: '尤克里里', emoji: '🎻' },
  { word: 'grandpa', zh: '爷爷', emoji: '🧓' },     // the built-in list has this one
  { word: 'tablet', zh: '平板', emoji: '📱' },
  { word: 'chair', zh: '椅子', emoji: '🪑' }      // and so does this one, now

];
const all = poolFor('all');
check('photo words are in the pool every game reads',
  all.some(w => w.w === 'ukulele'), all.length + ' words');
check('they carry the shape the games need (w/zh/e)', (() => {
  const u = all.find(w => w.w === 'ukulele');
  return u && u.w && u.zh && u.e && u.color;
})(), JSON.stringify(all.find(w => w.w === 'ukulele')));
check('they are marked as his own', all.find(w => w.w === 'ukulele').mine === true);

/* A photo naming a word the list already has must not double it: two chairs in
   Memory Match is a pair that cannot be told apart, and the built-in entry is
   the one with the hand-picked emoji and a topic colour. */
check('a word the built-in list already has is not duplicated',
  all.filter(w => w.w === 'grandpa').length === 1,
  JSON.stringify(all.filter(w => w.w === 'grandpa')));
check('and the built-in entry is the one kept',
  all.find(w => w.w === 'grandpa').mine === undefined,
  JSON.stringify(all.find(w => w.w === 'grandpa')));
/* Counted, not hardcoded. This check used to say "+3", which was true until a
   word in the fixture below was added to the built-in list — and then the
   failure said nothing at all about the actual rule, which is that overlaps
   dedupe and everything else joins. */
const built = {};
ALL_WORDS.forEach(w => { built[w.w] = 1; });
const brandNew = words.filter(w => !built[w.word]).length;
check('the pool grew by exactly the new words',
  all.length === ALL_WORDS.length + brandNew,
  (all.length - ALL_WORDS.length) + ' grew, ' + brandNew + ' were new');

check('My words returns only his', poolFor(MINE.id).every(w => w.mine),
  say(poolFor(MINE.id)));
check('My words includes the one that overlaps the built-in list',
  poolFor(MINE.id).some(w => w.w === 'grandpa'), say(poolFor(MINE.id)));

/* ---- the emoji rule ---- */
words = [
  { word: 'ukulele', zh: '尤克里里', emoji: '🎻' },
  { word: 'drum', zh: '鼓', emoji: '🎻' },                    // same picture as ukulele
  { word: 'sofa', zh: '沙发', emoji: '🔤' },                  // model gave no emoji
  { word: 'homework', zh: '作业', emoji: '✏️', hand: true },  // typed by hand
  { word: 'kite', zh: '风筝', emoji: '🪁' }
];
const pics = picturePool(photoPool());
check('a word with no real picture is kept out of the picture games',
  !pics.some(w => w.w === 'sofa'), say(pics));
check('a hand-typed word is too', !pics.some(w => w.w === 'homework'), say(pics));
check('only one of two words sharing a picture survives',
  pics.filter(w => w.e === '🎻').length === 1, say(pics));
check('the ones with their own picture all get through',
  pics.some(w => w.w === 'kite') && pics.length === 2, say(pics));

/* The distinction is where the emoji came from, not which one it is. ✏️ from a
   photo of a pencil case is a picture; ✏️ on a word he typed is the absence of
   one. The built-in list has a `pencil` that is ✏️ on purpose, and a rule that
   blacklisted the glyph would have thrown it out of two games — it did, until
   this test caught it. */
check('the built-in pencil keeps its ✏️',
  picturePool(ALL_WORDS).some(w => w.w === 'pencil'));
words = [{ word: 'crayon', zh: '蜡笔', emoji: '✏️' }];      // seen in a photo
check('a photo word wearing ✏️ is a real picture, not a placeholder',
  picturePool(photoPool()).some(w => w.w === 'crayon'),
  say(picturePool(photoPool())));
words = [{ word: 'crayon', zh: '蜡笔', emoji: '✏️', hand: true }];
check('the same word typed by hand is not', !picturePool(photoPool()).length);

const mixed = picturePool(poolFor('all'));
check('no two words in the picture pool share an emoji',
  new Set(mixed.map(w => w.e)).size === mixed.length,
  mixed.length + ' words, ' + new Set(mixed.map(w => w.e)).size + ' emoji');
check('a built-in is never dropped in favour of a photo word',
  ALL_WORDS.every(w => mixed.some(m => m.w === w.w)),
  mixed.length + ' of ' + ALL_WORDS.length);
check('the picture pool is still big enough for both games',
  mixed.length >= 6, mixed.length);

/* Word Builder tiles a word letter by letter, so it filters by length itself.
   A photo can easily name something a six-year-old should meet but not spell. */
words = [{ word: 'refrigerator', zh: '冰箱', emoji: '🧊' },
         { word: 'cup', zh: '杯子', emoji: '🥤' }];
const spellable = poolFor(MINE.id).filter(w => w.w.length <= 8);
check('a long photo word stays out of Word Builder',
  say(spellable) === 'cup', say(spellable));

/* ---- what it must never do ---- */
words = [{ word: 'ukulele', zh: '尤克里里', emoji: '🎻' }];
check('a topic pool never picks up photo words',
  poolFor('animals').every(w => w.w !== 'ukulele'));
check('an unknown topic id falls back to the built-in list, not to nothing',
  poolFor('nonsense').length === ALL_WORDS.length, poolFor('nonsense').length);
check('poolFor never returns undefined entries',
  poolFor('all').every(w => w && w.w && typeof w.w === 'string'));

/* The page can load before photos.js, and a browser with a full localStorage
   throws on read. Neither may take the games down — they have 171 words of
   their own and should simply carry on with those. */
const savedStore = global.PhotoStore;
delete global.PhotoStore;
check('games still work when PhotoStore is not there at all', (() => {
  try { return poolFor('all').length === ALL_WORDS.length; }
  catch (e) { return false; }
})());
global.PhotoStore = savedStore;

console.log(fail ? `\n${fail} FAILED, ${pass} passed` : `\nall ${pass} checks passed`);
process.exit(fail ? 1 : 0);
