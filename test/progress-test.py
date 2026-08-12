#!/usr/bin/env python3
"""Checks the progress document that replaced localStorage.

Neo's data used to belong to one browser on one device, which stopped being an
implementation detail the day he could open the app on an iPad: it started at
zero stars with one photo, because the other two had only ever existed in
Chrome on the Mac.

The whole risk of moving it to a file is the *merge*. Two devices each send
their own snapshot of the same afternoon, and the naive answer -- take the
newer one -- silently throws away whatever the other one did. English Coach
shipped that bug and had to fix it after the fact; these checks are the reason
Neo does not get to repeat it. Everything here is one shape of the same
question: after both devices have saved, is anything gone that should not be?

    python3 test/progress-test.py
"""

import io
import os
import sys
import json
import shutil
import tempfile
import contextlib

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

with contextlib.redirect_stdout(io.StringIO()):
    import serve                                        # noqa: E402

# Never the real one. A test that logs Neo's actual progress away would be a
# far worse bug than anything it could catch.
TMP = tempfile.mkdtemp(prefix="neo-progress-test-")
serve.PROGRESS_PATH = os.path.join(TMP, "progress.json")

PASS = FAIL = 0


def check(name, ok, detail=""):
    global PASS, FAIL
    if ok:
        PASS += 1
    else:
        FAIL += 1
    print(("  PASS  " if ok else "  FAIL  ") + name + ("   -> %s" % detail if detail else ""))


def clear():
    try:
        os.remove(serve.PROGRESS_PATH)
    except FileNotFoundError:
        pass


def save(state, replace=()):
    code, body = serve.save_progress(state, replace)
    return code, body.get("state", {})


def on_disk():
    return serve.read_progress()


# ---------------------------------------------------------------- empty start
clear()
check("nothing saved yet reads as an empty document", serve.read_progress() == {})

code, st = save({"stars": 4})
check("the first save is accepted", code == 200, code)
check("and it comes back with what was saved", st.get("stars") == 4)
check("a revision number is stamped on it", st.get("rev") == 1, st.get("rev"))
check("and it really is on disk", on_disk().get("stars") == 4)

code, st = save({"name": "Neo"})
check("the revision goes up with every save", st.get("rev") == 2, st.get("rev"))
check("and a save about one key leaves the others alone", st.get("stars") == 4)

# ---------------------------------------------------------------- two devices
# The case the whole file exists for: each device sends a full snapshot of what
# it believes, minutes apart, neither knowing about the other.
clear()
save({"stars": 40, "photos": [{"id": "n1", "desc": "a bus"}, {"id": "n2", "desc": "a pool"}],
      "known": {"bus": 3, "pool": 1}, "days": ["2026-08-01", "2026-08-02"],
      "pron": {"bus": [{"d": "2026-08-01", "s": 70}]}, "stickers": ["first-star"]})
code, both = save({"stars": 12, "photos": [{"id": "n3", "desc": "a cat"}],
                   "known": {"cat": 2, "pool": 3}, "days": ["2026-08-02", "2026-08-11"],
                   "pron": {"bus": [{"d": "2026-08-11", "s": 88}]}, "stickers": ["ten-stars"]})

check("the iPad's save does not cost the Mac its photos",
      sorted(p["id"] for p in both["photos"]) == ["n1", "n2", "n3"],
      [p["id"] for p in both["photos"]])
check("stars take the higher count rather than the newer one",
      both["stars"] == 40, both["stars"])
check("a word known better on one device keeps the better number",
      both["known"]["pool"] == 3, both["known"])
check("and a word only one device ever saw survives",
      both["known"].get("bus") == 3 and both["known"].get("cat") == 2, both["known"])
check("days are unioned, not replaced",
      sorted(both["days"]) == ["2026-08-01", "2026-08-02", "2026-08-11"], both["days"])
check("a day both devices had is not counted twice",
      both["days"].count("2026-08-02") == 1, both["days"])
check("stickers earned on either device are all kept",
      sorted(both["stickers"]) == ["first-star", "ten-stars"], both["stickers"])
check("both recordings of the same word survive -- the bug English Coach shipped",
      len(both["pron"]["bus"]) == 2, both["pron"]["bus"])
check("and they are the right two",
      sorted(t["s"] for t in both["pron"]["bus"]) == [70, 88], both["pron"]["bus"])

# ---------------------------------------------------------------- word box
clear()
save({"words": [{"word": "pool", "zh": "游泳池", "emoji": "🏊", "pids": ["n1"]}]})
code, st = save({"words": [{"word": "pool", "zh": "游泳池", "emoji": "🏊", "pids": ["n7"]},
                           {"word": "flag", "zh": "旗子", "emoji": "🚩", "pids": ["n7"]}]})
check("the word box unions by word, not by whole list",
      sorted(w["word"] for w in st["words"]) == ["flag", "pool"],
      [w["word"] for w in st["words"]])
check("a word photographed twice remembers both photos",
      sorted(w for w in st["words"] if w["word"] == "pool" for w in w["pids"]) == ["n1", "n7"],
      st["words"])

# ---------------------------------------------------------------- deleting
# Merging can only ever add, so removing has to be said out loud.
clear()
save({"photos": [{"id": "n1"}, {"id": "n2"}]})
code, st = save({"photos": [{"id": "n1"}]})
check("a plain save cannot delete a photo -- it would look like a stale snapshot",
      len(st["photos"]) == 2, st["photos"])
code, st = save({"photos": [{"id": "n1"}]}, replace=["photos"])
check("naming the key in `replace` does delete it",
      [p["id"] for p in st["photos"]] == ["n1"], st["photos"])

