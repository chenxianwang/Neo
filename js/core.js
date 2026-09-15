/* Neo — shared plumbing: voice, sound effects, confetti, saved progress, tiny DOM helpers. */

/* ---------------- DOM helpers ---------------- */
function h(tag, props, children) {
  const el = document.createElement(tag);
  if (props) {
    for (const k in props) {
      if (k === 'class') el.className = props[k];
      else if (k === 'html') el.innerHTML = props[k];
      else if (k === 'text') el.textContent = props[k];
      else if (k === 'style') el.setAttribute('style', props[k]);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), props[k]);
      else if (props[k] !== null && props[k] !== undefined) el.setAttribute(k, props[k]);
    }
  }
  (Array.isArray(children) ? children : children != null ? [children] : [])
    .forEach(c => el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return el;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const sample = (arr, n) => shuffle(arr).slice(0, n);

/* ---------------- Talking to Neo's own server ----------------

   Every route answers JSON, including its errors — so a reply that is *not*
   JSON means the request never reached the route at all. In practice that is
   always the same thing: a Neo server left running from before the route
   existed. It serves the new page files quite happily, then answers 501 to the
   POSTs the new page makes, and the browser cache gives no hint that the two
   halves are different ages. Blaming the network for that sends you looking in
   entirely the wrong place, so name the real cause.                           */
function postJSON(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(r => r.text().then(text => {
    try { return JSON.parse(text); } catch (e) {
      throw new Error(r.status === 501 || r.status === 404
        ? 'Neo\'s server is out of date and cannot do this yet. Stop Neo in '
          + 'Working Desktop and launch it again. (重新启动 Neo 就好了)'
        : 'Neo\'s server answered something it could not read (' + r.status + ').');
    }
  }));
}

/* ---------------- Voice (speech synthesis) ----------------

   Web Speech is fragile and fails *silently*, which for a six-year-old just
   looks like "the card is broken". Three things bite in practice:

   1. cancel() is asynchronous inside Chrome. Calling speak() in the same tick
      lets the pending cancel swallow the new utterance — no start, no end, no
      error event — and the queue can stay wedged so every later tap is silent
      too. So: cancel, yield, then speak, and never trust it started.
   2. onend is unreliable (Safari drops it, and a swallowed utterance fires
      nothing at all), so anything awaiting say() must not hang forever.
   3. macOS ships joke voices (Bad News, Bubbles, Zarvox…) in the en-US list.
      Landing on one makes words unintelligible, so they are excluded by name.

   Everything below exists to make one tap reliably produce one word.          */

const NOVELTY_VOICES = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Junior|Organ|Pipe Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Kathy|Princess|Bruce|Agnes|Grandma|Grandpa|Eddy|Flo|Rocko|Sandy|Shelley)\b/i;

