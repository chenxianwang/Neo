/* Neo — pronunciation scoring, and the Word Report that reads it back.

   The score comes from Azure's pronunciation assessment, reached through
   English Coach's own `azure_pronunciation()` (see serve.py) — the same
   scorer, the same single-word settings, so a word Neo drills here and a word
   you drill in Practice single word are graded on the same scale.

   What differs is what a child is shown. English Coach prints 73/100 and a
   phoneme breakdown; a six-year-old cannot act on either. Neo shows stars, a
   colour and one sentence telling him what to do next — and keeps the number
   for the Word Report, which is for you.                                      */

/* ---------------- Is scoring available at all? ---------------- */

const Pron = {
  ready: null,        // null = not asked yet, then true/false
  why: '',

  check() {
    if (this._asked) return this._asked;
    this._asked = fetch('/practice/ready')
      .then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
      .then(j => { this.ready = !!j.ready; this.why = j.why || ''; return this.ready; })
      .catch(e => {
        this.ready = false;
        // A 404 here is the same stale-server story postJSON explains, and it
        // is the one this route hits first — the page asks on every render.
        this.why = String(e.message) === '404'
          ? 'Neo\'s server is out of date, so scoring is off. Stop Neo in '
            + 'Working Desktop and launch it again. (重新启动 Neo 就好了)'
          : 'Neo could not ask the server about scoring.';
        return false;
      });
    return this._asked;
  },

  /* Send one recording off to be scored. Resolves {score, stars, say} or
     rejects with a message a child's grown-up can act on. */
  score(word, dataUrl) {
    return postJSON('/practice', { word: word, audio: dataUrl }).then(j => {
      if (j.error) throw new Error(j.error);
      Progress.logScore(word, j.score);
      return j;
    });
  },

  /* A whole sentence, graded against what the child actually said. */
  scoreSentence(said, dataUrl) {
    return postJSON('/practice/sentence', { said: said, audio: dataUrl }).then(j => {
      if (j.error) throw new Error(j.error);
      Progress.logSpeak(j);
      // Each word Azure heard carries its own accuracy, so a sentence quietly
      // fills in the per-word history the Word Report draws — speaking a
      // sentence is practice for every word in it.
      (j.words || []).forEach(w => {
        if (w.w && typeof w.a === 'number' && w.w.length > 1) {
          Progress.logScore(w.w.replace(/[^A-Za-z']/g, ''), w.a);
        }
      });
      return j;
    });
  }
};

/* ---------------- Recording ----------------

   Tap to start, tap again to stop. Nothing else ends it.

   It used to stop itself after 3.2 seconds, on the theory that a six-year-old
   would not reliably tap "stop". That was wrong in the way that matters: it cut
   people off mid-sentence, and being interrupted is far worse than a recording
   that runs a second long. CEILING exists only so a forgotten recording cannot
   run until the tab is closed — it is not a turn timer, and at two minutes a
   child will never meet it. `onTick` reports elapsed seconds so the button can
   show that it is still listening.                                            */

const Rec = {
  CEILING: 120000,
  _mr: null,
  _stream: null,

  get busy() { return !!this._mr; },

  /* Resolves a `data:audio/...;base64,` URL, or rejects with a message. */
  start(onTick) {
    if (this._mr) return Promise.reject(new Error('Already recording.'));
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      return Promise.reject(new Error(
        'This browser cannot record. Try Chrome.'));
    }
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(stream =>
      new Promise((resolve, reject) => {
        const mr = new MediaRecorder(stream);
        const chunks = [];
        this._mr = mr;
        this._stream = stream;
        const t0 = Date.now();
        const tick = onTick && setInterval(
          () => onTick((Date.now() - t0) / 1000), 200);
        if (onTick) onTick(0);

        mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onerror = () => { this._cleanup(tick); reject(new Error('The recording failed.')); };
        mr.onstop = () => {
          this._cleanup(tick);
          const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          if (blob.size < 1200 || Date.now() - t0 < 400) {
            reject(new Error('That was too quick! Tap 🎙️, speak, then tap ■ to stop.'));
            return;
          }
          const fr = new FileReader();
          fr.onload = () => resolve(fr.result);
          fr.onerror = () => reject(new Error('The recording could not be read.'));
          fr.readAsDataURL(blob);
        };

        // Timeslices, so a long recording is not held as one growing buffer.
        mr.start(1000);
        setTimeout(() => { if (this._mr === mr) this.stop(); }, this.CEILING);
      })
    ).catch(e => {
      this._cleanup();
      throw new Error(e && e.name === 'NotAllowedError'
        ? 'Please allow the microphone 🎤 (需要允许使用麦克风)'
        : (e && e.message) || 'The microphone would not start.');
    });
  },

  stop() {
    if (this._mr && this._mr.state !== 'inactive') {
      try { this._mr.stop(); } catch (e) { /* already stopping */ }
    }
  },

  _cleanup(tick) {
    if (tick) clearInterval(tick);
    if (this._stream) this._stream.getTracks().forEach(t => t.stop());
    this._stream = null;
    this._mr = null;
  }
};

/* ---------------- Shared bits of score UI ---------------- */

/* Kid-legible colours for a 0–100 score: the same three bands the trend line
   uses, so a green dot and a green number always mean the same thing. */
function scoreColor(s) {
  return s >= Progress.SAYS_WELL_MIN ? '#06d6a0'
    : s >= Progress.SAYS_WELL_MIN - 20 ? '#ff9f43' : '#ff5d73';
}

/* One word's attempts as a sparkline — a direct port of English Coach's
   `curve()`, with the goal line drawn at Neo's gentler bar. */
function trendSvg(list, w, hgt) {
  const pts = list.slice(-14);
  const W = w || 132, H = hgt || 30, p = 4;
  if (!pts.length) return h('span', { class: 'tr-none', text: '—' });
  const goal = Progress.SAYS_WELL_MIN;
  const x = i => pts.length === 1 ? W / 2 : p + (W - 2 * p) * i / (pts.length - 1);
  const y = s => H - p - (H - 2 * p) * (s / 100);
  const d = pts.map((o, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(o.s).toFixed(1)).join(' ');
  const dots = pts.map(o => o).map((o, i) =>
    `<circle cx="${x(i).toFixed(1)}" cy="${y(o.s).toFixed(1)}" r="2.6" fill="${scoreColor(o.s)}"/>`).join('');
  return h('span', {
    class: 'trend',
    html: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">`
      + `<line x1="0" y1="${y(goal).toFixed(1)}" x2="${W}" y2="${y(goal).toFixed(1)}"`
      + ` stroke="#06d6a0" stroke-opacity=".35" stroke-dasharray="3 3"/>`
      + `<path d="${d}" fill="none" stroke="${scoreColor(pts[pts.length - 1].s)}"`
      + ` stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${dots}</svg>`
  });
}

/* The big round result a child sees straight after recording. */
function scoreBadge(score) {
  return h('div', { class: 'score-badge', style: `--sc:${scoreColor(score)}` }, [
    h('b', { text: String(score) }),
    h('small', { text: '/100' })
  ]);
}

/* Record `word`, score it, and hand the result back. Shared by Say It! and the
   Word Report so both behave identically. `ui` gets told what is happening.

   Tapping while a recording is running stops it — that is the *only* thing that
   stops it, so the second tap has to resolve the same promise the first one
   returned rather than starting anything new. */
function recordAndScore(word, ui) {
  if (Rec.busy) { Rec.stop(); return Promise.resolve(null); }
  Voice.stop();
  ui.state('rec', 'Say it, then tap ■ 说完点一下 ■');
  return Rec.start(secs => ui.tick && ui.tick(secs))
    .then(audio => {
      ui.state('busy', 'Listening to you… 正在听…');
      return Pron.score(word, audio);
    })
    .then(res => { ui.state('done', ''); return res; })
    .catch(err => { ui.state('error', err.message || String(err)); return null; });
}

/* ============================================================
   Word Report — vocabulary size, and how each word is coming along
   ============================================================ */
GAMES.report = {
  name: 'Word Report', zh: '单词成绩单', emoji: '📊', color: '#5b8def',
  note: 'How many words, and how well you say them.',

  render(root) {
    Progress.playedGame('report');
    let hideGood = false, sort = 'new', from = 'all', open = null, note = '';
    let asking = false;   // the reset panel is open
    const wrap = h('div');
    root.appendChild(wrap);

    /* Every word Neo has met: the built-in topics, anything his photos turned
       up, and anything he has ever recorded. A word must not vanish from this
       report because it left one of those lists.

       Where a word came from is kept, not just the word. Neo's own photos are
       the part that grows — the built-in list is the same 171 words it always
       was — so a report that cannot tell them apart buries every new word from
       a photo somewhere past number 171, which is the same as not showing it. */
    const allWords = () => {
      const seen = {};
      const add = (w, zh, e, src, when) => {
        const k = String(w || '').toLowerCase().trim();
        if (!k) return;
        if (seen[k]) {
          // A photo or a diary naming a word Neo's list already had is worth
          // knowing: it is a word from his own world, not just one from the
          // book. Between those two the diary wins, because it is the rarer
          // thing — he wrote that word himself.
          if (src === 'photo' && seen[k].from !== 'diary') {
            seen[k].from = 'photo'; seen[k].added = when || seen[k].added;
          } else if (src === 'diary') {
            seen[k].from = 'diary'; seen[k].added = when || seen[k].added;
          }
          return;
        }
        seen[k] = { word: k, zh: zh || '', emoji: e || '🔤', from: src, added: when || '' };
      };
      ALL_WORDS.forEach(w => add(w.w, w.zh, w.e, 'list'));
      // `typeof`, not `window.PhotoStore`: photos.js declares it with `const`,
      // which lives in the script's lexical scope and never becomes a property
      // of `window`. Guarding on `window.PhotoStore` silently skipped every
      // word Neo's photos had ever produced — the list was simply never read,
      // and the report looked like a fixed 171 words that could not grow.
      if (typeof PhotoStore !== 'undefined') {
        PhotoStore.words().forEach(w =>
          add(w.word, w.zh, w.emoji,
              w.src === 'diary' ? 'diary' : w.hand ? 'hand' : 'photo', w.d));
      }
      Progress.spokenWords().forEach(w => add(w, '', '', 'said'));
      return Object.keys(seen).map(k => {
        const row = seen[k];
        const a = Progress.scores(k);
        row.tries = a.length;
        row.last = a.length ? a[a.length - 1].s : null;
        row.best = a.length ? Math.max.apply(null, a.map(o => o.s)) : null;
        row.arr = a;
        row.wellSaid = Progress.saysWell(k);
        row.learned = (Progress.data.known[k] || 0) >= 3;
        row.mine = row.from === 'photo' || row.from === 'hand' || row.from === 'diary';
        return row;
      });
    };

    /* Drill whatever the filters are showing, one big card at a time. Ported
       from the old My Word Box page so folding it in here lost nothing. */
    const flashcards = list => {
      if (!list.length) { toast('No words to practise here'); return; }
      const deck = shuffle(list);
      let i = 0;
      const card = () => {
        const w = deck[i];
        wrap.innerHTML = '';
        wrap.appendChild(h('button', { class: 'btn ghost small', onclick: draw }, '← Back to the report'));
        wrap.appendChild(h('div', { class: 'card-stage' },
          h('div', {
            class: 'flashcard',
            style: 'background:linear-gradient(150deg,#5b8def,' + shade('#5b8def', -22) + ')',
            onclick: () => { Sfx.play('tap'); Voice.say(w.word); }
          }, [
            w.wellSaid ? h('div', { class: 'fc-known', text: '⭐' }) : h('span'),
            h('div', { class: 'fc-emoji', text: w.emoji }),
            h('div', { class: 'fc-word', text: w.word }),
            h('div', { class: 'fc-zh', text: w.zh || '' }),
            h('div', { class: 'fc-hint', text: '👆 tap me / 点我听' })
          ])));

        const status = h('div', { class: 'counter', text: (i + 1) + ' / ' + deck.length });
        const mic = h('button', { class: 'btn pink' }, '🎙️ Say it');
        mic.addEventListener('click', () => {
          recordAndScore(w.word, {
            state: (kind, msg) => {
              mic.classList.toggle('rec', kind === 'rec');
              mic.textContent = kind === 'rec' ? '■ Stop' : kind === 'busy' ? '⏳ …' : '🎙️ Say it';
              if (kind !== 'done') status.textContent = msg;
            },
            tick: secs => { status.textContent = '● recording ' + secs.toFixed(0) + 's'; }
          }).then(res => {
            if (!res) return;
            w.wellSaid = Progress.saysWell(w.word);
            Sfx.play(res.score >= Progress.SAYS_WELL_MIN ? 'right' : 'tap');
            status.textContent = res.score + '/100 · ' + res.say;
            Voice.say(res.say);
          });
        });

        wrap.appendChild(h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn ghost', onclick: () => { i = (i - 1 + deck.length) % deck.length; card(); } }, '⬅️'),
          h('button', { class: 'btn blue', onclick: () => Voice.spell(w.word) }, '🔤 Spell it'),
          mic,
          h('button', { class: 'btn primary', onclick: () => { i = (i + 1) % deck.length; card(); } }, 'Next ➡️')
        ]));
        wrap.appendChild(status);
        Voice.say(w.word);
      };
      card();
    };

    const draw = () => {
      const rows = allWords();
      const met = rows.length;
      const learned = rows.filter(r => r.learned).length;
      const tried = rows.filter(r => r.tries).length;
      const good = rows.filter(r => r.wellSaid).length;
      const mine = rows.filter(r => r.mine).length;

      wrap.innerHTML = '';

      // --- the three headline numbers the report exists to answer ---
      wrap.appendChild(h('div', { class: 'rep-heads' }, [
        h('div', { class: 'rep-head' }, [
          h('b', { text: String(met) }),
          h('span', { text: 'words met so far' }),
          h('small', { text: '见过的单词 · ' + learned + ' known well' }),
          scoreBar(learned, met || 1)
        ]),
        // The only number that grows on its own. Everything else here is a
        // fraction of a fixed list; this is the vocabulary being built.
        h('div', { class: 'rep-head' }, [
          h('b', { text: String(mine), style: 'color:#20c997' }),
          h('span', { text: 'from Neo’s own world' }),
          h('small', { text: '自己拍来的 · photos and words he added' }),
          scoreBar(mine, met || 1)
        ]),
        h('div', { class: 'rep-head' }, [
          h('b', { text: String(good), style: 'color:#06d6a0' }),
          h('span', { text: 'words said well' }),
          h('small', { text: '发音过关 · of ' + tried + ' practised' }),
          scoreBar(good, tried || 1)
        ])
      ]));

      // --- speaking: the only measure of practice that is not a proxy ---
      const sp = Progress.speakTotals();
      if (sp.count) {
        const mins = t => t >= 60 ? (t / 60).toFixed(1) + ' min' : Math.round(t) + 's';
        wrap.appendChild(h('div', { class: 'speak-card' }, [
          h('div', { class: 'sk-head' }, [
            h('span', { text: '🗣️ Speaking · 开口说' }),
            h('small', { text: sp.days + (sp.days === 1 ? ' day' : ' days') + ' of talking' })
          ]),
          h('div', { class: 'sk-facts' }, [
            h('span', {}, [h('b', { text: mins(sp.seconds) }), h('i', { text: 'time spent speaking 总时长' })]),
            h('span', {}, [h('b', { text: String(sp.count) }), h('i', { text: 'sentences said 说过的句子' })]),
            h('span', {}, [h('b', {
              style: 'color:' + scoreColor(sp.avg), text: String(sp.avg)
            }), h('i', { text: 'average score 平均分' })]),
            h('span', {}, [h('b', { text: String(sp.best) }), h('i', { text: 'best 最好' })]),
            h('span', {}, [h('b', { text: mins(sp.todaySeconds) }), h('i', { text: 'today 今天' })])
          ]),
          h('div', { class: 'sk-trend' }, [
            trendSvg(Progress.speaks().map(x => ({ s: x.s })), 260, 44),
            h('small', { text: 'every sentence, oldest to newest' })
          ]),
          h('div', { class: 'sk-list' }, Progress.speaks().slice(-6).reverse().map(x =>
            h('div', { class: 'sk-row' }, [
              h('b', { style: 'color:' + scoreColor(x.s), text: String(x.s) }),
              h('i', { text: x.sec ? x.sec.toFixed(1) + 's' : '' }),
              h('span', { text: '“' + x.said + '”' }),
              h('button', {
                class: 'btn ghost small', title: 'Hear it read back',
                onclick: () => Voice.say(x.said, { rate: 0.85 })
              }, '🔊')
            ])))
        ]));
      }

      if (Pron.ready === false) {
        wrap.appendChild(h('div', { class: 'photo-err', text: Pron.why }));
      }
      if (note) wrap.appendChild(h('div', { class: 'rep-note', text: note }));

      // --- controls ---
      // Where the words came from. Without this the nine words a new photo
      // just produced sit at position 172 of 180, which is nowhere.
      const froms = [
        { id: 'all', name: '🌈 All words' },
        { id: 'mine', name: '📸 From my photos' },
        { id: 'list', name: '📚 Neo’s word list' }
      ];
      const fbar = h('div', { class: 'chips' });
      froms.forEach(f => {
        const on = from === f.id;
        fbar.appendChild(h('button', {
          class: 'chip' + (on ? ' on' : ''),
          style: on ? 'background:#20c997;color:#fff' : '',
          onclick: () => { Sfx.play('tap'); from = f.id; draw(); }
        }, f.name));
      });
      wrap.appendChild(fbar);

      const sorts = [
        { id: 'new', name: 'Newest first' },
        { id: 'tries', name: 'Most practised' },
        { id: 'worst', name: 'Needs work' },
        { id: 'best', name: 'Best' },
        { id: 'az', name: 'A–Z' }
      ];
      const bar = h('div', { class: 'chips' });
      sorts.forEach(s => {
        const on = sort === s.id;
        bar.appendChild(h('button', {
          class: 'chip' + (on ? ' on' : ''),
          style: on ? 'background:#5b8def;color:#fff' : '',
          onclick: () => { Sfx.play('tap'); sort = s.id; draw(); }
        }, s.name));
      });
      bar.appendChild(h('button', {
        class: 'chip' + (hideGood ? ' on' : ''),
        style: hideGood ? 'background:#06d6a0;color:#fff' : '',
        onclick: () => { Sfx.play('tap'); hideGood = !hideGood; draw(); }
      }, (hideGood ? '☑' : '☐') + ' Hide the good ones'));
      wrap.appendChild(bar);

      // --- what counts as "good" ---
      // Every green figure on this page comes out of one rule, so the rule is
      // shown rather than buried: last N tries all at or above the bar. Both
      // halves are editable because neither is a fact about English. Changing
      // them re-reads the same saved history — nothing is rescored, and a word
      // that drops out of "said well" can come straight back by lowering it.
      const step = (list, cur, apply) => {
        const sel = h('select', { class: 'goal-sel' },
          list.map(v => h('option', { value: v, selected: v === cur ? 'selected' : null },
            String(v))));
        sel.addEventListener('change', () => {
          Sfx.play('tap');
          apply(Number(sel.value));
          const g = Progress.data.goal;
          note = 'Now “said well” means the last ' + g.n
            + (g.n === 1 ? ' try is' : ' tries are all') + ' ' + g.min + ' or better.';
          draw();
        });
        return sel;
      };
      const goal = h('div', { class: 'goal-row' }, [
        h('span', { text: '⭐ “Said well” means the last' }),
        step(Progress.N_RANGE, Progress.SAYS_WELL_N,
          v => Progress.setGoal(v, Progress.SAYS_WELL_MIN)),
        h('span', { text: Progress.SAYS_WELL_N === 1 ? 'try scored' : 'tries all scored' }),
        step(Progress.MIN_RANGE, Progress.SAYS_WELL_MIN,
          v => Progress.setGoal(Progress.SAYS_WELL_N, v)),
        h('span', { text: 'or better · 发音过关的标准' })
      ]);
      if (!Progress.goalIsDefault()) {
        goal.appendChild(h('button', {
          class: 'btn ghost small',
          onclick: () => {
            Progress.setGoal(Progress.GOAL.n, Progress.GOAL.min);
            note = 'Back to the usual rule: last 3 tries all 80 or better.';
            draw();
          }
        }, '↺ ' + Progress.GOAL.n + ' × ' + Progress.GOAL.min));
      }
      wrap.appendChild(goal);

      // Flashcards and hand-adding came from the old My Word Box page, which
      // this one replaced — the two were listing the same words side by side.
      const newWord = h('input', {
        class: 'rep-add', placeholder: 'add a word…', maxlength: '24',
        onkeydown: ev => { if (ev.key === 'Enter') addWord(); }
      });
      const addWord = () => {
        const w = newWord.value.trim().toLowerCase();
        if (!w) { toast('Type a word first ✏️'); return; }
        if (typeof PhotoStore === 'undefined') return;
        if (!PhotoStore.addWords([{ word: w, emoji: '✏️' }], null, 'Other')) {
          note = '“' + w + '” is already in the list.';
        } else {
          Sfx.play('star');
          note = '“' + w + '” added. Tap 🎙️ on its row to practise saying it.';
          Voice.say(w);
        }
        newWord.value = '';
        from = 'mine'; sort = 'new';
        draw();
      };
      const tools = h('div', { class: 'rep-tools' }, [
        // Reads `shown` at click time, so it always drills whatever the filters
        // are currently showing rather than a stale copy of the list.
        h('button', {
          class: 'btn primary', onclick: () => flashcards(shown)
        }, '🃏 Flashcards'),
        newWord,
        h('button', { class: 'btn ghost', onclick: addWord }, '➕ Add'),
        h('button', {
          class: 'btn ghost' + (asking ? ' on' : ''), style: 'margin-left:auto',
          onclick: () => { Sfx.play('tap'); asking = !asking; note = ''; draw(); }
        }, '♻️ Reset scores')
      ]);
      wrap.appendChild(tools);

      // Asking first, and saying exactly how much would go. A tap on a scope is
      // the confirmation — a second "are you sure?" on top of a panel this
      // explicit only trains people to tap through it.
      if (asking) {
        const spoken = rows.filter(r => r.tries).length;
        const said = Progress.speaks().length;
        const wipe = (what, msg) => () => {
          const n = Progress.resetScores(what);
          Sfx.play('flip');
          asking = false; open = null;
          note = msg(n);
          draw();
        };
        wrap.appendChild(h('div', { class: 'reset-card' }, [
          h('div', { class: 'rs-head' }, [
            h('b', { text: '♻️ Start the scores again?' }),
            h('small', { text: '清空成绩 · the words, photos and stars all stay — '
              + 'only the pronunciation scores go' })
          ]),
          h('div', { class: 'btn-row' }, [
            h('button', {
              class: 'btn warm', disabled: spoken ? null : 'disabled',
              onclick: wipe('words', n => 'Cleared the scores for ' + n.words
                + (n.words === 1 ? ' word' : ' words') + '. The words are still here.')
            }, '🎙️ Word scores (' + spoken + ')'),
            h('button', {
              class: 'btn warm', disabled: said ? null : 'disabled',
              onclick: wipe('speak', n => 'Cleared ' + n.speaks
                + (n.speaks === 1 ? ' sentence' : ' sentences') + ' and the time with them.')
            }, '🗣️ Speaking (' + said + ')'),
            h('button', {
              class: 'btn pink', disabled: (spoken || said) ? null : 'disabled',
              onclick: wipe('all', n => 'All clear — ' + n.words + ' word '
                + (n.words === 1 ? 'score' : 'scores') + ' and ' + n.speaks
                + ' sentences. Tap 🎙️ on any row to start again.')
            }, '🧹 Both'),
            h('button', {
              class: 'btn ghost',
              onclick: () => { asking = false; draw(); }
            }, 'Keep them')
          ])
        ]));
      }

      const cmp = {
        // Newest is the default, and it is what makes this an accumulating
        // record rather than a fixed list: words arriving from a photo today
        // are the ones worth seeing, and they are exactly the ones with a date.
        new: (a, b) => (b.added || '').localeCompare(a.added || '')
          || b.tries - a.tries,
        tries: (a, b) => b.tries - a.tries,
        worst: (a, b) => (a.last === null ? 101 : a.last) - (b.last === null ? 101 : b.last),
        best: (a, b) => (b.best || -1) - (a.best || -1),
        az: (a, b) => a.word < b.word ? -1 : a.word > b.word ? 1 : 0
      }[sort];
      let shown = rows.filter(r => !hideGood || !r.wellSaid)
        .filter(r => from === 'all' || (from === 'mine' ? r.mine : !r.mine));
      // Practised words first under every sort but Newest — an untried word has
      // no trend to look at, and burying the ones he has worked on under 160
      // blanks makes the whole report useless. Newest means newest.
      shown.sort(sort === 'new' ? cmp
        : (a, b) => (b.tries > 0) - (a.tries > 0) || cmp(a, b));

      wrap.appendChild(h('div', {
        class: 'counter',
        text: 'showing ' + shown.length + ' of ' + met + ' words · tap 🎙️ to score one'
      }));

      if (!shown.length) {
        wrap.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
          h('div', { style: 'font-size:64px', text: from === 'mine' ? '📸' : '🎉' }),
          h('div', { class: 'q-prompt', text: from === 'mine'
            ? 'No words from your own photos yet' : 'Nothing to show here' }),
          from === 'mine' ? h('div', { class: 'btn-row' }, [
            h('button', { class: 'btn primary', onclick: () => go('photo') }, '📸 Take a photo')
          ]) : h('span')
        ]));
      }

      // --- one row per word ---
      const table = h('div', { class: 'reptable' });
      shown.slice(0, 400).forEach(r => {
        const row = h('div', {
          class: 'reprow' + (r.wellSaid ? ' well' : '') + (r.mine ? ' mine' : '')
        });
        row.appendChild(h('div', { class: 'rr-word' }, [
          h('span', { class: 'rr-emoji', text: r.emoji }),
          h('span', { style: 'min-width:0' }, [
            h('b', {}, [
              r.word,
              r.mine ? h('span', {
                class: 'rr-from',
                title: r.from === 'hand' ? 'You added this one'
                  : r.from === 'diary'
                    ? 'From your diary' + (r.added ? ' on ' + r.added : '')
                    : 'From your photo' + (r.added ? ' on ' + r.added : '')
              }, r.from === 'hand' ? '✏️' : r.from === 'diary' ? '📔' : '📸') : h('span')
            ]),
            h('i', { text: r.zh || '' })
          ])
        ]));
        row.appendChild(h('div', { class: 'rr-trend' }, trendSvg(r.arr)));
        row.appendChild(h('div', { class: 'rr-num rr-last' }, r.last === null
          ? h('span', { class: 'tr-none', text: '—' })
          : h('b', { style: 'color:' + scoreColor(r.last), text: String(r.last) })));
        row.appendChild(h('div', { class: 'rr-num rr-bestcell' }, r.best === null
          ? h('span', { class: 'tr-none', text: '—' })
          : h('span', { class: 'rr-best', text: String(r.best) })));
        row.appendChild(h('div', { class: 'rr-num rr-tries', text: r.tries ? String(r.tries) : '' }));

        const acts = h('div', { class: 'rr-acts' });
        acts.appendChild(h('button', {
          class: 'btn ghost small', title: 'Hear it',
          onclick: () => Voice.say(r.word)
        }, '🔊'));
        const mic = h('button', {
          class: 'btn pink small rr-mic',
          onclick: () => {
            note = '';
            recordAndScore(r.word, {
              state: (kind, msg) => {
                mic.classList.toggle('rec', kind === 'rec');
                mic.textContent = kind === 'rec' ? '■' : kind === 'busy' ? '…' : '🎙️';
                if (kind === 'error') { note = msg; draw(); }
              }
            }).then(res => {
              if (!res) return;
              Sfx.play(res.score >= Progress.SAYS_WELL_MIN ? 'right' : 'tap');
              note = '“' + r.word + '” → ' + res.score + '/100 · ' + res.say;
              draw();
            });
          }
        }, '🎙️');
        acts.appendChild(mic);
        row.appendChild(acts);

        // The whole history, when you want to see more than fourteen dots.
        row.addEventListener('click', ev => {
          if (ev.target.closest('button')) return;
          open = open === r.word ? null : r.word;
          draw();
        });
        table.appendChild(row);

        if (open === r.word && r.arr.length) {
          table.appendChild(h('div', { class: 'rr-detail' }, [
            trendSvg(r.arr, 300, 60),
            h('div', { class: 'rr-list' }, r.arr.slice(-14).map(o =>
              h('span', { class: 'rr-chip', style: 'border-color:' + scoreColor(o.s) },
                [h('b', { text: String(o.s) }), h('i', { text: o.d.slice(5) })])))
          ]));
        }
      });
      wrap.appendChild(table);

      wrap.appendChild(h('div', { class: 'grown' }, [
        h('h3', { text: '👋 For grown-ups · 给家长' }),
        h('ul', {}, [
          h('li', { text: 'The score is Azure\'s pronunciation assessment, reached through English Coach\'s own scorer — the same numbers you see in Practice single word, on the same 0–100 scale.' }),
          h('li', { text: 'It grades phoneme accuracy only. Prosody and miscue are off, because a single word has no rhythm to assess and homophones get docked for a spelling the recogniser picked itself.' }),
          h('li', { text: '“Said well” means the last ' + Progress.SAYS_WELL_N
            + ' attempts all scored ' + Progress.SAYS_WELL_MIN + ' or better — one good take is luck. '
            + 'Change either number above; it only re-reads the history already saved, so nothing is rescored and nothing is lost.' }),
          h('li', { text: '“Reset scores” clears the recordings’ scores only. The words themselves, his photos, the stars and the stickers all stay.' }),
          h('li', { text: '“Words Neo knows” counts recall (three correct answers in the games); “said well” counts pronunciation. They are different skills and move at different speeds.' }),
          h('li', { text: 'Only the recording leaves this Mac, and only when you tap 🎙️.' })
        ])
      ]));
    };

    Pron.check().then(draw);
    draw();
  }
};
