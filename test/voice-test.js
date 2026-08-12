/* Simulates the Chrome behaviour that makes Neo go silent, then checks that
   Voice (from js/core.js) still gets every word spoken.

   The rule being simulated: if speak() is called within SWALLOW ms of cancel(),
   Chrome drops the utterance entirely — no start, no end, no error. */

const fs = require('fs');
const path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/core.js');

const SWALLOW = Number(process.env.SWALLOW || 150);

let spoken = [];      // words that actually reached onstart
let swallowed = 0;

class Utt {
  constructor(text) {
    this.text = text; this.lang = ''; this.rate = 1; this.volume = 1;
    this._pitch = 1; this.pitchWasSet = false;
  }
  get pitch() { return this._pitch; }
  set pitch(v) { this.pitchWasSet = true; this._pitch = v; }
}

let lastUtterance = null;

class FakeSynth {
  constructor() {
    this.speaking = false; this.pending = false; this.paused = false;
    this._lastCancel = -1e9; this.current = null;
  }
  getVoices() { return [{ name: 'Samantha', lang: 'en-US', localService: true }]; }
  addEventListener() {}
  cancel() {
    this._lastCancel = Date.now();
    this.speaking = false; this.pending = false; this.current = null;
  }
  resume() { this.paused = false; }
  speak(u) {
    lastUtterance = u;
    if (Date.now() - this._lastCancel < SWALLOW) { swallowed++; return; }  // silently dropped
    this.current = u; this.pending = true;
    setTimeout(() => {
      if (this.current !== u) return;
      this.pending = false; this.speaking = true;
      spoken.push(u.text);
      if (u.onstart) u.onstart();
      setTimeout(() => {
        if (this.current !== u) return;
        this.speaking = false; this.current = null;
        if (u.onend) u.onend();
      }, 250);
    }, 20);
  }
}

const synth = new FakeSynth();
global.window = { speechSynthesis: synth, SpeechSynthesisUtterance: Utt };
global.speechSynthesis = synth;
global.SpeechSynthesisUtterance = Utt;
global.document = { addEventListener() {}, dispatchEvent() {}, createElement: () => ({ style: {}, classList: { add() {} }, appendChild() {}, remove() {}, addEventListener() {}, setAttribute() {} }), getElementById: () => null, body: { appendChild() {} } };
global.localStorage = { getItem: () => null, setItem() {} };
global.CustomEvent = class { constructor(n) { this.type = n; } };

const Voice = (0, eval)(fs.readFileSync(SRC, 'utf8') + ';Voice');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '   → ' + detail : ''));
}

(async () => {
  Voice.init();
  Voice._activated = true;   // stand in for the child's first tap
  console.log(`Chrome swallow window simulated at ${SWALLOW}ms\n`);

  // 1. A single calm tap.
  spoken = [];
  await Voice.say('door');
  check('single tap speaks', spoken.includes('door'), 'spoken=' + JSON.stringify(spoken));

  // 2. Two say() calls in the same tick (the old "Next" button bug).
  spoken = [];
  Voice.say('cat');
  await Voice.say('dog');
  await sleep(400);
  check('double call in one tick still speaks the last word',
    spoken[spoken.length - 1] === 'dog', 'spoken=' + JSON.stringify(spoken));

  // 3. Tapping the card while the auto-read is still talking.
  spoken = [];
  Voice.say('elephant');
  await sleep(120);
  await Voice.say('tiger');
  await sleep(400);
  check('tap during speech speaks the new word',
    spoken[spoken.length - 1] === 'tiger', 'spoken=' + JSON.stringify(spoken));

  // 4. A six-year-old mashing the card ten times.
  spoken = [];
  for (let i = 0; i < 10; i++) { Voice.say('rabbit'); await sleep(40); }
  await sleep(1500);
  check('ten rapid taps still produce sound',
    spoken.includes('rabbit'), 'spoken=' + JSON.stringify(spoken));

  // 5. Engine must not be left wedged afterwards.
  spoken = [];
  await Voice.say('moon');
  check('still works after the mashing', spoken.includes('moon'), 'spoken=' + JSON.stringify(spoken));

  // 6. Spell-out reaches every letter in order.
  spoken = [];
  await Voice.spell('cat');
  check('spell() says word + each letter + word',
    JSON.stringify(spoken) === JSON.stringify(['cat', 'C', 'A', 'T', 'cat']),
    'spoken=' + JSON.stringify(spoken));

  // 7. A tap during a spell-out abandons the spelling instead of fighting it.
  spoken = [];
  Voice.spell('elephant');
  await sleep(500);
  await Voice.say('dog');
  await sleep(800);
  check('a new tap stops the spell-out',
    spoken[spoken.length - 1] === 'dog', 'spoken=' + JSON.stringify(spoken));

  // 8. say() must always resolve, so awaiting callers (rhymes) never hang.
  const t0 = Date.now();
  await Voice.say('a rather longer sentence to read aloud');
  check('say() resolves', Date.now() - t0 < 8000, (Date.now() - t0) + 'ms');

  // 9. Pitch must stay at the engine default: several macOS voices go silent,
  //    with no error event, as soon as it is shifted.
  spoken = [];
  lastUtterance = null;
  await Voice.say('apple');
  check('pitch is left at the engine default',
    lastUtterance && lastUtterance.pitchWasSet === false,
    lastUtterance && lastUtterance.pitchWasSet ? 'pitch was set to ' + lastUtterance.pitch : 'never assigned');

  // 10. Novelty macOS voices must never be selected.
  synth.getVoices = () => [
    { name: 'Bad News', lang: 'en-US' }, { name: 'Bubbles', lang: 'en-US' },
    { name: 'Zarvox', lang: 'en-US' }, { name: 'Samantha', lang: 'en-US' }
  ];
  Voice.init();
  Voice._activated = true;
  check('picks a real voice, not a joke voice', Voice.voice.name === 'Samantha', 'chose ' + Voice.voice.name);

  console.log('\nswallowed by the simulated Chrome bug: ' + swallowed + ' (recovered from every one)');
  const failed = results.filter(r => !r.ok).length;
  console.log(failed ? `\n${failed} FAILING` : `\nall ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
