/* Neo — the diary.

   He is six. He speaks Chinese all day and can write only some of it, so a
   diary that insists on characters is a diary he would never keep. What he can
   always do is spell it in pinyin — that is what school teaches first — and
   this page is built around that one fact.

   The box takes whichever he has: pinyin, the characters he does know, the two
   mixed in one sentence, even a word of English. Constraining it to pinyin
   would be its own small insult — he is learning to write, and the parts he has
   already learnt should be worth using. What comes back is his own day in real
   Chinese characters and in English he could say out loud.

   Three things follow from that, and they are the reasons this module does not
   look like the others:

   - **The writing is his and is never touched.** `py` keeps exactly what he
     typed, and every entry shows it. The Chinese is a reading of it, not a
     replacement for it, and the page says so.

   - **An entry is saved before it is understood.** The model call can fail —
     no key, no internet, a bad answer — and a child's diary must not disappear
     because a network request did. A failed entry is stored with its pinyin
     alone and carries a Try again button for as long as it needs one.

   - **The words go where all his other words go.** Three to six English words
     out of his own day land in the word box beside the ones his photos taught,
     so Listen & Pick can deal him `park` because he went to one. That is the
     whole point of the module: the diary is not a place to store Chinese, it
     is where his own life turns into English worth learning.                 */

/* ---------------- Storage ---------------- */

const DiaryStore = {
  KEY: 'diary',
  CAP: 400,          // matching the server's own cap on this key

  /* Newest first, and sorted here rather than trusted from the store.

     The server merges this key by id, which means it keeps the order it
     already had and appends whatever is new to the end — so the moment an
     entry has been round-tripped, "the order it was saved in" is no longer
     "newest first". Sorting on the entry's own timestamp is also what makes
     two devices read correctly: an afternoon written on the iPad belongs above
     a morning written on the Mac, whichever of them reached the server last.

     `at` is an ISO instant and sorts as a string; `d` is the fallback for an
     entry old enough or hand-made enough to have no `at`. */
  all() {
    const list = Cloud.get(this.KEY, []);
    if (!Array.isArray(list)) return [];
    const when = e => (e && (e.at || e.d)) || '';
    return list.filter(e => e && e.id)
      .slice()
      .sort((a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0));
  },

  /* `shrunk` for a save that takes something away. The server merges diary
     entries by id so two devices both keep what they wrote, which means a
     deletion has to say that it is one — the same bargain the photo list
     makes. */
  save(list, shrunk) { Cloud.set(this.KEY, list.slice(0, this.CAP), { replace: !!shrunk }); },

  id() {
    /* A server-shaped id, minted here because nothing on the server mints one
       for a diary: no file is written, only a row in the document. */
    let hex = '';
    if (window.crypto && crypto.getRandomValues) {
      const b = new Uint8Array(6);
      crypto.getRandomValues(b);
      b.forEach(n => { hex += (n + 0x100).toString(16).slice(1); });
    } else {
      while (hex.length < 12) hex += Math.floor(Math.random() * 16).toString(16);
    }
    return 'd' + hex.slice(0, 12);
  },

  add(entry) {
    const e = Object.assign({ id: this.id(), d: diaryToday(), at: new Date().toISOString() }, entry);
    this.save([e].concat(this.all()));
    return e;
  },

  /* Used when a Try again finally succeeds: the entry keeps its id, its date
     and its pinyin, and gains everything the model read out of it. */
  patch(id, fields) {
    const list = this.all();
    const found = list.filter(e => e.id === id)[0];
    if (!found) return null;
    Object.assign(found, fields);
    this.save(list);
    return found;
  },

  remove(id) { this.save(this.all().filter(e => e.id !== id), true); },

  days() {
    const seen = {};
    this.all().forEach(e => { if (e.d) seen[e.d] = 1; });
    return Object.keys(seen).length;
  }
};

/* ---------------- Small helpers ---------------- */

function diaryToday() { return new Date().toISOString().slice(0, 10); }

/* '2026-09-06' → '今天' or '9月6日'. Chinese first because the date is the one
   part of the card he can already read without help. */
function diaryDate(d) {
  if (!d) return '';
  if (d === diaryToday()) return '今天 today';
  const p = String(d).split('-');
  if (p.length !== 3) return d;
  return (+p[1]) + '月' + (+p[2]) + '日';
}

/* The English, one sentence per line, so each is a thing he can tap and hear.
   Written without a lookbehind on purpose — Safari only learned those recently
   and Neo's iPad is older than that. */