const Voice = {
  ready: false,
  voice: null,
  enabled: true,

  _seq: 0,          // bumped by every request; older calls bail out
  _spellToken: 0,   // lets spell() notice that something else started talking
  _held: null,      // keeps the live utterance referenced (GC can kill events)
  _timers: [],
  _activated: false, // set by the first real tap/keypress on the page

  init() {
    const activate = () => {
      this._activated = true;
      if ('speechSynthesis' in window) speechSynthesis.resume();
    };
    ['pointerdown', 'touchstart', 'keydown'].forEach(
      ev => document.addEventListener(ev, activate, { once: false, passive: true })
    );

    // Warm the /tts route so the first tap plays instantly rather than waiting
    // on `say`, and so serverTTS is known before anything needs to speak.
    fetch(this.ttsUrl('hello', {}))
      .then(r => { this.serverTTS = r.ok; })
      .catch(() => { this.serverTTS = false; });

    if (!('speechSynthesis' in window)) return;

    const load = () => {
      const all = speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang));
      const vs = all.filter(v => !NOVELTY_VOICES.test(v.name));
      if (!vs.length && !all.length) return;
      const usable = vs.length ? vs : all;
      // Prefer a clear, friendly US English voice; these are the good macOS ones.
      const liked = ['Samantha', 'Ava', 'Allison', 'Google US English', 'Karen', 'Moira', 'Daniel'];
      this.voice = liked.map(n => usable.find(v => v.name.includes(n))).find(Boolean)
        || usable.find(v => v.lang.replace('_', '-') === 'en-US')
        || usable[0];
      this.ready = true;
    };
    load();
    speechSynthesis.addEventListener('voiceschanged', load);

    // Chrome parks the queue if a page sits idle mid-utterance; a periodic
    // resume() keeps long reads (a whole story page) from stalling half way.
    setInterval(() => {
      if (speechSynthesis.speaking && !speechSynthesis.paused) speechSynthesis.resume();
    }, 5000);

    // Chrome refuses to *start* speech in a background tab: the utterance sits
    // in the queue reporting speaking=true and never fires a single event, and
    // that stuck queue can outlive the switch back. Clear it on the way out.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
    });
  },

  _clear() {
    this._timers.forEach(clearTimeout);
    this._timers = [];
  },
  _later(fn, ms) {
    const t = setTimeout(fn, ms);
    this._timers.push(t);
    return t;
  },

  /* Public entry: any new spoken request abandons an in-flight spell-out. */
  say(text, opts) {
    this._spellToken++;
    return this._speak(text, opts);
  },

  /* ---- Server-side speech (/tts) ----
     Preferred over the browser's engine because it actually works: it is plain
     audio playback, with none of Web Speech's silent failures. Falls back
     automatically when /tts is unavailable (non-macOS with no Azure key, or
     file:// use).

     What comes back is whatever the server could manage — an Azure neural
     voice as MP3, or macOS `say` as a WAV — and nothing on this side needs to
     know which. An <audio> element plays both, the blob cache below keys on
     the text and the rate rather than the format, and a voice changed in
     ~/.neo_speech.json changes what Neo hears with no reload of anything
     here. That is the whole reason the server does the speaking. */

  serverTTS: null,        // null = untested, true/false once known
  _audio: null,
  _urls: {},              // word -> object URL, so repeats are instant

  ttsUrl(text, opts) {
    // Neo's rates are Web Speech multipliers (1 = normal); `say` wants words
    // per minute, where ~175 is its normal pace.
    const rate = Math.round(175 * (opts.rate || 0.85));
    return '/tts?r=' + rate + '&text=' + encodeURIComponent(text);
  },

  /* Resolves true if the word was played, false to fall back. */
  playViaServer(text, opts, seq) {
    if (this.serverTTS === false) return Promise.resolve(false);
    const key = text + '|' + (opts.rate || 0.85);

    const play = url => new Promise(resolve => {
      if (seq !== this._seq) return resolve(true);      // superseded; not a failure
      const a = new Audio(url);
      this._audio = a;
      let done = false;
      const finish = ok => { if (!done) { done = true; resolve(ok); } };
      a.onended = () => finish(true);
      a.onerror = () => finish(false);
      a.play().then(() => { this.serverTTS = true; })
        .catch(() => finish(false));
      // Never hang a caller waiting on audio that stalled.
      setTimeout(() => finish(true), 2000 + text.length * 200);
    });

    if (this._urls[key]) return play(this._urls[key]);

    return fetch(this.ttsUrl(text, opts))
      .then(r => {
        if (!r.ok) throw new Error('no tts');
        return r.blob();
      })
      .then(blob => {
        this.serverTTS = true;
        const url = URL.createObjectURL(blob);
        this._urls[key] = url;
        return play(url);
      })
      .catch(() => {
        if (this.serverTTS === null) this.serverTTS = false;   // not available here
        return false;
      });
  },

  /* Speaks `text`, resolving when it has actually finished (or given up).
     Server audio first, the browser's own engine only as a fallback.
     rate ~0.85 is the sweet spot for a six-year-old learner. */
  _speak(text, opts) {
    opts = opts || {};
    if (!this.enabled || !text) return Promise.resolve();
    if (!this._activated && !opts.force) return Promise.resolve();

    const seq = ++this._seq;
    this._clear();
    this.stopAudio();
    if ('speechSynthesis' in window) speechSynthesis.cancel();

    // The /tts route is plain audio, so none of the Web Speech caveats below
    // apply to it -- including the hidden-tab one.
    if (this.serverTTS !== false) {
      return this.playViaServer(text, opts, seq).then(played => {
        if (played || seq !== this._seq) return;
        return this._speakInBrowser(text, opts, seq);
      });
    }
    return this._speakInBrowser(text, opts, seq);
  },

  stopAudio() {
    if (this._audio) {
      try { this._audio.pause(); this._audio.currentTime = 0; } catch (e) { /* fine */ }
      this._audio = null;
    }
  },

  /* The Web Speech path, kept for machines without `say`. */
  _speakInBrowser(text, opts, seq) {
    if (!('speechSynthesis' in window)) return Promise.resolve();
    // Chrome will not start speech in a hidden tab; queueing there wedges it.
    if (document.hidden && !opts.force) return Promise.resolve();

    return new Promise(resolve => {
      let settled = false, started = false, poll = null;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearInterval(poll);
        resolve();
      };

      const attempt = tries => {
        if (seq !== this._seq) return finish();   // a newer say() took over

        const u = new SpeechSynthesisUtterance(text);
        u.lang = (this.voice && this.voice.lang) || 'en-US';
        u.rate = opts.rate || 0.85;
        // Pitch is left at the engine default on purpose. Several macOS system
        // voices produce no audio at all when pitch is shifted, failing silently
        // with no error event -- a slightly brighter voice is not worth that.
        if (opts.pitch) u.pitch = opts.pitch;
        if (this.voice) u.voice = this.voice;
        u.onstart = () => { started = true; };
        u.onend = finish;
        u.onerror = finish;
        this._held = u;

        try { speechSynthesis.speak(u); } catch (e) { return finish(); }
        speechSynthesis.resume();   // clears a stuck "paused" queue

        // Did it vanish, or is it just slow? A swallowed utterance leaves the
        // engine completely idle; one that is merely loading a voice for the
        // first time reports speaking/pending. Retrying the second kind cancels
        // speech that was about to be heard, so only an idle engine is retried.
        this._later(() => {
          if (started || settled || seq !== this._seq) return;
          if (speechSynthesis.speaking || speechSynthesis.pending) return;  // working, just slow
          if (tries < 4) {
            speechSynthesis.cancel();
            this._later(() => attempt(tries + 1), 150 * tries * tries);
          } else {
            finish();
          }
        }, 900);
      };

      // Never speak in the same tick as cancel().
      this._later(() => attempt(1), 90);

      // Backstop: some engines never fire onend. Resolve once speech is
      // demonstrably over, and give up entirely after a generous ceiling.
      const ceiling = Date.now() + 6000 + text.length * 200;
      poll = setInterval(() => {
        if (seq !== this._seq) return finish();
        if (started && !speechSynthesis.speaking && !speechSynthesis.pending) return finish();
        if (Date.now() > ceiling) return finish();
      }, 250);
    });
  },

  /* Say the word, then spell it out letter by letter, then say it again.
     Bails out the moment anything else asks to speak. */
  async spell(word) {
    const token = ++this._spellToken;
    await this._speak(word);
    for (const ch of word.toUpperCase()) {
      if (ch === ' ') continue;
      if (token !== this._spellToken) return;
      await this._speak(ch, { rate: 0.6 });
      await new Promise(r => setTimeout(r, 90));
    }
    if (token !== this._spellToken) return;
    await this._speak(word);
  },

  /* Speaks one word through the very path a card tap uses, and reports what
     actually happened, so a silent app can be diagnosed from the machine it is
     silent on. Called straight from a button press. */
  soundCheck(word) {
    const hasSpeech = 'speechSynthesis' in window;
    const out = {
      word: word,
      soundOn: this.enabled,
      tabVisible: !document.hidden,
      voice: this.voice ? this.voice.name + ' (' + this.voice.lang + ')' : null,
      voicesFound: hasSpeech ? speechSynthesis.getVoices().length : 0,
      ttsOk: null, source: null, played: false, error: null
    };

    return fetch(this.ttsUrl(word, {}))
      .then(r => { out.ttsOk = r.ok; })
      .catch(() => { out.ttsOk = false; })
      .then(() => {
        // Watch both possible outputs: server audio, and the browser engine.
        let audioPlayed = false, speechStarted = false;
        const RealAudio = window.Audio;
        window.Audio = function (src) {
          const a = new RealAudio(src);
          a.addEventListener('playing', () => { audioPlayed = true; });
          a.addEventListener('ended', () => { audioPlayed = true; });
          a.addEventListener('error', () => { out.error = 'audio failed to play'; });
          return a;
        };
        const rawSpeak = hasSpeech ? speechSynthesis.speak.bind(speechSynthesis) : null;
        if (hasSpeech) {
          speechSynthesis.speak = u => {
            u.addEventListener('start', () => { speechStarted = true; });
            u.addEventListener('error', e => { out.error = e.error; });
            return rawSpeak(u);
          };
        }

        this._activated = true;               // the button press counts as one
        return this.say(word).then(() => {
          window.Audio = RealAudio;
          if (hasSpeech) speechSynthesis.speak = rawSpeak;
          out.played = audioPlayed || speechStarted;
          out.source = audioPlayed ? 'the macOS voice, played as audio'
            : speechStarted ? 'the browser’s own speech engine' : null;
          return out;
        });
      });
  },

  stop() {
    this._seq++;
    this._spellToken++;
    this._clear();
    this.stopAudio();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
};

