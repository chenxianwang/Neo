/* Neo — the activities. Each game exposes render(root) and draws itself into the screen. */

/* ---- where every game gets its words ----

   `poolFor` is the single funnel: all five word games call it and nothing else
   reads the word tables directly. So Photo Words feeding the rest of the app is
   one change here rather than five, and a photo taken this afternoon is in the
   next round of Memory Match with no code knowing about it.

   The built-in list is 171 words that will never change. What Neo photographed
   is the part that grows, and it is the part he has a reason to care about —
   his own ukulele, not a stock drawing of one. */
const MINE = { id: 'mine', name: 'My words', emoji: '📸', color: '#20c997' };

/* Photo Words and hand-added words, in the shape the games expect.

   `dull` marks an emoji that is a placeholder rather than a picture: 🔤 is what
   both the server and the word box fall back to when nothing was supplied, and
   ✏️ is what a word typed by hand gets. Judged by provenance, not by which
   glyph it is — the built-in list has a `pencil` that is ✏️ on purpose, and a
   rule that blacklisted the glyph would have quietly thrown that word out of
   two games. */
function photoPool() {
  if (typeof PhotoStore === 'undefined') return [];

  /* Where each word was photographed, so the picture games can show the thing
     itself rather than a glyph that stands for it. A word remembers every photo
     it came from and outlives all of them — deleting a photo deliberately keeps
     the English it taught — so the first pid that is still in the list wins, and
     a word whose photos have all gone falls back to its emoji. */
  const url = {};
  if (typeof PhotoStore.photos === 'function') {
    PhotoStore.photos().forEach(p => { if (p && p.id && p.url) url[p.id] = p.url; });
  }

  return PhotoStore.words().map(w => {
    const pid = (w.pids || []).filter(id => url[id])[0];
    return {
      w: w.word, zh: w.zh || '', e: w.emoji || '🔤',
      topic: MINE.id, color: MINE.color, mine: true,
      pic: pid ? url[pid] : null,
      dull: !w.emoji || w.emoji === '🔤' || !!w.hand
    };
  });
}

/* One rung of the K1–K9 ladder, in the shape the games expect.

   The ladder is not folded into 'all' and never should be: it is 1781 words
   ordered by school year, and a six-year-old meeting `nevertheless` in Listen
   & Pick because it happened to be shuffled in would learn only that the game
   is unfair. It is reachable on purpose — from Word Ladder, and from the one
   chip in every game's topic row that follows whichever year he is in.

   `dull` on a word with no emoji, exactly as photoPool marks a placeholder:
   most of the ladder has no picture, and picturePool reads `dull` to keep those
   words out of the two games that ask a child to tell pictures apart. They stay
   playable in Word World, Say It! and Word Builder, which ask nothing of it. */
function kPool(level) {
  return level.words.map(w => ({
    w: w.w, zh: w.zh, e: w.e || '🔤',
    topic: level.id, color: level.color, dull: !w.e
  }));
}

function poolFor(topicId) {
  if (topicId === MINE.id) return photoPool();
  if (typeof KLEVELS !== 'undefined') {
    const lv = KLEVELS.find(l => l.id === topicId);
    if (lv) return kPool(lv);
  }
  if (!topicId || topicId === 'all') {
    // Built-ins first and photo words appended, deduped by word: a photo that
    // names "chair" should not put a second chair in Memory Match, and the
    // built-in entry is the one with the hand-picked emoji and a topic colour.
    const seen = {};
    ALL_WORDS.forEach(w => { seen[w.w] = 1; });
    return ALL_WORDS.concat(photoPool().filter(w => !seen[w.w]));
  }
  const t = TOPICS.find(t => t.id === topicId);
  return t ? t.words.map(w => Object.assign({ topic: t.id, color: t.color }, w)) : ALL_WORDS;
}

/* Words a picture-matching game can actually use.

   Listen & Pick and Memory Match both ask the child to tell words apart *by
   their picture*. Two words showing the same one — two 🔤 fallbacks, or two
   words he added by hand as ✏️ — makes a round the child cannot win: he taps a
   picture that is genuinely right and is told he is wrong. That never happened
   with the built-in list, where every emoji was chosen once by hand; it becomes
   likely the moment his own words join in. So those games draw from here.

   A word Neo photographed has a second thing it can show: the photo itself. So
   each word claims one of two faces, in that order, and is dropped only if both
   are already taken.

   The photo first, because it belongs to that word and nothing else can wear
   it — which is what the emoji rule used to cost him. Built-ins came first in
   the pool, so 112 of his own words, ukulele and pool and ladder among them,
   were silently absent from both games: a stock word already wore 🎸 or 🏊
   or 🪜. Claiming the photo brings 19 of those back and, more to the point,
   puts his own photograph on 82 of the words rather than a glyph that merely
   stands for one. His ukulele, in his house, is the better picture anyway.

   The emoji second, and this is the half that must not be dropped: one photo
   names half a dozen things, and only one of them can *be* that photo. The
   other five fall back to the emoji rule exactly as before. Claiming the photo
   for all six would show six identical pictures — the very round this whole
   function exists to prevent — and reading a face per word rather than a face
   per source is the difference between adding 19 words and losing 69.

   A word dropped here keeps its place in Word World, Say It! and Word Builder,
   which ask nothing of the picture. */
function picturePool(pool) {
  const pics = {}, emo = {};
  const out = [];
  pool.forEach(w => {
    if (w.pic && !pics[w.pic]) { pics[w.pic] = 1; out.push(w); return; }
    const e = w.dull ? '' : w.e;
    // A copy, with the photo taken off: this word is playing as its emoji, and
    // wordFace reads `pic` to decide what to draw. The original is left alone
    // because for 'all' it is the shared entry every other game reads too.
    if (e && !emo[e]) { emo[e] = 1; out.push(Object.assign({}, w, { pic: null })); }
  });
  return out;
}

/* The face of a word in those two games: his own photo where there is one, the
   emoji otherwise. `alt` is deliberately empty — the word is the answer, and a
   screen reader announcing it would give the round away. */
function wordFace(w, cls) {
  return w.pic
    ? h('img', { class: cls + ' pic', src: w.pic, alt: '', loading: 'lazy' })
    : h('div', { class: cls, text: w.e });
}

/* Not enough words to play with — say so, and say what to do about it. Reached
   by picking 📸 My words before there are many, which is exactly when a child
   is most likely to think the game is broken. */
function needWords(stage, have, need, why) {
  stage.innerHTML = '';
  stage.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
    h('div', { style: 'font-size:72px', text: '📸' }),
    h('div', { class: 'q-prompt', text: 'Not enough words for this game yet' }),
    h('div', { class: 'q-sub', text: (why || '') + '还需要多一些单词 · ' + have + ' of ' + need }),
    h('div', { class: 'btn-row' }, [
      h('button', { class: 'btn primary', onclick: () => go('photo') }, '📸 Take a photo'),
      h('button', { class: 'btn ghost', onclick: () => go('report') }, '📊 Add a word')
    ])
  ]));
  return false;
}