function diaryLines(en) {
  return (String(en || '').match(/[^.!?]+[.!?]*/g) || [])
    .map(s => s.trim()).filter(Boolean);
}

/* ---- speaking instead of spelling ----

   Dictation is not the point of the page — writing it himself is — but a
   six-year-old with something to say and eight syllables to spell will
   sometimes give up halfway, and this is the button that stops that happening.
   It returns Chinese characters rather than pinyin, which is fine twice over:
   the reader on the server expects to see the two mixed, and so does the box.

   It hides itself where it does not exist rather than offering a button that
   does nothing, which is the same rule the neural voice follows.             */
const Dictate = {
  _r: null,
  supported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); },

  start(onText, onDone) {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return false;
    this.stop();
    let r;
    try { r = new R(); } catch (e) { return false; }
    r.lang = 'zh-CN';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = ev => {
      let said = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) said += ev.results[i][0].transcript;
      if (said.trim()) onText(said.trim());
    };
    // Both endings run the same handler: a refused microphone and a finished
    // sentence look identical from the button's side, which is "stop glowing".
    r.onerror = () => { this._r = null; onDone(); };
    r.onend = () => { this._r = null; onDone(); };
    this._r = r;
    try { r.start(); } catch (e) { this._r = null; return false; }
    return true;
  },

  stop() {
    const r = this._r;
    this._r = null;
    if (r) { try { r.stop(); } catch (e) { /* already stopped */ } }
  }
};

/* ---------------- The page ---------------- */

GAMES.diary = {
  name: 'My Diary', zh: '我的日记', emoji: '📔', color: '#ff8fab',
  note: 'Write your day — pinyin or 中文.',

  render(root) {
    Progress.playedGame('diary');
    const wrap = h('div');
    const stage = h('div');
    root.appendChild(wrap);
    root.appendChild(stage);
    let mode = GAMES.diary._mode || 'write';

    const draw = () => {
      wrap.innerHTML = '';
      wrap.appendChild(modeBar(mode, [
        { id: 'write', emoji: '✍️', name: 'Today' },
        { id: 'all', emoji: '📖', name: 'My diary' }
      ], id => { Dictate.stop(); mode = GAMES.diary._mode = id; draw(); }));
      stage.innerHTML = '';
      if (mode === 'write') writeToday(stage, draw);
      else allEntries(stage, draw);
    };

    draw();
  }
};

/* ---- 1. today ---- */

const DRAFT = 'neo.diary.draft';

function readDraft() {
  try { return localStorage.getItem(DRAFT) || ''; } catch (e) { return ''; }
}
function keepDraft(text) {
  /* Only here, never in the progress document: a half-written sentence is not
     something the other device should adopt mid-word. */
  try { text ? localStorage.setItem(DRAFT, text) : localStorage.removeItem(DRAFT); }
  catch (e) { /* a full or private store; the draft is a convenience */ }
}

/* Openers, because a blank box is the hardest part of a diary at six. Each is
   the start of a sentence he writes a lot, dropped in with the cursor left
   after it so he simply keeps typing.

   They insert the characters they show rather than the pinyin for them, which
   is both what the button appears to promise and the shortest way to say that
   characters belong in this box: he taps 今天我, carries on in pinyin, and the
   mixed sentence is read exactly as well. It also puts four openers' worth of
   characters in front of him every single day, which is not nothing. */
const OPENERS = ['今天我', '我很开心', '我学会了', '我喜欢'];