/* ---------------- Sound effects (synthesised, no audio files) ---------------- */
const Sfx = {
  ctx: null,
  enabled: true,

  ac() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },

  tone(freq, start, dur, type, vol) {
    const ac = this.ac();
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const t = ac.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  },

  play(name) {
    if (!this.enabled) return;
    if (name === 'tap') this.tone(660, 0, 0.09, 'sine', 0.1);
    else if (name === 'right') [523, 659, 784].forEach((f, i) => this.tone(f, i * 0.09, 0.22, 'triangle', 0.16));
    else if (name === 'wrong') { this.tone(300, 0, 0.16, 'sawtooth', 0.09); this.tone(220, 0.13, 0.2, 'sawtooth', 0.09); }
    else if (name === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, i * 0.1, 0.3, 'triangle', 0.16));
    else if (name === 'star') { this.tone(880, 0, 0.12, 'sine', 0.14); this.tone(1320, 0.09, 0.18, 'sine', 0.12); }
    else if (name === 'flip') this.tone(440, 0, 0.07, 'square', 0.06);
  }
};

/* ---------------- Confetti ---------------- */
const Confetti = {
  burst(count) {
    const layer = document.getElementById('confetti');
    if (!layer) return;
    const colors = ['#ff5d73', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff8a3d'];
    for (let i = 0; i < (count || 40); i++) {
      const p = h('i', {
        class: 'confetti-bit',
        style: `left:${Math.random() * 100}%;
                background:${pick(colors)};
                animation-delay:${Math.random() * 0.35}s;
                animation-duration:${1.6 + Math.random() * 1.2}s;
                transform:rotate(${Math.random() * 360}deg);
                width:${6 + Math.random() * 8}px;height:${8 + Math.random() * 10}px;`
      });
      layer.appendChild(p);
      setTimeout(() => p.remove(), 3200);
    }
  }
};

/* ---------------- Where everything is saved ----------------

   One document on the server (`progress.json`, beside the photos), held here
   in memory and mirrored into localStorage.

   It used to be localStorage alone, which was right while Neo was one browser
   on one Mac and quietly wrong the day he could open the app on an iPad: that
   iPad started at zero stars with one photo, because the other two had only
   ever existed in Chrome. Same URL, same server, different child.

   Three things are worth knowing about how this behaves.

   **Saves are additive.** The server merges rather than overwrites — stars take
   the higher number, photos and words union by id, score histories union per
   word. So two devices used the same afternoon both keep what they did, and
   neither has to win. The cost is that removing something cannot be said as a
   snapshot, which is what `{ replace: true }` is for: deleting a photo and
   clearing the scores both mean "this is the list now".

   **A save answers with the merged document**, and adopting that answer is how
   the iPad learns about the Mac's afternoon without polling for it.

   **It still works with no server.** The mirror in localStorage is what the app
   reads when the fetch fails, so a dropped tunnel is a lost sync rather than a
   blank app, and unsaved keys stay queued for the next chance.               */
const Cloud = {
  URL: '/progress',
  MIRROR: 'neo.state.v1',
  MOVED: 'neo.moved.v1',
  SAVE_AFTER: 700,

  /* Where the app's data lived before the server had it. Read once and then
     left alone rather than deleted: they cost nothing, and they are the only
     copy of Neo's first year if this file is ever lost. */
  LEGACY: {
    progress: 'neo.progress.v1', photos: 'neo.photos.v1', words: 'neo.words.v1',
    inbox: 'neo.inbox.v1', sentences: 'neo.sentences.v1'
  },

  doc: null,
  rev: 0,
  online: false,
  _dirty: {},
  _replace: {},
  _timer: null,
  _sending: false,

  /* Usable before load() has finished and usable with no server at all, which
     is what keeps the games working offline and the tests free of a fake
     network. */
  _boot() {
    if (this.doc) return this.doc;
    this.doc = this._readLocal(this.MIRROR) || {};
    return this.doc;
  },

  _readLocal(key) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v && typeof v === 'object' ? v : null;
    } catch (e) { return null; }
  },

  get(key, fallback) {
    const v = this._boot()[key];
    return v === undefined || v === null ? fallback : v;
  },

  /* The document's own object for a key, made if it is not there yet. Used by
     the stores that mutate their value in place — what they change has to be
     the same object the next save will send. */
  own(key, make) {
    const doc = this._boot();
    if (doc[key] === undefined || doc[key] === null) doc[key] = make();
    return doc[key];
  },

  set(key, value, opts) {
    this._boot()[key] = value;
    this.touch([key], opts && opts.replace ? [key] : null);
    return true;
  },

  /* Mark keys as needing a save. `replace` names the ones where this is the
     whole truth rather than an addition; `true` means all of them. */
  touch(keys, replace) {
    this._boot();
    const rep = replace === true ? keys : (replace || []);
    keys.forEach(k => { this._dirty[k] = 1; });
    rep.forEach(k => { this._replace[k] = 1; });
    this._mirror();
    if (this._timer) clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), this.SAVE_AFTER);
  },

  _mirror() {
    try { localStorage.setItem(this.MIRROR, JSON.stringify(this.doc)); }
    catch (e) { /* private mode or full; the server is the real store */ }
  },

  /* A comparable form of the document, for telling "another device changed
     something" apart from "the server handed back what we just sent it". Keys
     are sorted because insertion order carries no meaning, and `rev` is left
     out because it goes up on every save, including our own. */
  _sig(doc) {
    try {
      return JSON.stringify(Object.keys(doc).filter(k => k !== 'rev').sort()
        .map(k => [k, doc[k]]));
    } catch (e) { return null; }          // unstringifiable: assume it moved
  },

  /* Take the server's document as ours — in place, because Progress.data and
     the photo list are references into it and a fresh object would leave every
     screen already drawn pointing at the old one.

     Keys with unsaved changes are left alone. Adopting them would throw away
     the round Neo just finished, in favour of a version of the truth that does
     not know about it yet. */
  _adopt(state, rev) {
    const doc = this._boot();
    const before = this._sig(doc);
    Object.keys(doc).forEach(k => { if (!this._dirty[k]) delete doc[k]; });
    Object.keys(state).forEach(k => { if (!this._dirty[k]) doc[k] = state[k]; });
    this.rev = rev || 0;
    this._mirror();

    /* Announced only when something actually moved. Every save answers with the
       merged document, and treating that answer as news is how the Word Report
       came to flash: drawing it counts a play, counting a play saves, the save
       came back "changed", the screen redrew — five hundred times over, once
       every SAVE_AFTER milliseconds, for as long as the page was open.

       Anything that redraws must therefore be able to write without being
       redrawn for it. The rule is that this event means another device, not
       this one. */
    const after = this._sig(doc);
    if (before === null || after === null || before !== after) {
      document.dispatchEvent(new CustomEvent('cloud'));
    }
  },

  load() {
    this._boot();
    return fetch(this.URL, { headers: { Accept: 'application/json' } })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(j => {
        if (!j || !j.state || typeof j.state !== 'object') throw new Error('shape');
        this.online = true;
        this._adopt(j.state, j.rev);
      })
      .catch(() => { this.online = false; })
      .then(() => this._moveIn())
      .then(() => this.doc);
  },

  /* Pick up what another device did. Cheap enough to run whenever the tab comes
     back to the front, which is when it matters — the iPad has been on the sofa
     while the Mac was being played on. */
  refresh() {
    if (this._sending || Object.keys(this._dirty).length) return Promise.resolve(false);
    return fetch(this.URL, { headers: { Accept: 'application/json' } })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(j => {
        if (!j || !j.state || (j.rev || 0) === this.rev) return false;
        this.online = true;
        this._adopt(j.state, j.rev);
        return true;
      })
      .catch(() => false);
  },

  /* Browsers cap a `keepalive` request body at 64KB, and refuse anything over
     it outright — not a slow request, an immediate "Failed to fetch". Neo's
     document passed that mark somewhere around his hundredth photo, and from
     then on every single save failed the same way: the app kept running from
     its localStorage mirror, the server's copy stopped moving, and no screen
     said a word about it. The two devices had quietly stopped agreeing.

     So keepalive is asked for only when it can actually be honoured. What it
     buys is a save started by pagehide outliving the page, and losing that on
     the biggest saves is the far smaller loss: one that may not finish beats
     one that is guaranteed to fail. The next change, or the next launch, sends
     it again either way — flush() puts the keys back on failure.

     Measured in bytes rather than characters, because Chinese is three bytes a
     character in UTF-8 and one in a JavaScript string; `words` and `sentences`
     are full of it, and length alone would read a 90KB body as 30KB. */
  KEEPALIVE_MAX: 60 * 1024,

  _canKeepalive(body) {
    try { return new TextEncoder().encode(body).length <= this.KEEPALIVE_MAX; }
    catch (e) { return body.length <= this.KEEPALIVE_MAX / 3; }
  },

  flush() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    const keys = Object.keys(this._dirty);
    if (!keys.length || this._sending) return Promise.resolve(false);
    const replace = Object.keys(this._replace);
    const state = {};
    keys.forEach(k => { state[k] = this.doc[k]; });
    this._dirty = {}; this._replace = {};
    this._sending = true;
    const body = JSON.stringify({ state: state, replace: replace });
    return fetch(this.URL, {
      method: 'POST', keepalive: this._canKeepalive(body),
      headers: { 'Content-Type': 'application/json' },
      body: body
    })
      .then(r => r.json())
      .then(j => {
        this._sending = false;
        if (!j || !j.state) throw new Error((j && j.error) || 'refused');
        this.online = true;
        this._adopt(j.state, j.rev);
        return true;
      })
      .catch(() => {
        // Put them back rather than losing them: the mirror still holds the
        // values, and the next change (or the next launch) tries again.
        this._sending = false;
        keys.forEach(k => { this._dirty[k] = 1; });
        replace.forEach(k => { this._replace[k] = 1; });
        this.online = false;
        return false;
      });
  },

  /* One-off, per device: lift whatever this browser saved before there was a
     server and hand it to the server, which merges it with everyone else's.

     Safe to happen on two devices in either order precisely because the merge
     is additive — the Mac's three photos and the iPad's one both survive, and
     the higher star count wins. */
  _moveIn() {
    let done = '';
    try { done = localStorage.getItem(this.MOVED) || ''; } catch (e) { return false; }
    if (done) return false;

    const doc = this.doc, keys = [];
    const old = this._readLocal(this.LEGACY.progress);
    if (old) {
      ['stars', 'known', 'stickers', 'plays', 'days', 'pron', 'speak', 'goal', 'name']
        .forEach(k => { if (old[k] !== undefined) { doc[k] = old[k]; keys.push(k); } });
    }
    [['photos', 'photos'], ['words', 'words'], ['inbox', 'inbox']].forEach(pair => {
      const v = this._readLocal(this.LEGACY[pair[0]]);
      if (Array.isArray(v) && v.length) { doc[pair[1]] = v; keys.push(pair[1]); }
    });
    const sent = this._readLocal(this.LEGACY.sentences);
    if (sent) { doc.sentences = sent; keys.push('sentences'); }

    if (!keys.length) { this._markMoved(); return false; }
    if (!this.online) {
      // Nothing to hand it to yet. The values are in the document so the app
      // is not empty, and this runs again on the next launch.
      this._mirror();
      return false;
    }
    this._markMoved();
    this.touch(keys);
    return this.flush();
  },

  _markMoved() {
    try { localStorage.setItem(this.MOVED, new Date().toISOString()); } catch (e) { /* ignore */ }
  }
};

