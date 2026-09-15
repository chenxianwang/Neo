/* Neo — Photo Words.

   A port of English Coach's *Describe a photo*: photograph what is around you,
   let a vision model name it, then come back later and describe the photo from
   memory. The loop is identical. What changed is who is doing it.

   `PhotoStore` also holds the word box — English Coach's *Surrounding
   vocabulary* — but that has no page of its own any more. Its words surface in
   the Word Report, which was listing the same words beside it.

   For an adult, English Coach grades the recall by aligning it against the
   model's prose and scoring it out of 100. A six-year-old who looks at a photo
   of a bus and says "I see a big red bus!" has done the whole exercise
   correctly and would score about fifteen that way. So the score here is how
   many of the photo's own words he reached for, paid in stars — the alignment
   is still run, but only to suggest what to add next time.

   The JPEGs live on disk (serve.py writes them under photos/) and everything
   else — which photo it is, what it showed, the words it taught — lives in the
   progress document on the server, so a photo taken on the Mac is on the iPad
   too. Only the image stays out of it: a dozen of them would be several
   megabytes of base64 in a file every page load reads.                        */

/* ---------------- Storage ---------------- */

const PhotoStore = {
  PKEY: 'photos',
  WKEY: 'words',

  _read(key, fallback) { return Cloud.get(key, fallback); },
  /* `shrunk` for a save that takes something away. The server merges photo and
     word lists by id so that two devices both keep what they collected, which
     means a deletion has to say that it is one. */
  _write(key, val, shrunk) {
    Cloud.set(key, val, { replace: !!shrunk });
    return true;
  },

  photos() { return this._read(this.PKEY, []); },
  savePhotos(list, shrunk) { return this._write(this.PKEY, list, shrunk); },

  /* The word box. Deleting a photo must never delete the English it taught —
     that is the whole point of a word box — so words are kept in their own
     list and only remember which photos they came from. */
  words() { return this._read(this.WKEY, []); },
  saveWords(list) { return this._write(this.WKEY, list); },

  /* `src` names where a word came from when it was not a photo — 'diary' is
     the only one so far. Without it a diary word is indistinguishable from one
     a grown-up typed into the report by hand, and those two deserve different
     treatment: a typed word is a bare string with ✏️ for a picture, while a
     diary word arrives with its meaning and a real emoji, exactly like a
     photo's. `hand` therefore means "nothing behind it", not "no photo". */
  addWords(items, pid, scene, src) {
    const list = this.words();
    const byWord = {};
    list.forEach(w => { byWord[w.word] = w; });
    let added = 0;
    (items || []).forEach(it => {
      const key = (it.word || '').toLowerCase().trim();
      if (!key) return;
      const found = byWord[key];
      if (found) {
        if (pid && (found.pids || []).indexOf(pid) < 0) (found.pids = found.pids || []).push(pid);
        if (!found.zh && it.zh) found.zh = it.zh;
      } else {
        const w = {
          word: key, zh: it.zh || '', emoji: it.emoji || '🔤',
          scene: scene || 'Other', pids: pid ? [pid] : [],
          hand: !pid && !src, d: new Date().toISOString().slice(0, 10)
        };
        if (src) w.src = src;
        byWord[key] = w;
        list.push(w);
        added++;
      }
    });
    this.saveWords(list);
    return added;
  },

  /* ---- photos analysed outside the browser ----
     A photo can also be described in a Claude Code session (the neo-photo-vocab
     skill), which writes the image and its words to `photos/inbox/` on disk.
     The store is a file on the server now, so in principle a script could write
     it — but it would be writing past the validation the inbox reader does and
     racing the lock that serialises saves. So the drop box stays, and the page
     collects it once per load.

     `taken` is the whole trick. Without it, a photo Neo deletes comes back on
     the next reload, because the drop file is still on disk — and a photo that
     will not stay deleted is worse than one that never arrived. Ids are
     remembered whether the photo was kept or thrown away, so the inbox is
     "have I seen this?", not "is this still here?". */
  IKEY: 'inbox',
  taken() { return this._read(this.IKEY, []); },

  syncInbox() {
    return fetch('/photo/inbox').then(r => r.json()).then(j => {
      const taken = this.taken();
      const fresh = (j.photos || []).filter(p => p.id && taken.indexOf(p.id) < 0);
      if (!fresh.length) return { photos: 0, words: 0 };
      let words = 0;
      // Oldest first into the list, so the newest still ends up on top.
      fresh.slice().reverse().forEach(p => {
        this.savePhotos([p].concat(this.photos()));
        words += this.addWords(p.items, p.id, p.scene);
        taken.push(p.id);
      });
      this._write(this.IKEY, taken.slice(-400));
      return { photos: fresh.length, words: words };
    }).catch(() => ({ photos: 0, words: 0 }));   // an old server has no inbox
  },

  removePhoto(pid) {
    this.savePhotos(this.photos().filter(p => p.id !== pid), true);
    fetch('/photo/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pid })
    }).catch(() => { /* the entry is gone either way */ });
  }
};