function writeToday(stage, redraw) {
  let busy = false;

  const panel = h('div', { class: 'panel' });
  stage.appendChild(panel);

  panel.appendChild(h('div', { class: 'q-prompt', text: 'How was your day? 今天怎么样？' }));
  panel.appendChild(h('div', { class: 'q-sub',
    text: '拼音、汉字都行，混着写也行，写错也没关系 · pinyin, 中文, or both — I will turn it into 中文 and English' }));

  const box = h('textarea', {
    class: 'd-write', rows: '5', spellcheck: 'false',
    autocapitalize: 'off', autocorrect: 'off',
    placeholder: '今天我 he ba ba qu 公园 wan le, hen kai xin'
  });
  box.value = readDraft();
  box.addEventListener('input', () => keepDraft(box.value));
  panel.appendChild(box);

  const put = text => {
    const gap = box.value && !/\s$/.test(box.value) ? ' ' : '';
    box.value += gap + text;
    keepDraft(box.value);
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  };

  const chips = h('div', { class: 'd-openers' });
  chips.appendChild(h('span', { class: 'd-openers-label', text: '帮我开头' }));
  OPENERS.forEach(o => chips.appendChild(h('button', {
    class: 'chip', onclick: () => { Sfx.play('tap'); put(o + ' '); }
  }, [h('span', { text: o + '…' })])));
  panel.appendChild(chips);

  const status = h('div', { class: 'counter', text: '' });
  const done = h('button', { class: 'btn primary' }, '✨ 写好了 Done');
  const row = h('div', { class: 'btn-row' });

  if (Dictate.supported()) {
    const mic = h('button', { class: 'btn pink' }, '🎙️ 说给我听');
    let on = false;
    const off = () => { on = false; mic.classList.remove('rec'); mic.textContent = '🎙️ 说给我听'; };
    mic.addEventListener('click', () => {
      if (on) { Dictate.stop(); off(); return; }
      Voice.stop();
      on = Dictate.start(said => put(said), off);
      if (!on) { toast('The microphone did not start 😕'); return; }
      mic.classList.add('rec');
      mic.textContent = '■ 说完了';
      status.textContent = '● 听着呢…';
    });
    row.appendChild(mic);
  }
  row.appendChild(done);
  panel.appendChild(row);
  panel.appendChild(status);

  done.addEventListener('click', () => {
    if (busy) return;
    Dictate.stop();
    const text = box.value.trim();
    if (!text) { toast('Write something first ✍️'); box.focus(); return; }

    busy = true;
    done.disabled = true;
    done.textContent = '⏳ 正在读…';
    status.textContent = 'Reading your diary… 正在读你写的';

    postJSON('/diary/read', { text: text })
      .then(res => {
        if (res.error) throw new Error(res.error);
        finish(text, res);
      })
      .catch(e => {
        /* Saved anyway, and saved *first*: what he wrote is his, and losing it
           because a request failed would be the one unforgivable bug on this
           page. The card that appears carries a Try again. */
        const entry = DiaryStore.add({ py: text, pending: true });
        keepDraft('');
        busy = false;
        toast('Saved it — but I could not read it yet 😕');
        showEntry(stage, entry, redraw, e.message || '');
      });
  });

  const finish = (text, res) => {
    const entry = DiaryStore.add({
      py: text, zh: res.zh || '', en: res.en || '',
      title: res.title || '', e: res.emoji || '📔',
      scene: res.scene || 'Other', items: res.items || []
    });
    keepDraft('');
    busy = false;

    let added = 0;
    if (typeof PhotoStore !== 'undefined' && (res.items || []).length) {
      added = PhotoStore.addWords(res.items, null, res.scene || 'Other', 'diary');
    }
    Progress.addStars(3);
    Sfx.play('win');
    Confetti.burst(50);
    starPop(window.innerWidth / 2, window.innerHeight / 3, 3);
    toast('+3 ⭐' + (added ? ' · ' + added + (added === 1 ? ' new word' : ' new words') : ''));
    showEntry(stage, entry, redraw);
    if (entry.en) Voice.say(diaryLines(entry.en)[0] || entry.en);
  };

  /* Today's earlier entries, under the box. He is allowed more than one a day
     — a morning and an afternoon are two different things to a six-year-old —
     and seeing this morning's there is what makes writing again feel normal. */
  const mine = DiaryStore.all().filter(e => e.d === diaryToday());
  if (mine.length) {
    stage.appendChild(h('div', { class: 'section-title', text: 'Today · 今天写的' }));
    mine.forEach(e => stage.appendChild(entryCard(e, redraw)));
  }

}

/* The written entry on its own, right after it is saved: the box and the
   openers are cleared away so the thing he made is the only thing on screen. */
function showEntry(stage, entry, redraw, why) {
  stage.innerHTML = '';
  if (why) stage.appendChild(h('div', { class: 'd-why', text: why }));
  stage.appendChild(entryCard(entry, redraw, true));
  stage.appendChild(h('div', { class: 'btn-row' }, [
    h('button', { class: 'btn ghost', onclick: () => { GAMES.diary._mode = 'write'; go('diary'); } },
      '✍️ 再写一篇 Write more'),
    h('button', { class: 'btn blue', onclick: () => { GAMES.diary._mode = 'all'; go('diary'); } },
      '📖 My diary')
  ]));
}

