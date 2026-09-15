/* Neo — home screen and router. */

/* The first seven are placed by hand. My Diary leads: it is the only tile that
   starts with something Neo already has to say rather than with something the
   app hands him, and a diary that is not the first thing he sees is a diary
   nobody keeps. Photo Words and the Word Report come next — one is where new
   vocabulary comes from, the other is where it accumulates, and with the diary
   they are the loop the rest of the games feed. Word Ladder follows because it
   is the only part of the app that teaches a syllabus in order, and burying the
   course under the games would be a strange thing to do to it. Sentence Train,
   Listen & Pick and Memory Match are the three games worth reaching first, and
   everything after them keeps the order it already had. */
const ORDER = ['diary', 'photo', 'report', 'klearn', 'sentence', 'listen', 'match',
  'cards', 'sayit', 'letters', 'spell', 'story', 'stars'];

let starPill, soundPill;

function buildTopbar() {
  const bar = document.getElementById('topbar');
  bar.innerHTML = '';

  bar.appendChild(h('div', { class: 'logo', onclick: () => go('home') }, [
    h('div', { class: 'logo-mark', text: '🦊' }),
    h('div', {}, [
      h('div', { class: 'logo-text', text: 'Neo' }),
      h('div', { class: 'logo-sub', text: 'English Adventure · 英语大冒险' })
    ])
  ]));
  bar.appendChild(h('div', { class: 'spacer' }));

  starPill = h('button', { class: 'pill tap', onclick: () => go('stars') }, [
    h('span', { text: '⭐' }),
    h('span', { id: 'star-count', text: String(Progress.data.stars) }),
    h('small', { text: 'stars' })
  ]);
  bar.appendChild(starPill);

  soundPill = h('button', {
    class: 'pill tap',
    onclick: () => {
      Voice.enabled = !Voice.enabled;
      Sfx.enabled = Voice.enabled;
      if (!Voice.enabled) Voice.stop(); else Sfx.play('tap');
      paintSound();
      toast(Voice.enabled ? 'Sound on 🔊' : 'Sound off 🔇');
    }
  }, [h('span', { id: 'sound-icon', text: '🔊' })]);
  bar.appendChild(soundPill);
}

function paintSound() {
  const i = document.getElementById('sound-icon');
  if (i) i.textContent = Voice.enabled ? '🔊' : '🔇';
}

function paintStars() {
  const c = document.getElementById('star-count');
  if (c) c.textContent = String(Progress.data.stars);
}

/* A different word each day, so there is always something new on the home screen. */
function wordOfTheDay() {
  const d = new Date();
  const seed = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
  return ALL_WORDS[seed % ALL_WORDS.length];
}

function renderHome(root) {
  const wod = wordOfTheDay();
  const d = Progress.data;

  root.appendChild(h('div', { class: 'hero' }, [
    h('div', { class: 'hero-emoji', text: wod.e }),
    h('div', { style: 'min-width:180px' }, [
      h('h1', { text: 'Word of the day: ' + wod.w }),
      h('p', { text: `${wod.zh} · tap to hear it 点一下听听看` }),
      h('div', { class: 'btn-row', style: 'justify-content:flex-start;margin-top:10px' }, [
        h('button', { class: 'btn blue', onclick: () => Voice.say(wod.w) }, '🔊 Say it'),
        h('button', { class: 'btn warm', onclick: () => Voice.spell(wod.w) }, '🔤 Spell it')
      ])
    ]),
    h('div', { class: 'hero-stats' }, [
      h('div', { class: 'stat' }, [h('b', { text: String(d.stars) }), h('span', { text: 'Stars 星星' })]),
      h('div', { class: 'stat' }, [h('b', { text: String(Progress.learnedCount()) }), h('span', { text: 'Words 会的词' })]),
      h('div', { class: 'stat' }, [h('b', { text: String(Progress.streak()) }), h('span', { text: 'Days 连续天数' })])
    ])
  ]));

  root.appendChild(h('div', { class: 'section-title', text: 'Choose a game · 选一个游戏' }));

  const tiles = h('div', { class: 'tiles' });
  ORDER.forEach(id => {
    const g = GAMES[id];
    tiles.appendChild(h('button', {
      class: 'tile',
      style: `background:linear-gradient(150deg,${g.color},${shade(g.color, -24)})`,
      onclick: () => { Sfx.play('tap'); go(id); }
    }, [
      h('div', { class: 'tile-emoji', text: g.emoji }),
      h('div', { class: 'tile-name', text: g.name }),
      h('div', { class: 'tile-zh', text: g.zh }),
      h('div', { class: 'tile-note', text: g.note })
    ]));
  });
  root.appendChild(tiles);

  const quota = h('div');
  root.appendChild(quota);
  drawQuota(quota);

  root.appendChild(h('div', { class: 'note-line', text: 'Made for Neo 🦊 · 一起加油！' }));
}