/* ---------------- Progress ---------------- */
const Progress = {
  /* The document is the store. `data` is a reference into it rather than a
     copy, so every `this.data.x = y` below already is the saved value and
     `save()` only has to say which keys moved. */
  KEYS: ['stars', 'known', 'stickers', 'plays', 'days', 'pron', 'speak', 'goal', 'name'],
  data: null,

  load() {
    const d = Cloud._boot();
    /* Whatever is invented here has to be saved, not merely held. Otherwise the
       server's copy keeps a different shape from this one, every answer it
       sends back reads as a change, and the screen redraws on a timer. One save
       settles it: the next load finds the keys already there. */
    let invented = false;
    const need = (k, make) => { if (!d[k]) { d[k] = make(); invented = true; } };
    if (typeof d.stars !== 'number' || !isFinite(d.stars)) { d.stars = 0; invented = true; }
    need('known', () => ({}));
    need('stickers', () => []);
    need('plays', () => ({}));
    need('days', () => []);
    need('pron', () => ({}));                // added later than the rest
    need('speak', () => []);
    need('name', () => 'Neo');
    /* The server unions days from every device, so they can arrive interleaved;
       streak() walks the list backwards and needs them in order.

       Sorting them is the client saying "this is the list", so the save has to
       say `replace` — and this is the one place where forgetting that does not
       merely lose an edit, it spins. `_union` on the server keeps the order it
       already had, so a plain save leaves the server's copy interleaved; it
       hands that back; `_adopt` sees a document that differs from the sorted
       one we hold and announces a change; the change reloads Progress; the
       reload sorts and saves again. Once every SAVE_AFTER milliseconds, for as
       long as the tab is open, with the home screen redrawing each time.

       `replace` costs a day that another device added in the moment between
       this page reading the document and writing it back — the same race a
       deleted photo already accepts, and the device that lost it puts its own
       day back the next time it is opened. */
    const order = d.days.join();
    d.days.sort();
    const reordered = d.days.join() !== order;
    this.data = d;
    if (this.touchToday() || invented || reordered) {
      this.save(reordered ? ['days'] : undefined);
    }
    return this.data;
  },

  /* `replace` names the keys where what is being saved is the whole list
     rather than an addition — see Cloud. Everything else merges. */
  save(replace) {
    Cloud.touch(this.KEYS, replace);
    document.dispatchEvent(new CustomEvent('progress'));
  },

  touchToday() {
    const d = new Date().toISOString().slice(0, 10);
    if (this.data.days.indexOf(d) >= 0) return false;
    this.data.days.push(d);
    this.data.days.sort();
    if (this.data.days.length > 400) this.data.days.shift();
    return true;
  },

  addStars(n) {
    this.data.stars += n;
    this.checkStickers();
    this.save();
  },

  /* Each correct answer nudges a word toward "known" (3 hits = learned). */
  sawWord(word, correct) {
    const k = this.data.known[word] || 0;
    this.data.known[word] = Math.max(0, Math.min(3, k + (correct ? 1 : -1)));
    this.save();
  },

  learnedCount() {
    return Object.values(this.data.known).filter(v => v >= 3).length;
  },

  /* ---- how well each word is said, attempt by attempt ----
     One entry per recording, oldest first, so the Word Report can draw a real
     trend rather than only the latest number. Capped per word: a child can
     record the same word fifty times in an afternoon, and localStorage is
     small. Keyed lowercase — "Cat" and "cat" are the same practice. */
  MAX_TRIES: 40,

  logScore(word, score) {
    const k = String(word || '').toLowerCase().trim();
    const s = Math.max(0, Math.min(100, Math.round(score)));
    if (!k || !isFinite(s)) return;
    const list = this.data.pron[k] = this.data.pron[k] || [];
    list.push({ d: new Date().toISOString().slice(0, 10), s });
    if (list.length > this.MAX_TRIES) list.splice(0, list.length - this.MAX_TRIES);
    this.save();
  },

  scores(word) {
    return this.data.pron[String(word || '').toLowerCase().trim()] || [];
  },

  /* Said well enough, often enough — the same shape as English Coach's rule:
     the last N attempts all at or above the bar. One good take is luck.

     N and the bar are settable and saved, because the right pair is not a
     constant: 3 × 80 is a fair default, but a child starting out needs a bar he
     can actually clear or the report shows a permanent zero, and a child who
     has cleared it needs it raised or the report stops telling him anything.
     Kept as getters over `data.goal` so every existing reader of
     `Progress.SAYS_WELL_MIN` — the trend goal line, the colours, the chime on a
     good take — follows the setting without knowing it moved. */
  GOAL: { n: 3, min: 80 },
  N_RANGE: [1, 2, 3, 4, 5, 6, 8, 10],
  MIN_RANGE: [50, 55, 60, 65, 70, 75, 80, 85, 90, 95],

  get SAYS_WELL_N() { return (this.data && this.data.goal && this.data.goal.n) || this.GOAL.n; },
  get SAYS_WELL_MIN() { return (this.data && this.data.goal && this.data.goal.min) || this.GOAL.min; },

  setGoal(n, min) {
    const near = (v, list, fb) => {
      const x = Math.round(Number(v));
      return isFinite(x) ? list.reduce((b, c) =>
        Math.abs(c - x) < Math.abs(b - x) ? c : b) : fb;
    };
    this.data.goal = {
      n: near(n, this.N_RANGE, this.SAYS_WELL_N),
      min: near(min, this.MIN_RANGE, this.SAYS_WELL_MIN)
    };
    this.save();
    return this.data.goal;
  },

  goalIsDefault() {
    return this.SAYS_WELL_N === this.GOAL.n && this.SAYS_WELL_MIN === this.GOAL.min;
  },

  saysWell(word) {
    const a = this.scores(word);
    return a.length >= this.SAYS_WELL_N
      && a.slice(-this.SAYS_WELL_N).every(o => o.s >= this.SAYS_WELL_MIN);
  },

  spokenWords() {
    return Object.keys(this.data.pron).filter(w => this.data.pron[w].length);
  },

  /* ---- whole sentences: the score, and how long he spoke for ----
     Kept apart from the per-word scores because they answer different
     questions. A word score says "can he pronounce this"; a sentence score
     says "can he speak", and the seconds add up into the only measure of
     practice that is not a proxy — time actually spent talking. */
  MAX_SPEAKS: 200,

  logSpeak(res) {
    if (!res || typeof res.score !== 'number') return;
    const list = this.data.speak = this.data.speak || [];
    list.push({
      t: Date.now(),
      d: new Date().toISOString().slice(0, 10),
      s: Math.max(0, Math.min(100, Math.round(res.score))),
      sec: Math.max(0, Math.round((res.seconds || 0) * 10) / 10),
      acc: res.accuracy == null ? null : Math.round(res.accuracy),
      flu: res.fluency == null ? null : Math.round(res.fluency),
      said: String(res.said || '').slice(0, 160)
    });
    if (list.length > this.MAX_SPEAKS) list.splice(0, list.length - this.MAX_SPEAKS);
    this.save();
  },

  speaks() { return this.data.speak || []; },

  speakTotals() {
    const all = this.speaks();
    const today = new Date().toISOString().slice(0, 10);
    const sum = (a, f) => a.reduce((n, x) => n + (f(x) || 0), 0);
    const todays = all.filter(x => x.d === today);
    return {
      count: all.length,
      seconds: sum(all, x => x.sec),
      todaySeconds: sum(todays, x => x.sec),
      todayCount: todays.length,
      avg: all.length ? Math.round(sum(all, x => x.s) / all.length) : null,
      best: all.length ? Math.max.apply(null, all.map(x => x.s)) : null,
      days: Object.keys(all.reduce((m, x) => (m[x.d] = 1, m), {})).length
    };
  },

  /* Start the scores over. Deliberately narrow: it clears recordings' scores
     and nothing else. Stars, stickers, the words themselves and Neo's photos
     all survive, because "my scores are a mess, let me start again" must never
     cost him the vocabulary he collected or the stars he earned. */
  resetScores(what) {
    const n = { words: this.spokenWords().length, speaks: this.speaks().length };
    const gone = [];
    if (what === 'words' || what === 'all') { this.data.pron = {}; gone.push('pron'); }
    if (what === 'speak' || what === 'all') { this.data.speak = []; gone.push('speak'); }
    // Only the cleared keys are replaced. Saying "replace everything" would
    // also push this device's star count over the other device's, and tidying
    // up the scores must not quietly cost stars earned on the iPad.
    this.save(gone);
    return n;
  },

  playedGame(id) {
    this.data.plays[id] = (this.data.plays[id] || 0) + 1;
    this.save();
  },

  /* Streak of consecutive calendar days with any activity. */
  streak() {
    const days = this.data.days;
    if (!days.length) return 0;
    let n = 1;
    for (let i = days.length - 1; i > 0; i--) {
      const a = new Date(days[i]), b = new Date(days[i - 1]);
      if (Math.round((a - b) / 86400000) === 1) n++; else break;
    }
    return n;
  },

  checkStickers() {
    STICKERS.forEach(s => {
      if (!this.data.stickers.includes(s.id) && s.test(this.data, this)) {
        this.data.stickers.push(s.id);
        setTimeout(() => showSticker(s), 500);
      }
    });
  },

  /* Start over. Narrow on purpose: it empties the nine keys Progress owns and
     leaves the photos and the word box alone, which is what it always did back
     when those were a separate localStorage key. Everything here is replaced
     rather than merged, or the server would hand it all straight back. */
  reset() {
    Object.assign(this.data, {
      stars: 0, known: {}, stickers: [], plays: {}, days: [],
      pron: {}, speak: [], name: 'Neo'
    });
    this.data.goal = { n: this.GOAL.n, min: this.GOAL.min };
    this.touchToday();
    this.save(true);
  }
};