/* Chip row for choosing a topic. Remembers the choice per game. */
const topicChoice = {};
function topicPicker(gameId, onChange) {
  const cur = topicChoice[gameId] || 'all';
  const row = h('div', { class: 'chips' });
  const mk = (id, label, emoji, color) => {
    const on = cur === id;
    const c = h('button', {
      class: 'chip' + (on ? ' on' : ''),
      style: on ? `background:${color};color:#fff` : '',
      onclick: () => { Sfx.play('tap'); topicChoice[gameId] = id; onChange(id); }
    }, [h('span', { text: emoji }), h('span', { text: label })]);
    if (on) chosen = c;
    row.appendChild(c);
  };
  let chosen = null;
  mk('all', 'All', '🌈', '#8b5cf6');
  // Second, right after All, because it is the pile he cares about — and only
  // when there is something in it. A chip that leads to an empty game is worse
  // than no chip.
  if (photoPool().length) mk(MINE.id, MINE.name, MINE.emoji, MINE.color);
  /* Third: the rung of the ladder he is on, and only that one. Nine more chips
     would push the topics off the end of the row, and eight of them would be
     years he is not in — the ladder itself is where you go to change year.

     Hidden in the two picture games when that year cannot fill a round, for the
     same reason 📸 is hidden when there are no photos. The ladder gets more
     abstract as it climbs and the pictures run out with it: K1 offers 104 and
     K9 offers none, because 九年级 is `nevertheless` and `hypothesis`. Left in,
     the chip would take Neo to a game that cannot deal a hand and then advise
     him to go and take a photograph, which has nothing to do with what went
     wrong. Those words are still his to practise — in Word Ladder, where the
     question is the meaning, and in Word World and Say It!. */
  if (typeof KStore !== 'undefined') {
    const lv = KStore.level();
    const needs = gameId === 'listen' ? 4 : gameId === 'match' ? 6 : 0;
    if (!needs || picturePool(poolFor(lv.id)).length >= needs) {
      mk(lv.id, lv.name + ' ' + lv.zh, lv.emoji, lv.color);
    }
  }
  TOPICS.forEach(t => mk(t.id, t.name, t.emoji, t.color));

  /* Now that the row scrolls, the chosen topic can be off to the right of it —
     so coming back to a game would look like it had forgotten the choice. After
     the row is on the page, so the browser knows how wide anything is. */
  if (chosen) {
    setTimeout(() => {
      if (!chosen.isConnected) return;
      const far = chosen.offsetLeft + chosen.offsetWidth - row.clientWidth;
      if (far > 0) row.scrollLeft = far + 16;
    }, 0);
  }
  return row;
}

