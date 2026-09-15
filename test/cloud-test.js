/* Checks the browser half of the move off localStorage.

   The server's merge has its own file (progress-test.py). What is checked here
   is everything around it, which is where the quieter bugs live:

   - adopting the server's answer must not throw away the round Neo has just
     played but not yet saved;
   - it must happen *in place*, because Progress.data and the photo list are
     references into that document and a screen already drawn keeps pointing at
     whatever object it was given;
   - a failed save must put its keys back rather than dropping them;
   - and with no server at all the app has to keep working, because a dropped
     tunnel should cost a sync, not an afternoon. */

const fs = require('fs');
const path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/core.js');

let store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
/* Listeners are real, not stubbed away: the loop this file has to catch lives
   entirely in what a listener does when it is called. */
const events = [];
const listeners = {};
global.document = {
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  getElementById: () => null, body: { appendChild() {} },
  dispatchEvent: e => {
    events.push(e.type);
    (listeners[e.type] || []).slice().forEach(fn => fn(e));
  },
  createElement: () => ({ style: {}, classList: { add() {} }, appendChild() {},
    remove() {}, addEventListener() {}, setAttribute() {} })
};
global.window = {};
global.CustomEvent = class { constructor(n) { this.type = n; } };
global.speechSynthesis = { getVoices: () => [], addEventListener() {}, cancel() {} };
global.SpeechSynthesisUtterance = class {};

/* A server in a variable. `sent` is every POST body it received, so a check can
   assert what actually went over the wire rather than what the client meant. */
const server = { doc: {}, rev: 0, up: true, sent: [], gets: 0, keepalive: [] };
global.fetch = (url, opts) => {
  if (!server.up) return Promise.reject(new Error('offline'));
  if (!opts || opts.method !== 'POST') {
    server.gets++;
    return Promise.resolve({ ok: true, json: () => Promise.resolve(
      { rev: server.rev, state: JSON.parse(JSON.stringify(server.doc)) }) });
  }
  const body = JSON.parse(opts.body);
  server.sent.push(body);
  server.keepalive.push(!!(opts && opts.keepalive));
  // The real merge is tested in Python; this stands in for it, additively
  // enough to tell whether the client sends the right thing.
  Object.keys(body.state).forEach(k => {
    const val = body.state[k];
    if ((body.replace || []).indexOf(k) >= 0) { server.doc[k] = val; return; }
    if (k === 'stars') server.doc[k] = Math.max(val || 0, server.doc[k] || 0);
    else if (Array.isArray(val) && Array.isArray(server.doc[k])) {
      const seen = {}, out = [];
      server.doc[k].concat(val).forEach(x => {
        const key = JSON.stringify(x);
        if (!seen[key]) { seen[key] = 1; out.push(x); }
      });
      server.doc[k] = out;
    } else server.doc[k] = val;
  });
  server.rev++;
  return Promise.resolve({ ok: true, json: () => Promise.resolve(
    { rev: server.rev, state: JSON.parse(JSON.stringify(server.doc)) }) });
};

const api = (0, eval)(fs.readFileSync(SRC, 'utf8') + ';({ Cloud, Progress, SentenceStore })');
const { Cloud, Progress, SentenceStore } = api;
Cloud.SAVE_AFTER = 5;

let pass = 0, fail = 0;
function check(name, ok, detail) {
  (ok ? pass++ : fail++);
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}
const reset = (serverDoc) => {
  store = {}; events.length = 0;
  Object.keys(listeners).forEach(k => delete listeners[k]);
  server.doc = serverDoc ? JSON.parse(JSON.stringify(serverDoc)) : {};
  server.rev = serverDoc ? 3 : 0;
  server.up = true; server.sent = []; server.gets = 0;
  Cloud.doc = null; Cloud.rev = 0; Cloud._dirty = {}; Cloud._replace = {};
  Cloud._sending = false;
  if (Cloud._timer) { clearTimeout(Cloud._timer); Cloud._timer = null; }
  Progress.data = null;
};