/* ---- how much speaking time is left this month ----

   Neo's Azure resource is on the free tier: five audio hours a month. Running
   out of it looks exactly like a broken microphone from where a six-year-old is
   sitting — 🎙️ stops giving scores and nothing says why — so it is worth being
   able to see it coming.

   Below the games on purpose. It is a number for a grown-up, and it must not
   compete with the tiles for a child's attention.                            */
function fmtMins(sec) {
  if (sec < 60) return Math.round(sec) + 's';
  if (sec < 3600) return Math.round(sec / 60) + ' min';
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return m ? h + ' h ' + m + ' min' : h + ' h';
}

/* The neural voice's own allowance. A second bar would give it the same weight
   as the scoring one, which it does not deserve — Neo's whole word list is
   about a thousand characters against half a million, and it is paid for once
   because the server keeps the audio. So it is one quiet line, and it exists
   mainly to answer "which voice is he actually hearing?". */
function voiceLine(t) {
  if (!t || !t.label) return null;
  const pct = typeof t.pct === 'number' ? t.pct : 0;
  const said = !t.voice
    ? 'the Mac\'s own voice — nothing is sent to Azure'
    : (t.chars || 0).toLocaleString() + ' of ' + (t.limit || 0).toLocaleString()
      + ' characters this month' + (pct >= 80 ? ' — nearly used up' : '');
  return h('div', { class: 'q-voice' }, [
    h('span', { class: 'q-vname', text: '🗣️ ' + t.label }),
    h('span', { text: said })
  ]);
}

function drawQuota(box) {
  fetch('/practice/usage').then(r => r.json()).then(u => {
    if (!u || typeof u.limit !== 'number' || !u.limit) return;
    // Green until it is worth noticing, then amber, then red — the same
    // three-step reading the pronunciation scores use.
    const col = u.pct >= 90 ? '#ff5d73' : u.pct >= 70 ? '#ff9f43' : '#06d6a0';
    box.innerHTML = '';
    box.appendChild(h('div', { class: 'quota' }, [
      h('div', { class: 'q-head' }, [
        h('span', { text: '🎙️ Speaking time this month · 本月语音额度' }),
        h('small', { text: u.days === 0 ? 'resets today'
          : 'resets in ' + u.days + (u.days === 1 ? ' day' : ' days') + ' · ' + u.resets })
      ]),
      h('div', { class: 'q-bar' }, h('i', {
        style: 'width:' + Math.max(u.pct, u.used > 0 ? 1.5 : 0) + '%;background:' + col
      })),
      h('div', { class: 'q-facts' }, [
        h('span', {}, [h('b', { style: 'color:' + col, text: fmtMins(u.left) }),
          h('i', { text: 'left 剩余' })]),
        h('span', {}, [h('b', { text: fmtMins(u.used) }),
          h('i', { text: 'used of ' + fmtMins(u.limit) + ' 已用' })]),
        h('span', {}, [h('b', { text: String(u.calls) }),
          h('i', { text: u.calls === 1 ? 'recording scored' : 'recordings scored' })])
      ]),
      voiceLine(u.tts),
      // Said plainly, because an honest tally and a reading from Azure are not
      // the same thing and this one cannot see anything Neo did not send.
      h('div', {
        class: 'q-note',
        text: u.pct >= 90
          ? 'Nearly used up. Scoring will stop until ' + u.resets
            + '; Say It! still listens, it just cannot give a score. 快用完了。'
          : 'Neo\'s own count of the audio it sent to Azure this month — it '
            + 'cannot see anything sent from somewhere else.'
      })
    ].filter(Boolean)));
  }).catch(() => { /* an older server has no usage route; show nothing */ });
}