/* ---------------- Sentence Train's sentences ----------------

   Three sources feed the train, and none of them is the list:

   - the eighteen built-ins in data.js, which never change;
   - the descriptions Photo Words wrote for Neo's own photos, split into their
     separate sentences — "I swim in the pool. I wear a cap." is two rounds'
     worth, not one;
   - whatever a grown-up typed into the editor.

   What is stored here is only the *difference* from all that: a sentence turned
   off, a sentence rewritten, a sentence added. Saving the finished list instead
   would have been simpler and wrong — a photo described tomorrow would never
   reach the train, and the day data.js gains a nineteenth sentence Neo would
   never see it.

   Edits are keyed by the original wording, never by position. Reordering
   data.js or deleting a photo must not silently re-point an edit at some other
   sentence. */
const SentenceStore = {
  KEY: 'sentences',

  /* One wagon per word, tapped by a six-year-old. Two words is not a puzzle,
     and ten is a wall of buttons on a phone. Photo descriptions are aimed at
     roughly this length already; the odd long one is left out of the game
     rather than being cut down, because half a sentence is not English. */
  MIN_WORDS: 3,
  MAX_WORDS: 9,

  /* Read straight out of the document every time rather than cached, so a
     change made on the other device is picked up the moment it is adopted. */
  load() {
    let d = Cloud.own(this.KEY, () => ({}));
    // Same reason as Progress.load: a shape only this device knows about makes
    // every answer from the server look like news from the other one.
    let invented = false;
    if (typeof d !== 'object' || Array.isArray(d)) {
      d = {}; Cloud.doc[this.KEY] = d; invented = true;
    }
    if (!d.edit || typeof d.edit !== 'object') { d.edit = {}; invented = true; }
    if (!d.off || typeof d.off !== 'object') { d.off = {}; invented = true; }
    if (!Array.isArray(d.own)) { d.own = []; invented = true; }
    this._d = d;
    if (invented) Cloud.touch([this.KEY]);
    return d;
  },
  /* `shrunk` for the operations that take something away — switching a
     sentence back on, deleting one, undoing everything. The server merges
     otherwise, and a merge can only ever add. */
  save(shrunk) {
    Cloud.set(this.KEY, this.load(), { replace: !!shrunk });
  },

  /* The train compares what Neo built word-for-word against the answer, so a
     sentence carrying punctuation is a sentence he cannot get right: the full
     stop would have to be typed into a wagon. Strip it on the way in, once,
     rather than everywhere it is read. */
  clean(s) {
    return String(s == null ? '' : s)
      .replace(/[^0-9A-Za-z'\- ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },
  key(s) { return this.clean(s).toLowerCase(); },
  wordsIn(s) { const c = this.clean(s); return c ? c.split(' ') : []; },
  playable(s) {
    const n = this.wordsIn(s).length;
    return n >= this.MIN_WORDS && n <= this.MAX_WORDS;
  },

  /* Every sentence Neo could meet, including the ones switched off — the
     editor has to show those or there would be no way to switch them back on.
     Deduped by wording: a photo that says "I like apples" should not put a
     second identical round in the train. */
  all() {
    const d = this.load();
    const seen = {}, out = [];
    const from = (raw, src) => {
      const s0 = this.clean(raw && raw.s);
      const k = this.key(s0);
      if (!k || seen[k]) return;
      seen[k] = 1;
      const e = d.edit[k] || {};
      out.push({
        id: k, src: src,
        s: this.clean(e.s != null ? e.s : s0),
        zh: e.zh != null ? e.zh : (raw.zh || ''),
        e: e.e != null ? e.e : (raw.e || '🚂'),
        img: raw.img || '', off: !!d.off[k], edited: !!d.edit[k]
      });
    };
    (typeof SENTENCES !== 'undefined' ? SENTENCES : []).forEach(x => from(x, 'book'));
    (typeof photoSentences === 'function' ? photoSentences() : []).forEach(x => from(x, 'photo'));
    d.own.forEach(o => {
      const k = this.key(o.s);
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push({ id: o.id, src: 'own', s: this.clean(o.s), zh: o.zh || '',
                 e: o.e || '🚂', img: '', off: false, edited: false });
    });
    return out;
  },

  /* What the game may actually deal out. */
  usable() { return this.all().filter(x => !x.off && this.playable(x.s)); },

  /* ---------------- dealing ----------------

     A hand of sentences for one run of the train, drawn so that every sentence
     is met once before any is met twice.

     Shuffling the whole list and taking the first ten looks fair and is not.
     Each run starts a fresh shuffle, so with sixty sentences and ten a run the
     chance of a given one appearing is the same every time — which means over
     a week some come up four times and some never come up at all. That is how
     a list this size ends up feeling like a list of fifteen.

     So the deck is dealt instead of re-shuffled: the remaining sentences live
     in a bag that survives between runs, and the bag is refilled only once it
     is empty. Six runs in a row therefore cover sixty different sentences.

     The bag is kept on the device, not in the cloud document. It is not
     something Neo has learned — it is where this browser had got to — and
     syncing it would mean two devices constantly overwriting each other's
     place in the deck, plus a write on every single run. */
  BAG: 'neo.train.bag',

  _bag() {
    try { const v = JSON.parse(localStorage.getItem(this.BAG)); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  },
  _keepBag(ids) {
    try { localStorage.setItem(this.BAG, JSON.stringify(ids)); } catch (e) { /* private mode */ }
  },

  deal(n) {
    const pool = this.usable();
    if (!pool.length) return [];

    const byId = {};
    pool.forEach(x => { byId[x.id] = x; });

    /* Ids are made from the wording, so editing a sentence retires its id and
       adding one mints a new one. Anything in the bag that no longer exists is
       dropped here; anything new joins at the next refill. */
    let bag = this._bag().filter(id => byId[id]);

    const hand = [], taken = {};
    while (hand.length < n) {
      if (!bag.length) {
        /* A refill leaves out what this hand already holds, so a short list
           gives a short run rather than the same sentence twice in one go. */
        bag = shuffle(pool.map(x => x.id).filter(id => !taken[id]));
        if (!bag.length) break;               // fewer sentences than asked for
      }
      const id = bag.shift();
      if (taken[id]) continue;
      taken[id] = 1;
      hand.push(byId[id]);
    }

    this._keepBag(bag);
    return hand;
  },

  edit(id, patch) {
    const d = this.load();
    const p = {};
    if (patch.s != null) p.s = this.clean(patch.s);
    if (patch.zh != null) p.zh = String(patch.zh).trim().slice(0, 60);
    if (patch.e != null) p.e = String(patch.e).trim().slice(0, 8) || '🚂';
    const own = d.own.filter(o => o.id === id)[0];
    if (own) Object.assign(own, p);
    else d.edit[id] = Object.assign({}, d.edit[id], p);
    this.save();
  },

  /* Built-ins and photo sentences are hidden, never deleted — the source is
     still there and would come straight back. Something typed by hand has no
     source to come back from, so that one really goes. */
  hide(id, off) {
    const d = this.load();
    if (d.own.filter(o => o.id === id).length) {
      if (off) d.own = d.own.filter(o => o.id !== id);
      this.save(off);                    // deleting one shrinks the list
      return;
    }
    if (off) d.off[id] = 1; else delete d.off[id];
    this.save(!off);                     // switching one back on removes a key
  },

  add(item) {
    const s = this.clean(item && item.s);
    if (!this.playable(s)) return null;
    const d = this.load();
    // Typing one that already exists brings it back rather than making a twin.
    const dup = this.all().filter(x => x.id === this.key(s))[0];
    if (dup) { delete d.off[dup.id]; this.save(true); return dup; }
    const o = {
      id: 'own:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      s: s, zh: String((item && item.zh) || '').trim().slice(0, 60),
      e: String((item && item.e) || '').trim().slice(0, 8) || '🚂'
    };
    d.own.push(o);
    this.save();
    return o;
  },

  restoreOne(id) {
    const d = this.load();
    delete d.edit[id];
    delete d.off[id];
    this.save(true);
  },

  changed() {
    const d = this.load();
    return !!(d.own.length || Object.keys(d.edit).length || Object.keys(d.off).length);
  },

  /* Only the differences go. Photos and built-ins are untouched by definition,
     because they were never in here. */
  restore() {
    Cloud.set(this.KEY, { edit: {}, off: {}, own: [] }, { replace: true });
    this._d = null;
  }
};

const STICKERS = [
  { id: 'first-star', e: '⭐', name: 'First Star', zh: '第一颗星', test: d => d.stars >= 1 },
  { id: 'ten-stars', e: '🌟', name: 'Ten Stars', zh: '十颗星', test: d => d.stars >= 10 },
  { id: 'fifty-stars', e: '✨', name: 'Fifty Stars', zh: '五十颗星', test: d => d.stars >= 50 },
  { id: 'hundred', e: '💯', name: 'One Hundred!', zh: '一百颗星', test: d => d.stars >= 100 },
  { id: 'word10', e: '📗', name: '10 Words', zh: '会10个词', test: (d, P) => P.learnedCount() >= 10 },
  { id: 'word30', e: '📚', name: '30 Words', zh: '会30个词', test: (d, P) => P.learnedCount() >= 30 },
  { id: 'word60', e: '🏆', name: '60 Words', zh: '会60个词', test: (d, P) => P.learnedCount() >= 60 },
  { id: 'reader', e: '📖', name: 'Story Reader', zh: '小小读者', test: d => (d.plays.story || 0) >= 3 },
  { id: 'photog', e: '📸', name: 'Photo Reporter', zh: '小小摄影师', test: d => (d.plays.photo || 0) >= 3 },
  { id: 'collector', e: '🧰', name: 'Word Collector', zh: '单词收藏家', test: d => (d.plays.words || 0) >= 3 },
  { id: 'speaker', e: '🎤', name: 'Brave Speaker', zh: '勇敢开口', test: d => (d.plays.sayit || 0) >= 3 },
  { id: 'builder', e: '🧩', name: 'Word Builder', zh: '拼词高手', test: d => (d.plays.spell || 0) >= 3 },
  { id: 'streak3', e: '🔥', name: '3 Day Streak', zh: '连续3天', test: (d, P) => P.streak() >= 3 },
  { id: 'streak7', e: '🚀', name: '7 Day Streak', zh: '连续7天', test: (d, P) => P.streak() >= 7 }
];

/* ---------------- Toasts ---------------- */
function showSticker(s) {
  Sfx.play('win');
  Confetti.burst(60);
  const card = h('div', { class: 'sticker-pop' }, [
    h('div', { class: 'sp-label', text: 'New sticker! 新贴纸！' }),
    h('div', { class: 'sp-emoji', text: s.e }),
    h('div', { class: 'sp-name', text: s.name }),
    h('div', { class: 'sp-zh', text: s.zh })
  ]);
  document.body.appendChild(card);
  Voice.say('You earned a sticker!');
  setTimeout(() => { card.classList.add('out'); setTimeout(() => card.remove(), 400); }, 2400);
}

function toast(msg) {
  const t = h('div', { class: 'toast', text: msg });
  document.body.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2200);
}

/* Floating "+1 ⭐" that drifts up from wherever the child tapped. */
function starPop(x, y, n) {
  const s = h('div', { class: 'star-pop', text: '+' + (n || 1) + ' ⭐' });
  s.style.left = x + 'px';
  s.style.top = y + 'px';
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 1200);
}