/* ---- Neo's photos, as sentences the train can carry ----

   `SentenceStore` calls this if it exists (core.js loads first, so it reads it
   by name at call time, the way games.js reads PhotoStore). The description a
   photo carries is three sentences in one string, written to be read aloud in
   one breath, so it is split here: one round of Sentence Train is one sentence,
   and twenty-six wagons is not a puzzle.

   These come with no Chinese, and none is invented for them. The model was
   asked for sentences Neo could say, not for a translation, and a made-up one
   would be worse than none — the train shows him the photo instead, which is
   the better hint anyway. It is his own swimming pool. */
function photoSentences() {
  if (typeof PhotoStore === 'undefined') return [];
  const emo = {};
  PhotoStore.words().forEach(w => {
    if (w.emoji && w.emoji !== '🔤' && !w.hand) emo[w.word] = w.emoji;
  });
  const out = [];
  PhotoStore.photos().forEach(p => {
    String(p.desc || '').split(/[.!?\n]+/).forEach(part => {
      const s = part.trim();
      if (s) out.push({ s: s, zh: '', e: sentenceEmoji(s, emo), img: p.url || '' });
    });
  });
  return out;
}

/* The picture on the card, chosen from the photo's own word box. Read from the
   back, because the thing the sentence is about is almost always at the end of
   it — "I see many flags" is 🚩, and every sentence Neo can say starts with I. */
function sentenceEmoji(s, emo) {
  const words = String(s).toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/);
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i];
    if (emo[w]) return emo[w];
    if (w.length > 3 && emo[w.replace(/s$/, '')]) return emo[w.replace(/s$/, '')];
  }
  return '📸';
}

/* Shrink a chosen photo before it goes anywhere: a phone photo is 4MB and the
   model only needs about 1024px of it. Returns a data URL. */
function downscalePhoto(file, max, cb) {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    try { cb(c.toDataURL('image/jpeg', 0.82)); }
    catch (e) { cb(null); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); cb(null); };
  img.src = url;
}

/* A row of mode buttons, styled like the topic chips the other games use. */
function modeBar(current, modes, onPick) {
  const row = h('div', { class: 'chips' });
  modes.forEach(m => {
    const on = current === m.id;
    row.appendChild(h('button', {
      class: 'chip' + (on ? ' on' : ''),
      style: on ? 'background:#7c5cff;color:#fff' : '',
      onclick: () => { Sfx.play('tap'); onPick(m.id); }
    }, [h('span', { text: m.emoji }), h('span', { text: m.name })]));
  });
  return row;
}

/* One learnable word, as a tappable tile. Used by both activities. */
function wordTile(w) {
  return h('button', {
    class: 'wordtile',
    onclick: () => { Sfx.play('tap'); Voice.say(w.word); }
  }, [
    h('div', { class: 'wt-emoji', text: w.emoji || '🔤' }),
    h('div', { class: 'wt-word', text: w.word }),
    h('div', { class: 'wt-zh', text: w.zh || '' })
  ]);
}

/* ============================================================
   Photo Words — take a photo, learn its English, then say it back
   ============================================================ */