/* ---------------- Router ---------------- */
function go(route) {
  Voice.stop();
  const root = document.getElementById('view');
  root.innerHTML = '';
  root.dataset.route = route;
  const screen = h('div', { class: 'screen' });

  if (route !== 'home' && GAMES[route]) {
    const g = GAMES[route];
    screen.appendChild(h('div', { class: 'screen-head' }, [
      h('button', { class: 'back', onclick: () => go('home') }, ['🏠', 'Home']),
      h('div', { class: 'screen-title' }, [
        h('span', { text: g.emoji + ' ' + g.name }),
        h('small', { text: g.zh + ' · ' + g.note })
      ])
    ]));
    root.appendChild(screen);
    g.render(screen);
  } else {
    root.appendChild(screen);
    renderHome(screen);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
  location.hash = route === 'home' ? '' : route;
}

/* ---------------- Boot ---------------- */
document.addEventListener('DOMContentLoaded', () => {
  /* Everything Neo has done is fetched before the first screen is drawn.
     It is one request to a server on this machine, so the wait is a few
     milliseconds — and drawing "0 stars" first and correcting it a moment later
     is worse than a blink of nothing, because a six-year-old reads the first
     number he sees. Cloud.load() never rejects: with no server it falls back to
     this browser's own copy and the app runs exactly as it used to. */
  Cloud.load().then(start);
});

function start() {
  Progress.load();
  Voice.init();
  buildTopbar();
  paintSound();

  document.addEventListener('progress', paintStars);

  /* The document changed underneath us — this device just adopted what another
     one saved. Re-read it and repaint the screen he is actually on. */
  document.addEventListener('cloud', () => {
    Progress.load();
    paintStars();
    const where = document.getElementById('view').dataset.route;
    if (where === 'home' || where === 'stars' || where === 'report') go(where);
  });

  /* Coming back to the tab is when the other device's afternoon should appear.
     Leaving is when anything still unsaved has to go, before the tab is frozen
     — `keepalive` on the save is what lets that request outlive the page. */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') Cloud.flush();
    else Cloud.refresh();
  });
  window.addEventListener('pagehide', () => Cloud.flush());

  // Browsers only allow audio after a gesture; warm both engines on the first tap.
  const wake = () => {
    Sfx.ac();
    if ('speechSynthesis' in window) speechSynthesis.resume();
    document.removeEventListener('pointerdown', wake);
  };
  document.addEventListener('pointerdown', wake);

  const first = location.hash.replace('#', '');
  go(GAMES[first] ? first : 'home');

  /* Collect anything analysed outside the browser before the child got here.
     After the first paint, because it is a network call and the home screen
     must not wait on it; and the two pages that would show a new photo are
     redrawn only if that is where he already is. */
  if (typeof PhotoStore !== 'undefined') {
    PhotoStore.syncInbox().then(n => {
      if (!n.photos) return;
      const where = document.getElementById('view').dataset.route;
      if (where === 'photo' || where === 'report') go(where);
      toast(n.photos + (n.photos === 1 ? ' new photo' : ' new photos') + ' 📸'
        + (n.words ? ' · ' + n.words + ' new words' : ''));
    });
  }

  window.addEventListener('hashchange', () => {
    const r = location.hash.replace('#', '') || 'home';
    const cur = document.getElementById('view').dataset.route;
    if (cur !== r) go(GAMES[r] ? r : 'home');
  });
}