(async () => {

/* ---------------- loading ---------------- */
reset({ stars: 40, photos: [{ id: 'n1' }], name: 'Neo' });
await Cloud.load();
check('the document comes from the server', Cloud.get('stars', 0) === 40);
check('and its revision comes with it', Cloud.rev === 3, Cloud.rev);
check('loading tells the app to repaint', events.indexOf('cloud') >= 0, events.join(','));
check('it is mirrored locally in case the server is gone next time',
  JSON.parse(store[Cloud.MIRROR]).stars === 40);
Progress.load();
check('Progress reads it without knowing where it came from',
  Progress.data.stars === 40, Progress.data.stars);
check('and Progress.data is the document itself, not a copy of it',
  Progress.data === Cloud.doc);

/* The reference is the whole reason adopt works in place: a screen drawn
   before a refresh must see the new numbers, not the ones it was built with. */
const held = Progress.data;
await Cloud.flush();                 // settle the save Progress.load() queued
Cloud._adopt({ stars: 77 }, 9);
check('adopting keeps every reference already handed out valid',
  held === Cloud.doc && held.stars === 77, held.stars);
check('and drops keys the server no longer has',
  held.photos === undefined, JSON.stringify(held.photos));

/* ---------------- saving ---------------- */
reset();
await Cloud.load();
Progress.load();
Progress.addStars(3);
await Cloud.flush();
check('a save reaches the server', server.doc.stars === 3, server.doc.stars);
check('and sends only the keys that changed',
  server.sent[0].state.photos === undefined,
  Object.keys(server.sent[0].state).join(','));
check('nothing is left dirty after a good save',
  Object.keys(Cloud._dirty).length === 0);

Cloud.set('photos', [{ id: 'n1' }]);
await Cloud.flush();
check('a plain save says nothing about replacing',
  server.sent[1].replace.length === 0, JSON.stringify(server.sent[1].replace));
Cloud.set('photos', [], { replace: true });
await Cloud.flush();
check('a delete says so, or the server would merge it straight back',
  server.sent[2].replace.join(',') === 'photos', JSON.stringify(server.sent[2].replace));
check('and the photo is really gone', server.doc.photos.length === 0);

/* ---------------- the round he just played ---------------- */
/* The failure worth most of this file: a save is in flight, its answer comes
   back describing the world before Neo's last two stars, and adopting that
   answer wholesale would take them off the screen he is looking at. */
reset({ stars: 10 });
await Cloud.load();
Progress.load();
Progress.addStars(5);                       // 15 locally, unsaved
const inFlight = Cloud.flush();
Progress.addStars(2);                       // 17 — while the save is in the air
await inFlight;
check('stars earned during a save are not adopted away',
  Progress.data.stars === 17, Progress.data.stars);
check('and they are still queued to be saved',
  Cloud._dirty.stars === 1, JSON.stringify(Object.keys(Cloud._dirty)));
await Cloud.flush();
check('the next save carries them up', server.doc.stars === 17, server.doc.stars);

/* ---------------- the other device ---------------- */
reset({ stars: 5 });
await Cloud.load();
Progress.load();
await Cloud.flush();                 // a refresh is skipped while a save is owed
server.doc.stars = 50; server.doc.photos = [{ id: 'nMac' }]; server.rev = 9;
const grew = await Cloud.refresh();
check('coming back to the tab picks up what the other device did', grew === true);
check('and the numbers on screen follow', Progress.data.stars === 50, Progress.data.stars);
check('refreshing again with nothing new does nothing',
  (await Cloud.refresh()) === false);
/* Not an optimisation: a refresh while a save is owed would adopt a document
   that predates it and take the last round off the screen. The flush that
   follows adopts the merged answer anyway, so nothing is missed by waiting. */
Cloud._dirty.stars = 1;
server.doc.stars = 500; server.rev = 20;
check('a refresh with unsaved work of our own is skipped, not merged blindly',
  (await Cloud.refresh()) === false && Progress.data.stars === 50,
  Progress.data.stars);
delete Cloud._dirty.stars;

/* ---------------- the flashing Word Report ---------------- */
/* The bug this section exists for, found on screen rather than here: opening
   the Word Report made it redraw about twice a second, for as long as the tab
   stayed open.

   Every one of the ten screens counts a play when it draws. Counting a play
   saves. The save's answer was announced as "the document changed", the app
   redrew the screen he was on, and the redraw counted another play. Nothing in
   it was wrong on its own; the loop was in the joins. It had run 555 times
   before it was noticed, against 2 to 38 for every other screen.

   So: an answer that says what we already knew is not news. */
reset({ stars: 10, plays: { report: 4 } });
await Cloud.load();
Progress.load();
await Cloud.flush();                        // settle the day-stamp save

let draws = 0;
document.addEventListener('cloud', () => { draws++; Progress.playedGame('report'); });

Progress.playedGame('report');              // he opens the report, once
await Cloud.flush();
await Cloud.flush();
await Cloud.flush();
check('a save of our own is not reported back to us as a change', draws === 0, draws);
check('so the screen is drawn once, not once per save',
  server.doc.plays.report === 5, server.doc.plays.report);
check('and the document is quiet afterwards', Object.keys(Cloud._dirty).length === 0,
  Object.keys(Cloud._dirty).join(','));

/* The other half of it: silence must not be the new behaviour. A change that
   really did come from the other device still has to reach the screen. */
server.doc.stars = 99; server.rev = 77;
await Cloud.refresh();
check('a change from the other device is still announced', draws === 1, draws);
check('and it is on screen', Progress.data.stars === 99, Progress.data.stars);

/* Progress.load() fills in keys the document has never had. Held rather than
   saved, they made every later answer look different from what we hold — the
   same loop by a quieter route. */
reset();
await Cloud.load();
Progress.load();
await Cloud.flush();
check('the shape Progress invents is saved, not just held',
  server.doc.speak !== undefined && server.doc.known !== undefined,
  Object.keys(server.doc).join(','));
let after = 0;
document.addEventListener('cloud', () => { after++; });
Cloud._adopt(JSON.parse(JSON.stringify(server.doc)), server.rev);
check('so re-reading the server changes nothing and says nothing', after === 0, after);
Progress.load();
check('and a second Progress.load has nothing left to invent',
  Object.keys(Cloud._dirty).length === 0, Object.keys(Cloud._dirty).join(','));

/* ---------------- no server ---------------- */
reset({ stars: 60, photos: [{ id: 'n1' }] });
await Cloud.load();
Progress.load();
server.up = false;
Progress.addStars(4);
const ok = await Cloud.flush();
check('a save that cannot reach the server reports that it failed', ok === false);
check('the keys go back on the queue rather than being dropped',
  Cloud._dirty.stars === 1, JSON.stringify(Object.keys(Cloud._dirty)));
check('and Neo still sees his stars', Progress.data.stars === 64, Progress.data.stars);
check('the local mirror has them too, so a reload is not a loss',
  JSON.parse(store[Cloud.MIRROR]).stars === 64);
server.up = true;
await Cloud.flush();
check('when it comes back, the queued save goes up', server.doc.stars === 64, server.doc.stars);

/* A launch with no server at all: the app has to run on the mirror. */
reset();
store[Cloud.MIRROR] = JSON.stringify({ stars: 31, photos: [{ id: 'n1' }] });
server.up = false;
await Cloud.load();
Progress.load();
check('with no server, the app opens on what this browser last saw',
  Progress.data.stars === 31, Progress.data.stars);
check('and knows it is not talking to anyone', Cloud.online === false);

/* ---------------- moving in ---------------- */
/* Both devices have their own localStorage from before the server existed, and
   either may reach it first. Neither may cost the other anything. */
reset();
store[Cloud.LEGACY.progress] = JSON.stringify({ stars: 289, known: { bus: 3 }, name: 'Neo' });
store[Cloud.LEGACY.photos] = JSON.stringify([{ id: 'nMac1' }, { id: 'nMac2' }]);
store[Cloud.LEGACY.words] = JSON.stringify([{ word: 'ukulele' }]);
store[Cloud.LEGACY.sentences] = JSON.stringify({ edit: {}, off: { 'i like apples': 1 }, own: [] });
await Cloud.load();
check('what this browser saved before is handed to the server',
  server.doc.stars === 289, server.doc.stars);
check('including the photos it had',
  server.doc.photos.length === 2, JSON.stringify(server.doc.photos));
check('and the word box', server.doc.words.length === 1);
check('and the sentence edits', server.doc.sentences.off['i like apples'] === 1);
check('it is marked done so it never happens twice', !!store[Cloud.MOVED]);

const before = server.sent.length;
Cloud.doc = null; Cloud._dirty = {}; Cloud.rev = 0;
await Cloud.load();
check('a second launch does not push the old data up again',
  server.sent.length === before, server.sent.length + ' vs ' + before);

/* The second device arrives with less, and must not overwrite the first. */
store[Cloud.MOVED] = '';
delete store[Cloud.MOVED];
store[Cloud.LEGACY.progress] = JSON.stringify({ stars: 2 });
store[Cloud.LEGACY.photos] = JSON.stringify([{ id: 'niPad' }]);
Cloud.doc = null; Cloud._dirty = {}; Cloud.rev = 0;
await Cloud.load();
check('the iPad moving in does not cost the Mac its stars',
  server.doc.stars === 289, server.doc.stars);
check('and both devices\' photos end up in one list',
  server.doc.photos.length === 3, JSON.stringify(server.doc.photos.map(p => p.id)));

/* Offline on the very first launch is the one that could lose everything: the
   old data must stay where it is until there is somewhere to put it. */
reset();
store[Cloud.LEGACY.progress] = JSON.stringify({ stars: 120 });
server.up = false;
await Cloud.load();
Progress.load();
check('moving in with no server still shows the old data',
  Progress.data.stars === 120, Progress.data.stars);
check('and does not mark itself done, so it will try again',
  !store[Cloud.MOVED]);
check('the old localStorage keys are never deleted — they are the only backup',
  !!store[Cloud.LEGACY.progress]);
server.up = true;
Cloud.doc = null; Cloud._dirty = {}; Cloud.rev = 0;
await Cloud.load();
check('and the next launch with a server does hand it over',
  server.doc.stars === 120, server.doc.stars);

/* ---------------- keepalive has a size limit, and it bites ----------------

   A `keepalive` fetch is what lets a save started by pagehide outlive the page.
   Browsers cap its body at 64KB and refuse anything larger outright — the fetch
   rejects immediately rather than being slow. Neo's document went past that
   somewhere around his hundredth photo, and because flush() asked for keepalive
   on every save, every save then failed: the app ran on happily from its
   localStorage mirror while the server's copy stopped moving, and nothing on
   any screen said the two devices had stopped agreeing.

   The stub server here accepts anything, so these checks are about what the
   client *asks for*, which is the part that was wrong. */
reset();
server.keepalive = [];
Cloud.set('small', 'x'.repeat(500));
await Cloud.flush();
check('a small save still asks to outlive the page',
  server.keepalive[server.keepalive.length - 1] === true);

server.keepalive = [];
Cloud.set('huge', 'x'.repeat(70000));
const bigOk = await Cloud.flush();
check('a save past the keepalive cap is sent without it, rather than refused',
  bigOk === true && server.keepalive[server.keepalive.length - 1] === false);

/* The cap is bytes and a JavaScript string is characters. Neo's `words` and
   `sentences` are full of Chinese, three bytes each in UTF-8 and one character
   here, so counting length would read this 75KB body as a 25KB one and ask for
   a keepalive the browser will not honour. */
server.keepalive = [];
Cloud.set('chinese', '\u7684'.repeat(25000));
const zhOk = await Cloud.flush();
check('the cap is measured in bytes, not characters',
  zhOk === true && server.keepalive[server.keepalive.length - 1] === false,
  '25000 chars = ' + new TextEncoder().encode('\u7684'.repeat(25000)).length + ' bytes');

/* ---------------- the redraw loop ----------------

   The one bug in this file that is not a lost edit but a spin, and the reason
   `_sig` exists at all. It needs three things to line up, and they did:

   1. `Progress.load()` sorts `days`, because streak() reads the list backwards.
   2. The server unions that key, which keeps the order it already had — so a
      plain save leaves the server's copy interleaved however it got that way.
   3. `_adopt` compares documents, sees the interleaved list against the sorted
      one, and announces "another device changed something".

   The app's answer to that announcement is to reload Progress, which sorts, and
   saves, and round it goes — once every SAVE_AFTER, redrawing the home screen
   every time, for as long as the tab is open.

   So the check is not "the order is fixed", it is "it stops". */
const settle = ms => new Promise(r => setTimeout(r, ms));

reset({ stars: 5, name: 'Neo', known: {}, stickers: [], plays: {}, pron: {},
        speak: [], goal: {},
        // Interleaved exactly as _union leaves it when two devices'
        // afternoons reach the server out of order.
        days: ['2026-09-01', '2026-09-06', '2026-09-04'] });
// What app.js does with the event, and the half that turns a redraw into a loop.
document.addEventListener('cloud', () => { Progress.load(); });
await Cloud.load();
await settle(60);
const firstRound = server.rev;
const daysSave = server.sent.filter(b => (b.replace || []).indexOf('days') >= 0);
check('sorting the days is saved as a replacement, not an addition',
  daysSave.length >= 1, JSON.stringify(server.sent.map(b => b.replace)));
check('so the server ends up holding them in order',
  server.doc.days.join() === server.doc.days.slice().sort().join(),
  server.doc.days.join());

await settle(80);
check('and the page stops saving instead of spinning once a second',
  server.rev === firstRound, 'rev ' + firstRound + ' → ' + server.rev);
check('the document it holds now matches what the server sent back',
  Cloud._sig(Cloud.doc) === Cloud._sig(JSON.parse(JSON.stringify(server.doc))),
  Cloud.doc.days.join() + '  vs  ' + server.doc.days.join());

/* Already in order is the ordinary case and must not save at all — a page
   opened twice in a minute should be silent the second time. */
reset({ stars: 5, name: 'Neo', known: {}, stickers: [], plays: {}, pron: {},
        speak: [], goal: {}, days: ['2026-09-01', '2026-09-04', '2026-09-06'] });
document.addEventListener('cloud', () => { Progress.load(); });
await Cloud.load();
await settle(60);
const quiet = server.rev;
await settle(60);
check('days already in order are left alone', server.rev === quiet,
  'rev ' + quiet + ' → ' + server.rev);

/* ---------------- rubbish ---------------- */
reset();
server.doc = null;                      // a server answering with nonsense
global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ nope: 1 }) });
await Cloud.load();
check('an answer of the wrong shape is treated as no answer',
  Cloud.online === false && typeof Cloud.doc === 'object');

console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
})();