GAMES.photo = {
  name: 'Photo Words', zh: '照片单词', emoji: '📸', color: '#20c997',
  note: 'Photograph your world, then say it in English.',

  render(root) {
    Progress.playedGame('photo');
    // The router has already drawn the screen header; only the mode bar and
    // the stage below it are ours to repaint.
    const wrap = h('div');
    const stage = h('div');
    root.appendChild(wrap);
    root.appendChild(stage);
    let mode = GAMES.photo._mode || 'new';

    const draw = () => {
      wrap.innerHTML = '';
      wrap.appendChild(modeBar(mode, [
        { id: 'new', emoji: '📷', name: 'New photo' },
        { id: 'tell', emoji: '🗣️', name: 'Tell me!' },
        { id: 'all', emoji: '🗂', name: 'My photos' }
      ], id => { mode = GAMES.photo._mode = id; draw(); }));
      stage.innerHTML = '';
      if (mode === 'new') newPhoto(stage);
      else if (mode === 'tell') tellList(stage, id => openTell(stage, id, draw));
      else allPhotos(stage, draw);
    };

    draw();
  }
};

/* ---- 1. New photo ---- */
function newPhoto(stage) {
  let dataUrl = null, result = null, busy = false, err = '';

  const paint = () => {
    stage.innerHTML = '';
    const panel = h('div', { class: 'panel' });

    panel.appendChild(h('div', { class: 'q-prompt', text: 'Take a photo of anything!' }));
    panel.appendChild(h('div', { class: 'q-sub', text: '拍一张照片，我来告诉你英语怎么说 · your toys, your lunch, the street' }));

    const input = h('input', {
      type: 'file', accept: 'image/*', capture: 'environment',
      style: 'display:none',
      onchange: ev => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        err = ''; result = null;
        downscalePhoto(f, 1024, d => {
          dataUrl = d;
          if (!d) err = 'That photo would not open. Try another one.';
          paint();
        });
      }
    });
    panel.appendChild(input);

    if (dataUrl) {
      panel.appendChild(h('img', { src: dataUrl, class: 'photo-shot' }));
    } else {
      panel.appendChild(h('div', { class: 'photo-empty', text: '🖼️' }));
    }

    const row = h('div', { class: 'btn-row' });
    row.appendChild(h('button', {
      class: 'btn blue', onclick: () => { Sfx.play('tap'); input.click(); }
    }, dataUrl ? '🔄 Another photo' : '📷 Choose a photo'));
    if (dataUrl && !result) {
      row.appendChild(h('button', {
        class: 'btn primary', disabled: busy ? '' : null,
        onclick: () => {
          busy = true; err = ''; paint();
          postJSON('/photo/analyze', { image: dataUrl }).then(j => {
            busy = false;
            if (j.error) { err = j.error; paint(); return; }
            result = j;
            Sfx.play('win'); Confetti.burst(40);
            paint();
            if (j.description) Voice.say(j.description);
          }).catch(e => {
            busy = false;
            err = e.message || 'Neo could not reach the picture helper.';
            paint();
          });
        }
      }, busy ? '👀 Looking…' : '✨ Find the words!'));
    }
    panel.appendChild(row);

    if (busy) panel.appendChild(h('div', { class: 'counter', text: 'Looking at your photo… 正在看照片…' }));
    if (err) panel.appendChild(h('div', { class: 'photo-err', text: err }));

    if (result) {
      panel.appendChild(h('div', { class: 'photo-say' }, [
        h('div', { class: 'ps-head' }, [
          h('span', { text: '📖 What I see' }),
          h('button', {
            class: 'btn ghost small',
            onclick: () => Voice.say(result.description, { rate: 0.8 })
          }, '🔊 Hear it')
        ]),
        h('p', { class: 'ps-text', text: result.description })
      ]));

      panel.appendChild(h('div', { class: 'section-title', text: 'New words · 新单词' }));
      const grid = h('div', { class: 'wordgrid' });
      result.items.forEach(w => grid.appendChild(wordTile(w)));
      panel.appendChild(grid);

      panel.appendChild(h('div', { class: 'btn-row' }, [
        h('button', {
          class: 'btn warm',
          onclick: ev => {
            const btn = ev.currentTarget;
            btn.disabled = true;
            btn.textContent = 'Saving…';
            postJSON('/photo/save', { image: dataUrl }).then(j => {
              if (j.error) { btn.disabled = false; btn.textContent = '💾 Keep it'; toast(j.error); return; }
              const entry = {
                id: j.id, url: j.url, d: new Date().toISOString().slice(0, 10),
                scene: result.scene, desc: result.description,
                items: result.items, tries: []
              };
              PhotoStore.savePhotos([entry].concat(PhotoStore.photos()));
              const added = PhotoStore.addWords(result.items, j.id, result.scene);
              reward(ev, 2);
              toast(added
                ? added + ' new words in your Word Report! 📊'
                : 'Photo kept! 📦');
              btn.textContent = '✓ Kept';
              GAMES.photo._mode = 'tell';
              setTimeout(() => go('photo'), 900);
            }).catch(e => {
              btn.disabled = false; btn.textContent = '💾 Keep it';
              toast(e.message || 'Could not save that one 😕');
            });
          }
        }, '💾 Keep it'),
        h('button', {
          class: 'btn ghost',
          onclick: () => { dataUrl = null; result = null; paint(); }
        }, '🗑 Start again')
      ]));
      panel.appendChild(h('div', {
        class: 'counter',
        text: 'Keep it, and later I will ask you to tell me what was in it! 之后我会考考你'
      }));
    }

    stage.appendChild(panel);
  };

  // Both reasons this cannot work are worth saying before a photo is chosen,
  // rather than after the child has picked one and pressed the button.
  fetch('/photo/ready')
    .then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
    .then(j => {
      if (j.ready) return;
      err = 'Photo Words needs a picture helper. Ask a grown-up to add a Kimi '
          + 'or Anthropic key in English Coach → Setting Panel — Neo uses the same one.';
      paint();
    })
    .catch(e => {
      err = String(e.message) === '404'
        ? 'Neo\'s server is out of date and does not know about photos yet. Stop '
          + 'Neo in Working Desktop and launch it again. (重新启动 Neo 就好了)'
        : 'Neo could not ask its server about photos.';
      paint();
    });

  paint();
}

