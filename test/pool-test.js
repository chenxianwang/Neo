/* Checks the word pool every game draws from, now that Photo Words feeds it.

   `poolFor()` is the single funnel — five games and the word book read it and
   nothing else touches the word tables — so this file is where the cost of that
   decision gets paid: one wrong line here is wrong in five places at once.

   The case worth most of the checks is picture collision. Listen & Pick and
   Memory Match ask the child to tell words apart *by their picture*. Two words
   showing the same one makes a round he cannot win: he taps a picture that is
   genuinely right and the game tells him he is wrong. It never happened with
   the built-in list — all 171 emoji are unique, which is asserted below so it
   stays that way — and it becomes likely the moment his own words join in,
   because a word he typed by hand is ✏️ and a word the model had no emoji for
   is 🔤.

   A word Neo photographed shows that photo instead, which is unique to it, so
   it is exempt from the emoji rule and never loses to a built-in. Two words
   from the same photo are the case that replaces it. */

const fs = require('fs');
const path = require('path');
const DIR = path.join(process.env.HOME, 'Desktop/Neo/js');

let words = [];                       // what PhotoStore would return
let photos = [];                      // ...and the photos those words came from
global.GAMES = {};
global.PhotoStore = { words: () => words, photos: () => photos };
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

/* ---- his own photo is the picture, where he has one ----

   This is what the emoji rule cost before: a word Neo photographed lost to a
   built-in wearing the same glyph and vanished from both games, and the words
   that lost were exactly the ones he cares about most. Showing his photo
   settles it — the picture is his, so there is nothing left to collide with. */
const withPic = (w, zh, emoji, pid) => ({ word: w, zh: zh, emoji: emoji, pids: [pid] });
photos = [{ id: 'p1', url: '/photos/p1.jpg' }, { id: 'p2', url: '/photos/p2.jpg' }];

words = [withPic('ukulele', '尤克里里', '🎸', 'p1')];   // 🎸 is the built-in guitar's
const guitar = ALL_WORDS.filter(w => w.e === '🎸')[0];
check('the fixture really does collide with a built-in',
  !!guitar, guitar && guitar.w);
const shown = picturePool(poolFor('all'));
check('a photographed word survives an emoji a built-in already owns',
  shown.some(w => w.w === 'ukulele'), 'ukulele is ' +
    (shown.some(w => w.w === 'ukulele') ? 'in' : 'MISSING'));
check('and the built-in wearing that emoji is still there too',
  !guitar || shown.some(w => w.w === guitar.w));
check('it carries the photo the games draw',
  photoPool()[0].pic === '/photos/p1.jpg', JSON.stringify(photoPool()[0]));

/* One photo names half a dozen things, and only one of them can *be* that
   photo — six identical pictures is the very round this rule exists to
   prevent. The rest fall back to their emoji, which is what they had before,
   so a shared photo costs nothing. */
words = [withPic('pool', '游泳池', '🏊', 'p1'), withPic('water', '水', '💧', 'p1')];
let two = picturePool(photoPool());
check('two words from one photo both still play', two.length === 2, say(two));
check('but only one of them shows it',
  two.filter(w => w.pic).length === 1, JSON.stringify(two.map(w => [w.w, w.pic])));
check('and the one that does is the photo\u2019s, not a copy of it',
  two[0].pic === '/photos/p1.jpg' && two[1].pic === null,
  JSON.stringify(two.map(w => [w.w, w.pic])));

words = [withPic('pool', '游泳池', '🏊', 'p1'), withPic('cap', '泳帽', '🧢', 'p2')];
two = picturePool(photoPool());
check('two words from different photos both show theirs',
  two.length === 2 && two.every(w => w.pic), JSON.stringify(two.map(w => [w.w, w.pic])));

/* The fallback is a copy, so the shared entry every other game reads is not
   quietly stripped of its picture on the way past. */
words = [withPic('pool', '游泳池', '🏊', 'p1'), withPic('water', '水', '💧', 'p1')];
const raw = photoPool();
picturePool(raw);
check('picturePool does not mutate what it was handed',
  raw.every(w => w.pic === '/photos/p1.jpg'), JSON.stringify(raw.map(w => [w.w, w.pic])));

/* The whole point, measured: a photo can only ever add words to these games. */
words = [withPic('ukulele', '尤克里里', '🎸', 'p1'),   // 🎸 taken by a built-in
         withPic('kite', '风筝', '🪁', 'p1')];        // 🪁 free
const oldRule = p => { const s = {}; return p.filter(w =>
  !(!w.e || w.dull || s[w.e]) && (s[w.e] = 1)); };
const pooled = poolFor('all');
check('the picture pool never shrinks against the old emoji-only rule',
  picturePool(pooled).length >= oldRule(pooled).length,
  picturePool(pooled).length + ' vs ' + oldRule(pooled).length);

/* A word outlives the photo that taught it — deleting the photo deliberately
   keeps the English. So the word falls back to its emoji, and back under the
   emoji rule with it. */
words = [withPic('ukulele', '尤克里里', '🎸', 'gone')];
check('a word whose photo was deleted falls back to its emoji',
  photoPool()[0].pic === null, JSON.stringify(photoPool()[0]));
check('and is judged by the emoji rule again',
  !picturePool(poolFor('all')).some(w => w.w === 'ukulele'));

/* A photo does not rescue a picture the child cannot tell apart from another
   photo's — but it does rescue a 🔤, because he never sees the 🔤. */
words = [withPic('sofa', '沙发', '🔤', 'p1')];
check('a photo makes even a 🔤 word playable',
  picturePool(photoPool()).length === 1, say(picturePool(photoPool())));
words = [{ word: 'homework', zh: '作业', emoji: '✏️', hand: true }];
check('a hand-typed word with no photo is still out',
  !picturePool(photoPool()).length);

photos = [];
words = [{ word: 'ukulele', zh: '尤克里里', emoji: '🎻' },
         { word: 'tablet', zh: '平板', emoji: '📱' }];
const mixed = picturePool(poolFor('all'));
const faceOf = w => w.pic || w.e;
check('no two words in the picture pool show the same face',
  new Set(mixed.map(faceOf)).size === mixed.length,
  mixed.length + ' words, ' + new Set(mixed.map(faceOf)).size + ' faces');
check('a built-in is never dropped in favour of a photo word',
  ALL_WORDS.every(w => mixed.some(m => m.w === w.w)),
  mixed.length + ' of ' + ALL_WORDS.length);
check('the picture pool is still big enough for both games',
  mixed.length >= 6, mixed.length);

/* photoPool reads the photo list as well as the word list now. An older page,
   or one where photos.js has not run yet, must not take the games down. */
const savedPhotos = global.PhotoStore.photos;
delete global.PhotoStore.photos;
check('a PhotoStore with no photos() still yields words, without a picture', (() => {
  try {
    const p = photoPool();
    return p.length === 2 && p.every(w => !w.pic);
  } catch (e) { return false; }
})());
global.PhotoStore.photos = savedPhotos;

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
