/* Neo — Word Ladder: the K1–K9 course.

   The other games are things to *play with words already known*. This one is
   the only place in the app that sets out to teach a fixed list in order, and
   it is the part that has to still be useful when Neo is twelve. So it is built
   around three ideas the games do not need:

   - **A unit, not a level.** A level is two hundred words; nobody sits down to
     learn two hundred words. Words are handed out eight at a time — the same
     size as a round of Listen & Pick — and a unit is what gets finished.
   - **Chinese, not pictures.** Two thirds of the ladder has no emoji and never
     will: `nevertheless` has no picture, and inventing one would teach the
     wrong thing. So the question is English↔中文 both ways, which works for
     every word on the ladder rather than only the drawable third.
   - **Mastery is shared.** A right answer here is Progress.sawWord, the same
     counter Word World and the word book read. Learning `cat` in K1 and
     learning it in Word World are the same fact about Neo, stored once.

   What this module stores for itself is therefore very small: which level he is
   on, and how far into each one he has got. Everything else is derived. */

const KStore = {
  KEY: 'klevel',

  /* Eight, matching a round of Listen & Pick. Long enough to be worth the walk
     to the sofa, short enough that a six-year-old finishes it. */
  UNIT: 8,

  load() {
    let d = Cloud.own(this.KEY, () => ({}));
    /* Same reason as Progress.load and SentenceStore.load: a shape only this
       device knows about makes every reply from the server look like news from
       the other one, and the screen redraws on a timer. Settle it with one
       save, and the next load finds the keys already there. */
    let invented = false;
    if (typeof d !== 'object' || Array.isArray(d)) {
      d = {}; Cloud.doc[this.KEY] = d; invented = true;
    }
    if (typeof d.lvl !== 'number' || !KLEVELS[d.lvl - 1]) { d.lvl = 1; invented = true; }
    if (!d.at || typeof d.at !== 'object') { d.at = {}; invented = true; }
    if (invented) Cloud.touch([this.KEY]);
    // Returned, never cached on `this`: every reader goes back through load(),
    // so a document adopted from the other device is picked up on the next call
    // rather than being shadowed by a copy taken before it arrived.
    return d;
  },

  /* `shrunk` for anything that takes away — see Cloud. Moving *up* a level is a
     plain merge, but choosing an easier one is a number going down, and the
     server would otherwise keep the higher of the two. */
  save(shrunk) { Cloud.set(this.KEY, this.load(), { replace: !!shrunk }); },

  level() { return KLEVELS[this.load().lvl - 1] || KLEVELS[0]; },

  setLevel(n) {
    const d = this.load();
    if (d.lvl === n) return;
    const down = n < d.lvl;
    d.lvl = n;
    this.save(down);
  },

  /* How many units of a level are behind him. Kept as a count rather than a
     list of which ones: a list would have to be merged across devices word by
     word, and "how far did he get" is the only question anyone asks of it. */
  at(id) { return Math.max(0, this.load().at[id] || 0); },

  finished(id, unitIndex) {
    const d = this.load();
    const was = d.at[id] || 0;
    // Never backwards. Replaying unit 2 after clearing unit 9 is revision, and
    // revision must not cost him the nine.
    if (unitIndex + 1 > was) { d.at[id] = unitIndex + 1; this.save(); }
  },

  units(level) {
    const out = [];
    for (let i = 0; i < level.words.length; i += this.UNIT) {
      out.push(level.words.slice(i, i + this.UNIT));
    }
    return out;
  },

  /* Derived from Progress, never stored here — see the header. `started` is a
     word answered right at least once, `known` is the app's three-in-a-row. */
  stats(level) {
    const k = Progress.data.known;
    let started = 0, known = 0;
    level.words.forEach(w => {
      const n = k[w.w] || 0;
      if (n > 0) started++;
      if (n >= 3) known++;
    });
    return { total: level.words.length, started: started, known: known };
  }
};

/* The face of a ladder word. Most of them have no emoji and are not supposed
   to: a picture for `although` would be a lie. Those show the word's own first
   letter instead, which at least tells Neo where in the alphabet he is. */
function kFace(w, cls) {
  return w.e
    ? h('div', { class: cls, text: w.e })
    : h('div', { class: cls + ' k-letter', text: w.w.charAt(0).toUpperCase() });
}