/* ---- 2. Tell me! (the review loop) ---- */
function tellList(stage, open) {
  const ps = PhotoStore.photos();
  stage.innerHTML = '';
  if (!ps.length) {
    stage.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
      h('div', { style: 'font-size:72px', text: '📷' }),
      h('div', { class: 'q-prompt', text: 'No photos yet!' }),
      h('div', { class: 'q-sub', text: 'Take one first, then come back and tell me about it. 先去拍一张吧' })
    ]));
    return;
  }
  stage.appendChild(h('div', { class: 'q-sub', text: 'Pick a photo, then describe it — out loud! 选一张，说说看' }));
  const grid = h('div', { class: 'photogrid' });
  ps.forEach(p => {
    const best = (p.tries || []).reduce((m, t) => Math.max(m, t.stars || 0), 0);
    grid.appendChild(h('button', {
      class: 'photocard', onclick: () => { Sfx.play('tap'); open(p.id); }
    }, [
      h('img', { src: p.url, loading: 'lazy' }),
      h('div', { class: 'pc-foot' }, [
        h('span', { text: p.scene || 'Other' }),
        h('span', { text: best ? '⭐'.repeat(best) : (p.items || []).length + ' words' })
      ])
    ]));
  });
  stage.appendChild(grid);
}

function openTell(stage, pid, back) {
  const p = PhotoStore.photos().find(x => x.id === pid);
  if (!p) return back();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let said = '', res = null, busy = false, note = '', shown = false;
  let listening = false, recog = null, audio = null, recErr = '', spoken = null;

  /* The only thing that ends a recording. Both captures stop together. */
  const stopListening = () => {
    if (!listening) return;
    listening = false;
    if (recog) { try { recog.stop(); } catch (e) { /* already stopped */ } recog = null; }
    Rec.stop();
    const mic = stage.querySelector('.mic-btn');
    if (mic) { mic.classList.remove('rec'); mic.textContent = '🎙️'; }
    const v = stage.querySelector('.verdict');
    if (v) v.textContent = said ? '✓ Got it! Now tap “Check my words”' : '';
  };

  const paint = () => {
    stage.innerHTML = '';
    const panel = h('div', { class: 'panel' });
    panel.appendChild(h('button', { class: 'btn ghost small', onclick: back }, '← All photos'));
    panel.appendChild(h('img', { src: p.url, class: 'photo-shot' }));
    panel.appendChild(h('div', { class: 'q-prompt', text: 'Tell me what you see!' }));
    panel.appendChild(h('div', { class: 'q-sub', text: '说说你看到了什么 · say it out loud, in English' }));

    if (SR || Pron.ready) {
      const mic = h('button', { class: 'mic-btn' }, '🎙️');
      const heard = h('div', { class: 'heard', text: said ? 'You said: “' + said + '”' : '' });
      const verdict = h('div', { class: 'verdict', text: note });

      /* Two captures at once, deliberately.

         The recogniser gives the words, and it is the only thing that can —
         Azure needs a script to grade against, so it cannot transcribe and
         score in one pass here. MediaRecorder gives the audio Azure grades.
         Chrome is happy to run both off the microphone together.

         Nothing stops either one except a second tap. `continuous` and
         `interimResults` are on so the recogniser keeps listening through the
         pauses a six-year-old leaves mid-sentence instead of deciding he has
         finished and cutting him off. */
      mic.addEventListener('click', () => {
        if (listening) { stopListening(); return; }
        listening = true;
        audio = null;
        Voice.stop();
        mic.classList.add('rec');
        mic.textContent = '■';
        verdict.textContent = '👂 I am listening — tap ■ when you finish';

        if (SR) {
          const rec = new SR();
          recog = rec;
          rec.lang = 'en-US';
          rec.interimResults = true;
          rec.continuous = true;
          rec.onresult = e => {
            let text = '';
            for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + ' ';
            said = text.trim();
            heard.textContent = 'You said: “' + said + '”';
            const box = document.getElementById('tell-text');
            if (box) box.value = said;
          };
          rec.onerror = e => {
            if (e.error === 'not-allowed') {
              stopListening();
              verdict.textContent = '🎤 Please allow the microphone 需要允许麦克风';
            }
            // 'no-speech' and 'aborted' are not failures here: he may simply
            // still be thinking. Only a real refusal stops the recording.
          };
          // Chrome ends a continuous session on its own after a long silence.
          // Restart it — the child, not the browser, decides when he is done.
          rec.onend = () => {
            if (!listening) return;
            try { rec.start(); } catch (err) { /* already restarting */ }
          };
          try { rec.start(); } catch (e) { /* already going */ }
        }

        if (Pron.ready) {
          Rec.start(secs => {
            if (listening) {
              verdict.textContent = '👂 Listening… ' + secs.toFixed(0)
                + 's · tap ■ when you finish';
            }
          }).then(url => { audio = url; })
            .catch(err => { audio = null; recErr = err.message; });
        }
      });

      panel.appendChild(mic);
      panel.appendChild(verdict);
      panel.appendChild(heard);
      if (listening) {
        panel.appendChild(h('div', { class: 'counter', text: 'Take your time — nothing stops until you tap ■' }));
      }
    } else {
      panel.appendChild(h('div', { class: 'q-sub', html: 'This browser cannot listen — use <b>Chrome</b>, or type below.' }));
    }

    panel.appendChild(h('textarea', {
      id: 'tell-text', rows: '3', class: 'tell-box',
      placeholder: '…or type what you see',
      oninput: ev => { said = ev.target.value; }
    }, said));

    panel.appendChild(h('div', { class: 'btn-row' }, [
      h('button', {
        class: 'btn primary', disabled: busy ? '' : null,
        onclick: ev => {
          if (listening) stopListening();
          const box = document.getElementById('tell-text');
          if (box && box.value.trim()) said = box.value.trim();
          if (!said.trim()) { note = 'Say something first! 先说一句吧'; paint(); return; }
          busy = true; note = ''; spoken = null; paint();

          // Two questions, asked together and answered separately: *what* he
          // named (locally, from the photo's word list) and *how well he said
          // it* (Azure, against his own sentence). Blending them into one
          // number would mean neither.
          const check = postJSON('/photo/compare', {
            said: said, description: p.desc,
            words: (p.items || []).map(i => i.word)
          });
          // No recording means no score — he typed it, or the mic was refused.
          // That must not stop the word check, so failure here is swallowed.
          const voice = (audio && Pron.ready)
            ? Pron.scoreSentence(said, audio).catch(e => ({ error: e.message }))
            : Promise.resolve(null);

          Promise.all([check, voice]).then(([j, v]) => {
            busy = false;
            if (j.error) { note = j.error; paint(); return; }
            res = j;
            spoken = v;
            Sfx.play('right');
            Confetti.burst(30 + j.stars * 10);
            Progress.addStars(j.stars);
            (j.found || []).forEach(w => Progress.sawWord(w, true));
            const list = PhotoStore.photos().map(x => x.id === p.id
              ? Object.assign({}, x, {
                tries: (x.tries || []).concat([{
                  d: new Date().toISOString().slice(0, 10),
                  stars: j.stars, said: said,
                  score: v && !v.error ? v.score : null,
                  sec: v && !v.error ? v.seconds : null
                }])
              }) : x);
            PhotoStore.savePhotos(list);
            paint();
            Voice.say(j.stars >= 4 ? 'Wow! Great describing!' : 'Good try! Listen to this.')
              .then(() => { if (j.stars < 4) Voice.say(p.desc, { rate: 0.8 }); });
          }).catch(e => { busy = false; note = e.message || 'Could not check that 😕'; paint(); });
        }
      }, busy ? 'Checking…' : '✓ Check my words'),
      h('button', {
        class: 'btn ghost',
        onclick: () => { shown = !shown; paint(); }
      }, shown ? '🙈 Hide the answer' : '👀 Show me')
    ]));

    if (note) panel.appendChild(h('div', { class: 'photo-err', text: note }));

    if (res) {
      // How it sounded, before what it named — this is the half that is new,
      // and the half a child hears feedback on nowhere else.
      if (spoken && !spoken.error) {
        panel.appendChild(h('div', { class: 'spoke-card' }, [
          h('div', { class: 'spoke-main' }, [
            scoreBadge(spoken.score),
            h('div', {}, [
              h('b', { text: 'How it sounded 发音' }),
              h('span', { text: spoken.say })
            ])
          ]),
          h('div', { class: 'spoke-facts' }, [
            h('span', {}, [h('b', { text: (spoken.seconds || 0).toFixed(1) + 's' }),
              h('i', { text: 'you spoke for' })]),
            spoken.fluency == null ? h('span') : h('span', {},
              [h('b', { text: String(spoken.fluency) }), h('i', { text: 'flow 流利度' })]),
            spoken.accuracy == null ? h('span') : h('span', {},
              [h('b', { text: String(spoken.accuracy) }), h('i', { text: 'sounds 发音准确' })])
          ]),
          // The word that let the sentence down, when there is one worth naming.
          (() => {
            const weak = (spoken.words || []).filter(w => typeof w.a === 'number' && w.a < 70);
            return weak.length
              ? h('div', { class: 'spoke-weak' }, [
                h('span', { text: 'Say these again: ' }),
                ...weak.slice(0, 4).map(w => h('button', {
                  class: 'chip', onclick: () => Voice.say(w.w, { rate: 0.7 })
                }, '🔊 ' + w.w))
              ])
              : h('div', { class: 'spoke-weak', text: 'Every word came out clearly! 每个词都很清楚' });
          })()
        ]));
      } else if (spoken && spoken.error) {
        panel.appendChild(h('div', { class: 'rep-note', text: 'Words checked, but the voice score did not work: ' + spoken.error }));
      } else if (Pron.ready && !audio) {
        panel.appendChild(h('div', {
          class: 'rep-note',
          text: 'Tap 🎙️ and say it out loud to get a pronunciation score too. 用麦克风说出来还能得发音分'
        }));
      }

      panel.appendChild(h('div', { class: 'q-prompt', text: '⭐'.repeat(res.stars) }));
      panel.appendChild(h('div', {
        class: 'q-sub',
        text: res.total
          ? 'You named ' + res.found.length + ' of the ' + res.total + ' words! 你说出了 '
            + res.found.length + ' 个单词'
          : 'You described it! 你说出来啦'
      }));
      const grid = h('div', { class: 'wordgrid' });
      (p.items || []).forEach(w => {
        const got = res.found.indexOf(w.word) >= 0;
        const t = wordTile(w);
        t.classList.add(got ? 'got' : 'todo');
        t.appendChild(h('div', { class: 'wt-mark', text: got ? '✓' : '🤔' }));
        grid.appendChild(t);
      });
      panel.appendChild(grid);
      if (res.extra && res.extra.length) {
        panel.appendChild(h('div', {
          class: 'counter',
          text: 'Next time try saying: ' + res.extra.join(', ')
        }));
      }
      panel.appendChild(h('div', { class: 'btn-row' }, [
        h('button', {
          class: 'btn blue',
          onclick: () => { res = null; spoken = null; said = ''; audio = null; shown = false; paint(); }
        }, '🔁 Try again'),
        h('button', { class: 'btn ghost', onclick: back }, '🗂 Another photo')
      ]));
    }

    if (shown || res) {
      panel.appendChild(h('div', { class: 'photo-say' }, [
        h('div', { class: 'ps-head' }, [
          h('span', { text: '📖 What I see' }),
          h('button', {
            class: 'btn ghost small', onclick: () => Voice.say(p.desc, { rate: 0.8 })
          }, '🔊 Hear it')
        ]),
        h('p', { class: 'ps-text', text: p.desc })
      ]));

      // The answer is the sentences AND the words — the card that got you here
      // says "9 words", so showing three sentences and nothing else reads like
      // the other six went missing. After a check the words are already above,
      // marked ✓ or 🤔, so they are not repeated here.
      if (!res && (p.items || []).length) {
        panel.appendChild(h('div', { class: 'section-title', text: 'Words in this photo · 照片里的单词' }));
        const grid = h('div', { class: 'wordgrid' });
        p.items.forEach(w => grid.appendChild(wordTile(w)));
        panel.appendChild(grid);
        panel.appendChild(h('div', {
          class: 'counter',
          text: 'Tap a word to hear it, then hide the answer and try again! 点单词听发音'
        }));
      }
    }

    stage.appendChild(panel);
  };

  paint();
}