function scoreBar(done, total) {
  return h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(done / total * 100)}%` }));
}

/* Award a star with a little pop where the child tapped. */
function reward(ev, n) {
  Progress.addStars(n || 1);
  Sfx.play('star');
  const x = ev && ev.clientX ? ev.clientX : window.innerWidth / 2;
  const y = ev && ev.clientY ? ev.clientY : window.innerHeight / 2;
  starPop(x, y, n || 1);
}

/* End-of-round celebration screen. */
function finishRound(root, opts) {
  Sfx.play('win');
  Confetti.burst(70);
  Voice.say(opts.score === opts.total ? 'Perfect! Amazing job!' : 'Great job!');
  // Keep the screen header (the Home button) and clear only the game area.
  [...root.children].forEach(c => { if (!c.classList.contains('screen-head')) c.remove(); });
  root.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
    h('div', { style: 'font-size:82px;line-height:1', text: opts.score === opts.total ? '🏆' : '🎉' }),
    h('div', { style: 'font-size:30px;font-weight:800;margin-top:6px', text: 'Well done!' }),
    h('div', { style: 'font-size:16px;color:var(--ink-soft);font-weight:700', text: '真棒！' }),
    h('div', { style: 'font-size:24px;font-weight:800;margin-top:14px', text: `${opts.score} / ${opts.total} ⭐` }),
    h('div', { class: 'btn-row' }, [
      h('button', { class: 'btn primary', onclick: opts.again }, '🔁 Play again'),
      h('button', { class: 'btn ghost', onclick: () => go('home') }, '🏠 Home')
    ])
  ]));
}

const GAMES = {};

/* ============================================================
   1. Word World — tap-to-hear flashcards
   ============================================================ */
GAMES.cards = {
  name: 'Word World', zh: '单词世界', emoji: '🃏', color: '#ff8a3d',
  note: 'Tap a card to hear the word.',
  render(root) {
    Progress.playedGame('cards');
    let pool = shuffle(poolFor(topicChoice.cards || 'all'));
    let i = 0;

    const stage = h('div');
    const draw = () => {
      if (!pool.length) return needWords(stage, 0, 1);
      const w = pool[i];
      const known = (Progress.data.known[w.w] || 0) >= 3;
      stage.innerHTML = '';
      const card = h('div', {
        class: 'flashcard',
        style: `background:linear-gradient(150deg,${w.color},${shade(w.color, -22)})`,
        onclick: () => { Sfx.play('tap'); Voice.say(w.w); }
      }, [
        known ? h('div', { class: 'fc-known', text: '⭐' }) : h('span'),
        h('div', { class: 'fc-emoji', text: w.e }),
        h('div', { class: 'fc-word', text: w.w }),
        h('div', { class: 'fc-zh', text: w.zh }),
        h('div', { class: 'fc-hint', text: '👆 tap me / 点我听' })
      ]);
      stage.appendChild(h('div', { class: 'card-stage' }, card));
      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn ghost', onclick: () => { i = (i - 1 + pool.length) % pool.length; draw(); } }, '⬅️'),
        h('button', { class: 'btn blue', onclick: () => { Voice.spell(w.w); } }, '🔤 Spell it'),
        h('button', {
          class: 'btn warm',
          onclick: ev => { Progress.sawWord(w.w, true); reward(ev, 1); draw(); }
        }, '⭐ I know it!'),
        // draw() speaks the new word itself — saying it again here would cancel it.
        h('button', { class: 'btn primary', onclick: () => { i = (i + 1) % pool.length; draw(); } }, 'Next ➡️')
      ]));
      stage.appendChild(h('div', { class: 'counter', text: `${i + 1} / ${pool.length}` }));
      Voice.say(w.w);
    };

    root.appendChild(topicPicker('cards', id => {
      pool = shuffle(poolFor(id)); i = 0; go('cards');
    }));
    root.appendChild(stage);
    draw();
  }
};

/* ============================================================
   2. Listen & Pick — hear it, tap the right picture
   ============================================================ */
GAMES.listen = {
  name: 'Listen & Pick', zh: '听一听', emoji: '👂', color: '#4cc9f0',
  note: 'Hear a word, tap the picture.',
  render(root) {
    Progress.playedGame('listen');
    const TOTAL = 8;
    let round = 0, score = 0, locked = false;
    // Four distinct pictures per round, so the answer is never ambiguous.
    // Neo's own photo where he has one, the emoji where he has not.
    const pool = picturePool(poolFor(topicChoice.listen || 'all'));
    const stage = h('div');

    const next = () => {
      if (pool.length < 4) {
        return needWords(stage, pool.length, 4,
          'This game needs four different pictures. ');
      }
      if (round >= TOTAL) return finishRound(root, { score, total: TOTAL, again: () => go('listen') });
      locked = false;
      const opts = sample(pool, 4);
      const target = pick(opts);
      stage.innerHTML = '';
      stage.appendChild(scoreBar(round, TOTAL));
      stage.appendChild(h('div', { class: 'q-prompt', text: 'Which one is it?' }));
      stage.appendChild(h('div', { class: 'q-sub', text: '听一听，点出正确的图片' }));
      stage.appendChild(h('button', {
        class: 'speaker-btn', onclick: () => Voice.say(target.w)
      }, '🔊'));
      const grid = h('div', { class: 'opt-grid' });
      opts.forEach(o => {
        const b = h('button', { class: 'opt' }, [
          wordFace(o, 'opt-emoji'),
          h('div', { class: 'opt-zh', text: o.zh })
        ]);
        b.addEventListener('click', ev => {
          if (locked) return;
          locked = true;
          const ok = o.w === target.w;
          b.classList.add(ok ? 'right' : 'wrong');
          b.appendChild(h('div', { class: 'opt-word', text: o.w }));
          Progress.sawWord(target.w, ok);
          if (ok) { score++; Sfx.play('right'); reward(ev); Voice.say('Yes! ' + target.w); }
          else { Sfx.play('wrong'); Voice.say('Try again. This is ' + target.w); }
          setTimeout(() => { round++; next(); }, ok ? 1100 : 1900);
        });
        grid.appendChild(b);
      });
      stage.appendChild(grid);
      stage.appendChild(h('div', { class: 'counter', text: `Round ${round + 1} of ${TOTAL} · ⭐ ${score}` }));
      setTimeout(() => Voice.say(target.w), 350);
    };

    root.appendChild(topicPicker('listen', () => go('listen')));
    root.appendChild(stage);
    next();
  }
};

/* ============================================================
   3. Say It! — speak the word and get it scored
   ============================================================

   Two different checks live here, and which one runs depends on the machine.

   With scoring available (see js/pron.js), the word is recorded and graded by
   Azure out of 100 — how well it was pronounced, not merely whether it was
   recognised. That is a much better answer to "did I say it right?", and it is
   what fills the Word Report.

   Without it, the original check stands: the browser's own recogniser listens
   and says yes or no. It needs no key and no network round trip, so it stays
   as the fallback rather than the game going dead.                            */
GAMES.sayit = {
  name: 'Say It!', zh: '说一说', emoji: '🎤', color: '#ff5d73',
  note: 'Say the word out loud and get a score.',
  render(root) {
    Progress.playedGame('sayit');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const pool = poolFor(topicChoice.sayit || 'all');
    let word = pick(pool), score = 0, tries = 0;

    const stage = h('div', { class: 'panel' });

    const draw = quiet => {
      if (!pool.length) return needWords(stage, 0, 1);
      stage.innerHTML = '';
      stage.appendChild(h('div', { style: 'text-align:center' }, [
        h('div', { style: 'font-size:96px;line-height:1', text: word.e }),
        h('div', { style: 'font-size:40px;font-weight:800', text: word.w }),
        h('div', { style: 'font-size:16px;color:var(--ink-soft);font-weight:700', text: word.zh })
      ]));
      const heard = h('div', { class: 'heard' });
      const verdict = h('div', { class: 'verdict' });
      const mic = h('button', { class: 'mic-btn' }, '🎙️');
      stage.appendChild(mic);
      stage.appendChild(verdict);
      stage.appendChild(heard);

      // Past attempts at this word, so a child can see it improving.
      const past = Progress.scores(word.w);
      if (past.length) {
        stage.appendChild(h('div', { class: 'say-past' }, [
          h('span', { text: 'Your tries: ' }),
          trendSvg(past, 110, 26),
          h('b', {
            style: 'color:' + scoreColor(past[past.length - 1].s),
            text: ' ' + past[past.length - 1].s
          })
        ]));
      }

      if (Pron.ready) {
        mic.addEventListener('click', ev => {
          heard.textContent = '';
          recordAndScore(word.w, {
            state: (kind, msg) => {
              mic.classList.toggle('rec', kind === 'rec');
              mic.textContent = kind === 'rec' ? '■' : kind === 'busy' ? '⏳' : '🎙️';
              if (kind === 'rec') verdict.textContent = '🎤 ' + msg;
              else if (kind === 'busy') verdict.textContent = msg;
              else if (kind === 'error') { verdict.textContent = '🙂'; heard.textContent = msg; }
            },
            // Elapsed seconds, not a countdown: nothing is running out, and the
            // number is there to show the mic is still listening.
            tick: secs => { heard.textContent = '● recording ' + secs.toFixed(0) + 's'; }
          }).then(res => {
            heard.textContent = '';
            if (!res) return;
            tries++;
            const ok = res.score >= Progress.SAYS_WELL_MIN;
            Progress.sawWord(word.w, ok);
            verdict.innerHTML = '';
            verdict.appendChild(scoreBadge(res.score));
            heard.textContent = '⭐'.repeat(res.stars) + '  ' + res.say;
            if (ok) {
              score++;
              Sfx.play('right'); Confetti.burst(20 + res.stars * 8); reward(ev, res.stars - 2);
              Voice.say(res.say).then(() => setTimeout(() => { word = pick(pool); draw(); }, 400));
            } else {
              Sfx.play('wrong');
              Voice.say(res.say).then(() => Voice.say(word.w, { rate: 0.7 }));
            }
          });
        });
      } else if (!SR) {
        verdict.textContent = '';
        heard.innerHTML = 'This browser can\'t listen yet.<br>Use <b>Chrome</b> for Say It! ' +
          '<br>其它游戏都可以正常玩哦。';
        mic.style.opacity = '.4';
      } else {
        mic.addEventListener('click', ev => {
          const rec = new SR();
          rec.lang = 'en-US';
          rec.interimResults = false;
          rec.maxAlternatives = 5;
          mic.classList.add('rec');
          verdict.textContent = '👂 Listening…';
          heard.textContent = '';
          Voice.stop();
          try { rec.start(); } catch (e) { /* already running */ }

          rec.onresult = e => {
            mic.classList.remove('rec');
            const said = [];
            for (let i = 0; i < e.results[0].length; i++) said.push(e.results[0][i].transcript);
            const clean = s => s.toLowerCase().replace(/[^a-z ]/g, '').trim();
            const target = clean(word.w);
            const ok = said.some(s => {
              const c = clean(s);
              return c === target || c.split(' ').includes(target) || c.includes(target)
                || levenshtein(c, target) <= (target.length > 5 ? 2 : 1);
            });
            heard.textContent = 'I heard: "' + said[0] + '"';
            tries++;
            Progress.sawWord(word.w, ok);
            if (ok) {
              score++;
              verdict.textContent = '🎉 Perfect!';
              Sfx.play('right'); Confetti.burst(30); reward(ev);
              Voice.say('Perfect! ' + word.w);
              setTimeout(() => { word = pick(pool); draw(); }, 1800);
            } else {
              verdict.textContent = '🙂 Almost! Listen again';
              Sfx.play('wrong');
              setTimeout(() => Voice.say(word.w, { rate: 0.7 }), 500);
            }
          };
          rec.onerror = e => {
            mic.classList.remove('rec');
            verdict.textContent = '';
            heard.textContent = e.error === 'not-allowed'
              ? 'Please allow the microphone 🎤 (需要允许使用麦克风)'
              : 'I did not hear anything. Try again!';
          };
          rec.onend = () => mic.classList.remove('rec');
        });
      }

      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn blue', onclick: () => Voice.say(word.w, { rate: 0.7 }) }, '🔊 Hear it'),
        h('button', { class: 'btn ghost', onclick: () => { word = pick(pool); draw(); } }, '➡️ Another word')
      ]));
      stage.appendChild(h('div', {
        class: 'counter',
        text: (Pron.ready ? `⭐ ${score} good · ${tries} tries · every score is kept in the Word Report`
          : `⭐ ${score} correct · ${tries} tries`)
      }));
      if (!quiet) setTimeout(() => Voice.say(word.w), 300);
    };

    root.appendChild(topicPicker('sayit', () => go('sayit')));
    root.appendChild(stage);
    draw();
    // Which of the two checks is available is only known once the server has
    // answered; redraw quietly when it does, rather than guessing.
    if (Pron.ready === null) Pron.check().then(() => draw(true));
  }
};

/* Small edit distance — lets "elephant" vs "elefant" still count as a win. */
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/* ============================================================
   4. Letter Land — A to Z with phonics
   ============================================================ */
GAMES.letters = {
  name: 'Letter Land', zh: '字母乐园', emoji: '🔤', color: '#06d6a0',
  note: 'Every letter and its sound.',
  render(root) {
    Progress.playedGame('letters');
    const hues = ['#ff5d73', '#ff8a3d', '#ffd166', '#06d6a0', '#4cc9f0', '#8b5cf6', '#ec4899'];
    const stage = h('div');

    const showOne = idx => {
      const l = LETTERS[idx];
      const c = hues[idx % hues.length];
      stage.innerHTML = '';
      stage.appendChild(h('div', {
        class: 'letter-stage',
        style: `background:linear-gradient(150deg,${c},${shade(c, -22)})`,
        onclick: () => Voice.say(`${l.L}. ${l.sound}. ${l.word}`)
      }, [
        h('div', { class: 'ls-big', text: l.L + ' ' + l.L.toLowerCase() }),
        h('div', { class: 'ls-sound', text: '/' + l.sound + '/' }),
        h('div', { class: 'ls-emoji', text: l.e }),
        h('div', { class: 'ls-word', text: l.word }),
        h('div', { class: 'ls-zh', text: l.zh })
      ]));

      /* Two more words for the same letter, under the card. A child who only
         ever hears "B is for ball" learns the ball; three examples are what
         turn a letter back into a sound. Tapping one says it on its own, so
         the card itself stays the thing that gets read aloud on arrival. */
      if (l.more && l.more.length) {
        stage.appendChild(h('div', { class: 'ls-more' }, [
          h('small', { class: 'ls-more-lab', text: l.L + ' is also for…' }),
          h('div', { class: 'ls-chips' }, l.more.map(m => h('button', {
            class: 'ls-chip',
            style: `border-color:${c}`,
            onclick: () => { Sfx.play('tap'); Voice.say(`${l.L} is for ${m.word}`); }
          }, [
            h('span', { class: 'ls-chip-e', text: m.e }),
            h('b', { text: m.word }),
            h('i', { text: m.zh })
          ])))
        ]));
      }

      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn ghost', onclick: () => showOne((idx - 1 + 26) % 26) }, '⬅️'),
        h('button', { class: 'btn blue', onclick: () => Voice.say(`${l.L} is for ${l.word}`) }, '🔊 Hear it'),
        h('button', { class: 'btn primary', onclick: () => showOne((idx + 1) % 26) }, 'Next ➡️'),
        h('button', { class: 'btn warm', onclick: () => showGrid() }, '🔡 All letters')
      ]));
      Voice.say(`${l.L}. ${l.sound}. ${l.L} is for ${l.word}`);
    };

    const showGrid = () => {
      stage.innerHTML = '';
      const grid = h('div', { class: 'letter-grid' });
      LETTERS.forEach((l, idx) => {
        const c = hues[idx % hues.length];
        grid.appendChild(h('button', {
          class: 'letter',
          style: `background:linear-gradient(150deg,${c},${shade(c, -22)})`,
          onclick: () => { Sfx.play('tap'); showOne(idx); }
        }, [h('b', { text: l.L }), h('span', { text: l.e })]));
      });
      stage.appendChild(grid);
      stage.appendChild(h('div', { class: 'note-line', text: 'Tap a letter to hear its sound · 点字母听发音' }));
    };

    root.appendChild(stage);
    showGrid();
  }
};

/* ============================================================
   5. Word Builder — spell the picture
   ============================================================ */
GAMES.spell = {
  name: 'Word Builder', zh: '拼单词', emoji: '🧩', color: '#8b5cf6',
  note: 'Tap letters to spell the word.',
  render(root) {
    Progress.playedGame('spell');
    const TOTAL = 6;
    let round = 0, score = 0;
    // Short enough to build from letter tiles. A photo can name "watermelon",
    // which is a fine word to meet and a miserable one to spell at six.
    const pool = poolFor(topicChoice.spell || 'all').filter(w => w.w.length <= 8);
    const stage = h('div', { class: 'panel' });

    const next = () => {
      if (!pool.length) {
        return needWords(stage, 0, 1, 'This game needs short words (8 letters or fewer). ');
      }
      if (round >= TOTAL) return finishRound(root, { score, total: TOTAL, again: () => go('spell') });
      const word = pick(pool);
      const letters = word.w.replace(/ /g, '').split('');
      const bankLetters = shuffle(letters);
      const filled = [];
      stage.innerHTML = '';
      stage.appendChild(scoreBar(round, TOTAL));
      stage.appendChild(h('div', { style: 'text-align:center' }, [
        h('div', { style: 'font-size:84px;line-height:1', text: word.e }),
        h('div', { style: 'font-size:16px;color:var(--ink-soft);font-weight:700', text: word.zh })
      ]));

      const slots = h('div', { class: 'slots' });
      const bank = h('div', { class: 'bank' });

      const drawSlots = () => {
        slots.innerHTML = '';
        let li = 0;
        word.w.split('').forEach(ch => {
          if (ch === ' ') { slots.appendChild(h('div', { class: 'slot space' })); return; }
          const v = filled[li] !== undefined ? filled[li].ch : '';
          slots.appendChild(h('div', {
            class: 'slot' + (v ? ' filled' : ''), text: v.toUpperCase()
          }));
          li++;
        });
      };

      const check = () => {
        const made = filled.map(f => f.ch).join('');
        if (made.length < letters.length) return;
        const ok = made === letters.join('');
        Progress.sawWord(word.w, ok);
        if (ok) {
          score++; Sfx.play('right'); Confetti.burst(35);
          Progress.addStars(1); starPop(window.innerWidth / 2, window.innerHeight / 2, 1);
          Voice.say('Yes! ' + word.w);
          setTimeout(() => { round++; next(); }, 1500);
        } else {
          Sfx.play('wrong');
          slots.classList.add('shakeit');
          Voice.say('Not quite. Try again.');
          setTimeout(() => {
            filled.length = 0;
            bank.querySelectorAll('.tilebtn').forEach(b => b.classList.remove('used'));
            drawSlots();
          }, 900);
        }
      };

      bankLetters.forEach((ch, idx) => {
        const b = h('button', { class: 'tilebtn', text: ch.toUpperCase() });
        b.addEventListener('click', () => {
          if (filled.length >= letters.length) return;
          Sfx.play('tap');
          Voice.say(ch.toUpperCase(), { rate: 0.7 });
          filled.push({ ch, idx });
          b.classList.add('used');
          drawSlots();
          check();
        });
        bank.appendChild(b);
      });

      drawSlots();
      stage.appendChild(slots);
      stage.appendChild(bank);
      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn blue', onclick: () => Voice.spell(word.w) }, '🔊 Hear & spell'),
        h('button', {
          class: 'btn ghost', onclick: () => {
            filled.length = 0;
            bank.querySelectorAll('.tilebtn').forEach(b => b.classList.remove('used'));
            drawSlots();
          }
        }, '↩️ Clear'),
        h('button', { class: 'btn warm', onclick: () => { round++; next(); } }, '⏭️ Skip')
      ]));
      stage.appendChild(h('div', { class: 'counter', text: `Word ${round + 1} of ${TOTAL} · ⭐ ${score}` }));
      setTimeout(() => Voice.say(word.w), 300);
    };

    root.appendChild(topicPicker('spell', () => go('spell')));
    root.appendChild(stage);
    next();
  }
};

/* ============================================================
   6. Memory Match — picture to word
   ============================================================ */
GAMES.match = {
  name: 'Memory Match', zh: '记忆配对', emoji: '🧠', color: '#ec4899',
  note: 'Find the picture and its word.',
  render(root) {
    Progress.playedGame('match');
    // Six distinct pictures: the whole game is picture-to-word, so two words
    // showing the same face would make a pair that cannot be told apart.
    const usable = picturePool(poolFor(topicChoice.match || 'all'));
    const PAIRS = Math.min(6, usable.length);
    const words = sample(usable, PAIRS);
    const cards = shuffle(words.flatMap(w => ([
      { key: w.w, kind: 'emoji', w },
      { key: w.w, kind: 'word', w }
    ])));
    let open = [], found = 0, moves = 0, busy = false;

    const stage = h('div', { class: 'panel' });
    const grid = h('div', {
      class: 'match-grid',
      style: 'grid-template-columns:repeat(4,minmax(0,1fr));max-width:520px;margin:0 auto'
    });
    const counter = h('div', { class: 'counter' });

    const face = c => c.kind === 'emoji'
      ? wordFace(c.w, 'mface')
      : h('div', { class: 'mw', text: c.w.w });

    cards.forEach((c, i) => {
      const el = h('button', { class: 'mcard', text: '?' });
      el.addEventListener('click', () => {
        if (busy || el.classList.contains('up') || el.classList.contains('done')) return;
        Sfx.play('flip');
        el.innerHTML = '';
        el.appendChild(face(c));
        el.classList.add('up');
        Voice.say(c.w.w);
        open.push({ el, c });
        if (open.length === 2) {
          busy = true; moves++;
          const [a, b] = open;
          if (a.c.key === b.c.key && a.c.kind !== b.c.kind) {
            setTimeout(() => {
              a.el.classList.add('done'); b.el.classList.add('done');
              a.el.classList.remove('up'); b.el.classList.remove('up');
              found++; open = []; busy = false;
              Sfx.play('right');
              Progress.sawWord(a.c.key, true);
              Progress.addStars(1);
              counter.textContent = `Pairs: ${found} / ${PAIRS} · Moves: ${moves}`;
              if (found === PAIRS) {
                setTimeout(() => finishRound(root, { score: PAIRS, total: PAIRS, again: () => go('match') }), 500);
              }
            }, 420);
          } else {
            setTimeout(() => {
              [a, b].forEach(o => { o.el.classList.remove('up'); o.el.textContent = '?'; });
              open = []; busy = false;
            }, 950);
          }
        }
        counter.textContent = `Pairs: ${found} / ${PAIRS} · Moves: ${moves}`;
      });
      grid.appendChild(el);
    });

    counter.textContent = `Pairs: 0 / ${PAIRS} · Moves: 0`;
    root.appendChild(topicPicker('match', () => go('match')));
    root.appendChild(stage);
    // Three pairs is the fewest that still feels like a memory game.
    if (PAIRS < 3) {
      return needWords(stage, usable.length, 3, 'This game needs different pictures. ');
    }
    stage.appendChild(h('div', { class: 'q-prompt', text: 'Match the picture with the word' }));
    stage.appendChild(h('div', { class: 'q-sub', text: '把图片和单词配成一对' }));
    stage.appendChild(grid);
    stage.appendChild(counter);
  }
};

/* ============================================================
   7. Story Time
   ============================================================ */
GAMES.story = {
  name: 'Story Time', zh: '故事屋', emoji: '📖', color: '#0ea5e9',
  note: 'Little stories, read out loud.',
  render(root) {
    Progress.playedGame('story');
    const stage = h('div');

    const list = () => {
      stage.innerHTML = '';
      const grid = h('div', { class: 'tiles' });
      STORIES.forEach(s => {
        grid.appendChild(h('button', {
          class: 'tile',
          style: `background:linear-gradient(150deg,${s.color},${shade(s.color, -24)})`,
          onclick: () => { Sfx.play('tap'); read(s, 0); }
        }, [
          h('div', { class: 'tile-emoji', text: s.cover }),
          h('div', { class: 'tile-name', text: s.title }),
          h('div', { class: 'tile-zh', text: s.zh }),
          h('div', { class: 'tile-note', text: `${s.pages.length} pages` })
        ]));
      });
      stage.appendChild(grid);
    };

    const read = (s, p) => {
      const page = s.pages[p];
      stage.innerHTML = '';
      stage.appendChild(h('div', {
        class: 'story-page',
        style: `background:linear-gradient(150deg,${s.color},${shade(s.color, -26)})`
      }, [
        h('div', { class: 'sp-big', text: page.e }),
        h('div', { class: 'sp-line', text: page.s, onclick: () => Voice.say(page.s) }),
        h('div', { class: 'sp-zhline', text: page.zh }),
        h('div', { class: 'dots' }, s.pages.map((_, i) => h('i', { class: i === p ? 'on' : '' })))
      ]));
      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn ghost', onclick: () => p > 0 ? read(s, p - 1) : list() }, p > 0 ? '⬅️ Back' : '📚 Books'),
        h('button', { class: 'btn blue', onclick: () => Voice.say(page.s, { rate: 0.78 }) }, '🔊 Again'),
        p < s.pages.length - 1
          ? h('button', { class: 'btn primary', onclick: () => read(s, p + 1) }, 'Next ➡️')
          : h('button', {
            class: 'btn warm', onclick: ev => {
              Confetti.burst(60); Sfx.play('win'); reward(ev, 3);
              Voice.say('The end. What a lovely story!');
              setTimeout(list, 1600);
            }
          }, '🎉 The End')
      ]));
      stage.appendChild(h('div', { class: 'note-line', text: 'Tap the sentence to hear it again · 点句子再听一遍' }));
      setTimeout(() => Voice.say(page.s, { rate: 0.8 }), 250);
    };

    root.appendChild(stage);
    list();
  }
};

/* ============================================================
   8. Sentence Train — put the words in order
   ============================================================ */
GAMES.sentence = {
  name: 'Sentence Train', zh: '句子小火车', emoji: '🚂', color: '#f59e0b',
  note: 'Put the words in the right order.',
  render(root) {
    Progress.playedGame('sentence');
    const stage = h('div', { class: 'panel' });
    const WANT = 10;
    let TOTAL = WANT, round = 0, score = 0, queue = [];

    /* The hand comes from SentenceStore.deal, which keeps its place in the deck
       between runs, so ten runs cover a hundred different sentences instead of
       landing on the same favourites. Short lists deal short hands rather than
       repeating inside one run — hence TOTAL from what arrived, not from WANT. */
    const start = () => {
      queue = SentenceStore.deal(WANT);
      if (!queue.length) return needSentences();
      TOTAL = queue.length;
      round = 0; score = 0;
      next();
    };

    const next = () => {
      if (round >= TOTAL) return finishRound(root, { score, total: TOTAL, again: () => go('sentence') });
      const item = queue[round];
      const words = item.s.split(' ');
      const built = [];
      stage.innerHTML = '';
      stage.appendChild(scoreBar(round, TOTAL));
      stage.appendChild(h('div', { style: 'text-align:center' }, [
        // His own photo where there is one — a better clue than any emoji, and
        // the reason these sentences carry no Chinese. If the file is gone
        // (deleted from disk while the entry survived) the emoji takes over
        // rather than leaving a broken-image icon in the middle of the round.
        item.img
          ? h('img', {
              class: 'st-photo', src: item.img, alt: '',
              onerror: ev => ev.target.replaceWith(
                h('div', { style: 'font-size:74px;line-height:1', text: item.e }))
            })
          : h('div', { style: 'font-size:74px;line-height:1', text: item.e }),
        h('div', {
          style: 'font-size:16px;color:var(--ink-soft);font-weight:700',
          text: item.zh || (item.img ? '你的照片 · say what you see' : '')
        })
      ]));

      const train = h('div', { class: 'train' });
      const bank = h('div', { class: 'train' });

      const drawTrain = () => {
        train.innerHTML = '';
        if (!built.length) {
          train.appendChild(h('div', { class: 'train-empty', text: '🚂  build the sentence here' }));
        }
        built.forEach((b, i) => {
          train.appendChild(h('button', {
            class: 'wagon', text: b.word,
            onclick: () => {
              Sfx.play('tap');
              built.splice(i, 1);
              b.btn.classList.remove('used');
              drawTrain();
            }
          }));
        });
      };

      const check = () => {
        if (built.length !== words.length) return;
        const made = built.map(b => b.word).join(' ');
        const ok = made === item.s;
        if (ok) {
          score++; Sfx.play('right'); Confetti.burst(40);
          Progress.addStars(2);
          starPop(window.innerWidth / 2, window.innerHeight / 2, 2);
          Voice.say(item.s);
          setTimeout(() => { round++; next(); }, 2000);
        } else {
          Sfx.play('wrong');
          Voice.say('Hmm, try a different order.');
          setTimeout(() => {
            built.length = 0;
            bank.querySelectorAll('.wagon').forEach(b => b.classList.remove('used'));
            drawTrain();
          }, 900);
        }
      };

      shuffle(words).forEach(word => {
        const b = h('button', { class: 'wagon', text: word });
        b.addEventListener('click', () => {
          if (b.classList.contains('used')) return;
          Sfx.play('tap');
          Voice.say(word);
          b.classList.add('used');
          built.push({ word, btn: b });
          drawTrain();
          check();
        });
        bank.appendChild(b);
      });

      drawTrain();
      stage.appendChild(train);
      stage.appendChild(h('div', { class: 'q-sub', text: '👇 tap the words · 点下面的词' }));
      stage.appendChild(bank);
      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn blue', onclick: () => Voice.say(item.s, { rate: 0.75 }) }, '🔊 Hear it'),
        h('button', {
          class: 'btn ghost', onclick: () => {
            built.length = 0;
            bank.querySelectorAll('.wagon').forEach(b => b.classList.remove('used'));
            drawTrain();
          }
        }, '↩️ Clear'),
        h('button', { class: 'btn warm', onclick: () => { round++; next(); } }, '⏭️ Skip')
      ]));
      stage.appendChild(h('div', { class: 'counter', text: `Sentence ${round + 1} of ${TOTAL} · ⭐ ${score}` }));
      stage.appendChild(editLink());
      setTimeout(() => Voice.say(item.s, { rate: 0.75 }), 300);
    };

    /* Small, plain and at the very bottom, under the counter. This is the one
       control on the page meant for a grown-up, and a six-year-old mid-round
       should have no reason to reach it. */
    const editLink = () => h('div', { class: 'btn-row', style: 'margin-top:14px' }, [
      h('button', { class: 'btn ghost small', onclick: () => { Voice.stop(); editor(); } },
        '✏️ Sentences · 编辑句子')
    ]);

    const needSentences = () => {
      stage.innerHTML = '';
      stage.appendChild(h('div', { style: 'text-align:center' }, [
        h('div', { style: 'font-size:72px', text: '🚂' }),
        h('div', { class: 'q-prompt', text: 'No sentences to build' }),
        h('div', { class: 'q-sub', text: 'Every sentence is switched off. 句子都被关掉了' })
      ]));
      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn primary', onclick: () => editor() }, '✏️ Edit sentences'),
        h('button', {
          class: 'btn ghost', onclick: () => { SentenceStore.restore(); toast('Back to the original sentences 🚂'); start(); }
        }, '↺ Bring them back')
      ]));
    };

    /* ---- the editor ----
       Rebuilt whole after every change. The list is a couple of dozen rows and
       redrawing it is instant, which buys the guarantee that what is on screen
       is what is in the store — the alternative is patching rows by hand and
       finding out later that one of them lied. */
    const SRC = { book: '📖 built in', photo: '📸 from a photo', own: '✏️ yours' };

    const editor = () => {
      stage.innerHTML = '';
      const all = SentenceStore.all();
      const on = all.filter(x => !x.off && SentenceStore.playable(x.s)).length;

      stage.appendChild(h('div', { class: 'rep-head' }, [
        h('b', { text: '✏️ Sentences · 句子' }),
        h('small', {
          text: on + ' of ' + all.length + ' in the train · '
              + SentenceStore.MIN_WORDS + '–' + SentenceStore.MAX_WORDS
              + ' words each. Photos add their own.'
        })
      ]));

      const listBox = h('div', { class: 'sent-card' });
      all.forEach(item => listBox.appendChild(sentRow(item)));
      stage.appendChild(listBox);
      stage.appendChild(addForm());

      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn primary', onclick: () => { Sfx.play('tap'); start(); } }, '🚂 Play'),
        SentenceStore.changed()
          ? h('button', {
              class: 'btn ghost',
              onclick: () => { SentenceStore.restore(); toast('Back to the original sentences 🚂'); editor(); }
            }, '↺ Undo my changes')
          : null
      ].filter(Boolean)));
    };

    const sentRow = item => {
      const box = h('div', { class: 'sent-row' + (item.off ? ' off' : '') });
      const long = !SentenceStore.playable(item.s);

      const show = () => {
        box.innerHTML = '';
        box.className = 'sent-row' + (item.off ? ' off' : '');
        box.appendChild(item.img
          ? h('img', { class: 'sent-thumb', src: item.img, alt: '' })
          : h('div', { class: 'sent-emo', text: item.e }));
        box.appendChild(h('div', { class: 'sent-txt' }, [
          h('b', { text: item.s }),
          h('small', {
            text: [item.zh, SRC[item.src], item.edited ? 'changed' : '',
                   long ? '⚠️ ' + SentenceStore.wordsIn(item.s).length + ' words — too '
                          + (SentenceStore.wordsIn(item.s).length < SentenceStore.MIN_WORDS ? 'short' : 'long')
                          + ' to play'
                        : '',
                   item.off ? 'off' : ''].filter(Boolean).join(' · ')
          })
        ]));
        box.appendChild(h('div', { class: 'sent-acts' }, [
          h('button', { class: 'ico', title: 'Edit', onclick: () => { Sfx.play('tap'); form(); } }, '✏️'),
          h('button', {
            class: 'ico',
            title: item.src === 'own' ? 'Delete' : (item.off ? 'Put it back' : 'Switch it off'),
            onclick: () => {
              Sfx.play('tap');
              SentenceStore.hide(item.id, item.src === 'own' ? true : !item.off);
              editor();
            }
          }, item.src === 'own' ? '🗑️' : (item.off ? '↩️' : '🚫'))
        ]));
      };

      const form = () => {
        box.innerHTML = '';
        box.className = 'sent-row open';
        const sIn = h('input', { class: 'sent-in', value: item.s, maxlength: '80',
                                 placeholder: 'English sentence' });
        const zIn = h('input', { class: 'sent-in mini', value: item.zh, maxlength: '60',
                                 placeholder: '中文 (optional)' });
        const eIn = h('input', { class: 'sent-in mini', value: item.e, maxlength: '8',
                                 style: 'max-width:88px;text-align:center', placeholder: '🚂' });
        const warn = h('small', { class: 'sent-warn' });
        const save = () => {
          const s = SentenceStore.clean(sIn.value);
          if (!SentenceStore.playable(s)) {
            warn.textContent = 'Needs ' + SentenceStore.MIN_WORDS + '–' + SentenceStore.MAX_WORDS
                             + ' words — that one has ' + SentenceStore.wordsIn(s).length + '.';
            return;
          }
          SentenceStore.edit(item.id, { s: s, zh: zIn.value, e: eIn.value });
          Sfx.play('right');
          editor();
        };
        sIn.addEventListener('keydown', ev => { if (ev.key === 'Enter') save(); });
        box.appendChild(h('div', { class: 'sent-edit' }, [
          sIn,
          h('div', { class: 'sent-form' }, [zIn, eIn]),
          warn,
          h('div', { class: 'btn-row', style: 'margin-top:2px' }, [
            h('button', { class: 'btn primary small', onclick: save }, '💾 Save'),
            h('button', { class: 'btn ghost small', onclick: show }, '✖️ Cancel'),
            item.edited || item.off
              ? h('button', {
                  class: 'btn ghost small',
                  onclick: () => { SentenceStore.restoreOne(item.id); editor(); }
                }, '↺ Original')
              : null
          ].filter(Boolean))
        ]));
        sIn.focus();
      };

      show();
      return box;
    };

    const addForm = () => {
      const sIn = h('input', { class: 'sent-in', maxlength: '80',
                               placeholder: 'Write a sentence · 写一句话' });
      const zIn = h('input', { class: 'sent-in mini', maxlength: '60', placeholder: '中文 (optional)' });
      const eIn = h('input', { class: 'sent-in mini', maxlength: '8',
                               style: 'max-width:88px;text-align:center', placeholder: '🚂' });
      const warn = h('small', { class: 'sent-warn' });
      const add = () => {
        const s = SentenceStore.clean(sIn.value);
        if (!s) return;
        if (!SentenceStore.playable(s)) {
          warn.textContent = 'Needs ' + SentenceStore.MIN_WORDS + '–' + SentenceStore.MAX_WORDS
                           + ' words — that one has ' + SentenceStore.wordsIn(s).length + '.';
          return;
        }
        SentenceStore.add({ s: s, zh: zIn.value, e: eIn.value });
        Sfx.play('right');
        toast('Added 🚂');
        editor();
      };
      sIn.addEventListener('keydown', ev => { if (ev.key === 'Enter') add(); });
      return h('div', { class: 'sent-card add' }, [
        h('div', { class: 'rs-head' }, h('b', { text: '➕ Add one of your own' })),
        sIn,
        h('div', { class: 'sent-form' }, [zIn, eIn]),
        warn,
        h('div', { class: 'btn-row', style: 'margin-top:2px' }, [
          h('button', { class: 'btn warm small', onclick: add }, '➕ Add')
        ])
      ]);
    };

    root.appendChild(stage);
    start();
  }
};

/* ============================================================
   9. My Stars — sticker book, word book, grown-up notes
   ============================================================ */
GAMES.stars = {
  name: 'My Stars', zh: '我的星星', emoji: '⭐', color: '#f59e0b',
  note: 'Stickers, words you know, and progress.',
  render(root) {
    const d = Progress.data;
    // poolFor('all'), not ALL_WORDS: a word from his own photo that he has
    // started to learn belongs in the word book with the rest of them.
    const learned = poolFor('all').filter(w => (d.known[w.w] || 0) > 0);

    root.appendChild(h('div', { class: 'hero' }, [
      h('div', { class: 'hero-emoji', text: '🌟' }),
      h('div', {}, [
        h('h1', { text: 'Look how much you know!' }),
        h('p', { text: '看看你已经学会了多少！' })
      ]),
      h('div', { class: 'hero-stats' }, [
        h('div', { class: 'stat' }, [h('b', { text: String(d.stars) }), h('span', { text: 'Stars 星星' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(Progress.learnedCount()) }), h('span', { text: 'Words 会的词' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(Progress.streak()) }), h('span', { text: 'Day streak 连续' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(d.stickers.length) }), h('span', { text: 'Stickers 贴纸' })])
      ])
    ]));

    root.appendChild(h('div', { class: 'section-title', text: 'Sticker book · 贴纸册' }));
    const sg = h('div', { class: 'sticker-grid' });
    STICKERS.forEach(s => {
      const got = d.stickers.includes(s.id);
      sg.appendChild(h('div', {
        class: 'sticker' + (got ? '' : ' locked'),
        onclick: () => got && (Sfx.play('star'), Voice.say(s.name))
      }, [
        h('div', { class: 'se', text: got ? s.e : '🔒' }),
        h('b', { text: s.name }),
        h('span', { text: s.zh })
      ]));
    });
    root.appendChild(sg);

    root.appendChild(h('div', { class: 'section-title', text: `My word book · 我的单词本 (${learned.length})` }));
    if (!learned.length) {
      root.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
        h('div', { style: 'font-size:52px', text: '📕' }),
        h('div', { style: 'font-weight:800;margin-top:6px', text: 'Play a game to fill this book!' }),
        h('div', { style: 'color:var(--ink-soft);font-weight:700', text: '玩游戏就能把单词收进来啦' })
      ]));
    } else {
      const wb = h('div', { class: 'wordbook' });
      learned.sort((a, b) => (d.known[b.w] || 0) - (d.known[a.w] || 0)).forEach(w => {
        const lvl = d.known[w.w] || 0;
        wb.appendChild(h('div', {
          class: 'wb', onclick: () => { Sfx.play('tap'); Voice.say(w.w); }
        }, [
          h('div', { class: 'we', text: w.e }),
          h('b', { text: w.w }),
          h('i', { text: w.zh }),
          h('div', { class: 'lvl', text: '⭐'.repeat(lvl) + '☆'.repeat(3 - lvl) })
        ]));
      });
      root.appendChild(wb);
    }

    root.appendChild(h('div', { class: 'grown' }, [
      h('h3', { text: '👋 For grown-ups · 给家长' }),
      h('ul', {}, [
        h('li', { text: 'A word turns ⭐⭐⭐ after three correct answers, and drops back a step when missed — so the word book shows real recall, not just exposure.' }),
        h('li', { text: '“Say It!” needs a microphone. When pronunciation scoring is set up it grades each word out of 100 — see the Word Report; otherwise it falls back to Chrome’s own recogniser, which only answers yes or no.' }),
        h('li', { text: 'Best routine at six: one Word Ladder unit, one Listen & Pick round, one story. Ten minutes beats an hour.' }),
        h('li', { text: 'Add or change words in js/data.js — the whole app rebuilds itself from that file.' }),
        h('li', { text: 'Progress is saved on this Mac, in Neo/progress.json — so the same stars and photos show up on the iPad. No accounts, and nothing goes to anyone else. Two things leave the machine, both only on a button press: a Photo Words photo, and a Say It! recording being scored.' })
      ]),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn blue', onclick: ev => runSoundCheck(ev.currentTarget) }, '🔊 Sound check'),
        h('button', {
          class: 'btn ghost',
          onclick: () => {
            if (confirm('Erase all stars, stickers and words? 确定要清空所有进度吗？')) {
              Progress.reset(); go('stars'); toast('Progress cleared');
            }
          }
        }, '🧹 Reset progress')
      ]),
      h('div', { id: 'sound-check' })
    ]));
  }
};

/* Speaks one word and reports what the browser actually did with it. Written
   for the case where the app is silent and the only person who can hear it is
   the one sitting in front of it. */
async function runSoundCheck(btn) {
  const box = document.getElementById('sound-check');
  if (!box) return;
  if (btn) btn.disabled = true;
  box.innerHTML = '';
  box.appendChild(h('div', { class: 'check-box' }, h('div', { text: 'Listening for "hello"… 请注意听' })));

  const r = await Voice.soundCheck('hello');
  if (btn) btn.disabled = false;

  const rows = [];
  const row = (ok, label) => rows.push(h('div', { class: 'check-row ' + (ok ? 'ok' : 'bad') },
    [h('b', { text: ok ? '✅' : '❌' }), h('span', { text: label })]));

  row(r.soundOn, r.soundOn ? 'Sound is on in Neo' : 'Neo’s sound is switched off — tap the 🔇 button in the corner');
  row(r.ttsOk, r.ttsOk
    ? 'The macOS voice is available (this is what Neo uses)'
    : 'The macOS voice is not reachable — falling back to the browser’s own speech');
  if (!r.ttsOk) {
    row(r.voicesFound > 0, r.voicesFound > 0 ? `${r.voicesFound} browser voices installed` : 'No browser voices either');
    row(r.tabVisible, r.tabVisible ? 'Tab is in front' : 'Tab is in the background — the browser will not speak there');
  }
  row(r.played, r.played ? 'A word was spoken using ' + r.source
    : 'Nothing was spoken' + (r.error ? ' (' + r.error + ')' : ''));

  let verdict, hint;
  if (r.played && r.ttsOk) {
    verdict = '🎉 Sound is working.';
    hint = 'If you still heard nothing, the audio is being produced but not reaching the '
      + 'speakers: check the Mac volume, the output device, and whether this tab is muted '
      + '(right-click the browser tab → Unmute site).';
  } else if (r.played) {
    verdict = '🎉 Sound is working, using the browser’s speech engine.';
    hint = 'Neo would rather use the macOS voice, which is steadier. Relaunch Neo from '
      + 'Working Desktop so it starts with its own server, and this row will turn green.';
  } else if (!r.ttsOk) {
    verdict = '⚠️ Neo is running without its speech server.';
    hint = 'Neo was probably opened as a plain file, or started with an older launcher. '
      + 'Close it and launch it again from Working Desktop — the server it starts is what '
      + 'produces the voice.';
  } else {
    verdict = '⚠️ The audio was produced but would not play.';
    hint = 'Check the Mac volume and output device, and whether this tab is muted '
      + '(right-click the browser tab → Unmute site).';
  }

  box.innerHTML = '';
  box.appendChild(h('div', { class: 'check-box' }, [
    ...rows,
    h('div', { class: 'check-verdict', text: verdict }),
    h('div', { class: 'check-hint', text: hint })
  ]));
}

/* Darken/lighten a hex colour by a percentage — used for card gradients. */
function shade(hex, pct) {
  const n = parseInt(hex.replace('#', ''), 16);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp((n >> 16) + 255 * pct / 100);
  const g = clamp(((n >> 8) & 255) + 255 * pct / 100);
  const b = clamp((n & 255) + 255 * pct / 100);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