GAMES.klearn = {
  name: 'Word Ladder', zh: '单词阶梯', emoji: '🪜', color: '#0ea5e9',
  note: 'K1–K9, eight words at a time.',
  render(root) {
    Progress.playedGame('klearn');
    const stage = h('div');
    root.appendChild(stage);

    /* ---------------- the ladder: nine levels ---------------- */
    const ladder = () => {
      Voice.stop();
      stage.innerHTML = '';
      const here = KStore.load().lvl;

      const grid = h('div', { class: 'k-ladder' });
      KLEVELS.forEach(lv => {
        const s = KStore.stats(lv);
        const pct = Math.round(s.known / s.total * 100);
        grid.appendChild(h('button', {
          class: 'k-level tap' + (lv.n === here ? ' on' : ''),
          style: `background:linear-gradient(150deg,${lv.color},${shade(lv.color, -24)})`,
          onclick: () => { Sfx.play('tap'); KStore.setLevel(lv.n); level(lv); }
        }, [
          h('div', { class: 'k-badge', text: lv.emoji }),
          h('div', { class: 'k-name', text: lv.name }),
          h('div', { class: 'k-zh', text: lv.zh }),
          h('div', { class: 'k-bar' }, h('i', { style: 'width:' + Math.max(pct, s.known ? 3 : 0) + '%' })),
          h('div', { class: 'k-count', text: s.known + ' / ' + s.total + ' 会了' }),
          lv.n === here ? h('div', { class: 'k-you', text: '在这里 ▾' }) : h('div', { class: 'k-you' })
        ]));
      });
      stage.appendChild(grid);

      stage.appendChild(h('div', { class: 'note-line' },
        '共 ' + KLEVELS.reduce((n, l) => n + l.words.length, 0) +
        ' 个单词 · Tap the year Neo is in. 点一个年级开始'));
    };

    /* ---------------- one level: its units ---------------- */
    const level = lv => {
      Voice.stop();
      stage.innerHTML = '';
      const units = KStore.units(lv);
      const done = KStore.at(lv.id);
      const s = KStore.stats(lv);

      stage.appendChild(h('div', { class: 'k-head', style: `background:${lv.color}` }, [
        h('div', { class: 'k-head-badge', text: lv.emoji }),
        h('div', {}, [
          h('div', { class: 'k-head-name', text: lv.name + ' · ' + lv.zh }),
          h('div', { class: 'k-head-hint', text: lv.hint })
        ]),
        h('div', { class: 'k-head-num' }, [
          h('b', { text: String(s.known) }),
          h('span', { text: 'of ' + s.total })
        ])
      ]));

      // The one button that matters: the next unit he has not cleared. Picking
      // a unit by hand is for going back over an old one, which is the rarer
      // thing and so is the smaller control.
      const next = Math.min(done, units.length - 1);
      stage.appendChild(h('div', { class: 'btn-row' }, [
        h('button', {
          class: 'btn primary',
          onclick: () => { Sfx.play('tap'); learn(lv, next); }
        }, (done >= units.length ? '🔁 Go again · 再来一遍 Unit 1'
                                 : '▶️ Unit ' + (next + 1) + ' · 继续')),
        h('button', { class: 'btn ghost', onclick: ladder }, '🪜 All levels')
      ]));

      const row = h('div', { class: 'k-units' });
      units.forEach((words, i) => {
        row.appendChild(h('button', {
          class: 'k-unit' + (i < done ? ' done' : '') + (i === next && done < units.length ? ' now' : ''),
          onclick: () => { Sfx.play('tap'); learn(lv, i); }
        }, [
          h('b', { text: String(i + 1) }),
          h('i', { text: i < done ? '✓' : String(words.length) })
        ]));
      });
      stage.appendChild(h('div', { class: 'section-title', text: 'Units · 单元' }));
      stage.appendChild(row);
    };

    /* ---------------- learn: the eight words, one at a time ---------------- */
    const learn = (lv, ui) => {
      const words = KStore.units(lv)[ui];
      let i = 0;

      const card = () => {
        Voice.stop();
        stage.innerHTML = '';
        const w = words[i];
        Voice.say(w.w);

        stage.appendChild(h('div', { class: 'k-crumb' }, [
          h('button', { class: 'k-back', onclick: () => level(lv) }, '← ' + lv.name),
          h('span', { text: 'Unit ' + (ui + 1) + ' · 学习 ' + (i + 1) + '/' + words.length })
        ]));
        stage.appendChild(scoreBar(i + 1, words.length));

        stage.appendChild(h('div', {
          class: 'panel k-card',
          onclick: () => Voice.say(w.w)
        }, [
          kFace(w, 'k-face'),
          h('div', { class: 'k-en', text: w.w }),
          h('div', { class: 'k-mean', text: w.zh }),
          h('div', { class: 'k-tap', text: '点一下再听一次 · tap to hear it again' })
        ]));

        stage.appendChild(h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn blue', onclick: () => Voice.spell(w.w) }, '🔤 Spell it'),
          h('button', {
            class: 'btn primary',
            onclick: () => {
              Sfx.play('tap');
              if (++i < words.length) card();
              else quiz(lv, ui, words);
            }
          }, i === words.length - 1 ? '✅ Now try me · 考考我' : '➡️ Next')
        ]));
      };
      card();
    };

    /* ---------------- quiz: both directions, four choices ---------------- */
    const quiz = (lv, ui, words) => {
      /* Distractors come from the same level, so a K9 question is not made easy
         by three K1 words sitting next to the answer. Filtered by meaning as
         well as spelling: `hence` and `thus` are both 因此, and offering them
         in one question asks Neo to pick between two right answers. */
      const bank = lv.words;
      const qs = shuffle(words).map((w, n) => ({ w: w, en: n % 2 === 0 }));
      let i = 0, score = 0;

      const ask = () => {
        Voice.stop();
        stage.innerHTML = '';
        const q = qs[i], w = q.w;
        const wrong = shuffle(bank.filter(o => o.w !== w.w && o.zh !== w.zh)).slice(0, 3);
        const opts = shuffle([w].concat(wrong));

        stage.appendChild(h('div', { class: 'k-crumb' }, [
          h('button', { class: 'k-back', onclick: () => level(lv) }, '← ' + lv.name),
          h('span', { text: 'Unit ' + (ui + 1) + ' · 测验 ' + (i + 1) + '/' + qs.length })
        ]));
        stage.appendChild(scoreBar(i + 1, qs.length));

        // en: he sees and hears the English and picks the meaning.
        // !en: he sees the meaning and picks the English — the harder way round,
        // and the one that has to work before he can ever write a sentence.
        if (q.en) {
          Voice.say(w.w);
          stage.appendChild(h('div', { class: 'panel k-ask', onclick: () => Voice.say(w.w) }, [
            kFace(w, 'k-face'),
            h('div', { class: 'k-en', text: w.w }),
            h('div', { class: 'k-tap', text: '它是什么意思？ · What does it mean?' })
          ]));
        } else {
          stage.appendChild(h('div', { class: 'panel k-ask' }, [
            h('div', { class: 'k-mean-big', text: w.zh }),
            h('div', { class: 'k-tap', text: '用英语怎么说？ · Which word is it?' })
          ]));
        }

        const grid = h('div', { class: 'k-opts' });
        opts.forEach(o => {
          const btn = h('button', {
            class: 'k-opt',
            text: q.en ? o.zh : o.w,
            onclick: ev => {
              if (grid.dataset.locked) return;
              grid.dataset.locked = '1';
              const right = o.w === w.w;
              Progress.sawWord(w.w, right);
              if (right) {
                score++;
                btn.classList.add('yes');
                reward(ev, 1);
                if (!q.en) Voice.say(w.w);
              } else {
                btn.classList.add('nope');
                Sfx.play('wrong');
                [...grid.children].forEach(c => {
                  if (c.textContent === (q.en ? w.zh : w.w)) c.classList.add('yes');
                });
                Voice.say(w.w);
              }
              setTimeout(() => {
                if (++i < qs.length) ask();
                else {
                  KStore.finished(lv.id, ui);
                  /* go('klearn') rather than redrawing into `stage`, the same
                     as every other game's "play again". finishRound leaves its
                     celebration panel in `root`, so anything that only rebuilds
                     the stage draws the level screen *underneath* the trophy
                     still sitting there. Re-entering clears root and lands back
                     on this level, because render() opens on the current one. */
                  finishRound(root, {
                    score: score, total: qs.length,
                    again: () => go('klearn')
                  });
                }
              }, right ? 700 : 1500);
            }
          });
          grid.appendChild(btn);
        });
        stage.appendChild(grid);
      };
      ask();
    };

    // Straight to the level he is on. The ladder is one tap away and is the
    // screen a parent wants; the child wants the next eight words.
    level(KStore.level());
  }
};