/* ---- 3. My photos ---- */
function allPhotos(stage, redraw) {
  const ps = PhotoStore.photos();
  stage.innerHTML = '';
  if (!ps.length) {
    stage.appendChild(h('div', { class: 'panel', style: 'text-align:center' }, [
      h('div', { style: 'font-size:72px', text: '🗂' }),
      h('div', { class: 'q-prompt', text: 'Your photo album is empty' })
    ]));
    return;
  }
  stage.appendChild(h('div', {
    class: 'q-sub',
    text: 'Words you learned stay in the Word Report even if you delete a photo. 删掉照片，单词还在'
  }));
  const grid = h('div', { class: 'photogrid' });
  ps.forEach(p => {
    grid.appendChild(h('div', { class: 'photocard wide' }, [
      h('img', { src: p.url, loading: 'lazy' }),
      h('div', { class: 'pc-foot' }, [
        h('span', { text: p.d + ' · ' + (p.scene || 'Other') }),
        h('span', { text: (p.tries || []).length + ' tries' })
      ]),
      h('div', { class: 'pc-row' }, [
        h('button', {
          class: 'btn ghost small',
          onclick: () => Voice.say(p.desc, { rate: 0.8 })
        }, '🔊 Hear it'),
        h('button', {
          class: 'btn pink small',
          onclick: () => {
            if (!confirm('Delete this photo?\n\nThe words it taught you stay in the Word Report.')) return;
            PhotoStore.removePhoto(p.id);
            redraw();
          }
        }, '🗑')
      ])
    ]));
  });
  stage.appendChild(grid);
}