/* ---- 2. every entry ---- */

function allEntries(stage, redraw) {
  const list = DiaryStore.all();
  if (!list.length) {
    stage.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
      h('div', { style: 'font-size:64px', text: '📔' }),
      h('div', { class: 'q-prompt', text: 'No diary yet · 还没有日记' }),
      h('div', { class: 'q-sub', text: 'Write about today and it will live here.' }),
      h('div', { class: 'btn-row' }, [
        h('button', {
          class: 'btn primary',
          onclick: () => { GAMES.diary._mode = 'write'; go('diary'); }
        }, '✍️ Write today')
      ])
    ]));
    return;
  }

  const days = DiaryStore.days();
  stage.appendChild(h('div', { class: 'd-count' }, [
    h('b', { text: String(list.length) }),
    h('span', { text: (list.length === 1 ? 'entry' : 'entries') + ' over ' + days
      + (days === 1 ? ' day' : ' days') + ' · 写了 ' + days + ' 天' })
  ]));
  list.forEach(e => stage.appendChild(entryCard(e, redraw)));
}

/* ---- one entry, wherever it is shown ---- */

function entryCard(entry, redraw, fresh) {
  const card = h('div', { class: 'd-card' + (fresh ? ' fresh' : '') });

  card.appendChild(h('div', { class: 'd-head' }, [
    h('span', { class: 'd-emoji', text: entry.e || '📔' }),
    h('div', { class: 'd-title' }, [
      h('b', { text: entry.title || (entry.pending ? '还没读懂' : '我的一天') }),
      h('small', { text: diaryDate(entry.d) })
    ]),
    h('button', {
      class: 'd-bin', title: 'Delete this entry',
      onclick: () => {
        if (!confirm('Delete this diary entry?\n\n删掉这一篇？The words it taught you stay in the Word Report.')) return;
        DiaryStore.remove(entry.id);
        redraw();
      }
    }, '🗑')
  ]));

  if (entry.zh) card.appendChild(h('div', { class: 'd-zh', text: entry.zh }));

  const lines = diaryLines(entry.en);
  if (lines.length) {
    card.appendChild(h('div', { class: 'd-en' }, lines.map(l => h('button', {
      class: 'd-line', onclick: () => { Sfx.play('tap'); Voice.say(l); }
    }, [h('span', { class: 'd-play', text: '🔊' }), h('span', { text: l })]))));
  }

  /* What he actually typed. Kept on every card, and kept small: it is the
     proof that the Chinese above is his sentence and not the app's. */
  if (entry.py) {
    card.appendChild(h('div', { class: 'd-py' }, [
      h('span', { class: 'd-py-label', text: '你写的 ' }),
      h('span', { text: entry.py })
    ]));
  }

  if ((entry.items || []).length) {
    card.appendChild(h('div', { class: 'd-words-label', text: 'New words from today · 今天的新单词' }));
    const grid = h('div', { class: 'wordgrid' });
    entry.items.forEach(w => grid.appendChild(wordTile(w)));
    card.appendChild(grid);
  }

  const row = h('div', { class: 'btn-row' });
  if (lines.length) {
    row.appendChild(h('button', {
      class: 'btn blue',
      onclick: () => { Sfx.play('tap'); Voice.say(entry.en); }
    }, '🔊 Read it to me'));
  }
  if (entry.pending) {
    const again = h('button', { class: 'btn primary' }, '🔁 Try again 再读一次');
    again.addEventListener('click', () => {
      again.disabled = true;
      again.textContent = '⏳ 正在读…';
      postJSON('/diary/read', { text: entry.py })
        .then(res => {
          if (res.error) throw new Error(res.error);
          DiaryStore.patch(entry.id, {
            zh: res.zh || '', en: res.en || '', title: res.title || '',
            e: res.emoji || '📔', scene: res.scene || 'Other',
            items: res.items || [], pending: false
          });
          if (typeof PhotoStore !== 'undefined' && (res.items || []).length) {
            PhotoStore.addWords(res.items, null, res.scene || 'Other', 'diary');
          }
          Progress.addStars(3);
          Sfx.play('win');
          toast('+3 ⭐ · 读懂了！');
          redraw();
        })
        .catch(e => {
          again.disabled = false;
          again.textContent = '🔁 Try again 再读一次';
          toast(e.message || 'Still could not read it 😕');
        });
    });
    row.appendChild(again);
  }
  if (row.children.length) card.appendChild(row);

  return card;
}
