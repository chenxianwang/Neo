# Neo · English Adventure 🦊

A colourful English playground built for Neo (age 6, Mandarin first language).
Static files and one small Python server — no build step, no npm.

Two parts use the network, and only when you press their button:
**Photo Words** sends a photo to a vision model to get English back, and
**Say It!** sends a recording to Azure to be scored. Everything else runs here.
See [Photo Words](#photo-words) and
[Pronunciation scoring](#pronunciation-scoring-and-the-word-report) below.

## Launching

Easiest: double-click **Working Desktop.command** on the Desktop and press
**Launch** on the *Neo · English Adventure* card.

Or double-click `start.sh` here (it serves `127.0.0.1:5175` and opens the browser).

## The games

| Game | 中文 | What it practises |
|---|---|---|
| My Diary 📔 | 我的日记 | Write the day in pinyin or 中文; get it back in 中文, in English, and as new words |
| Word World 🃏 | 单词世界 | Tap-to-hear flashcards across 23 topics, plus his own photo words |
| Photo Words 📸 | 照片单词 | Photograph his own world, learn its English, then describe it from memory |
| Listen & Pick 👂 | 听一听 | Listening — hear a word, choose the picture |
| Say It! 🎤 | 说一说 | Speaking — say the word and get it scored out of 100 |
| Letter Land 🔤 | 字母乐园 | A–Z letter names, phonics sounds, three example words each |
| Word Builder 🧩 | 拼单词 | Spelling from letter tiles |
| Memory Match 🧠 | 记忆配对 | Picture ↔ word recall |
| Story Time 📖 | 故事屋 | Nine illustrated read-aloud stories |
| Sentence Train 🚂 | 句子小火车 | Word order and simple grammar |
| Word Ladder 🪜 | 单词阶梯 | The K1–K9 course — 1805 words by school year, eight at a time |
| Word Report 📊 | 单词成绩单 | Vocabulary size, pronunciation trends, speaking time, flashcards |
| My Stars ⭐ | 我的星星 | Stickers, word book, streak, grown-up notes |

### Where the games get their words

`poolFor()` in `js/games.js` is the single funnel: Word World, Listen & Pick,
Say It!, Word Builder, Memory Match and the word book all read it, and nothing
else touches the word tables. So **Photo Words is a word source for the whole
app**, not just its own page — a photo taken this afternoon is in tonight's
Memory Match, and a 📸 **My words** chip appears beside *All* to play only those.

| pool | what is in it |
|---|---|
| `all` | the 344 built-ins, then everything from photos, deduped by word |
| `mine` | only what his photos named or he typed in |
| a topic id | that topic, untouched by any of this |

Duplicates resolve toward the built-in entry: it has the hand-picked emoji and a
topic colour, and two `chair`s in Memory Match would be a pair that cannot be
told apart.

**Listen & Pick and Memory Match draw from `picturePool()` instead**, which is
the part worth knowing about. Both ask the child to tell words apart *by their
emoji*, so two words wearing the same one produces a round he cannot win — he
taps a picture that is genuinely right and is told he is wrong. That could not
happen with the built-in list (all 344 emoji are unique, and data-test.js asserts it
stays that way); it becomes likely as soon as his own words join in, because a
word typed by hand is ✏️ and a word the model gave no emoji for is 🔤.

The rule is **provenance, not glyph**. A first attempt blacklisted ✏️ and 🔤 and
silently threw the built-in `pencil` — whose emoji is ✏️ on purpose — out of two
games. `photoPool()` now marks its own placeholders, so ✏️ from a photo of a
pencil case is a picture and ✏️ on a hand-typed word is the absence of one.

When a filter leaves too little to play with, each game says so and offers the
camera rather than dealing an empty round: Listen & Pick needs four distinct
pictures, Memory Match three pairs, the rest need one word.

```bash
node ~/Desktop/Neo/test/pool-test.js     # 27 checks
```

### Where Sentence Train gets its sentences

The same idea one level up. `SentenceStore` in `js/core.js` is the funnel, and
three things feed it:

| source | where from |
|---|---|
| 📖 built in | the fifty in `js/data.js`, which never change |
| 📸 from a photo | each photo's description, **split into its separate sentences** |
| ✏️ yours | typed into the editor |

A photo description is three sentences in one string — it is written to be read
aloud in one breath — so `photoSentences()` in `js/photos.js` splits it. "I swim
in the pool. I wear a cap and goggles. I see many flags." is three rounds, not
one twenty-six-wagon puzzle.

Those rounds show **the photo itself** where the others show an emoji, which is
also why they carry no Chinese: the model was asked for sentences Neo could say,
not for a translation, and his own swimming pool is the better hint anyway. The
small emoji beside them in the editor is picked from that photo's own word box,
read from the back of the sentence — every sentence he can say starts with *I*,
and the thing it is about is at the end.

**Editing.** `✏️ Sentences · 编辑句子`, at the bottom of the game under the
counter — deliberately the plainest control on the page, because it is the one
meant for a grown-up. Any sentence can be rewritten, given Chinese and an emoji,
or switched off; you can type your own; `↺ Undo my changes` puts it all back.

What is saved is **only the difference** — one edit, one hide, one addition —
never the finished list. Saving the list would have been simpler and wrong: a
photo described tomorrow would never reach the train, and the day `data.js`
gains one more sentence Neo would never see it. Edits are keyed by the
original wording rather than by position, so reordering `data.js` or deleting a
photo cannot silently re-point an edit at some other sentence.

Two rules the train imposes on everything reaching it, since it compares what
Neo built word for word: sentences are stripped of punctuation on the way in (a
full stop would have to be a wagon he could tap), and they must be 3–9 words.
Anything outside that is still listed in the editor, marked, and left out of the
game — half a sentence is not English, so it is not shortened to fit.

**A run is ten sentences, dealt rather than shuffled.** `SentenceStore.deal()`
keeps the undealt remainder in `localStorage` between runs and refills only when
it is empty, so eight runs cover eighty different sentences. Re-shuffling the
whole list each time — what it used to do — is fair per run and badly unfair
over a week: every sentence has the same chance every time, which means some
come up four times and some never come up at all, and a list of eighty starts
to feel like a list of fifteen. The bag stays on the device rather than in the
cloud document, because where this browser got to in the deck is not something
Neo has learned, and syncing it would have two iPads overwriting each other's
place on every run.

```bash
node ~/Desktop/Neo/test/sentence-test.js   # 68 checks
```

## Reaching Neo from a phone or iPad

`neo-is-learning.com` → Cloudflare tunnel → `127.0.0.1:5175` on this Mac. The same
*arrangement* English Coach uses, and none of the same parts.

**Nothing is shared with English Coach.** Its own tunnel (`neo`, id
`706b35a7-…`), its own credentials, its own config, its own launchd job. The two
have the `cloudflared` binary in common and nothing else, so either can be
restarted, reconfigured or deleted without touching the other. Neo's tunnel runs
as a **LaunchAgent**, not the system LaunchDaemon English Coach uses — no sudo,
and no chance of the two fighting over one service definition.

The server still binds **loopback only**, and that is not an oversight to fix.
`cloudflared` runs on this Mac and connects to that same loopback address, so the
tunnel is the only route in from outside and nothing on the LAN — or a café's
wifi — can reach the server at all. Binding `0.0.0.0` to "make remote access
work" would put the whole app on the local network with no gate in front of it.

| Neo's piece | where |
|---|---|
| the server, at login | `~/Library/LaunchAgents/com.chenxianwang.neo.plist` |
| the tunnel, at login | `~/Library/LaunchAgents/com.chenxianwang.neo-tunnel.plist` |
| tunnel config + credentials | `~/.cloudflared/neo/` (mode 700) |
| logs | `~/Library/Logs/neo-server.log`, `neo-tunnel.log` |

Both are `KeepAlive`, so killing either PID is how you restart it — launchd puts
it back within seconds.

```bash
pgrep -fl "Neo/serve.py"; cloudflared tunnel list | grep neo
curl -s -o /dev/null -w "%{http_code}\n" https://neo-is-learning.com/
```

### One Neo on every device

Everything he accumulates — stars, stickers, streak, scores, the word box, photo
entries, the sentence edits — is one file: **`progress.json`**, beside the
photos. `Cloud` in `js/core.js` holds it in memory and mirrors it into
localStorage; `GET /progress` and `POST /progress` are the whole API.

This used to be localStorage alone, which was right while Neo was one browser on
one Mac and quietly wrong the day he could open the app on an iPad: that iPad
started at zero stars with one photo, because the other two had only ever
existed in Chrome. Same URL, same server, different child.

Only the JPEGs stay out of it. A dozen 1024px photos would be several megabytes
of base64 in a file every page load reads, so images remain `photos/<id>.jpg` on
disk and the document holds the entry that describes one.

**Saves are additive.** The server merges rather than overwrites, so two devices
used the same afternoon both keep what they did and neither has to win:

| key | how it merges |
|---|---|
| `stars` | the higher count |
| `known`, `plays` | the higher number per word / per game |
| `days`, `stickers`, `speak`, `inbox` | union |
| `pron` | union **per word** — see below |
| `photos`, `words` | union by `id` / by `word`, merging a word's photo list |
| `sentences` | per-key for the edits and the off-switches, by id for your own |
| anything else | last write wins, which is what a setting wants |

`pron` is the one English Coach had to fix after shipping it: two devices each
send their own full score history, and whichever saves second silently drops
what the first had just logged. Neo gets the safe version from the start.

**Removing therefore has to be said out loud.** A merge can only ever add, so a
snapshot missing a photo is indistinguishable from a device that has not heard
about it yet. Deleting a photo, clearing the scores and undoing the sentence
edits all name their key in `replace`, which forces an overwrite.

**A save answers with the merged document**, and adopting that answer is how the
iPad learns about the Mac's afternoon without polling. A refresh also runs when
the tab comes back to the front. Adopting happens **in place** — `Progress.data`
and the photo list are references into that document, and a screen already drawn
keeps pointing at whatever object it was handed — and it skips any key with
unsaved changes, so the round Neo just finished is never adopted away.

Adopting announces a change **only when something actually moved**, which is not
a nicety. Every screen counts a play when it draws, counting a play saves, and
the save answers with the merged document; treating that answer as news redraws
the screen, which counts another play. The Word Report ran that loop about four
times a second for as long as the tab stayed open, to 555 recorded plays against
2–38 for every other screen. Anything that redraws has to be able to write
without being redrawn for it, so the event means *another device*, never this
one — and `Progress.load` saves the shape it invents rather than only holding
it, or the two copies stay different forever and every answer looks like news.

**It still works with no server.** The mirror in localStorage is what the app
reads when the fetch fails, and unsaved keys stay queued for the next chance. A
dropped tunnel costs a sync, not an afternoon.

**Moving in.** Each browser hands its old localStorage to the server once, then
marks itself done. Both devices doing it in either order is safe precisely
because the merge is additive: the Mac's three photos and the iPad's one all
survive and the higher star count wins. The old keys are read and then left
alone rather than deleted — they cost nothing and they are the only copy of
Neo's first year if the file is ever lost.

```bash
python3 ~/Desktop/Neo/test/progress-test.py   # 48 checks: the merge
node    ~/Desktop/Neo/test/cloud-test.js      # 41 checks: the browser half
```

Two traps, both learned from English Coach's notes and both still live here:
`cloudflared service install` has been known to write `ProgramArguments` with no
subcommand at all — a bare `cloudflared`, which prints a hint and exits, and the
tunnel goes dark for no visible reason; Neo's plist passes `tunnel run`
explicitly. And a `cloudflared` started without `--config` reads
`~/.cloudflared/config.yml`, which is **English Coach's** — Neo's plist passes its
own config path explicitly for that reason.

### The password gate

Neo had no login at all, which was fine while it only answered to this Mac. On a
public domain it holds a six-year-old's photographs and spends metered keys, so
`gate.py` puts a password in front of everything — the pages, the photos, `/tts`,
every POST route.

**The Mac itself is never asked.** The gate rests on one asymmetry: `cloudflared`
stamps `CF-Connecting-IP` on everything it forwards, so a request carrying it came
from the internet and a request from `127.0.0.1` without it came from this Mac.
That only holds because the server binds loopback — those are the only two
origins a request can have. Adding the header can make a caller *more* restricted,
never less, and the tests check each of them.

**It fails closed.** With no password set, the internet gets a page explaining how
to set one — never the app, never a photo. Turning the tunnel on before choosing a
password is exactly how one accidentally publishes pictures of a child, so that
order is made impossible rather than discouraged.

```bash
python3 ~/Desktop/Neo/serve.py --set-password
```

Prompts twice without echoing and keeps only a PBKDF2-SHA256 hash (200k
iterations, random salt) in `~/.neo_speech.json`, mode 600. The password itself is
never written anywhere and never passes through anyone else's hands. A plaintext
`"password"` field works too, if you would rather type it into the config — it is
simply worse to leave lying around, and `--set-password` removes it.

Sessions are a random 43-character token in an `HttpOnly; SameSite=Lax; Secure`
cookie, good for 30 days, kept in `~/.neo_sessions.json` (mode 600 — a token is
as good as the password). **They survive a restart**, which English Coach's notes
are the reason for: it persists its signing key "so restarting the server (or the
launchd service) doesn't invalidate every session". That matters more here than
it first looks — Neo runs under `KeepAlive`, so it restarts on its own, at times
nobody chose, and an iPad being asked for the password again on a Sunday
afternoon has no explanation a parent or a child can see. Signing out still
really revokes that device rather than merely dropping its cookie, and changing
the password ends every session.

Ten wrong guesses from one address buys a 15-minute lockout — per address, so one
attacker cannot lock *you* out — with a global cap behind it for an attacker
spread across many.

Only the app's own files are served: `index.html`, `css/`, `js/`, and photos
named `n<12 hex>.jpg`. `serve.py`, `gate.py`, `usage.json`, `deploy/`, the tests
and this README are the app's workings, not the app, and answer 404. No key is in
this folder in any case — they live in `~/.neo_speech.json`, outside it.

```bash
python3 ~/Desktop/Neo/test/gate-test.py     # 80 checks
```

Every check there is about a way the gate could be **open when it looks shut** —
that is the only interesting failure, because a gate that wrongly refuses gets
reported by the person it refused and a gate that wrongly admits gets reported by
nobody.

## How progress works

* Stars are earned for every correct answer; stickers unlock at milestones.
* A word reaches ⭐⭐⭐ ("learned") after three correct answers, and slips back
  one step when missed — so the word book reflects recall, not just exposure.
* Progress lives in `progress.json` on this Mac — no account, nothing sent
  anywhere, and the same numbers on every device that reaches it. See
  [One Neo on every device](#one-neo-on-every-device). Two exceptions, both on a
  button press: a Photo Words photo goes to a vision model (and is then kept on
  this disk under `photos/`), and a Say It! recording goes to Azure to be scored.
  The recording is deleted as soon as it has been scored; only the number is
  kept.

## The diary

Neo is six. He speaks Chinese all day and can write only some of it, so a diary
that insisted on characters is a diary he would never keep. What he can *always*
do is spell it in pinyin — that is what school teaches first — and the whole
module is built around that one fact. He types

```
今天我 he ba ba qu 公园 wan, wo kan dao yi zhi hen da de gou
```

and gets back his own afternoon in three forms: the Chinese characters he meant,
the same thing in English he could say out loud, and four or five English words
worth keeping.

The box takes whichever he has — pinyin, the characters he does know, the two
mixed in one sentence, a word of English — and the four 帮我开头 chips insert the
characters they show rather than the pinyin for them. Constraining it to pinyin
would be its own small insult: he is learning to write, and the parts he has
already learnt should be worth using.

Pinyin without tones is genuinely ambiguous — `shi` alone is dozens of characters
— so nothing short of a language model can turn a line of it back into what a
child meant. A mixture is harder still, and also easier: the characters he did
write are the context that disambiguates the pinyin around them, which the
prompt says out loud. That ambiguity is the only reason this leaves the machine at all,
and it is why the English comes back in the same breath: he has already said
something about his own day, and the app's one job is to give it back to him in
English.

    POST /diary/read   { "text": "jin tian wo ..." }
                    -> { "zh": "今天我…", "en": "Today I …", "title": "去公园",
                         "emoji": "🛝", "scene": "Outside", "items": [...] }

Same key as Photo Words, same `ask_model()` funnel, same `clean_items()` on the
way out — a diary word and a photo word are indistinguishable once they are in
the word box, which is the point.

Three things about it are worth knowing before changing anything:

- **What he typed is never touched.** `py` holds it exactly, and every card
  shows it under 你写的. The Chinese is a *reading* of his sentence, not a
  replacement for it, and the prompt says so at length: fix the spelling and the
  punctuation, add nothing, and leave out anything unreadable rather than
  inventing it.

- **An entry is saved before it is understood.** The model call can fail — no
  key, no internet, an answer that came back damaged — and a child's diary must
  not disappear because a network request did. A failed entry is stored with its
  pinyin alone and carries a **Try again** for as long as it needs one. This is
  the path most worth keeping working; it is also the one you will hit first,
  because the call takes about ten seconds.

- **The words go where all his other words go.** `PhotoStore.addWords(items,
  null, scene, 'diary')` — the fourth argument is the only new thing. `hand` on
  a word means "nothing behind it" (a bare string typed into the report, ✏️ for
  a picture), so a diary word is `hand: false` with a real emoji and a real
  meaning, and it plays in Listen & Pick and Memory Match like a photo word.
  The Word Report badges it 📔.

The entry list is **sorted on the entry's own timestamp**, never read in stored
order. `_by_id` on the server keeps whatever order it already had and appends
new entries to the end, so "the order it was saved in" stops meaning
"newest first" the moment an entry has been round-tripped — and two devices only
interleave correctly if the time decides.

There is a 🎙️ **说给我听** button beside the box that dictates in `zh-CN` through
the browser's own recogniser. It is a side door, not the point: it returns
characters rather than pinyin (which the reader already expects to see mixed in),
and it hides itself where the browser has no recogniser rather than offering a
button that does nothing.

## Photo Words

A port of English Coach's *Describe a photo* (with *Surrounding vocabulary*
folded into the Word Report). The loop is identical: photograph what is around
you, let a vision model name it in English, then come back later and describe
the same photo from memory.

    📷 New photo   pick a photo → "✨ Find the words!" → three simple sentences
                   and 5–10 words with Chinese and an emoji → 💾 Keep it
    🗣️ Tell me!    open a kept photo, say what you see (mic or typing), and
                   get back both a word count and a pronunciation score
    🗂 My photos   the album; deleting a photo keeps its words

**The scoring is the one thing that had to change.** English Coach aligns your
recall against the model's prose and marks it out of 100. That is right for an
adult shadowing a paragraph and wrong for a six-year-old: a child who looks at a
photo of a bus and says *"I see a big red bus!"* has done the exercise perfectly
and would score about fifteen. So the headline here is **how many of the photo's
own words he reached for**, paid in stars — one for speaking at all, one for a
whole sentence, up to three for the words. The word-by-word alignment still
runs, but only to fill in *"next time try saying: …"*.

Words go straight into the **Word Report**, which is where the Surrounding
vocabulary panel ended up: flashcards, hand-added words, and a count of what he
knows against the same three-correct-answers rule the rest of Neo uses. As in
English Coach, deleting a photo never deletes the English it taught — the word
store is a separate list that only remembers which photos a word came from.

(There was briefly a separate *My Word Box* page. It listed the same words as
the Word Report, one scroll away from it, so it is gone and its flashcards and
add-a-word moved into the report.)

### The picture helper

The vision call reuses **English Coach's own key**, so there is nothing new to
set up: `serve.py` reads `KIMI_API_KEY` / `ANTHROPIC_API_KEY` from the
environment, and falls back to `~/.english_coach.json`. Kimi first, as in
English Coach. The key never reaches the browser — `/photo/ready` answers with a
bare yes/no, and the card explains what to do when the answer is no.

| Route | Does |
|---|---|
| `GET /photo/ready` | Is a vision model reachable? |
| `POST /photo/analyze` | Photo in, description and word list out |
| `POST /photo/save` | Keep the image under `photos/` |
| `POST /photo/delete` | Remove one image |
| `POST /photo/compare` | What Neo said vs what the model described |
| `GET /practice/ready` | Is pronunciation scoring available? |
| `POST /practice` | Score one spoken word |
| `POST /practice/sentence` | Score a whole spoken sentence, with its duration |

What leaves the machine: the photo itself, downscaled to 1024px in the browser
first, once per **✨ Find the words!** press. Nothing else — the recall check is
`difflib` running locally. Images stay in `photos/`, one JPEG per id; the
description, the words and the scores go in `progress.json` beside them, which is
what puts the same photos on the iPad.

Photos are only ever written under `photos/` with a server-generated id, and
`/photo/delete` refuses anything that is not one of those ids — a path from the
browser is never turned into a filename.

### Photos described in a chat session

A photo does not have to go through the camera page. Pasting one into Claude Code
and invoking the **`neo-photo-vocab`** skill does the same job with the model in
the conversation as the vision step — same prompt, same JSON, same store, no Kimi
credits — and it can be told what to aim at ("only the animals", "he knows all the
colours already"), which the camera page has no way to express.

The awkward part is where it lands. Neo's store is a plain file now, so a script
*could* write it — but it would be writing past the validation the inbox reader
does, and racing the lock that serialises saves, to reach the same place by a
worse road. (Before the move it could not be written at all, which is why the
inbox exists in the first place.) So the skill writes the image to
`photos/<id>.jpg` and the entry to `photos/inbox/<id>.json`, and the page
collects it on its next load:

| | |
|---|---|
| `GET /photo/inbox` | entries waiting to be collected |
| `PhotoStore.syncInbox()` | folds them in once, at load, then remembers the id |

**Remembering the id is the whole trick.** The drop file stays on disk after
collection, so without a memory of what has already been taken, a photo Neo
deletes comes back on the next reload — and a photo that will not stay deleted is
worse than one that never arrived. Ids are remembered whether the photo was kept
or thrown away, so the question the inbox asks is "have I seen this?", not "is
this still here?". `/photo/delete` removes the drop file along with the image, and
the words it taught stay in the Word Report either way.

`read_inbox()` rebuilds every field rather than trusting the file: this is the one
path into the page's store that did not come from the page. A malformed drop is
skipped, never fatal — one bad file must not stop the good ones arriving, which is
what the tests spend most of their time on.

```bash
python3 ~/Desktop/Neo/test/photo-test.py          # 65 checks, no network
python3 ~/Desktop/Neo/test/photo-test.py --live some.jpg   # one real call
```

`--live` is opt-in because it costs a fraction of a cent and needs the internet;
it checks the model actually came back with short sentences, 5–12 words, a
Chinese gloss for each, and a scene from the fixed list.

## Pronunciation scoring and the Word Report

Tap 🎙️ in **Say It!** and the word is recorded, sent to Azure's pronunciation
assessment, and graded out of 100 — how *well* it was said, not merely whether
it was recognised. Every attempt is kept, which is what the Word Report reads.

**The scorer is English Coach's, called directly.** `serve.py` imports
`english_coach` from `~/Desktop/English Coach` and calls its
`azure_pronunciation()` — the same function behind *Practice single word*, with
the same single-word settings:

```python
english_coach().azure_pronunciation(tmp, word, enable_prosody=False,
                                    enable_miscue=False, locale="en-US",
                                    usage_kind="practice")
```

Both flags are off for the reasons that function's own docstring gives: a lone
word has no rhythm, so prosody only drags the number down, and miscue penalises
a homophone for a spelling the recogniser picked itself. What is left is
phoneme accuracy. Because it is the same call, a score here and a score in
English Coach mean the same thing.

### Neo's own speech resource

The code is English Coach's; the **Azure account is not**. Neo scores against
its own Speech resource, `NeoIsLearning` (East US), so a six-year-old practising
*apple* forty times cannot eat into the adult app's quota, and either one can be
rotated or moved without touching the other.

| looked up in this order | holds |
|---|---|
| `~/.neo_speech.json` | Neo's Azure key and region (mode `600`) |
| the environment | `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` |
| `~/.english_coach.json` | everything Neo has no copy of — the vision key still comes from here |

**Neo's file outranks the environment**, which is the reverse of the usual order
and is the point of the whole arrangement. `score_word()` exports
`AZURE_SPEECH_KEY` into the process before calling English Coach's code, and a
shell with one already exported would otherwise keep winning — the swap would
silently go on billing and scoring against the old resource, return a perfectly
good number, and leave nothing at all to notice. Six checks in `pron-test.py`
pin that order down, including that this Mac's Neo key is not English Coach's.

Nothing else changes: the key is never sent to the browser (`/practice/ready`
answers a bare yes/no), and `usage_kind="practice"` still tags each call for
English Coach's usage accounting rather than running up a bill nothing counts.

### The free-tier meters

F0 gives **five audio hours a month** for scoring, and **half a million
characters** for the neural voice — two allowances, two meters, because hours of
audio and characters of text are different units and one bar cannot honestly show
both. The character tally is deliberately kept out of `log_usage()`: that meter
counts audio hours sent for assessment, and folding a different unit into it
would corrupt a number the card presents as real.

The voice's line in the card is one quiet row rather than a second bar, since it
is the tier that is working rather than the one to keep an eye on — and it names
what is *actually* speaking, not what is configured. Reporting "Ava" while `say`
does the talking would be worse than reporting nothing.

`log_tts_chars()` counts only text that was really sent. A replay off the cache
cost nothing and must not show up as spending, or the meter would climb all
afternoon while no request left the machine.

The audio-hours meter, in detail. F0 gives five hours, reset on the 1st. Running out of it looks
exactly like a broken microphone from where a six-year-old is sitting — 🎙️ stops
giving scores and nothing says why — so the Home page carries a card showing how
much is left, green until 70%, amber, then red with what to expect.

**It is Neo's own tally, not a reading from Azure, and the card says so.** It has
to be: the speech key can score audio and nothing else. Reading a resource's
metrics needs subscription credentials this app does not have and should not be
given. The number is therefore right for exactly as long as Neo is the only thing
using this resource — which is the reason it has one of its own.

`log_usage()` runs after `azure_pronunciation()` returns, so a recording that
never reached Azure is not counted, and the tally errs low rather than inventing
usage out of errors. It writes `usage.json` beside `serve.py`, one entry per
month, keeping fourteen.

```
GET /practice/usage   →  {used, left, limit, pct, calls, resets, days, months[]}
```

Two things this needed guarding against, both found by the tests rather than by
reasoning about it:

- **NaN.** `float('nan') <= 0` is false, so an obvious `if secs <= 0: return`
  waves it straight through, and one NaN added to the running total makes every
  later reading NaN — permanently, until the file is deleted by hand. The guard
  is written `if not secs > 0` for that reason.
- **The tests themselves.** Every scored recording goes into the ledger,
  including the stubbed ones, so a plain test run was quietly spending seconds of
  the real monthly allowance and leaving them on the Home card. `pron-test.py`
  now redirects `USAGE_FILE` for its whole run.

Copying that function into Neo was the obvious alternative and the wrong one:
it carries a lot of hard-won detail (metrics Azure silently omits, exceptions
the SDK swallows on its own thread, refusals that must never be blamed on the
microphone) and two copies would drift apart the first time either was fixed.

If English Coach is not on the machine, or the Azure library or key is missing,
`/practice/ready` says so and **Say It! falls back to the browser's own
recogniser** — the yes/no check it used before. The game never goes dead.

### What a six-year-old is shown

English Coach prints 73/100 and a phoneme breakdown. Neo shows the number, but
leads with ⭐ and one sentence saying what to do next, because a child cannot
act on either of the other two. The bands:

| Score | | |
|---|---|---|
| 90+ | ⭐⭐⭐⭐⭐ | "Perfect! That sounded great!" |
| 80–89 | ⭐⭐⭐⭐ | "Very good!" |
| 65–79 | ⭐⭐⭐ | "Good try! Listen and say it again." |
| below | ⭐⭐ / ⭐ | "Nearly! Listen to me, then try again." |

Recording is **tap to start, tap ■ to stop, and nothing else ends it.** It used
to stop itself after 3.2 seconds — on the theory that a six-year-old would not
reliably tap stop — and that was wrong in the way that matters: it cut people
off mid-sentence. Being interrupted is far worse than a recording that runs a
second long. A two-minute ceiling exists only so a forgotten recording cannot
run until the tab is closed; it is not a turn timer.

### Scoring a whole sentence

**Photo Words → Tell me!** scores the sentence too. One tap starts *two*
captures: the browser's recogniser for the words, and `MediaRecorder` for the
audio. Both stop on the second tap. The check then asks two questions and
answers them separately — *what* he named (locally, against the photo's word
list) and *how well he said it* (Azure) — because blending them into one number
would mean neither.

Azure needs a script to grade against, and there is no honest one here: the
child is describing a photo in his own words, so the model's description is the
wrong reference — he never agreed to say those words, and completeness would
mark him down for a sentence he was not reading. **Unscripted assessment
(`reference_text=""`) was the obvious alternative and does not work** through
this SDK path: it comes back with no words, no scores, and no fault to explain
itself. Verified against a real recording, not assumed. So the reference is what
he actually said, transcribed while he said it.

Prosody and fluency are **on** here, unlike the single-word drill: a sentence
does have rhythm, and how it flows is most of what makes it sound right. The
per-word accuracies Azure returns are also folded back into each word's own
history — speaking a sentence is practice for every word in it — and the weakest
words become a "say these again" row of tappable buttons.

The recogniser runs with `continuous` and `interimResults` on, and restarts
itself if Chrome ends the session: a six-year-old leaves long pauses mid-
sentence, and the browser deciding he has finished is exactly the interruption
this was meant to remove.

### The Word Report

Three headline numbers — **words met so far**, **from Neo's own world**, and
**words said well** (by default, the last 3 attempts all ≥ 80). The middle one is the only
one that grows on its own: the built-in list is a fixed 344 words, so everything a photo turns up, or he adds by hand, is the vocabulary
actually being built. Those rows carry a 📸 (or ✏️) and a green edge, sort
newest-first by default, and have their own filter chip — without that, the nine
words a new photo just produced sit at position 172 of 180, which is nowhere.

Recall and pronunciation are separate numbers on purpose: knowing a word and
being able to say it are different skills that move at different speeds.

A **Speaking** panel above the word list totals what no other number here can:
time actually spent talking, sentences said, average and best score, and the
last few sentences with their length and score. The seconds come from the
decoded audio rather than the browser's stopwatch — what the report calls "time
spent speaking" should be the length of the sound, not how long a button was
held.

**The rule behind "said well" is written on the page and editable**: *last N
tries all scored X or better*, N from the eight offered values, X from 50 to 95.
Neither number is a fact about English — a child starting out needs a bar he can
actually clear or the report shows a permanent zero, and one who has cleared it
needs the bar raised or the report stops telling him anything. Changing either
only re-reads the history already saved: nothing is rescored, no attempt is
discarded, and a word that drops out of "said well" comes straight back when the
bar comes down. The pair is stored in `data.goal` and reached through
`Progress.SAYS_WELL_N` / `SAYS_WELL_MIN` getters, so the six other places that
read the rule — the trend goal line, the score colours, the chime on a good take
— follow it without knowing it moved. Off-menu values snap to the nearest
offered one, so the dropdown can never disagree with the rule being applied.

**♻️ Reset scores** clears pronunciation history, and deliberately nothing else.
The panel says what would go and how much of it before offering a button, and
splits word scores from speaking so one can be cleared without the other. Stars,
stickers, the words themselves, Neo's photos and the day streak all survive —
"my scores are a mess, let me start again" must never cost him the vocabulary he
collected. `resetScores()` touches `data.pron` and `data.speak` only; the photo
words live in a store `core.js` does not even know the key of, which is asserted
in the tests.

The report also carries the flashcards and add-a-word that used to be *My Word
Box*: the flashcard deck drills whatever the filters are currently showing, with
🎙️ on the card, so "needs work + hide the good ones + flashcards" is a practice
session over exactly the words that need one.

Below that, one row per word with a sparkline of its last 14 attempts against
the goal line, latest, best, and attempt count — English Coach's `curve()`,
ported. Tap a row to open the full history; tap 🎙️ on any row to practise that
word without leaving the page. Words that have been practised sort first, so
the report is not 160 blank rows deep.

The word list is the union of the built-in topics, anything Photo Words turned
up, and anything ever recorded — a word must not drop out of the report because
it left one of those lists, which is a bug English Coach had and fixed.

One trap worth naming, since it cost a release: `photos.js` declares
`PhotoStore` with `const`, and **a top-level `const` never becomes a property of
`window`**. Guarding the read with `if (window.PhotoStore)` was therefore always
false, and every word Neo's photos had produced was silently skipped — the
report looked like a fixed built-in list that could not grow, with no error
anywhere. It reads `typeof PhotoStore !== 'undefined'` now.

```bash
python3 ~/Desktop/Neo/test/pron-test.py          # 84 checks, no Azure call
python3 ~/Desktop/Neo/test/pron-test.py --live   # 3 more, one real call
node    ~/Desktop/Neo/test/goal-test.js          # 30 checks: the rule, and the reset
```

`goal-test.js` covers the editable "said well" rule and `resetScores()`, mostly
by asserting what a reset must *not* take: stars, learned words, stickers and
the day streak all have their own check, because a blast radius that is one line
too wide only shows up after it has already happened to someone.

`--live` synthesises a word with `say`, converts it with `ffmpeg` and scores it
for real: a clearly spoken word must come back near 100, and the same audio
labelled as a different word must not be scored well.

## Adding your own content

All content lives in `js/data.js` and the app rebuilds itself from it:

* `TOPICS` — word lists. Each word is `{ w: 'cat', zh: '猫', e: '🐱' }`.
  Add a word and it immediately appears in the flashcards, quizzes, spelling,
  matching and word book.
* `LETTERS` — the A–Z page.
* `SENTENCES` — Sentence Train items.
* `STORIES` — one entry per book, one page per line.

### The K1–K9 course · `js/klevels.js`

**Word Ladder** is the one part of the app that teaches a fixed list in order,
and the only one meant to still be useful when Neo is twelve. Nine levels, one
per year of 九年义务教育: K1 is 一年级 and K9 is 初三, 1805 words in all.

The list follows the 英语课程标准 in scope, ordering and size, but it is a
reconstruction rather than a copy of the official 附录词汇表. Replacing it with
the real appendix means swapping the `words` arrays and nothing else — every
other file reaches this one through `KLEVELS` alone.

Three things about it differ from `data.js`, on purpose:

* **Words are handed out eight at a time.** A level is two hundred words and
  nobody sits down to learn two hundred words; a *unit* is what gets finished,
  and it is the same size as a round of Listen & Pick.
* **The question is Chinese, not a picture.** Two thirds of the ladder has no
  emoji and never will — `nevertheless` has no picture, and inventing one would
  teach the wrong thing. So a unit's quiz asks English→中文 and 中文→English in
  alternation, which works for every word rather than only the drawable third.
* **Emoji are not unique here, and cannot be.** There are 1805 words and nowhere
  near that many distinct pictures. This is exactly why the ladder is kept out
  of `ALL_WORDS`: the built-in 344 go on guaranteeing one emoji each, while a
  ladder word whose emoji is taken simply plays in the games that do not need a
  picture. Pictures thin out as the ladder climbs — K1 can show 104, K9 none —
  so the level chip is hidden in Listen & Pick and Memory Match when the year
  cannot fill a round.

Mastery is **not** stored here. A right answer is `Progress.sawWord`, the same
counter Word World and the word book read, so learning `cat` in K1 and learning
it in Word World are one fact about Neo stored once — which is why a level shows
words already known the first time it is opened. All `KStore` keeps is which
level he is on and how many units of each are behind him.

Checked by `node test/k-test.js`: no word on two rungs, no level smaller than
the one before it, and every word able to find three same-level distractors that
do not share its meaning — `hence` and `thus` are both 因此, and offering them
against each other is a question with two right answers.

## Notes

* **Say It!** needs microphone permission. With scoring available it records
  with `MediaRecorder`, which any modern browser has; without it, the fallback
  check needs Chrome. The microphone in **Photo Words → Tell me!** is Chrome-only
  either way, but that panel also accepts typing.
* Voices come from macOS. System Settings → Accessibility → Spoken Content →
  System Voice lets you install nicer English voices (Samantha and Ava are good);
  the app prefers those automatically and skips the joke voices macOS also
  reports as "English" (Bad News, Bubbles, Zarvox…).
* Port 5175. If it is ever busy: `python3 -m http.server 5176 --bind 127.0.0.1`.

## How the voice works

Words are **synthesised on the server** and sent to the page as ordinary audio:

    GET /tts?text=apple&r=150   ->  audio/mpeg  (Azure), or audio/wav (`say`)

The page plays whatever comes back with a plain `<audio>` element and never asks
which tier produced it. This replaced the browser's Web Speech API, which on this
machine accepted every utterance, reported `speaking: true`, and then made no
sound at all — with no error to catch. Server audio also plays in a background
tab, which Web Speech refuses to do. English Coach arrived at the same design for
the same reason.

### The three tiers

Each falls through to the next, and none of the falls is fatal — a word card that
makes no sound is, to a six-year-old, a broken card.

| tier | what it is | when |
|---|---|---|
| **Azure neural voice** | English Coach's `azure_tts()`, borrowed the same way its scorer is | a voice is configured, English Coach is on the Mac, and there is a key |
| **macOS `say`** | `serve.py` shells out with an argument list, never a shell string | anything above is missing or Azure refuses |
| **Web Speech** | the browser's own engine | `/tts` answers 404 or is unreachable |

`say` is a *concatenative* synthesizer — recorded fragments of a real voice,
stitched back together. It is free and it never fails, and it is weakest at
exactly the thing Neo is practising: word-final stops get clipped or swallowed,
so the model voice under-articulates the /p/ in *cup* that 🎙️ then marks him
down for a moment later. The neural voice does not.

The neural tier is English Coach's implementation, not a copy of it — the same
reasoning as the scorer. `azure_tts()` carries the account rotation, the
stand-down after a refusal, the SSML, and the on-disk cache, and a second copy
here would only have somewhere to drift.

### Choosing a voice

Neo has no settings panel — it is an app for a six-year-old, and every control on
the screen is one more thing between him and the word. So it is one line in
`~/.neo_speech.json`:

```json
{"tts_voice": "en-GB-SoniaNeural"}
```

| value | means |
|---|---|
| *absent* | the default, `en-US-AvaMultilingualNeural` — warm and unhurried, which is what a child copying a word out loud needs |
| one of English Coach's `TTS_VOICES` | that voice |
| `""` or `"say"` | macOS `say`: free, no Azure call |
| anything else | the default, and a line in the log — a typo must not leave a card silent |

To hear one before committing to it, put it in the address bar; `v` is never sent
by the app itself:

    http://127.0.0.1:5175/tts?v=en-GB-SoniaNeural&text=cup
    http://127.0.0.1:5175/tts?v=say&text=cup

The startup banner says which tier is actually speaking, and *why* if the neural
one is off:

    Speech: Azure neural voice, en-US-AvaMultilingualNeural (cached in voice/)
    Speech: macOS `say` -- no Azure key, so the neural voice is off

### What it costs

Almost nothing, because of the cache. Synthesis is billed **per character**, and
Neo taps the same ~170 words over and over — so only the first play of a word
ever costs anything, and his whole word list is about a thousand characters
against a free-tier allowance of half a million a month.

Azure's audio is kept in `voice/TTSCache`, under the project and **not** in
`/tmp` like the `say` cache. `say` is free, so losing its cache on a reboot costs
a quarter-second; every file Azure produced was paid for, and clearing those
would quietly send the same bill round again. `voice/` is gitignored — it is a
recording of one child's word list, not part of the program.

The rate mapping is English Coach's: the page sends words per minute, which is
what `say` takes, and SSML wants a percentage off the voice's own pace. 175 is
the neutral the page multiplies against, so Neo's usual `0.85` arrives as 149 and
leaves as −15% — slow on purpose, because the whole point is that he says it back.

```bash
python3 ~/Desktop/Neo/test/tts-test.py   # real audio, cached, safe, either tier
```

The checks are written against the *contract* rather than one tier — something
playable comes back, the same request twice gives the same bytes, a slower rate
gives longer audio, a hostile string is only ever spoken — because which tier
answers depends on the machine. Where the neural voice is configured, a few more
run: the audio is MP3, it is kept under the project, and a replay off the cache
is not counted as spending.

## Why the fallback code looks paranoid

Browser speech fails *silently*: `speechSynthesis.cancel()` is asynchronous
inside Chrome, so calling `speak()` in the same tick lets the pending cancel
swallow the new utterance — no start, no end, no error event. To a child that
just looks like a broken card, and the queue can stay wedged so every later tap
is silent too.

`Voice` in `js/core.js` therefore always yields before speaking, watches for an
utterance that never starts, keeps a reference to the live utterance so it
cannot be garbage collected mid-sentence, and refuses to queue anything before
the page's first tap (Chrome blocks speech without user activation).

Two things that watchdog must **not** do, both learned the hard way:

* **Never retry on a timer alone.** A macOS voice loading for the first time can
  take well over a second to start. Cancelling and retrying on a fixed deadline
  destroys speech that was about to be heard, and every retry restarts the same
  slow load — the result is not a glitch but permanent silence. A genuinely
  swallowed utterance leaves the engine completely idle, so a retry only happens
  when `speaking` and `pending` are both false.
* **Never queue into a hidden tab.** Chrome will not start speech in a
  background tab; the utterance sits there reporting `speaking: true` and fires
  no events at all. Neo skips speaking while `document.hidden` and clears the
  queue on the way out, rather than leaving a stuck one behind.

And one property to leave alone entirely:

* **Never set `pitch`.** Several macOS system voices produce no audio at all
  once pitch is shifted off the default — silently, with no error event and no
  `start`. A slightly brighter voice is not worth a silent app, so `pitch` is
  only ever set when a caller explicitly asks for one, and nothing in Neo does.
  `test/voice-test.js` fails if that changes.

Two suites cover these, both plain `node`, no dependencies:

```bash
node ~/Desktop/Neo/test/voice-test.js        # recovers from swallowed utterances
node ~/Desktop/Neo/test/slow-start-test.js   # leaves slow-starting speech alone
```

Set `SWALLOW` / `START_DELAY` to vary the simulated engine, e.g.
`START_DELAY=3000 node test/slow-start-test.js`.

## When it is silent anyway

Speech can fail for reasons no code can see — muted tab, wrong output device,
a stalled system speech service. **My Stars → Sound check** speaks two words and
reports what the browser actually did with each:

1. **"hello"** straight through the browser's speech engine.
2. **"apple"** through `Voice.say()` — the exact path a card tap uses.

Splitting them is the point. If the first speaks and the second does not, the
fault is in Neo and not in the Mac, which is precisely the case that is
otherwise impossible to tell apart by ear. The check also reports whether a
voice was found, whether the tab was in front, and how long speech took to
start, then ends with a plain-language verdict.

If **both** tests fail, the browser itself is the problem, and `speech-test.html`
settles it — one button, no Neo code at all:

    http://127.0.0.1:5175/speech-test.html

Open it in Chrome; if that is silent, open the same URL in Safari. To confirm
macOS speech is healthy independently of any browser:

```bash
say -v Samantha -o /tmp/t.aiff "hello" && afinfo /tmp/t.aiff | grep duration
```

A Chrome that accepts utterances and never speaks them needs a full quit (⌘Q —
closing the window is not enough), not a reload.

## Adding content

Everything Neo can learn is in `js/data.js` — 23 topics, 344 words, 26 letters
with three example words each, 50 sentences, 9 stories. The K1–K9 course is a
separate file, `js/klevels.js`, and plays by different rules — see below.
Adding to `data.js`
is a one-line change, and there are exactly two ways to get that line wrong.
Both are silent, which is why a test file exists for a data file:

- **A word that already exists somewhere else.** `ALL_WORDS` is flat and
  `WORD_BY_KEY` keeps the last one, so it appears twice in Word World.
- **An emoji that is already taken.** `picturePool()` drops the later word, and
  it simply never appears in Listen & Pick or Memory Match again. Nothing looks
  broken. This is the one that costs a minute per new word, and it is worth it —
  see the round-he-cannot-win problem above.

`data-test.js` also holds the shape each screen needs: a sentence of 3–9 words
with no punctuation (one word per wagon, and a comma would need a wagon of its
own), a topic of at least six words (Listen & Pick wants four distinct pictures
and Memory Match three pairs, so a thinner topic opens onto an apology), and a
letter whose extra examples actually start with that letter. X is the exception
and ends with it instead — almost no word a six-year-old knows starts with X.

**Letter Land shows three words per letter**, not one. A child who only ever
hears "B is for ball" learns the ball, not the b.

**The topic row scrolls sideways rather than wrapping.** At 23 topics a wrapping
row is four lines on a Mac and six on an iPad, and it pushes the card — the game
itself — off the bottom of the screen. The chosen chip is scrolled into view
when the row is built, or coming back to a game would look like it had
forgotten the choice.

```bash
node ~/Desktop/Neo/test/data-test.js     # 26 checks
```

## Files

```
index.html        page shell
css/styles.css    the whole look
js/data.js        ALL content — edit this to add words/stories
js/core.js        voice, sound effects, confetti, the saved document
js/games.js       the ten built-in activities
js/pron.js        pronunciation scoring and the Word Report
js/photos.js      Photo Words (and the word store the report reads)
js/diary.js       My Diary — pinyin in, 中文 + English + words out
js/klevels.js     the K1–K9 word list, 1805 words by school year
js/klearn.js      Word Ladder — the course, eight words at a time
js/app.js         home screen and router
serve.py          local server: static files, /tts, /photo/*, /diary/read,
                  /practice, /progress
start.sh          local launcher
progress.json     everything Neo has done — the file that replaced localStorage
photos/           kept photos, one .jpg per id (created on first save)
voice/            the neural voice's audio cache, and which Azure account is
                  sitting out (created on the first word it speaks)
speech-test.html  standalone browser-speech test, no Neo code
test/             631 checks: the server, the gate, the pools, the content, the sync
```