clear()
save({"stars": 30, "pron": {"bus": [{"d": "2026-08-01", "s": 70}]},
      "speak": [{"d": "2026-08-01", "sec": 4}]})
code, st = save({"stars": 30, "pron": {}, "speak": []}, replace=["pron", "speak"])
check("clearing the scores clears them", st["pron"] == {} and st["speak"] == [])
check("and does not touch the stars, which were not named",
      st["stars"] == 30, st["stars"])

# A reset on one device must not be undone by the other still holding the old
# numbers -- but it also must not be able to reach across and delete what the
# other device did afterwards. Replace is per key and per save, by design.
code, st = save({"stars": 2})
check("a device that scores again after a reset simply adds to it",
      st["stars"] == 30, st["stars"])

# ---------------------------------------------------------------- sentences
clear()
save({"sentences": {"edit": {"i like apples": {"s": "I like bananas"}}, "off": {}, "own": []}})
code, st = save({"sentences": {"edit": {"the sun is hot": {"e": "🔥"}}, "off": {"i love my mom": 1},
                               "own": [{"id": "own:1", "s": "Neo has a red bike"}]}})
s = st["sentences"]
check("an edit made on each device survives",
      set(s["edit"]) == {"i like apples", "the sun is hot"}, list(s["edit"]))
check("a sentence switched off on one device stays off", s["off"] == {"i love my mom": 1})
check("a sentence typed on one device is there", len(s["own"]) == 1, s["own"])
code, st = save({"sentences": {"edit": {}, "off": {}, "own": []}}, replace=["sentences"])
check("undoing all the changes really undoes them",
      st["sentences"] == {"edit": {}, "off": {}, "own": []}, st["sentences"])

# ---------------------------------------------------------------- caps
clear()
code, st = save({"days": ["2026-01-%02d" % (i % 28 + 1) for i in range(50)]})
check("a day list stays deduplicated", len(st["days"]) == len(set(st["days"])), len(st["days"]))
code, st = save({"pron": {"bus": [{"d": "2026-08-01", "s": i} for i in range(120)]}})
check("a word's score history is capped, keeping the newest",
      len(st["pron"]["bus"]) == serve.CAPS["pron_per_word"], len(st["pron"]["bus"]))
check("and the ones it kept are the most recent",
      st["pron"]["bus"][-1]["s"] == 119, st["pron"]["bus"][-1])

# ---------------------------------------------------------------- rubbish in
clear()
code, body = serve.save_progress("not an object")
check("a non-object body is refused", code == 400, code)
code, body = serve.save_progress(["a", "list"])
check("a list is refused too", code == 400, code)

code, st = save({"stars": "lots"})
check("a star count that is not a number does not become one",
      st["stars"] == 0, st["stars"])
code, st = save({"stars": 7})
check("and the next real number still lands", st["stars"] == 7, st["stars"])
code, st = save({"stars": float("nan")})
check("NaN never gets into the star count -- it fails every comparison after",
      st["stars"] == 7, st["stars"])

clear()
code, st = save({"photos": [{"id": "n1"}, "not a photo", {"no": "id"}, {"id": 7}]})
check("junk in a photo list is dropped, not stored",
      st["photos"] == [{"id": "n1"}], st["photos"])
code, st = save({"pron": {"bus": "not a list"}})
check("a score history of the wrong shape is ignored",
      "bus" not in st.get("pron", {}), st.get("pron"))

clear()
code, st = save({"__replace": ["stars"], "rev": 999, "stars": 3})
check("a client cannot smuggle in its own revision number",
      st["rev"] == 1, st["rev"])
check("and keys the server owns are not writable", "__replace" not in st)

# ---------------------------------------------------------------- too big
clear()
code, body = serve.save_progress({"junk": "x" * (serve.MAX_STATE + 10)})
check("an absurdly large document is refused rather than written",
      code == 413, code)
check("and nothing was written", serve.read_progress() == {}, serve.read_progress())

# ---------------------------------------------------------------- torn reads
# The one that bit English Coach: open(...,"w") truncates before it writes, so
# a read landing in that window sees an empty file, the client believes it is
# the first ever, and pushes its own smaller snapshot over everything.
clear()
save({"stars": 99, "photos": [{"id": "n1"}]})
before = on_disk()
serve.write_progress({"stars": 100, "photos": [{"id": "n1"}, {"id": "n2"}]})
check("a write leaves no temp file behind",
      not os.path.exists(serve.PROGRESS_PATH + ".tmp"))
check("and the file is whole afterwards", on_disk()["stars"] == 100)
raw = open(serve.PROGRESS_PATH, encoding="utf-8").read()
check("what is on disk is valid JSON at rest", json.loads(raw)["stars"] == 100)
check("the previous document was complete too, never half-written",
      before["stars"] == 99 and len(before["photos"]) == 1)

# ---------------------------------------------------------------- corrupt file
with open(serve.PROGRESS_PATH, "w", encoding="utf-8") as f:
    f.write("{ this is not json")
check("a corrupt file reads as empty rather than raising", serve.read_progress() == {})
code, st = save({"stars": 5})
check("and the next save repairs it", code == 200 and on_disk()["stars"] == 5)

with open(serve.PROGRESS_PATH, "w", encoding="utf-8") as f:
    f.write("[1, 2, 3]")
check("a file holding the wrong kind of JSON also reads as empty",
      serve.read_progress() == {})

shutil.rmtree(TMP, ignore_errors=True)
print("\n  %d passed, %d failed\n" % (PASS, FAIL))
sys.exit(1 if FAIL else 0)
